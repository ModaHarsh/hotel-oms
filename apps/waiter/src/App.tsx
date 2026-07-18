import { useEffect, useMemo, useState } from 'react'
import TopBar from './components/TopBar'
import CategoryTabs from './components/CategoryTabs'
import MenuCard from './components/MenuCard'
import BottomBar from './components/BottomBar'
import TableSelection from './components/TableSelection'
import ItemModal from './components/ItemModal'
import CartSheet from './components/CartSheet'
import SessionSheet from './components/SessionSheet'
import { fetchMenu, getTableSession, placeOrder, requestBill } from './api'
import type { PlaceOrderBody, TableSession } from './api'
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

  // ---- Session history ("This table so far") ----
  // Whether the history sheet is open.
  const [showHistory, setShowHistory] = useState(false)
  // The last loaded session, tagged with the table it belongs to — a result
  // for a previously selected table is treated as "still loading" rather than
  // shown against the wrong table.
  const [session, setSession] = useState<{
    table: number
    data: TableSession
  } | null>(null)
  const [sessionError, setSessionError] = useState<{
    table: number
    message: string
  } | null>(null)

  // ---- Request-bill state ----
  // True while POST /api/tables/:number/request-bill is in flight. The
  // "requested" state itself lives on the session (billRequestedAt), refetched
  // after a successful request.
  const [requestingBill, setRequestingBill] = useState(false)
  const [billError, setBillError] = useState<{
    table: number
    message: string
  } | null>(null)

  // ---- Order submission state ----
  // True while a POST /api/orders request is in flight.
  const [sending, setSending] = useState(false)
  // Toast shown after a submit attempt: success auto-dismisses (and carries the
  // new KOT number), error stays visible and is tappable to retry.
  const [toast, setToast] = useState<
    { kind: 'success'; kotNumber: number } | { kind: 'error' } | null
  >(null)
  // The last order we tried to send. Kept on failure so the waiter can retry
  // without re-entering anything — a momentary Wi-Fi drop never loses an order.
  const [pendingOrder, setPendingOrder] = useState<PlaceOrderBody | null>(null)

  // Load the menu from the Fastify server (GET /api/menu) via the api.ts
  // helper. All state updates happen in the async callbacks (never
  // synchronously inside an effect body). loadingMenu starts true, so the
  // mount fetch needs no synchronous reset.
  function loadMenu() {
    fetchMenu()
      .then((items) => {
        setMenu(items)
        setMenuError(null)
      })
      .catch((err: unknown) =>
        setMenuError(
          err instanceof Error ? err.message : 'Failed to load the menu.',
        ),
      )
      .finally(() => setLoadingMenu(false))
  }

  // Retry from the error screen — an event handler, so the synchronous
  // loading/error reset is fine here.
  function retryMenu() {
    setLoadingMenu(true)
    setMenuError(null)
    loadMenu()
  }

  useEffect(() => {
    loadMenu()
  }, [])

  // Fetch the selected table's session history (rounds already fired this
  // sitting). Called when a table is picked and after every successful submit,
  // so the "This table so far" panel is always current. Results are tagged
  // with their table, so nothing needs resetting synchronously on table
  // switch — a mismatched tag simply renders as loading.
  function loadSession(table: number) {
    getTableSession(table)
      .then((data) => {
        setSession({ table, data })
        setSessionError(null)
      })
      .catch((err: unknown) =>
        setSessionError({
          table,
          message:
            err instanceof Error ? err.message : 'Failed to load table history.',
        }),
      )
  }

  useEffect(() => {
    if (tableNumber !== null) loadSession(tableNumber)
  }, [tableNumber])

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
  // Line totals use the RESOLVED unit price (a priced variant replaces the
  // item's base price) — display only; the server prices every line itself.
  const total = cart.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  )

  // Add (or top up) a line in the cart from the item modal. Two lines of the
  // same item merge only when BOTH the selections and the note match — a
  // Paneer Dosa and an Onion Dosa stay separate lines.
  function addToCart(
    item: MenuItem,
    quantity: number,
    optionIds: number[],
    optionNames: string[],
    unitPrice: number,
    note: string,
  ) {
    const sortedIds = [...optionIds].sort((a, b) => a - b)
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (line) =>
          line.item.id === item.id &&
          line.note === note.trim() &&
          line.optionIds.length === sortedIds.length &&
          line.optionIds.every((id, i) => id === sortedIds[i]),
      )
      if (existingIndex !== -1) {
        const next = [...prev]
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + quantity,
        }
        return next
      }
      return [
        ...prev,
        {
          item,
          quantity,
          optionIds: sortedIds,
          optionNames,
          unitPrice,
          note: note.trim(),
        },
      ]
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
      const placed = await placeOrder(body)
      // Success: nothing is pending any more, clear the cart and confirm with
      // the new KOT number, then refresh the history panel so the round shows.
      setPendingOrder(null)
      setCart([])
      setShowCart(false)
      setToast({ kind: 'success', kotNumber: placed.kotNumber })
      loadSession(body.tableNumber)
      window.setTimeout(
        () =>
          setToast((current) =>
            current?.kind === 'success' ? null : current,
          ),
        2500,
      )
    } catch {
      // Failure: keep the cart and remember the order so it can be retried
      // without re-entering. The error toast is tappable to retry.
      setPendingOrder(body)
      setToast({ kind: 'error' })
    } finally {
      setSending(false)
    }
  }

  function confirmOrder() {
    if (tableNumber === null || cart.length === 0) return
    // The cart maps directly to the POST /api/orders body. item.id is the real
    // menu_items id from the server, so the kitchen routing works correctly.
    // Only option IDS and the free-text note travel — never a price; the
    // server validates the selections and prices each line itself.
    const body: PlaceOrderBody = {
      tableNumber,
      items: cart.map((line) => ({
        menuItemId: line.item.id,
        quantity: line.quantity,
        optionIds: line.optionIds.length > 0 ? line.optionIds : undefined,
        note: line.note || undefined,
      })),
    }
    void submitOrder(body)
  }

  function retryOrder() {
    if (pendingOrder) void submitOrder(pendingOrder)
  }

  // Ask the admin panel for this table's bill, then refetch the session so
  // the sheet flips to its "bill requested" state.
  async function handleRequestBill() {
    if (tableNumber === null || requestingBill) return
    const table = tableNumber
    setRequestingBill(true)
    setBillError(null)
    try {
      await requestBill(table)
      loadSession(table)
    } catch (err) {
      setBillError({
        table,
        message:
          err instanceof Error ? err.message : 'Failed to request the bill.',
      })
    } finally {
      setRequestingBill(false)
    }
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
                onClick={retryMenu}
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
          onViewHistory={() => setShowHistory(true)}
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

      {showHistory && (
        <SessionSheet
          tableNumber={tableNumber}
          session={session?.table === tableNumber ? session.data : null}
          error={
            sessionError?.table === tableNumber ? sessionError.message : null
          }
          onRetry={() => loadSession(tableNumber)}
          onClose={() => setShowHistory(false)}
          requestingBill={requestingBill}
          billError={billError?.table === tableNumber ? billError.message : null}
          onRequestBill={() => void handleRequestBill()}
        />
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-6 z-40 flex justify-center px-4">
          {toast.kind === 'success' ? (
            <div className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-lg">
              Order sent — KOT #{toast.kotNumber}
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
