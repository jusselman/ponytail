// ─── Signing out when nobody's there (SECURITY_RISKS.md SR-53) ───────────────
// On a shared computer, a tab left open stays signed in. After this many
// minutes with no taps, clicks, keys or scrolling, and no music playing, the
// app signs out and says why. Music counts as activity, so a long Radio
// session is never cut off. Set to null to turn it off.
export const IDLE_SIGN_OUT_MINUTES = 60;
