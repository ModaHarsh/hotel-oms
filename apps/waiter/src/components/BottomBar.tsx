type BottomBarProps = {
  itemCount: number
  total: number
  onViewOrder: () => void
  onViewHistory: () => void
}

export default function BottomBar({
  itemCount,
  total,
  onViewOrder,
  onViewHistory,
}: BottomBarProps) {
  const isEmpty = itemCount === 0

  return (
    <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3">
      <div className="flex items-stretch gap-2">
        {/* Opens the "This table so far" history sheet (rounds already fired). */}
        <button
          onClick={onViewHistory}
          aria-label="View this table's previous rounds"
          className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition active:scale-[0.97]"
        >
          <span className="text-lg leading-none">🧾</span>
          <span className="mt-0.5 text-[10px] font-medium">Table</span>
        </button>

        <button
          onClick={onViewOrder}
          disabled={isEmpty}
          className="flex flex-1 items-center justify-between gap-3 rounded-xl bg-amber-500 px-4 py-3 text-left text-white shadow-sm transition active:scale-[0.99] disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none"
        >
          <span className="leading-tight">
            <span className="block text-xs opacity-90">
              {isEmpty
                ? 'No items yet'
                : `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ₹${total}`}
            </span>
            <span className="block text-base font-semibold">
              {isEmpty ? 'Tap a dish to add' : 'View order'}
            </span>
          </span>
          {!isEmpty && <span className="text-lg font-bold">→</span>}
        </button>
      </div>
    </footer>
  )
}
