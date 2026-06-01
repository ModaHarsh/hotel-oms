export default function BottomBar() {
  // Static for now: the count "3" is hardcoded.
  // Real cart logic arrives in Week 2.
  const itemCount = 3

  return (
    <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="leading-tight">
          <p className="text-xs text-slate-400">Current order</p>
          <p className="text-base font-semibold text-slate-900">
            Order ({itemCount} items)
          </p>
        </div>
        <button className="rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-white shadow-sm active:scale-[0.98]">
          Confirm
        </button>
      </div>
    </footer>
  )
}
