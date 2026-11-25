-- Apply once per environment before enabling the wallet.
CREATE TABLE IF NOT EXISTS cram_wallets (
  account text PRIMARY KEY,
  state jsonb NOT NULL DEFAULT '{}',
  version integer NOT NULL DEFAULT 0
);

-- Receipt insertion and the corresponding wallet update commit together.
CREATE TABLE IF NOT EXISTS cram_receipts (
  account text NOT NULL REFERENCES cram_wallets(account),
  event text NOT NULL,
  delta integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account, event)
);

-- Snapshot the offer before handing out the hosted Checkout URL.
CREATE TABLE IF NOT EXISTS cram_orders (
  session_id text PRIMARY KEY,
  account text NOT NULL,
  pack text NOT NULL,
  units integer NOT NULL CHECK (units > 0),
  cents integer NOT NULL CHECK (cents > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
