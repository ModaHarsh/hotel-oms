-- ============================================================================
-- Hotel OMS — 003_add_completed_at.sql
-- ----------------------------------------------------------------------------
-- Adds a completed_at timestamp to orders so the kitchen "Mark as Done" action
-- can record WHEN an order was finished (not just flip its status).
--
--   * completed_at — NULL while the order is still 'pending'; set to the time
--     the kitchen marked it done. Nullable because most rows start without it.
--
-- Run order: after 001_initial_schema.sql and 002_seed_data.sql.
-- Safe to run on a populated database: IF NOT EXISTS makes it idempotent and
-- existing pending orders simply keep completed_at = NULL.
-- ============================================================================

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
