type BottomBarProps = {
  itemCount: number
  total: number
  onViewOrder: () => void
}

export default function BottomBar({
  itemCount,
  total,
  onViewOrder,
}: BottomBarProps) {
  const isEmpty = itemCount === 0

  return (
    <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3">
      <button
        onClick={onViewOrder}
        disabled={isEmpty}
        className="flex w-full items-center justify-between gap-3 rounded-xl bg-amber-500 px-4 py-3 text-left text-white shadow-sm transition active:scale-[0.99] disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none"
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
    </footer>
  )
}
