// The menu is no longer hardcoded here — it is fetched from the Fastify server
// via src/api.ts (GET /api/menu). This file now only holds the cart line type
// and re-exports MenuItem so existing component imports keep working.

import type { MenuItem } from '../api'

export type { MenuItem }

// A single line in the waiter's current order.
export type CartLine = {
  item: MenuItem
  quantity: number
  note: string
}
