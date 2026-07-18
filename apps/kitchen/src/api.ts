// Single source of truth for talking to the Fastify server from the kitchen
// display. The server URL is read ONCE from a Vite env var so it is never
// hardcoded inside a component. The app no longer reads VITE_STATION_NAME —
// this is the single combined head-chef screen showing every station.
const API_BASE = import.meta.env.VITE_API_BASE_URL

if (!API_BASE) {
  console.warn(
    'VITE_API_BASE_URL is not set — create apps/kitchen/.env (see .env.example).',
  )
}

// Build a full API URL from a path, e.g. apiUrl('/api/kitchen/active').
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`
}

// The single combined SSE endpoint carrying every station's items.
export function streamUrl(): string {
  return apiUrl('/api/kitchen/stream')
}

// One lane cell = one order_item, tagged with its order context and station.
// This is both the shape of GET /api/kitchen/active rows and what we build
// from the SSE 'order' payload's items.
export interface KitchenItem {
  orderId: number
  orderItemId: number
  kotNumber: number | null
  tableNumber: number
  createdAt: string
  station: string
  name: string
  qty: number
  note: string | null
}

// The SSE payloads broadcast on the kitchen channel (see server routes).
export interface OrderEvent {
  type: 'order'
  orderId: number
  kotNumber: number | null
  tableNumber: number
  createdAt: string
  items: {
    orderItemId: number
    name: string
    qty: number
    note: string | null
    station: string
  }[]
}

export interface ItemDoneEvent {
  type: 'item-done'
  orderId: number
  orderItemId: number
}

export interface OrderDoneEvent {
  type: 'order-done'
  orderId: number
}

export interface VoidEvent {
  type: 'void'
  orderId: number
}

export type KitchenEvent = OrderEvent | ItemDoneEvent | OrderDoneEvent | VoidEvent

// Every currently pending item, so a freshly loaded (or reconnected) screen can
// rebuild its full lane state.
export async function fetchActiveItems(): Promise<KitchenItem[]> {
  const res = await fetch(apiUrl('/api/kitchen/active'))
  if (!res.ok) {
    throw new Error(`Failed to load active items (HTTP ${res.status})`)
  }
  return (await res.json()) as KitchenItem[]
}

// Tell the server a single dish has been cooked. Throws on a non-2xx response
// so the caller can keep the cell on screen and let the chef try again.
export async function markItemDone(
  orderId: number,
  orderItemId: number,
): Promise<void> {
  const res = await fetch(
    apiUrl(`/api/orders/${orderId}/items/${orderItemId}/done`),
    { method: 'POST' },
  )
  if (!res.ok) {
    throw new Error(`Failed to mark item done (HTTP ${res.status})`)
  }
}
