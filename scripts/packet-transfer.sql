CREATE TABLE IF NOT EXISTS packet_transfers (
  id uuid PRIMARY KEY,
  account text NOT NULL UNIQUE,
  upload_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  sender uuid,
  page_count integer NOT NULL DEFAULT 0 CHECK (page_count BETWEEN 0 AND 12),
  ready boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS packet_transfers_expiration ON packet_transfers (expires_at);

CREATE TABLE IF NOT EXISTS packet_transfer_pages (
  transfer_id uuid NOT NULL REFERENCES packet_transfers(id) ON DELETE CASCADE,
  page integer NOT NULL CHECK (page BETWEEN 1 AND 12),
  ciphertext bytea NOT NULL CHECK (octet_length(ciphertext) BETWEEN 32 AND 1048576),
  PRIMARY KEY (transfer_id, page)
);
