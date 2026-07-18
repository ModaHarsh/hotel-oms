import { Fragment, useEffect, useState } from 'react'
import {
  addOption,
  addOptionGroup,
  createMenuItem,
  deleteMenuItem,
  deleteOption,
  deleteOptionGroup,
  getMenuItems,
  getStations,
  updateMenuItem,
  updateOption,
  type ItemOption,
  type MenuItem,
  type MenuItemInput,
  type Station,
} from '../api'

type MenuTabProps = {
  onUnauthorized: () => void
}

const emptyDraft: MenuItemInput = {
  name: '',
  description: '',
  price: 0,
  category: '',
  stationId: 0,
  available: true,
}

function toInput(item: MenuItem): MenuItemInput {
  return {
    name: item.name,
    description: item.description ?? '',
    price: item.price,
    category: item.category,
    stationId: item.stationId,
    available: item.available,
  }
}

export default function MenuTab({ onUnauthorized }: MenuTabProps) {
  const [items, setItems] = useState<MenuItem[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [showAdd, setShowAdd] = useState(false)
  const [draft, setDraft] = useState<MenuItemInput>(emptyDraft)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editDraft, setEditDraft] = useState<MenuItemInput>(emptyDraft)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  // ---- Options editor state ----
  // Which item's options panel is expanded.
  const [expandedId, setExpandedId] = useState<number | null>(null)
  // The "add group" input for the expanded item.
  const [newGroupName, setNewGroupName] = useState('')
  // The one open "add choice" form ({ groupId }), price '' = flavour.
  const [addingOption, setAddingOption] = useState<{
    groupId: number
    name: string
    price: string
  } | null>(null)
  // The one option being edited inline.
  const [editingOption, setEditingOption] = useState<{
    id: number
    name: string
    price: string
  } | null>(null)

  async function refresh() {
    try {
      const [menuItems, stationList] = await Promise.all([
        getMenuItems(),
        getStations(),
      ])
      setItems(menuItems)
      setStations(stationList)
      setError(null)
    } catch (err) {
      if (err instanceof Error && err.message === 'unauthorized') {
        onUnauthorized()
        return
      }
      setError(err instanceof Error ? err.message : 'Failed to load menu')
    }
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [menuItems, stationList] = await Promise.all([
          getMenuItems(),
          getStations(),
        ])
        if (cancelled) return
        setItems(menuItems)
        setStations(stationList)
        setError(null)
      } catch (err) {
        if (cancelled) return
        if (err instanceof Error && err.message === 'unauthorized') {
          onUnauthorized()
          return
        }
        setError(err instanceof Error ? err.message : 'Failed to load menu')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [onUnauthorized])

  async function runAction(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      await refresh()
      return true
    } catch (err) {
      if (err instanceof Error && err.message === 'unauthorized') {
        onUnauthorized()
        return false
      }
      setError(err instanceof Error ? err.message : 'Action failed')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    const ok = await runAction(() => createMenuItem(draft))
    if (ok) {
      setDraft(emptyDraft)
      setShowAdd(false)
    }
  }

  function startEdit(item: MenuItem) {
    setEditingId(item.id)
    setEditDraft(toInput(item))
  }

  async function saveEdit(id: number) {
    const ok = await runAction(() => updateMenuItem(id, editDraft))
    if (ok) setEditingId(null)
  }

  async function toggleAvailable(item: MenuItem) {
    await runAction(() =>
      updateMenuItem(item.id, { ...toInput(item), available: !item.available }),
    )
  }

  async function confirmDelete() {
    if (confirmDeleteId === null) return
    const id = confirmDeleteId
    setConfirmDeleteId(null)
    await runAction(() => deleteMenuItem(id))
  }

  // ---- Options editor handlers ----
  function toggleExpanded(itemId: number) {
    setExpandedId((current) => (current === itemId ? null : itemId))
    setNewGroupName('')
    setAddingOption(null)
    setEditingOption(null)
  }

  // Parse a price field: '' = flavour (null), otherwise non-negative rupees.
  function parsePrice(raw: string): number | null | undefined {
    if (raw.trim() === '') return null
    const price = Number(raw)
    if (!Number.isFinite(price) || price < 0) return undefined
    return price
  }

  async function handleAddGroup(itemId: number) {
    const name = newGroupName.trim()
    if (!name) return
    const ok = await runAction(() => addOptionGroup(itemId, name))
    if (ok) setNewGroupName('')
  }

  async function handleAddOption() {
    if (!addingOption) return
    const name = addingOption.name.trim()
    const price = parsePrice(addingOption.price)
    if (!name || price === undefined) {
      setError('A choice needs a name, and the price must be a non-negative number (leave it empty for same-price flavours).')
      return
    }
    const ok = await runAction(() =>
      addOption(addingOption.groupId, name, price),
    )
    if (ok) setAddingOption(null)
  }

  async function handleSaveOption() {
    if (!editingOption) return
    const name = editingOption.name.trim()
    const price = parsePrice(editingOption.price)
    if (!name || price === undefined) {
      setError('A choice needs a name, and the price must be a non-negative number (leave it empty for same-price flavours).')
      return
    }
    const ok = await runAction(() =>
      updateOption(editingOption.id, { name, price }),
    )
    if (ok) setEditingOption(null)
  }

  async function toggleOptionAvailable(option: ItemOption) {
    await runAction(() =>
      updateOption(option.id, { available: !option.available }),
    )
  }

  const cellInput =
    'w-full rounded-lg border border-slate-200 px-2 py-1 text-sm outline-none focus:border-indigo-400'

  // Categories offered in the dropdowns are derived from existing items.
  const categories = Array.from(new Set(items.map((i) => i.category))).sort()

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">
          Menu items{' '}
          <span className="text-sm font-normal text-slate-400">
            ({items.length})
          </span>
        </h2>
        <button
          onClick={() => setShowAdd((v) => !v)}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition active:scale-[0.98]"
        >
          {showAdd ? 'Cancel' : '+ Add item'}
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-rose-50 px-4 py-2 text-sm font-medium text-rose-600">
          {error}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-6"
        >
          <input
            placeholder="Name"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className={cellInput + ' lg:col-span-2'}
            required
          />
          <input
            placeholder="Description"
            value={draft.description}
            onChange={(e) =>
              setDraft({ ...draft, description: e.target.value })
            }
            className={cellInput + ' lg:col-span-2'}
          />
          <input
            type="number"
            min={0}
            step="1"
            placeholder="Price ₹"
            value={draft.price || ''}
            onChange={(e) =>
              setDraft({ ...draft, price: Number(e.target.value) })
            }
            className={cellInput}
            required
          />
          <select
            value={draft.category}
            onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            className={cellInput}
            required
          >
            <option value="" disabled>
              Select category…
            </option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={draft.stationId || ''}
            onChange={(e) =>
              setDraft({ ...draft, stationId: Number(e.target.value) })
            }
            className={cellInput + ' lg:col-span-2'}
            required
          >
            <option value="" disabled>
              Select station…
            </option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={draft.available}
              onChange={(e) =>
                setDraft({ ...draft, available: e.target.checked })
              }
            />
            Available
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300 lg:col-span-2"
          >
            Save item
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Station</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <Fragment key={item.id}>
                {editingId === item.id ? (
                  <tr className="bg-indigo-50/40">
                    <td className="px-4 py-2">
                      <input
                        value={editDraft.name}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, name: e.target.value })
                        }
                        className={cellInput}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number"
                        min={0}
                        value={editDraft.price}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            price: Number(e.target.value),
                          })
                        }
                        className={cellInput + ' w-20'}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <select
                        value={editDraft.category}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            category: e.target.value,
                          })
                        }
                        className={cellInput}
                      >
                        {categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2">
                      <select
                        value={editDraft.stationId}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            stationId: Number(e.target.value),
                          })
                        }
                        className={cellInput}
                      >
                        {stations.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="checkbox"
                        checked={editDraft.available}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            available: e.target.checked,
                          })
                        }
                      />
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <button
                        onClick={() => saveEdit(item.id)}
                        disabled={busy}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:bg-slate-300"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="ml-2 rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
                      >
                        Cancel
                      </button>
                    </td>
                  </tr>
                ) : (
                  <tr className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {item.name}
                      </div>
                      {item.description && (
                        <div className="text-xs text-slate-400">
                          {item.description}
                        </div>
                      )}
                      <button
                        onClick={() => toggleExpanded(item.id)}
                        className={`mt-1 text-xs font-semibold ${
                          expandedId === item.id
                            ? 'text-indigo-700'
                            : 'text-indigo-500 hover:text-indigo-700'
                        }`}
                      >
                        {expandedId === item.id ? '▾' : '▸'} Options (
                        {item.optionGroups.reduce(
                          (sum, group) => sum + group.options.length,
                          0,
                        )}
                        )
                      </button>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      ₹{item.price}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {item.category}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{item.station}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => toggleAvailable(item)}
                        disabled={busy}
                        className={`relative h-6 w-11 rounded-full transition ${
                          item.available ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                        aria-label="Toggle availability"
                      >
                        <span
                          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                            item.available ? 'left-[22px]' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => startEdit(item)}
                        className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="ml-2 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                )}
                {expandedId === item.id && (
                  <tr className="bg-slate-50/60">
                    <td colSpan={6} className="px-4 py-4">
                      <div className="max-w-3xl">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Tap-to-choose options — the waiter must pick one
                          choice per group
                        </p>

                        {item.optionGroups.length === 0 && (
                          <p className="mt-2 text-sm text-slate-400">
                            No option groups yet — add one below (e.g.
                            “Variant”, “Sauce”, “Preparation”).
                          </p>
                        )}

                        {item.optionGroups.map((group) => {
                          const hasLiveOption = group.options.some(
                            (option) => option.available,
                          )
                          return (
                            <div
                              key={group.id}
                              className="mt-3 rounded-xl border border-slate-200 bg-white p-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm font-semibold text-slate-800">
                                  {group.name}
                                  {!hasLiveOption && (
                                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                                      hidden from waiter — no available choices
                                    </span>
                                  )}
                                </p>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() =>
                                      setAddingOption({
                                        groupId: group.id,
                                        name: '',
                                        price: '',
                                      })
                                    }
                                    className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                                  >
                                    + Choice
                                  </button>
                                  <button
                                    onClick={() =>
                                      runAction(() =>
                                        deleteOptionGroup(group.id),
                                      )
                                    }
                                    disabled={busy}
                                    className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                                  >
                                    Delete group
                                  </button>
                                </div>
                              </div>

                              <ul className="mt-1 divide-y divide-slate-100">
                                {group.options.map((option) =>
                                  editingOption?.id === option.id ? (
                                    <li
                                      key={option.id}
                                      className="flex flex-wrap items-center gap-2 py-2"
                                    >
                                      <input
                                        value={editingOption.name}
                                        onChange={(e) =>
                                          setEditingOption({
                                            ...editingOption,
                                            name: e.target.value,
                                          })
                                        }
                                        className={cellInput + ' w-44'}
                                      />
                                      <input
                                        type="number"
                                        min={0}
                                        placeholder="₹ (empty = same price)"
                                        value={editingOption.price}
                                        onChange={(e) =>
                                          setEditingOption({
                                            ...editingOption,
                                            price: e.target.value,
                                          })
                                        }
                                        className={cellInput + ' w-44'}
                                      />
                                      <button
                                        onClick={handleSaveOption}
                                        disabled={busy}
                                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:bg-slate-300"
                                      >
                                        Save
                                      </button>
                                      <button
                                        onClick={() => setEditingOption(null)}
                                        className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
                                      >
                                        Cancel
                                      </button>
                                    </li>
                                  ) : (
                                    <li
                                      key={option.id}
                                      className="flex items-center justify-between gap-2 py-2"
                                    >
                                      <span
                                        className={`text-sm ${
                                          option.available
                                            ? 'text-slate-700'
                                            : 'text-slate-400 line-through'
                                        }`}
                                      >
                                        {option.name}
                                        {option.price !== null ? (
                                          <span className="ml-1.5 text-xs font-semibold text-indigo-600">
                                            ₹{option.price}
                                          </span>
                                        ) : (
                                          <span className="ml-1.5 text-xs text-slate-400">
                                            same price
                                          </span>
                                        )}
                                      </span>
                                      <span className="flex items-center gap-2">
                                        <button
                                          onClick={() =>
                                            toggleOptionAvailable(option)
                                          }
                                          disabled={busy}
                                          className={`relative h-5 w-9 rounded-full transition ${
                                            option.available
                                              ? 'bg-emerald-500'
                                              : 'bg-slate-300'
                                          }`}
                                          aria-label="Toggle choice availability"
                                        >
                                          <span
                                            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
                                              option.available
                                                ? 'left-[18px]'
                                                : 'left-0.5'
                                            }`}
                                          />
                                        </button>
                                        <button
                                          onClick={() =>
                                            setEditingOption({
                                              id: option.id,
                                              name: option.name,
                                              price:
                                                option.price === null
                                                  ? ''
                                                  : String(option.price),
                                            })
                                          }
                                          className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                                        >
                                          Edit
                                        </button>
                                        <button
                                          onClick={() =>
                                            runAction(() =>
                                              deleteOption(option.id),
                                            )
                                          }
                                          disabled={busy}
                                          aria-label={`Delete ${option.name}`}
                                          className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                                        >
                                          ✕
                                        </button>
                                      </span>
                                    </li>
                                  ),
                                )}
                              </ul>

                              {addingOption?.groupId === group.id && (
                                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                                  <input
                                    autoFocus
                                    placeholder="Choice name"
                                    value={addingOption.name}
                                    onChange={(e) =>
                                      setAddingOption({
                                        ...addingOption,
                                        name: e.target.value,
                                      })
                                    }
                                    className={cellInput + ' w-44'}
                                  />
                                  <input
                                    type="number"
                                    min={0}
                                    placeholder="₹ (empty = same price)"
                                    value={addingOption.price}
                                    onChange={(e) =>
                                      setAddingOption({
                                        ...addingOption,
                                        price: e.target.value,
                                      })
                                    }
                                    className={cellInput + ' w-44'}
                                  />
                                  <button
                                    onClick={handleAddOption}
                                    disabled={busy || !addingOption.name.trim()}
                                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:bg-slate-300"
                                  >
                                    Add
                                  </button>
                                  <button
                                    onClick={() => setAddingOption(null)}
                                    className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </div>
                          )
                        })}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input
                            placeholder="New group name (e.g. Variant, Sauce)"
                            value={newGroupName}
                            onChange={(e) => setNewGroupName(e.target.value)}
                            className={cellInput + ' w-64'}
                          />
                          <button
                            onClick={() => handleAddGroup(item.id)}
                            disabled={busy || !newGroupName.trim()}
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:bg-slate-300"
                          >
                            + Add group
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {confirmDeleteId !== null && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Delete item?</h3>
            <p className="mt-2 text-sm text-slate-500">
              This permanently removes the item. Items that already appear in
              order history can’t be deleted — mark them unavailable instead.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={busy}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
