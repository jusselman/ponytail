const bcrypt = require('bcrypt');
const { generateToken } = require('../utils/tokens');
const { startSession } = require('../utils/sessions');
const { emailError, passwordError } = require('../utils/validate');
const db = require('../config/db');
const { cityLabel } = require('../services/geo');
const { normalizeEmail } = require('../utils/email');
const { cleanLine, LIMITS } = require('../utils/cleanText');
const { assertUsernameAvailable, normalizeUsername } = require('../services/usernames');
const { assertNameAvailable, effectiveName, sendNameError, NameError } = require('../services/artistIdentity');
const { MIN_SIGNUP_AGE, ageOn } = require('../utils/age');
const { SUSPENDED_MESSAGE } = require('../middleware/authMiddleware');

// POST /api/auth/register
const register = async (req, res) => {
  // is_artist is self-declared at signup by the separate musician registration flow —
  // instant, no approval step, per product decision. Regular/listener signup never
  // sends this field, so it defaults to false exactly as before.
  //
  // location/genre/subgenre/mood/sound_description are the musician onboarding's
  // extra steps (city, Tag 1/2/4/5 in the enriched_db.csv vocabulary) — only sent
  // by the musician signup flow, always null/undefined for listener signup. These
  // seed both the personalized radio station and the track upload endpoint, which
  // stamps every new upload with these same values instead of asking per track.
  const {
    email: rawEmail, username: rawUsername, password, display_name: rawDisplayName, is_artist,
    location: rawLocation, location_place_id, genre, subgenre, mood, sound_description,
    birth_date,
  } = req.body;

  // ── Age first, before anything is checked or stored (COPPA): under 13 gets
  // the same neutral answer the app shows, and nothing about them is kept. ──
  const age = ageOn(birth_date);
  if (age === null) return res.status(400).json({ error: 'Please enter your date of birth.', code: 'BIRTH_DATE' });
  if (age < MIN_SIGNUP_AGE) return res.status(403).json({ error: "Sorry, you can't create a Ponytail account.", code: 'AGE' });

  const email = normalizeEmail(rawEmail);
  // Email format and password length, checked here and not only in the app (SR-38)
  const badInput = emailError(email) || passwordError(password);
  if (badInput) return res.status(400).json({ error: badInput, code: 'INVALID_SIGNUP' });
  // Usernames are chosen at signup, stored in lower case and compared ignoring
  // capitals (SECURITY_RISKS.md SR-35, SR-42); the rules are in services/usernames.js
  const username = normalizeUsername(rawUsername);
  // Names and places: one line, no hidden characters, length-capped (SR-61, SR-62)
  const display_name = rawDisplayName == null ? null : (cleanLine(rawDisplayName, LIMITS.displayName) || null);
  const location = rawLocation == null ? null : (cleanLine(rawLocation, LIMITS.location) || null);

  try {
    // Check if email already exists
    const existingEmail = await db.query(
      'SELECT id FROM users WHERE lower(email) = $1',
      [email]
    );
    if (existingEmail.rows.length > 0) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    // ── Username: format, reserved words, taken, and artist names ──
    await assertUsernameAvailable(username);

    // ── Display name: no posing as a catalog artist or another artist on Ponytail ──
    const asArtist = Boolean(is_artist);
    const shownName = effectiveName(display_name, username);
    await assertNameAvailable(shownName, { isArtist: asArtist });

    // Hash password
    const saltRounds = 12;
    const password_hash = await bcrypt.hash(password, saltRounds);

    // Sound description is capped at 30 characters — enforced client-side in the
    // onboarding form and backstopped by a CHECK constraint on the column, but
    // trim defensively here too in case a caller skips the form entirely.
    const trimmedSoundDescription = sound_description
      ? sound_description.trim().slice(0, 30)
      : null;

    // ── The onboarding city picker sends location_place_id (a places row, see
    // migration 011). Resolve it to coordinates so Discovery's Place filter and
    // "Near me" can find this musician; the label replaces any typed text. ──
    let place = null;
    const placeId = parseInt(location_place_id, 10);
    if (placeId) {
      const placeResult = await db.query(`SELECT * FROM places WHERE id = $1 AND kind = 'city'`, [placeId]);
      place = placeResult.rows[0] || null;
    }
    const locationLabel = place ? cityLabel(place) : (location || null);

    // Insert user
    const result = await db.query(
      `INSERT INTO users (email, username, display_name, password_hash, is_artist,
                          location, genre, subgenre, mood, sound_description,
                          location_place_id, location_lat, location_lng, location_country, location_region,
                          birth_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING id, email, username, display_name, is_artist,
                 location, genre, subgenre, mood, sound_description, created_at`,
      [
        email, username, display_name || username, password_hash, Boolean(is_artist),
        locationLabel, genre || null, subgenre || null, mood || null, trimmedSoundDescription,
        place?.id ?? null, place?.lat ?? null, place?.lng ?? null, place?.country_code ?? null, place?.admin1_code ?? null,
        birth_date,
      ]
    );

    const user = result.rows[0];
    // A session for this device: a refresh cookie, plus a 15-minute login token
    const sessionId = await startSession(db, req, res, user.id);
    const token = generateToken({ id: user.id, sessionId });

    res.status(201).json({ token, user });
  } catch (err) {
    if (sendNameError(res, err)) return;
    // Two signups racing for the same email or name: a unique index catches the
    // second one. Say which, rather than always blaming the name (SR-40).
    if (err.code === '23505') {
      if (/email/i.test(err.constraint || '')) return res.status(409).json({ error: 'An account with that email already exists.' });
      return res.status(409).json({ error: 'That name or username is already taken.', code: 'NAME_TAKEN' });
    }
    console.error('Register error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

// POST /api/auth/login
const login = async (req, res) => {
  // Passport local strategy handles validation
  // If we reach here, req.user is populated, and the password was right. Only
  // then is a suspension mentioned, so it never reveals whether an email has an
  // account (reviewReports.js sets suspended_at).
  if (req.user.suspended_at) return res.status(403).json({ error: SUSPENDED_MESSAGE, code: 'SUSPENDED' });
  let token;
  try {
    // A session for this device: a refresh cookie, plus a 15-minute login token
    const sessionId = await startSession(db, req, res, req.user.id);
    token = generateToken({ id: req.user.id, sessionId });
  } catch (err) {
    console.error('Login session error:', err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
  res.json({
    token,
    user: {
      id: req.user.id,
      email: req.user.email,
      username: req.user.username,
      display_name: req.user.display_name,
      is_artist: req.user.is_artist,
      artist_verified: !!req.user.artist_verified,
    }
  });
};

// GET /api/auth/me
const getMe = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, email, username, display_name, favorite_artists, profile_picture, is_artist,
              artist_verified,
              location, genre, subgenre, mood, sound_description,
              (SELECT COUNT(*)::int FROM user_follows WHERE followed_id = users.id) AS followers_count,
              (SELECT COUNT(*)::int FROM user_follows WHERE follower_id = users.id) AS following_count
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Could not fetch user.' });
  }
};

module.exports = { register, login, getMe };