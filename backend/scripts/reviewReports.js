// reviewReports.js
// How the Ponytail team handles reports (Terms section 7). Run on a machine with
// database access. There is no API route for acting on reports on purpose, so a
// stolen login or a bug in the app can never remove content or suspend anyone.
//
// The Terms promise a review within 24 hours. Self-harm reports are listed
// first: if someone may be in immediate danger, contact emergency services
// before anything else (Terms section 7).
//
// Usage (from backend/):
//   node scripts/reviewReports.js                          # open reports, most urgent first
//   node scripts/reviewReports.js show <id>                # one report in full, with context
//   node scripts/reviewReports.js remove <id> "note"       # delete the reported post, reply or track
//   node scripts/reviewReports.js suspend <id|@user> "why" # suspend the account (it can't sign in)
//   node scripts/reviewReports.js unsuspend @user "why"    # lift a suspension
//   node scripts/reviewReports.js dismiss <id> "note"      # nothing breaks the rules
//   node scripts/reviewReports.js done <id> "note"         # close a Report a Problem message
//
// Intimate image reports are listed first with self-harm. Removal requests from
// the person shown are handled with scripts/removalRequests.js (48-hour deadline).
//
// remove, suspend and dismiss close every open report about the same item (or,
// for suspend, the same person), so the queue doesn't fill with duplicates.
// <id> can be the first 8 characters of the report id.

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const os = require('os');
const { pool } = require('../src/config/db');
const { deleteUploadedFile } = require('../src/utils/uploads');

const reviewer = process.env.REVIEWER || os.userInfo().username;

const REASON_LABEL = {
  self_harm: 'SELF-HARM', harassment: 'harassment', sexual: 'sexual', violence: 'violence',
  copyright: 'copyright', impersonation: 'impersonation', spam: 'spam', other: 'other', problem: 'problem',
};

