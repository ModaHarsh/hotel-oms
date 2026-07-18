import type { TableSession } from '../api'

type SessionSheetProps = {
  tableNumber: number
  session: TableSession | null // null while loading
  error: string | null
  onRetry: () => void
  onClose: () => void
  // Request-bill flow (owned by App): tap → POST → session refetch flips
  // session.billRequestedAt, which is what renders the "requested" state.
  requestingBill: boolean
  billError: string | null
  onRequestBill: () => void
}

// Format an ISO timestamp as a short wall-clock time, e.g. "7:42 PM".
function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

// "This table so far" — read-only history of every KOT already fired at the
// table this sitting, with a running total. The digital version of the
// waiter's paper copy.
export default function SessionSheet({
  tableNumber,
  session,
  error,
  onRetry,
  onClose,
  requestingBill,
  billError,
  onRequestBill,
}: SessionSheetProps) {
  const isEmpty = session !== null && session.sessionId === null

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-[420px] flex-col rounded-t-3xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-4">
          <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200" />
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              This table so far
            </h2>
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
              Table {tableNumber}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Rounds already sent to the kitchen this sitting.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm font-medium text-rose-500">{error}</p>
              <button
                onClick={onRetry}
                className="rounded-full bg-amber-500 px-4 py-1.5 text-sm font-medium text-white active:scale-95"
              >
                Try again
              </button>
            </div>
          ) : session === null ? (
            <div className="flex flex-col items-center py-10">
              <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-amber-500" />
            </div>
          ) : isEmpty ? (
            <div className="flex flex-col items-center py-10 text-center">
              <p className="text-sm font-medium text-slate-500">
                No orders yet for this table.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Rounds you send will appear here.
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {session.orders.map((order) => {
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
                    <div className="flex items-baseline justify-between">
                      <p
                        className={`text-sm font-semibold ${
                          isVoid
                            ? 'text-slate-400 line-through'
                            : 'text-slate-900'
                        }`}
                      >
                        KOT #{order.kotNumber ?? '—'}
                        <span className="ml-2 font-normal text-slate-400">
                          {formatTime(order.createdAt)}
                        </span>
                      </p>
                      {isVoid && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-600">
                          Void
                        </span>
                      )}
                    </div>

                    <ul
                      className={`mt-2 space-y-1 ${
                        isVoid ? 'line-through' : ''
                      }`}
                    >
                      {order.items.map((item, index) => (
                        <li
                          key={index}
                          className="flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm text-slate-700">
                              {item.quantity} × {item.name}
                            </p>
                            {item.note && (
                              <p className="text-xs italic text-slate-400">
                                “{item.note}”
                              </p>
                            )}
                          </div>
                          <p className="shrink-0 text-sm text-slate-500">
                            ₹{item.lineTotal}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {session !== null && !isEmpty && !error && (
          <div className="shrink-0 border-t border-slate-200 px-5 pb-6 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">
                Table total (excl. voided)
              </span>
              <span className="text-lg font-bold text-slate-900">
                ₹{session.total}
              </span>
            </div>

            {session.billRequestedAt ? (
              <div className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-emerald-50 py-3">
                <span className="text-sm font-semibold text-emerald-700">
                  ✓ Bill requested at {formatTime(session.billRequestedAt)}
                </span>
              </div>
            ) : (
              <button
                onClick={onRequestBill}
                disabled={requestingBill}
                className="mt-3 w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white active:scale-[0.98] disabled:bg-slate-300"
              >
                {requestingBill ? 'Requesting…' : 'Request bill'}
              </button>
            )}
            {billError && (
              <p className="mt-2 text-center text-xs font-medium text-rose-500">
                {billError}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
