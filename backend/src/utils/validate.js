// Signup and password rules, checked on the server so calling the API directly
// can't skip them (SECURITY_RISKS.md SR-38). The app's screens show the same
// rules; these are the ones that count.

// A practical check, not the full email standard: something@something.tld,
// no spaces, 254 characters at most (the longest address mail systems accept)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const emailError = (email) => {
  if (!email) return 'Please enter your email.';
  if (email.length > 254 || !EMAIL_RE.test(email)) return 'Please enter a valid email address.';
  return null;
};

// bcrypt only uses the first 72 bytes of a password and ignores the rest, so a
// longer one would look accepted while partly not counting. Bytes, not
// characters: an emoji is 4 bytes.
const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72;
const passwordError = (password, label = 'Password') => {
  if (typeof password !== 'string' || password.length === 0) return `Please enter a ${label.toLowerCase()}.`;
  if (password.length < PASSWORD_MIN) return `${label} must be at least ${PASSWORD_MIN} characters.`;
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) return `${label} is too long (72 bytes at most; emoji and accented letters count as more than one).`;
  return null;
};

// ?limit= on catalog routes: a whole number from 1 to 50, never whatever was
// sent (SR-60). Missing or unreadable falls back to the route's default.
const clampLimit = (value, fallback = 20, max = 50) => {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) return Math.min(fallback, max);
  return Math.min(n, max);
};

module.exports = { emailError, passwordError, clampLimit, PASSWORD_MIN, PASSWORD_MAX_BYTES };
