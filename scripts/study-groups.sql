-- Apply to the private Cramly database before enabling study groups.
CREATE TABLE IF NOT EXISTS study_groups (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  owner_account text NOT NULL,
  invite text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS study_group_members (
  group_id uuid NOT NULL REFERENCES study_groups ON DELETE CASCADE,
  account text NOT NULL,
  nickname text NOT NULL,
  PRIMARY KEY (group_id, account)
);
CREATE INDEX IF NOT EXISTS study_groups_by_member ON study_group_members (account);
CREATE TABLE IF NOT EXISTS study_group_decks (
  group_id uuid NOT NULL,
  id uuid NOT NULL,
  author text NOT NULL,
  title text NOT NULL,
  cards jsonb NOT NULL,
  questions jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, id),
  FOREIGN KEY (group_id, author) REFERENCES study_group_members ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS study_group_scores (
  group_id uuid NOT NULL,
  deck_id uuid NOT NULL,
  account text NOT NULL,
  correct integer NOT NULL CHECK (correct >= 0),
  PRIMARY KEY (group_id, deck_id, account),
  FOREIGN KEY (group_id, deck_id) REFERENCES study_group_decks ON DELETE CASCADE,
  FOREIGN KEY (group_id, account) REFERENCES study_group_members ON DELETE CASCADE
);
