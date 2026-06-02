import { useEffect, useState } from 'react'
import {
  addTable,
  clearTable,
  deleteTable,
  getTables,
  type Table,
} from '../api'

type TablesTabProps = {
  onUnauthorized: () => void
}

export default function TablesTab({ onUnauthorized }: TablesTabProps) {
  const [tables, setTables] = useState<Table[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [newNumber, setNewNumber] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  async function refresh() {
    try {
      const rows = await getTables()
      setTables(rows)
      setError(null)
    } catch (err) {
      if (err instanceof Error && err.message === 'unauthorized') {
        onUnauthorized()
        return
      }
      setError(err instanceof Error ? err.message : 'Failed to load tables')
    }
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const rows = await getTables()
        if (cancelled) return
        setTables(rows)
        setError(null)
      } catch (err) {
        if (cancelled) return
        if (err instanceof Error && err.message === 'unauthorized') {
          onUnauthorized()
          return
        }
        setError(err instanceof Error ? err.message : 'Failed to load tables')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [onUnauthorized])

  async function runAction(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      await refresh()
      return true
    } catch (err) {
      if (err instanceof Error && err.message === 'unauthorized') {
        onUnauthorized()
        return false
      }
      setError(err instanceof Error ? err.message : 'Action failed')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    const num = Number(newNumber)
    if (!Number.isInteger(num) || num < 1) {
      setError('Enter a valid table number')
      return
    }
    const ok = await runAction(() => addTable(num))
    if (ok) setNewNumber('')
  }

  async function confirmDelete() {
    if (confirmDeleteId === null) return
    const id = confirmDeleteId
    setConfirmDeleteId(null)
    await runAction(() => deleteTable(id))
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">
          Tables{' '}
          <span className="text-sm font-normal text-slate-400">
            ({tables.length})
          </span>
        </h2>
        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            placeholder="Table #"
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
            className="w-28 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
          >
            + Add table
          </button>
        </form>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-rose-50 px-4 py-2 text-sm font-medium text-rose-600">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {tables.map((t) => (
            <div
              key={t.id}
              className={`rounded-xl border p-4 ${
                t.status === 'occupied'
                  ? 'border-emerald-200 bg-emerald-50'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold text-slate-900">
                  {t.number}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    t.status === 'occupied'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {t.status}
                </span>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => runAction(() => clearTable(t.id))}
                  disabled={busy || t.status !== 'occupied'}
                  className="flex-1 rounded-lg bg-amber-100 px-2 py-1.5 text-xs font-semibold text-amber-700 disabled:opacity-40"
                >
                  Clear
                </button>
                <button
                  onClick={() => setConfirmDeleteId(t.id)}
                  disabled={busy}
                  className="flex-1 rounded-lg bg-rose-50 px-2 py-1.5 text-xs font-semibold text-rose-600 disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmDeleteId !== null && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Remove table?</h3>
            <p className="mt-2 text-sm text-slate-500">
              Tables with past sessions can’t be removed (their history is kept).
              Clear the table instead if it’s currently in use.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={busy}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
