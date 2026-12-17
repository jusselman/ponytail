# Ponytail Security Risk Register

A running list of every known security and privacy risk in Ponytail: what it is, where it lives in the code, how serious it is, and what the fix is. Add new risks as they are found and update the status as they are fixed.

**Current priority:** while Ponytail is an investor demo, fix the risks a person could see or run into while using the app first ("Visible in demo: Yes"). Risks that only matter once real users, real money or a public server are involved stay open here until we come back for them.

**Last updated:** 2026-12-16 (storage limits per account, idle sign-out, data export, breach plan)

## How to read this

| Field | Meaning |
| --- | --- |
| **Visible in demo** | **Yes**: someone using the app could see it or trip over it. **No**: it only matters with real users, real money or a public server. |
| **Severity** | **High**: money, accounts or private data could be taken or exposed. **Medium**: trust, privacy or availability harm. **Low**: hardening or tidy-up. |
| **Status** | **Fixed**, **Open**, **Accepted** (a deliberate trade-off) or **Roadmap** (a pre-launch or post-launch project). |

## Summary

| ID | Risk | Visible in demo | Severity | Status |
| --- | --- | --- | --- | --- |
| SR-01 | Uploads could be disguised web pages | No | High | Fixed |
| SR-02 | Upload deletes could reach outside the uploads folder | No | Medium | Fixed |
| SR-03 | Error pages leaked stack traces and server paths | No | Medium | Fixed |
| SR-04 | Anyone could register under a real artist's name | Yes | High | Fixed |
| SR-05 | Held tips paid to whoever picked the matching name | No | High | Fixed |
| SR-06 | A track upload could overwrite another artist's track | No | High | Fixed |
| SR-07 | Bulletin showed a verified badge for every artist account | Yes | Medium | Fixed |
| SR-08 | Reserved names only caught at the end of signup, in a browser alert | Yes | Low | Fixed |
| SR-09 | No rate limiting on login, signup, claims or uploads | No | High | Fixed (shared store before scaling) |
| SR-10 | Login messages could reveal which emails have accounts | No | Low | Fixed |
| SR-11 | Login token stored unencrypted (browser storage); valid for 7 days | No | High | Fixed (native app storage to confirm at store launch) |
| SR-12 | Session cookie not ready for production | No | Medium | Fixed (removed) |
| SR-13 | Password hashes loaded by `SELECT * FROM users` | No | Low | Fixed |
| SR-14 | Deleting an account leaves the artist's music and files online | Yes | High | Fixed |
| SR-15 | Uploaded photos keep hidden metadata, possibly GPS location | No | Medium | Fixed |
| SR-16 | Rejected uploads stay on disk; no storage limits | No | Medium | Fixed |
| SR-17 | Uploaded music can be downloaded by anyone with the link | No | Medium | Roadmap |
| SR-18 | Server addresses hard-coded as `http://localhost:5000`; no HTTPS | No | Medium | Roadmap |
| SR-19 | Payments are mocked; the real Stripe integration has its own requirements | No | High | Roadmap |
| SR-20 | Payouts to artists need identity checks | No | High | Roadmap |
| SR-21 | No takedown process for stolen music | No | Medium | Fixed (process built; needs the copyright agent registered) |
| SR-22 | Database and secrets not set up for production | No | High | Roadmap |
| SR-23 | Legal and app store requirements for user data | No | Medium | Roadmap |
| SR-24 | No dependency scanning, monitoring or incident plan | No | Medium | Roadmap |
| SR-29 | Signed-out search and catalog routes run heavy queries with only the flood guard | No | Medium | Fixed |
| SR-30 | Password reset not built yet; a real reset flow needs its own protections | No | Medium | Open |
| SR-31 | Login takes longer for emails that exist | No | Low | Fixed |
| SR-32 | "Continue with Google" leads to a dead page, and puts the login token in the address | — | — | Retired (Google sign-in removed) |
| SR-33 | Emails are case-sensitive: "Josh@" and "josh@" are different accounts | Yes | Medium | Fixed |
| SR-34 | Password sign-in on a Google account gives "Something went wrong" and reveals the account | Yes | Medium | Fixed |
| SR-35 | Usernames were built from the email address and shown publicly | Yes | Medium | Fixed for new accounts |
| SR-36 | No email verification | No | Medium | Open |
| SR-37 | Deleting an account doesn't ask for the password | No | Medium | Fixed |
| SR-38 | The server doesn't check email format or password length at signup | No | Medium | Fixed |
| SR-39 | Google sign-in has no protection against forged sign-in requests | — | — | Retired (Google sign-in removed) |
| SR-40 | Duplicate-email race returns the wrong message | No | Low | Fixed |
| SR-41 | No security emails (new sign-in, password changed) | No | Low | Roadmap |
| SR-42 | Usernames were case-sensitive: @Josh and @josh could be different people | Yes | Medium | Fixed |
| SR-43 | Login token carries the email address | No | Low | Fixed |
| SR-44 | Logging out leaves the music playing, and the next person inherits the queue and recent plays | Yes | Medium | Fixed |
| SR-45 | "Loved" albums and the saved card belong to the device, not the account | Yes | Medium | Fixed |
| SR-46 | Logging out doesn't clear all of the previous account's in-app data | Yes | Low | Fixed |
| SR-47 | A deleted account's login token keeps working | No | Medium | Fixed |
| SR-48 | An expired or rejected session isn't noticed by the app | No | Low | Fixed |
| SR-49 | The login token is read from storage in a dozen places | No | Low | Fixed |
| SR-50 | Token signing: algorithm not pinned, secret not managed | No | Low | Partly fixed (algorithm pinned; secret management with SR-22) |
| SR-51 | Two accounts in one browser: signing in on one tab silently switches the other tab's account | Yes | Medium | Fixed |
| SR-52 | A fresh setup is missing login settings, so nobody can sign in, with no clear error | Yes | Medium | Fixed |
| SR-53 | No sign-out after inactivity on a shared device | No | Low | Fixed |
| SR-54 | Signed-in API responses can be kept in the browser cache | No | Low | Fixed |
| SR-55 | Unused signup form logs the new user's details to the console | No | Low | Fixed |
| SR-56 | Backend reachable by anyone on the same Wi-Fi | Yes | Medium | Fixed |
| SR-57 | Whole seed music catalog downloadable without signing in | No (laptop only) | High | Contained for the demo; fix before deploying |
| SR-58 | Seed media folders serve any file type | No | Low | Fixed |
| SR-59 | Postgres network exposure not confirmed | No | Low | Resolved (localhost only) |
| SR-60 | Public catalog routes accept any `limit` | No | Low | Fixed |
| SR-61 | Hidden direction characters let a name display as a reserved artist | Yes | High | Fixed |
| SR-62 | No length limit on names, titles and descriptions | Yes | Medium | Fixed |
| SR-63 | The app's development server is reachable over Wi-Fi and has known flaws | Yes | High | Fixed for demos (`npm run demo`) |
| SR-64 | Known vulnerabilities in installed packages | No | Medium | Fixed for the running app; Expo upgrade on roadmap |
| SR-65 | Demo laptop and demo accounts | Yes | Medium | Open |
| SR-25 | Listeners can use catalog artist names | Yes | Low | Accepted |
| SR-26 | Usernames made from email get digits added when taken | — | — | Retired (people choose usernames now, SR-35) |
| SR-27 | Email already in use is only reported at the end of signup | Yes | Low | Accepted |
| SR-28 | Claims are approved by a person checking a code | No | Low | Accepted |

---

## Open risks

