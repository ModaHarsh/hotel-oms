// Single source of truth for talking to the Fastify server from the accounts
// app. The base URL is read ONCE from a Vite env var and never hardcoded.
const API_BASE = import.meta.env.VITE_API_BASE_URL

if (!API_BASE) {
  console.warn(
    'VITE_API_BASE_URL is not set — create apps/accounts/.env (see .env.example).',
  )
}

// The JWT lives in memory only (NOT localStorage). A page refresh clears it and
// sends the accounts user back to the login screen — acceptable for a terminal
// that stays open all shift.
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
  role: 'owner' | 'admin' | 'accounts'
}

// The roles the accounts endpoints accept (requireAnyRole on the server).
const ALLOWED_ROLES: AuthUser['role'][] = ['accounts', 'owner', 'admin']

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
  if (!ALLOWED_ROLES.includes(data.user.role)) {
    throw new Error('This login cannot access the accounts view')
  }
  authToken = data.token
  return data.user
}

// Authenticated GET. Throws 'unauthorized' on a 401 so the app can log out.
export async function authedGet<T>(path: string): Promise<T> {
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

// ---- Accounts data views ---------------------------------------------------
// All prices below arrive from the API already converted to rupees.

export interface AccountsSessionSummary {
  sessionId: number
  tableNumber: number
  openedAt: string
  closedAt: string | null // null = the table is still occupied
  total: number // rupees, excludes voided KOTs
}

export interface AccountsSessionItem {
  name: string
  quantity: number
  note: string | null
  price: number // rupees, per unit
  lineTotal: number // rupees
}

export interface AccountsSessionOrder {
  id: number
  kotNumber: number | null
  createdAt: string
  status: string // 'pending' | 'done' | 'void'
  items: AccountsSessionItem[]
}

export interface AccountsSession {
  sessionId: number
  tableNumber: number
  openedAt: string
  closedAt: string | null // null = still open
  orders: AccountsSessionOrder[]
  total: number // rupees, excludes voided KOTs
}

export interface AuditRow {
  kotNumber: number
  orderId: number
  tableNumber: number
  createdAt: string
  status: string // 'pending' | 'done' | 'void'
  voidReason: string | null
  voidedBy: string | null // username of who voided it
  total: number // rupees
}

export interface AuditSummary {
  date: string
  minKot: number | null
  maxKot: number | null
  count: number
  missing: number[] // any gap in the day's KOT sequence — the fraud check
}

export interface AuditReport {
  orders: AuditRow[]
  summary: AuditSummary
}

// Every sitting of a business day — open AND closed — so cleared tables never
// disappear from the Bill tab.
export function getAccountsSessions(
  date: string,
): Promise<AccountsSessionSummary[]> {
  return authedGet<AccountsSessionSummary[]>(
    `/api/accounts/sessions?date=${encodeURIComponent(date)}`,
  )
}

export function getAccountsSession(
  sessionId: number,
): Promise<AccountsSession> {
  return authedGet<AccountsSession>(`/api/accounts/sessions/${sessionId}`)
}

export function getAudit(date: string): Promise<AuditReport> {
  return authedGet<AuditReport>(
    `/api/accounts/audit?date=${encodeURIComponent(date)}`,
  )
}
