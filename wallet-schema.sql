-- Run this in the sociallift-db D1 database before deploying wallet endpoints.
-- This table records deposit requests only. It does NOT credit customer balances.
CREATE TABLE IF NOT EXISTS wallet_topup_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  amount REAL NOT NULL CHECK (amount >= 500 AND amount <= 1000000),
  method TEXT NOT NULL CHECK (method IN ('paystack','flutterwave','korapay','bank_transfer')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_wallet_topups_user_created ON wallet_topup_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_topups_reference ON wallet_topup_requests(reference);