### SR-09: Rate limiting (fixed, one follow-up)
- **Done:** `backend/src/middleware/rateLimits.js` (`express-rate-limit`). Sign-in, counting failed attempts only, every 15 minutes: 8 per email from one address, 50 per email across all addresses, 20 per address. The per-email-and-address limit is the strict one, so a stranger typing wrong passwords for someone's email can't lock that person out from their own network. Signup: 20 per address per hour. Artist name checks: 60 per 10 minutes. Password changes: 10 per 15 minutes. Per account: claims 10 per hour, uploads 60 per hour (checked before the file is accepted), tips 60 per hour, posts and replies 30 per 10 minutes, messages 30 per minute. Every `/api` route: 600 per minute per address. A limited request gets a 429 with a plain message ("Please try again in 15 minutes"), shown in the in-app notice sheet on login and signup.
- **Follow-up before running more than one server:** counters live in memory, so they reset when the backend restarts and aren't shared between servers. Move them to Redis (`rate-limit-redis`). Behind a hosting proxy, set `TRUST_PROXY` to the number of proxies (usually `1`) so limits see real visitor addresses; only a number is accepted, because `true` would let visitors fake their address.

### SR-10: Login reveals which emails have accounts
- **Fixed 2026-10-31:** see the Fixed table below.
- **What:** in the server code, a wrong email gets "No account found with that email." and a wrong password gets "Incorrect password." Today Passport answers a failed login with a bare 401, so neither message reaches the app, and the login screen shows one message, "Email or password is incorrect." The distinct messages are still a trap: they'd leak the moment someone wires them through to the app.
- **Where:** `backend/src/config/passport.js` (local strategy).
- **Fix:** one message for both in `passport.js`: "Email or password is incorrect." Do it together with SR-31 and SR-34, which share the same code. The signup check for an email already in use stays (see SR-27), and is now rate limited (SR-09).

### SR-11: Login token storage and lifetime (fixed 2026-12-14, see Fixed)
- **Update 2026-12-11:** step 1 is done (migration `025_token_version.sql`, `utils/tokens.js`, `requireAuth`). Signing out, changing the password and deleting the account now cancel every copy of the account's tokens at once. Trade-off until step 2: signing out on one device signs out all of them. Still open: step 2 (short sessions with refresh tokens) and step 3 (secure storage).
- **What:** the login token is kept in AsyncStorage, which is unencrypted on the phone and becomes `localStorage` on web, so any script running on the page can read it. It lasts 7 days and can't be cancelled: logging out only deletes the app's copy, and neither logging out, changing the password nor deleting the account stops a copied token from working until it expires. It also stays in browser storage after the tab is closed (the app ignores it and always opens on the login screen, but it can still be copied out and used).
- **Why it isn't visible in the demo:** nothing on screen changes; it only matters once someone steals or copies a token.
- **Web vs phone:** `expo-secure-store` covers iOS (Keychain) and Android (Keystore) only; it doesn't work on web, and the demo runs in a browser. On web the safer equivalent is an `httpOnly` cookie, which page scripts can't read (it needs `secure`, `httpOnly` and `sameSite` settings plus CSRF protection; see the note in SR-12).
- **Where:** `frontend/src/services/authService.js` (`ponytail_token`) and the direct reads listed in SR-49; `JWT_EXPIRES_IN=7d` in `backend/.env`; `generateToken` in `controllers/authController.js`; `middleware/authMiddleware.js`.
- **Fix, in steps:**
  1. *Quick interim:* add `users.token_version`, put it in the token, check it in `requireAuth`, and bump it on password change, "log out everywhere" and account deletion. That gives instant revocation without new tables.
  2. *Proper:* short-lived access tokens (about 15 minutes) plus a refresh token stored hashed in a `sessions` table, rotated on every use and deleted on logout, password change or account deletion; reuse of an old refresh token revokes the whole session.
  3. *Storage:* `expo-secure-store` in the native apps, an `httpOnly` cookie on web, all behind one token helper (SR-49).

### SR-12: Session cookie not ready for production
- **Fixed 2026-11-06 by removal:** sessions were only used by Google sign-in, which was removed (SR-32). `express-session`, `cookie-parser` and `passport-google-oauth20` are uninstalled, `passport.session()` and `serializeUser`/`deserializeUser` are gone, `SESSION_SECRET` is no longer needed, and CORS no longer allows credentials. The API sets no cookies at all; sign-in uses the token in the `Authorization` header. If cookies come back later (for example the `httpOnly` login cookie in SR-11), set `secure`, `httpOnly` and `sameSite`, and add CSRF protection.
- **Was:** `express-session` runs with defaults. The cookie isn't marked `secure`, and sessions live in server memory, which loses them on restart and leaks memory over time. Sessions only seem to be needed for the Google sign-in handshake.
- **Where:** `backend/src/index.js`.
- **Fix:** limit sessions to the Google OAuth routes, set `cookie: { secure: true, httpOnly: true, sameSite: 'lax' }` in production, and use a Postgres-backed session store (`connect-pg-simple`).

### SR-13: Password hashes loaded unnecessarily
- **Fixed 2026-11-12:** see the Fixed table below.
- **What:** the sign-in check uses `SELECT * FROM users`, which loads `password_hash` along with everything else and passes the whole row on as the signed-in user. Today it isn't sent to the app, but one careless `res.json(user)` would leak it. (The Google strategy and `deserializeUser`, which did the same, were removed with Google sign-in.)
- **Where:** local strategy in `backend/src/config/passport.js`.
- **Fix:** select only the columns each query needs, and load `password_hash` only in the password check.

### SR-14: Deleting an account leaves the artist's music online
- **Fixed 2026-11-21:** see the Fixed table below.
- **What:** when an artist deletes their account, their uploaded tracks stay public, because the database only clears the owner (`ON DELETE SET NULL` on `seed_tracks.uploader_user_id`). Their audio, covers, playlist covers and Bulletin photos also stay on disk, downloadable by anyone with the link. That breaks the promise that artists own their work, and conflicts with privacy laws (CCPA, GDPR) and app store rules on account deletion.
- **Where:** `DELETE /api/auth/account` in `backend/src/routes/authRoutes.js` (only the avatar file is removed); migration `006_seed_tracks_uploads.sql`.
- **Fix:** in the same transaction, delete the user's uploaded `seed_tracks` rows, then remove every file the account owns (track audio and covers, playlist covers, post photos, avatar). Decide what happens to tips the artist received and to other users' playlists that include those tracks.

### SR-15: Hidden photo metadata
- **Fixed 2026-11-25:** see the Fixed table below.
- **What:** photos are saved exactly as uploaded. Phone photos usually carry EXIF metadata such as camera model, date and often GPS location, so a Bulletin photo taken at home could reveal a home address. Two of the JPGs already in `assets/uploads` contain EXIF data (without GPS).
- **Where:** all image uploads (avatar, playlist cover, track cover, Bulletin photo); `backend/src/utils/uploads.js`.
- **Fix:** after `verifyUploads`, re-encode every image with `sharp`. That strips metadata, fixes rotation, caps dimensions, and removes anything hidden inside a file that only pretends to be an image. Run a one-off script over the existing uploads.

### SR-16: Rejected uploads stay on disk; no storage limits (fixed 2026-12-16, see Fixed)
- **Partly fixed 2026-11-21:** `verifyUploads` now removes a request's saved files whenever the route answers with an error, on every upload route. Still open: checking permission before multer runs, per-account storage limits, and multer `fields`/`files` limits.
- **What:** the track upload saves the file (up to 25MB) before checking that the account is an artist, and the file isn't deleted when the request is refused (not an artist, missing title). Someone could fill the server's disk with repeated attempts. There is also no per-account storage limit, and the multer setups don't cap the number of form fields.
- **Where:** `POST /api/auth/tracks/upload` and `PUT /api/auth/tracks/:id` in `authRoutes.js`; `playlistRoutes.js` and `bulletinRoutes.js`.
- **Fix:** check permission before multer runs; delete any saved file whenever a request ends without success (one shared helper); add per-account storage limits and multer `fields`/`files` limits; rate limit uploads (SR-09).

### SR-29: Heavy signed-out routes (fixed 2026-12-11, see Fixed)
- **What:** search (`GET /api/auth/search`) and the catalog routes (`/artists/detail`, `/albums/detail`, `/tracks/similar`, `/artists/search`, `/tracks/random` and others) need no account and run fuzzy (trigram) searches across the catalog. They're covered only by the 600-a-minute flood guard, which is enough to keep the database very busy, and search doesn't cap the length of the text it searches for.
- **Where:** `backend/src/routes/authRoutes.js`.
- **Fix:** a search limiter (around 120 a minute per address), a 100-character cap on search text, and before launch a database statement timeout so no single query can run long.

