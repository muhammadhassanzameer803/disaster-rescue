/** Entry point: prepares the database, then starts listening. */
const { execFile } = require('child_process');
const config = require('./config');
const db = require('./db');
const logger = require('./utils/logger');
const createApp = require('./app');

function openBrowser(url) {
  // Fixed command and arguments, no shell involved.
  const [command, args] = {
    win32: ['rundll32', ['url.dll,FileProtocolHandler', url]],
    darwin: ['open', [url]]
  }[process.platform] || ['xdg-open', [url]];
  execFile(command, args, () => {});
}

const listen = (app, port) => new Promise((resolve, reject) => {
  const server = app.listen(port, config.host, () => resolve(server));
  server.once('error', reject);
});

async function start() {
  // A database that is configured but unreachable stops start-up. Falling back to
  // memory would accept emergency requests and then lose them.
  const mode = await db.init();
  const app = createApp();

  let server;
  // In development, step over a busy port. In production the port must be the one asked for.
  const attempts = config.isProduction ? 1 : 10;
  for (let i = 0; !server; i += 1) {
    try {
      server = await listen(app, config.port + i);
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || i + 1 >= attempts) throw error;
      logger.warn(`Port ${config.port + i} is busy, trying ${config.port + i + 1}`);
    }
  }

  const url = `http://localhost:${server.address().port}`;
  logger.info(`Server ready at ${url}`);
  logger.info(mode === 'demo'
    ? 'Demo mode: data is kept in memory and is lost on restart. Set DATABASE_URL to keep it.'
    : 'Connected to PostgreSQL.');
  if (config.openBrowser) openBrowser(url);

  const stop = () => {
    server.close(async () => { await db.close(); process.exit(0); });
    server.closeIdleConnections();
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

start().catch((error) => {
  logger.error('Could not start', { message: error.message, code: error.code });
  if (config.databaseUrl) logger.error('Check DATABASE_URL in .env, or remove it to run in demo mode.');
  process.exit(1);
});
