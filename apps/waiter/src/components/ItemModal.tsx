import { useState } from 'react'
import type { MenuItem } from '../data/menu'

type ItemModalProps = {
  item: MenuItem
  onClose: () => void
  onAdd: (
    item: MenuItem,
    quantity: number,
    optionIds: number[],
    optionNames: string[],
    unitPrice: number,
    note: string,
  ) => void
}

// The add-to-order sheet. Every option group renders as a titled row of
// tappable pills (single-select, mandatory) — the waiter NEVER types a
// choice; the note field is only for free-text extras ("less spicy").
// A priced pill REPLACES the base price, and the ADD button re-prices live.
export default function ItemModal({ item, onClose, onAdd }: ItemModalProps) {
  const [quantity, setQuantity] = useState(1)
  const [note, setNote] = useState('')
  // groupId -> chosen optionId. ADD stays disabled until every group has one.
  const [selections, setSelections] = useState<Record<number, number>>({})

  const groups = item.optionGroups
  const allChosen = groups.every((g) => selections[g.id] !== undefined)

  // The live per-unit price: a chosen priced option replaces the base price.
  let unitPrice = item.price
  const chosenNames: string[] = []
  for (const group of groups) {
    const chosenId = selections[group.id]
    if (chosenId === undefined) continue
    const option = group.options.find((o) => o.id === chosenId)
    if (!option) continue
    chosenNames.push(option.name)
    if (option.price !== null) unitPrice = option.price
  }

  const hasPricedOptions = groups.some((g) =>
    g.options.some((o) => o.price !== null),
  )

  function choose(groupId: number, optionId: number) {
    setSelections((prev) => ({ ...prev, [groupId]: optionId }))
  }

  function handleAdd() {
    if (!allChosen) return
    const optionIds = groups.map((g) => selections[g.id])
    onAdd(item, quantity, optionIds, chosenNames, unitPrice, note)
  }

  return (
    <div
      className="fixed inset-0 z-20 flex items-end justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-[420px] flex-col rounded-t-3xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-4">
          <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200" />

          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {item.name}
              </h2>
              <p className="text-sm text-slate-400">
                {item.category} ·{' '}
                {hasPricedOptions ? `from ₹${item.price}` : `₹${item.price}`}
              </p>
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="text-slate-400 active:scale-90"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5">
          {groups.map((group) => (
            <div key={group.id} className="mt-5">
              <p className="text-sm font-medium text-slate-700">
                {group.name}
                <span className="ml-1.5 text-xs font-normal text-slate-400">
                  choose one
                </span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {group.options.map((option) => {
                  const selected = selections[group.id] === option.id
                  return (
                    <button
                      key={option.id}
                      onClick={() => choose(group.id, option.id)}
                      className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition active:scale-95 ${
                        selected
                          ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {option.name}
                      {option.price !== null && (
                        <span
                          className={`ml-1.5 text-xs font-semibold ${
                            selected ? 'text-amber-100' : 'text-slate-400'
                          }`}
                        >
                          ₹{option.price}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          <div className="mt-5 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-700">Quantity</span>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xl font-bold text-slate-700 active:scale-95 disabled:opacity-40"
                disabled={quantity <= 1}
              >
                −
              </button>
              <span className="w-6 text-center text-lg font-semibold text-slate-900">
                {quantity}
              </span>
              <button
                onClick={() => setQuantity((q) => q + 1)}
                aria-label="Increase quantity"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500 text-xl font-bold text-white active:scale-95"
              >
                +
              </button>
            </div>
          </div>

          <div className="mt-5">
            <label className="text-sm font-medium text-slate-700">
              Note <span className="text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. no onions, extra spicy"
              className="mt-2 w-full rounded-xl bg-slate-100 px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
        </div>

        <div className="shrink-0 px-5 pb-6 pt-4">
          <button
            onClick={handleAdd}
            disabled={!allChosen}
            className="w-full rounded-xl bg-amber-500 py-3 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-400"
          >
            {allChosen
              ? `Add to order · ₹${unitPrice * quantity}`
              : 'Choose the options above'}
          </button>
        </div>
      </div>
    </div>
  )
}
