-- ============================================================================
-- 010_bill_requests.sql
-- ============================================================================
-- "Request bill" from the waiter app. A bill request belongs to the SITTING
-- (table_session), not the table row: it means "this session is ready to pay",
-- and it naturally disappears when the session is closed (table cleared).
--
--   * bill_requested_at    — when the waiter tapped Request Bill. NULL = no
--                            request. Re-requesting after a dismissal stamps a
--                            fresh time.
--   * bill_request_acked_at — when an admin dismissed the notification in the
--                            admin panel. A request is PENDING while
--                            bill_requested_at is set, acked is NULL, and the
--                            session is still open.
--
-- The actual bill is produced in separate software — these columns only drive
-- the waiter → admin notification flow.
-- ============================================================================

ALTER TABLE table_sessions
    ADD COLUMN bill_requested_at     TIMESTAMPTZ,
    ADD COLUMN bill_request_acked_at TIMESTAMPTZ;
