import { useEffect, useMemo, useState } from 'react'
import TopBar from './components/TopBar'
import CategoryTabs from './components/CategoryTabs'
import MenuCard from './components/MenuCard'
import BottomBar from './components/BottomBar'
import TableSelection from './components/TableSelection'
import ItemModal from './components/ItemModal'
import CartSheet from './components/CartSheet'
import { fetchMenu, placeOrder } from './api'
import type { PlaceOrderBody } from './api'
import type { CartLine, MenuItem } from './data/menu'

export default function App() {
  // ---- All app state lives here, in the App component (no external store). ----
  const [tableNumber, setTableNumber] = useState<number | null>(null)
  const [activeCategory, setActiveCategory] = useState<'All' | string>('All')
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])

  // Menu now comes from the server instead of a hardcoded array.
  const [menu, setMenu] = useState<MenuItem[]>([])
  const [loadingMenu, setLoadingMenu] = useState(true)
  const [menuError, setMenuError] = useState<string | null>(null)

  // The item whose "add to order" modal is currently open (null = closed).
  const [modalItem, setModalItem] = useState<MenuItem | null>(null)
  // Whether the cart review sheet is open (review + edit before confirming).
  const [showCart, setShowCart] = useState(false)

  // ---- Order submission state ----
  // True while a POST /api/orders request is in flight.
  const [sending, setSending] = useState(false)
  // Toast shown after a submit attempt: success auto-dismisses, error stays
  // visible and is tappable to retry.
  const [toast, setToast] = useState<'success' | 'error' | null>(null)
  // The last order we tried to send. Kept on failure so the waiter can retry
  // without re-entering anything — a momentary Wi-Fi drop never loses an order.
  const [pendingOrder, setPendingOrder] = useState<PlaceOrderBody | null>(null)

  // Load the menu from the Fastify server (GET /api/menu) via the api.ts helper.
  function loadMenu() {
    setLoadingMenu(true)
    setMenuError(null)
    fetchMenu()
      .then(setMenu)
      .catch((err: unknown) =>
        setMenuError(
          err instanceof Error ? err.message : 'Failed to load the menu.',
        ),
      )
      .finally(() => setLoadingMenu(false))
  }

  useEffect(() => {
    loadMenu()
  }, [])

  // Category tabs are derived from the fetched menu so they stay in sync.
  const categories = useMemo<string[]>(
    () => ['All', ...Array.from(new Set(menu.map((item) => item.category)))],
    [menu],
  )

  // Filter the menu by the active category tab and the live search text.
  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    return menu.filter((item) => {
      const matchesCategory =
        activeCategory === 'All' || item.category === activeCategory
      const matchesSearch =
        query === '' || item.name.toLowerCase().includes(query)
      return matchesCategory && matchesSearch
    })
  }, [menu, activeCategory, search])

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

  // Cart edits made from the review sheet.
  function setLineQuantity(index: number, nextQuantity: number) {
    setCart((prev) => {
      // Dropping below 1 removes the line entirely.
      if (nextQuantity < 1) {
        return prev.filter((_, i) => i !== index)
      }
      return prev.map((line, i) =>
        i === index ? { ...line, quantity: nextQuantity } : line,
      )
    })
  }

  function removeLine(index: number) {
    setCart((prev) => prev.filter((_, i) => i !== index))
  }

  // Send an order body to the server. Shared by the first attempt and retries.
  async function submitOrder(body: PlaceOrderBody) {
    setSending(true)
    setToast(null)
    try {
      await placeOrder(body)
      // Success: nothing is pending any more, clear the cart and confirm.
      setPendingOrder(null)
      setCart([])
      setShowCart(false)
      setToast('success')
      window.setTimeout(
        () => setToast((current) => (current === 'success' ? null : current)),
        2500,
      )
    } catch {
      // Failure: keep the cart and remember the order so it can be retried
      // without re-entering. The error toast is tappable to retry.
      setPendingOrder(body)
      setToast('error')
    } finally {
      setSending(false)
    }
  }

  function confirmOrder() {
    if (tableNumber === null || cart.length === 0) return
    // The cart maps directly to the POST /api/orders body. item.id is the real
    // menu_items id from the server, so the kitchen routing works correctly.
    const body: PlaceOrderBody = {
      tableNumber,
      items: cart.map((line) => ({
        menuItemId: line.item.id,
        quantity: line.quantity,
        note: line.note || undefined,
      })),
    }
    void submitOrder(body)
  }

  function retryOrder() {
    if (pendingOrder) void submitOrder(pendingOrder)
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
          categories={categories}
          activeCategory={activeCategory}
          onSelect={setActiveCategory}
        />

        <main className="flex-1 overflow-y-auto px-4 py-4">
          {loadingMenu ? (
            <div className="mt-16 flex flex-col items-center gap-3">
              <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-slate-200 border-t-amber-500" />
              <p className="text-sm text-slate-400">Loading menu…</p>
            </div>
          ) : menuError ? (
            <div className="mt-16 flex flex-col items-center gap-3 px-6 text-center">
              <p className="text-sm font-medium text-rose-500">{menuError}</p>
              <button
                onClick={loadMenu}
                className="rounded-full bg-amber-500 px-4 py-1.5 text-sm font-medium text-white active:scale-95"
              >
                Try again
              </button>
            </div>
          ) : visibleItems.length === 0 ? (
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
          onViewOrder={() => setShowCart(true)}
        />
      </div>

      {modalItem && (
        <ItemModal
          item={modalItem}
          onClose={() => setModalItem(null)}
          onAdd={addToCart}
        />
      )}

      {showCart && (
        <CartSheet
          tableNumber={tableNumber}
          cart={cart}
          total={total}
          sending={sending}
          onClose={() => setShowCart(false)}
          onSetQuantity={setLineQuantity}
          onRemove={removeLine}
          onConfirm={confirmOrder}
        />
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-6 z-40 flex justify-center px-4">
          {toast === 'success' ? (
            <div className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-lg">
              Order sent to kitchen!
            </div>
          ) : (
            <button
              onClick={retryOrder}
              className="pointer-events-auto rounded-full bg-rose-600 px-5 py-2.5 text-sm font-medium text-white shadow-lg active:scale-95"
            >
              Failed to send — tap to retry
            </button>
          )}
        </div>
      )}
    </div>
  )
}
