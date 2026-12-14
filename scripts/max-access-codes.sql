CREATE TABLE IF NOT EXISTS cramly_max_access_codes (
  id uuid PRIMARY KEY,
  digest text NOT NULL UNIQUE,
  label text NOT NULL,
  days integer NOT NULL CHECK (days BETWEEN 1 AND 365),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  redeem_before timestamptz NOT NULL,
  account text,
  access_until timestamptz,
  revoked_at timestamptz,
  CHECK ((account IS NULL) = (access_until IS NULL))
);

CREATE INDEX IF NOT EXISTS cramly_max_access_codes_account_idx
  ON cramly_max_access_codes (account, access_until DESC)
  WHERE revoked_at IS NULL AND account IS NOT NULL;
