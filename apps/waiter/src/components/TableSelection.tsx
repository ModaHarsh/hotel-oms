import { useEffect, useState } from 'react'
import { fetchTables } from '../api'
import type { RestaurantTable } from '../api'

type TableSelectionProps = {
  onSelect: (tableNumber: number) => void
}

// The table grid comes from GET /api/tables — the same list the admin panel
// manages — so a table added (or removed) there shows up here immediately.
// Occupied tables stay selectable (waiters add rounds to seated tables); the
// amber dot is just a glanceable floor state.
export default function TableSelection({ onSelect }: TableSelectionProps) {
  const [tables, setTables] = useState<RestaurantTable[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  function loadTables() {
    fetchTables()
      .then((rows) => {
        setTables(rows)
        setError(null)
      })
      .catch((err: unknown) =>
        setError(
          err instanceof Error ? err.message : 'Failed to load tables.',
        ),
      )
      .finally(() => setLoading(false))
  }

  function retry() {
    setLoading(true)
    setError(null)
    loadTables()
  }

  useEffect(() => {
    loadTables()
  }, [])

  return (
    <div className="h-screen bg-slate-100">
      <div className="mx-auto flex h-screen max-w-[420px] flex-col overflow-hidden bg-slate-50 shadow-xl">
        <header className="shrink-0 bg-white border-b border-slate-200 px-4 pt-6 pb-4">
          <p className="text-xs font-medium uppercase tracking-wide text-amber-500">
            Waiter
          </p>
          <h1 className="text-xl font-semibold text-slate-900">
            Select a table
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Tap the table you're taking an order for.
          </p>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-5">
          {loading ? (
            <div className="mt-16 flex flex-col items-center gap-3">
              <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-slate-200 border-t-amber-500" />
              <p className="text-sm text-slate-400">Loading tables…</p>
            </div>
          ) : error ? (
            <div className="mt-16 flex flex-col items-center gap-3 px-6 text-center">
              <p className="text-sm font-medium text-rose-500">{error}</p>
              <button
                onClick={retry}
                className="rounded-full bg-amber-500 px-4 py-1.5 text-sm font-medium text-white active:scale-95"
              >
                Try again
              </button>
            </div>
          ) : tables.length === 0 ? (
            <p className="mt-10 text-center text-sm text-slate-400">
              No tables set up yet — add them in the admin panel.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-3">
              {tables.map((table) => (
                <button
                  key={table.id}
                  onClick={() => onSelect(table.number)}
                  className="relative flex aspect-square items-center justify-center rounded-2xl border border-slate-200 bg-white text-lg font-bold text-slate-700 shadow-sm transition-colors active:scale-95 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-600"
                >
                  {table.number}
                  {table.status === 'occupied' && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400" />
                  )}
                </button>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
