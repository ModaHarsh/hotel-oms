import { formatClock } from '../time'

type TopBarProps = {
  station: string
  now: number
  connected: boolean
  activeCount: number
}

export default function TopBar({
  station,
  now,
  connected,
  activeCount,
}: TopBarProps) {
  return (
    <header className="flex items-center justify-between border-b border-white/10 px-6 py-3">
      <div className="flex items-baseline gap-4">
        <h1 className="text-4xl font-extrabold uppercase tracking-wide text-white">
          {station} Station
        </h1>
        <span className="text-2xl font-semibold text-amber-400">
          {activeCount} active
        </span>
      </div>

      <div className="flex items-center gap-6">
        {/* Live connection indicator — turns into a Reconnecting… notice on drop. */}
        {connected ? (
          <span className="flex items-center gap-2 text-lg font-medium text-emerald-400">
            <span className="h-3 w-3 rounded-full bg-emerald-400" />
            Live
          </span>
        ) : (
          <span className="flex items-center gap-2 text-lg font-medium text-rose-400">
            <span className="h-3 w-3 animate-pulse rounded-full bg-rose-500" />
            Reconnecting…
          </span>
        )}
        <span className="font-mono text-3xl font-bold tabular-nums text-white">
          {formatClock(new Date(now))}
        </span>
      </div>
    </header>
  )
}
