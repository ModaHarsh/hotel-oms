import type { KitchenItem } from '../api'
import { timeAgo } from '../time'
import { stationColor } from '../stations'

type ItemCellProps = {
  item: KitchenItem
  now: number
  completing: boolean
  onDone: (item: KitchenItem) => void
}

// One lane cell = one order_item: its KOT/table context, the dish, an optional
// note, and a big DONE button the chef can hit from across the counter.
export default function ItemCell({
  item,
  now,
  completing,
  onDone,
}: ItemCellProps) {
  const color = stationColor(item.station)

  return (
    <div
      className={`flex flex-col rounded-xl bg-[#252544] shadow-lg ring-1 ${color.ring}`}
    >
      <div className="flex items-baseline justify-between gap-2 px-3 pt-2.5">
        <span className="text-base font-bold text-white">
          KOT #{item.kotNumber ?? '—'}
          <span className="font-medium text-slate-400"> · Table </span>
          {item.tableNumber}
        </span>
        <span className="whitespace-nowrap text-sm font-medium text-slate-400">
          {timeAgo(item.createdAt, now)}
        </span>
      </div>

      <div className="flex items-baseline gap-2 px-3 pt-1.5">
        <span
          className={`text-3xl font-black leading-none tabular-nums ${color.accent}`}
        >
          {item.qty}×
        </span>
        <span className="text-xl font-semibold leading-tight text-white">
          {item.name}
        </span>
      </div>

      {item.note && (
        <p className="px-3 pt-1 text-base italic text-rose-300">“{item.note}”</p>
      )}

      <div className="p-2.5">
        <button
          onClick={() => onDone(item)}
          disabled={completing}
          className="w-full rounded-lg bg-emerald-500 py-2.5 text-lg font-extrabold uppercase tracking-wide text-white transition active:scale-[0.98] disabled:bg-emerald-500/40"
        >
          {completing ? 'Saving…' : 'Done'}
        </button>
      </div>
    </div>
  )
}
