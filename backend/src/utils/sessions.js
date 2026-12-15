const crypto = require('crypto');
const { APP_ORIGINS } = require('../config/origins');

// ── Sessions (SECURITY_RISKS.md SR-11, step 2) ──
// A sign-in creates a session: one row per device. The app gets
// - an access token: a 15-minute login token held only in the page's memory;
// - a refresh token: a random value in an httpOnly cookie, which page scripts
//   can't read, used only to get the next access token. It changes on every
//   use, and only its hash is stored.
// A stolen access token is useful for 15 minutes at most, and signing out or
// changing the password ends sessions on the server at once.

const ACCESS_TTL = '15m';
const IDLE_DAYS = 14;    // unused this long: signed out
const MAX_DAYS = 60;     // signed out after this long, used or not
const REUSE_GRACE_MS = 30 * 1000;   // two tabs renewing at once
const COOKIE = 'ponytail_refresh';
const COOKIE_PATH = '/api/auth';
const DAY = 24 * 60 * 60 * 1000;

const newRefreshToken = () => crypto.randomBytes(32).toString('base64url');
const hash = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

// Secure (HTTPS only) everywhere except plain-http local development
const secureCookies = () => process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === '1';

const setRefreshCookie = (res, token) => {
  res.cookie(COOKIE, token, {
    httpOnly: true,                 // page scripts can't read it
    secure: secureCookies(),
    sameSite: 'strict',             // never sent from another site's page
    path: COOKIE_PATH,              // only sent to sign-in routes
    maxAge: MAX_DAYS * DAY,
  });
};
const clearRefreshCookie = (res) => {
  res.clearCookie(COOKIE, { httpOnly: true, secure: secureCookies(), sameSite: 'strict', path: COOKIE_PATH });
};

// Read the refresh cookie without a cookie library
const readRefreshCookie = (req) => {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
};

// Session-cookie routes answer only pages from the app's own addresses
// (SameSite already blocks other sites; this is the second lock)
const requireAppOrigin = (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !APP_ORIGINS.includes(origin)) {
    return res.status(403).json({ error: 'Not allowed from this site.', code: 'BAD_ORIGIN' });
  }
  next();
};

// Start a session for a user who just signed in or signed up. The browser
// keeps one session: the same person signing in again (say, in a second tab)
// joins the session already there, so the first tab isn't signed out; a
// different person on a shared computer replaces it, ending the old one.
const startSession = async (db, req, res, userId) => {
  const old = readRefreshCookie(req);
  if (old) {
    const { rows: [s] } = await db.query(
      'SELECT id, user_id, revoked_at, expires_at, last_used_at FROM sessions WHERE refresh_hash = $1',
      [hash(old)]
    );
    const live = s && !s.revoked_at && new Date(s.expires_at) > new Date()
      && Date.now() - new Date(s.last_used_at).getTime() < IDLE_DAYS * DAY;
    if (live && s.user_id === userId) {
      await db.query('UPDATE sessions SET last_used_at = NOW() WHERE id = $1', [s.id]);
      return s.id;
    }
    if (s && !s.revoked_at) {
      await db.query("UPDATE sessions SET revoked_at = NOW(), revoked_reason = 'replaced by a new sign-in' WHERE id = $1", [s.id]);
    }
  }
  // Tidy this account's long-dead sessions while we're here
  await db.query(
    "DELETE FROM sessions WHERE user_id = $1 AND (revoked_at < NOW() - INTERVAL '30 days' OR expires_at < NOW() - INTERVAL '30 days')",
    [userId]
  );
  const token = newRefreshToken();
  const { rows: [s] } = await db.query(
    `INSERT INTO sessions (user_id, refresh_hash, expires_at, user_agent)
     VALUES ($1, $2, NOW() + make_interval(days => $3), $4) RETURNING id`,
    [userId, hash(token), MAX_DAYS, String(req.headers['user-agent'] || '').slice(0, 300)]
  );
  setRefreshCookie(res, token);
  return s.id;
};

// Swap a refresh token for a new one. Returns { sessionId, userId, token }
// (token null when a parallel tab already renewed it) or { error }.
const rotateSession = async (db, refreshToken, expectedUserId) => {
  if (!refreshToken) return { error: 'NO_SESSION' };
  const h = hash(refreshToken);

  const { rows: [s] } = await db.query(
    `SELECT s.*, u.suspended_at FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.refresh_hash = $1 OR s.previous_hash = $1`,
    [h]
  );
  if (!s || s.revoked_at) return { error: 'SESSION_ENDED' };

  // Another tab signed in to a different account in this browser (SR-51)
  if (expectedUserId && s.user_id !== expectedUserId) return { error: 'ACCOUNT_SWITCHED' };

  if (s.previous_hash === h) {
    // An old refresh token. Right after a renewal, it's another tab that sent
    // the same cookie at the same moment: let it through without renewing
    // again. Later, it means someone copied the token: end the session.
    if (s.rotated_at && Date.now() - new Date(s.rotated_at).getTime() < REUSE_GRACE_MS) {
      return { sessionId: s.id, userId: s.user_id, token: null, suspended: Boolean(s.suspended_at) };
    }
    await db.query("UPDATE sessions SET revoked_at = NOW(), revoked_reason = 'old refresh token reused' WHERE id = $1", [s.id]);
    return { error: 'SESSION_ENDED', reused: true };
  }

  const idleSince = Date.now() - new Date(s.last_used_at).getTime();
  if (new Date(s.expires_at) < new Date() || idleSince > IDLE_DAYS * DAY) {
    await db.query("UPDATE sessions SET revoked_at = NOW(), revoked_reason = 'expired' WHERE id = $1", [s.id]);
    return { error: 'SESSION_ENDED' };
  }

  const token = newRefreshToken();
  // Only succeeds if nobody else renewed it in between
  const { rowCount } = await db.query(
    `UPDATE sessions SET previous_hash = refresh_hash, refresh_hash = $2, rotated_at = NOW(), last_used_at = NOW()
     WHERE id = $1 AND refresh_hash = $3 AND revoked_at IS NULL`,
    [s.id, hash(token), h]
  );
  if (rowCount === 0) return { sessionId: s.id, userId: s.user_id, token: null, suspended: Boolean(s.suspended_at) };
  return { sessionId: s.id, userId: s.user_id, token, suspended: Boolean(s.suspended_at) };
};

const endSession = (db, sessionId, reason) => db.query(
  'UPDATE sessions SET revoked_at = NOW(), revoked_reason = $2 WHERE id = $1 AND revoked_at IS NULL',
  [sessionId, reason]
);

// Every session of an account, except optionally the one in use
const endOtherSessions = (db, userId, exceptSessionId, reason) => db.query(
  `UPDATE sessions SET revoked_at = NOW(), revoked_reason = $3
   WHERE user_id = $1 AND revoked_at IS NULL AND ($2::uuid IS NULL OR id <> $2::uuid)`,
  [userId, exceptSessionId || null, reason]
);

module.exports = {
  ACCESS_TTL, IDLE_DAYS, MAX_DAYS, COOKIE,
  hash, readRefreshCookie, setRefreshCookie, clearRefreshCookie, requireAppOrigin,
  startSession, rotateSession, endSession, endOtherSessions,
};
