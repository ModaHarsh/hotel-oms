import { useState } from 'react'
import type { MenuItem } from '../data/menu'

type ItemModalProps = {
  item: MenuItem
  onClose: () => void
  onAdd: (item: MenuItem, quantity: number, note: string) => void
}

export default function ItemModal({ item, onClose, onAdd }: ItemModalProps) {
  const [quantity, setQuantity] = useState(1)
  const [note, setNote] = useState('')

  return (
    <div
      className="fixed inset-0 z-20 flex items-end justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] rounded-t-3xl bg-white px-5 pb-6 pt-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {item.name}
            </h2>
            <p className="text-sm text-slate-400">
              {item.category} · ₹{item.price}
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

        <button
          onClick={() => onAdd(item, quantity, note)}
          className="mt-6 w-full rounded-xl bg-amber-500 py-3 text-sm font-semibold text-white shadow-sm active:scale-[0.98]"
        >
          Add to order · ₹{item.price * quantity}
        </button>
      </div>
    </div>
  )
}
