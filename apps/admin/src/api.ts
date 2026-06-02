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

export interface MenuItem {
  id: number
  name: string
  description: string | null
  price: number // rupees
  category: string
  stationId: number
  station: string
  available: boolean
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
