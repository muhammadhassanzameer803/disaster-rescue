const { test } = require('node:test');
const assert = require('node:assert/strict');
const { admin, citizen, rescue, volunteer, newRequest, PNG } = require('./support/app');

test('mission lifecycle: assign, block double booking, cancel, reassign, resolve', async () => {
  const [a, c, r, vol] = await Promise.all([admin(), citizen(), rescue(), volunteer()]);
  const { id: requestId } = (await c('POST', '/api/requests', newRequest())).body;
  const teams = async () => (await a('GET', '/api/teams')).body;
  const alpha = (await teams()).find((t) => t.name === 'Alpha Rescue Unit');
  const echo = (await teams()).find((t) => t.name === 'Echo Relief Team');
  const status = async () => (await c('GET', '/api/requests')).body.find((x) => x.id === requestId).status;

  // Two administrators click at the same moment: exactly one wins.
  const race = await Promise.all([alpha, echo].map((t) => a('POST', '/api/missions', { requestId, teamId: t.id, name: 'Race' })));
  assert.deepEqual(race.map((x) => x.status).sort(), [201, 409]);
  assert.equal(await status(), 'InProgress');
  const active = (await a('GET', '/api/missions')).body.find((m) => m.requestId === requestId && m.status === 'Active');
  assert.equal((await a('PATCH', `/api/missions/${active.id}/cancel`)).status, 200);
  assert.equal(await status(), 'Pending');
  assert.equal((await teams()).find((t) => t.id === active.teamId).status, 'Available');

  assert.equal((await a('POST', '/api/missions', { requestId, teamId: echo.id, name: 'Food drop' })).status, 201);
  assert.equal((await r('PATCH', `/api/requests/${requestId}/resolve`, { note: 'not mine' })).status, 403);
  assert.equal((await vol('PATCH', `/api/requests/${requestId}/resolve`, { note: 'not mine' })).status, 403);
  assert.equal((await a('PATCH', `/api/requests/${requestId}/resolve`, { note: 'Delivered', photo: PNG })).status, 200);
  assert.equal(await status(), 'Resolved');
  assert.equal((await teams()).find((t) => t.id === echo.id).status, 'Available');
  assert.equal((await a('PATCH', `/api/requests/${requestId}/resolve`, { note: 'again' })).status, 409);

  const image = await c('GET', `/api/requests/${requestId}/photo`);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
  assert.ok((await c('GET', '/api/notifications')).body.some((n) => n.title === 'Request resolved'));
});

test('camp alert fires once on crossing 90 percent', async () => {
  const a = await admin();
  const camp = (extra) => ({ name: 'Alert Camp', location: 'x', capacity: 100, occupancy: 50, status: 'Active', ...extra });
  const { id } = (await a('POST', '/api/camps', camp())).body;
  for (const occupancy of [91, 95, 97]) assert.equal((await a('PATCH', `/api/camps/${id}`, camp({ occupancy }))).status, 200);
  assert.equal((await a('GET', '/api/notifications')).body.filter((n) => n.message.startsWith('Alert Camp')).length, 1);
});

test('status changes are audited and report counts are not inflated by joins', async () => {
  const a = await admin();
  const { id } = (await a('POST', '/api/disasters', { title: 'Audit test', type: 'Fire', location: 'x', severity: 'Low' })).body;
  for (let i = 0; i < 3; i += 1) await a('POST', '/api/requests', newRequest({ citizenName: 'x', disasterId: id }));
  await a('PATCH', `/api/disasters/${id}`, { status: 'Contained', severity: 'Low', affectedPeople: 5 });
  const report = (await a('GET', '/api/reports')).body;
  assert.equal(report.incidents.find((d) => d.id === id).totalRequests, 3);
  assert.equal(report.auditLog[0].newStatus, 'Contained');
});

test('supplies can be added, updated and removed', async () => {
  const a = await admin();
  const campId = (await a('GET', '/api/camps')).body[0].id;
  const item = { campId, category: 'Food', item: 'Lentils', quantity: 10, unit: 'kg', lowStock: 20 };
  const { id } = (await a('POST', '/api/supplies', item)).body;
  const find = async () => (await a('GET', '/api/supplies')).body.find((s) => s.id === id);
  assert.equal((await find()).isLow, true);
  await a('PATCH', `/api/supplies/${id}`, { ...item, quantity: 80 });
  assert.equal((await find()).isLow, false);
  assert.equal((await a('DELETE', `/api/supplies/${id}`)).status, 200);
  assert.equal(await find(), undefined);
});
