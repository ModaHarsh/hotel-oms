import { useCallback, useEffect, useRef, useState } from 'react'
import TopBar from './components/TopBar'
import Lane from './components/Lane'
import { fetchActiveItems, markItemDone, streamUrl } from './api'
import type { KitchenEvent, KitchenItem } from './api'
import { STATION_ORDER } from './stations'

// Wait this long before reconnecting a dropped SSE stream.
const RECONNECT_MS = 3000

// Merge new items into the current list, de-duping by orderItemId (an SSE
// 'order' can race the /active rehydrate and deliver the same item twice).
function mergeItems(prev: KitchenItem[], incoming: KitchenItem[]): KitchenItem[] {
  const seen = new Set(prev.map((item) => item.orderItemId))
  const fresh = incoming.filter((item) => !seen.has(item.orderItemId))
  return fresh.length === 0 ? prev : [...prev, ...fresh]
}

export default function App() {
  // Every pending item across all stations, as flat cells. Lanes are derived
  // from this at render time by grouping on item.station.
  const [items, setItems] = useState<KitchenItem[]>([])
  const [connected, setConnected] = useState(false)
  // Items currently being marked done (so the DONE button can show "Saving…").
  const [completingIds, setCompletingIds] = useState<Set<number>>(new Set())
  // Ticks every second to keep the clock and "x min ago" labels fresh.
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  // Mirror of `items` so rehydrate can snapshot the pre-fetch state without
  // being recreated on every render.
  const itemsRef = useRef<KitchenItem[]>(items)
  useEffect(() => {
    itemsRef.current = items
  }, [items])

  // Full-state rehydrate from GET /api/kitchen/active. Runs on mount and after
  // every (re)connect, so nothing placed during an outage is lost. The server
  // list is authoritative for everything that existed before the fetch: cells
  // it no longer lists (done/voided during the outage) are dropped. Items that
  // arrive over SSE while the fetch is in flight are kept — they are newer
  // than the server snapshot, not stale.
  const rehydrate = useCallback(async () => {
    const beforeFetch = new Set(itemsRef.current.map((i) => i.orderItemId))
    try {
      const active = await fetchActiveItems()
      const activeIds = new Set(active.map((i) => i.orderItemId))
      setItems((prev) => {
        const kept = prev.filter(
          (i) => activeIds.has(i.orderItemId) || !beforeFetch.has(i.orderItemId),
        )
        return mergeItems(kept, active)
      })
    } catch (err) {
      // The screen keeps its current cells; the next reconnect retries.
      console.error(err)
    }
  }, [])

  // Live SSE connection to the single combined kitchen stream, with
  // auto-reconnect. The named 'connected' handshake event never triggers
  // onmessage (it is a named event), so it is ignored by design.
  useEffect(() => {
    let source: EventSource | null = null
    let reconnectTimer: number | undefined
    let stopped = false

    function connect() {
      source = new EventSource(streamUrl())

      // Every successful (re)open re-syncs the full pending list, so orders
      // fired while the screen was disconnected are recovered.
      source.onopen = () => {
        setConnected(true)
        void rehydrate()
      }

      // Default (unnamed) events carry the kitchen payloads.
      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as KitchenEvent
          switch (payload.type) {
            case 'order':
              setItems((prev) =>
                mergeItems(
                  prev,
                  payload.items.map((item) => ({
                    orderId: payload.orderId,
                    orderItemId: item.orderItemId,
                    kotNumber: payload.kotNumber,
                    tableNumber: payload.tableNumber,
                    createdAt: payload.createdAt,
                    station: item.station,
                    name: item.name,
                    qty: item.qty,
                    note: item.note,
                  })),
                ),
              )
              break
            case 'item-done':
              setItems((prev) =>
                prev.filter((item) => item.orderItemId !== payload.orderItemId),
              )
              break
            case 'order-done':
            case 'void':
              setItems((prev) =>
                prev.filter((item) => item.orderId !== payload.orderId),
              )
              break
          }
        } catch {
          // Ignore malformed payloads rather than crashing the screen.
        }
      }

      // EventSource fires onerror on any drop; we close and retry ourselves so
      // the reconnect delay is predictable and we can show an indicator.
      source.onerror = () => {
        setConnected(false)
        source?.close()
        if (!stopped) {
          reconnectTimer = window.setTimeout(connect, RECONNECT_MS)
        }
      }
    }

    // Seed the lanes first, then open the stream (onopen re-syncs anyway, so a
    // race between the two can only de-dupe, never drop).
    void rehydrate().then(() => {
      if (!stopped) connect()
    })

    return () => {
      stopped = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      source?.close()
    }
  }, [rehydrate])

  async function handleDone(item: KitchenItem) {
    setCompletingIds((prev) => new Set(prev).add(item.orderItemId))
    try {
      await markItemDone(item.orderId, item.orderItemId)
      // Remove locally right away — the broadcast will also confirm.
      setItems((prev) =>
        prev.filter((i) => i.orderItemId !== item.orderItemId),
      )
    } catch (err) {
      // Keep the cell on screen so the chef can try again.
      console.error(err)
    } finally {
      setCompletingIds((prev) => {
        const next = new Set(prev)
        next.delete(item.orderItemId)
        return next
      })
    }
  }

  // Group flat cells into lanes. The five known stations always render (even
  // empty); any unknown station that ever appears gets its own grey lane.
  const itemsByStation = new Map<string, KitchenItem[]>()
  for (const item of items) {
    const lane = itemsByStation.get(item.station)
    if (lane) {
      lane.push(item)
    } else {
      itemsByStation.set(item.station, [item])
    }
  }
  const extraStations = [...itemsByStation.keys()].filter(
    (station) => !STATION_ORDER.includes(station),
  )
  const lanes = [...STATION_ORDER, ...extraStations]

  return (
    <div className="flex h-screen flex-col bg-[#1a1a2e] text-white">
      <TopBar now={now} connected={connected} activeCount={items.length} />

      <main className="flex min-h-0 flex-1 gap-2 p-2">
        {lanes.map((station) => (
          <Lane
            key={station}
            station={station}
            items={itemsByStation.get(station) ?? []}
            now={now}
            completingIds={completingIds}
            onDone={handleDone}
          />
        ))}
      </main>
    </div>
  )
}
