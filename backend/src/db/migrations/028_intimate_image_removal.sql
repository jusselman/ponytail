-- 028_intimate_image_removal.sql
-- The TAKE IT DOWN Act (47 U.S.C. 223a), enforced by the FTC since May 19, 2026.
-- Anyone shown in an intimate image shared without their consent (or someone
-- acting for them) can ask Ponytail to remove it, with or without an account.
-- A valid request must be removed, with any identical copies, within 48 hours.
-- Every request and what was done about it is kept here: the record is what
-- shows Ponytail acted in good faith. Managed with scripts/removalRequests.js.
--   psql "$DATABASE_URL" -f backend/src/db/migrations/028_intimate_image_removal.sql

CREATE TABLE IF NOT EXISTS removal_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_number TEXT NOT NULL UNIQUE,        -- given to the requester, e.g. IR-7K2P9QXM
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    due_at TIMESTAMPTZ NOT NULL,             -- received_at + 48 hours
    -- The four parts the law requires: signature, what and where, a
    -- good-faith statement, and how to reach the requester
    requester_name TEXT NOT NULL,
    requester_email TEXT NOT NULL,
    on_behalf BOOLEAN NOT NULL DEFAULT FALSE,
    relationship TEXT,                       -- when acting for the person shown
    signature TEXT NOT NULL,
    locator TEXT NOT NULL,                   -- link or description of where the image is
    statement TEXT NOT NULL,                 -- the good-faith statement as they agreed to it
    details TEXT,
    -- Filled in when the request was sent from the image's own Report button
    target_type TEXT,
    target_id TEXT,
    image_url TEXT,
    requester_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'removed', 'need_info', 'not_found', 'declined')),
    resolved_at TIMESTAMPTZ,
    resolution TEXT,
    removed_items JSONB,
    handled_by TEXT
);
CREATE INDEX IF NOT EXISTS removal_requests_open ON removal_requests (due_at) WHERE status IN ('open', 'need_info');

-- Fingerprints (SHA-256) of removed images. An identical copy already on
-- Ponytail is found and removed with the original, and an identical upload is
-- refused (utils/uploads.js). The image itself is never kept.
CREATE TABLE IF NOT EXISTS blocked_image_hashes (
    sha256 TEXT PRIMARY KEY,
    request_id UUID REFERENCES removal_requests(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- In-app reports can now say "intimate image shared without consent"
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_reason_check;
ALTER TABLE reports ADD CONSTRAINT reports_reason_check CHECK (reason IN (
    'spam', 'harassment', 'sexual', 'violence', 'self_harm', 'copyright', 'impersonation',
    'other', 'problem', 'intimate'));
