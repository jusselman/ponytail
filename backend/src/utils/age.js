// ── Signup age check (COPPA; Terms section 1) ──
// The signup's BirthdayStep asks for a date of birth before anything else and
// stops anyone under 13; this repeats the check on the server so it can't be
// skipped. Keep MIN_SIGNUP_AGE in step with frontend/src/constants/legal.js.

const MIN_SIGNUP_AGE = 13;
const ADULT_AGE = 18;   // tips, purchases and payouts (Terms sections 1 and 6)

// "YYYY-MM-DD" -> { year, month, day } for a real calendar date, else null
const parseBirthDate = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day };
};

// Whole years old on `today`, or null for an invalid or future date
const ageOn = (value, today = new Date()) => {
  const birth = parseBirthDate(value);
  if (!birth) return null;
  let age = today.getFullYear() - birth.year;
  const m = today.getMonth() + 1;
  if (m < birth.month || (m === birth.month && today.getDate() < birth.day)) age -= 1;
  return age >= 0 && birth.year >= today.getFullYear() - 120 ? age : null;
};

module.exports = { MIN_SIGNUP_AGE, ADULT_AGE, parseBirthDate, ageOn };
