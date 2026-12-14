// copyright.js
// How the Ponytail team handles copyright notices (DMCA; Terms section 5). Run
// on a machine with database access. There is no API route for this on
// purpose, like reviewReports.js: a stolen login or an app bug can never take
// music down or put it back.
//
// Why this matters: Ponytail hosts music people upload. The law protects a host
// from paying for its users' infringement only if it (1) removes content
// quickly when it gets a proper notice, (2) puts it back after a proper
// counter-notice unless the complainant goes to court, and (3) closes the
// accounts of repeat infringers, and can show it did all three. This script
// does each step and keeps the record in copyright_notices (migration 026).
//
// Usage (from backend/):
//   node scripts/copyright.js list                     # notices needing attention
//   node scripts/copyright.js list all                 # every notice
//   node scripts/copyright.js show <id>                # one notice in full
//   node scripts/copyright.js takedown <track id | report:<report id>> \
//        --from "Name" --email a@b.com --work "the song they own" [--notice notice.txt] --complete
//   node scripts/copyright.js incomplete --from "Name" --email a@b.com --work "..." "what is missing"
//   node scripts/copyright.js counter <id> [--text counter.txt] --complete
//   node scripts/copyright.js lawsuit <id>             # complainant says they filed in court
//   node scripts/copyright.js due                      # counter-notices ready to restore
//   node scripts/copyright.js restore <id>             # put the track back (after the waiting period)
//   node scripts/copyright.js withdraw <id>            # complainant took it back: restore now
//   node scripts/copyright.js strikes @username        # an account's copyright record
//
// <id> can be the first 8 characters of the notice id.
// --complete means you checked the notice or counter-notice has every part the
// law requires; leave it off to see the list.

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pool } = require('../src/config/db');
const { UPLOAD_DIR, uploadPathFromUrl } = require('../src/utils/uploads');

const HOLD_DIR = path.join(__dirname, '../assets/copyright_hold');
const handler = process.env.REVIEWER || os.userInfo().username;
// Terms section 5: an account is closed after this many valid notices that
// weren't successfully disputed. Change it here and in the Terms together.
const STRIKE_LIMIT = 3;
// Where notices and counter-notices are sent; the same address goes in the
// Terms and the Help Center (frontend/src/constants/legal.js)
const COPYRIGHT_EMAIL = process.env.COPYRIGHT_EMAIL || 'copyright@ponytail.app';

const NOTICE_PARTS = [
  'a physical or electronic signature',
  'the copyrighted work they say is infringed',
  'the Ponytail content to remove, with enough detail to find it (a link is best)',
  'their name, address, phone number and email',
  'a statement of good-faith belief that the use is not authorized',
  'a statement that the notice is accurate and, under penalty of perjury, that they are the owner or authorized to act for them',
];
const COUNTER_PARTS = [
  'a physical or electronic signature',
  'the content that was removed and where it appeared',
  'a statement under penalty of perjury of good-faith belief it was removed by mistake or misidentification',
  'their name, address and phone number',
  'consent to the federal district court for their address, and agreement to accept service from the complainant',
];

// ── small helpers ──
const flags = (args) => {
  const out = { _: [] };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--complete') out.complete = true;
    else if (a.startsWith('--')) { out[a.slice(2)] = args[i + 1]; i += 1; }
    else out._.push(a);
  }
  return out;
};
const readText = (file) => (file ? fs.readFileSync(path.resolve(file), 'utf8') : null);
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '-');
const short = (s, n = 60) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

// US federal holidays in a year (observed dates: Saturday moves to Friday,
// Sunday to Monday). The DMCA counts business days, so these are skipped.
const federalHolidays = (year) => {
  const nth = (month, weekday, n) => { // n-th weekday of a month; n = -1 for the last
    if (n > 0) {
      const d = new Date(Date.UTC(year, month, 1));
      d.setUTCDate(1 + ((weekday - d.getUTCDay() + 7) % 7) + (n - 1) * 7);
      return d;
    }
    const d = new Date(Date.UTC(year, month + 1, 0));
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - weekday + 7) % 7));
    return d;
  };
  const observed = (month, date) => {
    const d = new Date(Date.UTC(year, month, date));
    if (d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
    if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
    return d;
  };
  return new Set([
    observed(0, 1), nth(0, 1, 3), nth(1, 1, 3), nth(4, 1, -1), observed(5, 19), observed(6, 4),
    nth(8, 1, 1), nth(9, 1, 2), observed(10, 11), nth(10, 4, 4), observed(11, 25),
  ].filter(Boolean).map((d) => d.toISOString().slice(0, 10)));
};

