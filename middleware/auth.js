/** Cookie sessions stored in the database, plus role checks. */
const crypto = require('crypto');
const config = require('../config');
const db = require('../db');
const { HttpError } = require('../utils/validators');

// The __Host- prefix makes browsers refuse the cookie unless it is Secure and host-only.
const COOKIE = config.secureCookies ? '__Host-sid' : 'sid';
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: config.secureCookies, path: '/' };
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

/** Express 4 does not catch rejected promises on its own. */
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

function readCookie(req) {
  const entry = (req.headers.cookie || '').split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));
  return entry ? entry.slice(COOKIE.length + 1) : null;
}

const loadUser = wrap(async (req, res, next) => {
  const token = readCookie(req);
  if (token) {
    req.sessionHash = sha256(token);
    // Role and status are read on every request, so a suspension applies at once.
    req.user = await db.one(
      `SELECT u.id, u.fullname, u.email, u.role, u.login_id, u.phone, u.team_id, u.availability, t.name AS team_name
       FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN teams t ON t.id = u.team_id
       WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.status = 'Active'`, [req.sessionHash]);
  }
  next();
});

async function startSession(res, userId, remember) {
  const token = crypto.randomBytes(32).toString('base64url');
  const lifetime = (remember ? config.rememberDays * 24 : config.sessionHours) * 3600_000;
  await db.query('DELETE FROM sessions WHERE expires_at < NOW()');
  await db.query('DELETE FROM rate_limits WHERE reset_at < NOW()');
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
    [sha256(token), userId, new Date(Date.now() + lifetime).toISOString()]);
  res.cookie(COOKIE, token, remember ? { ...cookieOptions, maxAge: lifetime } : cookieOptions);
}

async function endSession(req, res) {
  if (req.sessionHash) await db.query('DELETE FROM sessions WHERE token_hash = $1', [req.sessionHash]);
  res.clearCookie(COOKIE, cookieOptions);
}

function requireAuth(req, res, next) {
  next(req.user ? undefined : new HttpError(401, 'Please sign in.'));
}

const allow = (...roles) => (req, res, next) =>
  next(roles.includes(req.user.role) ? undefined : new HttpError(403, 'Your role does not allow this action.'));

module.exports = { wrap, loadUser, startSession, endSession, requireAuth, allow };
