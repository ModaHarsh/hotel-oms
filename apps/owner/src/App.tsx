import { useEffect, useState } from 'react'
import Login from './components/Login'
import FloorView from './components/FloorView'
import TableDetail from './components/TableDetail'
import SummaryPanel from './components/SummaryPanel'
import { clearToken } from './api'
import type { OwnerTable } from './api'

type Tab = 'floor' | 'summary'

export default function App() {
  const [authed, setAuthed] = useState(false)
  const [tab, setTab] = useState<Tab>('floor')
  const [selectedTable, setSelectedTable] = useState<OwnerTable | null>(null)
  // Ticks every second so "time since first order" labels stay current.
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!authed) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [authed])

  // Called when any request returns 401 (e.g. expired token) — drop to login.
  function handleUnauthorized() {
    clearToken()
    setSelectedTable(null)
    setAuthed(false)
  }

  if (!authed) {
    return <Login onSuccess={() => setAuthed(true)} />
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="mx-auto flex min-h-screen max-w-md flex-col bg-slate-100">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
          <h1 className="text-lg font-bold text-slate-900">OMS Owner</h1>
          <button
            onClick={handleUnauthorized}
            className="text-sm font-medium text-slate-400"
          >
            Sign out
          </button>
        </header>

        <main className="flex-1 overflow-y-auto pb-20">
          {tab === 'floor' ? (
            <FloorView
              now={now}
              onUnauthorized={handleUnauthorized}
              onOpenTable={setSelectedTable}
            />
          ) : (
            <SummaryPanel onUnauthorized={handleUnauthorized} />
          )}
        </main>

        {/* Bottom tab bar */}
        <nav className="fixed inset-x-0 bottom-0 mx-auto flex max-w-md border-t border-slate-200 bg-white">
          <button
            onClick={() => setTab('floor')}
            className={
              tab === 'floor'
                ? 'flex-1 py-3 text-sm font-semibold text-amber-600'
                : 'flex-1 py-3 text-sm font-medium text-slate-400'
            }
          >
            Floor
          </button>
          <button
            onClick={() => setTab('summary')}
            className={
              tab === 'summary'
                ? 'flex-1 py-3 text-sm font-semibold text-amber-600'
                : 'flex-1 py-3 text-sm font-medium text-slate-400'
            }
          >
            Summary
          </button>
        </nav>
      </div>

      {selectedTable && (
        <TableDetail
          table={selectedTable}
          now={now}
          onClose={() => setSelectedTable(null)}
          onUnauthorized={handleUnauthorized}
        />
      )}
    </div>
  )
}
