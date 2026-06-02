// Single source of truth for talking to the Fastify server from the kitchen
// display. Both the server URL and the station name are read ONCE from Vite env
// vars so neither is ever hardcoded inside a component.
const API_BASE = import.meta.env.VITE_API_BASE_URL

// In production each screen sets its station via VITE_STATION_NAME. For local
// previewing, a ?station=Tandoor URL param overrides that default so one dev
// server can show any station by just changing the URL.
const STATION_OVERRIDE =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('station')
    : null
const STATION = STATION_OVERRIDE ?? import.meta.env.VITE_STATION_NAME

if (!API_BASE) {
  console.warn(
    'VITE_API_BASE_URL is not set — create apps/kitchen/.env (see .env.example).',
  )
}
if (!STATION) {
  console.warn(
    'VITE_STATION_NAME is not set — create apps/kitchen/.env (see .env.example).',
  )
}

// The station this screen is responsible for (e.g. 'Indian').
export const station = STATION ?? 'Unknown'

// Build a full API URL from a path, e.g. apiUrl('/api/orders/1/done').
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`
}

// The SSE endpoint this screen subscribes to for live orders.
export function streamUrl(): string {
  return apiUrl(`/api/kitchen/stream?station=${encodeURIComponent(station)}`)
}

// One line of an order as pushed down the SSE stream by the server.
export interface KitchenOrderItem {
  name: string
  qty: number
  note: string | null
}

// The order payload broadcast to a station (see POST /api/orders).
export interface KitchenOrder {
  orderId: number
  tableNumber: number
  items: KitchenOrderItem[]
  createdAt: string
}

// Tell the server an order has been cooked. Throws on a non-2xx response so the
// caller can keep the card on screen and let the chef try again.
export async function markOrderDone(orderId: number): Promise<void> {
  const res = await fetch(apiUrl(`/api/orders/${orderId}/done`), {
    method: 'POST',
  })
  if (!res.ok) {
    throw new Error(`Failed to mark order done (HTTP ${res.status})`)
  }
}
