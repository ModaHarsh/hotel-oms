import type { CartLine } from '../data/menu'

type OrderSummaryProps = {
  tableNumber: number
  cart: CartLine[]
  total: number
  onClose: () => void
  onConfirm: () => void
}

export default function OrderSummary({
  tableNumber,
  cart,
  total,
  onClose,
  onConfirm,
}: OrderSummaryProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-[420px] flex-col rounded-t-3xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-4">
          <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200" />
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              Order summary
            </h2>
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
              Table {tableNumber}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <ul className="divide-y divide-slate-100">
            {cart.map((line, index) => (
              <li
                key={`${line.item.id}-${index}`}
                className="flex items-start justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {line.quantity} × {line.item.name}
                  </p>
                  {line.note && (
                    <p className="mt-0.5 text-xs italic text-slate-400">
                      “{line.note}”
                    </p>
                  )}
                </div>
                <p className="shrink-0 text-sm font-semibold text-slate-900">
                  ₹{line.item.price * line.quantity}
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="shrink-0 border-t border-slate-200 px-5 pb-6 pt-4">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm text-slate-400">Total</span>
            <span className="text-lg font-bold text-slate-900">₹{total}</span>
          </div>
          <button
            onClick={onConfirm}
            className="w-full rounded-xl bg-amber-500 py-3 text-sm font-semibold text-white shadow-sm active:scale-[0.98]"
          >
            Send order to kitchen
          </button>
          <button
            onClick={onClose}
            className="mt-2 w-full rounded-xl py-2.5 text-sm font-medium text-slate-500"
          >
            Keep editing
          </button>
        </div>
      </div>
    </div>
  )
}
