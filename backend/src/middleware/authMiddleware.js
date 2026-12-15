const { verifyToken } = require('../utils/tokens');
const db = require('../config/db');

const SUSPENDED_MESSAGE = 'This account has been suspended. If you think this is a mistake, email support@ponytail.app.';

// Signed-in routes. Besides checking the token's signature, look the account
// up on every request: a deleted account's token used to keep working until it
// expired (SECURITY_RISKS.md SR-47), an ended session must stop at once
// (SR-11), and a suspended account (set by
// scripts/reviewReports.js) must stop working at once, not in 7 days.
const requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Please sign in.', code: 'NO_TOKEN' });
  }

  const token = authHeader.split(' ')[1];

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (err) {
    // An expired access token is routine every 15 minutes: the app renews it
    // and carries on. Anything else is a bad token.
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Your sign-in needs renewing.', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ error: 'Your session has ended. Please sign in again.', code: 'SESSION_ENDED' });
  }
  // Tokens from before sessions existed (no session id) are no longer accepted
  if (!decoded.sid) {
    return res.status(401).json({ error: 'Your session has ended. Please sign in again.', code: 'SESSION_ENDED' });
  }

  try {
    const { rows: [account] } = await db.query(
      `SELECT u.suspended_at, s.id AS session_id, s.revoked_at
       FROM users u LEFT JOIN sessions s ON s.id = $2 AND s.user_id = u.id
       WHERE u.id = $1`,
      [decoded.id, decoded.sid]
    );
    if (!account) return res.status(401).json({ error: 'This account no longer exists.', code: 'NO_ACCOUNT' });
    // Signed out on this device, password changed elsewhere, or the session
    // expired: this token stops working at once, not in 15 minutes (SR-11)
    if (!account.session_id || account.revoked_at) {
      return res.status(401).json({ error: 'Your session has ended. Please sign in again.', code: 'SESSION_ENDED' });
    }
    if (account.suspended_at) return res.status(403).json({ error: SUSPENDED_MESSAGE, code: 'SUSPENDED' });
  } catch (err) {
    console.error('Auth lookup error:', err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }

  // Only the ids are trusted from the token; anything else is looked up (SR-43)
  req.user = { id: decoded.id, sid: decoded.sid };
  next();
};

module.exports = { requireAuth, SUSPENDED_MESSAGE };
