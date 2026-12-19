-- Pi payments and premium membership ledger.
CREATE TABLE IF NOT EXISTS pi_payments (
  payment_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES players(uid),
  product TEXT NOT NULL CHECK (product IN ('premium_monthly', 'tournament_entry')),
  tournament_id TEXT REFERENCES tournaments(id),
  amount REAL NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  txid TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_pi_payments_uid ON pi_payments(uid, created_at DESC);

CREATE TABLE IF NOT EXISTS premium_memberships (
  uid TEXT PRIMARY KEY REFERENCES players(uid),
  expires_at TEXT NOT NULL,
  last_payment_id TEXT NOT NULL REFERENCES pi_payments(payment_id)
);

ALTER TABLE tournament_entries ADD COLUMN payment_id TEXT REFERENCES pi_payments(payment_id);
ALTER TABLE tournament_entries ADD COLUMN paid_amount REAL NOT NULL DEFAULT 0;
