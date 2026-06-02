import { useEffect, useState } from 'react'
import TopBar from './components/TopBar'
import OrderCard from './components/OrderCard'
import CompletedBar from './components/CompletedBar'
import { markOrderDone, station, streamUrl } from './api'
import type { KitchenOrder } from './api'

// Wait this long before reconnecting a dropped SSE stream.
const RECONNECT_MS = 3000
// How many completed orders to keep visible in the bottom strip.
const COMPLETED_LIMIT = 5

export default function App() {
  const [activeOrders, setActiveOrders] = useState<KitchenOrder[]>([])
  const [completedOrders, setCompletedOrders] = useState<KitchenOrder[]>([])
  const [connected, setConnected] = useState(false)
  // Orders currently being marked done (so the DONE button can show "Saving…").
  const [completingIds, setCompletingIds] = useState<Set<number>>(new Set())
  // Ticks every second to keep the clock and "x min ago" labels fresh.
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  // Live SSE connection to this station's stream, with auto-reconnect.
  useEffect(() => {
    let source: EventSource | null = null
    let reconnectTimer: number | undefined
    let stopped = false

    function connect() {
      source = new EventSource(streamUrl())

      source.onopen = () => setConnected(true)

      // Default (unnamed) events carry new orders. The server's named
      // 'connected' handshake event does not trigger onmessage.
      source.onmessage = (event) => {
        try {
          const order = JSON.parse(event.data) as KitchenOrder
          setActiveOrders((prev) =>
            prev.some((o) => o.orderId === order.orderId)
              ? prev
              : [order, ...prev],
          )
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

    connect()

    return () => {
      stopped = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      source?.close()
    }
  }, [])

  async function handleDone(order: KitchenOrder) {
    setCompletingIds((prev) => new Set(prev).add(order.orderId))
    try {
      await markOrderDone(order.orderId)
      setActiveOrders((prev) => prev.filter((o) => o.orderId !== order.orderId))
      setCompletedOrders((prev) => [order, ...prev].slice(0, COMPLETED_LIMIT))
    } catch (err) {
      // Keep the card on screen so the chef can try again.
      console.error(err)
    } finally {
      setCompletingIds((prev) => {
        const next = new Set(prev)
        next.delete(order.orderId)
        return next
      })
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#1a1a2e] text-white">
      <TopBar
        station={station}
        now={now}
        connected={connected}
        activeCount={activeOrders.length}
      />

      <main className="flex-1 overflow-y-auto px-4 py-3">
        {activeOrders.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-3xl font-semibold text-slate-500">
              No active orders
            </p>
            <p className="mt-2 text-xl text-slate-600">
              New orders for {station} will appear here instantly.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))] [grid-auto-rows:min-content]">
            {activeOrders.map((order) => (
              <OrderCard
                key={order.orderId}
                order={order}
                now={now}
                completing={completingIds.has(order.orderId)}
                onDone={handleDone}
              />
            ))}
          </div>
        )}
      </main>

      <CompletedBar orders={completedOrders} />
    </div>
  )
}
