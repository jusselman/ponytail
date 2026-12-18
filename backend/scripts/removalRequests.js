// removalRequests.js
// Requests to remove an intimate image shared without consent (TAKE IT DOWN
// Act, 47 U.S.C. 223a; enforced by the FTC, up to $53,088 per violation).
// Run on a machine with database access, like reviewReports.js.
//
// THE DEADLINE IS 48 HOURS from when a request arrives. Check the queue at
// least twice a day. Requests arrive from the app (the image's Report button,
// or the form in the Help Center and on the sign-in screen) or by email; an
// emailed request can be entered with "add".
//
// Usage (from backend/):
//   node scripts/removalRequests.js list                    # open requests, most urgent first
//   node scripts/removalRequests.js show <case>             # one request in full
//   node scripts/removalRequests.js remove <case> [items]   # remove the image(s) and identical copies
//        items: post:<id>  avatar:@username  track:<id>  playlist:<id>  file:<name or address>
//        with no items, removes the image the request was sent from
//   node scripts/removalRequests.js need-info <case> "what's missing"
//   node scripts/removalRequests.js not-found <case> "what you checked"
//   node scripts/removalRequests.js decline <case> "why"   # e.g. not an intimate image
//   node scripts/removalRequests.js add --name "..." --email ... --where "..." --signed "..." [--for "relationship"]
//
// <case> is the IR- number, with or without "IR-".
//
// Every step is recorded; the record is what shows Ponytail acted in good
// faith. Never download, copy or forward a reported image. If the person shown
// may be under 18, stop: that's the child-safety process, not this one.

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pool } = require('../src/config/db');
const { UPLOAD_DIR, sha256 } = require('../src/utils/uploads');

const handler = process.env.REVIEWER || os.userInfo().username;
const SUPPORT = process.env.SUPPORT_EMAIL || 'support@ponytail.app';
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

const hoursLeft = (due) => (new Date(due).getTime() - Date.now()) / 3600000;
const clock = (due) => {
  const h = hoursLeft(due);
  return h < 0 ? `OVERDUE by ${Math.ceil(-h)}h` : `${Math.floor(h)}h ${Math.floor((h % 1) * 60)}m left`;
};
const fileName = (urlOrName) => {
  const s = String(urlOrName || '');
  const tail = s.includes('/uploads/') ? s.split('/uploads/')[1] : s;
  return tail ? path.basename(decodeURIComponent(tail)) : null;
};

const findRequest = async (raw, db = pool) => {
  const c = String(raw || '').toUpperCase().replace(/^IR-?/, '');
  const { rows } = await db.query('SELECT * FROM removal_requests WHERE case_number = $1', [`IR-${c}`]);
  if (!rows[0]) throw new Error(`No request IR-${c}.`);
  return rows[0];
};

// ── list / show ──
const list = async () => {
  const { rows } = await pool.query(
    "SELECT * FROM removal_requests WHERE status IN ('open', 'need_info') ORDER BY due_at"
  );
  if (rows.length === 0) { console.log('No open removal requests.'); return; }
  for (const r of rows) {
    const tag = r.status === 'need_info' ? 'waiting for requester' : clock(r.due_at);
    console.log(`${r.case_number}  ${tag.padEnd(22)} ${r.target_type ? `from ${r.target_type}` : 'from the form'}  ${r.requester_name}${r.on_behalf ? ` (for: ${r.relationship})` : ''}`);
  }
  console.log('\nnode scripts/removalRequests.js show <case> for details.');
};

const show = async (c) => {
  const r = await findRequest(c);
  const rows = [
    ['Case', r.case_number], ['Status', r.status], ['Received', new Date(r.received_at).toLocaleString()],
    ['Deadline', `${new Date(r.due_at).toLocaleString()} (${r.status === 'open' ? clock(r.due_at) : 'closed'})`],
    ['From', `${r.requester_name} <${r.requester_email}>`],
    ['Acting for', r.on_behalf ? r.relationship : 'themselves (the person shown)'],
    ['Signed', r.signature], ['Where', r.locator], ['Details', r.details || '-'],
    ['Image', r.image_url || '-'], ['Statement', r.statement],
    ['Resolution', r.resolution || '-'],
  ];
  rows.forEach(([k, v]) => console.log(`${k.padEnd(11)} ${v}`));
  console.log('\nCheck: is it an intimate image (nudity or sexual content) and on Ponytail? If so, remove it now:');
  console.log(`  node scripts/removalRequests.js remove ${r.case_number}${r.image_url ? '' : ' <items>'}`);
  console.log('If the person shown may be under 18: STOP. Do not download or forward it; use the child-safety process.');
};

