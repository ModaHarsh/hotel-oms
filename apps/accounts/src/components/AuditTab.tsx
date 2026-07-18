import { useCallback, useEffect, useState } from 'react'
import { getAudit, type AuditReport } from '../api'

type AuditTabProps = {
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

// The next-day verification view: every KOT of a business day in sequence
// order, with the gapless check. A missing number = a destroyed/suppressed
// ticket — the one thing accounts must investigate.
export default function AuditTab({ onUnauthorized }: AuditTabProps) {
  const [date, setDate] = useState(todayLocal)
  // The loaded report, tagged with its date — a mismatch renders as loading.
  const [report, setReport] = useState<{
    date: string
    data: AuditReport
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    (day: string) => {
      getAudit(day)
        .then((data) => {
          setReport({ date: day, data })
          setError(null)
        })
        .catch((err: unknown) => {
          if (err instanceof Error && err.message === 'unauthorized') {
            onUnauthorized()
            return
          }
          setError(
            err instanceof Error ? err.message : 'Failed to load the audit',
          )
        })
    },
    [onUnauthorized],
  )

  useEffect(() => {
    load(date)
  }, [date, load])

  const current = report?.date === date ? report.data : null
  const summary = current?.summary

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Daily KOT audit</h2>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            max={todayLocal()}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-teal-400"
          />
          <button
            onClick={() => load(date)}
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

      {current === null ? (
        <p className="py-8 text-center text-sm text-slate-400">Loading…</p>
      ) : current.orders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-400">
          No KOTs recorded on {date}.
        </p>
      ) : (
        <>
          {/* The gapless check — the whole reason the audit exists. */}
          {summary && summary.missing.length > 0 ? (
            <div className="mb-4 rounded-xl bg-rose-600 px-5 py-4 text-white">
              <p className="text-sm font-bold uppercase tracking-wide">
                ⚠ Missing KOT numbers: {summary.missing.join(', ')} —
                investigate
              </p>
              <p className="mt-1 text-xs text-rose-100">
                A KOT number was handed out but no ticket exists for it. This
                should never happen — check for deleted orders.
              </p>
            </div>
          ) : (
            <div className="mb-4 rounded-xl bg-emerald-600 px-5 py-3 text-white">
              <p className="text-sm font-bold">
                ✓ All KOT numbers accounted for.
              </p>
            </div>
          )}

          {summary && (
            <p className="mb-3 text-sm text-slate-500">
              KOT{' '}
              <span className="font-bold text-slate-900">
                {summary.minKot}–{summary.maxKot}
              </span>
              , <span className="font-bold text-slate-900">{summary.count}</span>{' '}
              tickets on {summary.date}
            </p>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-3">KOT #</th>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {current.orders.map((row) => {
                  const isVoid = row.status === 'void'
                  return (
                    <tr
                      key={row.orderId}
                      className={`border-b border-slate-100 last:border-b-0 ${
                        isVoid ? 'bg-slate-50 text-slate-400' : 'text-slate-700'
                      }`}
                    >
                      <td className="px-4 py-2.5 font-bold">
                        #{row.kotNumber}
                      </td>
                      <td className="px-4 py-2.5">Table {row.tableNumber}</td>
                      <td className="px-4 py-2.5">{clockTime(row.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        {isVoid ? (
                          <span>
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-600">
                              Void
                            </span>{' '}
                            <span className="text-xs">
                              “{row.voidReason}” — {row.voidedBy}
                            </span>
                          </span>
                        ) : (
                          <span
                            className={`text-xs font-semibold uppercase ${
                              row.status === 'done'
                                ? 'text-emerald-600'
                                : 'text-amber-600'
                            }`}
                          >
                            {row.status}
                          </span>
                        )}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                          isVoid ? 'line-through' : ''
                        }`}
                      >
                        ₹{row.total}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
