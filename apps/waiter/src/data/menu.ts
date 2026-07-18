// The menu is no longer hardcoded here — it is fetched from the Fastify server
// via src/api.ts (GET /api/menu). This file now only holds the cart line type
// and re-exports the menu types so existing component imports keep working.

import type { MenuItem, MenuOption, MenuOptionGroup } from '../api'

export type { MenuItem, MenuOption, MenuOptionGroup }

// A single line in the waiter's current order.
//   * optionIds/optionNames — the tap-to-choose selections (one per group),
//     ids for the server, names for display ("Paneer · Extra crisp").
//   * unitPrice — the per-unit price resolved from the selection (a priced
//     variant replaces the base price). Display-only; the server re-prices
//     every line itself on submit.
//   * note — the waiter's FREE TEXT only, never a choice.
export type CartLine = {
  item: MenuItem
  quantity: number
  optionIds: number[]
  optionNames: string[]
  unitPrice: number
  note: string
}