// ── remove ──
// Where a stored file is used, so it can be cleared from every place at once
const USES = [
  { kind: 'post', table: 'bulletin_posts', col: 'image_url', owner: 'author_id' },
  { kind: 'avatar', table: 'users', col: 'profile_picture', owner: 'id' },
  { kind: 'playlist cover', table: 'playlists', col: 'cover_art_url', owner: 'user_id' },
  { kind: 'track cover', table: 'seed_tracks', col: 'uploaded_cover_url', owner: 'uploader_user_id' },
];

const resolveItem = async (item) => {
  const [type, ...rest] = String(item).split(':');
  const id = rest.join(':');
  const one = async (sql, p) => (await pool.query(sql, p)).rows[0];
  let url = null;
  if (type === 'post') url = (await one('SELECT image_url AS u FROM bulletin_posts WHERE id::text = $1', [id]))?.u;
  else if (type === 'avatar') url = (await one('SELECT profile_picture AS u FROM users WHERE lower(username) = lower($1)', [id.replace(/^@/, '')]))?.u;
  else if (type === 'track') url = (await one('SELECT uploaded_cover_url AS u FROM seed_tracks WHERE id::text = $1', [id]))?.u;
  else if (type === 'playlist') url = (await one('SELECT cover_art_url AS u FROM playlists WHERE id::text = $1', [id]))?.u;
  else if (type === 'file') url = id;
  else throw new Error(`Don't know "${item}". Use post:, avatar:@, track:, playlist: or file:.`);
  if (!url) throw new Error(`${item} has no image (already removed?).`);
  return fileName(url);
};

const hashFile = (name) => {
  const p = path.join(UPLOAD_DIR, name);
  return fs.existsSync(p) ? sha256(fs.readFileSync(p)) : null;
};

