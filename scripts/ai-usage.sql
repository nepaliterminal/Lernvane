CREATE TABLE IF NOT EXISTS cramly_ai_usage (
  id uuid PRIMARY KEY,
  account text NOT NULL,
  bucket text NOT NULL CHECK (bucket IN ('quiz', 'tutor', 'writing')),
  started_at timestamptz NOT NULL,
  tokens integer NOT NULL CHECK (tokens >= 0),
  state text NOT NULL CHECK (state IN ('pending', 'success', 'failed'))
);

CREATE INDEX IF NOT EXISTS cramly_ai_usage_started_at
  ON cramly_ai_usage (started_at);
CREATE INDEX IF NOT EXISTS cramly_ai_usage_account_started_at
  ON cramly_ai_usage (account, started_at);
