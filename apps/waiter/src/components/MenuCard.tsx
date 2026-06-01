import type { MenuItem } from '../data/menu'

type MenuCardProps = {
  item: MenuItem
}

export default function MenuCard({ item }: MenuCardProps) {
  return (
    <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold leading-snug text-slate-900">
          {item.name}
        </h3>
        <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
          {item.category}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <p className="text-base font-bold text-slate-900">₹{item.price}</p>
        <button
          aria-label={`Add ${item.name}`}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-xl font-bold leading-none text-white shadow-sm active:scale-95"
        >
          +
        </button>
      </div>
    </div>
  )
}
