/** The Vercel entry point without a database: it must say so, never fall back to demo mode. */
process.env.NODE_ENV = 'production';
process.env.VERCEL = '1';
process.env.DATABASE_URL = '';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

test('production without a database answers 503 instead of losing requests', async (t) => {
  const server = http.createServer(require('../serverless')).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = (path) => fetch(`http://127.0.0.1:${server.address().port}${path}`);
  const api = await get('/api/public');
  assert.equal(api.status, 503);
  assert.match((await api.json()).error, /1122/);
  const page = await get('/login.html');
  assert.equal(page.status, 503);
  assert.match(page.headers.get('content-type'), /text\/plain/);
});