### SR-30: Password reset
- **What:** password reset isn't built. The "Forgot password?" button on the login screen now opens a notice saying reset is coming soon and the team can help in the meantime. When reset is built it becomes a target: it can be used to spam someone's inbox, to test which emails have accounts, or to guess reset codes.
- **Where:** `frontend/src/screens/LoginScreen.jsx`; no backend route yet.
- **Fix:** always answer "If that email has an account, we've sent a link" whether or not it exists; strict limits per email and per address; single-use reset links that expire within an hour, stored hashed; sign out other sessions after a reset (needs SR-11).

### SR-31: Login timing
- **Fixed 2026-10-31:** see the Fixed table below.
- **What:** for an email with no account, login returns immediately; for a real account it first checks the password with bcrypt, which takes a noticeable fraction of a second. Someone measuring response times can tell which emails are registered. Rate limiting slows this down but doesn't remove it.
- **Where:** `backend/src/config/passport.js`.
- **Fix:** when the email isn't found, still run `bcrypt.compare` against a dummy hash so both cases take the same time. Pair with SR-10.

## Email and account risks (item 3 review, 2026-10-31)

The original item 3 (SR-10, different login messages) is not visible today, but the review found the account problems below. SR-32 to SR-35 can be seen or hit while using the app.

### SR-32: Google sign-in is a dead end, and exposes the login token
- **Retired 2026-11-06: Google sign-in removed.** The buttons, the Google strategy, both `/api/auth/google` routes, the Google settings and the `passport-google-oauth20` package are gone; the routes return 404. If the board wants it back, rebuild it after email verification (SR-36) using the notes below, with OAuth `state`/PKCE (old SR-39), a single-use code instead of a token in the address, and the username step for new Google accounts. Accounts created earlier with Google have no password and can't sign in any more (see SR-34).
- **Switched off 2026-10-31:** the three "Continue with Google" buttons are hidden (`GOOGLE_SIGNIN_ENABLED` in `LoginScreen.jsx`), and the server's Google routes answer 404 and the Google strategy isn't loaded unless `GOOGLE_SIGNIN_ENABLED=true` is set in `backend/.env`. Rebuild it together with SR-36, using the fix below, and give Google sign-ups the username step too.
- **What:** "Continue with Google" (three buttons on the login screens) sends people through Google, then back to `http://localhost:19006/auth/google/success?token=...`. The app now runs on port 8081 and nothing handles that address, so the person lands on a browser error page and isn't signed in. The redirect also puts the login token in the address itself, where it's kept in browser history, server logs and anything the page links to.
- **Where:** `GET /api/auth/google/callback` in `backend/src/routes/authRoutes.js`; Google buttons in `frontend/src/screens/LoginScreen.jsx`.
- **Also:** a new Google account takes the start of the email as its username without checking it's free, so if that username exists, sign-in crashes; and that username isn't checked against artist names the way the display name is (SR-04).
- **Fix:** send people back to the running app (address from config, not hard-coded) with the token after `#` rather than `?` (the part after `#` is never sent to servers), have the app read it, store it and clear it from the address bar. Better, before launch: send a single-use code that the app exchanges for a token. For the demo, the alternative is hiding the Google buttons until this is done.

### SR-33: Emails are case-sensitive
- **Fixed 2026-10-31:** see the Fixed table below.
- **What:** emails are stored and compared exactly as typed. Someone who signs up as `Josh@gmail.com` can't sign in as `josh@gmail.com` (they see "Email or password is incorrect"), and `Josh@` and `josh@` can be registered as two separate accounts. Laptop autofill and capitalised first letters make this easy to hit.
- **Where:** `WHERE email = $1` in `config/passport.js` and `controllers/authController.js`; `users.email` has a plain (case-sensitive) unique constraint.
- **Fix:** trim and lowercase emails on signup, sign-in and Google sign-in; a migration that lowercases stored emails and adds a unique index on `lower(email)` (after checking for existing case-duplicates with `SELECT lower(email), count(*) FROM users GROUP BY 1 HAVING count(*) > 1;`).

### SR-34: Password sign-in on a Google account
- **Fixed 2026-10-31:** see the Fixed table below.
- **Note 2026-11-06:** with Google sign-in removed, any account created through Google has no password and no way to sign in. Find them with `SELECT username, email FROM users WHERE password_hash IS NULL;` and delete them, or give the owner a password once password reset (SR-30) exists.
- **What:** accounts created with Google have no password. Trying to sign in to one with a password crashes the password check (`bcrypt.compare` with no hash), so the server answers 500 and the app shows "Something went wrong". Because only a real Google account produces that error, it also tells an attacker the email is registered, whatever the login messages say.
- **Where:** local strategy in `backend/src/config/passport.js`.
- **Fix:** in one pass with SR-10 and SR-31: treat a missing password like a wrong one; one message, "Email or password is incorrect"; run the same bcrypt check against a dummy hash when the email isn't found or has no password, so every failure takes the same time.

### SR-35: Usernames reveal email addresses
- **Fixed for new accounts 2026-10-31:** both signups now have a "Choose a username" step (`components/UsernameStep.jsx`) with a suggestion (from the artist name for musicians), live checking while typing, and the same rules enforced again at signup: 3 to 30 lower-case letters, digits, `.` and `_`; Ponytail's own words reserved (look-alikes too); not taken, ignoring capitals; not a catalog or Ponytail artist's name, look-alikes included (`services/usernames.js`, `POST /api/auth/check-username`, rate limited). **Still open:** existing accounts keep their email-based usernames. Offer a one-time username change in Edit Profile using the same rules.
- **What:** both signup screens build the @username from the start of the email address (`joshua.smith@gmail.com` becomes `@joshuasmith`), and usernames are shown on profiles, Bulletin posts, search and messages. That publishes half of everyone's email address, which is a privacy leak and gives attackers a head start on guessing emails to try (SR-33, SR-36).
- **Where:** `handleFinishSignup` in `MusicianOnboardingScreen.jsx` and `OnboardingScreen.jsx`; `registerFromEmail` in `services/authService.js`; Google sign-in in `config/passport.js` does the same.
- **Fix:** let people choose a username at signup (a step with a suggestion and a live "available" check), or build it from the artist name for musicians. Run new usernames through the same artist-name check as display names, so nobody can take @radiohead. Existing accounts keep theirs; offer a one-time username change in Edit Profile.

### SR-36: No email verification
- **What:** nothing checks that someone owns the email they sign up with, so people can sign up with addresses that aren't theirs (blocking the real owner from signing up), and a future password reset (SR-30) would send links to unverified addresses. (With Google sign-in this was worse, allowing account pre-hijacking; Google sign-in has been removed, see SR-32.)
- **Where:** `register` in `controllers/authController.js`.
- **Fix:** send a verification link at signup and mark `email_verified`; limit unverified accounts (no tips, uploads or messages); let the real owner of an email reclaim it from an unverified account. Once verification exists, signup can answer "check your inbox" for every email, which also retires SR-27. If Google sign-in returns, only join it to an account whose email is verified.

### SR-37: Deleting an account without the password (fixed 2026-12-11, see Fixed)
- **What:** `DELETE /api/auth/account` only needs a valid login token. Anyone holding a stolen token (SR-11), or using an unlocked laptop, can wipe the account, its playlists and its music.
- **Where:** `DELETE /api/auth/account` in `authRoutes.js`; `frontend/src/components/DeleteAccountModal.jsx`.
- **Fix:** ask for the current password in the delete modal and check it on the server.

### SR-38: Signup details aren't checked by the server (fixed 2026-12-11, see Fixed)
- **What:** the 8-character password minimum and the email format exist only in the app's screens. Calling the API directly can create an account with a one-letter password or a malformed email. bcrypt also silently ignores anything past 72 bytes of a password. (Usernames are now checked on the server, see SR-35.)
- **Where:** `register` in `controllers/authController.js`.
- **Fix:** validate on the server: email format and length, password 8 to 72 bytes (optionally rejecting known breached passwords), and a length cap on display names.

