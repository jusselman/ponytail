const jwt = require('jsonwebtoken');
const { ACCESS_TTL } = require('./sessions');

// One place that makes and checks login (access) tokens (SECURITY_RISKS.md
// SR-11, SR-43, SR-50).
// - The token holds only the account id and the session id, no email: a token
//   is signed, not encrypted, so anyone who sees one can read it.
// - It lasts 15 minutes; the app renews it through its session (utils/sessions.js).
// - The algorithm is pinned on both sides, so a token can't pick its own.
const ALGORITHM = 'HS256';

const generateToken = ({ id, sessionId }) => jwt.sign(
  { id, sid: sessionId },
  process.env.JWT_SECRET,
  { algorithm: ALGORITHM, expiresIn: ACCESS_TTL }
);

// Throws when the signature, algorithm or expiry is wrong
const verifyToken = (token) => jwt.verify(token, process.env.JWT_SECRET, { algorithms: [ALGORITHM] });

module.exports = { generateToken, verifyToken };
