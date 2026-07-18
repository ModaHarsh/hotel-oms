import { useCallback, useEffect, useState } from 'react'
import {
  clearTable,
  getTables,
  getTableSession,
  voidOrder,
  type BillRequest,
  type SessionDetail,
  type Table,
} from '../api'

type LiveTablesTabProps = {
  onUnauthorized: () => void
  // Pending bill requests (held by App so the banner shows on every tab) —
  // used here to badge the requesting tables' chips.
  billRequests: BillRequest[]
  // Table selected on mount, set when a bill-request banner's View button is
  // clicked (App remounts this tab via a key when it changes).
  focusTableId: number | null
  // Clearing a table also resolves its bill request — App refetches.
  onTableCleared: () => void
}

// Manager view of live service: pick an occupied table, see its current
// session's KOTs, void a ticket (with a mandatory, audited reason), or clear
// the table once the guests have paid and left.
export default function LiveTablesTab({
  onUnauthorized,
  billRequests,
  focusTableId,
  onTableCleared,
}: LiveTablesTabProps) {
  const [tables, setTables] = useState<Table[]>([])
  const [loadingTables, setLoadingTables] = useState(true)
  const [selectedId, setSelectedId] = useState<number | null>(focusTableId)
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

  // The table being cleared (confirm modal open) and in-flight state.
  const [clearTarget, setClearTarget] = useState<{
    tableId: number
    tableNumber: number
  } | null>(null)
  const [clearing, setClearing] = useState(false)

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
  const billRequestTableIds = new Set(billRequests.map((r) => r.tableId))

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

  async function confirmClear() {
    if (!clearTarget) return
    setClearing(true)
    try {
      await clearTable(clearTarget.tableId)
      setClearTarget(null)
      setSelectedId(null)
      refreshTables()
      onTableCleared()
    } catch (err) {
      // Keep the modal open so the manager can retry or cancel.
      handleError(err, 'Failed to clear the table')
    } finally {
      setClearing(false)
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
          {occupied.map((t) => {
            const wantsBill = billRequestTableIds.has(t.id)
            return (
              <button
                key={t.id}
                onClick={() => setSelectedId(t.id)}
                className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${
                  selectedId === t.id
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : wantsBill
                      ? 'border-amber-400 bg-amber-50 text-amber-800 hover:border-amber-500'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                }`}
              >
                Table {t.number}
                {wantsBill && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      selectedId === t.id
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    Bill
                  </span>
                )}
              </button>
            )
          })}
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
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900">
                  Table {currentSession.tableNumber} — current session
                </h3>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-slate-500">
                    Total (excl. voided):{' '}
                    <span className="font-bold text-slate-900">
                      ₹{displayTotal}
                    </span>
                  </span>
                  <button
                    onClick={() =>
                      setClearTarget({
                        tableId: currentSession.tableId,
                        tableNumber: currentSession.tableNumber,
                      })
                    }
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Clear table
                  </button>
                </div>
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

      {clearTarget && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Clear table {clearTarget.tableNumber}?
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              This ends the sitting: the session is closed, the table becomes
              free for new guests, and any pending bill request is resolved.
              The KOT history stays on record for accounts.
            </p>
            <div className="mt-4 flex justify-end gap-3">
              <button
                onClick={() => setClearTarget(null)}
                disabled={clearing}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmClear()}
                disabled={clearing}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
              >
                {clearing ? 'Clearing…' : 'Clear table'}
              </button>
            </div>
          </div>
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
