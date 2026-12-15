-- 027_sessions.sql
-- One row per signed-in device (SECURITY_RISKS.md SR-11, step 2).
-- The app now gets a login token that lasts 15 minutes and lives only in the
-- page's memory. To get a new one it uses a refresh token kept in a cookie that
-- page scripts can't read. Only a hash of the refresh token is stored here, so
-- a copy of this table can't be used to sign in. Signing out ends only this
-- device's session; changing the password ends every other one.
--   psql "$DATABASE_URL" -f backend/src/db/migrations/027_sessions.sql
CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_hash TEXT NOT NULL,
    -- The token it replaced, kept briefly: two tabs renewing at the same
    -- moment is normal, but an old token used later means it was copied
    previous_hash TEXT,
    rotated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    revoked_reason TEXT,
    user_agent TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS sessions_refresh_hash ON sessions (refresh_hash);
CREATE INDEX IF NOT EXISTS sessions_previous_hash ON sessions (previous_hash) WHERE previous_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
