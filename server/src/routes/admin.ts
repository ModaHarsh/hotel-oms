import type { FastifyInstance, FastifyReply } from 'fastify'
import sql from '../db.js'
import { requireRole } from '../auth.js'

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

// Money helpers — the API speaks rupees, the DB stores integer paise.
const toPaise = (rupees: number) => Math.round(rupees * 100)

function mapMenuItem(row: MenuItemRow) {
  return { ...row, price: row.price / 100 }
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
  // GET /api/admin/menu-items — every item (available AND unavailable).
  app.get('/admin/menu-items', async () => {
    const rows = await sql<MenuItemRow[]>`
      SELECT m.id, m.name, m.description, m.price, m.category,
             m.station_id AS "stationId", s.name AS station, m.available
      FROM menu_items m
      JOIN stations s ON s.id = m.station_id
      ORDER BY m.id
    `
    return rows.map(mapMenuItem)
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
      return reply.send({ success: true, id })
    },
  )
}
