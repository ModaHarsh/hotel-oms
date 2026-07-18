import type { FastifyInstance } from 'fastify'
import sql from '../db.js'
import { broadcast, ADMIN_CHANNEL, KITCHEN_CHANNEL } from '../sse.js'
import { requireRole } from '../auth.js'

// ---- Request body contract -------------------------------------------------
// Matches what the waiter app sends on Confirm Order:
//   { tableNumber, items: [{ menuItemId, quantity, optionIds?, note? }] }
// optionIds are the waiter's tap-to-choose selections (one per option group).
// The client NEVER sends a price — the server prices every line itself.
interface OrderItemInput {
  menuItemId: number
  quantity: number
  optionIds?: number[]
  note?: string
}

interface CreateOrderBody {
  tableNumber: number
  items: OrderItemInput[]
}

// ---- Response shape --------------------------------------------------------
interface CreatedOrderItem {
  id: number
  menuItemId: number
  name: string
  quantity: number
  note: string | null
  unitPrice: number // rupees — the captured per-unit price actually charged
}

interface CreatedOrder {
  id: number
  sessionId: number
  tableNumber: number
  kotNumber: number
  status: string
  createdAt: string
  items: CreatedOrderItem[]
}

// ---- Waiter session-history shapes ----------------------------------------
// What GET /api/tables/:number/session returns: every KOT already fired at the
// table this sitting, so the waiter can see their running paper-copy digitally.
interface WaiterSessionItem {
  name: string
  quantity: number
  note: string | null
  price: number // rupees, per unit
  lineTotal: number // rupees, price * quantity
}

interface WaiterSessionOrder {
  id: number
  kotNumber: number
  createdAt: string
  status: string // 'pending' | 'done' | 'void'
  items: WaiterSessionItem[]
}

