-- Run in Cloudflare D1 Console. Existing users/referrals columns are preserved.
-- Safe to run repeatedly for the indexes.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer_created ON referrals(referrer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status);

-- Check existing setup before running any ALTER TABLE statements:
-- users.referral_code TEXT
-- users.welcome_bonus_status TEXT NOT NULL DEFAULT 'not_eligible'
-- referrals.commission_rate INTEGER NOT NULL DEFAULT 5
-- referrals.commission_kobo INTEGER NOT NULL DEFAULT 0