### SR-39: Forged Google sign-in requests
- **Retired 2026-11-06:** Google sign-in was removed (SR-32). Kept here as a requirement if it's ever rebuilt.
- **What:** the Google sign-in flow doesn't use OAuth's `state` check, so a malicious page can complete a Google sign-in for the attacker's own account inside a victim's browser. The victim then uses Ponytail signed in as the attacker, and anything they upload, message or tip lands in the attacker's account.
- **Where:** `GET /api/auth/google` and `/google/callback` in `authRoutes.js`.
- **Fix:** turn on `state` (passport-google-oauth20 supports it) or PKCE, using a short-lived cookie rather than server sessions.

### SR-40: Duplicate-email race (fixed 2026-12-11, see Fixed)
- **What:** if two signups with the same email arrive at the same moment, the database's unique rule catches the second, but the app answers "That name or username is already taken."
- **Where:** `register` in `authController.js` (the `23505` handler).
- **Fix:** read which constraint failed and answer accordingly.

### SR-43: Email inside the login token (fixed 2026-12-11, see Fixed)
- **What:** the login token includes the account's email. A token isn't encrypted, only signed, so anyone who sees one (SR-11, SR-32) can read the email; and if email changes are ever added, old tokens would carry a stale address.
- **Where:** `generateToken` in `controllers/authController.js`; the Google callback in `authRoutes.js`.
- **Fix:** put only the account id in the token and look everything else up on the server. Do it with SR-11.

### SR-41: Security emails
Once Ponytail sends email (SR-36), notify people about a new sign-in, a password change, an email change and account deletion, so a takeover doesn't go unnoticed.

## Session and device risks (item 4 review, 2026-10-31)

The original item 4 is SR-11 above. Reviewing it found three problems that show up when several people use the same laptop, which is what a demo looks like (SR-44 to SR-46), and some quieter ones.

### SR-44: Logging out leaves the previous person's music
- **Fixed 2026-10-31:** see the Fixed table below.
- **What:** the player sits above every screen and nothing resets it on logout. Music keeps playing on the login screen, and the next person who signs in finds the previous person's current track, queue and recent plays in the mini player and full player.
- **Where:** `frontend/src/context/PlayerContext.jsx` (no reset); `endSession` in `components/SettingsPanel.jsx`.
- **Fix:** a `resetPlayer()` in the player context (pause, clear current track, queue and history, close the full player), called from `endSession`.

### SR-45: Loved albums and saved card belong to the device
- **Fixed 2026-10-31:** see the Fixed table below.
- **What:** the Search screen's "Loved" list (`ponytail_loved`) and the tip panel's saved card (`ponytail_saved_card`: brand, last four digits and expiry) are stored on the device under one shared name, not per account, and logging out doesn't clear them. The next person to sign in on that laptop sees the previous person's loved albums, and their tip checkout offers the previous person's card. No full card number is involved, but it's someone else's payment detail and taste on show. "Loved" also never reaches the server, so it doesn't follow a person to another device.
- **Where:** `screens/SearchScreen.jsx` (`ponytail_loved`), `services/paymentService.js` (`SAVED_CARD_KEY`).
- **Fix:** store both under the account (`ponytail_loved:<user id>`, `ponytail_saved_card:<user id>`) and clear the device's copies on logout. With real Stripe, saved cards live in Stripe against the customer and nothing is kept on the device (SR-19). Later, save "Loved" on the server.

### SR-46: Logging out doesn't clear all in-app data
- **Fixed 2026-10-31:** see the Fixed table below.
- **What:** logging out clears the signed-in user and avatar but not the rest of the shared app state: your playlists and uploads lists, an open conversation, a viewed profile or playlist, a pending tip. Most of it is re-fetched when the next person opens those screens, but it can briefly show the previous account's playlists or reopen their panels.
- **Where:** `context/UIContext.jsx`; `endSession` in `components/SettingsPanel.jsx`.
- **Fix:** one `resetSession()` in the UI context that returns every per-account value to its starting state, called from `endSession` alongside SR-44's player reset.

### SR-47: A deleted account's token keeps working
- **Fixed 2026-12-04:** see the Fixed table below.
- **What:** `requireAuth` only checks the token's signature and expiry, not that the account still exists. After an account is deleted, its token still passes for up to 7 days; most routes then fail, and some would try to save rows for an account that no longer exists.
- **Where:** `middleware/authMiddleware.js`; `PUT /api/auth/update-profile` checks tokens itself.
- **Fix:** comes with SR-11 step 1: `requireAuth` looks up the account and its `token_version`, so a deleted account (or a revoked token) is refused with 401. Move `update-profile` onto `requireAuth`.

### SR-48: Expired sessions aren't noticed (fixed 2026-12-11, see Fixed)
- **What:** when the server refuses a token (expired after 7 days, revoked once SR-11 exists, or the account deleted), the app doesn't notice: screens just load empty or show generic errors instead of returning to the login screen. Unlikely during a short demo, since every visit starts at login, but it will matter once sessions last across visits.
- **Where:** API calls across `frontend/src` (axios and `fetch`, no shared 401 handling).
- **Fix:** one shared API client that, on a 401 from a signed-in request, ends the session (SR-44/46) and shows a "You've been signed out" notice.

### SR-49: The token is read in a dozen places (fixed 2026-12-14, see Fixed)
- **What:** the token is read straight from AsyncStorage under its key in 11 places (`PlayerContext.jsx`, `SearchScreen.jsx`, `placesService.js`, `authService.js` and others) rather than through one helper, so changing how it's stored (SR-11) means finding every copy.
- **Fix:** use `getToken()` everywhere, ideally inside the shared API client from SR-48. (`accountKey()` in `authService.js` already reads the account through `getToken()`.)

### SR-50: Token signing
- **Update 2026-12-11:** the algorithm is pinned to HS256 when signing and checking (`utils/tokens.js`); tokens using `none` or any other algorithm are refused (tested). Still open: a generated 64-byte secret kept in a secrets manager, with rotation (SR-22).
- **What:** `jwt.verify` doesn't pin the signing algorithm (the library's defaults are safe today, but pinning removes any doubt), and `JWT_SECRET` is a hand-made value in `.env` with no plan for replacing it.
- **Fix:** `jwt.verify(token, secret, { algorithms: ['HS256'] })`; generate a 64-byte random secret, keep it in the secrets manager (SR-22), and support a previous secret during rotation.

### SR-51: Two accounts in one browser
- **Fixed 2026-11-05:** see the Fixed table below.
- **What:** every tab in a browser shares one stored login token. With Ponytail open in two tabs, signing in as account B in the second tab makes the first tab, which still shows account A, act as B: anything sent, liked or tipped from it goes out as B. Logging out in one tab likewise leaves the other looking signed in while its requests fail. A demo of two accounts messaging each other would run straight into this.
- **Where:** `ponytail_token` in `services/authService.js`; no tab listens for the token changing.
- **Fix:** listen for the browser's `storage` event; when the token changes or disappears in another tab, end this tab's session (SR-44/46) and show "You signed in with a different account in another tab". To demo two accounts side by side, use two browsers or a private window.

### SR-52: Missing login settings on a fresh setup
- **Fixed 2026-11-05:** see the Fixed table below.
- **What:** `backend/.env.example` lists only `PORT`, `DATABASE_URL` and `NODE_ENV`. A laptop set up from it has no `JWT_SECRET`, `JWT_EXPIRES_IN` or `SESSION_SECRET`, so creating a login token throws and every sign-in and signup fails with "Something went wrong on our end", with nothing explaining why.
- **Where:** `backend/.env.example`; `generateToken` in `controllers/authController.js`.
- **Fix:** list every setting in `.env.example` with a placeholder and a comment (`JWT_SECRET`, `JWT_EXPIRES_IN`, `SESSION_SECRET`, `GOOGLE_*`, `GOOGLE_SIGNIN_ENABLED`, `TRUST_PROXY`), and check at startup that the required ones are set (and `JWT_SECRET` is long enough), stopping with a clear message if not.

