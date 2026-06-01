type TableSelectionProps = {
  onSelect: (tableNumber: number) => void
}

const TABLES = Array.from({ length: 20 }, (_, i) => i + 1)

export default function TableSelection({ onSelect }: TableSelectionProps) {
  return (
    <div className="h-screen bg-slate-100">
      <div className="mx-auto flex h-screen max-w-[420px] flex-col overflow-hidden bg-slate-50 shadow-xl">
        <header className="shrink-0 bg-white border-b border-slate-200 px-4 pt-6 pb-4">
          <p className="text-xs font-medium uppercase tracking-wide text-amber-500">
            Waiter
          </p>
          <h1 className="text-xl font-semibold text-slate-900">
            Select a table
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Tap the table you're taking an order for.
          </p>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-5">
          <div className="grid grid-cols-4 gap-3">
            {TABLES.map((number) => (
              <button
                key={number}
                onClick={() => onSelect(number)}
                className="flex aspect-square items-center justify-center rounded-2xl border border-slate-200 bg-white text-lg font-bold text-slate-700 shadow-sm transition-colors active:scale-95 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-600"
              >
                {number}
              </button>
            ))}
          </div>
        </main>
      </div>
    </div>
  )
}
