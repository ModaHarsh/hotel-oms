import { useMemo, useState } from 'react'
import TopBar from './components/TopBar'
import CategoryTabs from './components/CategoryTabs'
import MenuCard from './components/MenuCard'
import BottomBar from './components/BottomBar'
import TableSelection from './components/TableSelection'
import ItemModal from './components/ItemModal'
import OrderSummary from './components/OrderSummary'
import { menuItems } from './data/menu'
import type { CartLine, MenuItem } from './data/menu'

export default function App() {
  // ---- All app state lives here, in the App component (no external store). ----
  const [tableNumber, setTableNumber] = useState<number | null>(null)
  const [activeCategory, setActiveCategory] = useState<'All' | string>('All')
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])

  // The item whose "add to order" modal is currently open (null = closed).
  const [modalItem, setModalItem] = useState<MenuItem | null>(null)
  // Whether the confirm-order summary is showing.
  const [showSummary, setShowSummary] = useState(false)
  // Transient confirmation shown after an order is "sent".
  const [sentToast, setSentToast] = useState(false)

  // Filter the menu by the active category tab and the live search text.
  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    return menuItems.filter((item) => {
      const matchesCategory =
        activeCategory === 'All' || item.category === activeCategory
      const matchesSearch =
        query === '' || item.name.toLowerCase().includes(query)
      return matchesCategory && matchesSearch
    })
  }, [activeCategory, search])

  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  const total = cart.reduce(
    (sum, line) => sum + line.item.price * line.quantity,
    0,
  )

  // Add (or top up) a line in the cart from the item modal.
  function addToCart(item: MenuItem, quantity: number, note: string) {
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (line) => line.item.id === item.id && line.note === note.trim(),
      )
      if (existingIndex !== -1) {
        const next = [...prev]
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + quantity,
        }
        return next
      }
      return [...prev, { item, quantity, note: note.trim() }]
    })
    setModalItem(null)
  }

  function confirmOrder() {
    // The kitchen routing happens on the backend later; for now we just
    // show the summary and reset the cart so the waiter can start fresh.
    setShowSummary(false)
    setCart([])
    setSentToast(true)
    window.setTimeout(() => setSentToast(false), 2500)
  }

  // Before a table is picked, the waiter only sees the table selection screen.
  if (tableNumber === null) {
    return <TableSelection onSelect={setTableNumber} />
  }

  return (
    <div className="h-screen bg-slate-100">
      <div className="mx-auto flex h-screen max-w-[420px] flex-col overflow-hidden bg-slate-50 shadow-xl">
        <TopBar
          tableNumber={tableNumber}
          search={search}
          onSearchChange={setSearch}
          onChangeTable={() => setTableNumber(null)}
        />
        <CategoryTabs
          activeCategory={activeCategory}
          onSelect={setActiveCategory}
        />

        <main className="flex-1 overflow-y-auto px-4 py-4">
          {visibleItems.length === 0 ? (
            <p className="mt-10 text-center text-sm text-slate-400">
              No dishes match “{search}”.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {visibleItems.map((item) => (
                <MenuCard
                  key={item.id}
                  item={item}
                  onClick={() => setModalItem(item)}
                />
              ))}
            </div>
          )}
        </main>

        <BottomBar
          itemCount={itemCount}
          total={total}
          onConfirm={() => setShowSummary(true)}
        />
      </div>

      {modalItem && (
        <ItemModal
          item={modalItem}
          onClose={() => setModalItem(null)}
          onAdd={addToCart}
        />
      )}

      {showSummary && (
        <OrderSummary
          tableNumber={tableNumber}
          cart={cart}
          total={total}
          onClose={() => setShowSummary(false)}
          onConfirm={confirmOrder}
        />
      )}

      {sentToast && (
        <div className="pointer-events-none fixed inset-x-0 top-6 z-40 flex justify-center px-4">
          <div className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-lg">
            Order sent to kitchen ✓
          </div>
        </div>
      )}
    </div>
  )
}
