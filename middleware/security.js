/** HTTP hardening: headers, cross-site request protection, rate limits, error responses. */
const helmet = require('helmet');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const config = require('../config');
const logger = require('../utils/logger');
const DatabaseStore = require('./rate-store');
const { HttpError } = require('../utils/validators');

const headers = [
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      // Everything is served by this app: no CDN, no inline scripts or styles.
      directives: {
        defaultSrc: ["'none'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], fontSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'"], formAction: ["'self'"],
        baseUri: ["'none'"], frameAncestors: ["'none'"],
        ...(config.secureCookies ? { upgradeInsecureRequests: [] } : {})
      }
    },
    strictTransportSecurity: config.secureCookies,
    referrerPolicy: { policy: 'no-referrer' }
  }),
  (req, res, next) => {
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=()');
    next();
  }
];

/** Second layer behind the SameSite cookie: refuse writes that come from another site. */
function sameOriginOnly(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const site = req.get('sec-fetch-site');
  const origin = req.get('origin');
  let allowed = true;
  if (site) allowed = site === 'same-origin' || site === 'none';
  else if (origin) {
    try { allowed = new URL(origin).host === req.get('host'); } catch { allowed = false; }
  }
  if (!allowed) return next(new HttpError(403, 'Cross-site request refused.'));
  const hasBody = req.headers['transfer-encoding'] !== undefined || Number(req.headers['content-length']) > 0;
  if (hasBody && !req.is('application/json')) return next(new HttpError(415, 'Send JSON.'));
  next();
}

const limiter = (minutes, limit, message, extra = {}) => rateLimit({
  windowMs: minutes * 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: message }), ...extra
});

/**
 * Counted in the database, so the limit holds across restarts and across several instances.
 * forgive(req) takes one attempt back; routes call it when the attempt succeeded.
 */
function sharedLimiter(name, minutes, limit, message, keyGenerator, extra = {}) {
  const store = new DatabaseStore(name);
  const middleware = limiter(minutes, limit, message, { store, keyGenerator, ...extra });
  middleware.forgive = (req) => store.decrement(keyGenerator(req));
  return middleware;
}
const byAddress = (req) => ipKeyGenerator(req.ip);
const byUser = (req) => `user:${req.user.id}`;

const createLimits = () => ({
  // Kept in memory: a rough brake on floods, not worth a database write per call.
  api: limiter(1, 300, 'Too many requests. Wait a minute and try again.'),
  // Failed attempts only, counted per address and account.
  login: sharedLimiter('login', 15, 8, 'Too many failed sign-ins. Try again in 15 minutes.',
    (req) => `${byAddress(req)}|${String(req.body.identifier || '').trim().toLowerCase().slice(0, 254)}`),
  // Stops one address from trying a single password against many accounts.
  loginByAddress: sharedLimiter('login-address', 15, 40, 'Too many failed sign-ins. Try again in 15 minutes.', byAddress),
  register: sharedLimiter('register', 60, 20, 'Too many sign-ups from this address. Try again later.', byAddress),
  password: sharedLimiter('password', 15, 8, 'Too many attempts. Try again in 15 minutes.', byUser),
  // One account must not be able to bury real emergencies. Staff log calls for others, so they are exempt.
  newRequest: sharedLimiter('request', 10, 10, 'You have sent many requests in a short time. In danger, call Rescue 1122.', byUser,
    { skip: (req) => req.user.role !== 'Citizen' })
});

// Errors raised by constraints and triggers are translated, never echoed.
const DB_ERRORS = {
  23505: [409, 'That already exists or was just taken by someone else.'],
  23503: [400, 'A linked record no longer exists.'],
  23514: [400, 'One of the values is not allowed.'],
  '22P02': [400, 'One of the values is not valid.']
};

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (DB_ERRORS[err.code]) return res.status(DB_ERRORS[err.code][0]).json({ error: DB_ERRORS[err.code][1] });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large.' });
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'The request could not be read.' });
  logger.error('Unhandled error', { method: req.method, path: req.path, message: err.message, stack: err.stack });
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
}

module.exports = { headers, sameOriginOnly, createLimits, errorHandler };
