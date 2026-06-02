import type { FastifyInstance } from 'fastify'
import { addClient, removeClient } from '../sse.js'

// How often to send a keep-alive comment so proxies/load balancers don't drop
// an otherwise-idle SSE connection.
const HEARTBEAT_MS = 30_000

export async function kitchenRoutes(app: FastifyInstance) {
  // GET /api/kitchen/stream?station=Indian
  // A long-lived Server-Sent Events stream. Each kitchen screen opens one of
  // these and then just listens — new orders for its station are pushed down.
  app.get<{ Querystring: { station?: string } }>(
    '/kitchen/stream',
    async (request, reply) => {
      const station = request.query.station?.trim()
      if (!station) {
        return reply.code(400).send({ error: 'station query param is required' })
      }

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

      // Register this screen so POST /api/orders can broadcast to it.
      addClient(station, res)

      // Immediate handshake. Named 'connected' so it is NOT treated as an order
      // by the client's onmessage handler — it only listens for default events.
      res.write(`event: connected\ndata: ${JSON.stringify({ station })}\n\n`)

      // Keep-alive heartbeat (an SSE comment line — ignored by EventSource).
      const heartbeat = setInterval(() => {
        res.write(': ping\n\n')
      }, HEARTBEAT_MS)

      // Clean up when the screen disconnects (tab closed, network drop, etc.).
      request.raw.on('close', () => {
        clearInterval(heartbeat)
        removeClient(station, res)
      })

      // Hand the raw socket over to us — Fastify will not try to send its own
      // response or run onSend hooks for this request.
      reply.hijack()
    },
  )
}
