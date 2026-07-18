import type { KitchenItem } from '../api'
import { stationColor } from '../stations'
import ItemCell from './ItemCell'

type LaneProps = {
  station: string
  items: KitchenItem[]
  now: number
  completingIds: Set<number>
  onDone: (item: KitchenItem) => void
}

// One vertical station lane: a coloured header with the station name and its
// pending-item count, then a scrolling column of item cells.
export default function Lane({
  station,
  items,
  now,
  completingIds,
  onDone,
}: LaneProps) {
  const color = stationColor(station)

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header
        className={`flex items-baseline justify-between rounded-t-xl px-3 py-2 ${color.header}`}
      >
        <h2 className="truncate text-xl font-extrabold uppercase tracking-wide text-white">
          {station}
        </h2>
        <span className="text-xl font-black tabular-nums text-white/90">
          {items.length}
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-b-xl bg-white/[0.03] p-2">
        {items.length === 0 ? (
          <p className="pt-6 text-center text-lg text-slate-600">No items</p>
        ) : (
          items.map((item) => (
            <ItemCell
              key={item.orderItemId}
              item={item}
              now={now}
              completing={completingIds.has(item.orderItemId)}
              onDone={onDone}
            />
          ))
        )}
      </div>
    </section>
  )
}