// n business days after a date: weekends and federal holidays skipped
const addBusinessDays = (from, n) => {
  const d = new Date(from);
  d.setUTCHours(12, 0, 0, 0);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    const iso = d.toISOString().slice(0, 10);
    // Next year's New Year's Day can be observed on Dec 31 of this year
    const holidays = new Set([...federalHolidays(d.getUTCFullYear()), ...federalHolidays(d.getUTCFullYear() + 1)]);
    if (wd !== 0 && wd !== 6 && !holidays.has(iso)) left -= 1;
  }
  return d;
};

const requireParts = (complete, parts, what) => {
  if (complete) return;
  console.log(`Check the ${what} has every one of these before acting on it:`);
  parts.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
  console.log('\nThen run the same command again with --complete.');
  if (what === 'notice') {
    console.log('If it is missing some parts but names the work, the content and how to reach them, record it with');
    console.log('"incomplete" and ask them to fix it: the law expects you to try.');
  }
  process.exit(1);
};

const findNotice = async (prefix, db = pool) => {
  const { rows } = await db.query('SELECT * FROM copyright_notices WHERE id::text LIKE $1 || \'%\'', [String(prefix || '').toLowerCase()]);
  if (rows.length === 0) throw new Error(`No notice starts with "${prefix}".`);
  if (rows.length > 1) throw new Error(`"${prefix}" matches ${rows.length} notices; use more characters.`);
  return rows[0];
};

// Strikes: notices that took content down and weren't successfully disputed.
// A pending counter-notice doesn't count until it's resolved.
const strikeCount = async (userId, db = pool) => {
  const { rows: [r] } = await db.query(
    "SELECT COUNT(*)::int AS n FROM copyright_notices WHERE uploader_user_id = $1 AND status IN ('removed', 'lawsuit')",
    [userId]
  );
  return r.n;
};

// Close the account once it reaches the strike limit (Terms section 5)
const enforceLimit = async (userId, db) => {
  if (!userId) return { strikes: 0, closed: false };
  const strikes = await strikeCount(userId, db);
  if (strikes < STRIKE_LIMIT) return { strikes, closed: false };
  const { rowCount } = await db.query(
    'UPDATE users SET suspended_at = NOW(), suspended_reason = $2 WHERE id = $1 AND suspended_at IS NULL',
    [userId, `Repeat copyright infringement: ${strikes} notices`]
  );
  return { strikes, closed: rowCount > 0 };
};

// Move a stored upload between the public uploads folder and the hold folder
const moveFile = (publicUrl, toHold) => {
  const inUploads = uploadPathFromUrl(UPLOAD_DIR, publicUrl);
  if (!inUploads) return null;
  const inHold = path.join(HOLD_DIR, path.basename(inUploads));
  const [from, to] = toHold ? [inUploads, inHold] : [inHold, inUploads];
  if (!fs.existsSync(from)) return { url: publicUrl, missing: true };
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
  return { url: publicUrl, moved: true };
};

// ── list / show ──
const list = async (which) => {
  const all = which === 'all';
  const { rows } = await pool.query(
    `SELECT * FROM copyright_notices
     ${all ? '' : "WHERE status IN ('incomplete', 'counter_received')"}
     ORDER BY received_at DESC LIMIT 200`
  );
  if (rows.length === 0) { console.log(all ? 'No copyright notices yet.' : 'Nothing needs attention.'); return; }
  for (const n of rows) {
    let extra = '';
    if (n.status === 'counter_received') extra = `restore between ${day(n.restore_earliest)} and ${day(n.restore_latest)}`;
    console.log(`${n.id.slice(0, 8)}  ${day(n.received_at)}  ${n.status.padEnd(16)} "${short(n.track_title, 30)}" by ${short(n.track_artist, 20)}  @${n.uploader_username || '?'}  from ${n.complainant_name}  ${extra}`);
  }
};

