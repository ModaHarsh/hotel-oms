-- ============================================================================
-- Hotel OMS — 004_auth.sql
-- ----------------------------------------------------------------------------
-- Authentication for the two privileged screens (owner dashboard, admin panel).
-- There are no per-staff logins — just these two role-based accounts.
--
--   * username      — login name, unique.
--   * password_hash — bcrypt hash (cost factor 12). Plain passwords are NEVER
--                     stored. Verified with bcrypt.compare at login.
--   * role          — 'owner' (read-only dashboard) or 'admin' (full control).
--   * created_at    — when the account was created.
--
-- Run order: after 001..003.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_users (
    id             SERIAL PRIMARY KEY,
    username       TEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,
    role           TEXT NOT NULL CHECK (role IN ('owner', 'admin')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- Seed accounts (DEV DEFAULTS — CHANGE THESE BEFORE GOING LIVE).
--   owner / owner1234   (role: owner)
--   admin / admin1234   (role: admin)
-- The hashes below were produced with bcryptjs at cost factor 12. To change a
-- password, generate a new bcrypt hash and UPDATE the row.
-- ON CONFLICT keeps this migration safe to re-run on an existing database.
-- ----------------------------------------------------------------------------
INSERT INTO admin_users (username, password_hash, role) VALUES
    ('owner', '$2b$12$1t2l5Vn3/uvpovU754w/COOsAOAknAIGYxCv9za.rJTJa2ON9/I5e', 'owner'),
    ('admin', '$2b$12$ah/cGcPWbhaB/FL54yFXLuK6Tsy84eFnybPgOu4RgarDMzp/fybG2', 'admin')
ON CONFLICT (username) DO NOTHING;
