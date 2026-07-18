import type { FastifyInstance } from 'fastify'
import sql from '../db.js'
import { addClient, removeClient, KITCHEN_CHANNEL } from '../sse.js'

// How often to send a keep-alive comment so proxies/load balancers don't drop
// an otherwise-idle SSE connection.
const HEARTBEAT_MS = 30_000

export async function kitchenRoutes(app: FastifyInstance) {
  // GET /api/kitchen/stream
  // A long-lived Server-Sent Events stream. The single head-chef screen opens
  // one of these and listens — every new order (all stations) is pushed down.
  // A ?station query param is still accepted but ignored, so any old per-station
  // client keeps working: it just subscribes to the one combined channel.
  app.get<{ Querystring: { station?: string } }>(
    '/kitchen/stream',
    async (request, reply) => {
      const res = reply.raw

      // SSE response headers. We reflect the caller's Origin so the kitchen app
      // (served from its own Vite port in dev) can open the stream cross-origin;
      // in production it is same-origin behind Nginx. No credentials are used.
      const origin = request.headers.origin ?? '*'
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': origin,
        // Tell Nginx not to buffer this response (matches the infra SSE config).
        'X-Accel-Buffering': 'no',
      })

      // Register this screen on the single combined kitchen channel so
      // POST /api/orders can broadcast to it.
      addClient(KITCHEN_CHANNEL, res)

      // Immediate handshake. Named 'connected' so it is NOT treated as an order
      // by the client's onmessage handler — it only listens for default events.
      res.write(`event: connected\ndata: ${JSON.stringify({ channel: KITCHEN_CHANNEL })}\n\n`)

      // Keep-alive heartbeat (an SSE comment line — ignored by EventSource).
      const heartbeat = setInterval(() => {
        res.write(': ping\n\n')
      }, HEARTBEAT_MS)

      // Clean up when the screen disconnects (tab closed, network drop, etc.).
      request.raw.on('close', () => {
        clearInterval(heartbeat)
        removeClient(KITCHEN_CHANNEL, res)
      })

      // Hand the raw socket over to us — Fastify will not try to send its own
      // response or run onSend hooks for this request.
      reply.hijack()
    },
  )

  // GET /api/kitchen/active
  // Reconnect-safe rehydrate: returns every CURRENTLY PENDING line item so a
  // freshly loaded (or reconnected) head-chef screen can rebuild its full state
  // before/while it reattaches to the SSE stream. No auth, exactly like the
  // stream itself. Shape mirrors the SSE 'order' items, flattened with each
  // item's order context.
  app.get('/kitchen/active', async () => {
    const rows = await sql<
      {
        orderId: number
        kotNumber: number
        tableNumber: number
        createdAt: string
        orderItemId: number
        name: string
        qty: number
        note: string | null
        station: string
      }[]
    >`
      SELECT
        o.id          AS "orderId",
        o.kot_number  AS "kotNumber",
        t.number      AS "tableNumber",
        o.created_at  AS "createdAt",
        oi.id         AS "orderItemId",
        m.name        AS name,
        oi.quantity   AS qty,
        oi.note       AS note,
        s.name        AS station
      FROM order_items oi
      JOIN orders         o  ON o.id = oi.order_id
      JOIN table_sessions ts ON ts.id = o.session_id
      JOIN tables         t  ON t.id = ts.table_id
      JOIN menu_items     m  ON m.id = oi.menu_item_id
      JOIN stations       s  ON s.id = m.station_id
      WHERE oi.status = 'pending'
        AND o.status NOT IN ('done', 'void')
        AND ts.closed_at IS NULL
      ORDER BY o.created_at, oi.id
    `
    return rows
  })
}
