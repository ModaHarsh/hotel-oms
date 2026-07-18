import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import { healthRoutes } from './routes/health.js'
import { menuRoutes } from './routes/menu.js'
import { orderRoutes } from './routes/orders.js'
import { kitchenRoutes } from './routes/kitchen.js'
import { authRoutes } from './routes/auth.js'
import { ownerRoutes } from './routes/owner.js'
import { adminRoutes, adminStreamRoutes } from './routes/admin.js'
import { accountsRoutes } from './routes/accounts.js'

const PORT = Number(process.env.PORT ?? 3001)

// GOLDEN RULE: the allowed CORS origin is config, never a hardcoded literal.
// Defaults to the Vite dev server so the waiter app can call the API locally.
// Accepts a comma-separated list for multiple app origins.
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:5173'

// Secret for signing/verifying login JWTs. Must be set in production.
const JWT_SECRET = process.env.JWT_SECRET ?? 'dev-only-insecure-secret'

const app = Fastify({ logger: true })

await app.register(cors, {
  origin: CORS_ORIGIN.split(',').map((origin) => origin.trim()),
})

await app.register(jwt, { secret: JWT_SECRET })

await app.register(healthRoutes, { prefix: '/api' })
await app.register(menuRoutes, { prefix: '/api' })
await app.register(orderRoutes, { prefix: '/api' })
await app.register(kitchenRoutes, { prefix: '/api' })
await app.register(authRoutes, { prefix: '/api' })
await app.register(ownerRoutes, { prefix: '/api' })
await app.register(adminRoutes, { prefix: '/api' })
await app.register(adminStreamRoutes, { prefix: '/api' })
await app.register(accountsRoutes, { prefix: '/api' })

try {
  await app.listen({ port: PORT, host: '0.0.0.0' })
} catch (err) {
  app.log.error(err)
  process.exit(1)
}
