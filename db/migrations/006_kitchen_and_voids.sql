-- ============================================================================
-- Hotel OMS — 006_kitchen_and_voids.sql
-- ----------------------------------------------------------------------------
-- Three related kitchen/accounting upgrades:
--   1. Per-item completion, so the kitchen "lane" screen can mark individual
--      dishes done instead of the whole ticket at once.
--   2. Void handling on orders (with an audit trail of who/when/why).
--   3. The new 'South Indian' kitchen station.
--
-- Run order: after 001..005.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- 1. Per-item status on order_items
-- ----------------------------------------------------------------------------
-- Each line item now tracks its own progress so a chef can tick off dishes one
-- by one on the lane screen. completed_at records when it was marked done.
--   * status       — 'pending' until cooked, then 'done'. Defaults to 'pending'
--                    so existing rows are treated as not-yet-done.
--   * completed_at — when the item flipped to 'done' (NULL while pending).
-- ----------------------------------------------------------------------------
ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'done')),
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- ----------------------------------------------------------------------------
-- 2. Void handling on orders
-- ----------------------------------------------------------------------------
-- A KOT can be voided (e.g. mis-fired, guest cancelled). We keep the row for
-- the gapless-KOT audit (see 005) rather than deleting it — a void is a visible
-- 'void' status, not a hole in the sequence — and record who voided it, when,
-- and why.
--
-- First we must widen the status CHECK from ('pending','done') to include
-- 'void'. The constraint was created inline in 001 so Postgres auto-named it.
-- It is almost certainly 'orders_status_check' (table name + column + _check).
-- To confirm the real name on your database, run in psql:
--
--     \d orders
--
-- and look under "Check constraints:" for the one referencing status, or:
--
--     SELECT conname FROM pg_constraint
--     WHERE conrelid = 'orders'::regclass AND contype = 'c';
--
-- If yours is named differently, change the DROP line below to match.
-- ----------------------------------------------------------------------------
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders
    ADD CONSTRAINT orders_status_check
        CHECK (status IN ('pending', 'done', 'void'));

-- Audit columns for the void. voided_by points at the admin/owner/accounts user who
-- did it (admin_users); ON DELETE is left as the default (NO ACTION/RESTRICT)
-- so a user with voids on record can't be deleted out from under the audit.
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS voided_at   TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS voided_by   INTEGER REFERENCES admin_users(id),
    ADD COLUMN IF NOT EXISTS void_reason TEXT;

-- ----------------------------------------------------------------------------
-- 3. New 'South Indian' station
-- ----------------------------------------------------------------------------
-- Adds the station so menu items can be routed to its own kitchen screen.
-- ON CONFLICT keeps this safe to re-run (station names are unique).
-- ----------------------------------------------------------------------------
INSERT INTO stations (name) VALUES ('South Indian')
ON CONFLICT (name) DO NOTHING;
