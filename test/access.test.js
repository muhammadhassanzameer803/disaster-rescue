const { test } = require('node:test');
const assert = require('node:assert/strict');
const { anonymous, admin, citizen, rescue, volunteer, newRequest } = require('./support/app');

test('every data route refuses anonymous callers', async () => {
  for (const path of ['me', 'disasters', 'requests', 'missions', 'teams', 'volunteers', 'camps', 'supplies', 'users', 'reports', 'notifications']) {
    assert.equal((await anonymous('GET', `/api/${path}`)).status, 401, path);
  }
  assert.equal((await anonymous('POST', '/api/disasters', {})).status, 401);
  assert.equal((await anonymous('PATCH', '/api/requests/1/resolve', { note: 'x' })).status, 401);
});

test('cross-site and non-JSON writes are refused', async () => {
  const call = await admin();
  assert.equal((await call('POST', '/api/notifications/read', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await call('POST', '/api/notifications/read', {}, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('POST', '/api/notifications/read', {}, { 'Content-Type': 'text/plain' })).status, 415);
});

test('security headers are present and server files are not served', async () => {
  const page = await anonymous('GET', '/login.html');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.doesNotMatch(page.headers.get('content-security-policy'), /unsafe/);
  assert.equal(page.headers.get('x-powered-by'), null);
  for (const path of ['/.env', '/server.js', '/..%2f.env', '/db/index.js']) assert.equal((await anonymous('GET', path)).status, 404, path);
});

test('role rules are enforced by the server', async () => {
  const [c, r, vol] = await Promise.all([citizen(), rescue(), volunteer()]);
  for (const path of ['users', 'reports', 'teams', 'missions', 'supplies', 'volunteers']) assert.equal((await c('GET', `/api/${path}`)).status, 403, path);
  assert.equal((await c('POST', '/api/disasters', {})).status, 403);
  assert.equal((await c('PATCH', '/api/requests/1/resolve', { note: 'x' })).status, 403);
  assert.equal((await r('POST', '/api/missions', {})).status, 403);
  assert.equal((await r('GET', '/api/users')).status, 403);
  assert.equal((await vol('POST', '/api/camps', {})).status, 403);
  assert.ok((await vol('GET', '/api/volunteers')).body.every((v) => !('phone' in v) && !('email' in v)));
});

test('citizens only see their own requests and cannot file as someone else', async () => {
  const c = await citizen();
  assert.equal((await c('POST', '/api/requests', newRequest({ citizenName: 'Someone Else' }))).status, 201);
  const { body } = await c('GET', '/api/requests');
  assert.ok(body.length >= 2);
  assert.ok(body.every((r) => r.citizenName === 'Sara Malik'));
  const other = (await (await admin())('GET', '/api/requests')).body.find((r) => r.citizenName === 'Hina Qureshi');
  assert.equal((await c('PATCH', `/api/requests/${other.id}/cancel`)).status, 409);
});

test('photos that are not real images are refused', async () => {
  const a = await admin();
  const { id } = (await a('POST', '/api/requests', newRequest({ citizenName: 'Caller' }))).body;
  const svg = `data:image/svg+xml;base64,${Buffer.from('<svg onload="alert(1)"/>').toString('base64')}`;
  const fake = `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
  const broken = 'data:image/png;base64,AA" onerror="alert(1)';
  for (const photo of [svg, fake, broken, 42]) {
    assert.equal((await a('PATCH', `/api/requests/${id}/resolve`, { note: 'x', photo })).status, 400);
  }
  const huge = `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(2.1 * 1024 * 1024)]).toString('base64')}`;
  assert.equal((await a('PATCH', `/api/requests/${id}/resolve`, { note: 'x', photo: huge })).status, 400);
});

test('bad input gives a readable 400, never a database error', async () => {
  const a = await admin();
  const bad = [
    ['POST', '/api/disasters', { title: {}, type: 'Flood', location: 'x', severity: 'High' }],
    ['POST', '/api/disasters', { title: 'x', type: 'Alien', location: 'x', severity: 'High' }],
    ['POST', '/api/disasters', { title: 'x', type: 'Flood', location: 'x', severity: 'High', affectedPeople: -1 }],
    ['POST', '/api/camps', { name: 'x', location: 'x', capacity: 5, occupancy: 6 }],
    ['PATCH', '/api/users/abc/status', { status: 'Active' }],
    ['PATCH', '/api/users/99999999999/status', { status: 'Active' }],
    ['POST', '/api/requests', newRequest({ citizenName: 'x', disasterId: 999999 })]
  ];
  for (const [method, path, body] of bad) {
    const res = await a(method, path, body);
    assert.equal(res.status, 400, `${path} ${JSON.stringify(res.body)}`);
    assert.doesNotMatch(res.body.error, /constraint|relation|syntax|column/i);
  }
});

test('page scripts are served as written, and a form can never put a password in the address', async () => {
  // Without this file Vercel's build rewrites the browser modules to CommonJS, which browsers cannot run.
  assert.equal(require('../frontend/js/package.json').type, 'module');
  assert.match((await anonymous('GET', '/js/login.js')).body.toString(), /^import /);
  for (const page of ['login', 'register']) {
    assert.match((await anonymous('GET', `/${page}.html`)).body.toString(), /<form[^>]* method="post"/);
  }
});
