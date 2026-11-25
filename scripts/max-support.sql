-- One current support conversation per member. A new request replaces only an answered one.
CREATE TABLE IF NOT EXISTS cramly_max_support (
  account text PRIMARY KEY,
  id uuid NOT NULL UNIQUE,
  message text NOT NULL CHECK (length(message) BETWEEN 1 AND 1000),
  reply text CHECK (length(reply) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