### SR-53: No sign-out after inactivity (fixed 2026-12-16, see Fixed)
- **Partly fixed 2026-12-14:** the login lives only in the tab's memory, so closing the tab signs that tab out, and the app always opens on the sign-in screen. Sessions end on the server after 14 days unused or 60 days in all. Still open: an optional on-screen idle timer for shared computers (count music playing as activity, so Radio isn't cut off).
- **What:** a tab left open stays signed in for as long as it's open, so on a shared laptop the next person can use the previous person's account.
- **Fix:** an optional idle timeout (for example 30 minutes without interaction ends the session with a notice), configurable and off during demos. Goes with SR-11 and SR-48.

### SR-54: Browser cache of signed-in responses (fixed 2026-12-11, see Fixed)
- **What:** API responses carry no `Cache-Control` header, so the browser may keep copies of signed-in data (profile, messages, tips) in its cache on a shared machine after logout.
- **Fix:** send `Cache-Control: no-store` on every `/api` response (one middleware in `index.js`).

### SR-55: Debug logging of a new user (fixed 2026-12-11, see Fixed)
- **What:** the unused `SignupScreen` in `LoginScreen.jsx` logs the new user, including the email, to the browser console.
- **Fix:** remove that unused form (the real signups are `OnboardingScreen.jsx` and `MusicianOnboardingScreen.jsx`), or at least the log line.

## Server setup (item 5 follow-up, 2026-11-07)

Searched every tracked file and the full git history for keys, Google secrets and database passwords: none found (the only match was the placeholder in `backend/.env.example`). With cookies removed (SR-12), cross-site request forgery doesn't apply: the API only accepts the login token in a header, which other sites can't make a browser send.

### SR-56: Backend reachable on the local network
- **Fixed 2026-11-07:** the backend listens on `127.0.0.1` unless `HOST` is set in `backend/.env`; the startup line says which. For phone testing over Wi-Fi, set `HOST=0.0.0.0`, restart, and clear it afterwards (and only on a trusted network). Phone testing also needs the app to stop pointing at `localhost` (SR-18).
- **What:** `app.listen(PORT)` listens on every network interface, so on shared Wi-Fi (a pitch venue, co-working space, conference) anyone who finds the laptop's address can use the API at port 5000 directly, including the open media folders in SR-57. The demo runs entirely on the laptop and doesn't need this.
- **Where:** `backend/src/index.js`.
- **Fix:** listen on `127.0.0.1` by default, with a `HOST` setting to opt in to the network when testing on a phone. In production the server sits behind HTTPS and a proxy (SR-18).

### SR-57: Seed catalog downloadable without signing in
- **Contained for the demo 2026-11-07:** with SR-56, only the laptop can reach it. Still open for any deployment or `HOST=0.0.0.0` session.
- **What:** `/audio` and `/covers` serve the seed catalog (17,153 MP3s and their cover art, including commercial recordings) to anyone who can reach the server, with no sign-in, because a browser's audio player can't attach a login token. Anyone on the same network (SR-56), or on the internet once deployed, could download the whole library. That's a music-licensing exposure as well as a bandwidth one, and a question investors may ask.
- **Where:** static routes in `backend/src/index.js`; `backend/assets/dev_seed/`.
- **Fix:** for the demo, SR-56 keeps it on the laptop. Before any deployment: confirm the rights to every recording served (or serve only licensed or artist-uploaded music, plus short previews), and serve audio through signed links that expire after a few minutes, from object storage behind a CDN (SR-17).

### SR-58: Seed media folders serve any file
- **Fixed 2026-11-07:** `/covers`, `/audio` and `/vinyl` now use the same image/audio-only check and sandbox headers as `/uploads` (`guardUploadsStatic`). The stray `covers/desktop.ini` is no longer served and can be deleted.
- **What:** `/uploads` only serves image and audio extensions (SR-01), but `/covers`, `/audio` and `/vinyl` serve any file in those folders; there's a stray Windows `desktop.ini` in `covers`. Hidden files like `.DS_Store` are already refused.
- **Fix:** put the same extension check and sandbox headers (`guardUploadsStatic`) in front of all media folders, and delete the stray files.

