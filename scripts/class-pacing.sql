CREATE TABLE IF NOT EXISTS class_pacing (
  id uuid PRIMARY KEY,
  owner_account text NOT NULL,
  invite text NOT NULL UNIQUE,
  name text NOT NULL,
  start_date date NOT NULL,
  units jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS class_pacing_by_owner ON class_pacing (owner_account);
CREATE TABLE IF NOT EXISTS class_pacing_members (
  class_id uuid NOT NULL REFERENCES class_pacing ON DELETE CASCADE,
  account text NOT NULL,
  PRIMARY KEY (class_id, account)
);
CREATE INDEX IF NOT EXISTS class_pacing_by_member ON class_pacing_members (account);

ALTER TABLE class_pacing
  ALTER COLUMN invite DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS invite_expires_at timestamptz;
ALTER TABLE class_pacing_members
  ADD COLUMN IF NOT EXISTS member_id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS class_pacing_member_ids ON class_pacing_members (class_id, member_id);

CREATE TABLE IF NOT EXISTS quiz_battles (
  id uuid PRIMARY KEY,
  class_id uuid NOT NULL REFERENCES class_pacing ON DELETE CASCADE,
  week integer NOT NULL,
  topic text NOT NULL,
  title text NOT NULL,
  questions jsonb NOT NULL,
  UNIQUE (class_id, week, topic)
);
CREATE TABLE IF NOT EXISTS quiz_battle_racers (
  battle_id uuid NOT NULL REFERENCES quiz_battles ON DELETE CASCADE,
  account text NOT NULL,
  racer uuid NOT NULL,
  nickname text NOT NULL,
  started_ms bigint NOT NULL,
  score integer,
  elapsed_ms integer,
  PRIMARY KEY (battle_id, account)
);

CREATE TABLE IF NOT EXISTS usage_counts (
  metric text NOT NULL CHECK (metric IN ('active', 'signups', 'invites')),
  period_start date NOT NULL,
  count bigint NOT NULL CHECK (count >= 0),
  PRIMARY KEY (metric, period_start)
);

INSERT INTO usage_counts (metric, period_start, count)
SELECT 'active', date_trunc('week', now() AT TIME ZONE 'UTC')::date, 0
WHERE NOT EXISTS (SELECT 1 FROM usage_counts)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION count_class_pacing_invite()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO usage_counts (metric, period_start, count)
  VALUES ('invites', date_trunc('week', now() AT TIME ZONE 'UTC')::date, 1)
  ON CONFLICT (metric, period_start) DO UPDATE SET count = usage_counts.count + 1;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS count_class_pacing_invite ON class_pacing_members;
CREATE TRIGGER count_class_pacing_invite
AFTER INSERT ON class_pacing_members
FOR EACH ROW EXECUTE FUNCTION count_class_pacing_invite();

CREATE TABLE IF NOT EXISTS usage_presence (
  tab_id uuid PRIMARY KEY,
  last_seen timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS usage_presence_by_last_seen ON usage_presence (last_seen);

CREATE TABLE IF NOT EXISTS usage_signup_emails (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS usage_signup_emails_by_created_at ON usage_signup_emails (created_at DESC, email);

CREATE TABLE IF NOT EXISTS usage_account_presence (
  account text PRIMARY KEY,
  last_seen timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS usage_account_presence_by_last_seen ON usage_account_presence (last_seen);
