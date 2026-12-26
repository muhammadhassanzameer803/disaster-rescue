/** Builds the Express app. Kept apart from server.js so tests can run it without a fixed port. */
const express = require('express');
const path = require('path');
const config = require('./config');
const { HttpError } = require('./utils/validators');
const { loadUser, requireAuth } = require('./middleware/auth');
const { headers, sameOriginOnly, createLimits, errorHandler } = require('./middleware/security');

/** Lets Vercel's network answer for files that are the same for everyone. Every deployment clears it. */
const edgeCache = (res) => { if (config.onVercel) res.setHeader('Vercel-CDN-Cache-Control', 'max-age=31536000'); };

module.exports = function createApp() {
  const app = express();
  const limits = createLimits();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.set('query parser', 'simple');
  app.use(headers);

  // Icons and fonts come from npm packages, so the app works without internet access.
  const assets = { maxAge: '7d', index: false, setHeaders: edgeCache };
  const pkg = (name, dir) => express.static(path.join(path.dirname(require.resolve(`${name}/package.json`)), dir), assets);
  app.use('/vendor/icons', pkg('bootstrap-icons', 'font'));
  app.use('/vendor/dm-sans', pkg('@fontsource-variable/dm-sans', '.'));
  app.use('/vendor/syne', pkg('@fontsource-variable/syne', '.'));
  app.get('/', (req, res) => res.redirect('/login.html'));
  app.use(express.static(path.join(__dirname, 'frontend'), { index: false, setHeaders: edgeCache }));

  const api = express.Router();
  const smallBody = express.json({ limit: '50kb' });
  const photoBody = express.json({ limit: '3mb' });
  api.use((req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  api.use(limits.api, sameOriginOnly, loadUser);
  // Only a signed-in user closing a request may send a large body.
  api.use((req, res, next) => (req.user && /^\/requests\/\d+\/resolve$/.test(req.path) ? photoBody : smallBody)(req, res, next));
  api.use((req, res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) req.body = {};
    next();
  });
  api.use(require('./routes/auth')(limits));
  api.use(requireAuth);
  api.use(require('./routes/lists'));
  api.post('/requests', limits.newRequest);
  api.use(require('./routes/operations'));
  api.use(require('./routes/resources'));
  api.use((req, res, next) => next(new HttpError(404, 'Not found.')));
  app.use('/api', api);

  app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'frontend', '404.html')));
  app.use(errorHandler);
  return app;
};
