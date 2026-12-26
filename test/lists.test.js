const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db, anonymous, admin, citizen, rescue, volunteer, newRequest } = require('./support/app');

test('/api/data returns exactly the lists each role may open one by one', async () => {
  const all = ['disasters', 'requests', 'missions', 'teams', 'volunteers', 'camps', 'supplies', 'users', 'notifications', 'reports'];
  assert.equal((await anonymous('GET', '/api/data')).status, 401);
  for (const signIn of [admin, citizen, rescue, volunteer]) {
    const call = await signIn();
    const { body } = await call('GET', '/api/data');
    for (const name of all) {
      const single = await call('GET', `/api/${name}`);
      assert.equal(name in body, single.status === 200, name);
      if (name in body) assert.deepEqual(body[name], single.body, name);
    }
  }
});

test('an old request that is still open is never pushed out by newer closed ones', async () => {
  const a = await admin();
  const { id } = (await a('POST', '/api/requests', newRequest({ citizenName: 'Still waiting' }))).body;
  await db.query(`UPDATE requests SET created_at = NOW() - INTERVAL '90 days' WHERE id = $1`, [id]);
  await db.query(`INSERT INTO requests (citizen_name, request_type, location, priority, description, status)
    SELECT 'Old', 'Food', 'x', 'Low', 'x', 'Cancelled' FROM generate_series(1, 600)`);
  assert.ok((await a('GET', '/api/requests')).body.some((r) => r.id === id));
});

test('a citizen cannot flood the queue, staff can keep logging calls', async () => {
  const [a, c] = [await admin(), await citizen()];
  const send = async (call, extra) => (await call('POST', '/api/requests', newRequest(extra))).status;
  const statuses = [];
  for (let i = 0; i < 11; i += 1) statuses.push(await send(c));
  assert.deepEqual([statuses.filter((s) => s === 201).length, statuses.at(-1)], [10, 429]);
  for (let i = 0; i < 12; i += 1) assert.equal(await send(a, { citizenName: 'Caller' }), 201);
});

test('successful sign-ins do not use up the limit, and counters are shared through the database', async () => {
  for (let i = 0; i < 10; i += 1) await admin();
  assert.equal((await db.query('SELECT 1 FROM rate_limits WHERE hits > 0 AND key NOT LIKE $1', ['%@%'])).length > 0, true);
  const other = require('../app')().listen(0, '127.0.0.1');
  await new Promise((resolve) => other.once('listening', resolve));
  const attempt = async () => (await fetch(`http://127.0.0.1:${other.address().port}/api/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: 'shared@x.pk', password: 'x' })
  })).status;
  try {
    for (let i = 0; i < 8; i += 1) await anonymous('POST', '/api/login', { identifier: 'shared@x.pk', password: 'x' });
    assert.equal(await attempt(), 429, 'a second instance knows about the attempts on the first');
  } finally { other.closeAllConnections(); other.close(); }
});
