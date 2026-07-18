-- ============================================================================
-- Hotel OMS — 005_kot_numbering.sql
-- ----------------------------------------------------------------------------
-- Gapless, per-business-day KOT (Kitchen Order Ticket) numbers.
--
-- One order = one KOT. Each business day the numbering restarts at 1 and is
-- handed out WITHOUT gaps. "Gapless" matters for the next-day accounts review:
-- the accounts user/owner can confirm "KOTs 1..N exist today, none missing" — which
-- proves no order was quietly deleted or pocketed. A free/destroyed order would
-- show up as a hole in the sequence.
--
-- Mechanics (enforced by application code in a transaction, see orders route):
--   * kot_counters holds, per business_date, the highest number issued so far.
--   * Issuing a KOT = bump last_number for today's row (creating it at 1 if the
--     day has no row yet) and stamp that number onto the order.
--   * The partial unique index below is the hard backstop: the DB physically
--     refuses to let two orders share the same (business_date, kot_number).
--
-- Run order: after 001..004.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- kot_counters
-- ----------------------------------------------------------------------------
-- One row per business day. last_number is the most recent number handed out
-- that day; the next KOT for the day is last_number + 1. A day's first order
-- inserts the row with last_number = 1.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS kot_counters (
    business_date  DATE PRIMARY KEY,
    last_number    INTEGER NOT NULL
);

-- ----------------------------------------------------------------------------
-- Stamp every order with the KOT number and the business day it belongs to.
-- Nullable on purpose: rows created before this migration won't have values,
-- and the partial unique index below deliberately ignores those NULL rows.
-- ----------------------------------------------------------------------------
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS kot_number    INTEGER,
    ADD COLUMN IF NOT EXISTS business_date DATE;

-- ----------------------------------------------------------------------------
-- Hard guarantee of uniqueness within a business day. PARTIAL (WHERE kot_number
-- IS NOT NULL) so the pre-existing orders that still have NULL kot_number/
-- business_date don't all collide on (NULL, NULL) and break the index.
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_business_date_kot
    ON orders (business_date, kot_number)
    WHERE kot_number IS NOT NULL;
