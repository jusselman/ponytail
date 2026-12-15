# Ponytail Breach Response Plan

What to do if someone may have gotten into Ponytail's data: a leaked database
dump, a stolen laptop with `backend/.env` on it, a leaked `JWT_SECRET`, a hacked
server, or a bug that showed one person's data to another. Keep this short
enough to follow under stress. Not legal advice: call a lawyer at step 3.

**Last reviewed:** 2026-12-15. Review it when the company is formed, before
hosting publicly, and once a year.

## Who does what

| Role | Person | Contact |
| --- | --- | --- |
| Leads the response, keeps the log | Joshua | [phone], [email] |
| Second pair of hands, signs off on notices | Andrew | [phone], [email] |
| Lawyer (privacy/breach) | [name, firm] | [phone] |
| Hosting provider security contact | [provider] | [support link] |
| Payments (Stripe) | Stripe support | dashboard.stripe.com |

Whoever notices first starts the log (below) and calls the other right away,
day or night.

## The clock

The clock starts the day we **discover or are told about** the breach, not the
day we finish investigating.

- **California residents: notify within 30 calendar days** (Civil Code
  1798.82, as amended January 1, 2026). Only exception: law enforcement asks
  us to wait, or time is needed to find out what happened and secure the system.
- **California Attorney General:** if more than 500 California residents are
  notified, send the AG a sample copy of the notice **within 15 calendar days
  of notifying them** (oag.ca.gov/privacy/databreach/reporting).
- **Other states:** every state has its own law, based on where each affected
  person lives. Many are 30 to 60 days; some also require notifying their
  attorney general or regulator. The lawyer maps this at step 3.
- Write down every date: discovered, contained, notified, AG notified.

## 1. Contain (first hours)

Stop the bleeding. Don't delete anything: logs and files are evidence.

- [ ] Start the incident log. Note what was seen, when, and by whom.
- [ ] Sign everyone out: end every session and replace the signing secret.
      ```sql
      UPDATE sessions SET revoked_at = NOW(), revoked_reason = 'security incident' WHERE revoked_at IS NULL;
      ```
      Then set a new `JWT_SECRET` in `backend/.env` (generate it as the file
      says) and restart. Every login token stops working at once.
- [ ] If the database password, Stripe keys or any other secret may be out,
      replace them (hosting dashboard, Stripe dashboard, `.env`).
- [ ] If the server itself is compromised, take it offline, or put up a
      maintenance page, and take a snapshot first.
- [ ] Copy the server logs somewhere safe before they rotate.
- [ ] Lost device: lock or wipe it remotely, then rotate everything its
      `.env` held.

## 2. Assess (days 1 to 5)

Work out whose data, which data, and whether it was actually taken.

| Data Ponytail holds | Notice likely required? |
| --- | --- |
| Email **with** password hash (`users`) | **Yes, treat it as notifiable.** California counts an email plus a password that could open the account. Hashes are bcrypt, cost 12, which helps but doesn't settle it. Ask everyone to change their password (Settings > Change Password; there's no reset-by-email yet, SR-30). |
| Birth dates, usernames, profiles, playlists, listening history | Usually not on their own under breach laws, but they're private: tell people anyway if they leaked. |
| Private messages | Not a listed category, but tell people: it's the content they'd most care about. |
| Card brand and last 4 digits (`tips`) | Not a card number. Full card numbers are only ever at Stripe. If Stripe keys leaked, follow Stripe's incident steps. |
| Uploaded files (audio, photos) | Not personal data under breach laws, but photos may be: assess. |
| Session cookies or tokens | Ended in step 1; no notice by itself. |

- [ ] List the affected accounts and their states (the `places` /
      `location_*` fields help; otherwise ask the lawyer how to handle unknowns).
- [ ] Count California residents: over 500 triggers the AG notice.
- [ ] Find the cause, and confirm it's closed.

## 3. Decide and notify (by day 30 at the latest)

- [ ] Call the lawyer with the log and the assessment.
- [ ] Write the notice. California requires the title **"Notice of Data
      Breach"** and these headings, in plain language, at least 10-point type:
      **What Happened**, **What Information Was Involved**, **What We Are
      Doing**, **What You Can Do**, **For More Information**. Include the date
      or range of the breach, if known, and a way to reach us.
- [ ] Email every affected person from Ponytail's address. If over 500
      Californians, send the AG the sample copy within 15 days after.
- [ ] Other states' notices and regulators, as the lawyer says.
- [ ] Tell Stripe and the hosting provider if their systems were involved.
- [ ] If it involves a crime (hacking, theft), report it: local police and
      the FBI at ic3.gov. Ask the lawyer first if law enforcement wants us to
      wait; that delay is allowed, so get the request in writing.

## 4. Afterwards

- [ ] Write what happened, the cause and the fix into `SECURITY_RISKS.md`.
- [ ] Keep the log, notices and dates for at least 5 years.
- [ ] Update this plan with anything that went badly.

## Incident log template

Copy into a new file outside the repo (it may hold personal data); never commit it.

```
Incident: [short name]        Lead: [name]
Discovered: [date, time, how]  Clock ends (CA residents): [discovered + 30 days]
Timeline:
  [date time]  [what happened / what we did / who]
Data involved:       Accounts affected:      CA residents:
Cause:               Fixed on:
Lawyer contacted:    Notices sent:           AG notified:
```

## Prepare now, before anything happens

- [ ] Fill in the contacts table, including a lawyer.
- [ ] Create `security@[ponytail domain]` and say in the Help Center that
      security problems can be reported there.
- [ ] Before hosting: server logs kept at least 90 days, daily encrypted
      database backups, and an alert for unusual sign-in failures (SR-24).
- [ ] Keep `.env` files and database dumps off shared and demo machines
      (SR-65), and never in git (the `.gitignore` already blocks dumps).
