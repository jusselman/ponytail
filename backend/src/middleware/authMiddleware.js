const jwt = require('jsonwebtoken');
const db = require('../config/db');

const SUSPENDED_MESSAGE = 'This account has been suspended. If you think this is a mistake, email support@ponytail.app.';

// Signed-in routes. Besides checking the token's signature, look the account
// up on every request: a deleted account's token used to keep working until it
// expired (SECURITY_RISKS.md SR-47), and a suspended account (set by
// scripts/reviewReports.js) must stop working at once, not in 7 days.
const requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized. No token provided.' });
  }

  const token = authHeader.split(' ')[1];

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized. Invalid or expired token.' });
  }

  try {
    const { rows: [account] } = await db.query('SELECT suspended_at FROM users WHERE id = $1', [decoded.id]);
    if (!account) return res.status(401).json({ error: 'This account no longer exists.', code: 'NO_ACCOUNT' });
    if (account.suspended_at) return res.status(403).json({ error: SUSPENDED_MESSAGE, code: 'SUSPENDED' });
  } catch (err) {
    console.error('Auth lookup error:', err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }

  req.user = decoded;
  next();
};

module.exports = { requireAuth, SUSPENDED_MESSAGE };
