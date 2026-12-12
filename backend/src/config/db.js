const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // No single query may run longer than 15 seconds: a slow or abusive search
  // can't tie up the database (SECURITY_RISKS.md SR-29). Scripts that need
  // longer (migrations, repairs) run through psql, not through this pool.
  statement_timeout: 15000,
});

// ── Test connection on startup ──
pool.connect((err, client, release) => {
  if (err) {
    console.error('Error connecting to database:', err.message);
    process.exit(-1);
  }
  console.log('Connected to database');
  release();
});

pool.on('error', (err) => {
  console.error('Unexpected database error', err);
  process.exit(-1);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};