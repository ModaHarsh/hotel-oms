import type { FastifyInstance } from 'fastify'
import sql from '../db.js'
import { requireAuth } from '../auth.js'

// ---- Response shapes -------------------------------------------------------
interface OwnerTable {
  id: number
  number: number
  status: 'free' | 'occupied'
  sessionId: number | null
  openedAt: string | null
}

interface SessionItem {
  name: string
  quantity: number
  note: string | null
  price: number // rupees, per unit
  lineTotal: number // rupees, price * quantity
}

interface SessionOrder {
  id: number
  round: number
  kotNumber: number
  createdAt: string
  status: string
  items: SessionItem[]
}

// Owner dashboard API (read-only). Every route requires a valid JWT.
export async function ownerRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth)

  // GET /api/owner/me — confirms the token and echoes the logged-in user.
  app.get('/owner/me', async (request) => ({ user: request.user }))

  // GET /api/owner/tables — every table with its current (open) session, if any.
  app.get('/owner/tables', async () => {
    const rows = await sql<
      {
        id: number
        number: number
        status: 'free' | 'occupied'
        session_id: number | null
        opened_at: string | null
      }[]
    >`
      SELECT t.id, t.number, t.status, ts.id AS session_id, ts.opened_at
      FROM tables t
      LEFT JOIN table_sessions ts
        ON ts.table_id = t.id AND ts.closed_at IS NULL
      ORDER BY t.number
    `

    return rows.map(
      (row): OwnerTable => ({
        id: row.id,
        number: row.number,
        status: row.status,
        sessionId: row.session_id,
        openedAt: row.opened_at,
      }),
    )
  })

  // GET /api/owner/tables/:id/session — full order history for the table's
  // current open session: every item, quantity, note, which round it came in,
  // exact timestamp, plus a running total value for the sitting.
  app.get<{ Params: { id: string } }>(
    '/owner/tables/:id/session',
    async (request, reply) => {
      const tableId = Number(request.params.id)
      if (!Number.isInteger(tableId) || tableId < 1) {
        return reply.code(400).send({ error: 'Invalid table id' })
      }

      const [session] = await sql<
        { id: number; table_id: number; number: number; opened_at: string }[]
      >`
        SELECT ts.id, ts.table_id, t.number, ts.opened_at
        FROM table_sessions ts
        JOIN tables t ON t.id = ts.table_id
        WHERE ts.table_id = ${tableId} AND ts.closed_at IS NULL
        ORDER BY ts.opened_at DESC
        LIMIT 1
      `
      if (!session) {
        return reply.code(404).send({ error: 'No open session for this table' })
      }

      // All items across all orders in this session, oldest first.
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

      // Group rows into orders, assigning a 1-based round number per order.
      const orderMap = new Map<number, SessionOrder>()
      let total = 0
      for (const row of rows) {
        let order = orderMap.get(row.order_id)
        if (!order) {
          order = {
            id: row.order_id,
            round: orderMap.size + 1,
            kotNumber: row.kot_number,
            createdAt: row.created_at,
            status: row.status,
            items: [],
          }
          orderMap.set(row.order_id, order)
        }
        const price = row.price / 100
        const lineTotal = price * row.quantity
        total += lineTotal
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
        tableId: session.table_id,
        tableNumber: session.number,
        openedAt: session.opened_at,
        orders: Array.from(orderMap.values()),
        total,
      }
    },
  )

  // GET /api/owner/summary — today's totals, top items, and orders-by-hour.
  app.get('/owner/summary', async () => {
    const [{ count: totalOrders }] = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count
      FROM orders
      WHERE created_at >= date_trunc('day', now())
    `

    const topItems = await sql<{ name: string; qty: number }[]>`
      SELECT m.name, SUM(oi.quantity)::int AS qty
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      JOIN menu_items m ON m.id = oi.menu_item_id
      WHERE o.created_at >= date_trunc('day', now())
      GROUP BY m.name
      ORDER BY qty DESC
      LIMIT 5
    `

    const ordersByHour = await sql<{ hour: number; count: number }[]>`
      SELECT EXTRACT(HOUR FROM created_at)::int AS hour, count(*)::int AS count
      FROM orders
      WHERE created_at >= date_trunc('day', now())
      GROUP BY hour
      ORDER BY hour
    `

    return { totalOrders, topItems, ordersByHour }
  })
}
