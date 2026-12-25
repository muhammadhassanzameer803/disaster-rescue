/** Disasters, emergency requests and missions. */
const express = require('express');
const db = require('../db');
const v = require('../utils/validators');
const { DISASTER_TYPES, DISASTER_STATUS, LEVELS, REQUEST_TYPES } = require('../constants');
const { wrap, allow } = require('../middleware/auth');

const router = express.Router();
const RESPONDERS = ['Admin', 'Rescue Team', 'Volunteer'];

// ─── Disasters ───────────────────────────────────────────────

router.get('/disasters', wrap(async (req, res) => {
  res.json(await db.query(`SELECT id, title, type, location, severity, affected_people, description, status, created_at
    FROM disasters ORDER BY created_at DESC LIMIT 500`));
}));

router.post('/disasters', allow('Admin', 'Rescue Team'), wrap(async ({ body, user }, res) => {
  const [row] = await db.query(
    `INSERT INTO disasters (title, type, location, severity, affected_people, description, reported_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [v.text(body, 'title', 'Title'), v.oneOf(body, 'type', 'Type', DISASTER_TYPES), v.text(body, 'location', 'Location'),
      v.oneOf(body, 'severity', 'Severity', LEVELS), v.integer(body, 'affectedPeople', 'People affected', { fallback: 0 }),
      v.text(body, 'description', 'Description', { max: 2000, required: false }), user.id]);
  res.status(201).json(row);
}));

router.patch('/disasters/:id', allow('Admin'), wrap(async ({ body, params }, res) => {
  const [row] = await db.query(
    `UPDATE disasters SET status = $1, severity = $2, affected_people = $3 WHERE id = $4 RETURNING id`,
    [v.oneOf(body, 'status', 'Status', DISASTER_STATUS), v.oneOf(body, 'severity', 'Severity', LEVELS),
      v.integer(body, 'affectedPeople', 'People affected'), v.id(params.id)]);
  if (!row) throw new v.HttpError(404, 'Incident not found.');
  res.json(row);
}));

// ─── Emergency requests ──────────────────────────────────────

router.get('/requests', wrap(async ({ user }, res) => {
  const own = user.role === 'Citizen';
  res.json(await db.query(
    `SELECT r.id, r.citizen_name, r.contact_phone, r.request_type, r.location, r.priority, r.description, r.status,
            r.created_at, r.resolved_by, r.resolution_note, r.resolved_at, r.resolution_photo IS NOT NULL AS has_photo,
            r.disaster_id, d.title AS disaster_title, m.team_id, t.name AS team_name
     FROM requests r
     LEFT JOIN disasters d ON d.id = r.disaster_id
     LEFT JOIN missions m ON m.request_id = r.id AND m.status = 'Active'
     LEFT JOIN teams t ON t.id = m.team_id
     ${own ? 'WHERE r.user_id = $1' : ''}
     ORDER BY r.created_at DESC LIMIT 500`, own ? [user.id] : []));
}));

router.post('/requests', wrap(async ({ body, user }, res) => {
  // A citizen always files as themselves; staff may log a call for someone else.
  const own = user.role === 'Citizen';
  const disasterId = body.disasterId ? v.id(body.disasterId, 'Incident') : null;
  const [row] = await db.query(
    `INSERT INTO requests (user_id, citizen_name, contact_phone, request_type, location, priority, description, disaster_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [own ? user.id : null, own ? user.fullname : v.text(body, 'citizenName', 'Name', { max: 100 }),
      v.phone(body, 'contactPhone', false) || (own ? user.phone : null),
      v.oneOf(body, 'requestType', 'Type of help', REQUEST_TYPES), v.text(body, 'location', 'Location'),
      v.oneOf(body, 'priority', 'Priority', LEVELS), v.text(body, 'description', 'Description', { max: 2000 }), disasterId]);
  res.status(201).json(row);
}));

router.get('/requests/:id/photo', wrap(async ({ params, user }, res) => {
  const row = await db.one('SELECT user_id, resolution_photo FROM requests WHERE id = $1', [v.id(params.id)]);
  const mayView = row && (user.role !== 'Citizen' || row.userId === user.id);
  const photo = mayView && v.parsePhoto(row.resolutionPhoto);
  if (!photo) throw new v.HttpError(404, 'Photo not found.');
  res.type(photo.type).send(photo.buffer);
}));

/** Closes a request and any mission on it in one transaction. */
async function resolveRequest(requestId, user, note, photo) {
  await db.transaction(async (query) => {
    const [request] = await query('SELECT id, status FROM requests WHERE id = $1 FOR UPDATE', [requestId]);
    if (!request) throw new v.HttpError(404, 'Request not found.');
    if (['Resolved', 'Cancelled'].includes(request.status)) throw new v.HttpError(409, 'This request is already closed.');
    const [mission] = await query(`SELECT id, team_id FROM missions WHERE request_id = $1 AND status = 'Active'`, [requestId]);
    if (mission && user.role !== 'Admin' && mission.teamId !== user.teamId) {
      throw new v.HttpError(403, 'Only the assigned team or an administrator can close this request.');
    }
    if (mission) await query(`UPDATE missions SET status = 'Completed', ended_at = NOW() WHERE id = $1`, [mission.id]);
    await query(`UPDATE requests SET status = 'Resolved', resolved_by = $1, resolution_note = $2,
      resolution_photo = $3, resolved_at = NOW() WHERE id = $4`, [user.fullname, note, photo, requestId]);
  });
}

router.patch('/requests/:id/resolve', allow(...RESPONDERS), wrap(async ({ body, params, user }, res) => {
  await resolveRequest(v.id(params.id), user,
    v.text(body, 'note', 'Closing note', { max: 2000 }), v.photo(body, 'photo'));
  res.json({ ok: true });
}));

router.patch('/requests/:id/cancel', allow('Admin', 'Citizen'), wrap(async ({ params, user }, res) => {
  const [row] = await db.query(
    `UPDATE requests SET status = 'Cancelled' WHERE id = $1 AND status = 'Pending' AND ($2 OR user_id = $3) RETURNING id`,
    [v.id(params.id), user.role === 'Admin', user.id]);
  if (!row) throw new v.HttpError(409, 'Only a request that is still pending can be cancelled.');
  res.json(row);
}));

// ─── Missions ────────────────────────────────────────────────

router.get('/missions', allow('Admin', 'Rescue Team'), wrap(async (req, res) => {
  res.json(await db.query('SELECT * FROM vw_mission_overview ORDER BY started_at DESC LIMIT 500'));
}));

router.post('/missions', allow('Admin'), wrap(async ({ body, user }, res) => {
  const requestId = v.id(body.requestId, 'Request');
  const teamId = v.id(body.teamId, 'Team');
  const name = v.text(body, 'name', 'Mission name', { max: 150 });
  const mission = await db.transaction(async (query) => {
    const [request] = await query('SELECT status FROM requests WHERE id = $1 FOR UPDATE', [requestId]);
    if (!request || request.status !== 'Pending') throw new v.HttpError(409, 'That request is no longer pending.');
    const [team] = await query('SELECT status FROM teams WHERE id = $1 FOR UPDATE', [teamId]);
    if (!team || team.status !== 'Available') throw new v.HttpError(409, 'That team is not available any more.');
    const [row] = await query(
      'INSERT INTO missions (name, request_id, team_id, assigned_by) VALUES ($1,$2,$3,$4) RETURNING id',
      [name, requestId, teamId, user.id]);
    return row;
  });
  res.status(201).json(mission);
}));

router.patch('/missions/:id/cancel', allow('Admin'), wrap(async ({ params }, res) => {
  await db.transaction(async (query) => {
    const [mission] = await query(
      `UPDATE missions SET status = 'Cancelled', ended_at = NOW() WHERE id = $1 AND status = 'Active' RETURNING request_id`,
      [v.id(params.id)]);
    if (!mission) throw new v.HttpError(409, 'Only an active mission can be cancelled.');
    // The person still needs help, so the request goes back to the queue.
    await query(`UPDATE requests SET status = 'Pending' WHERE id = $1`, [mission.requestId]);
  });
  res.json({ ok: true });
}));

module.exports = router;
