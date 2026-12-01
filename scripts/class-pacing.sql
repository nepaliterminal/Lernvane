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
