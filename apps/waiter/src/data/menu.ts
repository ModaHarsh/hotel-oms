// Static, hardcoded data for the Week 1 static UI.
// In later weeks this is replaced by data fetched from the server.

export type Category =
  | 'Starters'
  | 'Mains'
  | 'Drinks'
  | 'Desserts'
  | 'Tandoor'

export type MenuItem = {
  id: number
  name: string
  price: number // rupees
  category: Category
}

export const categories: Category[] = [
  'Starters',
  'Mains',
  'Drinks',
  'Desserts',
  'Tandoor',
]

export const menuItems: MenuItem[] = [
  { id: 1, name: 'Paneer Tikka', price: 280, category: 'Starters' },
  { id: 2, name: 'Veg Spring Rolls', price: 190, category: 'Starters' },
  { id: 3, name: 'Chilli Paneer', price: 260, category: 'Starters' },
  { id: 4, name: 'Crispy Corn', price: 210, category: 'Starters' },

  { id: 5, name: 'Dal Makhani', price: 220, category: 'Mains' },
  { id: 6, name: 'Kung Pao Chicken', price: 320, category: 'Mains' },
  { id: 7, name: 'Hakka Noodles', price: 240, category: 'Mains' },
  { id: 8, name: 'Butter Chicken', price: 360, category: 'Mains' },
  { id: 9, name: 'Veg Biryani', price: 250, category: 'Mains' },

  { id: 10, name: 'Mango Lassi', price: 120, category: 'Drinks' },
  { id: 11, name: 'Masala Chai', price: 60, category: 'Drinks' },
  { id: 12, name: 'Fresh Lime Soda', price: 90, category: 'Drinks' },
  { id: 13, name: 'Cold Coffee', price: 140, category: 'Drinks' },

  { id: 14, name: 'Gulab Jamun', price: 110, category: 'Desserts' },
  { id: 15, name: 'Gajar Ka Halwa', price: 130, category: 'Desserts' },
  { id: 16, name: 'Ice Cream', price: 100, category: 'Desserts' },

  { id: 17, name: 'Chicken Tikka', price: 350, category: 'Tandoor' },
  { id: 18, name: 'Tandoori Roti', price: 30, category: 'Tandoor' },
  { id: 19, name: 'Seekh Kebab', price: 320, category: 'Tandoor' },
  { id: 20, name: 'Garlic Naan', price: 70, category: 'Tandoor' },
]
