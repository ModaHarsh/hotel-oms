-- ============================================================================
-- Hotel OMS — 001_initial_schema.sql
-- ----------------------------------------------------------------------------
-- Initial database schema for the Hotel Order Management System.
--
-- Design notes:
--   * Prices are stored as INTEGER paise (1 rupee = 100 paise). Money is never
--     stored as a float/decimal to avoid rounding errors — display formatting
--     (e.g. ₹2.80) is the frontend's job.
--   * Status fields use CHECK constraints instead of native ENUM types so they
--     are trivial to extend with a plain ALTER in a future migration, with no
--     enum-type juggling.
--   * Timestamps use TIMESTAMPTZ (UTC-aware) and default to now() so rows are
--     self-timestamping.
--   * Foreign keys keep the order tree consistent: deleting a session cascades
--     to its orders, deleting an order cascades to its order_items. Reference
--     data (stations, menu_items, tables) is protected with RESTRICT so it
--     can't be deleted out from under live orders.
--
-- Run order: this file first, then 002_seed_data.sql.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- stations
-- ----------------------------------------------------------------------------
-- A kitchen station — e.g. 'Indian', 'Chinese', 'Tandoor', 'Continental'.
-- Each station has its own dedicated kitchen display screen. Every menu item
-- belongs to exactly one station, which is how an order is routed to the
-- correct screen. Station names are unique.
-- ----------------------------------------------------------------------------
CREATE TABLE stations (
    id    SERIAL PRIMARY KEY,
    name  TEXT NOT NULL UNIQUE
);

-- ----------------------------------------------------------------------------
-- menu_items
-- ----------------------------------------------------------------------------
-- A single dish/drink the waiter can order. Belongs to one station (so the
-- kitchen routing is unambiguous) and carries a category used to group items
-- in the waiter app (Starters, Mains, Drinks, Desserts, etc.).
--   * price      — INTEGER paise, must be >= 0.
--   * available  — soft on/off switch; an unavailable item is hidden from the
--                  waiter app but kept for history and easy re-enabling.
--   * created_at — when the item was added to the menu.
-- ----------------------------------------------------------------------------
CREATE TABLE menu_items (
    id          SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT,
    price       INTEGER NOT NULL CHECK (price >= 0),
    category    TEXT NOT NULL,
    station_id  INTEGER NOT NULL REFERENCES stations(id) ON DELETE RESTRICT,
    available   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fast lookup of all items for a station (used by the admin panel and routing).
CREATE INDEX idx_menu_items_station_id ON menu_items(station_id);

-- ----------------------------------------------------------------------------
-- tables
-- ----------------------------------------------------------------------------
-- A physical table in the restaurant. `number` is the human-facing table
-- number (1-20) the waiter selects and is unique. `status` reflects the
-- current floor state:
--   * 'free'     — no guests / no open session.
--   * 'occupied' — guests seated with an open table_session.
-- (`table` is a reserved SQL word, so the table is named `tables`.)
-- ----------------------------------------------------------------------------
CREATE TABLE tables (
    id      SERIAL PRIMARY KEY,
    number  INTEGER NOT NULL UNIQUE,
    status  TEXT NOT NULL DEFAULT 'free' CHECK (status IN ('free', 'occupied'))
);

-- ----------------------------------------------------------------------------
-- table_sessions
-- ----------------------------------------------------------------------------
-- One sitting at a table — from the first order until the table is cleared.
-- All rounds of ordering during that sitting hang off this session, which is
-- what lets the owner dashboard show the full history for a sitting.
--   * opened_at — when the session started (first order placed).
--   * closed_at — NULL while the session is live; set when the table is
--                 cleared. A table has at most one open session at a time.
-- ----------------------------------------------------------------------------
CREATE TABLE table_sessions (
    id         SERIAL PRIMARY KEY,
    table_id   INTEGER NOT NULL REFERENCES tables(id) ON DELETE RESTRICT,
    opened_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at  TIMESTAMPTZ
);

-- Speeds up "find the open session for this table" (closed_at IS NULL) lookups.
CREATE INDEX idx_table_sessions_table_id ON table_sessions(table_id);

-- ----------------------------------------------------------------------------
-- orders
-- ----------------------------------------------------------------------------
-- A single round of ordering within a session (one "fire" from the waiter).
-- A session can have many orders (the guests order more over the evening).
--   * status — 'pending' until the kitchen marks it done, then 'done'.
--   * created_at — when the round was fired; used for round timestamps.
-- ----------------------------------------------------------------------------
CREATE TABLE orders (
    id          SERIAL PRIMARY KEY,
    session_id  INTEGER NOT NULL REFERENCES table_sessions(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done'))
);

-- Speeds up listing all orders for a session (owner dashboard history view).
CREATE INDEX idx_orders_session_id ON orders(session_id);

-- ----------------------------------------------------------------------------
-- order_items
-- ----------------------------------------------------------------------------
-- A line item within an order: a menu item, a quantity, and an optional note
-- ('no onions', 'extra spicy'). One order has many order_items. The menu_item
-- reference is RESTRICT so a dish that has ever been ordered can't be hard
-- deleted (use menu_items.available = FALSE to retire it instead).
--   * quantity — must be >= 1.
--   * note     — free text, nullable.
-- ----------------------------------------------------------------------------
CREATE TABLE order_items (
    id            SERIAL PRIMARY KEY,
    order_id      INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id  INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
    quantity      INTEGER NOT NULL CHECK (quantity >= 1),
    note          TEXT
);

-- Speeds up loading all line items for an order (kitchen display + history).
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