const show = async (id) => {
  const n = await findNotice(id);
  const lines = [
    ['Notice', n.id], ['Received', n.received_at], ['Status', n.status],
    ['From', `${n.complainant_name} <${n.complainant_email}>`], ['Work claimed', n.work_described],
    ['Track', n.track_id ? `"${n.track_title}" by ${n.track_artist} (id ${n.track_id})` : '-'],
    ['Uploader', n.uploader_username ? `@${n.uploader_username}` : '-'],
    ['Removed', n.removed_at || '-'], ['Counter-notice', n.counter_received_at || '-'],
    ['Restore window', n.restore_earliest ? `${day(n.restore_earliest)} to ${day(n.restore_latest)}` : '-'],
    ['Lawsuit reported', n.lawsuit_at || '-'], ['Restored', n.restored_at || '-'],
    ['Handled by', n.handled_by || '-'], ['Notes', n.notes || '-'],
  ];
  lines.forEach(([k, v]) => console.log(`${k.padEnd(16)} ${v}`));
  if (n.notice_text) console.log(`\n--- Notice ---\n${n.notice_text}`);
  if (n.counter_text) console.log(`\n--- Counter-notice ---\n${n.counter_text}`);
  if (n.uploader_user_id) console.log(`\n@${n.uploader_username} has ${await strikeCount(n.uploader_user_id)} strike(s) of ${STRIKE_LIMIT}.`);
};

// ── takedown ──
const takedown = async (args) => {
  const f = flags(args);
  let trackId = f._[0];
  if (!trackId || !f.from || !f.email || !f.work) {
    throw new Error('Usage: takedown <track id | report:<id>> --from "Name" --email a@b.com --work "..." [--notice file] --complete');
  }
  requireParts(f.complete, NOTICE_PARTS, 'notice');

  // A track can be named by an in-app copyright report
  let reportId = null;
  if (trackId.startsWith('report:')) {
    const { rows } = await pool.query("SELECT id, target_type, target_id FROM reports WHERE id::text LIKE $1 || '%'", [trackId.slice(7).toLowerCase()]);
    if (rows.length !== 1) throw new Error(`Report "${trackId.slice(7)}" not found (or matches several).`);
    if (rows[0].target_type !== 'track') throw new Error('That report is not about a track.');
    reportId = rows[0].id; trackId = rows[0].target_id;
  }

  const client = await pool.connect();
  let moved = [];
  try {
    await client.query('BEGIN');
    const { rows: [t] } = await client.query(
      `SELECT to_jsonb(s) AS snapshot, s.id::text AS id, s.title, s.artist, s.is_user_upload,
              s.uploader_user_id, s.uploaded_audio_url, s.uploaded_cover_url, u.username, u.email, u.suspended_at
       FROM seed_tracks s LEFT JOIN users u ON u.id = s.uploader_user_id
       WHERE s.id::text = $1 FOR UPDATE OF s`,
      [trackId]
    );
    if (!t) throw new Error(`No track with id ${trackId}. (Already taken down? Check: list all)`);
    if (!t.is_user_upload) {
      throw new Error('This is a seed catalog track, not a user upload. The seed catalog must never be public; remove it from the seed data instead.');
    }

    const { rows: entries } = await client.query(
      'SELECT to_jsonb(p) AS entry FROM playlist_tracks p WHERE audio_url = $1',
      [t.uploaded_audio_url]
    );
    if (t.uploaded_audio_url) await client.query('DELETE FROM playlist_tracks WHERE audio_url = $1', [t.uploaded_audio_url]);
    await client.query('DELETE FROM seed_tracks WHERE id::text = $1', [t.id]);

    // Files leave the public folder before the change is saved; if saving
    // fails they are moved straight back
    moved = [t.uploaded_audio_url, t.uploaded_cover_url].filter(Boolean).map((u) => moveFile(u, true)).filter(Boolean);

    const { rows: [n] } = await client.query(
      `INSERT INTO copyright_notices
         (complainant_name, complainant_email, work_described, notice_text, status,
          track_id, track_title, track_artist, uploader_user_id, uploader_username,
          held_track, held_playlist_entries, held_files, removed_at, handled_by)
       VALUES ($1, $2, $3, $4, 'removed', $5, $6, $7, $8, $9, $10, $11, $12, NOW(), $13)
       RETURNING id`,
      [f.from, f.email, f.work, readText(f.notice), t.id, t.title, t.artist, t.uploader_user_id, t.username,
        t.snapshot, JSON.stringify(entries.map((e) => e.entry)), JSON.stringify(moved), handler]
    );

    if (reportId) {
      await client.query(
        `UPDATE reports SET status = 'actioned', resolution = $2, reviewed_by = $3, reviewed_at = NOW()
         WHERE status = 'open' AND target_type = 'track' AND target_id = $1`,
        [t.id, `copyright takedown ${n.id.slice(0, 8)}`, handler]
      );
    }

    // Repeat infringers: the account is closed at the limit (Terms section 5)
    const { strikes, closed } = await enforceLimit(t.uploader_user_id, client);

    await client.query('COMMIT');

    console.log(`Took down "${t.title}" by ${t.artist}. Notice ${n.id.slice(0, 8)} recorded.`);
    console.log(`  Removed from ${entries.length} playlist(s). Files held in assets/copyright_hold/ (not public).`);
    moved.filter((m) => m.missing).forEach((m) => console.log(`  Note: ${m.url} was already missing on disk.`));
    if (t.uploader_user_id) {
      console.log(`  @${t.username} now has ${strikes} strike(s) of ${STRIKE_LIMIT}.`);
      if (closed) console.log(`  REPEAT INFRINGER: @${t.username} has been suspended and can no longer sign in.`);
      console.log(`\n── Email to send @${t.username} at ${t.email || '(no email on file)'} from ${COPYRIGHT_EMAIL} ──\n`);
      console.log(uploaderEmail({ title: t.title, artist: t.artist, from: f.from, work: f.work, strikes, closed }));
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    moved.filter((m) => m.moved).forEach((m) => { try { moveFile(m.url, false); } catch { /* reported below */ } });
    throw err;
  } finally {
    client.release();
  }
};

const uploaderEmail = ({ title, artist, from, work, strikes, closed }) => `Subject: Your track "${title}" was removed after a copyright notice

Hi,

We removed your track "${title}" (${artist}) from Ponytail because we received a copyright notice from ${from}, who says it uses "${work}" without permission.

${closed
    ? `Because your account has now received ${strikes} copyright notices that weren't successfully disputed, we have closed it under our repeat-infringer policy (Terms, section 5).`
    : `This is copyright notice ${strikes} of ${STRIKE_LIMIT} on your account. Under our Terms (section 5), an account is closed after ${STRIKE_LIMIT} notices that aren't successfully disputed.`}

