const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db, anonymous, signIn, admin, volunteer } = require('./support/app');

test('passwords are hashed and never returned; session tokens are stored hashed', async () => {
  const users = await db.query('SELECT password FROM users');
  assert.ok(users.every((u) => u.password.startsWith('scrypt$')));
  const res = await (await admin())('GET', '/api/users');
  assert.ok(!JSON.stringify(res.body).includes('scrypt'));
  const login = await anonymous('POST', '/api/login', { identifier: 'admin@rescue.pk', password: 'admin123' });
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.equal(await db.one('SELECT 1 FROM sessions WHERE token_hash = $1', [cookie.split(';')[0].slice(4)]), null);
});

test('wrong password, unknown user and injection attempts all fail the same way', async () => {
  for (const [identifier, password] of [['admin@rescue.pk', 'nope'], ['ghost@x.pk', 'nope'], ["' OR 1=1 --", "' OR 1=1 --"]]) {
    const res = await anonymous('POST', '/api/login', { identifier, password });
    assert.equal(res.status, 401);
    assert.equal(res.body.error, 'Wrong email, Member ID or password.');
  }
});

test('repeated failed sign-ins are rate limited', async () => {
  let last;
  for (let i = 0; i < 9; i += 1) last = await anonymous('POST', '/api/login', { identifier: 'target@x.pk', password: 'x' });
  assert.equal(last.status, 429);
});

test('nobody can register as an administrator', async () => {
  const res = await anonymous('POST', '/api/register', { fullname: 'Eve', email: 'eve@x.pk', password: 'longenough1', phone: '03001234567', role: 'Admin' });
  assert.equal(res.status, 400);
});

test('responders need approval, then join their team; suspension ends the session', async () => {
  const form = { fullname: 'Omar Farooq', email: 'Omar@X.pk', password: 'river-stone-42', phone: '03001234567', role: 'Rescue Team', teamName: 'Foxtrot Unit', specialization: 'Boats' };
  const created = await anonymous('POST', '/api/register', form);
  assert.equal(created.status, 201);
  assert.equal(created.body.status, 'Pending');
  assert.equal((await anonymous('POST', '/api/register', form)).status, 409);
  assert.equal((await anonymous('POST', '/api/login', { identifier: 'omar@x.pk', password: form.password })).status, 403);

  const a = await admin();
  const { id } = (await a('GET', '/api/users')).body.find((u) => u.email === 'omar@x.pk');
  assert.equal((await a('PATCH', `/api/users/${id}/status`, { status: 'Active' })).status, 200);
  const omar = await signIn(created.body.loginId, form.password);
  assert.equal((await omar('GET', '/api/me')).body.teamName, 'Foxtrot Unit');
  await a('PATCH', `/api/users/${id}/status`, { status: 'Suspended' });
  assert.equal((await omar('GET', '/api/me')).status, 401);
});

test('password change needs the current one and signs out other devices; admin reset works', async () => {
  const [one, two] = [await volunteer(), await volunteer()];
  assert.equal((await one('POST', '/api/me/password', { currentPassword: 'wrong', newPassword: 'brand-new-pass' })).status, 400);
  assert.equal((await one('POST', '/api/me/password', { currentPassword: 'vol123', newPassword: 'brand-new-pass' })).status, 200);
  assert.equal((await one('GET', '/api/me')).status, 200);
  assert.equal((await two('GET', '/api/me')).status, 401);
  const a = await admin();
  const { id } = (await a('GET', '/api/users')).body.find((u) => u.email === 'zara@volunteer.pk');
  const { temporaryPassword } = (await a('POST', `/api/users/${id}/reset-password`)).body;
  const again = await signIn('zara@volunteer.pk', temporaryPassword);
  assert.equal((await again('POST', '/api/logout')).status, 200);
  assert.equal((await again('GET', '/api/me')).status, 401);
});
