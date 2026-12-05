-- 024_reports.sql
-- User reports (Terms section 7; Apple App Review Guideline 1.2): anyone can
-- report a track, Bulletin post or reply, a conversation, or a profile, and
-- Report a Problem in Settings lands here too. The team reviews them with
-- backend/scripts/reviewReports.js; there is deliberately no API for acting on
-- a report. Also adds account suspension, which that script sets.
-- Safe to re-run.

CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID REFERENCES users(id) ON DELETE SET NULL,
    target_type TEXT NOT NULL CHECK (target_type IN ('track', 'post', 'reply', 'conversation', 'user', 'problem')),
    target_id TEXT,                 -- seed_tracks / bulletin / conversation id, or a username; NULL for problems
    reported_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    reason TEXT NOT NULL CHECK (reason IN ('spam', 'harassment', 'sexual', 'violence', 'self_harm',
                                           'copyright', 'impersonation', 'other', 'problem')),
    note TEXT,
    snapshot JSONB,                 -- what was reported, as the server found it at report time
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
    resolution TEXT,
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One open report per person per item (a second tap just confirms the first)
CREATE UNIQUE INDEX IF NOT EXISTS reports_one_open_per_reporter
    ON reports (reporter_id, target_type, target_id)
    WHERE status = 'open' AND target_type <> 'problem' AND target_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS reports_open_queue ON reports (created_at) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS reports_by_target ON reports (target_type, target_id);

-- Suspension: set by reviewReports.js. A suspended account can't sign in, and
-- its existing login tokens stop working (middleware/authMiddleware.js).
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_reason TEXT;
