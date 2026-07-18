import type { FastifyInstance } from 'fastify'
import sql from '../db.js'
import { requireAnyRole } from '../auth.js'

// ---- Response shapes -------------------------------------------------------
interface AccountsSessionSummary {
  sessionId: number
  tableNumber: number
  openedAt: string
  closedAt: string | null // null = the table is still occupied
  total: number // rupees, excluding voided KOTs
}

interface AccountsSessionItem {
  name: string
  quantity: number
  note: string | null
  price: number // rupees, per unit
  lineTotal: number // rupees, price * quantity
}

interface AccountsSessionOrder {
  id: number
  kotNumber: number
  createdAt: string
  status: string // 'pending' | 'done' | 'void'
  items: AccountsSessionItem[]
}

interface AuditRow {
  kotNumber: number
  orderId: number
  tableNumber: number
  createdAt: string
  status: string
  voidReason: string | null
  voidedBy: string | null // username
  total: number // rupees
}

// Accounts API (read-only). Open to the accounts user as well as owner and
// admin — they all need to see a table's bill and run the daily audit.
export async function accountsRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAnyRole('accounts', 'owner', 'admin'))

  // GET /api/accounts/sessions?date=YYYY-MM-DD — every table sitting of a
  // business day (open AND closed), with its total (rupees, excluding voided
  // KOTs). Clearing a table closes the session but never removes it from this
  // list, so the Bill tab keeps the full day's history. A session belongs to
  // the business day of its FIRST order. Defaults to today. Open sessions
  // sort first, then by opening time.
  app.get<{ Querystring: { date?: string } }>(
    '/accounts/sessions',
    async (request, reply) => {
      const dateParam = request.query.date
      if (dateParam !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
        return reply.code(400).send({ error: 'date must be YYYY-MM-DD' })
      }

      const rows = await sql<
        {
          session_id: number
          table_number: number
          opened_at: string
          closed_at: string | null
          total_paise: number
        }[]
      >`
        SELECT
          ts.id        AS session_id,
          t.number     AS table_number,
          ts.opened_at,
          ts.closed_at,
          COALESCE(
            SUM(CASE WHEN o.status <> 'void'
                     THEN oi.quantity * oi.unit_price ELSE 0 END),
            0
          )::int       AS total_paise
        FROM table_sessions ts
        JOIN tables t ON t.id = ts.table_id
        JOIN orders o ON o.session_id = ts.id
        LEFT JOIN order_items oi ON oi.order_id = o.id
        GROUP BY ts.id, t.number, ts.opened_at, ts.closed_at
        HAVING MIN(o.business_date)
             = COALESCE(${dateParam ?? null}::date, current_date)
        ORDER BY (ts.closed_at IS NULL) DESC, ts.opened_at
      `

      return rows.map(
        (row): AccountsSessionSummary => ({
          sessionId: row.session_id,
          tableNumber: row.table_number,
          openedAt: row.opened_at,
          closedAt: row.closed_at,
          total: row.total_paise / 100,
        }),
      )
    },
  )

  // GET /api/accounts/sessions/:id — the bill for one sitting, open or closed
  // (a cleared table's bill stays readable forever). Every KOT with its items
  // and line totals. Voided KOTs are INCLUDED (clearly marked) so the accounts
  // user sees a ticket was voided, but EXCLUDED from the session total.
  app.get<{ Params: { id: string } }>(
    '/accounts/sessions/:id',
    async (request, reply) => {
      const sessionId = Number(request.params.id)
      if (!Number.isInteger(sessionId) || sessionId < 1) {
        return reply.code(400).send({ error: 'Invalid session id' })
      }

      const [session] = await sql<
        {
          id: number
          opened_at: string
          closed_at: string | null
          table_number: number
        }[]
      >`
        SELECT ts.id, ts.opened_at, ts.closed_at, t.number AS table_number
        FROM table_sessions ts
        JOIN tables t ON t.id = ts.table_id
        WHERE ts.id = ${sessionId}
      `

      if (!session) {
        return reply.code(404).send({ error: 'Session not found' })
      }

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

      const orderMap = new Map<number, AccountsSessionOrder>()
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
        tableNumber: session.table_number,
        openedAt: session.opened_at,
        closedAt: session.closed_at,
        orders: Array.from(orderMap.values()),
        total,
      }
    },
  )

  // GET /api/accounts/audit?date=YYYY-MM-DD — the next-day verification view.
  // Lists EVERY KOT for the business day in kot_number order, and reports any
  // GAP in the sequence. A non-empty `missing` list is the fraud / destroyed-
  // ticket red flag accounts must investigate. Defaults to today.
  app.get<{ Querystring: { date?: string } }>(
    '/accounts/audit',
    async (request, reply) => {
      const dateParam = request.query.date
      if (dateParam !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
        return reply.code(400).send({ error: 'date must be YYYY-MM-DD' })
      }

      // Resolve the business date once (defaulting to today) so the same value
      // is used for the query and echoed back in the summary.
      const [{ business_date: businessDate }] = await sql<
        { business_date: string }[]
      >`
        SELECT COALESCE(${dateParam ?? null}::date, current_date)::text
          AS business_date
      `

      const rows = await sql<
        {
          kot_number: number
          order_id: number
          table_number: number
          created_at: string
          status: string
          void_reason: string | null
          voided_by: string | null
          total_paise: number
        }[]
      >`
        SELECT
          o.kot_number,
          o.id          AS order_id,
          t.number      AS table_number,
          o.created_at,
          o.status,
          o.void_reason,
          au.username   AS voided_by,
          COALESCE(SUM(oi.quantity * oi.unit_price), 0)::int AS total_paise
        FROM orders o
        JOIN table_sessions ts ON ts.id = o.session_id
        JOIN tables         t  ON t.id = ts.table_id
        LEFT JOIN order_items oi ON oi.order_id = o.id
        LEFT JOIN admin_users au ON au.id = o.voided_by
        WHERE o.business_date = ${businessDate}
        GROUP BY o.kot_number, o.id, t.number, o.created_at, o.status,
                 o.void_reason, au.username
        ORDER BY o.kot_number
      `

      const orders = rows.map(
        (row): AuditRow => ({
          kotNumber: row.kot_number,
          orderId: row.order_id,
          tableNumber: row.table_number,
          createdAt: row.created_at,
          status: row.status,
          voidReason: row.void_reason,
          voidedBy: row.voided_by,
          total: row.total_paise / 100,
        }),
      )

      // Gap detection: every integer between the lowest and highest KOT number
      // that has no row is "missing" — normally none.
      const present = new Set(orders.map((o) => o.kotNumber))
      const minKot = orders.length ? orders[0].kotNumber : null
      const maxKot = orders.length ? orders[orders.length - 1].kotNumber : null
      const missing: number[] = []
      if (minKot !== null && maxKot !== null) {
        for (let n = minKot; n <= maxKot; n++) {
          if (!present.has(n)) missing.push(n)
        }
      }

      return {
        orders,
        summary: {
          date: businessDate,
          minKot,
          maxKot,
          count: orders.length,
          missing,
        },
      }
    },
  )
}
