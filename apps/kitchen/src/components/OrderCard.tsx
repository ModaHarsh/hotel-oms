import type { KitchenOrder } from '../api'
import { timeAgo } from '../time'

type OrderCardProps = {
  order: KitchenOrder
  now: number
  completing: boolean
  onDone: (order: KitchenOrder) => void
}

export default function OrderCard({
  order,
  now,
  completing,
  onDone,
}: OrderCardProps) {
  return (
    <div className="flex flex-col rounded-xl bg-[#252544] shadow-lg ring-1 ring-white/5">
      <div className="flex items-start justify-between px-3 pt-2.5">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            Table
          </span>
          <span className="text-2xl font-black leading-none text-white">
            {order.tableNumber}
          </span>
        </div>
        <p className="text-sm font-medium text-amber-400">
          {timeAgo(order.createdAt, now)}
        </p>
      </div>

      <ul className="mt-2 flex-1 space-y-1.5 px-3">
        {order.items.map((item, index) => (
          <li key={index} className="border-t border-white/10 pt-1.5">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black leading-none tabular-nums text-amber-400">
                {item.qty}×
              </span>
              <span className="text-lg font-semibold leading-tight text-white">
                {item.name}
              </span>
            </div>
            {item.note && (
              <p className="mt-0.5 text-sm italic text-rose-300">“{item.note}”</p>
            )}
          </li>
        ))}
      </ul>

      <div className="p-2.5">
        <button
          onClick={() => onDone(order)}
          disabled={completing}
          className="w-full rounded-lg bg-emerald-500 py-2.5 text-lg font-extrabold uppercase tracking-wide text-white transition active:scale-[0.98] disabled:bg-emerald-500/40"
        >
          {completing ? 'Saving…' : 'Done'}
        </button>
      </div>
    </div>
  )
}
