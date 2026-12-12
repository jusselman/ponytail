const jwt = require('jsonwebtoken');

// One place that makes and checks login tokens (SECURITY_RISKS.md SR-11, SR-43, SR-50).
// - The token holds only the account id and its token_version, no email: a
//   token is signed, not encrypted, so anyone who sees one can read it.
// - The algorithm is pinned on both sides, so a token can't pick its own.
const ALGORITHM = 'HS256';

const generateToken = (user) => jwt.sign(
  { id: user.id, tv: user.token_version ?? 0 },
  process.env.JWT_SECRET,
  { algorithm: ALGORITHM, expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
);

// Throws when the signature, algorithm or expiry is wrong
const verifyToken = (token) => jwt.verify(token, process.env.JWT_SECRET, { algorithms: [ALGORITHM] });

module.exports = { generateToken, verifyToken };
