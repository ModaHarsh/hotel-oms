import { useEffect, useState } from 'react'
import { getTableSession } from '../api'
import type { OwnerTable, SessionDetail } from '../api'
import { clockTime, since } from '../time'

type TableDetailProps = {
  table: OwnerTable
  now: number
  onClose: () => void
  onUnauthorized: () => void
}

export default function TableDetail({
  table,
  now,
  onClose,
  onUnauthorized,
}: TableDetailProps) {
  const [session, setSession] = useState<SessionDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // The API total still includes voided KOTs; the dashboard shows what the
  // table actually owes, so voids are excluded here at display time.
  const displayTotal = session
    ? session.orders
        .filter((order) => order.status !== 'void')
        .reduce(
          (sum, order) =>
            sum + order.items.reduce((s, item) => s + item.lineTotal, 0),
          0,
        )
    : 0

  useEffect(() => {
    let cancelled = false
    getTableSession(table.id)
      .then((data) => {
        if (!cancelled) setSession(data)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof Error && err.message === 'unauthorized') {
          onUnauthorized()
          return
        }
        setError('Could not load this table’s order history')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [table.id, onUnauthorized])

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col rounded-t-3xl bg-slate-50 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-4">
          <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200" />
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900">
              Table {table.number}
            </h2>
            <button
              onClick={onClose}
              className="text-sm font-medium text-slate-400"
            >
              Close
            </button>
          </div>
          {session && (
            <p className="mt-0.5 text-xs text-slate-400">
              Seated {since(session.openedAt, now)} ago · {session.orders.length}{' '}
              {session.orders.length === 1 ? 'round' : 'rounds'}
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-400">Loading…</p>
          ) : error ? (
            <p className="py-10 text-center text-sm text-rose-500">{error}</p>
          ) : session ? (
            <div className="space-y-4">
              {session.orders.map((order) => {
                const isVoid = order.status === 'void'
                return (
                  <div
                    key={order.id}
                    className={`rounded-2xl bg-white p-4 shadow-sm ${
                      isVoid ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between">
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
                        <span className="text-[11px] text-slate-400">
                          Round {order.round}
                        </span>
                        {isVoid && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-600">
                            Void
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400">
                        {clockTime(order.createdAt)}
                      </span>
                    </div>
                    <ul
                      className={`divide-y divide-slate-100 ${
                        isVoid ? 'line-through' : ''
                      }`}
                    >
                      {order.items.map((item, index) => (
                        <li
                          key={index}
                          className="flex items-start justify-between gap-3 py-2"
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium ${
                                isVoid ? 'text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              <span
                                className={
                                  isVoid ? 'text-slate-400' : 'text-amber-600'
                                }
                              >
                                {item.quantity}×
                              </span>{' '}
                              {item.name}
                            </p>
                            {item.note && (
                              <p className="text-xs italic text-slate-400">
                                “{item.note}”
                              </p>
                            )}
                          </div>
                          <span
                            className={`shrink-0 text-sm font-semibold ${
                              isVoid ? 'text-slate-400' : 'text-slate-700'
                            }`}
                          >
                            ₹{item.lineTotal}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>
          ) : null}
        </div>

        {session && (
          <div className="shrink-0 border-t border-slate-200 px-5 py-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">
                Session total{' '}
                {session.orders.some((o) => o.status === 'void') && (
                  <span className="text-xs">(excl. voided)</span>
                )}
              </span>
              <span className="text-xl font-bold text-slate-900">
                ₹{displayTotal}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
