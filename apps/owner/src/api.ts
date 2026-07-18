// Single source of truth for talking to the Fastify server from the owner
// dashboard. The base URL is read ONCE from a Vite env var and never hardcoded.
const API_BASE = import.meta.env.VITE_API_BASE_URL

if (!API_BASE) {
  console.warn(
    'VITE_API_BASE_URL is not set — create apps/owner/.env (see .env.example).',
  )
}

// The JWT lives in memory only (NOT localStorage). A page refresh clears it and
// sends the owner back to the login screen — acceptable for a dashboard.
let authToken: string | null = null

export function getToken(): string | null {
  return authToken
}

export function clearToken(): void {
  authToken = null
}

// ---- Types -----------------------------------------------------------------
export interface AuthUser {
  id: number
  username: string
  role: 'owner' | 'admin'
}

export interface OwnerTable {
  id: number
  number: number
  status: 'free' | 'occupied'
  sessionId: number | null
  openedAt: string | null
}

export interface SessionItem {
  name: string
  quantity: number
  note: string | null
  price: number
  lineTotal: number
}

export interface SessionOrder {
  id: number
  round: number
  kotNumber: number | null // null for pre-KOT legacy rounds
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

export interface SummaryData {
  totalOrders: number
  topItems: { name: string; qty: number }[]
  ordersByHour: { hour: number; count: number }[]
}

// ---- Requests --------------------------------------------------------------
export async function login(
  username: string,
  password: string,
): Promise<AuthUser> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!res.ok) {
    throw new Error('Invalid username or password')
  }
  const data = (await res.json()) as { token: string; user: AuthUser }
  authToken = data.token
  return data.user
}

// Authenticated GET. Throws 'unauthorized' on a 401 so the app can log out.
async function authedGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
  })
  if (res.status === 401) {
    authToken = null
    throw new Error('unauthorized')
  }
  if (!res.ok) {
    throw new Error(`Request failed (HTTP ${res.status})`)
  }
  return (await res.json()) as T
}

export function getTables(): Promise<OwnerTable[]> {
  return authedGet<OwnerTable[]>('/api/owner/tables')
}

export function getTableSession(tableId: number): Promise<SessionDetail> {
  return authedGet<SessionDetail>(`/api/owner/tables/${tableId}/session`)
}

export function getSummary(): Promise<SummaryData> {
  return authedGet<SummaryData>('/api/owner/summary')
}
