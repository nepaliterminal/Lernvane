-- Additive migration; run once in each database serving Max cloud history.
CREATE TABLE IF NOT EXISTS max_backups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account text NOT NULL,
  digest text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  workspace jsonb NOT NULL,
  UNIQUE (account, digest)
);
CREATE INDEX IF NOT EXISTS max_backups_capture_page ON max_backups (account, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS max_study_history (
  account text NOT NULL,
  event_key text NOT NULL,
  day text NOT NULL,
  detail jsonb NOT NULL,
  PRIMARY KEY (account, event_key)
);
CREATE INDEX IF NOT EXISTS max_study_history_page ON max_study_history (account, day DESC, event_key DESC);

-- A stale upload cannot recreate a cloud archive after erasure.
CREATE TABLE IF NOT EXISTS max_archive_epochs (
  account text PRIMARY KEY,
  epoch bigint NOT NULL DEFAULT 0
);
