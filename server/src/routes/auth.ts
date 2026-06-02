import type { FastifyInstance } from 'fastify'
import bcrypt from 'bcryptjs'
import sql from '../db.js'
import type { AuthUser } from '../auth.js'

interface LoginBody {
  username: string
  password: string
}

interface AdminUserRow {
  id: number
  username: string
  password_hash: string
  role: AuthUser['role']
}

export async function authRoutes(app: FastifyInstance) {
  // POST /api/auth/login — exchange username + password for a 24h JWT.
  // Security note: every failure path returns the SAME 401 with no detail, so
  // an attacker can't tell whether the username or the password was wrong.
  app.post<{ Body: LoginBody }>('/auth/login', async (request, reply) => {
    const { username, password } = request.body ?? ({} as LoginBody)

    if (typeof username !== 'string' || typeof password !== 'string') {
      return reply.code(401).send({ error: 'Invalid credentials' })
    }

    const [user] = await sql<AdminUserRow[]>`
      SELECT id, username, password_hash, role
      FROM admin_users
      WHERE username = ${username}
    `
    if (!user) {
      return reply.code(401).send({ error: 'Invalid credentials' })
    }

    const passwordOk = await bcrypt.compare(password, user.password_hash)
    if (!passwordOk) {
      return reply.code(401).send({ error: 'Invalid credentials' })
    }

    const token = await reply.jwtSign(
      { userId: user.id, username: user.username, role: user.role },
      { expiresIn: '24h' },
    )

    return reply.send({
      token,
      user: { id: user.id, username: user.username, role: user.role },
    })
  })
}
