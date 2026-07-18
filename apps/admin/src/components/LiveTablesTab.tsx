import { useCallback, useEffect, useState } from 'react'
import {
  getTables,
  getTableSession,
  voidOrder,
  type SessionDetail,
  type Table,
} from '../api'

type LiveTablesTabProps = {
  onUnauthorized: () => void
}

// Manager view of live service: pick an occupied table, see its current
// session's KOTs, and void a ticket (with a mandatory, audited reason).
export default function LiveTablesTab({ onUnauthorized }: LiveTablesTabProps) {
  const [tables, setTables] = useState<Table[]>([])
  const [loadingTables, setLoadingTables] = useState(true)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  // Loaded session tagged with the table it belongs to — a tag mismatch with
  // the current selection renders as "loading" instead of stale data.
  const [session, setSession] = useState<{
    tableId: number
    detail: SessionDetail | null
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  // The order being voided (modal open), its reason text, and in-flight state.
  const [voidTarget, setVoidTarget] = useState<{
    orderId: number
    kotNumber: number | null
  } | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voiding, setVoiding] = useState(false)

  const handleError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof Error && err.message === 'unauthorized') {
        onUnauthorized()
        return
      }
      setError(err instanceof Error ? err.message : fallback)
    },
    [onUnauthorized],
  )

  // All state updates happen inside async callbacks (never synchronously in an
  // effect body) — loading states are derived instead of flipped by hand.
  const refreshTables = useCallback(() => {
    getTables()
      .then(setTables)
      .catch((err: unknown) => handleError(err, 'Failed to load tables'))
      .finally(() => setLoadingTables(false))
  }, [handleError])

  const refreshSession = useCallback(
    (tableId: number) => {
      getTableSession(tableId)
        .then((detail) => {
          setSession({ tableId, detail })
          setError(null)
        })
        .catch((err: unknown) => {
          setSession({ tableId, detail: null })
          handleError(err, 'Failed to load this table’s session')
        })
    },
    [handleError],
  )

  useEffect(() => {
    refreshTables()
  }, [refreshTables])

  useEffect(() => {
    if (selectedId !== null) refreshSession(selectedId)
  }, [selectedId, refreshSession])

  // Loading whenever the loaded session doesn't match the selected table yet.
  const currentSession =
    session?.tableId === selectedId ? session.detail : undefined
  const loadingSession = selectedId !== null && currentSession === undefined

  const occupied = tables.filter((t) => t.status === 'occupied')

  function openVoidModal(orderId: number, kotNumber: number | null) {
    setVoidReason('')
    setVoidTarget({ orderId, kotNumber })
  }

  async function confirmVoid() {
    if (!voidTarget || !voidReason.trim()) return
    setVoiding(true)
    try {
      await voidOrder(voidTarget.orderId, voidReason.trim())
      setVoidTarget(null)
      // Refresh so the ticket shows as voided immediately.
      if (selectedId !== null) refreshSession(selectedId)
    } catch (err) {
      // Keep the modal open so the manager can retry or cancel.
      handleError(err, 'Failed to void the KOT')
    } finally {
      setVoiding(false)
    }
  }

  // The displayed total excludes voided KOTs (the owner endpoint's total
  // still includes them).
  const displayTotal = currentSession
    ? currentSession.orders
        .filter((o) => o.status !== 'void')
        .reduce(
          (sum, o) => sum + o.items.reduce((s, i) => s + i.lineTotal, 0),
          0,
        )
    : 0

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">
          Live tables{' '}
          <span className="text-sm font-normal text-slate-400">
            ({occupied.length} occupied)
          </span>
        </h2>
        <button
          onClick={() => {
            refreshTables()
            if (selectedId !== null) refreshSession(selectedId)
          }}
          className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-200"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-rose-50 px-4 py-2 text-sm font-medium text-rose-600">
          {error}
        </div>
      )}

      {loadingTables ? (
        <p className="text-slate-400">Loading…</p>
      ) : occupied.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-400">
          No occupied tables right now.
        </p>
      ) : (
        <div className="mb-6 flex flex-wrap gap-2">
          {occupied.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelectedId(t.id)}
              className={`rounded-xl border px-4 py-2 text-sm font-bold transition ${
                selectedId === t.id
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
              }`}
            >
              Table {t.number}
            </button>
          ))}
        </div>
      )}

      {selectedId !== null && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          {loadingSession ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Loading session…
            </p>
          ) : currentSession ? (
            <>
              <div className="mb-3 flex items-baseline justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Table {currentSession.tableNumber} — current session
                </h3>
                <span className="text-sm text-slate-500">
                  Total (excl. voided):{' '}
                  <span className="font-bold text-slate-900">
                    ₹{displayTotal}
                  </span>
                </span>
              </div>

              <ul className="space-y-3">
                {currentSession.orders.map((order) => {
                  const isVoid = order.status === 'void'
                  return (
                    <li
                      key={order.id}
                      className={`rounded-xl border p-3 ${
                        isVoid
                          ? 'border-slate-100 bg-slate-50 opacity-60'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                              isVoid
                                ? 'bg-slate-100 text-slate-400 line-through'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            KOT #{order.kotNumber ?? '—'}
                          </span>
                          <span
                            className={`text-xs font-semibold uppercase ${
                              isVoid
                                ? 'text-rose-500'
                                : order.status === 'done'
                                  ? 'text-emerald-600'
                                  : 'text-slate-400'
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>
                        {!isVoid && (
                          <button
                            onClick={() =>
                              openVoidModal(order.id, order.kotNumber)
                            }
                            className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                          >
                            Void KOT
                          </button>
                        )}
                      </div>
                      <ul
                        className={`mt-2 space-y-0.5 text-sm text-slate-600 ${
                          isVoid ? 'line-through' : ''
                        }`}
                      >
                        {order.items.map((item, index) => (
                          <li key={index} className="flex justify-between">
                            <span>
                              {item.quantity}× {item.name}
                              {item.note && (
                                <span className="italic text-slate-400">
                                  {' '}
                                  “{item.note}”
                                </span>
                              )}
                            </span>
                            <span>₹{item.lineTotal}</span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <p className="py-6 text-center text-sm text-slate-400">
              No open session for this table.
            </p>
          )}
        </div>
      )}

      {voidTarget && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Void KOT #{voidTarget.kotNumber ?? '—'}?
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              The ticket stays in the daily sequence, marked void with your name
              and this reason. It disappears from the kitchen and is excluded
              from the bill. This cannot be undone.
            </p>
            <textarea
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Reason (required) — e.g. wrong table, guest cancelled"
              rows={2}
              className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
            />
            <div className="mt-4 flex justify-end gap-3">
              <button
                onClick={() => setVoidTarget(null)}
                disabled={voiding}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={confirmVoid}
                disabled={voiding || !voidReason.trim()}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
              >
                {voiding ? 'Voiding…' : 'Void KOT'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
