import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getSummary } from '../api'
import type { SummaryData } from '../api'

type SummaryPanelProps = {
  onUnauthorized: () => void
}

// Build a 0–23 hour series so the chart shows a full day, filling gaps with 0.
function toHourlySeries(
  ordersByHour: SummaryData['ordersByHour'],
): { hour: string; orders: number }[] {
  const counts = new Map(ordersByHour.map((row) => [row.hour, row.count]))
  return Array.from({ length: 24 }, (_, hour) => ({
    hour: `${hour}`,
    orders: counts.get(hour) ?? 0,
  }))
}

export default function SummaryPanel({ onUnauthorized }: SummaryPanelProps) {
  const [data, setData] = useState<SummaryData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    getSummary()
      .then((d) => {
        if (!cancelled) setData(d)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof Error && err.message === 'unauthorized') {
          onUnauthorized()
          return
        }
        setError('Could not load summary')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [onUnauthorized])

  if (loading) {
    return <p className="mt-10 text-center text-sm text-slate-400">Loading…</p>
  }
  if (error || !data) {
    return (
      <p className="mt-10 text-center text-sm text-rose-500">
        {error ?? 'No data'}
      </p>
    )
  }

  const hourly = toHourlySeries(data.ordersByHour)

  return (
    <div className="space-y-5 px-4 py-4">
      <h2 className="text-xl font-bold text-slate-900">Today</h2>

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <p className="text-sm font-medium text-slate-400">Total orders today</p>
        <p className="mt-1 text-4xl font-black text-slate-900">
          {data.totalOrders}
        </p>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <p className="mb-3 text-sm font-medium text-slate-400">
          Top 5 ordered items
        </p>
        {data.topItems.length === 0 ? (
          <p className="text-sm text-slate-400">No orders yet today.</p>
        ) : (
          <ul className="space-y-2">
            {data.topItems.map((item, index) => (
              <li
                key={item.name}
                className="flex items-center justify-between"
              >
                <span className="text-sm font-medium text-slate-700">
                  {index + 1}. {item.name}
                </span>
                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-sm font-semibold text-amber-700">
                  {item.qty}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <p className="mb-3 text-sm font-medium text-slate-400">Orders by hour</p>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourly} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="hour"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                interval={1}
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <Tooltip
                labelFormatter={(h) => `${h}:00`}
                formatter={(value) => [`${value}`, 'orders']}
              />
              <Bar dataKey="orders" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
