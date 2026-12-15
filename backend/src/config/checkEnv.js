// ── Startup check of backend/.env ──
// Stops the server straight away with a plain message when a setting the app
// can't work without is missing, instead of starting up and then failing every
// sign-in with "Something went wrong" (SECURITY_RISKS.md SR-52).
// backend/.env.example lists every setting.

module.exports = function checkEnv() {
  const env = process.env;
  const problems = [];
  const missing = (name, why) => problems.push(`${name} is missing (${why})`);

  if (!env.DATABASE_URL) missing('DATABASE_URL', 'the database connection');

  if (!env.JWT_SECRET) missing('JWT_SECRET', 'signs login tokens');
  else if (env.JWT_SECRET.length < 32) problems.push('JWT_SECRET is too short: use at least 32 random characters');

  // JWT_EXPIRES_IN is no longer used: login tokens last 15 minutes and are
  // renewed by the device's session (utils/sessions.js, SECURITY_RISKS.md SR-11)

  if (problems.length) {
    console.error('\nPonytail backend can\'t start. Fix these in backend/.env (see backend/.env.example):\n');
    problems.forEach((p) => console.error(`  - ${p}`));
    console.error('');
    process.exit(1);
  }
};
