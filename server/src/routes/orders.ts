import type { FastifyInstance } from 'fastify'
import sql from '../db.js'
import { broadcast } from '../sse.js'

// ---- Request body contract -------------------------------------------------
// Matches what the waiter app sends on Confirm Order:
//   { tableNumber, items: [{ menuItemId, quantity, note? }] }
interface OrderItemInput {
  menuItemId: number
  quantity: number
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
}

interface CreatedOrder {
  id: number
  sessionId: number
  tableNumber: number
  status: string
  createdAt: string
  items: CreatedOrderItem[]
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

        // b. Insert the order row (one round of ordering).
        const [order] = await tx<{ id: number; session_id: number; status: string; created_at: string }[]>`
          INSERT INTO orders (session_id)
          VALUES (${session.id})
          RETURNING id, session_id, status, created_at
        `

        // c. Insert all order_items in a single bulk insert.
        const rowsToInsert = items.map((item) => ({
          order_id: order.id,
          menu_item_id: item.menuItemId,
          quantity: item.quantity,
          note: item.note ?? null,
        }))
        await tx`
          INSERT INTO order_items ${tx(rowsToInsert, 'order_id', 'menu_item_id', 'quantity', 'note')}
        `

        // d. Mark the table occupied.
        await tx`UPDATE tables SET status = 'occupied' WHERE id = ${table.id}`

        // Read the inserted items back with their menu names for the response.
        const orderItems = await tx<CreatedOrderItem[]>`
          SELECT
            oi.id,
            oi.menu_item_id AS "menuItemId",
            m.name,
            oi.quantity,
            oi.note
          FROM order_items oi
          JOIN menu_items m ON m.id = oi.menu_item_id
          WHERE oi.order_id = ${order.id}
          ORDER BY oi.id
        `

        const result: CreatedOrder = {
          id: order.id,
          sessionId: order.session_id,
          tableNumber,
          status: order.status,
          createdAt: order.created_at,
          items: orderItems,
        }
        return result
      })

      // ---- Real-time: push each station only the items it must cook --------
      // Done AFTER the transaction commits, so a streaming hiccup can never
      // roll back a saved order. Failures here are logged, not surfaced.
      try {
        const stationRows = await sql<
          { station: string; name: string; quantity: number; note: string | null }[]
        >`
          SELECT s.name AS station, m.name, oi.quantity, oi.note
          FROM order_items oi
          JOIN menu_items m ON m.id = oi.menu_item_id
          JOIN stations s ON s.id = m.station_id
          WHERE oi.order_id = ${created.id}
        `

        // Group the order's items by their station name.
        const itemsByStation = new Map<
          string,
          { name: string; qty: number; note: string | null }[]
        >()
        for (const row of stationRows) {
          const list = itemsByStation.get(row.station) ?? []
          list.push({ name: row.name, qty: row.quantity, note: row.note })
          itemsByStation.set(row.station, list)
        }

        // One broadcast per station, carrying only that station's items.
        for (const [station, stationItems] of itemsByStation) {
          broadcast(station, {
            orderId: created.id,
            tableNumber: created.tableNumber,
            items: stationItems,
            createdAt: created.createdAt,
          })
        }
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

  // POST /api/orders/:id/done — the kitchen marks an order as cooked.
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

      // Flip to done and stamp the completion time.
      await sql`
        UPDATE orders
        SET status = 'done', completed_at = now()
        WHERE id = ${orderId}
      `

      return reply.send({ success: true, orderId })
    },
  )
}
