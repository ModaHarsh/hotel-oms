import type { FastifyReply, FastifyRequest } from 'fastify'

// The shape of our JWT payload. Augmenting @fastify/jwt makes request.user and
// jwtSign/jwtVerify strongly typed across the server.
export interface AuthUser {
  userId: number
  username: string
  role: 'owner' | 'admin' | 'accounts'
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AuthUser
    user: AuthUser
  }
}

// preHandler hook: require a valid Bearer JWT. On success the decoded payload is
// attached to request.user by @fastify/jwt. On any failure (missing header,
// expired/invalid token) we respond 401 and stop the request.
export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify()
  } catch {
    return reply.code(401).send({ error: 'Unauthorized' })
  }
}

// preHandler factory: require a valid JWT AND a specific role (e.g. admin-only
// routes). Used by the admin panel routes in a later step.
export function requireRole(role: AuthUser['role']) {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
    if (request.user.role !== role) {
      return reply.code(403).send({ error: 'Forbidden' })
    }
  }
}

// preHandler factory: require a valid JWT AND any one of several roles (e.g. the
// accounts routes, reachable by the accounts user, owner, or admin). The
// multi-role counterpart to requireRole.
export function requireAnyRole(...roles: string[]) {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
    if (!roles.includes(request.user.role)) {
      return reply.code(403).send({ error: 'Forbidden' })
    }
  }
}
