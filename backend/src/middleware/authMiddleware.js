const { verifyToken } = require('../utils/tokens');
const db = require('../config/db');

const SUSPENDED_MESSAGE = 'This account has been suspended. If you think this is a mistake, email support@ponytail.app.';

// Signed-in routes. Besides checking the token's signature, look the account
// up on every request: a deleted account's token used to keep working until it
// expired (SECURITY_RISKS.md SR-47), a cancelled token must stop at once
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
    return res.status(401).json({ error: 'Your session has ended. Please sign in again.', code: 'SESSION_ENDED' });
  }

  try {
    const { rows: [account] } = await db.query('SELECT suspended_at, token_version FROM users WHERE id = $1', [decoded.id]);
    if (!account) return res.status(401).json({ error: 'This account no longer exists.', code: 'NO_ACCOUNT' });
    // Signed out, password changed, or "sign out everywhere": this copy of the
    // token was cancelled (SR-11). Tokens from before migration 025 have no
    // version and count as 0.
    if ((decoded.tv ?? 0) !== account.token_version) {
      return res.status(401).json({ error: 'Your session has ended. Please sign in again.', code: 'SESSION_ENDED' });
    }
    if (account.suspended_at) return res.status(403).json({ error: SUSPENDED_MESSAGE, code: 'SUSPENDED' });
  } catch (err) {
    console.error('Auth lookup error:', err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }

  // Only the id is trusted from the token; anything else is looked up (SR-43)
  req.user = { id: decoded.id };
  next();
};

module.exports = { requireAuth, SUSPENDED_MESSAGE };
