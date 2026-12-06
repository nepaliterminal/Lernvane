-- Apply once per environment to share request rate limits across serverless instances.
CREATE TABLE IF NOT EXISTS cramly_rate_limits (
  bucket text PRIMARY KEY,
  count integer NOT NULL CHECK (count >= 0),
  reset_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS cramly_rate_limits_reset_at
  ON cramly_rate_limits (reset_at);
