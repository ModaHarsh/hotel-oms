import type { FastifyInstance } from 'fastify'
import sql from '../db.js'

// Shape every menu item follows. Matches the contract the waiter app consumes.
// NOTE: prices are in RUPEES here (e.g. 280), while the database stores paise
// (e.g. 28000). We convert paise -> rupees below so the API contract the
// frontend was built against stays unchanged.
export interface MenuOption {
  id: number
  name: string
  // Rupees. null = the choice does not change the price (a flavour).
  // Set = this choice REPLACES the item's base price (a priced variant).
  price: number | null
  available: boolean
}

export interface MenuOptionGroup {
  id: number
  name: string
  options: MenuOption[]
}

export interface MenuItem {
  id: number
  name: string
  price: number // rupees — the base price (cheapest variant when priced options exist)
  category: string
  station: string
  available: boolean
  optionGroups: MenuOptionGroup[]
}

// Raw rows as they come back from PostgreSQL — prices still INTEGER paise.
interface MenuRow {
  id: number
  name: string
  price: number // paise
  category: string
  station: string
  available: boolean
}

interface OptionRow {
  groupId: number
  menuItemId: number
  groupName: string
  optionId: number
  optionName: string
  price: number | null // paise
  available: boolean
}

export async function menuRoutes(app: FastifyInstance) {
  // GET /api/menu — available menu items joined with their station name, each
  // carrying its tap-to-choose option groups. Only available items and
  // available options are returned, so toggling availability in the admin
  // panel hides an item — or a single choice — from the waiter app on its
  // next menu load. A group whose every option is retired disappears with it.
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

    // All available options of all groups, ordered the way they should render.
    const optionRows = await sql<OptionRow[]>`
      SELECT
        g.id AS "groupId",
        g.menu_item_id AS "menuItemId",
        g.name AS "groupName",
        o.id AS "optionId",
        o.name AS "optionName",
        o.price,
        o.available
      FROM menu_item_option_groups g
      JOIN menu_item_options o ON o.group_id = g.id
      WHERE o.available = TRUE
      ORDER BY g.menu_item_id, g.position, g.id, o.position, o.id
    `

    // Stitch options under their item, preserving the query's ordering.
    const groupsByItem = new Map<number, MenuOptionGroup[]>()
    const groupById = new Map<number, MenuOptionGroup>()
    for (const row of optionRows) {
      let group = groupById.get(row.groupId)
      if (!group) {
        group = { id: row.groupId, name: row.groupName, options: [] }
        groupById.set(row.groupId, group)
        const list = groupsByItem.get(row.menuItemId) ?? []
        list.push(group)
        groupsByItem.set(row.menuItemId, list)
      }
      group.options.push({
        id: row.optionId,
        name: row.optionName,
        price: row.price === null ? null : row.price / 100,
        available: row.available,
      })
    }

    // Convert paise -> rupees so the frontend keeps receiving rupee values.
    return rows.map((row): MenuItem => ({
      ...row,
      price: row.price / 100,
      optionGroups: groupsByItem.get(row.id) ?? [],
    }))
  })
}
