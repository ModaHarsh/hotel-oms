import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ackBillRequest,
  adminStreamUrl,
  clearToken,
  getBillRequests,
  type BillRequest,
} from './api'
import Login from './components/Login'
import MenuTab from './components/MenuTab'
import TablesTab from './components/TablesTab'
import StationsTab from './components/StationsTab'
import LiveTablesTab from './components/LiveTablesTab'

type Tab = 'menu' | 'tables' | 'stations' | 'live'

const TABS: { id: Tab; label: string }[] = [
  { id: 'menu', label: 'Menu' },
  { id: 'tables', label: 'Tables' },
  { id: 'stations', label: 'Stations' },
  { id: 'live', label: 'Live Tables' },
]

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

// Short attention chime for a new bill request. Best-effort: browsers may
// block audio before any user interaction, and that's fine — the banner and
// toast carry the notification regardless.
function playChime() {
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.2, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5)
    osc.start()
    osc.stop(ctx.currentTime + 0.5)
    osc.onended = () => void ctx.close()
  } catch {
    // No audio — the visual notification is enough.
  }
}

export default function App() {
  const [authed, setAuthed] = useState(false)
  const [tab, setTab] = useState<Tab>('menu')

  // ---- Bill requests (app-level: the banner shows on EVERY tab) ------------
  const [billRequests, setBillRequests] = useState<BillRequest[]>([])
  // Which table Live Tables should auto-select (set by a banner's View button).
  const [liveFocusTableId, setLiveFocusTableId] = useState<number | null>(null)
  // Transient pop-up for a request that just arrived over the stream.
  const [billToast, setBillToast] = useState<{
    tableNumber: number
  } | null>(null)
  const toastTimer = useRef<number | null>(null)

  const handleUnauthorized = useCallback(() => {
    clearToken()
    setAuthed(false)
  }, [])

  const refreshBillRequests = useCallback(() => {
    getBillRequests()
      .then(setBillRequests)
      .catch((err: unknown) => {
        if (err instanceof Error && err.message === 'unauthorized') {
          handleUnauthorized()
        }
        // Other failures: keep the last known list; the stream/next refetch
        // will catch us up.
      })
  }, [handleUnauthorized])

  // Live notifications: subscribe to the admin SSE stream while logged in.
  // Every event triggers a refetch (the list endpoint is the source of truth);
  // a brand-new request additionally pops a toast and chimes. onerror closes
  // and reconnects after 3s, same pattern as the kitchen screen.
  useEffect(() => {
    if (!authed) return
    let source: EventSource | null = null
    let reconnectTimer: number | undefined
    let disposed = false

    refreshBillRequests()

    function connect() {
      const url = adminStreamUrl()
      if (!url || disposed) return
      source = new EventSource(url)
      source.onopen = () => refreshBillRequests()
      source.onmessage = (event) => {
        refreshBillRequests()
        try {
          const data = JSON.parse(event.data as string) as {
            type?: string
            tableNumber?: number
          }
          if (data.type === 'bill-request' && data.tableNumber !== undefined) {
            setBillToast({ tableNumber: data.tableNumber })
            if (toastTimer.current !== null) {
              window.clearTimeout(toastTimer.current)
            }
            toastTimer.current = window.setTimeout(
              () => setBillToast(null),
              6000,
            )
            playChime()
          }
        } catch {
          // Unparseable event — the refetch above already synced the list.
        }
      }
      source.onerror = () => {
        source?.close()
        reconnectTimer = window.setTimeout(connect, 3000)
      }
    }
    connect()

    return () => {
      disposed = true
      source?.close()
      window.clearTimeout(reconnectTimer)
    }
  }, [authed, refreshBillRequests])

  function signOut() {
    clearToken()
    setAuthed(false)
    setBillRequests([])
  }

  function viewBillRequest(req: BillRequest) {
    setLiveFocusTableId(req.tableId)
    setTab('live')
    setBillToast(null)
  }

  async function dismissBillRequest(sessionId: number) {
    try {
      await ackBillRequest(sessionId)
    } catch (err) {
      if (err instanceof Error && err.message === 'unauthorized') {
        handleUnauthorized()
        return
      }
    }
    refreshBillRequests()
  }

  if (!authed) {
    return <Login onSuccess={() => setAuthed(true)} />
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold uppercase tracking-widest text-indigo-500">
              OMS
            </span>
            <span className="text-sm font-semibold text-slate-400">
              Admin panel
            </span>
          </div>
          <button
            onClick={signOut}
            className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-200"
          >
            Sign out
          </button>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 px-4 sm:px-6">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                tab === t.id
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              {t.label}
              {t.id === 'live' && billRequests.length > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {billRequests.length}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      {billRequests.length > 0 && (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto max-w-6xl space-y-1.5 px-4 py-2.5 sm:px-6">
            {billRequests.map((req) => (
              <div
                key={req.sessionId}
                className="flex flex-wrap items-center gap-x-3 gap-y-1"
              >
                <span className="text-base leading-none">🔔</span>
                <span className="text-sm font-semibold text-amber-900">
                  Table {req.tableNumber} asked for the bill
                </span>
                <span className="text-sm text-amber-700">
                  ₹{req.total} · {formatTime(req.requestedAt)}
                </span>
                <span className="ml-auto flex gap-2">
                  <button
                    onClick={() => viewBillRequest(req)}
                    className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-600"
                  >
                    View table
                  </button>
                  <button
                    onClick={() => void dismissBillRequest(req.sessionId)}
                    className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-300 hover:bg-amber-100"
                  >
                    Dismiss
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {tab === 'menu' && <MenuTab onUnauthorized={handleUnauthorized} />}
        {tab === 'tables' && <TablesTab onUnauthorized={handleUnauthorized} />}
        {tab === 'stations' && (
          <StationsTab onUnauthorized={handleUnauthorized} />
        )}
        {tab === 'live' && (
          <LiveTablesTab
            key={liveFocusTableId ?? 'live'}
            onUnauthorized={handleUnauthorized}
            billRequests={billRequests}
            focusTableId={liveFocusTableId}
            onTableCleared={refreshBillRequests}
          />
        )}
      </main>

      {billToast && (
        <div className="fixed right-4 top-4 z-40">
          <button
            onClick={() => {
              const req = billRequests.find(
                (r) => r.tableNumber === billToast.tableNumber,
              )
              if (req) viewBillRequest(req)
              else setBillToast(null)
            }}
            className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-xl transition hover:bg-slate-800"
          >
            <span className="text-base">🔔</span>
            Table {billToast.tableNumber} asked for the bill
          </button>
        </div>
      )}
    </div>
  )
}
