import type { FastifyInstance, FastifyReply } from 'fastify'
import sql from '../db.js'
import { requireRole } from '../auth.js'
import type { AuthUser } from '../auth.js'
import { addClient, broadcast, removeClient, ADMIN_CHANNEL } from '../sse.js'

// ---- Shapes ----------------------------------------------------------------
interface MenuItemRow {
  id: number
  name: string
  description: string | null
  price: number // paise in DB
  category: string
  stationId: number
  station: string
  available: boolean
}

interface MenuItemBody {
  name?: unknown
  description?: unknown
  price?: unknown // rupees from the client
  category?: unknown
  stationId?: unknown
  available?: unknown
}

// One tap-to-choose option group of a menu item, as the admin panel sees it —
// including RETIRED (unavailable) options, which the waiter menu hides.
interface AdminOption {
  id: number
  name: string
  price: number | null // rupees; null = flavour (doesn't change the price)
  available: boolean
}

interface AdminOptionGroup {
  id: number
  name: string
  options: AdminOption[]
}

interface AdminOptionRow {
  groupId: number
  menuItemId: number
  groupName: string
  optionId: number | null
  optionName: string | null
  price: number | null // paise
  available: boolean | null
}

// Money helpers — the API speaks rupees, the DB stores integer paise.
const toPaise = (rupees: number) => Math.round(rupees * 100)

function mapMenuItem(row: MenuItemRow) {
  return { ...row, price: row.price / 100 }
}

// Load every option group (empty ones included) keyed by menu item id.
async function fetchOptionGroups(): Promise<Map<number, AdminOptionGroup[]>> {
  const rows = await sql<AdminOptionRow[]>`
    SELECT
      g.id AS "groupId",
      g.menu_item_id AS "menuItemId",
      g.name AS "groupName",
      o.id AS "optionId",
      o.name AS "optionName",
      o.price,
      o.available
    FROM menu_item_option_groups g
    LEFT JOIN menu_item_options o ON o.group_id = g.id
    ORDER BY g.menu_item_id, g.position, g.id, o.position, o.id
  `
  const byItem = new Map<number, AdminOptionGroup[]>()
  const byGroup = new Map<number, AdminOptionGroup>()
  for (const row of rows) {
    let group = byGroup.get(row.groupId)
    if (!group) {
      group = { id: row.groupId, name: row.groupName, options: [] }
      byGroup.set(row.groupId, group)
      const list = byItem.get(row.menuItemId) ?? []
      list.push(group)
      byItem.set(row.menuItemId, list)
    }
    if (row.optionId !== null) {
      group.options.push({
        id: row.optionId,
        name: row.optionName as string,
        price: row.price === null ? null : row.price / 100,
        available: row.available as boolean,
      })
    }
  }
  return byItem
}

async function fetchMenuItem(id: number) {
  const [row] = await sql<MenuItemRow[]>`
    SELECT m.id, m.name, m.description, m.price, m.category,
           m.station_id AS "stationId", s.name AS station, m.available
    FROM menu_items m
    JOIN stations s ON s.id = m.station_id
    WHERE m.id = ${id}
  `
  return row ? mapMenuItem(row) : null
}

// Translate a Postgres constraint error into a friendly HTTP response. Returns
// true if it handled the error.
function handlePgError(err: unknown, reply: FastifyReply): boolean {
  const code = (err as { code?: string }).code
  if (code === '23505') {
    reply.code(409).send({ error: 'That value already exists' })
    return true
  }
  // 23503 = foreign_key_violation, 23001 = restrict_violation (ON DELETE RESTRICT).
  if (code === '23503' || code === '23001') {
    reply.code(409).send({
      error:
        'This record is referenced by existing data (e.g. order history) and cannot be changed/removed. Toggle availability instead.',
    })
    return true
  }
  return false
}

