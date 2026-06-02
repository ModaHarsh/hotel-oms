import type { FastifyInstance } from 'fastify'
import sql from '../db.js'

// Shape every menu item follows. Matches the contract the waiter app consumes.
// NOTE: `price` is in RUPEES here (e.g. 280), while the database stores paise
// (e.g. 28000). We convert paise -> rupees below so the API contract the
// frontend was built against stays unchanged.
export interface MenuItem {
  id: number
  name: string
  price: number // rupees
  category: string
  station: string
  available: boolean
}

// Raw row as it comes back from PostgreSQL — price is still INTEGER paise.
interface MenuRow {
  id: number
  name: string
  price: number // paise
  category: string
  station: string
  available: boolean
}

export async function menuRoutes(app: FastifyInstance) {
  // GET /api/menu — available menu items joined with their station name.
  // Only available items are returned, so toggling availability in the admin
  // panel hides an item from the waiter app on its next menu load.
  app.get('/menu', async () => {
    const rows = await sql<MenuRow[]>`
      SELECT
        m.id,
        m.name,
        m.price,
        m.category,
        s.name AS station,
        m.available
      FROM menu_items m
      JOIN stations s ON s.id = m.station_id
      WHERE m.available = TRUE
      ORDER BY m.id
    `

    // Convert paise -> rupees so the frontend keeps receiving rupee values.
    return rows.map((row): MenuItem => ({
      ...row,
      price: row.price / 100,
    }))
  })
}
