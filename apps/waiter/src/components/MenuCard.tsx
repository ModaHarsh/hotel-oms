import type { MenuItem } from '../data/menu'

type MenuCardProps = {
  item: MenuItem
  onClick: () => void
}

export default function MenuCard({ item, onClick }: MenuCardProps) {
  // Items with a priced option group honestly advertise the cheapest variant.
  const hasPricedOptions = item.optionGroups.some((group) =>
    group.options.some((option) => option.price !== null),
  )

  return (
    <button
      onClick={onClick}
      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition-transform active:scale-[0.98]"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold leading-snug text-slate-900">
          {item.name}
        </h3>
        <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
          {item.category}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <p className="text-base font-bold text-slate-900">
          {hasPricedOptions && (
            <span className="mr-0.5 text-xs font-medium text-slate-400">
              from
            </span>
          )}
          ₹{item.price}
        </p>
        <span
          aria-hidden
          className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-xl font-bold leading-none text-white shadow-sm"
        >
          +
        </span>
      </div>
    </button>
  )
}
