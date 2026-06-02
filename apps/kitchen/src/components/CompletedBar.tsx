import type { KitchenOrder } from '../api'

type CompletedBarProps = {
  orders: KitchenOrder[]
}

// A subtle strip along the bottom showing the last few completed orders, so the
// chef has a quick reference of what was just sent out.
export default function CompletedBar({ orders }: CompletedBarProps) {
  if (orders.length === 0) return null

  return (
    <footer className="border-t border-white/10 px-6 py-2">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-slate-500">
        Completed
      </p>
      <div className="flex flex-wrap gap-3">
        {orders.map((order) => (
          <div
            key={order.orderId}
            className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-1.5 text-slate-400"
          >
            <span className="text-lg font-bold text-slate-300">
              Table {order.tableNumber}
            </span>
            <span className="text-sm">
              {order.items.reduce((sum, item) => sum + item.qty, 0)} items
            </span>
          </div>
        ))}
      </div>
    </footer>
  )
}