If you believe the track was removed by mistake or misidentification, you can send a counter-notice to ${COPYRIGHT_EMAIL} with:
${COUNTER_PARTS.map((p, i) => `  ${i + 1}. ${p}`).join('\n')}

We will forward your counter-notice, including your contact details, to the person who sent the notice. If they don't tell us within 10 business days that they have filed a lawsuit, we will put the track back 10 to 14 business days after we receive your counter-notice. Sending a counter-notice you know to be false can make you liable for damages.

The Ponytail team`;

// ── incomplete notice ──
const incomplete = async (args) => {
  const f = flags(args);
  const missing = f._.join(' ');
  if (!f.from || !f.email || !f.work || !missing) throw new Error('Usage: incomplete --from "Name" --email a@b.com --work "..." [--track id] [--notice file] "what is missing"');
  const { rows: [n] } = await pool.query(
    `INSERT INTO copyright_notices (complainant_name, complainant_email, work_described, notice_text, status, track_id, handled_by, notes)
     VALUES ($1, $2, $3, $4, 'incomplete', $5, $6, $7) RETURNING id`,
    [f.from, f.email, f.work, readText(f.notice), f.track || null, handler, `missing: ${missing}`]
  );
  console.log(`Recorded incomplete notice ${n.id.slice(0, 8)}. Nothing was removed.`);
  console.log(`\n── Reply to ${f.email} ──\n`);
  console.log(`Subject: Your copyright notice to Ponytail

Hi ${f.from},

Thanks for your notice about "${f.work}". Before we can act on it, we need: ${missing}.

A complete notice includes:
${NOTICE_PARTS.map((p, i) => `  ${i + 1}. ${p}`).join('\n')}

Please reply to ${COPYRIGHT_EMAIL} with the missing parts.

