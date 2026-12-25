-- Core tables. Written to be safe on a fresh database AND on a database created
-- by version 1 of this app (users / disasters / requests already present).

CREATE TABLE IF NOT EXISTS users (
  id             SERIAL PRIMARY KEY,
  fullname       TEXT NOT NULL,
  email          TEXT NOT NULL UNIQUE,
  password       TEXT NOT NULL,
  role           TEXT NOT NULL,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS disasters (
  id              SERIAL PRIMARY KEY,
  title           TEXT NOT NULL,
  type            TEXT NOT NULL,
  location        TEXT NOT NULL,
  severity        TEXT NOT NULL,
  affected_people INT DEFAULT 0,
  status          TEXT DEFAULT 'Active',
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS requests (
  id           SERIAL PRIMARY KEY,
  citizen_name TEXT NOT NULL,
  request_type TEXT NOT NULL,
  location     TEXT NOT NULL,
  priority     TEXT NOT NULL,
  description  TEXT NOT NULL,
  status       TEXT DEFAULT 'Pending',
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE teams (
  id             SERIAL PRIMARY KEY,
  name           TEXT NOT NULL,
  specialization TEXT NOT NULL,
  contact        TEXT,
  members        INT  NOT NULL DEFAULT 1 CHECK (members BETWEEN 1 AND 10000),
  location       TEXT,
  status         TEXT NOT NULL DEFAULT 'Available'
                 CHECK (status IN ('Available', 'Deployed', 'Off-Duty')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX teams_name_key ON teams (LOWER(name));

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS team_name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS specialization TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS member_id TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_id TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS cnic TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS skills TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS organization TEXT;
ALTER TABLE users ADD COLUMN team_id INT REFERENCES teams(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'Active'
  CHECK (status IN ('Pending', 'Active', 'Suspended'));
ALTER TABLE users ADD COLUMN availability TEXT NOT NULL DEFAULT 'Available'
  CHECK (availability IN ('Available', 'Busy', 'Off-Duty'));

ALTER TABLE disasters ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE disasters ADD COLUMN reported_by INT REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE requests ADD COLUMN IF NOT EXISTS resolved_by TEXT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS resolution_note TEXT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS resolution_photo TEXT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE requests ADD COLUMN user_id INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE requests ADD COLUMN disaster_id INT REFERENCES disasters(id) ON DELETE SET NULL;
ALTER TABLE requests ADD COLUMN contact_phone TEXT;

-- Version 1 linked requests to people only by name. Link them properly, but only
-- when exactly one citizen has that name.
UPDATE requests r SET user_id = u.id
FROM users u
WHERE u.role = 'Citizen' AND LOWER(u.fullname) = LOWER(r.citizen_name)
  AND (SELECT COUNT(*) FROM users x
       WHERE x.role = 'Citizen' AND LOWER(x.fullname) = LOWER(r.citizen_name)) = 1;

-- NOT VALID: enforced for every new write without rejecting legacy rows.
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('Admin', 'Citizen', 'Rescue Team', 'Volunteer')) NOT VALID;
ALTER TABLE disasters ADD CONSTRAINT disasters_severity_check
  CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')) NOT VALID;
ALTER TABLE disasters ADD CONSTRAINT disasters_status_check
  CHECK (status IN ('Active', 'Contained', 'Resolved')) NOT VALID;
ALTER TABLE disasters ADD CONSTRAINT disasters_affected_check
  CHECK (affected_people >= 0) NOT VALID;
ALTER TABLE requests ADD CONSTRAINT requests_priority_check
  CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')) NOT VALID;
ALTER TABLE requests ADD CONSTRAINT requests_status_check
  CHECK (status IN ('Pending', 'InProgress', 'Resolved', 'Cancelled')) NOT VALID;

CREATE TABLE missions (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  request_id  INT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  team_id     INT NOT NULL REFERENCES teams(id),
  assigned_by INT REFERENCES users(id) ON DELETE SET NULL,
  status      TEXT NOT NULL DEFAULT 'Active'
              CHECK (status IN ('Active', 'Completed', 'Cancelled')),
  started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at    TIMESTAMPTZ
);
-- The database itself guarantees a team or a request is never double-booked.
CREATE UNIQUE INDEX missions_one_active_per_team    ON missions (team_id)    WHERE status = 'Active';
CREATE UNIQUE INDEX missions_one_active_per_request ON missions (request_id) WHERE status = 'Active';

CREATE TABLE camps (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  location    TEXT NOT NULL,
  disaster_id INT REFERENCES disasters(id) ON DELETE SET NULL,
  capacity    INT NOT NULL CHECK (capacity > 0),
  occupancy   INT NOT NULL DEFAULT 0 CHECK (occupancy >= 0),
  status      TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Closed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT camps_occupancy_within_capacity CHECK (occupancy <= capacity)
);
CREATE UNIQUE INDEX camps_name_key ON camps (LOWER(name));

CREATE TABLE supplies (
  id         SERIAL PRIMARY KEY,
  camp_id    INT NOT NULL REFERENCES camps(id) ON DELETE CASCADE,
  category   TEXT NOT NULL CHECK (category IN ('Food', 'Water', 'Medicine', 'Clothing', 'Other')),
  item       TEXT NOT NULL,
  quantity   INT NOT NULL CHECK (quantity >= 0),
  unit       TEXT NOT NULL,
  low_stock  INT NOT NULL DEFAULT 50 CHECK (low_stock >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'alert')),
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE disaster_audit_log (
  id          SERIAL PRIMARY KEY,
  disaster_id INT NOT NULL REFERENCES disasters(id) ON DELETE CASCADE,
  old_status  TEXT,
  new_status  TEXT,
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Only a SHA-256 of the session token is stored, so a leaked table cannot be
-- used to sign in.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX requests_status_idx     ON requests (status, created_at DESC);
CREATE INDEX requests_user_idx       ON requests (user_id);
CREATE INDEX supplies_camp_idx       ON supplies (camp_id);
CREATE INDEX notifications_user_idx  ON notifications (user_id, created_at DESC);
CREATE INDEX sessions_user_idx       ON sessions (user_id);
