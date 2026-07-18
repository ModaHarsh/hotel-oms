import type { CartLine } from '../data/menu'

type CartSheetProps = {
  tableNumber: number
  cart: CartLine[]
  total: number
  sending: boolean
  onClose: () => void
  onSetQuantity: (index: number, nextQuantity: number) => void
  onRemove: (index: number) => void
  onConfirm: () => void
}

export default function CartSheet({
  tableNumber,
  cart,
  total,
  sending,
  onClose,
  onSetQuantity,
  onRemove,
  onConfirm,
}: CartSheetProps) {
  const isEmpty = cart.length === 0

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
            <h2 className="text-lg font-semibold text-slate-900">Your order</h2>
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
              Table {tableNumber}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Review and adjust before sending to the kitchen.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {isEmpty ? (
            <div className="flex flex-col items-center py-10 text-center">
              <p className="text-sm font-medium text-slate-500">
                Your order is empty
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Add some dishes from the menu.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {cart.map((line, index) => (
                <li key={`${line.item.id}-${index}`} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">
                        {line.item.name}
                      </p>
                      {line.optionNames.length > 0 && (
                        <p className="text-xs font-medium text-amber-700">
                          {line.optionNames.join(' · ')}
                        </p>
                      )}
                      <p className="text-xs text-slate-400">
                        ₹{line.unitPrice} each
                      </p>
                      {line.note && (
                        <p className="mt-0.5 text-xs italic text-slate-400">
                          “{line.note}”
                        </p>
                      )}
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-slate-900">
                      ₹{line.unitPrice * line.quantity}
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() =>
                          onSetQuantity(index, line.quantity - 1)
                        }
                        aria-label={`Decrease ${line.item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-lg font-bold text-slate-700 active:scale-95"
                      >
                        −
                      </button>
                      <span className="w-5 text-center text-sm font-semibold text-slate-900">
                        {line.quantity}
                      </span>
                      <button
                        onClick={() =>
                          onSetQuantity(index, line.quantity + 1)
                        }
                        aria-label={`Increase ${line.item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-lg font-bold text-white active:scale-95"
                      >
                        +
                      </button>
                    </div>
                    <button
                      onClick={() => onRemove(index)}
                      className="text-xs font-medium text-rose-500 active:scale-95"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="shrink-0 border-t border-slate-200 px-5 pb-6 pt-4">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm text-slate-400">Total</span>
            <span className="text-lg font-bold text-slate-900">₹{total}</span>
          </div>
          <button
            onClick={onConfirm}
            disabled={isEmpty || sending}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-400"
          >
            {sending && (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            )}
            {sending ? 'Sending…' : 'Confirm Order'}
          </button>
          <button
            onClick={onClose}
            className="mt-2 w-full rounded-xl py-2.5 text-sm font-medium text-slate-500"
          >
            Add more items
          </button>
        </div>
      </div>
    </div>
  )
}
