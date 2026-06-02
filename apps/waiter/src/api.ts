// Single source of truth for talking to the Fastify server.
// The base URL is read ONCE from the Vite env var so the server address lives
// in exactly one place and is never hardcoded inside a component.
const API_BASE = import.meta.env.VITE_API_BASE_URL

if (!API_BASE) {
  console.warn(
    'VITE_API_BASE_URL is not set — create apps/waiter/.env (see .env.example).',
  )
}

// Shape of a menu item as returned by GET /api/menu.
export interface MenuItem {
  id: number
  name: string
  price: number
  category: string
  station: string
  available: boolean
}

// Build a full API URL from a path, e.g. apiUrl('/api/menu').
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`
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
export interface OrderItemInput {
  menuItemId: number
  quantity: number
  note?: string
}

// Request body for POST /api/orders.
export interface PlaceOrderBody {
  tableNumber: number
  items: OrderItemInput[]
}

// Send a confirmed order to the kitchen. Resolves on success, throws on any
// network error or non-2xx response so the caller can show a retry toast.
export async function placeOrder(body: PlaceOrderBody): Promise<unknown> {
  const res = await fetch(apiUrl('/api/orders'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    throw new Error(`Failed to send order (HTTP ${res.status})`)
  }
  return res.json()
}
