-- 026_copyright_notices.sql
-- Copyright takedowns under the DMCA (Terms section 5). Every notice Ponytail
-- receives is kept here with what was done about it, because the legal
-- protection for hosting uploads depends on acting on notices quickly, handling
-- counter-notices, and closing the accounts of repeat infringers, and on being
-- able to show that it was done. Managed only with scripts/copyright.js.
--   psql "$DATABASE_URL" -f backend/src/db/migrations/026_copyright_notices.sql
CREATE TABLE IF NOT EXISTS copyright_notices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Who sent it, and what they say is infringed
    complainant_name TEXT NOT NULL,
    complainant_email TEXT NOT NULL,
    work_described TEXT NOT NULL,
    notice_text TEXT,
    -- incomplete: missing required parts, nothing removed, complainant asked to fix it
    -- removed: content taken down (counts as a strike)
    -- counter_received: uploader disputed; restore after 10 to 14 business days
    -- lawsuit: complainant went to court, content stays down (counts as a strike)
    -- restored: put back after a valid counter-notice (no strike)
    -- withdrawn: complainant took the notice back, content restored (no strike)
    status TEXT NOT NULL CHECK (status IN ('incomplete', 'removed', 'counter_received', 'lawsuit', 'restored', 'withdrawn')),
    -- The track, as it was, so it can be put back exactly
    track_id TEXT,
    track_title TEXT,
    track_artist TEXT,
    uploader_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    uploader_username TEXT,
    held_track JSONB,
    held_playlist_entries JSONB,
    held_files JSONB,
    removed_at TIMESTAMPTZ,
    counter_received_at TIMESTAMPTZ,
    counter_text TEXT,
    restore_earliest DATE,
    restore_latest DATE,
    lawsuit_at TIMESTAMPTZ,
    restored_at TIMESTAMPTZ,
    handled_by TEXT,
    notes TEXT
);

CREATE INDEX IF NOT EXISTS copyright_notices_uploader ON copyright_notices (uploader_user_id);
CREATE INDEX IF NOT EXISTS copyright_notices_open ON copyright_notices (status) WHERE status IN ('removed', 'counter_received', 'incomplete');

-- When the uploader confirmed they hold the rights to a track (Terms section 3).
-- The upload screen asks every time; the server refuses an upload without it.
ALTER TABLE seed_tracks ADD COLUMN IF NOT EXISTS rights_confirmed_at TIMESTAMPTZ;
