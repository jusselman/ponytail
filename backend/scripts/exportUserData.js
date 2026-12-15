// exportUserData.js
// A copy of everything Ponytail holds about one account, for a request that
// arrives by email (Privacy Policy section 7). Answer within 45 days. Check
// the request really comes from the account's owner (it should come from the
// account's email address) before sending anything.
//
// Usage (from backend/):
//   node scripts/exportUserData.js @username
//   node scripts/exportUserData.js @username out.json
//
// The same export is in the app: Settings > Download My Data.

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const { pool } = require('../src/config/db');
const { exportUserData } = require('../src/services/dataExport');

const main = async () => {
  const [who, out] = process.argv.slice(2);
  const name = String(who || '').replace(/^@/, '');
  if (!name) throw new Error('Usage: node scripts/exportUserData.js @username [out.json]');
  const { rows: [u] } = await pool.query('SELECT id, username, email FROM users WHERE lower(username) = lower($1)', [name]);
  if (!u) throw new Error(`No account @${name}.`);
  const data = await exportUserData(pool, u.id);
  const file = out || `ponytail-data-${u.username}-${new Date().toISOString().slice(0, 10)}.json`;
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  console.log(`Wrote ${file}. Send it only to ${u.email}, the account's own address, and delete your copy afterwards.`);
  console.log('Never commit it: it holds personal data.');
};

main().catch((err) => { console.error(`Error: ${err.message}`); process.exitCode = 1; }).finally(() => pool.end());
