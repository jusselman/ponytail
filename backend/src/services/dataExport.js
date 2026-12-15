// ── A copy of everything Ponytail holds about one account ──
// The Privacy Policy (section 7) promises anyone a copy of their information,
// and California's privacy law requires it within 45 days once it applies.
// Used by GET /api/auth/account/export (Settings > Download My Data) and by
// scripts/exportUserData.js for requests that arrive by email.
//
// What's left out, on purpose:
// - secrets: the password hash, session token hashes;
// - other people's private details: who reported this account, the names of
//   people who tipped anonymously, other people's own lists of follows or blocks;
// - the team's internal notes (who reviewed a report).
// Messages in this person's conversations are included in full, both sides,
// since they can already read them in the app.

const NEVER = new Set(['password_hash', 'token_version', 'refresh_hash', 'previous_hash', 'reviewed_by', 'handled_by']);
const clean = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !NEVER.has(k)));

// A table or column that isn't in this database (the schema file lags behind
// the live one) leaves that part empty instead of failing the whole export
const safe = async (db, sql, params, notes, label) => {
  try {
    const { rows } = await db.query(sql, params);
    return rows.map(clean);
  } catch (err) {
    if (err.code === '42P01' || err.code === '42703') { notes.push(`${label}: not available in this database`); return []; }
    throw err;
  }
};

const exportUserData = async (db, userId) => {
  const notes = [];
  const q = (label, sql) => safe(db, sql, [userId], notes, label);

  const [account] = await q('account', 'SELECT * FROM users WHERE id = $1');
  if (!account) return null;

  const playlists = await q('playlists', 'SELECT * FROM playlists WHERE user_id = $1 ORDER BY created_at');
  const playlistTracks = await q('playlist tracks',
    `SELECT pt.* FROM playlist_tracks pt JOIN playlists p ON p.id = pt.playlist_id
     WHERE p.user_id = $1 ORDER BY pt.playlist_id, pt.position`);
  for (const p of playlists) p.tracks = playlistTracks.filter((t) => t.playlist_id === p.id);

  const conversations = await q('conversations',
    `SELECT c.id, c.created_at, u.username AS with_username
     FROM conversations c
     LEFT JOIN users u ON u.id = CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END
     WHERE c.user_a_id = $1 OR c.user_b_id = $1`);
  const messages = await q('messages',
    `SELECT m.conversation_id, m.created_at, m.read_at, m.body, m.attachment_type, m.attachment,
            CASE WHEN m.sender_id = $1 THEN 'you' ELSE u.username END AS sender
     FROM messages m
     JOIN conversations c ON c.id = m.conversation_id
     LEFT JOIN users u ON u.id = m.sender_id
     WHERE c.user_a_id = $1 OR c.user_b_id = $1
     ORDER BY m.created_at`);
  for (const c of conversations) c.messages = messages.filter((m) => m.conversation_id === c.id).map(({ conversation_id, ...m }) => m);

  const data = {
    about: {
      exported_at: new Date().toISOString(),
      service: 'Ponytail',
      contents: 'Everything Ponytail holds about your account. Files (photos, audio, covers) are listed by their address; download them while signed in, or ask us for them.',
    },
    account,
    devices_signed_in: await q('sessions',
      `SELECT created_at, last_used_at, expires_at, revoked_at, revoked_reason, user_agent
       FROM sessions WHERE user_id = $1 ORDER BY created_at DESC`),
    playlists,
    playlists_followed: await q('playlist follows',
      `SELECT p.title, u.username AS owner FROM playlist_follows f
       JOIN playlists p ON p.id = f.playlist_id LEFT JOIN users u ON u.id = p.user_id WHERE f.user_id = $1`),
    following: await q('following',
      'SELECT u.username FROM user_follows f JOIN users u ON u.id = f.followed_id WHERE f.follower_id = $1'),
    followers_count: (await q('followers', 'SELECT COUNT(*)::int AS n FROM user_follows WHERE followed_id = $1'))[0]?.n ?? 0,
    blocked_users: await q('blocks',
      'SELECT u.username FROM user_blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = $1'),
    radio_stations: await q('radio stations', 'SELECT * FROM radio_stations WHERE user_id = $1'),
    conversations,
    bulletin_posts: await q('posts', 'SELECT * FROM bulletin_posts WHERE author_id = $1 ORDER BY created_at'),
    bulletin_replies: await q('replies', 'SELECT * FROM bulletin_replies WHERE author_id = $1 ORDER BY created_at'),
    bulletin_likes: await q('likes', 'SELECT post_id, created_at FROM bulletin_post_likes WHERE user_id = $1'),
    tips_sent: await q('tips sent',
      `SELECT created_at, recipient_name, target_type, target_label, amount_cents, fee_cents, currency, message,
              is_anonymous, payment_status, card_brand, card_last4
       FROM tips WHERE tipper_id = $1 ORDER BY created_at`),
    tips_received: await q('tips received',
      `SELECT t.created_at, t.target_type, t.target_label, t.amount_cents, t.fee_cents, t.currency, t.message,
              t.payment_status, CASE WHEN t.is_anonymous THEN 'anonymous' ELSE u.username END AS from_user
       FROM tips t LEFT JOIN users u ON u.id = t.tipper_id
       WHERE t.recipient_id = $1 ORDER BY t.created_at`),
    uploaded_tracks: await q('uploads',
      'SELECT * FROM seed_tracks WHERE uploader_user_id = $1 AND is_user_upload = TRUE'),
    artist_claims: await q('claims', 'SELECT * FROM claim_requests WHERE user_id = $1'),
    reports_you_sent: await q('reports',
      `SELECT created_at, target_type, reason, note, status, resolution, reviewed_at
       FROM reports WHERE reporter_id = $1 ORDER BY created_at`),
    copyright_notices_about_your_uploads: await q('copyright notices',
      `SELECT received_at, complainant_name, work_described, track_title, track_artist, status,
              removed_at, counter_received_at, restore_earliest, restore_latest, lawsuit_at, restored_at
       FROM copyright_notices WHERE uploader_user_id = $1 ORDER BY received_at`),
    listening_history: await q('play history', 'SELECT * FROM user_play_history WHERE user_id = $1'),
    search_selections: await q('search selections', 'SELECT * FROM user_search_selections WHERE user_id = $1'),
  };

  // Every file of theirs, in one list
  const files = [
    account.profile_picture,
    ...data.uploaded_tracks.flatMap((t) => [t.uploaded_audio_url, t.uploaded_cover_url]),
    ...playlists.map((p) => p.cover_art_url),
    ...data.bulletin_posts.map((p) => p.image_url),
  ].filter((u) => typeof u === 'string' && u.includes('/uploads/'));
  data.files = [...new Set(files)];
  if (notes.length) data.about.notes = notes;
  return data;
};

module.exports = { exportUserData };
