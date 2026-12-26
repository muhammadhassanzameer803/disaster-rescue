-- Counters for sign-in, sign-up and similar limits. Shared by every running
-- instance. The key is a hash: it is built from addresses and emails.
CREATE TABLE rate_limits (
  key      TEXT PRIMARY KEY,
  hits     INT NOT NULL,
  reset_at TIMESTAMPTZ NOT NULL
);
