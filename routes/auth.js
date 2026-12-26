/** Sign-up, sign-in, sign-out, profile. */
const express = require('express');
const config = require('../config');
const db = require('../db');
const v = require('../utils/validators');
const { SELF_REGISTER_ROLES, AVAILABILITY } = require('../constants');
const { hashPassword, verifyPassword, generateLoginId } = require('../utils/password');
const { DEMO_ACCOUNTS, usesDemoPassword } = require('../db/seed');
const { wrap, startSession, endSession, requireAuth, allow } = require('../middleware/auth');

module.exports = (limits) => {
  const router = express.Router();
  // Compared against when the account is unknown, so timing does not reveal who is registered.
  const dummyHash = hashPassword('no-such-account');

  /** What the sign-in page may show before anyone is authenticated. */
  router.get('/public', wrap(async (req, res) => {
    const stats = await db.one(`SELECT
      (SELECT COUNT(*)::int FROM disasters WHERE status = 'Active') AS active_disasters,
      (SELECT COUNT(*)::int FROM camps WHERE status = 'Active') AS open_camps,
      (SELECT COALESCE(SUM(occupancy), 0)::int FROM camps WHERE status = 'Active') AS people_sheltered`);
    res.json({
      stats,
      signedIn: Boolean(req.user),
      demoAccounts: config.seedDemo
        ? DEMO_ACCOUNTS.map(({ role, email, password }) => ({ role, email, password })) : []
    });
  }));

  router.post('/login', limits.loginByAddress, limits.login, wrap(async (req, res) => {
    const identifier = v.text(req.body, 'identifier', 'Email or Member ID', { max: 254 });
    const { password } = req.body;
    if (typeof password !== 'string' || !password || password.length > 128) {
      throw new v.HttpError(400, 'Enter your password.');
    }
    const user = await db.one(
      `SELECT id, email, password, role, status FROM users
       WHERE email = LOWER($1) OR login_id = UPPER($1) LIMIT 1`, [identifier]);
    const valid = await verifyPassword(password, user ? user.password : await dummyHash);
    if (!user || !valid) throw new v.HttpError(401, 'Wrong email, Member ID or password.');

    if (!config.seedDemo && usesDemoPassword(user.email, password)) {
      throw new v.HttpError(403, 'This account still has the public demo password, so sign-in is blocked. See "First administrator" in the README.');
    }
    if (user.status === 'Pending') throw new v.HttpError(403, 'Your account is waiting for an administrator to approve it.');
    if (user.status === 'Suspended') throw new v.HttpError(403, 'This account is suspended. Contact an administrator.');

    // Drop the previous session; startSession replaces its cookie.
    if (req.sessionHash) await db.query('DELETE FROM sessions WHERE token_hash = $1', [req.sessionHash]);
    await Promise.all([limits.loginByAddress.forgive(req), limits.login.forgive(req)]);
    await startSession(res, user.id, req.body.remember === true);
    res.json({ role: user.role });
  }));

  router.post('/register', limits.register, wrap(async (req, res) => {
    const { body } = req;
    const role = v.oneOf(body, 'role', 'Role', SELF_REGISTER_ROLES);
    const only = (name, field, label, max) => (role === name ? v.text(body, field, label, { max }) : null);
    const user = {
      fullname: v.text(body, 'fullname', 'Full name', { min: 2, max: 100 }),
      email: v.email(body),
      password: v.newPassword(body),
      phone: v.phone(body),
      city: only('Citizen', 'city', 'City', 100),
      organization: only('Volunteer', 'organization', 'Organization', 100),
      skills: only('Volunteer', 'skills', 'Skills', 300),
      teamName: only('Rescue Team', 'teamName', 'Team name', 100),
      specialization: only('Rescue Team', 'specialization', 'Specialization', 100)
    };
    // Responders can see citizens' phone numbers and locations, so a person must vet them.
    const status = role === 'Citizen' ? 'Active' : 'Pending';
    if (await db.one('SELECT 1 FROM users WHERE email = $1', [user.email])) {
      throw new v.HttpError(409, 'An account with this email already exists.');
    }
    const loginId = generateLoginId(role);
    await db.query(
      `INSERT INTO users (fullname, email, password, role, login_id, phone, city, organization, skills, team_name, specialization, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [user.fullname, user.email, await hashPassword(user.password), role, loginId, user.phone, user.city,
        user.organization, user.skills, user.teamName, user.specialization, status]);
    if (status === 'Pending') {
      await db.query(`INSERT INTO notifications (user_id, title, message, type)
        SELECT id, 'Account needs approval', $1, 'warning' FROM users WHERE role = 'Admin' AND status = 'Active'`,
      [`${user.fullname} signed up as ${role}.`]);
    }
    res.status(201).json({ loginId, role, status });
  }));

  router.post('/logout', wrap(async (req, res) => {
    await endSession(req, res);
    res.json({ ok: true });
  }));

  router.get('/me', requireAuth, (req, res) => res.json({ ...req.user, mode: db.mode() }));

  router.patch('/me/availability', requireAuth, allow('Volunteer'), wrap(async (req, res) => {
    const availability = v.oneOf(req.body, 'availability', 'Availability', AVAILABILITY);
    await db.query('UPDATE users SET availability = $1 WHERE id = $2', [availability, req.user.id]);
    res.json({ availability });
  }));

  router.post('/me/password', requireAuth, limits.password, wrap(async (req, res) => {
    const next = v.newPassword(req.body, 'newPassword');
    const { password } = await db.one('SELECT password FROM users WHERE id = $1', [req.user.id]);
    const current = req.body.currentPassword;
    if (typeof current !== 'string' || current.length > 128 || !(await verifyPassword(current, password))) {
      throw new v.HttpError(400, 'Your current password is not correct.');
    }
    await db.query('UPDATE users SET password = $1 WHERE id = $2', [await hashPassword(next), req.user.id]);
    // Anyone else signed in with the old password is signed out.
    await db.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [req.user.id, req.sessionHash]);
    await limits.password.forgive(req);
    res.json({ ok: true });
  }));

  return router;
};
