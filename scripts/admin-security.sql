CREATE TABLE IF NOT EXISTS cramly_admin_attempts (
  bucket text PRIMARY KEY,
  failures integer NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 5),
  expires_at timestamptz NOT NULL DEFAULT '-infinity'
);

CREATE TABLE IF NOT EXISTS cramly_admin_totp (
  singleton boolean PRIMARY KEY CHECK (singleton),
  last_step bigint NOT NULL
);

CREATE TABLE IF NOT EXISTS cramly_admin_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_email text,
  ip text NOT NULL,
  action text NOT NULL,
  target text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
