// Single source of truth for talking to the Fastify server from the admin
// panel. The base URL is read ONCE from a Vite env var and never hardcoded.
const API_BASE = import.meta.env.VITE_API_BASE_URL

if (!API_BASE) {
  console.warn(
    'VITE_API_BASE_URL is not set — create apps/admin/.env (see .env.example).',
  )
}

// JWT held in memory only (NOT localStorage); a refresh returns to login.
let authToken: string | null = null

export function clearToken(): void {
  authToken = null
}

// ---- Types -----------------------------------------------------------------
export interface AuthUser {
  id: number
  username: string
  role: 'owner' | 'admin'
}

// One tappable waiter choice. price (rupees) set = a priced VARIANT that
// replaces the item's base price; null = a same-price flavour. Unavailable
// options stay listed here (the waiter menu hides them) so they can be
// re-enabled with one click.
export interface ItemOption {
  id: number
  name: string
  price: number | null
  available: boolean
}

export interface ItemOptionGroup {
  id: number
  name: string
  options: ItemOption[]
}

export interface MenuItem {
  id: number
  name: string
  description: string | null
  price: number // rupees
  category: string
  stationId: number
  station: string
  available: boolean
  optionGroups: ItemOptionGroup[]
}

export interface Station {
  id: number
  name: string
  itemCount: number
}

export interface Table {
  id: number
  number: number
  status: 'free' | 'occupied'
}

export interface MenuItemInput {
  name: string
  description: string
  price: number
  category: string
  stationId: number
  available: boolean
}

// ---- Core request helper ---------------------------------------------------
async function request<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  if (authToken) headers.Authorization = `Bearer ${authToken}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })

  if (res.status === 401) {
    authToken = null
    throw new Error('unauthorized')
  }

  const data = (await res.json().catch(() => null)) as
    | (T & { error?: string })
    | null

  if (!res.ok) {
    throw new Error(data?.error ?? `Request failed (HTTP ${res.status})`)
  }
  return data as T
}

// ---- Auth ------------------------------------------------------------------
export async function login(
  username: string,
  password: string,
): Promise<AuthUser> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!res.ok) throw new Error('Invalid username or password')
  const data = (await res.json()) as { token: string; user: AuthUser }
  if (data.user.role !== 'admin') {
    throw new Error('This account is not an admin')
  }
  authToken = data.token
  return data.user
}

// ---- Menu items ------------------------------------------------------------
export const getMenuItems = () => request<MenuItem[]>('/api/admin/menu-items')

export const createMenuItem = (item: MenuItemInput) =>
  request<MenuItem>('/api/admin/menu-items', { method: 'POST', body: item })

export const updateMenuItem = (id: number, item: MenuItemInput) =>
  request<MenuItem>(`/api/admin/menu-items/${id}`, { method: 'PUT', body: item })

export const deleteMenuItem = (id: number) =>
  request<{ success: true; id: number }>(`/api/admin/menu-items/${id}`, {
    method: 'DELETE',
  })

export const reassignStation = (id: number, stationId: number) =>
  request<MenuItem>(`/api/admin/menu-items/${id}/station`, {
    method: 'PUT',
    body: { stationId },
  })

// ---- Item options (tap-to-choose groups) -------------------------------------
// Edits here never touch fired orders — order lines carry captured prices.
export const addOptionGroup = (itemId: number, name: string) =>
  request<ItemOptionGroup>(`/api/admin/menu-items/${itemId}/option-groups`, {
    method: 'POST',
    body: { name },
  })

export const deleteOptionGroup = (groupId: number) =>
  request<{ success: true; id: number }>(`/api/admin/option-groups/${groupId}`, {
    method: 'DELETE',
  })

// price: rupees for a priced variant, null for a same-price flavour.
export const addOption = (groupId: number, name: string, price: number | null) =>
  request<ItemOption>(`/api/admin/option-groups/${groupId}/options`, {
    method: 'POST',
    body: { name, price },
  })

export const updateOption = (
  optionId: number,
  patch: { name?: string; price?: number | null; available?: boolean },
) =>
  request<ItemOption>(`/api/admin/options/${optionId}`, {
    method: 'PATCH',
    body: patch,
  })

export const deleteOption = (optionId: number) =>
  request<{ success: true; id: number }>(`/api/admin/options/${optionId}`, {
    method: 'DELETE',
  })

// ---- Stations --------------------------------------------------------------
export const getStations = () => request<Station[]>('/api/admin/stations')

// ---- Tables ----------------------------------------------------------------
export const getTables = () => request<Table[]>('/api/admin/tables')

export const addTable = (number: number) =>
  request<Table>('/api/admin/tables', { method: 'POST', body: { number } })

export const deleteTable = (id: number) =>
  request<{ success: true; id: number }>(`/api/admin/tables/${id}`, {
    method: 'DELETE',
  })

export const clearTable = (id: number) =>
  request<{ success: true; id: number }>(`/api/admin/tables/${id}/clear`, {
    method: 'POST',
  })

// ---- Live tables (session view + void) ---------------------------------------
// The session detail comes from the OWNER endpoint — admin tokens pass
// requireAuth, so the admin panel can reuse it rather than duplicating a route.
export interface SessionItem {
  name: string
  quantity: number
  note: string | null
  price: number // rupees
  lineTotal: number // rupees
}

export interface SessionOrder {
  id: number
  round: number
  kotNumber: number | null
  createdAt: string
  status: string // 'pending' | 'done' | 'void'
  items: SessionItem[]
}

export interface SessionDetail {
  sessionId: number
  tableId: number
  tableNumber: number
  openedAt: string
  orders: SessionOrder[]
  total: number
}

export const getTableSession = (tableId: number) =>
  request<SessionDetail>(`/api/owner/tables/${tableId}/session`)

// Void a KOT (admin-only on the server). The reason is mandatory and audited.
export const voidOrder = (orderId: number, reason: string) =>
  request<{ success: true; orderId: number }>(`/api/orders/${orderId}/void`, {
    method: 'POST',
    body: { reason },
  })

// ---- Bill requests -----------------------------------------------------------
// A waiter tapped "Request bill". Pending until an admin dismisses it or the
// table is cleared. The bill itself is produced in separate software — this is
// purely the notification flow.
export interface BillRequest {
  sessionId: number
  tableId: number
  tableNumber: number
  requestedAt: string
  total: number // rupees, session total excl. voided KOTs
}

export const getBillRequests = () =>
  request<BillRequest[]>('/api/admin/bill-requests')

export const ackBillRequest = (sessionId: number) =>
  request<{ success: true; sessionId: number }>(
    `/api/admin/bill-requests/${sessionId}/ack`,
    { method: 'POST' },
  )

// URL for the admin SSE stream. EventSource cannot send an Authorization
// header, so the JWT travels as a query param (verified server-side, same
// secret + role check). Null when not logged in.
export function adminStreamUrl(): string | null {
  if (!authToken) return null
  return `${API_BASE}/api/admin/stream?token=${encodeURIComponent(authToken)}`
}
