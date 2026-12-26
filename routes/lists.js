/**
 * Everything the app reads, with the roles that may read it.
 * Each list has its own address (/api/teams), and /api/data returns all the
 * signed-in person may see, so an open dashboard needs one call per refresh.
 */
const express = require('express');
const db = require('../db');
const { ROLES } = require('../constants');
const { wrap, allow } = require('../middleware/auth');

// Open cases come first in the limited lists, so a long history can never push one out of sight.
const LISTS = {
  disasters: [ROLES, () => db.query(`SELECT id, title, type, location, severity, affected_people, description, status, created_at
    FROM disasters ORDER BY (status <> 'Resolved') DESC, created_at DESC LIMIT 500`)],

  requests: [ROLES, (user) => {
    const own = user.role === 'Citizen';
    return db.query(
      `SELECT r.id, r.citizen_name, r.contact_phone, r.request_type, r.location, r.priority, r.description, r.status,
              r.created_at, r.resolved_by, r.resolution_note, r.resolved_at, r.resolution_photo IS NOT NULL AS has_photo,
              r.disaster_id, d.title AS disaster_title, m.team_id, t.name AS team_name
       FROM requests r
       LEFT JOIN disasters d ON d.id = r.disaster_id
       LEFT JOIN missions m ON m.request_id = r.id AND m.status = 'Active'
       LEFT JOIN teams t ON t.id = m.team_id
       ${own ? 'WHERE r.user_id = $1' : ''}
       ORDER BY (r.status IN ('Pending', 'InProgress')) DESC, r.created_at DESC LIMIT 500`, own ? [user.id] : []);
  }],

  missions: [['Admin', 'Rescue Team'], () => db.query(
    `SELECT * FROM vw_mission_overview ORDER BY (status = 'Active') DESC, started_at DESC LIMIT 500`)],

  teams: [['Admin', 'Rescue Team'], () => db.query(`SELECT t.*, m.name AS mission_name,
      (SELECT STRING_AGG(u.fullname, ', ' ORDER BY u.fullname) FROM users u WHERE u.team_id = t.id AND u.status = 'Active') AS accounts
    FROM teams t LEFT JOIN missions m ON m.team_id = t.id AND m.status = 'Active' ORDER BY t.name`)],

  volunteers: [['Admin', 'Rescue Team', 'Volunteer'], (user) => db.query(
    `SELECT id, fullname, skills, organization, city, availability ${user.role === 'Volunteer' ? '' : ', phone, email'}
     FROM users WHERE role = 'Volunteer' AND status = 'Active' ORDER BY availability, fullname`)],

  camps: [ROLES, () => db.query('SELECT * FROM vw_camp_status ORDER BY status, occupancy_percent DESC, name')],

  supplies: [['Admin', 'Rescue Team', 'Volunteer'], () => db.query(`SELECT s.*, c.name AS camp_name, s.quantity <= s.low_stock AS is_low
    FROM supplies s JOIN camps c ON c.id = s.camp_id ORDER BY is_low DESC, c.name, s.category, s.item`)],

  users: [['Admin'], () => db.query(`SELECT id, fullname, email, phone, role, login_id, status, city, team_name, specialization,
      organization, skills, created_at
    FROM users ORDER BY (status = 'Pending') DESC, created_at DESC, id LIMIT 1000`)],

  notifications: [ROLES, (user) => db.query(`SELECT id, title, message, type, is_read, created_at FROM notifications
    WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 30`, [user.id])],

  reports: [['Admin'], async () => {
    const [totals, incidents, byType, auditLog] = await Promise.all([
      db.one(`SELECT
        (SELECT COUNT(*)::int FROM disasters) AS disasters,
        (SELECT COALESCE(SUM(affected_people), 0)::int FROM disasters) AS affected,
        (SELECT COUNT(*)::int FROM requests) AS requests,
        (SELECT COUNT(*)::int FROM requests WHERE status = 'Resolved') AS resolved,
        (SELECT COUNT(*)::int FROM missions WHERE status = 'Completed') AS missions_completed,
        (SELECT ROUND(AVG(EXTRACT(EPOCH FROM resolved_at - created_at)) / 60)::int FROM requests WHERE status = 'Resolved') AS average_minutes`),
      db.query('SELECT * FROM vw_disaster_summary ORDER BY affected_people DESC LIMIT 500'),
      db.query('SELECT request_type AS label, COUNT(*)::int AS value FROM requests GROUP BY request_type ORDER BY value DESC, label'),
      db.query(`SELECT a.id, d.title, a.old_status, a.new_status, a.changed_at FROM disaster_audit_log a
        JOIN disasters d ON d.id = a.disaster_id ORDER BY a.changed_at DESC, a.id DESC LIMIT 10`)
    ]);
    return { totals, incidents, byType, auditLog };
  }]
};

const router = express.Router();

for (const [name, [roles, load]] of Object.entries(LISTS)) {
  router.get(`/${name}`, allow(...roles), wrap(async (req, res) => res.json(await load(req.user))));
}

router.get('/data', wrap(async ({ user }, res) => {
  const visible = Object.entries(LISTS).filter(([, [roles]]) => roles.includes(user.role));
  res.json(Object.fromEntries(await Promise.all(visible.map(async ([name, [, load]]) => [name, await load(user)]))));
}));

module.exports = router;
