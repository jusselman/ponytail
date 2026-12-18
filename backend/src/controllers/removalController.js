const crypto = require('crypto');
const db = require('../config/db');
const { cleanLine, cleanParagraph } = require('../utils/cleanText');
const { normalizeEmail } = require('../utils/email');
const { emailError } = require('../utils/validate');
const { verifyToken } = require('../utils/tokens');

// ── Requests to remove an intimate image shared without consent ──
// TAKE IT DOWN Act (47 U.S.C. 223a). Open to anyone: the person shown often
// has no Ponytail account. A valid request has four parts, all required here:
// a signature, where the image is, a good-faith statement that it was shared
// without consent, and contact details. Ponytail then has 48 hours to remove
// it and any identical copies (scripts/removalRequests.js).

const STATEMENT = 'I have a good-faith belief that the intimate image identified in this request was shared without the consent of the person shown.';
const HOURS = 48;

// IR- plus 8 letters and digits, without look-alikes (0/O, 1/I)
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCaseNumber = () => `IR-${Array.from(crypto.randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join('')}`;

// The image a request from a Report button points at
const imageFor = async (type, id, extra) => {
  if (type === 'post') {
    const { rows: [r] } = await db.query('SELECT image_url FROM bulletin_posts WHERE id::text = $1', [id]);
    return r?.image_url || null;
  }
  if (type === 'user') {
    const { rows: [r] } = await db.query('SELECT profile_picture FROM users WHERE lower(username) = lower($1)', [id.replace(/^@/, '')]);
    return r?.profile_picture || null;
  }
  if (type === 'track') {
    const { rows: [r] } = await db.query(
      'SELECT uploaded_cover_url FROM seed_tracks WHERE lower(title) = lower($1) AND lower(artist) = lower($2) AND is_user_upload = TRUE LIMIT 1',
      [extra?.title || '', extra?.artist || '']
    );
    return r?.uploaded_cover_url || null;
  }
  return null;
};

// Signed in or not: a valid login just links the request to the account
const accountOf = (req) => {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  try { return verifyToken(h.slice(7)).id || null; } catch { return null; }
};

// POST /api/removal-requests
const createRemovalRequest = async (req, res) => {
  const b = req.body || {};
  const name = cleanLine(b.name, 100);
  const email = normalizeEmail(b.email);
  const signature = cleanLine(b.signature, 100);
  const locator = cleanParagraph(b.locator, 1000);
  const details = b.details ? cleanParagraph(b.details, 2000) : null;
  const onBehalf = b.onBehalf === true;
  const relationship = onBehalf ? cleanLine(b.relationship, 100) : null;

  const missing = [];
  if (!name) missing.push('your name');
  if (emailError(email)) missing.push('a valid email address');
  if (!signature) missing.push('your signature (type your full name)');
  if (!locator && !b.targetType) missing.push('where the image is (a link or a description)');
  if (b.goodFaith !== true) missing.push('the good-faith statement');
  if (onBehalf && !relationship) missing.push('how you are connected to the person shown');
  if (missing.length) return res.status(400).json({ error: `Please add ${missing.join(', ')}.`, code: 'INCOMPLETE' });

  try {
    const targetType = ['post', 'user', 'track'].includes(b.targetType) ? b.targetType : null;
    const targetId = targetType ? cleanLine(String(b.targetId || ''), 200) : null;
    const imageUrl = targetType ? await imageFor(targetType, targetId || '', { title: cleanLine(b.title, 300), artist: cleanLine(b.artist, 300) }) : null;
    const where = locator || `Reported from the app: ${targetType} ${targetId}`;

    let row;
    for (let attempt = 0; attempt < 3 && !row; attempt += 1) {
      try {
        ({ rows: [row] } = await db.query(
          `INSERT INTO removal_requests
             (case_number, due_at, requester_name, requester_email, on_behalf, relationship, signature,
              locator, statement, details, target_type, target_id, image_url, requester_user_id)
           VALUES ($1, NOW() + make_interval(hours => $2), $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           RETURNING case_number, due_at`,
          [newCaseNumber(), HOURS, name, email, onBehalf, relationship, signature,
            where, STATEMENT, details, targetType, targetId, imageUrl, accountOf(req)]
        ));
      } catch (err) {
        if (err.code !== '23505') throw err;   // case number clash: try another
      }
    }
    console.warn(`Intimate image removal request ${row.case_number} received: review within ${HOURS} hours (node scripts/removalRequests.js).`);
    res.status(201).json({ caseNumber: row.case_number, dueAt: row.due_at });
  } catch (err) {
    console.error('Removal request error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again, or email us.' });
  }
};

module.exports = { createRemovalRequest, STATEMENT, HOURS };
