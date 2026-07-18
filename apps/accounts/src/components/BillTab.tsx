import { useCallback, useEffect, useState } from 'react'
import {
  getAccountsSession,
  getAccountsSessions,
  type AccountsSession,
  type AccountsSessionSummary,
} from '../api'

type BillTabProps = {
  onUnauthorized: () => void
}

// Today as YYYY-MM-DD in LOCAL time (toISOString would be UTC and can point at
// the wrong day late in the evening).
function todayLocal(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

// The accounts working view: every sitting of a business day — tables still
// occupied AND tables already cleared — with a date picker like the audit tab.
// Clearing a table closes its session but the bill stays here for the day's
// history. Tapping a session shows every KOT and the big session total to key
// into the external billing software. Request/refresh only — no realtime.
export default function BillTab({ onUnauthorized }: BillTabProps) {
  const [date, setDate] = useState(todayLocal)
  // The loaded list, tagged with its date — a mismatch renders as loading.
  const [sessions, setSessions] = useState<{
    date: string
    data: AccountsSessionSummary[]
  } | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  // The loaded bill, tagged with its session id — a mismatch with the current
  // selection renders as loading instead of stale data.
  const [session, setSession] = useState<{
    id: number
    data: AccountsSession
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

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

  const refreshSessions = useCallback(
    (day: string) => {
      getAccountsSessions(day)
        .then((rows) => {
          setSessions({ date: day, data: rows })
          setError(null)
        })
        .catch((err: unknown) => handleError(err, 'Failed to load sessions'))
    },
    [handleError],
  )

  const refreshSession = useCallback(
    (sessionId: number) => {
      getAccountsSession(sessionId)
        .then((data) => {
          setSession({ id: sessionId, data })
          setError(null)
        })
        .catch((err: unknown) =>
          handleError(err, 'Failed to load this table’s bill'),
        )
    },
    [handleError],
  )

  useEffect(() => {
    refreshSessions(date)
  }, [date, refreshSessions])

  useEffect(() => {
    if (selected !== null) refreshSession(selected)
  }, [selected, refreshSession])

  const currentList = sessions?.date === date ? sessions.data : null
  const currentSession = session?.id === selected ? session.data : null

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">
          Table sessions{' '}
          <span className="text-sm font-normal text-slate-400">
            ({currentList?.length ?? '…'})
          </span>
        </h2>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            max={todayLocal()}
            onChange={(e) => {
              if (!e.target.value) return
              setDate(e.target.value)
              setSelected(null)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-teal-400"
          />
          <button
            onClick={() => {
              refreshSessions(date)
              if (selected !== null) refreshSession(selected)
            }}
            className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200"
          >
            ⟳ Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-rose-50 px-4 py-2 text-sm font-medium text-rose-600">
          {error}
        </div>
      )}

      {currentList === null ? (
        <p className="py-8 text-center text-sm text-slate-400">Loading…</p>
      ) : currentList.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-400">
          No table sessions on {date}.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {currentList.map((s) => {
            const isOpen = s.closedAt === null
            return (
              <button
                key={s.sessionId}
                onClick={() => setSelected(s.sessionId)}
                className={`rounded-xl border p-4 text-left transition ${
                  selected === s.sessionId
                    ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-600'
                    : 'border-slate-200 bg-white hover:border-teal-300'
                } ${isOpen ? '' : 'opacity-80'}`}
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-xl font-bold text-slate-900">
                    Table {s.tableNumber}
                  </span>
                  {isOpen ? (
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                      Open
                    </span>
                  ) : (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      Cleared
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {isOpen
                    ? `since ${clockTime(s.openedAt)}`
                    : `${clockTime(s.openedAt)} – ${clockTime(s.closedAt!)}`}
                </p>
                <p className="mt-2 text-lg font-bold text-teal-700">
                  ₹{s.total}
                </p>
              </button>
            )
          })}
        </div>
      )}

      {selected !== null && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          {currentSession === null ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Loading bill…
            </p>
          ) : (
            <>
              <div className="mb-4 flex items-baseline justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Table {currentSession.tableNumber} — bill detail
                </h3>
                <span className="text-xs text-slate-400">
                  {currentSession.closedAt === null
                    ? `seated since ${clockTime(currentSession.openedAt)}`
                    : `${clockTime(currentSession.openedAt)} – ${clockTime(currentSession.closedAt)}`}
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
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                            isVoid
                              ? 'bg-slate-100 text-slate-400 line-through'
                              : 'bg-teal-50 text-teal-700'
                          }`}
                        >
                          KOT #{order.kotNumber ?? '—'}
                        </span>
                        <span className="text-xs text-slate-400">
                          {clockTime(order.createdAt)}
                        </span>
                        {isVoid && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-600">
                            Void — excluded
                          </span>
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
                              {item.quantity} × {item.name}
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

              {/* The number the accounts user keys into the billing software. */}
              <div className="mt-5 flex items-center justify-between rounded-xl bg-teal-600 px-5 py-4 text-white">
                <span className="text-sm font-semibold uppercase tracking-wide">
                  Session total
                </span>
                <span className="text-3xl font-black tabular-nums">
                  ₹{currentSession.total}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
