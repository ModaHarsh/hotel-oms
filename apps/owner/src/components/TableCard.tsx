import type { OwnerTable } from '../api'
import { since } from '../time'

type TableCardProps = {
  table: OwnerTable
  now: number
  onClick: (table: OwnerTable) => void
}

export default function TableCard({ table, now, onClick }: TableCardProps) {
  const occupied = table.status === 'occupied'

  return (
    <button
      onClick={() => occupied && onClick(table)}
      disabled={!occupied}
      className={
        occupied
          ? 'flex aspect-square flex-col items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-sm transition active:scale-[0.97]'
          : 'flex aspect-square flex-col items-center justify-center rounded-2xl bg-slate-200 text-slate-400'
      }
    >
      <span className="text-3xl font-black leading-none">{table.number}</span>
      {occupied ? (
        <span className="mt-1.5 text-xs font-medium text-emerald-50">
          {table.openedAt ? since(table.openedAt, now) : 'occupied'}
        </span>
      ) : (
        <span className="mt-1.5 text-xs font-medium">free</span>
      )}
    </button>
  )
}
