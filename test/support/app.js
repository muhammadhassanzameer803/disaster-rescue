/** Starts the app on a free port with its own embedded PostgreSQL. Each test file gets a separate process. */
process.env.DATABASE_URL = '';
process.env.NODE_ENV = 'test';
process.env.SEED_DEMO = 'true';
process.env.ADMIN_EMAIL = '';

const { before, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../db');
const createApp = require('../../app');

let server;
let base;

before(async () => {
  await db.init();
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.closeAllConnections(); server.close(); await db.close(); });

const client = (cookie = '') => async (method, path, body, headers = {}) => {
  const res = await fetch(base + path, {
    method, redirect: 'manual',
    headers: { ...(cookie && { cookie }), ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
};
const anonymous = client();

async function signIn(identifier, password) {
  const res = await anonymous('POST', '/api/login', { identifier, password });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return client(res.headers.get('set-cookie').split(';')[0]);
}
const admin = () => signIn('admin@rescue.pk', 'admin123');
const citizen = () => signIn('ctz-seed001', 'user123');
const rescue = () => signIn('usman@rescue.pk', 'rescue123');
const volunteer = () => signIn('zara@volunteer.pk', 'vol123');

const newRequest = (extra = {}) => ({ requestType: 'Food', location: 'Test Street', priority: 'High', description: 'Need food', ...extra });
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

module.exports = { db, anonymous, signIn, admin, citizen, rescue, volunteer, newRequest, PNG };