export async function adminRoutes(app: FastifyInstance) {
  // Every admin route requires a valid JWT AND the 'admin' role (owner is 403).
  app.addHook('preHandler', requireRole('admin'))

  // GET /api/admin/me — confirms the token and echoes the logged-in user.
  app.get('/admin/me', async (request) => ({ user: request.user }))

  // ---- Stations ------------------------------------------------------------
  // GET /api/admin/stations — list stations with how many items each has.
  app.get('/admin/stations', async () => {
    return sql`
      SELECT s.id, s.name, count(m.id)::int AS "itemCount"
      FROM stations s
      LEFT JOIN menu_items m ON m.station_id = s.id
      GROUP BY s.id, s.name
      ORDER BY s.id
    `
  })

  // ---- Menu items ----------------------------------------------------------
  // GET /api/admin/menu-items — every item (available AND unavailable), each
  // with its option groups (retired options included, so they can be re-enabled).
  app.get('/admin/menu-items', async () => {
    const rows = await sql<MenuItemRow[]>`
      SELECT m.id, m.name, m.description, m.price, m.category,
             m.station_id AS "stationId", s.name AS station, m.available
      FROM menu_items m
      JOIN stations s ON s.id = m.station_id
      ORDER BY m.id
    `
    const groupsByItem = await fetchOptionGroups()
    return rows.map((row) => ({
      ...mapMenuItem(row),
      optionGroups: groupsByItem.get(row.id) ?? [],
    }))
  })

  // POST /api/admin/menu-items — create a new item.
  app.post<{ Body: MenuItemBody }>(
    '/admin/menu-items',
    async (request, reply) => {
      const b = request.body ?? {}
      const name = typeof b.name === 'string' ? b.name.trim() : ''
      const category = typeof b.category === 'string' ? b.category.trim() : ''
      const price = Number(b.price)
      const stationId = Number(b.stationId)
      const description =
        typeof b.description === 'string' && b.description.trim() !== ''
          ? b.description.trim()
          : null
      const available = b.available === undefined ? true : Boolean(b.available)

      if (!name || !category || !Number.isFinite(price) || price < 0 || !Number.isInteger(stationId)) {
        return reply.code(400).send({
          error: 'name, category, a non-negative price and a stationId are required',
        })
      }

      try {
        const [created] = await sql<{ id: number }[]>`
          INSERT INTO menu_items (name, description, price, category, station_id, available)
          VALUES (${name}, ${description}, ${toPaise(price)}, ${category}, ${stationId}, ${available})
          RETURNING id
        `
        return reply.code(201).send(await fetchMenuItem(created.id))
      } catch (err) {
        if (handlePgError(err, reply)) return
        request.log.error(err)
        return reply.code(500).send({ error: 'Failed to create item' })
      }
    },
  )

  // PUT /api/admin/menu-items/:id — full update of an item.
  app.put<{ Params: { id: string }; Body: MenuItemBody }>(
    '/admin/menu-items/:id',
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isInteger(id) || id < 1) {
        return reply.code(400).send({ error: 'Invalid item id' })
      }
      const b = request.body ?? {}
      const name = typeof b.name === 'string' ? b.name.trim() : ''
      const category = typeof b.category === 'string' ? b.category.trim() : ''
      const price = Number(b.price)
      const stationId = Number(b.stationId)
      const description =
        typeof b.description === 'string' && b.description.trim() !== ''
          ? b.description.trim()
          : null
      const available = b.available === undefined ? true : Boolean(b.available)

      if (!name || !category || !Number.isFinite(price) || price < 0 || !Number.isInteger(stationId)) {
        return reply.code(400).send({
          error: 'name, category, a non-negative price and a stationId are required',
        })
      }

      try {
        const updated = await sql`
          UPDATE menu_items
          SET name = ${name}, description = ${description}, price = ${toPaise(price)},
              category = ${category}, station_id = ${stationId}, available = ${available}
          WHERE id = ${id}
          RETURNING id
        `
        if (updated.count === 0) {
          return reply.code(404).send({ error: 'Item not found' })
        }
        return reply.send(await fetchMenuItem(id))
      } catch (err) {
        if (handlePgError(err, reply)) return
        request.log.error(err)
        return reply.code(500).send({ error: 'Failed to update item' })
      }
    },
  )

  // PUT /api/admin/menu-items/:id/station — reassign to a different station.
  app.put<{ Params: { id: string }; Body: { stationId?: unknown } }>(
    '/admin/menu-items/:id/station',
    async (request, reply) => {
      const id = Number(request.params.id)
      const stationId = Number(request.body?.stationId)
      if (!Number.isInteger(id) || id < 1 || !Number.isInteger(stationId)) {
        return reply.code(400).send({ error: 'Valid item id and stationId required' })
      }
      try {
        const updated = await sql`
          UPDATE menu_items SET station_id = ${stationId} WHERE id = ${id} RETURNING id
        `
        if (updated.count === 0) {
          return reply.code(404).send({ error: 'Item not found' })
        }
        return reply.send(await fetchMenuItem(id))
      } catch (err) {
        if (handlePgError(err, reply)) return
        request.log.error(err)
        return reply.code(500).send({ error: 'Failed to reassign station' })
      }
    },
  )

  // DELETE /api/admin/menu-items/:id — remove an item (blocked if ordered).
  app.delete<{ Params: { id: string } }>(
    '/admin/menu-items/:id',
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isInteger(id) || id < 1) {
        return reply.code(400).send({ error: 'Invalid item id' })
      }
      try {
        const deleted = await sql`DELETE FROM menu_items WHERE id = ${id} RETURNING id`
        if (deleted.count === 0) {
          return reply.code(404).send({ error: 'Item not found' })
        }
        return reply.send({ success: true, id })
      } catch (err) {
        if (handlePgError(err, reply)) return
        request.log.error(err)
        return reply.code(500).send({ error: 'Failed to delete item' })
      }
    },
  )

  // ---- Item option groups & options -----------------------------------------
  // Tap-to-choose choices. Deleting or repricing here NEVER touches fired
  // orders — every order line carries its own captured unit_price.

  // POST /api/admin/menu-items/:itemId/option-groups — add a group to an item.
  app.post<{ Params: { itemId: string }; Body: { name?: unknown } }>(
    '/admin/menu-items/:itemId/option-groups',
    async (request, reply) => {
      const itemId = Number(request.params.itemId)
      const name =
        typeof request.body?.name === 'string' ? request.body.name.trim() : ''
      if (!Number.isInteger(itemId) || itemId < 1 || !name) {
        return reply.code(400).send({ error: 'Valid item id and a group name are required' })
      }
      try {
        const [created] = await sql<{ id: number }[]>`
          INSERT INTO menu_item_option_groups (menu_item_id, name, position)
          SELECT ${itemId}, ${name},
                 COALESCE(MAX(position) + 1, 0)
          FROM menu_item_option_groups WHERE menu_item_id = ${itemId}
          RETURNING id
        `
        return reply.code(201).send({ id: created.id, name, options: [] })
      } catch (err) {
        if (handlePgError(err, reply)) return
        request.log.error(err)
        return reply.code(500).send({ error: 'Failed to add option group' })
      }
    },
  )

  // DELETE /api/admin/option-groups/:groupId — remove a group + its options.
  app.delete<{ Params: { groupId: string } }>(
    '/admin/option-groups/:groupId',
    async (request, reply) => {
      const groupId = Number(request.params.groupId)
      if (!Number.isInteger(groupId) || groupId < 1) {
        return reply.code(400).send({ error: 'Invalid group id' })
      }
      const deleted = await sql`
        DELETE FROM menu_item_option_groups WHERE id = ${groupId} RETURNING id
      `
      if (deleted.count === 0) {
        return reply.code(404).send({ error: 'Option group not found' })
      }
      return reply.send({ success: true, id: groupId })
    },
  )

  // POST /api/admin/option-groups/:groupId/options — add a choice to a group.
  // price (rupees) is optional: set → priced variant, omitted/null → flavour.
  app.post<{ Params: { groupId: string }; Body: { name?: unknown; price?: unknown } }>(
    '/admin/option-groups/:groupId/options',
    async (request, reply) => {
      const groupId = Number(request.params.groupId)
      const name =
        typeof request.body?.name === 'string' ? request.body.name.trim() : ''
      const rawPrice = request.body?.price
      if (!Number.isInteger(groupId) || groupId < 1 || !name) {
        return reply.code(400).send({ error: 'Valid group id and an option name are required' })
      }
      let pricePaise: number | null = null
      if (rawPrice !== undefined && rawPrice !== null) {
        const price = Number(rawPrice)
        if (!Number.isFinite(price) || price < 0) {
          return reply.code(400).send({ error: 'price must be a non-negative number (rupees)' })
        }
        pricePaise = toPaise(price)
      }
      try {
        const [created] = await sql<{ id: number }[]>`
          INSERT INTO menu_item_options (group_id, name, price, available, position)
          SELECT ${groupId}, ${name}, ${pricePaise}, TRUE,
                 COALESCE(MAX(position) + 1, 0)
          FROM menu_item_options WHERE group_id = ${groupId}
          RETURNING id
        `
        return reply.code(201).send({
          id: created.id,
          name,
          price: pricePaise === null ? null : pricePaise / 100,
          available: true,
        })
      } catch (err) {
        if (handlePgError(err, reply)) return
        request.log.error(err)
        return reply.code(500).send({ error: 'Failed to add option' })
      }
    },
  )

  // PATCH /api/admin/options/:optionId — rename, reprice (rupees; explicit
  // null clears the price back to a flavour), or toggle availability.
  app.patch<{
    Params: { optionId: string }
    Body: { name?: unknown; price?: unknown; available?: unknown }
  }>('/admin/options/:optionId', async (request, reply) => {
    const optionId = Number(request.params.optionId)
    if (!Number.isInteger(optionId) || optionId < 1) {
      return reply.code(400).send({ error: 'Invalid option id' })
    }
    const body = request.body ?? {}

    const [current] = await sql<
      { id: number; name: string; price: number | null; available: boolean }[]
    >`
      SELECT id, name, price, available FROM menu_item_options WHERE id = ${optionId}
    `
    if (!current) {
      return reply.code(404).send({ error: 'Option not found' })
    }

    let name = current.name
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim() === '') {
        return reply.code(400).send({ error: 'name must be a non-empty string' })
      }
      name = body.name.trim()
    }

    let pricePaise = current.price
    if ('price' in body) {
      if (body.price === null) {
        pricePaise = null
      } else {
        const price = Number(body.price)
        if (!Number.isFinite(price) || price < 0) {
          return reply.code(400).send({ error: 'price must be a non-negative number (rupees) or null' })
        }
        pricePaise = toPaise(price)
      }
    }

    let available = current.available
    if (body.available !== undefined) {
      available = Boolean(body.available)
    }

    await sql`
      UPDATE menu_item_options
      SET name = ${name}, price = ${pricePaise}, available = ${available}
      WHERE id = ${optionId}
    `
    return reply.send({
      id: optionId,
      name,
      price: pricePaise === null ? null : pricePaise / 100,
      available,
    })
  })

  // DELETE /api/admin/options/:optionId — remove a choice outright.
  app.delete<{ Params: { optionId: string } }>(
    '/admin/options/:optionId',
    async (request, reply) => {
      const optionId = Number(request.params.optionId)
      if (!Number.isInteger(optionId) || optionId < 1) {
        return reply.code(400).send({ error: 'Invalid option id' })
      }
      const deleted = await sql`
        DELETE FROM menu_item_options WHERE id = ${optionId} RETURNING id
      `
      if (deleted.count === 0) {
        return reply.code(404).send({ error: 'Option not found' })
      }
      return reply.send({ success: true, id: optionId })
    },
  )

  // ---- Tables --------------------------------------------------------------
  // GET /api/admin/tables — all tables with status.
  app.get('/admin/tables', async () => {
    return sql`SELECT id, number, status FROM tables ORDER BY number`
  })

  // POST /api/admin/tables — add a table by number.
  app.post<{ Body: { number?: unknown } }>(
    '/admin/tables',
    async (request, reply) => {
      const number = Number(request.body?.number)
      if (!Number.isInteger(number) || number < 1) {
        return reply.code(400).send({ error: 'A positive table number is required' })
      }
      try {
        const [created] = await sql<{ id: number; number: number; status: string }[]>`
          INSERT INTO tables (number) VALUES (${number})
          RETURNING id, number, status
        `
        return reply.code(201).send(created)
      } catch (err) {
        if (handlePgError(err, reply)) return
        request.log.error(err)
        return reply.code(500).send({ error: 'Failed to add table' })
      }
    },
  )

  // DELETE /api/admin/tables/:id — remove a table (blocked if it has sessions).
  app.delete<{ Params: { id: string } }>(
    '/admin/tables/:id',
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isInteger(id) || id < 1) {
        return reply.code(400).send({ error: 'Invalid table id' })
      }
      try {
        const deleted = await sql`DELETE FROM tables WHERE id = ${id} RETURNING id`
        if (deleted.count === 0) {
          return reply.code(404).send({ error: 'Table not found' })
        }
        return reply.send({ success: true, id })
      } catch (err) {
        if (handlePgError(err, reply)) return
        request.log.error(err)
        return reply.code(500).send({ error: 'Failed to remove table' })
      }
    },
  )

  // POST /api/admin/tables/:id/clear — close the open session, free the table.
  app.post<{ Params: { id: string } }>(
    '/admin/tables/:id/clear',
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isInteger(id) || id < 1) {
        return reply.code(400).send({ error: 'Invalid table id' })
      }

      const result = await sql.begin(async (tx) => {
        const [table] = await tx<{ id: number }[]>`
          SELECT id FROM tables WHERE id = ${id}
        `
        if (!table) return null

        await tx`
          UPDATE table_sessions
          SET closed_at = now()
          WHERE table_id = ${id} AND closed_at IS NULL
        `
        await tx`UPDATE tables SET status = 'free' WHERE id = ${id}`
        return table
      })

      if (!result) {
        return reply.code(404).send({ error: 'Table not found' })
      }
      // Closing the session also resolves any pending bill request on it —
      // tell every open admin panel so banners/badges refresh everywhere.
      broadcast(ADMIN_CHANNEL, { type: 'table-cleared', tableId: id })
      return reply.send({ success: true, id })
    },
  )

  // ---- Bill requests --------------------------------------------------------
  // GET /api/admin/bill-requests — every PENDING bill request (waiter tapped
  // Request Bill, no admin has dismissed it, session still open), oldest
  // first, each with the session's running total (excl. voided KOTs) so the
  // admin sees the amount at a glance.
  app.get('/admin/bill-requests', async () => {
    const rows = await sql<
      {
        sessionId: number
        tableId: number
        tableNumber: number
        requestedAt: string
        totalPaise: number
      }[]
    >`
      SELECT
        ts.id AS "sessionId",
        t.id AS "tableId",
        t.number AS "tableNumber",
        ts.bill_requested_at AS "requestedAt",
        COALESCE(
          sum(oi.unit_price * oi.quantity) FILTER (WHERE o.status <> 'void'),
          0
        )::int AS "totalPaise"
      FROM table_sessions ts
      JOIN tables t ON t.id = ts.table_id
      LEFT JOIN orders o ON o.session_id = ts.id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE ts.closed_at IS NULL
        AND ts.bill_requested_at IS NOT NULL
        AND ts.bill_request_acked_at IS NULL
      GROUP BY ts.id, t.id
      ORDER BY ts.bill_requested_at
    `
    return rows.map(({ totalPaise, ...row }) => ({
      ...row,
      total: totalPaise / 100,
    }))
  })

  // POST /api/admin/bill-requests/:sessionId/ack — dismiss a bill-request
  // notification. The timestamps stay on the session row (nothing is deleted);
  // the request simply stops being pending. The waiter can raise it again.
  app.post<{ Params: { sessionId: string } }>(
    '/admin/bill-requests/:sessionId/ack',
    async (request, reply) => {
      const sessionId = Number(request.params.sessionId)
      if (!Number.isInteger(sessionId) || sessionId < 1) {
        return reply.code(400).send({ error: 'Invalid session id' })
      }
      const updated = await sql`
        UPDATE table_sessions
        SET bill_request_acked_at = now()
        WHERE id = ${sessionId} AND bill_requested_at IS NOT NULL
        RETURNING id
      `
      if (updated.count === 0) {
        return reply.code(404).send({ error: 'Bill request not found' })
      }
      // Sync every other open admin panel.
      broadcast(ADMIN_CHANNEL, { type: 'bill-request-acked', sessionId })
      return reply.send({ success: true, sessionId })
    },
  )
}

