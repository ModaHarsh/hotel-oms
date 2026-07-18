// Single source of truth for talking to the Fastify server.
// The base URL is read ONCE from the Vite env var so the server address lives
// in exactly one place and is never hardcoded inside a component.
const API_BASE = import.meta.env.VITE_API_BASE_URL

if (!API_BASE) {
  console.warn(
    'VITE_API_BASE_URL is not set — create apps/waiter/.env (see .env.example).',
  )
}

// One tappable choice inside an option group. A non-null price (rupees)
// REPLACES the item's base price when chosen; null means the choice doesn't
// change the price (a flavour). Only available options are returned.
export interface MenuOption {
  id: number
  name: string
  price: number | null
  available: boolean
}

// A named, single-select, MANDATORY group of choices for one item
// (e.g. Dosa → "Variant", Pasta → "Pasta" + "Sauce").
export interface MenuOptionGroup {
  id: number
  name: string
  options: MenuOption[]
}

// Shape of a menu item as returned by GET /api/menu.
export interface MenuItem {
  id: number
  name: string
  price: number // base price (the cheapest variant when priced options exist)
  category: string
  station: string
  available: boolean
  optionGroups: MenuOptionGroup[]
}

// Build a full API URL from a path, e.g. apiUrl('/api/menu').
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`
}

// A restaurant table as returned by GET /api/tables. The selection screen
// renders exactly this list — tables the admin adds/removes appear/disappear
// here, nothing is hardcoded client-side.
export interface RestaurantTable {
  id: number
  number: number
  status: 'free' | 'occupied'
}

// Fetch the live table list for the selection screen.
export async function fetchTables(): Promise<RestaurantTable[]> {
  const res = await fetch(apiUrl('/api/tables'))
  if (!res.ok) {
    throw new Error(`Failed to load tables (HTTP ${res.status})`)
  }
  return (await res.json()) as RestaurantTable[]
}

// Fetch the full menu from the server.
export async function fetchMenu(): Promise<MenuItem[]> {
  const res = await fetch(apiUrl('/api/menu'))
  if (!res.ok) {
    throw new Error(`Failed to load menu (HTTP ${res.status})`)
  }
  return (await res.json()) as MenuItem[]
}

// One line of an order as the server expects it (POST /api/orders).
// optionIds are the tap-to-choose selections (one per option group). The
// note carries ONLY the waiter's free text — the server composes the stored
// note from the chosen option names itself, and prices the line itself.
export interface OrderItemInput {
  menuItemId: number
  quantity: number
  optionIds?: number[]
  note?: string
}

// Request body for POST /api/orders.
export interface PlaceOrderBody {
  tableNumber: number
  items: OrderItemInput[]
}

// What POST /api/orders returns — we surface kotNumber in the success toast.
export interface PlacedOrder {
  id: number
  sessionId: number
  tableNumber: number
  kotNumber: number
  status: string
  createdAt: string
}

// Send a confirmed order to the kitchen. Resolves on success, throws on any
// network error or non-2xx response so the caller can show a retry toast.
export async function placeOrder(body: PlaceOrderBody): Promise<PlacedOrder> {
  const res = await fetch(apiUrl('/api/orders'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    throw new Error(`Failed to send order (HTTP ${res.status})`)
  }
  return (await res.json()) as PlacedOrder
}

// ---- Table session history (GET /api/tables/:number/session) ---------------
// Everything already fired at a table this sitting. Prices arrive in rupees.
export interface SessionOrderItem {
  name: string
  quantity: number
  note: string | null
  price: number // rupees, per unit
  lineTotal: number // rupees
}

export interface SessionOrder {
  id: number
  kotNumber: number | null
  createdAt: string
  status: string // 'pending' | 'done' | 'void'
  items: SessionOrderItem[]
}

export interface TableSession {
  sessionId: number | null // null = no open session (clean empty state)
  tableNumber: number
  openedAt: string | null
  orders: SessionOrder[]
  total: number // rupees, excludes voided KOTs (server-computed)
  billRequestedAt: string | null // set once the waiter has requested the bill
}

export async function getTableSession(
  tableNumber: number,
): Promise<TableSession> {
  const res = await fetch(apiUrl(`/api/tables/${tableNumber}/session`))
  if (!res.ok) {
    throw new Error(`Failed to load table history (HTTP ${res.status})`)
  }
  return (await res.json()) as TableSession
}

// Ask for the table's bill (POST /api/tables/:number/request-bill). The
// request pops up on the admin panel — the bill itself is produced elsewhere.
export async function requestBill(
  tableNumber: number,
): Promise<{ requestedAt: string }> {
  const res = await fetch(apiUrl(`/api/tables/${tableNumber}/request-bill`), {
    method: 'POST',
  })
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as {
      error?: string
    } | null
    throw new Error(data?.error ?? `Failed to request bill (HTTP ${res.status})`)
  }
  return (await res.json()) as { requestedAt: string }
}