const remove = async (c, items) => {
  const r = await findRequest(c);
  if (!['open', 'need_info'].includes(r.status)) throw new Error(`${r.case_number} is already ${r.status}.`);
  const names = items.length ? await Promise.all(items.map(resolveItem)) : [fileName(r.image_url)].filter(Boolean);
  if (names.length === 0) throw new Error('Say which image to remove, e.g. post:<id> or avatar:@username.');

  // The reported files' fingerprints, then every identical copy on Ponytail
  const hashes = new Set(names.map(hashFile).filter(Boolean));
  const all = new Set(names);
  if (hashes.size) {
    for (const f of fs.readdirSync(UPLOAD_DIR)) {
      if (!IMAGE_EXT.has(path.extname(f).toLowerCase()) || all.has(f)) continue;
      if (hashes.has(hashFile(f))) all.add(f);
    }
  }

  const client = await pool.connect();
  const removed = [];
  const owners = new Set();
  try {
    await client.query('BEGIN');
    for (const h of hashes) {
      await client.query('INSERT INTO blocked_image_hashes (sha256, request_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [h, r.id]);
    }
    for (const name of all) {
      const where = [];
      for (const u of USES) {
        const { rows } = await client.query(
          `UPDATE ${u.table} SET ${u.col} = NULL WHERE ${u.col} LIKE '%/uploads/' || $1 RETURNING ${u.owner} AS owner`,
          [name]
        );
        rows.forEach((row) => { where.push(u.kind); if (row.owner) owners.add(row.owner); });
      }
      removed.push({ file: name, copy: !names.includes(name), where });
    }
    await client.query(
      `UPDATE removal_requests SET status = 'removed', resolved_at = NOW(), handled_by = $2, removed_items = $3,
         resolution = $4 WHERE id = $1`,
      [r.id, handler, JSON.stringify(removed), `removed ${removed.length} image(s)`]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  // Files go once the records no longer point at them
  for (const { file } of removed) {
    try { fs.unlinkSync(path.join(UPLOAD_DIR, file)); } catch (err) { if (err.code !== 'ENOENT') console.error(`Could not delete ${file}: ${err.message}`); }
  }

  const copies = removed.filter((x) => x.copy).length;
  const late = hoursLeft(r.due_at) < 0;
  console.log(`Removed ${removed.length - copies} image(s) and ${copies} identical cop${copies === 1 ? 'y' : 'ies'}. Identical uploads are now refused.`);
  removed.forEach((x) => console.log(`  ${x.file}${x.copy ? ' (copy)' : ''}: ${x.where.join(', ') || 'not in use'}`));
  console.log(late ? `  LATE: the deadline was ${new Date(r.due_at).toLocaleString()}. Note why in the record.` : `  Within the deadline (${clock(r.due_at)}).`);
  if (owners.size) {
    const { rows } = await pool.query('SELECT username FROM users WHERE id = ANY($1::uuid[])', [[...owners]]);
    console.log(`  Posted by: ${rows.map((u) => `@${u.username}`).join(', ')}. Sharing intimate images without consent breaks the Terms:`);
    console.log('  suspend the account(s) with node scripts/reviewReports.js suspend @username "intimate image shared without consent"');
  }
  console.log(`\n── Email to ${r.requester_email} ──\n`);
  console.log(`Subject: Your removal request ${r.case_number}: removed

Hi ${r.requester_name},

We've removed the image you reported (case ${r.case_number})${copies ? `, along with ${copies} identical cop${copies === 1 ? 'y' : 'ies'} we found` : ''}. The same image can no longer be uploaded to Ponytail.

If you see it again, or a changed version of it, reply to this email with the case number and we'll act on it right away.

If you'd like help beyond Ponytail, StopNCII.org (for adults) and NCMEC's Take It Down (takeitdown.ncmec.org, for images taken when you were under 18) can help stop the image being shared on other sites.

The Ponytail team
${SUPPORT}`);
};

// ── answers without a removal ──
const close = async (c, status, note) => {
  if (!note) throw new Error('Add a short note saying what you found; it goes in the record and the email.');
  const r = await findRequest(c);
  if (!['open', 'need_info'].includes(r.status)) throw new Error(`${r.case_number} is already ${r.status}.`);
  await pool.query(
    'UPDATE removal_requests SET status = $2, resolution = $3, handled_by = $4, resolved_at = CASE WHEN $2 = \'need_info\' THEN NULL ELSE NOW() END WHERE id = $1',
    [r.id, status, note, handler]
  );
  const text = {
    need_info: [`we need a little more to act on it: ${note}`, 'Reply to this email with that, including the case number, and we will act on it right away.'],
    not_found: [`we couldn't find the image on Ponytail: ${note}`, 'If you can send a link to it (or the username of the account that posted it), reply to this email and we will look again right away.'],
    declined: [`we haven't removed the content: ${note}`, 'If you think we got this wrong, reply to this email with anything that would help us look again.'],
  }[status];
  console.log(`${r.case_number} marked ${status}.${status === 'need_info' ? ' It stays in the list until they reply.' : ''}`);
  console.log(`\n── Email to ${r.requester_email} ──\n`);
  console.log(`Subject: Your removal request ${r.case_number}

Hi ${r.requester_name},

Thank you for your request (case ${r.case_number}). We looked into it, and ${text[0]}

${text[1]}

The Ponytail team
${SUPPORT}`);
};

// ── a request that arrived by email ──
const add = async (args) => {
  const f = {};
  for (let i = 0; i < args.length; i += 2) f[String(args[i]).replace(/^--/, '')] = args[i + 1];
  if (!f.name || !f.email || !f.where || !f.signed) throw new Error('Usage: add --name "..." --email ... --where "link or description" --signed "their typed name" [--for "relationship"]');
  const { STATEMENT, HOURS } = require('../src/controllers/removalController');
  const crypto = require('crypto');
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const cn = `IR-${Array.from(crypto.randomBytes(8), (b) => A[b % A.length]).join('')}`;
  await pool.query(
    `INSERT INTO removal_requests (case_number, due_at, requester_name, requester_email, on_behalf, relationship, signature, locator, statement, details)
     VALUES ($1, NOW() + make_interval(hours => $2), $3, $4, $5, $6, $7, $8, $9, 'Received by email')`,
    [cn, HOURS, f.name, String(f.email).toLowerCase(), Boolean(f.for), f.for || null, f.signed, f.where, STATEMENT]
  );
  console.log(`Recorded ${cn}. The 48 hours run from now: if the email arrived earlier, act sooner.`);
  console.log('An emailed request needs all four parts: signature (a typed name is fine), where the image is,');
  console.log('a statement that they believe in good faith it was shared without consent, and contact details.');
};

const main = async () => {
  const [cmd, c, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === 'list') return list();
  if (cmd === 'show') return show(c);
  if (cmd === 'remove') return remove(c, rest);
  if (cmd === 'need-info') return close(c, 'need_info', rest.join(' ').trim());
  if (cmd === 'not-found') return close(c, 'not_found', rest.join(' ').trim());
  if (cmd === 'decline') return close(c, 'declined', rest.join(' ').trim());
  if (cmd === 'add') return add([c, ...rest]);
  throw new Error(`Unknown command "${cmd}". Use list, show, remove, need-info, not-found, decline or add.`);
};

if (require.main === module) {
  main().catch((err) => { console.error(`Error: ${err.message}`); process.exitCode = 1; }).finally(() => pool.end());
}

module.exports = { list, show, remove, close, add, findRequest };
