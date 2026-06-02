import { useEffect, useState } from 'react'
import TableCard from './TableCard'
import { getTables } from '../api'
import type { OwnerTable } from '../api'

// Floor view auto-refreshes on this interval (ms) by re-polling the tables.
const REFRESH_MS = 30_000

type FloorViewProps = {
  now: number
  onUnauthorized: () => void
  onOpenTable: (table: OwnerTable) => void
}

export default function FloorView({
  now,
  onUnauthorized,
  onOpenTable,
}: FloorViewProps) {
  const [tables, setTables] = useState<OwnerTable[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // Initial load + auto-refresh every 30s. The fetch awaits before any
  // setState, so renders are never updated synchronously inside the effect.
  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const data = await getTables()
        if (cancelled) return
        setTables(data)
        setError(null)
      } catch (err) {
        if (cancelled) return
        if (err instanceof Error && err.message === 'unauthorized') {
          onUnauthorized()
          return
        }
        setError('Could not load tables')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    const id = window.setInterval(load, REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [onUnauthorized])

  const occupiedCount = tables.filter((t) => t.status === 'occupied').length

  return (
    <div className="px-4 py-4">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-xl font-bold text-slate-900">Floor</h2>
        <span className="text-sm text-slate-400">
          {occupiedCount} of {tables.length} occupied
        </span>
      </div>

      {loading ? (
        <p className="mt-10 text-center text-sm text-slate-400">Loading…</p>
      ) : error ? (
        <p className="mt-10 text-center text-sm text-rose-500">{error}</p>
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {tables.map((table) => (
            <TableCard
              key={table.id}
              table={table}
              now={now}
              onClick={onOpenTable}
            />
          ))}
        </div>
      )}
    </div>
  )
}
