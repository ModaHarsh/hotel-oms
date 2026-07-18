-- ============================================================================
-- Hotel OMS — 007_accounts_role.sql
-- ----------------------------------------------------------------------------
-- Adds a least-privilege 'accounts' login for the accounts person.
-- The accounts user can do the day-end accounting work (review KOTs, verify the
-- gapless sequence, handle billing/voids review) without the full menu/table
-- control that 'admin' has.
--
-- Run order: after 001..006.
--
-- Safe to re-run, and safe to run over an earlier build that used the old
-- 'cashier' role — step 2 migrates any existing cashier row to 'accounts'.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- 1. Drop the role CHECK so we can migrate existing rows and widen the allowed
--    set. The CHECK was created inline in 004_auth.sql, so Postgres auto-named
--    it — almost certainly 'admin_users_role_check' (table + column + _check).
--    To confirm the real name on your database, run in psql:
--
--        \d admin_users
--
--    and look under "Check constraints:" for the one referencing role, or:
--
--        SELECT conname FROM pg_constraint
--        WHERE conrelid = 'admin_users'::regclass AND contype = 'c';
--
--    If yours is named differently, change the DROP line below to match.
-- ----------------------------------------------------------------------------
ALTER TABLE admin_users DROP CONSTRAINT IF EXISTS admin_users_role_check;

-- ----------------------------------------------------------------------------
-- 2. Migrate any pre-existing 'cashier' account to the new 'accounts' identity
--    (username, password, role) in one step. No-op on a fresh database.
--    New password: Accounts1234  (bcryptjs, cost 12 — same as 004_auth.sql).
-- ----------------------------------------------------------------------------
UPDATE admin_users
   SET username      = 'Accounts',
       password_hash = '$2b$12$A5GWVnu/Zam7FxUZGl3cbeC8AnJRMMaYa4nSGmDYdluT5IFmslc0a',
       role          = 'accounts'
 WHERE role = 'cashier' OR username = 'cashier';

-- ----------------------------------------------------------------------------
-- 3. Re-create the role CHECK, now allowing 'accounts' instead of 'cashier'.
-- ----------------------------------------------------------------------------
ALTER TABLE admin_users
    ADD CONSTRAINT admin_users_role_check
        CHECK (role IN ('owner', 'admin', 'accounts'));

-- ----------------------------------------------------------------------------
-- 4. Seed the accounts account for a fresh install (DEV DEFAULT — CHANGE BEFORE
--    GOING LIVE).
--      Accounts / Accounts1234   (role: accounts)
--    To change the password, generate a new bcrypt hash and UPDATE the row.
--    ON CONFLICT keeps this migration safe to re-run and a no-op if step 2
--    already renamed an existing cashier row.
-- ----------------------------------------------------------------------------
INSERT INTO admin_users (username, password_hash, role) VALUES
    ('Accounts', '$2b$12$A5GWVnu/Zam7FxUZGl3cbeC8AnJRMMaYa4nSGmDYdluT5IFmslc0a', 'accounts')
ON CONFLICT (username) DO NOTHING;