// A small typed error so we can map domain failures to HTTP status codes
// even though they are thrown from inside the transaction callback.
class HttpError extends Error {
  statusCode: number
  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export async function orderRoutes(app: FastifyInstance) {
  // POST /api/orders — record a new round of ordering for a table.
  app.post<{ Body: CreateOrderBody }>('/orders', async (request, reply) => {
    const { tableNumber, items } = request.body ?? ({} as CreateOrderBody)

    // ---- Validation --------------------------------------------------------
    if (typeof tableNumber !== 'number' || !Array.isArray(items) || items.length === 0) {
      return reply
        .code(400)
        .send({ error: 'Body must be { tableNumber: number, items: [...] } with at least one item' })
    }
    for (const item of items) {
      if (typeof item.menuItemId !== 'number' || typeof item.quantity !== 'number' || item.quantity < 1) {
        return reply
          .code(400)
          .send({ error: 'Each item needs a numeric menuItemId and a quantity >= 1' })
      }
      if (
        item.optionIds !== undefined &&
        (!Array.isArray(item.optionIds) ||
          item.optionIds.some((id) => !Number.isInteger(id) || id < 1))
      ) {
        return reply
          .code(400)
          .send({ error: 'optionIds must be an array of option ids' })
      }
    }

    try {
      // ---- Everything below is one atomic transaction ---------------------
      // sql.begin commits if the callback resolves, and rolls back the whole
      // lot if anything throws — so we never end up with an order that has no
      // items, or a table flipped to occupied without an order.
      const created = await sql.begin(async (tx) => {
        // Resolve the table by its human-facing number.
        const [table] = await tx<{ id: number }[]>`
          SELECT id FROM tables WHERE number = ${tableNumber}
        `
        if (!table) {
          throw new HttpError(404, `Table ${tableNumber} does not exist`)
        }

        // a1. Load the menu rows + option definitions for every line and PRICE
        // THE ORDER SERVER-SIDE. The client only ever sends option ids — the
        // charged price comes from the menu tables and is captured on the
        // order line (unit_price), so a later admin price edit can never
        // rewrite a fired KOT. All of this runs BEFORE the KOT counter bump,
        // and a validation failure rolls the whole transaction back, so a
        // rejected order never burns a KOT number.
        const menuItemIds = [...new Set(items.map((i) => i.menuItemId))]
        const menuRows = await tx<
          { id: number; name: string; price: number; available: boolean }[]
        >`
          SELECT id, name, price, available
          FROM menu_items
          WHERE id IN ${tx(menuItemIds)}
        `
        const menuById = new Map(menuRows.map((row) => [row.id, row]))

        // Every group of every referenced item, options included (also the
        // retired ones — we validate against availability explicitly).
        const optionRows = await tx<
          {
            optionId: number
            groupId: number
            menuItemId: number
            groupName: string
            optionName: string
            price: number | null // paise
            available: boolean
          }[]
        >`
          SELECT o.id AS "optionId", g.id AS "groupId",
                 g.menu_item_id AS "menuItemId", g.name AS "groupName",
                 o.name AS "optionName", o.price, o.available
          FROM menu_item_option_groups g
          JOIN menu_item_options o ON o.group_id = g.id
          WHERE g.menu_item_id IN ${tx(menuItemIds)}
          ORDER BY g.menu_item_id, g.position, g.id, o.position, o.id
        `
        interface TxOptionGroup {
          id: number
          name: string
          options: (typeof optionRows)[number][]
        }
        const groupsByItem = new Map<number, TxOptionGroup[]>()
        for (const row of optionRows) {
          const list = groupsByItem.get(row.menuItemId) ?? []
          let group = list.find((g) => g.id === row.groupId)
          if (!group) {
            group = { id: row.groupId, name: row.groupName, options: [] }
            list.push(group)
          }
          group.options.push(row)
          groupsByItem.set(row.menuItemId, list)
        }

        // Validate each line's selections and resolve its price + stored note.
        const pricedLines = items.map((item) => {
          const menuItem = menuById.get(item.menuItemId)
          if (!menuItem) {
            throw new HttpError(400, `Menu item ${item.menuItemId} does not exist`)
          }
          if (!menuItem.available) {
            throw new HttpError(400, `"${menuItem.name}" is currently unavailable`)
          }

          const chosen = item.optionIds ?? []
          const chosenSet = new Set(chosen)
          if (chosenSet.size !== chosen.length) {
            throw new HttpError(400, `Duplicate option for "${menuItem.name}"`)
          }

          const groups = groupsByItem.get(item.menuItemId) ?? []
          // Every submitted id must be a live option OF THIS ITEM.
          const itemOptionIds = new Set(
            groups.flatMap((g) => g.options.filter((o) => o.available).map((o) => o.optionId)),
          )
          for (const id of chosen) {
            if (!itemOptionIds.has(id)) {
              throw new HttpError(400, `Invalid option for "${menuItem.name}"`)
            }
          }

          // Exactly ONE choice per group (groups whose every option is retired
          // are skipped — they can't be satisfied, so they aren't required).
          let unitPrice = menuItem.price
          const chosenNames: string[] = []
          for (const group of groups) {
            const availableOptions = group.options.filter((o) => o.available)
            if (availableOptions.length === 0) continue
            const picked = availableOptions.filter((o) => chosenSet.has(o.optionId))
            if (picked.length !== 1) {
              throw new HttpError(
                400,
                `Choose one ${group.name} for "${menuItem.name}"`,
              )
            }
            chosenNames.push(picked[0].optionName)
            // A priced option REPLACES the item's base price.
            if (picked[0].price !== null) {
              unitPrice = picked[0].price
            }
          }

          // The stored note is composed SERVER-SIDE so it is trustworthy:
          // "<choices joined ' · '> · <free text>" — kitchen lanes and every
          // history view show the selections with zero extra columns.
          const freeText = item.note?.trim()
          const noteParts = [...chosenNames]
          if (freeText) noteParts.push(freeText)

          return {
            menu_item_id: item.menuItemId,
            quantity: item.quantity,
            note: noteParts.length > 0 ? noteParts.join(' · ') : null,
            unit_price: unitPrice,
          }
        })

        // a. Find the open session for this table, or open a new one.
        let [session] = await tx<{ id: number }[]>`
          SELECT id
          FROM table_sessions
          WHERE table_id = ${table.id} AND closed_at IS NULL
          ORDER BY opened_at DESC
          LIMIT 1
        `
        if (!session) {
          ;[session] = await tx<{ id: number }[]>`
            INSERT INTO table_sessions (table_id)
            VALUES (${table.id})
            RETURNING id
          `
        }

        // a2. Reserve this business day's next gapless KOT number.
        // The ON CONFLICT DO UPDATE takes a row lock on today's kot_counters
        // row, so concurrent waiters serialize and can never be handed the same
        // number. Because the bump runs inside this transaction, a rollback (bad
        // item, etc.) also rolls back the increment, so only COMMITTED orders
        // ever consume a number → the daily sequence is 1..N with no gaps. The
        // table-not-found 404 above runs BEFORE this, so an unknown table never
        // burns a number.
        const [{ last_number: kotNumber }] = await tx<{ last_number: number }[]>`
          INSERT INTO kot_counters (business_date, last_number)
          VALUES (current_date, 1)
          ON CONFLICT (business_date)
          DO UPDATE SET last_number = kot_counters.last_number + 1
          RETURNING last_number
        `

        // b. Insert the order row (one round of ordering), stamping the KOT
        // number and the business day it belongs to.
        const [order] = await tx<
          { id: number; session_id: number; status: string; created_at: string; kot_number: number }[]
        >`
          INSERT INTO orders (session_id, kot_number, business_date)
          VALUES (${session.id}, ${kotNumber}, current_date)
          RETURNING id, session_id, status, created_at, kot_number
        `

        // c. Insert all order_items in a single bulk insert, each carrying the
        // server-resolved captured price.
        const rowsToInsert = pricedLines.map((line) => ({
          order_id: order.id,
          ...line,
        }))
        await tx`
          INSERT INTO order_items ${tx(rowsToInsert, 'order_id', 'menu_item_id', 'quantity', 'note', 'unit_price')}
        `

        // d. Mark the table occupied.
        await tx`UPDATE tables SET status = 'occupied' WHERE id = ${table.id}`

        // Read the inserted items back with their menu names for the response.
        const orderItems = await tx<
          {
            id: number
            menuItemId: number
            name: string
            quantity: number
            note: string | null
            unitPricePaise: number
          }[]
        >`
          SELECT
            oi.id,
            oi.menu_item_id AS "menuItemId",
            m.name,
            oi.quantity,
            oi.note,
            oi.unit_price AS "unitPricePaise"
          FROM order_items oi
          JOIN menu_items m ON m.id = oi.menu_item_id
          WHERE oi.order_id = ${order.id}
          ORDER BY oi.id
        `

        const result: CreatedOrder = {
          id: order.id,
          sessionId: order.session_id,
          tableNumber,
          kotNumber: order.kot_number,
          status: order.status,
          createdAt: order.created_at,
          items: orderItems.map(
            (row): CreatedOrderItem => ({
              id: row.id,
              menuItemId: row.menuItemId,
              name: row.name,
              quantity: row.quantity,
              note: row.note,
              unitPrice: row.unitPricePaise / 100,
            }),
          ),
        }
        return result
      })

      // ---- Real-time: push the whole order to the single kitchen screen ----
      // Done AFTER the transaction commits, so a streaming hiccup can never
      // roll back a saved order. Failures here are logged, not surfaced.
      // One broadcast carries every item, each tagged with its station (for the
      // head-chef screen's colour-coded lanes) and its order_item id (so a lane
      // cell can be bumped/removed individually later).
      try {
        const itemRows = await sql<
          {
            order_item_id: number
            name: string
            quantity: number
            note: string | null
            station: string
          }[]
        >`
          SELECT oi.id AS order_item_id, m.name, oi.quantity, oi.note,
                 s.name AS station
          FROM order_items oi
          JOIN menu_items m ON m.id = oi.menu_item_id
          JOIN stations  s ON s.id = m.station_id
          WHERE oi.order_id = ${created.id}
          ORDER BY oi.id
        `

        broadcast(KITCHEN_CHANNEL, {
          type: 'order',
          orderId: created.id,
          kotNumber: created.kotNumber,
          tableNumber: created.tableNumber,
          createdAt: created.createdAt,
          items: itemRows.map((r) => ({
            orderItemId: r.order_item_id,
            name: r.name,
            qty: r.quantity,
            note: r.note,
            station: r.station,
          })),
        })
      } catch (err) {
        request.log.error(err, 'failed to broadcast order to kitchen screens')
      }

      return reply.code(201).send(created)
    } catch (err) {
      if (err instanceof HttpError) {
        return reply.code(err.statusCode).send({ error: err.message })
      }
      request.log.error(err)
      return reply.code(500).send({ error: 'Failed to create order' })
    }
  })

  // POST /api/orders/:orderId/items/:itemId/done
  // Per-item completion: the head-chef lane screen bumps one cell at a time.
  // When the LAST pending item of a ticket is bumped, the parent order auto-
  // closes too. Each bump broadcasts an 'item-done' event so every connected
  // screen removes just that one cell.
  app.post<{ Params: { orderId: string; itemId: string } }>(
    '/orders/:orderId/items/:itemId/done',
    async (request, reply) => {
      const orderId = Number(request.params.orderId)
      const itemId = Number(request.params.itemId)
      if (
        !Number.isInteger(orderId) ||
        orderId < 1 ||
        !Number.isInteger(itemId) ||
        itemId < 1
      ) {
        return reply.code(400).send({ error: 'Invalid order or item id' })
      }

      // The item must exist AND belong to the given order. Look up its current
      // status so we can return the right error code (404 vs 400).
      const [item] = await sql<{ id: number; status: string }[]>`
        SELECT id, status
        FROM order_items
        WHERE id = ${itemId} AND order_id = ${orderId}
      `
      if (!item) {
        return reply.code(404).send({ error: 'Order item not found' })
      }
      if (item.status === 'done') {
        return reply.code(400).send({ error: 'Item is already marked done' })
      }

      // Flip just this line item to done and stamp its completion time.
      await sql`
        UPDATE order_items
        SET status = 'done', completed_at = now()
        WHERE id = ${itemId}
      `

      // If no pending items remain, the whole ticket is cooked — close it too.
      const [{ remaining }] = await sql<{ remaining: number }[]>`
        SELECT count(*)::int AS remaining
        FROM order_items
        WHERE order_id = ${orderId} AND status <> 'done'
      `
      const orderDone = remaining === 0
      if (orderDone) {
        await sql`
          UPDATE orders
          SET status = 'done', completed_at = now()
          WHERE id = ${orderId}
        `
      }

      // Tell every kitchen screen to drop just this cell.
      broadcast(KITCHEN_CHANNEL, {
        type: 'item-done',
        orderId,
        orderItemId: itemId,
      })

      return reply.send({ success: true, orderId, orderItemId: itemId, orderDone })
    },
  )

  // POST /api/orders/:id/done — whole-ticket convenience button.
  // Flips the order AND every one of its line items to done in one go, then
  // broadcasts a single 'order-done' event so the kitchen removes the entire
  // ticket (cheaper than emitting one 'item-done' per line).
  app.post<{ Params: { id: string } }>(
    '/orders/:id/done',
    async (request, reply) => {
      const orderId = Number(request.params.id)
      if (!Number.isInteger(orderId) || orderId < 1) {
        return reply.code(400).send({ error: 'Invalid order id' })
      }

      // Look up the current status so we can return the right error code.
      const [order] = await sql<{ id: number; status: string }[]>`
        SELECT id, status FROM orders WHERE id = ${orderId}
      `
      if (!order) {
        return reply.code(404).send({ error: 'Order not found' })
      }
      if (order.status === 'done') {
        return reply.code(400).send({ error: 'Order is already marked done' })
      }

      // Flip the order to done and stamp the completion time.
      await sql`
        UPDATE orders
        SET status = 'done', completed_at = now()
        WHERE id = ${orderId}
      `
      // Flip every still-pending line item to done as well, so the per-item
      // state stays consistent with the whole-ticket button.
      await sql`
        UPDATE order_items
        SET status = 'done', completed_at = now()
        WHERE order_id = ${orderId} AND status <> 'done'
      `

      // One event removes the whole ticket from every kitchen screen.
      broadcast(KITCHEN_CHANNEL, { type: 'order-done', orderId })

      return reply.send({ success: true, orderId })
    },
  )

  // POST /api/orders/:orderId/void — manager-only. Never deletes the row, so the
  // daily KOT sequence stays gapless (a void is a visible status, not a hole).
  // Records who voided it, when, and why for the next-day accounts audit.
  app.post<{ Params: { orderId: string }; Body: { reason?: string } }>(
    '/orders/:orderId/void',
    { preHandler: requireRole('admin') },
    async (request, reply) => {
      const orderId = Number(request.params.orderId)
      if (!Number.isInteger(orderId) || orderId < 1) {
        return reply.code(400).send({ error: 'Invalid order id' })
      }

      const reason = request.body?.reason?.trim()
      if (!reason) {
        return reply.code(400).send({ error: 'A void reason is required' })
      }

      const [order] = await sql<{ id: number; status: string }[]>`
        SELECT id, status FROM orders WHERE id = ${orderId}
      `
      if (!order) {
        return reply.code(404).send({ error: 'Order not found' })
      }
      if (order.status === 'void') {
        return reply.code(400).send({ error: 'Order is already void' })
      }

      await sql`
        UPDATE orders
        SET status = 'void',
            voided_at = now(),
            voided_by = ${request.user.userId},
            void_reason = ${reason}
        WHERE id = ${orderId}
      `

      // Remove the voided ticket from every kitchen screen live.
      broadcast(KITCHEN_CHANNEL, { type: 'void', orderId })

      return reply.send({ success: true, orderId })
    },
  )

  // GET /api/tables — the live table list for the waiter's table-selection
  // screen. UNAUTHENTICATED, like the menu: the waiter app must render exactly
  // the tables the admin panel manages (adding table 21 there makes it appear
  // here), so the list is never hardcoded client-side.
  app.get('/tables', async () => {
    return sql<{ id: number; number: number; status: string }[]>`
      SELECT id, number, status FROM tables ORDER BY number
    `
  })

  // POST /api/tables/:number/request-bill — the waiter asks for the table's
  // bill. UNAUTHENTICATED and keyed by the human-facing table number, exactly
  // like POST /api/orders. Requires an open session with at least one order —
  // there is nothing to bill otherwise. Stamps bill_requested_at on the
  // session and notifies every open admin panel over the admin SSE channel.
  // Tapping again after an admin dismissed the request raises it afresh.
  app.post<{ Params: { number: string } }>(
    '/tables/:number/request-bill',
    async (request, reply) => {
      const tableNumber = Number(request.params.number)
      if (!Number.isInteger(tableNumber) || tableNumber < 1) {
        return reply.code(400).send({ error: 'Invalid table number' })
      }

      const [session] = await sql<{ id: number }[]>`
        SELECT ts.id
        FROM table_sessions ts
        JOIN tables t ON t.id = ts.table_id
        WHERE t.number = ${tableNumber} AND ts.closed_at IS NULL
        ORDER BY ts.opened_at DESC
        LIMIT 1
      `
      if (!session) {
        return reply
          .code(409)
          .send({ error: 'No orders yet for this table — nothing to bill' })
      }

      // Already-pending requests keep their original timestamp (idempotent);
      // a dismissed one gets a fresh timestamp and pends again.
      const [updated] = await sql<{ bill_requested_at: string }[]>`
        UPDATE table_sessions
        SET bill_requested_at = CASE
              WHEN bill_requested_at IS NULL OR bill_request_acked_at IS NOT NULL
              THEN now()
              ELSE bill_requested_at
            END,
            bill_request_acked_at = NULL
        WHERE id = ${session.id}
        RETURNING bill_requested_at
      `

      broadcast(ADMIN_CHANNEL, {
        type: 'bill-request',
        sessionId: session.id,
        tableNumber,
        requestedAt: updated.bill_requested_at,
      })

      return reply.send({
        success: true,
        tableNumber,
        requestedAt: updated.bill_requested_at,
      })
    },
  )

  // GET /api/tables/:number/session — the waiter's view of everything already
  // fired at a table THIS sitting. UNAUTHENTICATED, like POST /api/orders: the
  // waiter app holds the human-facing table NUMBER, not the internal id.
  app.get<{ Params: { number: string } }>(
    '/tables/:number/session',
    async (request, reply) => {
      const tableNumber = Number(request.params.number)
      if (!Number.isInteger(tableNumber) || tableNumber < 1) {
        return reply.code(400).send({ error: 'Invalid table number' })
      }

      // Resolve the table's CURRENT OPEN session by its number.
      const [session] = await sql<
        { id: number; opened_at: string; bill_requested_at: string | null }[]
      >`
        SELECT ts.id, ts.opened_at, ts.bill_requested_at
        FROM table_sessions ts
        JOIN tables t ON t.id = ts.table_id
        WHERE t.number = ${tableNumber} AND ts.closed_at IS NULL
        ORDER BY ts.opened_at DESC
        LIMIT 1
      `

      // No open session → clean empty state (NOT a 404). The waiter UI renders a
      // "no orders yet for this table" panel, which is not an error condition.
      if (!session) {
        return {
          sessionId: null,
          tableNumber,
          openedAt: null,
          orders: [] as WaiterSessionOrder[],
          total: 0,
          billRequestedAt: null,
        }
      }

      // All items across every KOT in this session, oldest first. Same JOIN
      // shape as the owner /:id/session handler. Money comes from the CAPTURED
      // per-line price (oi.unit_price), never the live menu price — a later
      // reprice or option edit must not change an already-fired KOT.
      const rows = await sql<
        {
          order_id: number
          kot_number: number
          created_at: string
          status: string
          quantity: number
          note: string | null
          name: string
          price: number // paise
        }[]
      >`
        SELECT o.id AS order_id, o.kot_number, o.created_at, o.status,
               oi.quantity, oi.note, m.name, oi.unit_price AS price
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        JOIN menu_items m ON m.id = oi.menu_item_id
        WHERE o.session_id = ${session.id}
        ORDER BY o.created_at, oi.id
      `

      // Group rows into KOTs. Prices are paise in the DB → ÷100 for rupees. The
      // session total EXCLUDES voided KOTs (a void drops off the bill) but the
      // voided KOT is still returned in the list so the waiter sees it happened.
      const orderMap = new Map<number, WaiterSessionOrder>()
      let total = 0
      for (const row of rows) {
        let order = orderMap.get(row.order_id)
        if (!order) {
          order = {
            id: row.order_id,
            kotNumber: row.kot_number,
            createdAt: row.created_at,
            status: row.status,
            items: [],
          }
          orderMap.set(row.order_id, order)
        }
        const price = row.price / 100
        const lineTotal = price * row.quantity
        if (row.status !== 'void') {
          total += lineTotal
        }
        order.items.push({
          name: row.name,
          quantity: row.quantity,
          note: row.note,
          price,
          lineTotal,
        })
      }

      return {
        sessionId: session.id,
        tableNumber,
        openedAt: session.opened_at,
        orders: Array.from(orderMap.values()),
        total,
        billRequestedAt: session.bill_requested_at,
      }
    },
  )
}
