export default function TopBar() {
  return (
    <header className="shrink-0 bg-white border-b border-slate-200 px-4 pt-4 pb-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-white font-bold">
            5
          </span>
          <div className="leading-tight">
            <p className="text-xs text-slate-400">Now serving</p>
            <h1 className="text-lg font-semibold text-slate-900">Table 5</h1>
          </div>
        </div>
        <button className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-600">
          Menu
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5">
        <svg
          className="h-4 w-4 shrink-0 text-slate-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m21 21-4.3-4.3m1.8-4.7a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z"
          />
        </svg>
        <input
          type="text"
          placeholder="Search for a dish..."
          className="w-full bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
        />
      </div>
    </header>
  )
}