The Ponytail team`);
};

// ── counter-notice ──
const counter = async (args) => {
  const f = flags(args);
  const n = await findNotice(f._[0]);
  if (n.status !== 'removed') throw new Error(`Notice is "${n.status}"; a counter-notice only applies to removed content.`);
  requireParts(f.complete, COUNTER_PARTS, 'counter-notice');
  const now = new Date();
  const earliest = addBusinessDays(now, 10);
  const latest = addBusinessDays(now, 14);
  await pool.query(
    `UPDATE copyright_notices SET status = 'counter_received', counter_received_at = NOW(), counter_text = $2,
       restore_earliest = $3, restore_latest = $4, handled_by = $5 WHERE id = $1`,
    [n.id, readText(f.text), day(earliest), day(latest), handler]
  );
  console.log(`Counter-notice recorded for ${n.id.slice(0, 8)}.`);
  console.log(`  Restore the track between ${day(earliest)} and ${day(latest)} (business days, weekends and federal holidays skipped),`);
  console.log('  unless the complainant tells you before then that they filed a lawsuit (then run: lawsuit <id>).');
  console.log(`\n── Forward to ${n.complainant_name} <${n.complainant_email}>, with a copy of the counter-notice attached ──\n`);
  console.log(`Subject: Counter-notice about "${n.track_title}"

Hi ${n.complainant_name},

The person who uploaded "${n.track_title}" (${n.track_artist}) has sent a counter-notice disputing your copyright notice. It is attached.

Unless you tell us by ${day(earliest)} that you have filed an action seeking a court order against them about this material, we will restore it between ${day(earliest)} and ${day(latest)}.