### SR-59: Postgres network exposure
- **Resolved 2026-11-07:** `SHOW listen_addresses;` returns `localhost` on the development laptop. Re-check on any new machine.
- **What:** not checked yet: if the database listens beyond the laptop, anyone on the network could try to connect to it directly.
- **Fix:** confirm `SHOW listen_addresses;` returns `localhost` (Homebrew's default). In production, use a managed database reachable only from the app servers (SR-22).

## Data exposure review (item 6 follow-up, 2026-11-12)

Checked the known ways around "never send the password hash" (SR-13), all clear:
- **SQL injection** (the usual way password tables get dumped): every value a person sends goes in as a query parameter. The few queries assembled from text (`services/geo.js`, `/tracks/similar`, places search, Bulletin's block filter) only join fixed text and numbered placeholders written in the code.
- **Error messages quoting data:** no route sends raw database errors to the app; the final error handler returns a generic message (SR-03).
- **Disguised data:** no query renames the hash or packs rows into JSON text (`row_to_json`, `json_agg`), and nothing is sent outside `res.json`, so the server-wide rule always applies.
- **Mass assignment** (sending extra fields like `artist_verified: true`): no route saves a request body wholesale; signup and profile updates only take named fields.
- **Other people's records by ID:** messages check the reader is in the conversation; Bulletin deletes, playlist changes, radio station changes and track edits all check ownership; claims and received tips only ever return the requester's own.

### SR-60: Unbounded `limit` on catalog routes (fixed 2026-12-11, see Fixed)
- **What:** `/tracks/random`, `/albums/random`, `/tracks/new-releases`, `/tracks/suggested` and `/tracks/similar` pass `limit` straight to the database. `limit=1000000` returns the whole catalog list in one request (easy scraping; SR-29), and `limit=abc` causes a server error.
- **Where:** `backend/src/routes/authRoutes.js`.
- **Fix:** one helper that turns `limit` into a whole number between 1 and 50, defaulting when it's missing or invalid.

## Demo probing review (2026-11-14)

Thinking like someone at a demo looking for a way in. Already clear: no user content is ever inserted as raw HTML (React escapes it), and Bulletin links are forced to `https://`/`http://` on the server, so a `javascript:` link can't be posted.

### SR-61: Hidden direction characters in names
- **Fixed 2026-11-14:** see the Fixed table below.
- **What:** Unicode has invisible characters that change the direction text is drawn in. A display name made of a right-to-left override followed by `daehoidaR` passes the reserved-name check (SR-04), but every browser draws it as **Radiohead**. Tested: plain "Radiohead" is refused; the disguised one is accepted and shows as "Radiohead". Zero-width and other invisible characters can likewise make two names look identical. Precedent: "Trojan Source" (2021) used the same characters to disguise code, and malware has long used them to disguise file names.
- **Where:** display names and artist names (signup, `update-profile`, the artist name check); also playlist, station and track titles, posts and messages, which can carry the same characters.
- **Fix:** on the server, remove invisible formatting characters (direction controls U+202A–202E and U+2066–2069, zero-width characters, other control characters) from every name and title before checking and saving, and refuse names that are empty afterwards. Usernames are already limited to `a-z 0-9 . _` (SR-35).

### SR-62: No length limit on names and titles
- **Fixed 2026-11-14:** see the Fixed table below.
- **What:** display and artist names, location, playlist titles and descriptions, and track titles and albums have no length limit (posts, replies, messages and station names do). Anyone can save a name tens of thousands of characters long, which wrecks every screen it appears on (Bulletin, search, profiles, the player) during a demo.
- **Where:** `register` in `controllers/authController.js`; `update-profile`, `/tracks/upload` and `PUT /tracks/:id` in `authRoutes.js`; `controllers/playlistController.js`.
- **Fix:** limits on the server, matched by `maxLength` in the app: display/artist name 50, location 100, playlist title 100, description 500, track title and album 150.

### SR-63: Development server open on Wi-Fi
- **Fixed for demos 2026-11-14:** `npm run demo` (in `frontend/`) builds the production web app and serves it with `frontend/scripts/serveDemo.js`, which listens on `127.0.0.1:8081` only, serves nothing outside the build, refuses hidden files and anything but reads, and has no developer endpoints. `npm run demo:serve` serves the last build without rebuilding. For development, `npm run web` now starts Expo with `--localhost` (`npm run web:lan` for phone testing); confirm once with `lsof -nP -iTCP:8081 -sTCP:LISTEN` that Expo shows `127.0.0.1`, since Expo's own binding isn't under our control.
- **What:** the demo runs the app through Expo's development server (`expo start`, port 8081), which by default listens on the network so phones can connect. Anyone on the same Wi-Fi can load the app's full source code from it, and use its developer endpoints, whose dependencies currently include a critical known flaw (`shell-quote`, command injection; SR-64). The React Native dev server had a similar remotely exploitable flaw in 2025 (CVE-2025-11953). The backend is already limited to the laptop (SR-56); this is the other open door.
- **Where:** `frontend/package.json` scripts.
- **Fix:** for demos, run a production web build served only on the laptop (`npx expo export --platform web`, then a local static server), which is also faster and has no developer endpoints. For development, start Expo with `--localhost` unless testing on a phone. Confirm with `lsof -nP -iTCP:8081 -sTCP:LISTEN` that it shows `127.0.0.1`, not `*`.

### SR-64: Known package vulnerabilities
- **Next step:** run `npm audit fix` (no `--force`) on the Mac in `backend/` and `frontend/` (not from a Linux shell: some packages ship separate Mac builds), then restart both and run `npm run demo` to check the app still builds.
- **Backend done 2026-11-14:** `npm audit fix` updated `multer` (2.5.0), `body-parser` (2.4.0), `qs` (6.17.1) and `proxy-addr` (2.0.8); `npm audit --omit=dev` now reports 0 vulnerabilities. Accepted: 2 moderate in `nodemon` (via `minimatch`), a development-only restart tool that isn't part of the running server; `--force` would only swap in an older `nodemon`. 
- **Frontend done 2026-11-14:** `npm audit fix` took the frontend from 27 issues to 13, removing the critical one (`shell-quote`, now 1.12.0) and updating `axios` (1.21.1). The app still builds (`expo export`), and the production bundle contains none of the remaining packages. All 13 left are in build tools on the laptop, not in the app people load: `deepmerge`, `glob` and `minimatch` (moderate) inside Expo's tooling, which only an Expo upgrade (55 to 57, a major version with breaking changes) fixes; `zod` (high, memory exhaustion) inside Expo's command-line tool and `image-size` (high, endless loop on crafted HEIF/JXL/ICNS images) inside Metro, the bundler, both pinned by those tools so `npm audit fix` can't move them. None can be reached from the demo, since the app is served as a finished build (SR-63).
- **Remaining:** plan the Expo 57 upgrade as its own task (it also refreshes React Native), re-test the whole app, then re-run `npm audit`. Add `npm audit` to CI (SR-24).
- **What:** `npm audit` reports 4 in the backend (high: `multer` upload denial of service; high: `body-parser` and moderate: `qs`, both denial of service; critical: `proxy-addr` address spoofing, which only affects subnet-based `trust proxy` settings, not the hop count used here) and 27 in the frontend, mostly in development tooling (critical: `shell-quote`), plus `axios` (high).
- **Fix:** `npm audit fix` (without `--force`) in both folders updates all backend ones and most frontend ones to compatible versions; re-test, then handle what's left (the Expo upgrade is a major version). Add `npm audit` to CI (SR-24).

### SR-65: Demo laptop and demo accounts
- **What:** at a demo, the laptop is the attack surface: an unlocked screen gives access to a signed-in account, the login token in browser storage (SR-11), saved browser passwords and `backend/.env`. Team demo accounts with simple shared passwords are easy to guess.
- **Fix:** dedicated demo accounts with strong passwords not reused elsewhere; screen lock on; no saved passwords for the demo site; close developer tools; sign out at the end (SR-44 to SR-46 clean up after it). Mock payments accept any `pi_mock_` reference, so fake tips can be recorded through the API; that's contained to the laptop by SR-56 and goes away with real Stripe (SR-19).

---

## Roadmap (before or soon after public launch)

### SR-17: Music can be downloaded by anyone with the link
Partial step 2026-11-25: upload filenames are now random UUIDs (`avatar-<uuid>.png`) instead of `<prefix>-<user id>-<timestamp>`, so a link no longer reveals who uploaded a file or when, and names can't be guessed. Older files keep their names until replaced. When uploads move to object storage, keep the bucket private (block all public access, no listing) and serve files only through the CDN or signed links.
Everything in `/uploads` is public, so any listener can save an artist's audio file. Move uploads to object storage (S3 or Cloudflare R2) behind a CDN, serve audio through signed links that expire after a few minutes, and consider streaming formats (HLS) that are harder to rip.

### SR-18: Hard-coded server addresses, no HTTPS
Upload URLs saved in the database (`http://localhost:5000/uploads/...`) and the server address in the app are hard-coded (32 times across 17 files in `frontend/src`), and CORS only allows localhost. This also blocks phone testing: on a phone, `localhost` means the phone itself. In production every connection must use HTTPS. Store relative paths in the database, read server addresses from environment config, and set CORS origins per environment.

### SR-19: Real payments
Payments are mocked (`frontend/src/services/paymentService.js`). The current design is sound: the full card number never reaches the server. With real Stripe:
- use Stripe's own card input (PaymentSheet on mobile, Elements on web) so card details never pass through Ponytail's code, keeping PCI scope at SAQ A;
- create PaymentIntents on the server;
- set `payment_status` only from Stripe webhooks, and verify every webhook signature;
- never trust amounts or recipients sent by the app (already the case in `tipController.js`).

### SR-20: Artist payouts
Use Stripe Connect so Stripe handles identity checks, bank details and tax forms. Ponytail stores none of them. Release a payout only to a verified artist (SR-05), and check that the identity on the Stripe account matches the artist.

### SR-21: Stolen music and takedowns (fixed 2026-12-14, see Fixed)
Someone could upload a real artist's songs under a made-up name and pass every name check. Add a "Report this track" button and a takedown process, register a DMCA designated agent with the U.S. Copyright Office (required for safe harbor), and later add audio fingerprinting (ACRCloud or Audible Magic) to match uploads against known recordings.

### SR-22: Database and secrets in production
Use managed Postgres (RDS, Supabase or Neon) with encryption at rest, automatic backups and a database user with only the permissions the app needs. Keep secrets in a secrets manager, not `.env` files on servers (`.env` is already gitignored and has never been committed). Treat location data (Places) and direct messages as the most sensitive data Ponytail holds.

### SR-23: Legal and app store requirements
Before launch: a privacy policy and terms of service, in-app account deletion that really deletes (SR-14, required by Apple), data export and deletion requests for CCPA (and GDPR for an EU launch), and a 13+ age gate for COPPA.

### SR-24: Monitoring and response
- **Update 2026-12-15:** the incident-response plan is written: `BREACH_RESPONSE.md` (who does what, California's 30-day notice and 15-day Attorney General deadlines, contain / assess / notify steps). Still open: CI scanning, error monitoring, log retention, a penetration test.
Turn on Dependabot or `npm audit` in CI, keep personal data out of logs, add error monitoring, write a short incident-response plan, and get a third-party penetration test before public launch. SOC 2 can wait until partners ask for it.

---

## Accepted trade-offs

- **SR-25: listeners can use catalog artist names.** The catalog contains common names ("Bob", "Sam"), so reserving them for listeners would block ordinary users. Listeners never get a badge or artist money. Listeners still can't use the name of an artist account on Ponytail.
- **SR-26 (retired 2026-10-31): usernames made from email got digits added.** No longer applies: people choose their own username (SR-35), and a taken or artist-matching username is refused with a message instead of being changed silently.
- **SR-27: email already in use is reported at the end of signup.** Checking it earlier would let anyone test which emails have accounts (see SR-10). Signup is now rate limited; once email verification exists (SR-36), signup should answer "check your inbox" for every email instead.
- **SR-28: claims are approved by a person.** A team member confirms the claim's code on the artist's own page using `backend/scripts/reviewClaims.js`. That's fine at MVP scale; Stripe identity checks (SR-20) add a second gate once payouts are real.

---

## Fixed

| ID | What was wrong | What changed | Where |
| --- | --- | --- | --- |
| SR-01 | The server trusted the file type and filename the uploader sent, so an `.html` file labelled as an image would be served as a web page on Ponytail's own domain. | The server reads each file's first bytes and accepts it only if they are an allowed image or audio format of the kind claimed, then names the file by what it really is (so a PNG renamed to .jpg still works). Anything else is deleted. `/uploads` serves only image and audio extensions, with headers that block scripts. | `backend/src/utils/uploads.js`, all upload routes, `index.js` |
| SR-02 | Deleting an old upload built a file path from a URL, so a crafted URL with `../` could point outside the uploads folder. | Paths are reduced to a bare filename inside the uploads folder. | `uploadPathFromUrl` in `uploads.js` |
| SR-03 | A rejected upload returned the full stack trace and server file paths. | A final error handler returns short messages and logs details on the server only. | `backend/src/index.js` |
| SR-04 | Artist names weren't unique or reserved, so anyone could sign up as "Radiohead". | Names are compared by a match key that ignores case, accents, spacing, punctuation and look-alike characters. Catalog artist names are reserved, artist names are unique, verified names are locked, and artists claim their catalog profile through a reviewed claim. | migration `019_artist_identity.sql`, `services/artistIdentity.js`, `controllers/claimController.js`, `scripts/reviewClaims.js` |
| SR-05 | Tips held for catalog artists went to any artist account whose name matched, collected the next time it opened its Tips list. | Held tips are released only when a claim is approved; catalog-track tips go only to the verified account. | `controllers/tipController.js`, `scripts/reviewClaims.js` |
| SR-06 | Uploading a track with the same title and artist name replaced the existing track's audio. | A re-upload only overwrites the same musician's own earlier upload; otherwise it returns "already exists". | `POST /api/auth/tracks/upload` |
| SR-07 | Bulletin showed a verified checkmark next to every artist account, handing impostors credibility. | The badge follows `artist_verified` only. | `components/bulletin/shared.jsx`, `PostThreadSheet.jsx` |
| SR-10, SR-31, SR-34 | Sign-in had separate messages for an unknown email and a wrong password, answered faster for unknown emails, and crashed (500, "Something went wrong") for accounts created with Google, each revealing which emails are registered. | Every failed sign-in gets the same 401 and "Email or password is incorrect", and the password check always runs (against a stand-in hash when there's no real one), so all failures take the same time. | `backend/src/config/passport.js` |
| SR-33 | Emails were case-sensitive, so `Josh@gmail.com` couldn't sign in as `josh@gmail.com` and both could be registered. | Emails are trimmed and lowercased on signup, sign-in and Google sign-in; stored emails lowercased; unique index on `lower(email)`. | `backend/src/utils/email.js`, migration `020_email_case.sql` |
| SR-42 | Usernames were case-sensitive, and signup built them from the email as typed, so `@Josh` and `@josh` could be two different people. | New usernames are stored in lower case, every username lookup ignores capitals, and the database refuses a username that differs only by capitals. Existing usernames keep their capitals on screen. | `controllers/authController.js`, `config/passport.js`, username lookups in `authRoutes.js`, `blockController.js`, `messageController.js`; migration `021_username_case.sql` |
| SR-44, SR-45, SR-46 | On a shared laptop, logging out left the music playing and handed the next person the previous person's track, queue, recent plays, Radio stations, loved albums, saved card (brand, last four, expiry), playlists list and open panels. | Logout now runs one end-of-session routine: the player stops and empties (`resetPlayer`), every per-account value in the app resets (`resetSession`), the Radio dial cache is cleared (`context/radioSession.js`), and the token and saved card are removed. Loved albums and the saved card are stored per account (`accountKey` in `authService.js`), so another account on the same device never sees them; loved albums come back when their owner signs in again, while the card is forgotten at logout. Loved lists stored the old, shared way are discarded at the first logout. | `context/PlayerContext.jsx`, `context/UIContext.jsx`, `context/radioSession.js`, `components/SettingsPanel.jsx`, `services/authService.js`, `services/paymentService.js`, `screens/SearchScreen.jsx` |
| SR-51 | Every tab shares one stored login, so signing in as account B in one tab made another tab, still showing account A, act as B; signing out in one tab left others looking signed in. | Each tab listens for the stored login changing in another tab. If a different account signs in, or the login is removed, a signed-in tab ends its own session (player, app state and Radio cleared; the other tab's login left alone) and the login screen explains why. The same account signing in again elsewhere is ignored. Log Out and Delete Account use the same `endSession` routine, now in `UIContext.jsx`. | `context/UIContext.jsx`, `App.js`, `components/SettingsPanel.jsx`, `screens/LoginScreen.jsx`, `accountIdOf` in `services/authService.js` |
| SR-52 | `backend/.env.example` listed only three settings, so a laptop set up from it had no `JWT_SECRET`, `JWT_EXPIRES_IN` or `SESSION_SECRET`, and every sign-in failed with "Something went wrong". | `.env.example` lists every setting with comments and placeholders, and the backend checks them before starting (`JWT_SECRET` at least 32 characters, `JWT_EXPIRES_IN` a valid length of time, Google settings only when Google sign-in is on), stopping with a list of exactly what to fix. | `backend/.env.example`, `backend/src/config/checkEnv.js`, `backend/src/index.js` |
| SR-13 | The sign-in check loaded the whole user row with `SELECT *`, including `password_hash`, and passed it on as the signed-in user, so one careless `res.json(user)` would have leaked the hash. | No `SELECT * FROM users` remains (the other two left with Google sign-in). Sign-in selects only the columns it needs and drops the hash after checking it, so the signed-in user never carries it. A server-wide JSON rule (`json replacer` in `index.js`) also removes any `password_hash` field from every response, however deeply nested. Checked: the other `RETURNING *` queries (messages, claims) go through field-picking functions; no route returns other users' emails or the hash; anonymous tippers stay hidden. | `backend/src/config/passport.js`, `backend/src/index.js` |
| SR-61, SR-62 | A right-to-left override plus "daehoidaR" passed the reserved-name check but displayed as "Radiohead"; names made of blank-looking characters could look empty or identical; and names, places, playlist and track titles and descriptions had no length limit. | Every request's text is cleaned on arrival (`cleanRequestBody` in `index.js`, and in `verifyUploads` for upload forms): direction overrides, control codes and hidden tag characters removed, line breaks and emoji joiners kept, passwords never changed. Names and titles are also flattened to one line, stripped of blank-looking filler and capped: display/artist name 50, location 100, playlist title 100, description 500, track title and album 150; the app's boxes have the same limits. Tested: the disguised name is stored and shown as plain "daehoidaR"; a filler-only name falls back to the username; a 10,000-character name is cut to 50; emoji and line breaks in descriptions survive; a password with odd characters still signs in exactly as typed. | `backend/src/utils/cleanText.js`, `index.js`, `utils/uploads.js`, `controllers/authController.js`, `routes/authRoutes.js`, `controllers/playlistController.js`; `maxLength` in `MusicianOnboardingScreen.jsx`, `EditProfilePanel.jsx`, `PlaylistPanel.jsx`, `UploadTrackPanel.jsx`, `SongPanel.jsx` |
| SR-08 | A reserved name was only rejected at the last signup step, in a browser `alert()`. | The name step checks with the server before moving on and shows an in-app notice sheet. | `POST /api/auth/check-artist-name`, `MusicianOnboardingScreen.jsx`, `components/PonytailNotice.jsx` |
| SR-47 | A deleted account's login token kept working until it expired (7 days). | `requireAuth` now looks the account up on every request: a deleted account gets 401, a suspended one 403. Sign-in refuses suspended accounts once the password is checked. Added with reporting and suspensions (migration 024, `scripts/reviewReports.js`). | `middleware/authMiddleware.js`, `controllers/authController.js`, `config/passport.js` |
| SR-14 | Deleting an account cleared only the owner on the artist's tracks, so their music stayed live in the catalog, and left their audio, covers, playlist covers and post photos on disk. Replaced avatars and playlist covers, deleted playlists' covers and re-uploaded tracks' old files also piled up. | Account deletion removes the user's uploaded tracks (and other users' playlist entries for them) in the same transaction, then every file the account owned. Replacing or deleting an avatar, playlist cover, track cover or re-uploaded track removes the old file, only after the save succeeds. `scripts/sweepOrphanUploads.js` reports or deletes files no row points to. | `routes/authRoutes.js`, `controllers/playlistController.js`, `utils/uploads.js`, `scripts/sweepOrphanUploads.js` |
| SR-15 | Images were saved exactly as uploaded, keeping EXIF metadata (camera, time taken, possibly GPS location). 12 of the 22 images in `assets/uploads` carried it. | `verifyUploads` re-encodes every image with `sharp` before any route sees it: metadata dropped, phone photos turned upright, longest side capped at 2048px, oversized images refused, files that don't decode rejected. `scripts/stripImageMetadata.js` cleans images uploaded before the fix. | `utils/uploads.js`, `scripts/stripImageMetadata.js` |
| SR-37 | Anyone holding a login token (stolen, or an unlocked laptop) could delete the account and all its music. | Deleting an account asks for the current password; the server checks it, refuses a wrong one with a plain 400, and limits attempts like password changes. | `DELETE /api/auth/account` in `authRoutes.js`, `components/DeleteAccountModal.jsx`, `SettingsPanel.jsx`, `services/authService.js` |
| SR-38 | Email format and the 8-character password minimum existed only in the app's screens, and passwords longer than 72 bytes were silently cut by bcrypt. | The server checks the email (format, 254 characters at most) and the password (8 characters to 72 bytes) on signup and on password change. | `utils/validate.js`, `controllers/authController.js`, `PUT /api/auth/change-password` |
| SR-40 | Two signups racing for the same email were told their name was taken. | The duplicate handler reads which unique rule failed and gives the email message for the email index. | `register` in `controllers/authController.js` |
| SR-43 | The login token carried the account's email, readable by anyone who saw it. | Tokens hold only the account id and its token version; the server trusts nothing else from the token and looks the rest up. | `utils/tokens.js`, `middleware/authMiddleware.js` |
| SR-48 | When the server refused a login, screens went empty or showed generic errors. | The server's sign-in check now labels why (`SESSION_ENDED`, `NO_ACCOUNT`, `SUSPENDED`), and the app watches every signed-in request (axios and fetch): on one of those it ends the session and the login screen explains why. Form errors such as a wrong current password are 400s and are left to the form. | `middleware/authMiddleware.js`, `context/UIContext.jsx`, `PUT /api/auth/change-password` |
| SR-54 | API responses could be kept in the browser cache on a shared computer. | Every `/api` response is sent with `Cache-Control: no-store`. | `backend/src/index.js` |
| SR-55 | An unused signup form logged the new user, including the email, to the browser console. | The log line is gone. | `screens/LoginScreen.jsx` |
| SR-29, SR-60 | Signed-out search and catalog routes were limited only by the 600-a-minute flood guard, search text had no length cap, and `?limit=` went straight to the database (`limit=1000000` returned everything, `limit=abc` crashed). | Search is limited to 120 a minute per address and catalog routes to 240; search text is capped at 100 characters; every catalog `limit` is a whole number from 1 to 50; no database query may run longer than 15 seconds. | `middleware/rateLimits.js`, `routes/authRoutes.js`, `utils/validate.js`, `config/db.js` |
| SR-11, SR-49 | The login token sat in browser storage, readable by any script on the page, lasted 7 days, and could only be cancelled for every device at once; 11 places read it straight from storage. | Per-device sessions (migration `027_sessions.sql`). Signing in gives a 15-minute login token held only in the tab's memory, plus a session cookie that page scripts can't read (`httpOnly`, `SameSite=Strict`, sent only to `/api/auth`, `Secure` in production). The app renews the token through `POST /api/auth/session/refresh`, which also refuses other websites (origin check) and is rate limited. The cookie's value changes on every renewal and only its hash is stored; an old value used again after 30 seconds ends the session (a sign of copying). Signing out ends only that device's session; changing the password ends every other one; sessions end after 14 days unused or 60 in all. Old 7-day tokens are refused (everyone signs in once more) and removed from browser storage. Every request gets the token through `getToken()`, which renews it a minute before it runs out; a request that still meets an expired one renews and retries once. Tested: rotation, the two-tab race, copied-cookie detection, idle and absolute expiry, account switch, sign-out, password change, other-site refusal, and the app side with the network faked. | `backend/src/utils/sessions.js`, `utils/tokens.js`, `config/origins.js`, `middleware/authMiddleware.js`, `controllers/authController.js`, `routes/authRoutes.js`, `index.js`; `frontend/src/services/authService.js`, `context/UIContext.jsx`, `context/PlayerContext.jsx`, `screens/SearchScreen.jsx`, `services/placesService.js` |
| SR-21 | There was no way to act on a copyright notice, restore after a counter-notice, or close repeat infringers' accounts. | `scripts/copyright.js` records every notice (migration `026_copyright_notices.sql`), takes the track down and holds its files privately, prints the emails to send, works out the 10 to 14 business day restore window, restores track and playlist entries, and suspends at 3 strikes. Uploads require and record a rights confirmation; the Help Center explains notices and counter-notices. Needs the copyright mailbox and registered designated agent before it protects anything. | `backend/scripts/copyright.js`, `routes/authRoutes.js`, `UploadTrackPanel.jsx`, `HelpCenterPanel.jsx`, `constants/legal.js` |
| SR-16 | A 25MB track was written to disk before the server checked the account could upload tracks, no account had a storage limit, and upload forms accepted any number of fields. | Before any file is written, the server checks the account is an artist (track uploads) and that the upload fits its allowance: 2048MB for artists, 200MB for other accounts, set in `backend/.env`. Usage is the real size of every file the account owns; an upload that would pass the limit gets 413 "You've used X of your Y". Upload forms accept at most 20 text fields of 64KB, 30 parts, and 1 or 2 files. Files of refused requests were already removed (`verifyUploads`). Tested with files on disk. | `backend/src/utils/storage.js`, `utils/uploads.js`, upload routes in `authRoutes.js`, `playlistRoutes.js`, `bulletinRoutes.js`; `PlaylistPanel.jsx` |
| SR-53 | A tab left open on a shared computer stayed signed in indefinitely. | After 60 minutes with no tap, click, key, scroll and no music playing, the app signs out (ending the session on the server) and explains why. Music counts as activity, so long listening isn't cut off. Set `IDLE_SIGN_OUT_MINUTES` in `frontend/src/constants/session.js` (null turns it off). Sessions also end on the server after 14 days unused. | `context/UIContext.jsx`, `constants/session.js` |

---

## Related UX follow-up (not a security risk)

Fixed 2026-10-31: when the server couldn't be reached, the login screen said "Email or password is incorrect", sending people (or a demo presenter) after a typo instead of a stopped server. Login and both signup screens now say "Couldn't reach Ponytail", and server errors on login say "Something went wrong on our end".

Six browser `alert()` popups remain in `BlockedUsersPanel.jsx`, `ConversationPanel.jsx` and `UserProfilePanel.jsx` (login and signup now use the in-app sheet). They look like desktop dialogs on a phone. Replace them with `PonytailNotice`.
