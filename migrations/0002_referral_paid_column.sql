-- Run ONCE. (D1 errors with "duplicate column" if it already exists - that is harmless.)
ALTER TABLE referrals ADD COLUMN commission_paid_kobo INTEGER NOT NULL DEFAULT 0;
