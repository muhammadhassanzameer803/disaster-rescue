/** Configuration: the only place that reads environment variables. */
require('dotenv').config({ quiet: true });

const env = process.env;
const flag = (value, fallback) => (value === undefined || value === '' ? fallback : /^(1|true|yes)$/i.test(value));
const isProduction = env.NODE_ENV === 'production';
const databaseUrl = env.DATABASE_URL || null;
// Vercel sets this itself. The app then runs as a function (serverless.js) instead of a server.
const onVercel = Boolean(env.VERCEL);

module.exports = {
  isProduction,
  onVercel,
  port: Number(env.PORT) || 3001,
  // Development is reachable from this computer only; production from the network.
  host: env.HOST || (isProduction ? '0.0.0.0' : '127.0.0.1'),
  openBrowser: flag(env.OPEN_BROWSER, !isProduction),
  // Number of reverse proxies in front of the app (Render, Railway, Nginx = 1).
  trustProxy: Number(env.TRUST_PROXY) || (onVercel ? 1 : 0),
  // Secure cookies need HTTPS. Turn off only for production over plain HTTP.
  secureCookies: flag(env.COOKIE_SECURE, isProduction),

  databaseUrl,
  databaseSsl: (env.DATABASE_SSL || '').toLowerCase(),
  // Demo accounts have publicly known passwords, so a real database must opt in.
  seedDemo: flag(env.SEED_DEMO, !databaseUrl && !isProduction),
  adminEmail: (env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: env.ADMIN_PASSWORD || '',

  sessionHours: 12,
  rememberDays: 7
};
