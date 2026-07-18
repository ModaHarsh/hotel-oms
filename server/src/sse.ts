import type { ServerResponse } from 'node:http'

// The single channel every kitchen screen now subscribes to. The four (now
// five) per-station screens have collapsed into one combined head-chef screen,
// so instead of broadcasting a separate payload per station we broadcast every
// item — each tagged with its station — on this one channel.
export const KITCHEN_CHANNEL = 'kitchen'

// The channel every open admin panel subscribes to (GET /api/admin/stream).
// Carries floor notifications — today that is bill requests from the waiter
// app (and their dismissals), so every admin screen updates live.
export const ADMIN_CHANNEL = 'admin'

// A connected kitchen screen is just the raw HTTP response we keep open and
// stream events down. One client per open EventSource connection.
export type SSEClient = ServerResponse

// All currently connected kitchen screens, grouped by station name.
// e.g. 'Indian' -> { <screen A>, <screen B> }. A station with no screen open
// simply has no entry (or an empty set we prune).
const clientsByStation = new Map<string, Set<SSEClient>>()

// Register a newly connected screen for a station.
export function addClient(station: string, res: SSEClient): void {
  let clients = clientsByStation.get(station)
  if (!clients) {
    clients = new Set<SSEClient>()
    clientsByStation.set(station, clients)
  }
  clients.add(res)
}

// Drop a screen when it disconnects. Prunes the station entry once empty.
export function removeClient(station: string, res: SSEClient): void {
  const clients = clientsByStation.get(station)
  if (!clients) return
  clients.delete(res)
  if (clients.size === 0) {
    clientsByStation.delete(station)
  }
}

// Push a JSON event to every screen connected to a station. Sent as a default
// (unnamed) SSE event so the kitchen app's EventSource `onmessage` handler
// fires. Does nothing if no screen is currently listening for that station.
export function broadcast(station: string, data: unknown): void {
  const clients = clientsByStation.get(station)
  if (!clients || clients.size === 0) return

  const payload = `data: ${JSON.stringify(data)}\n\n`
  for (const res of clients) {
    res.write(payload)
  }
}

// How many screens are currently connected for a station (handy for testing).
export function clientCount(station: string): number {
  return clientsByStation.get(station)?.size ?? 0
}
