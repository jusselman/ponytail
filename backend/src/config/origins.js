// Web addresses the app is served from. Used for CORS (which pages may call the
// API) and to refuse session-cookie requests sent from any other page, as a
// second guard against cross-site request forgery (SECURITY_RISKS.md SR-11).
// Add the real app address here before hosting.
const APP_ORIGINS = ['http://localhost:8081', 'http://localhost:19006'];

module.exports = { APP_ORIGINS };
