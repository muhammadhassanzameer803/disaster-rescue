-- ─── Views ───────────────────────────────────────────────────

-- Sub-selects rather than two LEFT JOINs: joining requests and missions side by
-- side would multiply the rows and inflate both counts.
CREATE VIEW vw_disaster_summary AS
SELECT d.id, d.title, d.type, d.location, d.severity, d.status, d.affected_people, d.created_at,
  (SELECT COUNT(*)::int FROM requests r WHERE r.disaster_id = d.id) AS total_requests,
  (SELECT COUNT(*)::int FROM requests r WHERE r.disaster_id = d.id AND r.status = 'Resolved') AS resolved_requests,
  (SELECT COUNT(*)::int FROM missions m JOIN requests r ON r.id = m.request_id
    WHERE r.disaster_id = d.id) AS total_missions
FROM disasters d;

CREATE VIEW vw_camp_status AS
SELECT c.*, c.capacity - c.occupancy AS available_space,
       ROUND(c.occupancy * 100.0 / c.capacity)::int AS occupancy_percent,
       d.title AS disaster_title
FROM camps c LEFT JOIN disasters d ON d.id = c.disaster_id;

CREATE VIEW vw_mission_overview AS
SELECT m.*, t.name AS team_name, t.specialization,
       r.request_type, r.location, r.priority, r.citizen_name, r.contact_phone,
       u.fullname AS assigned_by_name
FROM missions m
JOIN teams t    ON t.id = m.team_id
JOIN requests r ON r.id = m.request_id
LEFT JOIN users u ON u.id = m.assigned_by;

-- ─── Triggers ────────────────────────────────────────────────

-- Mission starts: request goes InProgress, team is deployed, people are told.
-- Mission ends:   the team is freed.
CREATE FUNCTION fn_mission_sync() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_team TEXT; v_user INT; v_location TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE teams SET status = 'Deployed' WHERE id = NEW.team_id RETURNING name INTO v_team;
    UPDATE requests SET status = 'InProgress' WHERE id = NEW.request_id
      RETURNING user_id, location INTO v_user, v_location;
    IF v_user IS NOT NULL THEN
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (v_user, 'Help is on the way', v_team || ' has been assigned to your request.', 'success');
    END IF;
    INSERT INTO notifications (user_id, title, message, type)
      SELECT id, 'New mission', NEW.name || ' at ' || v_location, 'alert'
      FROM users WHERE team_id = NEW.team_id AND status = 'Active';
  ELSIF OLD.status = 'Active' AND NEW.status <> 'Active' THEN
    UPDATE teams SET status = 'Available' WHERE id = NEW.team_id AND status = 'Deployed';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_mission_sync AFTER INSERT OR UPDATE OF status ON missions
  FOR EACH ROW EXECUTE FUNCTION fn_mission_sync();

CREATE FUNCTION fn_request_notify() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO notifications (user_id, title, message, type)
      SELECT id, NEW.priority || ' ' || LOWER(NEW.request_type) || ' request',
             NEW.citizen_name || ' needs help at ' || NEW.location,
             CASE WHEN NEW.priority IN ('High', 'Critical') THEN 'alert' ELSE 'info' END
      FROM users WHERE role = 'Admin' AND status = 'Active';
  ELSIF NEW.status = 'Resolved' AND OLD.status <> 'Resolved' AND NEW.user_id IS NOT NULL THEN
    INSERT INTO notifications (user_id, title, message, type)
      VALUES (NEW.user_id, 'Request resolved',
              'Your ' || LOWER(NEW.request_type) || ' request was closed by '
              || COALESCE(NEW.resolved_by, 'the response team') || '.', 'success');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_request_notify AFTER INSERT OR UPDATE OF status ON requests
  FOR EACH ROW EXECUTE FUNCTION fn_request_notify();

-- Fires once when a camp crosses 90 %, not on every later update.
CREATE FUNCTION fn_camp_capacity_alert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.occupancy * 100 >= NEW.capacity * 90 AND OLD.occupancy * 100 < OLD.capacity * 90 THEN
    INSERT INTO notifications (user_id, title, message, type)
      SELECT id, 'Camp almost full',
             NEW.name || ' is at ' || (NEW.occupancy * 100 / NEW.capacity) || '% capacity.', 'warning'
      FROM users WHERE role = 'Admin' AND status = 'Active';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_camp_capacity_alert AFTER UPDATE ON camps
  FOR EACH ROW EXECUTE FUNCTION fn_camp_capacity_alert();

CREATE FUNCTION fn_disaster_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO disaster_audit_log (disaster_id, old_status, new_status)
  VALUES (NEW.id, OLD.status, NEW.status);
  RETURN NEW;
END $$;
CREATE TRIGGER trg_disaster_audit AFTER UPDATE OF status ON disasters
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION fn_disaster_audit();
