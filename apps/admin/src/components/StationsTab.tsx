import { useEffect, useState } from 'react'
import {
  getMenuItems,
  getStations,
  reassignStation,
  type MenuItem,
  type Station,
} from '../api'

type StationsTabProps = {
  onUnauthorized: () => void
}

export default function StationsTab({ onUnauthorized }: StationsTabProps) {
  const [stations, setStations] = useState<Station[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [selectedItem, setSelectedItem] = useState('')
  const [targetStation, setTargetStation] = useState('')

  async function refresh() {
    try {
      const [stationList, menuItems] = await Promise.all([
        getStations(),
        getMenuItems(),
      ])
      setStations(stationList)
      setItems(menuItems)
      setError(null)
    } catch (err) {
      if (err instanceof Error && err.message === 'unauthorized') {
        onUnauthorized()
        return
      }
      setError(err instanceof Error ? err.message : 'Failed to load stations')
    }
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [stationList, menuItems] = await Promise.all([
          getStations(),
          getMenuItems(),
        ])
        if (cancelled) return
        setStations(stationList)
        setItems(menuItems)
        setError(null)
      } catch (err) {
        if (cancelled) return
        if (err instanceof Error && err.message === 'unauthorized') {
          onUnauthorized()
          return
        }
        setError(err instanceof Error ? err.message : 'Failed to load stations')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [onUnauthorized])

  async function handleReassign(e: React.FormEvent) {
    e.preventDefault()
    const itemId = Number(selectedItem)
    const stationId = Number(targetStation)
    if (!itemId || !stationId) {
      setError('Pick an item and a target station')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await reassignStation(itemId, stationId)
      await refresh()
      setSelectedItem('')
      setTargetStation('')
    } catch (err) {
      if (err instanceof Error && err.message === 'unauthorized') {
        onUnauthorized()
        return
      }
      setError(err instanceof Error ? err.message : 'Reassign failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h2 className="mb-4 text-lg font-bold text-slate-900">Stations</h2>

      {error && (
        <div className="mb-4 rounded-lg bg-rose-50 px-4 py-2 text-sm font-medium text-rose-600">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stations.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="text-base font-semibold text-slate-900">
                  {s.name}
                </div>
                <div className="mt-1 text-sm text-slate-400">
                  {s.itemCount} item{s.itemCount === 1 ? '' : 's'}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h3 className="text-sm font-bold text-slate-900">
              Reassign a menu item to a different station
            </h3>
            <form
              onSubmit={handleReassign}
              className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]"
            >
              <select
                value={selectedItem}
                onChange={(e) => setSelectedItem(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
                required
              >
                <option value="" disabled>
                  Select menu item…
                </option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} — currently {it.station}
                  </option>
                ))}
              </select>
              <select
                value={targetStation}
                onChange={(e) => setTargetStation(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
                required
              >
                <option value="" disabled>
                  Move to station…
                </option>
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
              >
                Reassign
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  )
}
