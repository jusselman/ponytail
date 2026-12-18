const db = require('../config/db');
const { cleanParagraph, cleanLine } = require('../utils/cleanText');

// ── Reports (Terms section 7). Anyone signed in can report a track, a Bulletin
// post or reply, a conversation they're in, or a profile; Report a Problem in
// Settings comes here as type 'problem'. The server works out what was reported
// and who posted it from its own records, never from what the app sends, and
// keeps a snapshot so the review still makes sense if the content is later
// deleted. The person reported is never told who reported them. Reviewing is
// done with backend/scripts/reviewReports.js. ──

const REASONS = ['spam', 'harassment', 'sexual', 'violence', 'self_harm', 'copyright', 'impersonation', 'intimate', 'other'];
const MAX_NOTE = 1000;

const notFound = () => Object.assign(new Error('That item is no longer available.'), { status: 404 });

// Look up what's being reported: { targetId, reportedUserId, snapshot }
const resolveTarget = async (type, rawId, extra, reporterId) => {
  const id = String(rawId || '').trim();

  if (type === 'post' || type === 'reply') {
    const table = type === 'post' ? 'bulletin_posts' : 'bulletin_replies';
    const { rows: [row] } = await db.query(
      `SELECT t.id, t.author_id, t.body, t.seed_key, ${type === 'post' ? 't.image_url' : 'NULL AS image_url'},
              u.username
       FROM ${table} t LEFT JOIN users u ON u.id = t.author_id
       WHERE t.id::text = $1`,
      [id]
    );
    if (!row) throw notFound();
    return {
      targetId: row.id,
      reportedUserId: row.author_id,
      snapshot: { body: row.body, imageUrl: row.image_url, username: row.username, sample: Boolean(row.seed_key) },
    };
  }

  if (type === 'track') {
    // Playlist entries carry their own ids, so tracks are found by title + artist
    const title = cleanLine(extra?.title, 300);
    const artist = cleanLine(extra?.artist, 300);
    if (!title || !artist) throw Object.assign(new Error('Which track is this about?'), { status: 400 });
    const { rows: [row] } = await db.query(
      `SELECT s.id, s.title, s.artist, s.album, s.is_user_upload, s.uploader_user_id, u.username
       FROM seed_tracks s LEFT JOIN users u ON u.id = s.uploader_user_id
       WHERE lower(s.title) = lower($1) AND lower(s.artist) = lower($2)
       LIMIT 1`,
      [title, artist]
    );
    return {
      targetId: row ? String(row.id) : `${artist} - ${title}`,
      reportedUserId: row?.is_user_upload ? row.uploader_user_id : null,
      snapshot: {
        title: row?.title || title, artist: row?.artist || artist, album: row?.album || null,
        userUpload: Boolean(row?.is_user_upload), username: row?.username || null, found: Boolean(row),
      },
    };
  }

  if (type === 'user') {
    const { rows: [row] } = await db.query(
      'SELECT id, username, display_name, bio FROM users WHERE lower(username) = lower($1)',
      [id.replace(/^@/, '')]
    );
    if (!row) throw notFound();
    return {
      targetId: row.username,
      reportedUserId: row.id,
      snapshot: { username: row.username, displayName: row.display_name, bio: row.bio },
    };
  }

  if (type === 'conversation') {
    // Only someone in the conversation can report it. Messages aren't copied into
    // the report; the reviewer reads them in place (Privacy Policy section 3).
    const { rows: [row] } = await db.query(
      `SELECT c.id, CASE WHEN c.user_a_id = $2 THEN c.user_b_id ELSE c.user_a_id END AS other_id
       FROM conversations c WHERE c.id::text = $1 AND $2 IN (c.user_a_id, c.user_b_id)`,
      [id, reporterId]
    );
    if (!row) throw notFound();
    const { rows: [other] } = await db.query('SELECT username FROM users WHERE id = $1', [row.other_id]);
    return { targetId: row.id, reportedUserId: row.other_id, snapshot: { username: other?.username || null } };
  }

  throw Object.assign(new Error('That kind of report isn\'t supported.'), { status: 400 });
};

// POST /api/reports — { targetType, targetId?, reason, note?, title?, artist? }
// Problems: { targetType: 'problem', subject, note }
const createReport = async (req, res) => {
  const reporterId = req.user.id;
  const { targetType, targetId, reason } = req.body || {};
  const note = cleanParagraph(req.body?.note, MAX_NOTE) || null;

  try {
    if (targetType === 'problem') {
      const subject = cleanLine(req.body?.subject, 120);
      if (!subject || !note) return res.status(400).json({ error: 'Add a short title and a description.' });
      await db.query(
        `INSERT INTO reports (reporter_id, target_type, reason, note, snapshot)
         VALUES ($1, 'problem', 'problem', $2, $3)`,
        [reporterId, note, { subject }]
      );
      return res.status(201).json({ ok: true });
    }

    if (!REASONS.includes(reason)) return res.status(400).json({ error: 'Pick a reason for your report.' });

    const target = await resolveTarget(targetType, targetId, req.body, reporterId);
    if (target.reportedUserId === reporterId) {
      return res.status(400).json({ error: "You can't report your own content. You can delete it instead." });
    }

    await db.query(
      `INSERT INTO reports (reporter_id, target_type, target_id, reported_user_id, reason, note, snapshot)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT DO NOTHING`,
      [reporterId, targetType, String(target.targetId), target.reportedUserId || null, reason, note, target.snapshot]
    );
    // A repeat report of the same item is a quiet success: it's already in the queue
    res.status(201).json({ ok: true });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Create report error:', err);
    res.status(500).json({ error: "Couldn't send your report. Please try again." });
  }
};

module.exports = { createReport, REASONS };
