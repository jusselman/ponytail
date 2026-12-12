-- 025_token_version.sql
-- Lets the server cancel login tokens (SECURITY_RISKS.md SR-11, first step).
-- Every token carries the account's token_version; the server refuses a token
-- whose version no longer matches. Signing out, changing the password and
-- deleting the account raise the number, so copies of old tokens stop working
-- at once instead of lasting 7 days.
--   psql "$DATABASE_URL" -f backend/src/db/migrations/025_token_version.sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
