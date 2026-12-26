/** Changes to teams, camps, supplies, users and notifications. Reading them is in lists.js. */
const express = require('express');
const db = require('../db');
const v = require('../utils/validators');
const { TEAM_STATUS_EDITABLE, CAMP_STATUS, SUPPLY_CATEGORIES } = require('../constants');
const { hashPassword, randomCode } = require('../utils/password');
const { wrap, allow } = require('../middleware/auth');

const router = express.Router();

// ─── Teams ───────────────────────────────────────────────────

const teamFields = (body) => [
  v.text(body, 'name', 'Team name', { max: 100 }), v.text(body, 'specialization', 'Specialization', { max: 100 }),
  v.phone(body, 'contact', false), v.integer(body, 'members', 'Members', { min: 1, max: 10000 }),
  v.text(body, 'location', 'Base location', { required: false })
];

router.post('/teams', allow('Admin'), wrap(async ({ body }, res) => {
  const [row] = await db.query(
    'INSERT INTO teams (name, specialization, contact, members, location) VALUES ($1,$2,$3,$4,$5) RETURNING id', teamFields(body));
  res.status(201).json(row);
}));

router.patch('/teams/:id', allow('Admin'), wrap(async ({ body, params }, res) => {
  const id = v.id(params.id);
  const fields = teamFields(body);
  // "Deployed" is set by missions only, so a deployed team keeps its status here.
  const status = body.status === 'Deployed' ? null : v.oneOf(body, 'status', 'Status', TEAM_STATUS_EDITABLE);
  const [row] = await db.query(
    `UPDATE teams SET name = $1, specialization = $2, contact = $3, members = $4, location = $5,
       status = CASE WHEN status = 'Deployed' THEN status ELSE COALESCE($6, status) END
     WHERE id = $7 RETURNING id`, [...fields, status, id]);
  if (!row) throw new v.HttpError(404, 'Team not found.');
  res.json(row);
}));

// ─── Camps and supplies ──────────────────────────────────────

function campFields(body) {
  const capacity = v.integer(body, 'capacity', 'Capacity', { min: 1, max: 1_000_000 });
  const occupancy = v.integer(body, 'occupancy', 'People staying', { fallback: 0 });
  if (occupancy > capacity) throw new v.HttpError(400, 'People staying cannot be more than the capacity.');
  return [v.text(body, 'name', 'Camp name', { max: 150 }), v.text(body, 'location', 'Location'), capacity, occupancy,
    body.disasterId ? v.id(body.disasterId, 'Incident') : null];
}

router.post('/camps', allow('Admin'), wrap(async ({ body }, res) => {
  const [row] = await db.query(
    'INSERT INTO camps (name, location, capacity, occupancy, disaster_id) VALUES ($1,$2,$3,$4,$5) RETURNING id', campFields(body));
  res.status(201).json(row);
}));

router.patch('/camps/:id', allow('Admin'), wrap(async ({ body, params }, res) => {
  const [row] = await db.query(
    `UPDATE camps SET name = $1, location = $2, capacity = $3, occupancy = $4, disaster_id = $5, status = $6
     WHERE id = $7 RETURNING id`, [...campFields(body), v.oneOf(body, 'status', 'Status', CAMP_STATUS), v.id(params.id)]);
  if (!row) throw new v.HttpError(404, 'Camp not found.');
  res.json(row);
}));

const supplyFields = (body) => [
  v.id(body.campId, 'Camp'), v.oneOf(body, 'category', 'Category', SUPPLY_CATEGORIES),
  v.text(body, 'item', 'Item', { max: 100 }), v.integer(body, 'quantity', 'Quantity'),
  v.text(body, 'unit', 'Unit', { max: 30 }), v.integer(body, 'lowStock', 'Low-stock level', { fallback: 50 })
];

router.post('/supplies', allow('Admin'), wrap(async ({ body }, res) => {
  const [row] = await db.query(
    'INSERT INTO supplies (camp_id, category, item, quantity, unit, low_stock) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', supplyFields(body));
  res.status(201).json(row);
}));

router.patch('/supplies/:id', allow('Admin'), wrap(async ({ body, params }, res) => {
  const [row] = await db.query(
    `UPDATE supplies SET camp_id = $1, category = $2, item = $3, quantity = $4, unit = $5, low_stock = $6, updated_at = NOW()
     WHERE id = $7 RETURNING id`, [...supplyFields(body), v.id(params.id)]);
  if (!row) throw new v.HttpError(404, 'Item not found.');
  res.json(row);
}));

router.delete('/supplies/:id', allow('Admin'), wrap(async ({ params }, res) => {
  const [row] = await db.query('DELETE FROM supplies WHERE id = $1 RETURNING id', [v.id(params.id)]);
  if (!row) throw new v.HttpError(404, 'Item not found.');
  res.json(row);
}));

// ─── Users ───────────────────────────────────────────────────

router.patch('/users/:id/status', allow('Admin'), wrap(async ({ body, params, user }, res) => {
  const id = v.id(params.id);
  const status = v.oneOf(body, 'status', 'Status', ['Active', 'Suspended']);
  if (id === user.id) throw new v.HttpError(400, 'You cannot change your own account status.');
  await db.transaction(async (query) => {
    const [target] = await query('UPDATE users SET status = $1 WHERE id = $2 RETURNING role, team_id, team_name, specialization, phone', [status, id]);
    if (!target) throw new v.HttpError(404, 'User not found.');
    if (status === 'Suspended') await query('DELETE FROM sessions WHERE user_id = $1', [id]);
    if (status === 'Active' && target.role === 'Rescue Team' && !target.teamId && target.teamName) {
      // Join the team they named, creating it when it is new.
      await query(`INSERT INTO teams (name, specialization, contact) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [target.teamName, target.specialization || 'General', target.phone]);
      await query('UPDATE users SET team_id = (SELECT id FROM teams WHERE LOWER(name) = LOWER($1)) WHERE id = $2', [target.teamName, id]);
    }
  });
  res.json({ ok: true });
}));

/** Replaces "forgot password": the admin passes the temporary password on in person or by phone. */
router.post('/users/:id/reset-password', allow('Admin'), wrap(async ({ params, user }, res) => {
  const id = v.id(params.id);
  if (id === user.id) throw new v.HttpError(400, 'Change your own password from Settings.');
  const temporaryPassword = randomCode(12);
  const [row] = await db.query('UPDATE users SET password = $1 WHERE id = $2 RETURNING id', [await hashPassword(temporaryPassword), id]);
  if (!row) throw new v.HttpError(404, 'User not found.');
  await db.query('DELETE FROM sessions WHERE user_id = $1', [id]);
  res.json({ temporaryPassword });
}));

// ─── Notifications ───────────────────────────────────────────

router.post('/notifications/read', wrap(async ({ user }, res) => {
  await db.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND NOT is_read', [user.id]);
  res.json({ ok: true });
}));

module.exports = router;
