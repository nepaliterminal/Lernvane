-- One row per account. No audio, lesson URLs or note text are retained.
CREATE TABLE IF NOT EXISTS max_capture_usage (
  account text PRIMARY KEY,
  day date NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 4)
);
