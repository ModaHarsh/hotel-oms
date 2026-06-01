// Hardcoded menu data for now (Week 2).
// In later weeks this is replaced by data fetched from the server.

export type Category = 'Starters' | 'Mains' | 'Drinks' | 'Desserts'

export type Station = 'Tandoor' | 'Indian' | 'Chinese' | 'Continental'

export type MenuItem = {
  id: number
  name: string
  price: number // rupees
  category: Category
  station: Station
}

export const menuItems: MenuItem[] = [
  { id: 1, name: 'Paneer Tikka', price: 280, category: 'Starters', station: 'Tandoor' },
  { id: 2, name: 'Dal Makhani', price: 220, category: 'Mains', station: 'Indian' },
  { id: 3, name: 'Kung Pao Chicken', price: 320, category: 'Mains', station: 'Chinese' },
  { id: 4, name: 'Chicken Tikka', price: 350, category: 'Starters', station: 'Tandoor' },
  { id: 5, name: 'Hakka Noodles', price: 240, category: 'Mains', station: 'Chinese' },
  { id: 6, name: 'Mango Lassi', price: 120, category: 'Drinks', station: 'Indian' },
]

// Derive the category tab list from the data so it stays in sync automatically.
// 'All' is prepended so the waiter can see the full menu at once.
export const categories: Array<'All' | Category> = [
  'All',
  ...Array.from(new Set(menuItems.map((item) => item.category))),
]

// A single line in the waiter's current order.
export type CartLine = {
  item: MenuItem
  quantity: number
  note: string
}
