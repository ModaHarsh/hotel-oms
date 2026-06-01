type BottomBarProps = {
  itemCount: number
  total: number
  onConfirm: () => void
}

export default function BottomBar({
  itemCount,
  total,
  onConfirm,
}: BottomBarProps) {
  const isEmpty = itemCount === 0

  return (
    <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="leading-tight">
          <p className="text-xs text-slate-400">
            Order ({itemCount} {itemCount === 1 ? 'item' : 'items'})
          </p>
          <p className="text-base font-semibold text-slate-900">₹{total}</p>
        </div>
        <button
          onClick={onConfirm}
          disabled={isEmpty}
          className="rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-400"
        >
          Confirm Order
        </button>
      </div>
    </footer>
  )
}
