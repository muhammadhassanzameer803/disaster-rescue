/**
 * Database access.
 *
 * With DATABASE_URL set this talks to PostgreSQL (Neon or any other server).
 * Without it, it runs PGlite: real PostgreSQL inside the Node process, kept in
 * memory. Both use the same SQL, triggers and views, so there is one code path.
 */
const fs = require('fs');
const path = require('path');
const config = require('../config');
const logger = require('../utils/logger');

let driver = null;

const toCamel = (key) => key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const mapRow = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [toCamel(k), v]));
const mapper = (run) => async (sql, params = []) => (await run(sql, params)).rows.map(mapRow);

async function createPostgres() {
  const { Pool } = require('pg');
  const url = new URL(config.databaseUrl);
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  // The TLS policy is decided here, not by the URL: certificates are always checked.
  url.searchParams.delete('sslmode');
  const ssl = config.databaseSsl === 'disable' || (isLocal && config.databaseSsl !== 'require')
    ? false : { rejectUnauthorized: true };
  const pool = new Pool({
    connectionString: url.toString(), ssl,
    // Each Vercel instance has its own pool, so it keeps few connections and drops them soon.
    max: config.onVercel ? 5 : 10, idleTimeoutMillis: config.onVercel ? 5_000 : 30_000,
    // query_timeout is kept by this client. statement_timeout would be sent while connecting,
    // and connection poolers (PgBouncer, Neon's "-pooler" address) can refuse that.
    connectionTimeoutMillis: 15_000, query_timeout: 15_000
  });
  // Without this handler a dropped idle connection would crash the process.
  pool.on('error', (error) => logger.warn('Idle database connection lost', { message: error.message }));

  return {
    mode: 'postgres',
    query: mapper((sql, params) => pool.query(sql, params)),
    async transaction(work) {
      const client = await pool.connect();
      let broken;
      try {
        await client.query('BEGIN');
        const result = await work(mapper((sql, params) => client.query(sql, params)), (sql) => client.query(sql));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError) => { broken = rollbackError; });
        throw error;
      } finally {
        client.release(broken);
      }
    },
    close: () => pool.end()
  };
}

async function createEmbedded() {
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = await PGlite.create();
  return {
    mode: 'demo',
    query: mapper((sql, params) => lite.query(sql, params)),
    transaction: (work) => lite.transaction((tx) => work(
      mapper((sql, params) => tx.query(sql, params)), (sql) => tx.exec(sql))),
    close: () => lite.close()
  };
}

async function migrate() {
  const dir = path.join(__dirname, 'migrations');
  await driver.transaction(async (query, exec) => {
    // Serialises start-up when several instances boot together.
    await query('SELECT pg_advisory_xact_lock(727274)');
    await exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    const applied = new Set((await query('SELECT name FROM schema_migrations')).map((row) => row.name));
    for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
      if (applied.has(file)) continue;
      await exec(fs.readFileSync(path.join(dir, file), 'utf8'));
      await query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      logger.info(`Applied migration ${file}`);
    }
  });
}

async function init() {
  // Demo mode forgets everything on restart, so a live site must never fall into it.
  if (config.isProduction && !config.databaseUrl) throw new Error('DATABASE_URL is required in production.');
  driver = config.databaseUrl ? await createPostgres() : await createEmbedded();
  try {
    await migrate();
    await require('./seed')(module.exports);
  } catch (error) {
    await module.exports.close().catch(() => {});
    throw error;
  }
  return driver.mode;
}

module.exports = {
  init,
  query: (sql, params) => driver.query(sql, params),
  one: async (sql, params) => (await driver.query(sql, params))[0] || null,
  /** Runs work(query) atomically: any throw rolls everything back. */
  transaction: (work) => driver.transaction(work),
  mode: () => driver && driver.mode,
  close: async () => { const old = driver; driver = null; if (old) await old.close(); }
};