const hoursSince = (t) => Math.floor((Date.now() - new Date(t).getTime()) / 3600000);
const short = (s, n = 70) => {
  const one = String(s || '').replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

const describe = (r) => {
  const s = r.snapshot || {};
  if (r.target_type === 'track') return `track "${s.title}" by ${s.artist}${s.userUpload ? ' (user upload)' : ' (catalog)'}`;
  if (r.target_type === 'post' || r.target_type === 'reply') return `${r.target_type}${s.sample ? ' (sample)' : ''}: "${short(s.body, 50)}"`;
  if (r.target_type === 'user') return `profile @${s.username}`;
  if (r.target_type === 'conversation') return `messages from @${s.username || '?'}`;
  if (r.target_type === 'problem') return `problem: "${short(s.subject, 50)}"`;
  return r.target_type;
};

const findReport = async (idPrefix) => {
  const { rows } = await pool.query(
    `SELECT r.*, rep.username AS reporter, ru.username AS reported, ru.suspended_at AS reported_suspended_at
     FROM reports r
     LEFT JOIN users rep ON rep.id = r.reporter_id
     LEFT JOIN users ru ON ru.id = r.reported_user_id
     WHERE r.id::text LIKE $1 || '%'`,
    [String(idPrefix || '').toLowerCase()]
  );
  if (rows.length === 0) throw new Error(`No report starts with "${idPrefix}".`);
  if (rows.length > 1) throw new Error(`"${idPrefix}" matches ${rows.length} reports; use more characters.`);
  return rows[0];
};

const closeSameTarget = async (client, r, status, resolution) => {
  const { rowCount } = await client.query(
    `UPDATE reports SET status = $3, resolution = $4, reviewed_by = $5, reviewed_at = NOW()
     WHERE status = 'open' AND (id = $1 OR (target_type = $2 AND target_id = $6))`,
    [r.id, r.target_type, status, resolution, reviewer, r.target_id]
  );
  return rowCount;
};

const list = async () => {
  const { rows } = await pool.query(
    `SELECT r.*, ru.username AS reported,
            COUNT(*) OVER (PARTITION BY r.target_type, r.target_id) AS same_item
     FROM reports r LEFT JOIN users ru ON ru.id = r.reported_user_id
     WHERE r.status = 'open'
     ORDER BY (r.reason IN ('self_harm', 'intimate')) DESC, r.created_at`
  );
  if (rows.length === 0) return console.log('No open reports.');
  console.log(`${rows.length} open report(s):\n`);
  for (const r of rows) {
    const age = hoursSince(r.created_at);
    const late = age >= 20 && r.target_type !== 'problem' ? '  <- due within 24h' : '';
    const dupes = r.target_type !== 'problem' && Number(r.same_item) > 1 ? `  [${r.same_item} reports on this]` : '';
    console.log(`${r.id.slice(0, 8)}  ${String(age).padStart(3)}h  ${REASON_LABEL[r.reason].padEnd(13)} ${describe(r)}` +
      `${r.reported ? `  @${r.reported}` : ''}${dupes}${late}`);
  }
  console.log('\nnode scripts/reviewReports.js show <id> for details.');
};

const show = async (id) => {
  const r = await findReport(id);
  const s = r.snapshot || {};
  console.log(`Report ${r.id}`);
  console.log(`  status:    ${r.status}${r.resolution ? ` (${r.resolution}, by ${r.reviewed_by})` : ''}`);
  console.log(`  sent:      ${new Date(r.created_at).toLocaleString()} (${hoursSince(r.created_at)}h ago) by @${r.reporter || 'deleted account'}`);
  console.log(`  reason:    ${REASON_LABEL[r.reason]}`);
  console.log(`  about:     ${describe(r)}`);
  if (r.reported) console.log(`  posted by: @${r.reported}${r.reported_suspended_at ? ' (suspended)' : ''}`);
  if (r.note) console.log(`  note:      ${r.note}`);
  if (s.body) console.log(`\n  Content as reported:\n    ${String(s.body).split('\n').join('\n    ')}`);
  if (s.imageUrl) console.log(`  image: ${s.imageUrl}`);
  if (s.bio) console.log(`  bio: ${s.bio}`);

  if (r.target_type === 'conversation') {
    const { rows } = await pool.query(
      `SELECT m.body, m.attachment_type, m.created_at, u.username
       FROM messages m LEFT JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id::text = $1 ORDER BY m.created_at DESC LIMIT 30`,
      [r.target_id]
    );
    console.log(`\n  Last ${rows.length} messages (newest last):`);
    rows.reverse().forEach((m) => console.log(`    ${new Date(m.created_at).toLocaleString()}  @${m.username}: ${m.body || `[${m.attachment_type}]`}`));
  }

  if (r.reported_user_id) {
    const { rows: [h] } = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE status = 'actioned')::int AS actioned, COUNT(*)::int AS total
       FROM reports WHERE reported_user_id = $1`,
      [r.reported_user_id]
    );
    console.log(`\n  @${r.reported} has ${h.total} report(s) in total, ${h.actioned} acted on.`);
  }
  if (r.reason === 'self_harm') {
    console.log('\n  SELF-HARM: if anyone may be in immediate danger, contact emergency services first.');
  }
  if (r.reason === 'intimate') {
    console.log('\n  INTIMATE IMAGE: deal with this today. If the image is clearly intimate and shared without');
    console.log('  consent, remove it and its identical copies right away with the removal script, which also');
    console.log('  stops it being uploaded again. Requests from the person shown have a 48-hour legal deadline:');
    console.log('    node scripts/removalRequests.js list');
    console.log('  IF THE PERSON SHOWN MAY BE UNDER 18: stop. Do not download, copy or forward it. That is the');
    console.log('  child-safety process (report to NCMEC, keep a private copy for 1 year), not a removal.');
  }
  if (r.reason === 'copyright' && r.target_type === 'track') {
    console.log('\n  COPYRIGHT: an in-app report is not a legal notice. If the reporter is the owner, ask them to send');
    console.log('  a full notice to the copyright address (Help Center > Copyright), then act on it with');
    console.log(`    node scripts/copyright.js takedown report:${String(r.id).slice(0, 8)} --from "Name" --email ... --work "..." --complete`);
    console.log('  If the infringement is obvious anyway (a famous song uploaded by someone else), take it down the');
    console.log('  same way with the details you have, so it is recorded and counts toward the repeat-infringer limit.');
  }
};

const remove = async (id, note) => {
  const r = await findReport(id);
  if (!['post', 'reply', 'track'].includes(r.target_type)) {
    throw new Error(`A ${r.target_type} report can't be removed. Use suspend, dismiss or done.`);
  }
  const client = await pool.connect();
  const files = [];
  try {
    await client.query('BEGIN');
    if (r.target_type === 'post') {
      const { rows } = await client.query('DELETE FROM bulletin_posts WHERE id::text = $1 RETURNING image_url', [r.target_id]);
      rows.forEach((x) => files.push(x.image_url));
    } else if (r.target_type === 'reply') {
      await client.query('DELETE FROM bulletin_replies WHERE id::text = $1', [r.target_id]);
    } else {
      const { rows } = await client.query(
        'DELETE FROM seed_tracks WHERE id::text = $1 RETURNING uploaded_audio_url, uploaded_cover_url',
        [r.target_id]
      );
      for (const t of rows) {
        if (t.uploaded_audio_url) {
          await client.query('DELETE FROM playlist_tracks WHERE audio_url = $1', [t.uploaded_audio_url]);
        }
        files.push(t.uploaded_audio_url, t.uploaded_cover_url);
      }
      if (rows.length === 0) console.log('  (The track was already gone from the catalog.)');
    }
    const closed = await closeSameTarget(client, r, 'actioned', `removed${note ? `: ${note}` : ''}`);
    await client.query('COMMIT');
    files.filter(Boolean).forEach(deleteUploadedFile);
    console.log(`Removed the ${r.target_type}. Closed ${closed} report(s).`);
    if (r.reported) console.log(`  If @${r.reported} keeps doing this, suspend the account: suspend @${r.reported} "reason"`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

const suspend = async (who, reason) => {
  if (!reason) throw new Error('Give a reason; it is kept with the account.');
  let userId; let username; let report = null;
  if (String(who).startsWith('@')) {
    const { rows: [u] } = await pool.query('SELECT id, username FROM users WHERE lower(username) = lower($1)', [who.slice(1)]);
    if (!u) throw new Error(`No account ${who}.`);
    ({ id: userId, username } = u);
  } else {
    report = await findReport(who);
    if (!report.reported_user_id) throw new Error('This report is not about an account (or the account is gone).');
    userId = report.reported_user_id; username = report.reported;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE users SET suspended_at = NOW(), suspended_reason = $2 WHERE id = $1', [userId, reason]);
    const { rowCount } = await client.query(
      `UPDATE reports SET status = 'actioned', resolution = $2, reviewed_by = $3, reviewed_at = NOW()
       WHERE status = 'open' AND reported_user_id = $1`,
      [userId, `account suspended: ${reason}`, reviewer]
    );
    await client.query('COMMIT');
    console.log(`Suspended @${username}. They are signed out and can't sign in. Closed ${rowCount} report(s) about them.`);
    console.log('  Their posts and tracks are still up: remove any that break the rules with remove <id>.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

const unsuspend = async (who) => {
  const name = String(who || '').replace(/^@/, '');
  const { rowCount } = await pool.query(
    'UPDATE users SET suspended_at = NULL, suspended_reason = NULL WHERE lower(username) = lower($1) AND suspended_at IS NOT NULL',
    [name]
  );
  if (!rowCount) throw new Error(`@${name} isn't suspended (or doesn't exist).`);
  console.log(`Lifted the suspension on @${name}.`);
};

const close = async (id, status, note) => {
  const r = await findReport(id);
  if (r.status !== 'open') throw new Error(`This report is already ${r.status}.`);
  const closed = await closeSameTarget(pool, r, status, note || null);
  console.log(`${status === 'dismissed' ? 'Dismissed' : 'Closed'} ${closed} report(s).`);
};

(async () => {
  const [cmd, id, ...rest] = process.argv.slice(2);
  const text = rest.join(' ').trim();
  try {
    if (!cmd || cmd === 'list') await list();
    else if (cmd === 'show') await show(id);
    else if (cmd === 'remove') await remove(id, text);
    else if (cmd === 'suspend') await suspend(id, text);
    else if (cmd === 'unsuspend') await unsuspend(id);
    else if (cmd === 'dismiss') await close(id, 'dismissed', text);
    else if (cmd === 'done') await close(id, 'actioned', text);
    else throw new Error(`Unknown command "${cmd}". Use list, show, remove, suspend, unsuspend, dismiss or done.`);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