The Ponytail team`);
};

// ── lawsuit: stays down ──
const lawsuit = async (id) => {
  const n = await findNotice(id);
  if (n.status !== 'counter_received') throw new Error(`Notice is "${n.status}"; a lawsuit report only matters while a counter-notice is pending.`);
  await pool.query("UPDATE copyright_notices SET status = 'lawsuit', lawsuit_at = NOW(), handled_by = $2 WHERE id = $1", [n.id, handler]);
  console.log(`Recorded. "${n.track_title}" stays down while the court case goes on. Keep the held files: a court may ask for them.`);
  // The dispute didn't succeed, so this notice now counts as a strike
  const { strikes, closed } = await enforceLimit(n.uploader_user_id, pool);
  if (n.uploader_user_id) console.log(`  @${n.uploader_username} now has ${strikes} strike(s) of ${STRIKE_LIMIT}.`);
  if (closed) console.log(`  REPEAT INFRINGER: @${n.uploader_username} has been suspended and can no longer sign in. Email them from ${COPYRIGHT_EMAIL} to say so.`);
};

// ── restore / withdraw ──
// The live table's real columns, read from the database (schema.sql is known to
// lag behind it), leaving out computed ones that can't be written
const insertSql = async (client, table) => {
  const { rows } = await client.query(
    `SELECT column_name, identity_generation FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = $1 AND is_generated = 'NEVER'
     ORDER BY ordinal_position`,
    [table]
  );
  if (rows.length === 0) throw new Error(`Table ${table} not found.`);
  const cols = rows.map((r) => `"${r.column_name}"`).join(', ');
  const override = rows.some((r) => r.identity_generation === 'ALWAYS') ? ' OVERRIDING SYSTEM VALUE' : '';
  return { cols, override };
};

const putBack = async (n, client) => {
  // Files back first, so a restored track always has its audio
  (n.held_files || []).forEach((m) => { if (m.moved) moveFile(m.url, false); });
  const t = await insertSql(client, 'seed_tracks');
  await client.query(
    `INSERT INTO seed_tracks (${t.cols})${t.override} SELECT ${t.cols} FROM jsonb_populate_record(NULL::seed_tracks, $1)`,
    [n.held_track]
  );
  const p = await insertSql(client, 'playlist_tracks');
  let back = 0;
  for (const e of n.held_playlist_entries || []) {
    const { rowCount } = await client.query(
      `INSERT INTO playlist_tracks (${p.cols})${p.override}
       SELECT ${p.cols} FROM jsonb_populate_record(NULL::playlist_tracks, $1) AS r
       WHERE EXISTS (SELECT 1 FROM playlists WHERE id = r.playlist_id)
       ON CONFLICT DO NOTHING`,
      [e]
    );
    back += rowCount;
  }
  return back;
};

const restore = async (id, { withdrawn = false } = {}) => {
  const n = await findNotice(id);
  if (withdrawn ? !['removed', 'counter_received'].includes(n.status) : n.status !== 'counter_received') {
    throw new Error(`Notice is "${n.status}"; ${withdrawn ? 'nothing to withdraw' : 'only a track with a counter-notice can be restored'}.`);
  }
  if (!withdrawn && new Date() < new Date(`${day(n.restore_earliest)}T00:00:00`)) {
    throw new Error(`Too early: the law requires waiting until ${day(n.restore_earliest)} for the complainant to report a lawsuit.`);
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const back = await putBack(n, client);
    await client.query(
      'UPDATE copyright_notices SET status = $2, restored_at = NOW(), handled_by = $3 WHERE id = $1',
      [n.id, withdrawn ? 'withdrawn' : 'restored', handler]
    );
    await client.query('COMMIT');
    console.log(`Restored "${n.track_title}" by ${n.track_artist}, and ${back} playlist entr${back === 1 ? 'y' : 'ies'}.`);
    if (!withdrawn && new Date() > new Date(`${day(n.restore_latest)}T23:59:59`)) {
      console.log(`  Note: this is after ${day(n.restore_latest)}, the last day the law allows. Restore sooner next time.`);
    }
    if (n.uploader_user_id) {
      const { rows: [u] } = await pool.query('SELECT suspended_at, suspended_reason FROM users WHERE id = $1', [n.uploader_user_id]);
      const s = await strikeCount(n.uploader_user_id);
      console.log(`  @${n.uploader_username} now has ${s} strike(s); this notice no longer counts.`);
      if (u?.suspended_at && /copyright/i.test(u.suspended_reason || '') && s < STRIKE_LIMIT) {
        console.log(`  They were suspended for repeat infringement and are now under the limit. To reopen: node scripts/reviewReports.js unsuspend @${n.uploader_username}`);
      }
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    (n.held_files || []).forEach((m) => { if (m.moved) { try { moveFile(m.url, true); } catch { /* ignore */ } } });
    if (err.code === '23505') throw new Error('Another track with the same title and artist exists now; sort that out first, then restore.');
    throw err;
  } finally {
    client.release();
  }
};

const due = async () => {
  const { rows } = await pool.query(
    "SELECT * FROM copyright_notices WHERE status = 'counter_received' ORDER BY restore_earliest"
  );
  if (rows.length === 0) { console.log('No counter-notices waiting.'); return; }
  const today = day(new Date());
  for (const n of rows) {
    const state = today < day(n.restore_earliest) ? `wait until ${day(n.restore_earliest)}`
      : today <= day(n.restore_latest) ? 'RESTORE NOW' : `OVERDUE (last day was ${day(n.restore_latest)})`;
    console.log(`${n.id.slice(0, 8)}  "${short(n.track_title, 30)}"  @${n.uploader_username || '?'}  ${state}`);
  }
};

const strikes = async (who) => {
  const name = String(who || '').replace(/^@/, '');
  const { rows: [u] } = await pool.query('SELECT id, username, suspended_at, suspended_reason FROM users WHERE lower(username) = lower($1)', [name]);
  if (!u) throw new Error(`No account @${name}.`);
  const { rows } = await pool.query('SELECT * FROM copyright_notices WHERE uploader_user_id = $1 ORDER BY received_at', [u.id]);
  console.log(`@${u.username}: ${await strikeCount(u.id)} strike(s) of ${STRIKE_LIMIT}${u.suspended_at ? `, suspended (${u.suspended_reason})` : ''}`);
  rows.forEach((n) => console.log(`  ${n.id.slice(0, 8)}  ${day(n.received_at)}  ${n.status.padEnd(16)} "${short(n.track_title, 30)}"  from ${n.complainant_name}`));
};

const main = async () => {
  const [cmd, ...args] = process.argv.slice(2);
  switch (cmd) {
    case 'list': return list(args[0]);
    case 'show': return show(args[0]);
    case 'takedown': return takedown(args);
    case 'incomplete': return incomplete(args);
    case 'counter': return counter(args);
    case 'lawsuit': return lawsuit(args[0]);
    case 'due': return due();
    case 'restore': return restore(args[0]);
    case 'withdraw': return restore(args[0], { withdrawn: true });
    case 'strikes': return strikes(args[0]);
    default:
      console.log(fs.readFileSync(__filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).slice(0, 34).join('\n'));
      return null;
  }
};

if (require.main === module) {
  main()
    .catch((err) => { console.error(`Error: ${err.message}`); process.exitCode = 1; })
    .finally(() => pool.end());
}

module.exports = { addBusinessDays, federalHolidays, flags, STRIKE_LIMIT };
