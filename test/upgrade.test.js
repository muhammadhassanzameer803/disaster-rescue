/** Upgrading a version 1 database: data survives, plaintext passwords do not, demo passwords stop working. */
process.env.DATABASE_URL = '';
process.env.NODE_ENV = 'test';
process.env.SEED_DEMO = 'false';
process.env.ADMIN_EMAIL = 'admin@rescue.pk';
process.env.ADMIN_PASSWORD = 'a-private-admin-pass';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const V1 = `
  CREATE TABLE users (id SERIAL PRIMARY KEY, fullname TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
    role TEXT NOT NULL, phone TEXT, team_name TEXT, specialization TEXT, member_id TEXT UNIQUE, created_at TIMESTAMPTZ DEFAULT NOW(),
    login_id TEXT UNIQUE, cnic TEXT, city TEXT, skills TEXT, organization TEXT);
  CREATE TABLE disasters (id SERIAL PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL, location TEXT NOT NULL, severity TEXT NOT NULL,
    affected_people INT DEFAULT 0, description TEXT, status TEXT DEFAULT 'Active', created_at TIMESTAMPTZ DEFAULT NOW());
  CREATE TABLE requests (id SERIAL PRIMARY KEY, citizen_name TEXT NOT NULL, request_type TEXT NOT NULL, location TEXT NOT NULL,
    priority TEXT NOT NULL, description TEXT NOT NULL, status TEXT DEFAULT 'Pending', created_at TIMESTAMPTZ DEFAULT NOW(),
    resolved_by TEXT, resolution_note TEXT, resolution_photo TEXT, resolved_at TIMESTAMPTZ);
  INSERT INTO users (fullname, email, password, role, login_id) VALUES
    ('Admin User', 'admin@rescue.pk', 'admin123', 'Admin', 'ADM-SEED001'),
    ('Sara Malik', 'sara@citizen.pk', 'user123', 'Citizen', 'CTZ-SEED001'),
    ('Same Name', 'a@x.pk', 'secret-a', 'Citizen', 'CTZ-A'), ('Same Name', 'b@x.pk', 'secret-b', 'Citizen', NULL);
  INSERT INTO requests (citizen_name, request_type, location, priority, description) VALUES
    ('Sara Malik', 'Rescue', 'x', 'High', 'x'), ('Same Name', 'Food', 'x', 'Low', 'x');`;

test('version 1 database upgrades safely', async (t) => {
  // Load the old schema into the embedded database before the migrations run.
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = await PGlite.create();
  await lite.exec(V1);
  t.mock.method(PGlite, 'create', async () => lite);

  const db = require('../db');
  await db.init();
  const server = require('../app')().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); server.close(); await db.close(); });
  const login = async (identifier, password) => (await fetch(`http://127.0.0.1:${server.address().port}/api/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, password })
  })).status;

  const users = await db.query('SELECT * FROM users ORDER BY id');
  assert.equal(users.length, 4);
  assert.ok(users.every((u) => u.password.startsWith('scrypt$') && u.loginId && u.status === 'Active'));
  const requests = await db.query('SELECT citizen_name, user_id FROM requests ORDER BY id');
  assert.equal(requests[0].userId, users[1].id);
  assert.equal(requests[1].userId, null, 'an ambiguous name must not be linked to anyone');

  assert.equal(await login('a@x.pk', 'secret-a'), 200, 'existing users keep their password');
  assert.equal(await login('admin@rescue.pk', 'admin123'), 401, 'the public admin password was replaced');
  assert.equal(await login('admin@rescue.pk', 'a-private-admin-pass'), 200);
  assert.equal(await login('sara@citizen.pk', 'user123'), 403, 'public demo passwords are blocked');
  assert.equal((await db.query('SELECT 1 FROM disasters')).length, 0, 'no demo content is added');
  const files = fs.readdirSync(path.join(__dirname, '../db/migrations')).length;
  assert.equal((await db.query('SELECT 1 FROM schema_migrations')).length, files);
});
