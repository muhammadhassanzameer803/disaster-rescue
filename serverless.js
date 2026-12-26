/** Entry point on Vercel, which calls a function per request instead of keeping a server running. */
const db = require('./db');
const logger = require('./utils/logger');
const createApp = require('./app');

let ready = null;

module.exports = async (req, res) => {
  let app;
  try {
    // The first request prepares the database; those arriving meanwhile wait for the same promise.
    ready ??= db.init().then(createApp);
    app = await ready;
  } catch (error) {
    ready = null; // try again on the next request
    logger.error('Could not start', { message: error.message, code: error.code });
    const message = 'The service is not available right now. In danger, call Rescue 1122.';
    const isApi = req.url.startsWith('/api/');
    res.writeHead(503, { 'Content-Type': isApi ? 'application/json' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' });
    res.end(isApi ? JSON.stringify({ error: message }) : message);
    return;
  }
  app(req, res);
};