// Registered SEPARATELY from adminRoutes because that plugin's preHandler
// hook reads the Authorization header — which EventSource cannot send. The
// admin panel passes its JWT as a query param instead, verified here by hand
// (same secret, same payload), and the role check still applies.
export async function adminStreamRoutes(app: FastifyInstance) {
  // GET /api/admin/stream?token=<jwt> — long-lived SSE stream of admin floor
  // notifications (bill requests + dismissals). Same shape as the kitchen
  // stream: named 'connected' handshake, 30s comment heartbeats, and clients
  // simply refetch /api/admin/bill-requests on every event.
  app.get<{ Querystring: { token?: string } }>(
    '/admin/stream',
    async (request, reply) => {
      let user: AuthUser
      try {
        user = app.jwt.verify<AuthUser>(request.query.token ?? '')
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }
      if (user.role !== 'admin') {
        return reply.code(403).send({ error: 'Forbidden' })
      }

      const res = reply.raw
      const origin = request.headers.origin ?? '*'
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': origin,
        'X-Accel-Buffering': 'no',
      })

      addClient(ADMIN_CHANNEL, res)
      res.write(
        `event: connected\ndata: ${JSON.stringify({ channel: ADMIN_CHANNEL })}\n\n`,
      )

      const heartbeat = setInterval(() => {
        res.write(': ping\n\n')
      }, 30_000)

      request.raw.on('close', () => {
        clearInterval(heartbeat)
        removeClient(ADMIN_CHANNEL, res)
      })

      reply.hijack()
    },
  )
}
