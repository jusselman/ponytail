const fs = require('fs');
const db = require('../config/db');
const { UPLOAD_DIR, uploadPathFromUrl } = require('./uploads');

// ── Storage limits per account (SECURITY_RISKS.md SR-16) ──
// Without a cap, one account could fill the server's disk with uploads, within
// the hourly upload limit, over days. Each account gets an allowance: artists
// for their music, everyone for photos and covers. Change them in
// backend/.env (STORAGE_LIMIT_ARTIST_MB, STORAGE_LIMIT_LISTENER_MB).
const MB = 1024 * 1024;
const limitMb = (name, fallback) => {
  const n = Number.parseInt(process.env[name], 10);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};
const quotaBytes = (isArtist) => MB * (isArtist
  ? limitMb('STORAGE_LIMIT_ARTIST_MB', 2048)     // about 80 full tracks at the 25MB maximum
  : limitMb('STORAGE_LIMIT_LISTENER_MB', 200));  // photos, covers, an avatar

// Every file an account owns: the same list account deletion removes
const ownedFileUrls = async (userId) => {
  const { rows } = await db.query(
    `SELECT profile_picture AS url FROM users WHERE id = $1
     UNION ALL SELECT uploaded_audio_url FROM seed_tracks WHERE uploader_user_id = $1 AND is_user_upload = TRUE
     UNION ALL SELECT uploaded_cover_url FROM seed_tracks WHERE uploader_user_id = $1 AND is_user_upload = TRUE
     UNION ALL SELECT cover_art_url FROM playlists WHERE user_id = $1
     UNION ALL SELECT image_url FROM bulletin_posts WHERE author_id = $1`,
    [userId]
  );
  return [...new Set(rows.map((r) => r.url).filter(Boolean))];
};

// Bytes on disk for those files (missing files count as 0)
const usageBytes = async (userId) => {
  let total = 0;
  for (const url of await ownedFileUrls(userId)) {
    const file = uploadPathFromUrl(UPLOAD_DIR, url);
    if (!file) continue;
    try { total += (await fs.promises.stat(file)).size; } catch { /* gone */ }
  }
  return total;
};

const asMb = (bytes) => `${Math.max(0, Math.round(bytes / MB))}MB`;

// Goes after requireAuth and BEFORE multer: refuses an upload that would take
// the account past its allowance before a single byte is written to disk.
// The request's declared size is the upper bound for what it can add.
const checkStorage = async (req, res, next) => {
  try {
    const { rows: [me] } = await db.query('SELECT is_artist FROM users WHERE id = $1', [req.user.id]);
    const quota = quotaBytes(Boolean(me?.is_artist));
    const incoming = Number.parseInt(req.headers['content-length'], 10) || 0;
    const used = await usageBytes(req.user.id);
    if (used + incoming > quota) {
      return res.status(413).json({
        error: `You've used ${asMb(used)} of your ${asMb(quota)} of storage. Delete some tracks, covers or photos to make room.`,
        code: 'STORAGE_FULL',
      });
    }
    next();
  } catch (err) {
    console.error('Storage check error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

// Track uploads are for artist accounts: say no before a 25MB file arrives
const requireArtist = async (req, res, next) => {
  try {
    const { rows: [me] } = await db.query('SELECT is_artist FROM users WHERE id = $1', [req.user.id]);
    if (!me?.is_artist) return res.status(403).json({ error: 'Only artist accounts can upload tracks.' });
    next();
  } catch (err) {
    console.error('Artist check error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

module.exports = { checkStorage, requireArtist, usageBytes, quotaBytes };
