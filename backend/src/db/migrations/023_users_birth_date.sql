-- 023_users_birth_date.sql
-- Date of birth, asked first at signup (frontend BirthdayStep) so nobody under
-- 13 can create an account (COPPA), and kept to apply the 18+ rule for tips,
-- purchases and payouts (Terms sections 1 and 6). Never shown publicly or sent
-- to other users. Accounts made before this migration have NULL. Safe to re-run.

ALTER TABLE users ADD COLUMN IF NOT EXISTS birth_date DATE;
