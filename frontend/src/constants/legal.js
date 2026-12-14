// ─── Legal links ──────────────────────────────────────────────────────────────
// Public addresses of the Terms of Service and Privacy Policy. Leave null until
// they're published; the sign-up line then shows the names without links.
export const TERMS_URL = null;     // e.g. "https://ponytail.app/terms"
export const PRIVACY_URL = null;   // e.g. "https://ponytail.app/privacy"

// Youngest age that can sign up (COPPA; Terms section 1). The server enforces
// the same number in backend/src/utils/age.js. Never show this number on the
// birthday step: asking neutrally is what makes the age check meaningful.
export const MIN_SIGNUP_AGE = 13;

// Where people reach a person. Confirm this mailbox exists and is checked before
// launch: the Help Center, Terms and Privacy Policy all point to it.
export const SUPPORT_EMAIL = "support@ponytail.app";

// Where copyright notices and counter-notices go (Terms section 5). Must match
// the designated agent registered with the US Copyright Office, and
// COPYRIGHT_EMAIL for backend/scripts/copyright.js.
export const COPYRIGHT_EMAIL = "copyright@ponytail.app";
