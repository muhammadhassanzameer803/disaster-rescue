/** Start-up data: secures legacy accounts, creates the first admin, optionally adds demo content. */
const config = require('../config');
const logger = require('../utils/logger');
const { hashPassword, verifyPassword, generateLoginId } = require('../utils/password');

const DEMO_ACCOUNTS = [
  { fullname: 'Ahmed Hassan', email: 'admin@rescue.pk', password: 'admin123', role: 'Admin', loginId: 'ADM-SEED001', phone: '03001234567' },
  { fullname: 'Sara Malik', email: 'sara@citizen.pk', password: 'user123', role: 'Citizen', loginId: 'CTZ-SEED001', phone: '03112223344', city: 'Sukkur' },
  { fullname: 'Usman Khan', email: 'usman@rescue.pk', password: 'rescue123', role: 'Rescue Team', loginId: 'RSC-SEED001', phone: '03001234567', teamName: 'Alpha Rescue Unit', specialization: 'Flood & Water Rescue' },
  { fullname: 'Zara Ahmed', email: 'zara@volunteer.pk', password: 'vol123', role: 'Volunteer', loginId: 'VOL-SEED001', phone: '03451234567', city: 'Karachi', skills: 'First Aid, Logistics', organization: 'Red Crescent' }
];

/** True when an account still uses the password printed in this project's README. */
const usesDemoPassword = (email, password) =>
  DEMO_ACCOUNTS.some((account) => account.email === email && account.password === password);

const insertUser = (db, u, hash) => db.query(
  `INSERT INTO users (fullname, email, password, role, login_id, phone, city, team_name, specialization, skills, organization)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING`,
  [u.fullname, u.email, hash, u.role, u.loginId, u.phone || null, u.city || null, u.teamName || null,
    u.specialization || null, u.skills || null, u.organization || null]);

async function secureLegacyAccounts(db) {
  const plain = await db.query(`SELECT id, password FROM users WHERE password NOT LIKE 'scrypt$%'`);
  for (const user of plain) {
    await db.query('UPDATE users SET password = $1 WHERE id = $2', [await hashPassword(user.password), user.id]);
  }
  if (plain.length) logger.info(`Hashed ${plain.length} plaintext password(s) left by version 1`);

  for (const user of await db.query('SELECT id, role FROM users WHERE login_id IS NULL')) {
    await db.query('UPDATE users SET login_id = $1 WHERE id = $2', [generateLoginId(user.role), user.id]);
  }
}

async function ensureAdmin(db) {
  const { adminEmail, adminPassword } = config;
  if (adminEmail && adminPassword) {
    if (adminPassword.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters.');
    const existing = await db.one('SELECT id, role, password FROM users WHERE email = $1', [adminEmail]);
    if (!existing) {
      await insertUser(db, { fullname: 'Administrator', email: adminEmail, role: 'Admin', loginId: generateLoginId('Admin') },
        await hashPassword(adminPassword));
      logger.info('Created the administrator from ADMIN_EMAIL');
    } else if (existing.role === 'Admin') {
      // Replace a published demo password, but never overwrite one the admin chose.
      const demo = DEMO_ACCOUNTS.find((account) => account.email === adminEmail);
      if (demo && await verifyPassword(demo.password, existing.password)) {
        await db.query('UPDATE users SET password = $1 WHERE id = $2', [await hashPassword(adminPassword), existing.id]);
        logger.info('Replaced the default administrator password');
      }
    } else {
      logger.warn('ADMIN_EMAIL belongs to a non-admin account; no administrator was created');
    }
  }
  if (!config.seedDemo && !(await db.one(`SELECT 1 FROM users WHERE role = 'Admin' AND status = 'Active'`))) {
    logger.warn('There is no administrator. Set ADMIN_EMAIL and ADMIN_PASSWORD in .env and restart.');
  }
}

async function seedDemo(db) {
  for (const account of DEMO_ACCOUNTS) {
    if (!(await db.one('SELECT 1 FROM users WHERE email = $1', [account.email]))) {
      await insertUser(db, account, await hashPassword(account.password));
    }
  }
  const empty = async (table) => (await db.one(`SELECT COUNT(*)::int AS n FROM ${table}`)).n === 0;

  if (await empty('teams')) {
    await db.query(`INSERT INTO teams (name, specialization, contact, members, location) VALUES
      ('Alpha Rescue Unit', 'Flood & Water Rescue', '03001110001', 12, 'Sukkur, Sindh'),
      ('Bravo Medical Team', 'Medical & First Aid', '03001110002', 8, 'Islamabad'),
      ('Charlie Fire Squad', 'Fire Fighting', '03001110003', 15, 'Karachi'),
      ('Delta Search Team', 'Search & Rescue', '03001110004', 10, 'Swat, KPK'),
      ('Echo Relief Team', 'General Relief', '03001110005', 6, 'Lahore')`);
    await db.query(`UPDATE users u SET team_id = t.id FROM teams t
      WHERE u.role = 'Rescue Team' AND u.team_id IS NULL AND LOWER(u.team_name) = LOWER(t.name)`);
  }
  if (await empty('disasters')) {
    await db.query(`INSERT INTO disasters (title, type, location, severity, affected_people, description, status, created_at) VALUES
      ('Sindh River Flooding', 'Flood', 'Sukkur, Sindh', 'Critical', 15000, 'Heavy monsoon flooding has cut off villages along the river.', 'Active', NOW() - INTERVAL '2 days'),
      ('KPK Flash Floods', 'Flood', 'Swat, KPK', 'Critical', 12000, 'Flash floods in several districts after heavy rainfall.', 'Active', NOW() - INTERVAL '1 day'),
      ('Balochistan Earthquake', 'Earthquake', 'Quetta, Balochistan', 'High', 8000, 'Magnitude 6.2 earthquake in northern Balochistan.', 'Contained', NOW() - INTERVAL '9 days'),
      ('Karachi Factory Fire', 'Fire', 'SITE Area, Karachi', 'High', 500, 'Chemical factory fire spread towards a residential block.', 'Resolved', NOW() - INTERVAL '14 days'),
      ('Chitral Landslide', 'Landslide', 'Chitral, KPK', 'Medium', 200, 'Main road blocked and houses damaged.', 'Active', NOW() - INTERVAL '4 days')`);
  }
  if (await empty('camps')) {
    await db.query(`INSERT INTO camps (name, location, capacity, occupancy, disaster_id)
      SELECT v.name, v.location, v.capacity, v.occupancy, (SELECT id FROM disasters WHERE title = v.disaster ORDER BY id LIMIT 1)
      FROM (VALUES
        ('Sukkur Relief Camp A', 'Sukkur Sports Ground, Sindh', 500, 423, 'Sindh River Flooding'),
        ('Sukkur Relief Camp B', 'Sukkur School Ground, Sindh', 300, 298, 'Sindh River Flooding'),
        ('Ziarat Earthquake Camp', 'Ziarat Town Hall, Balochistan', 200, 145, 'Balochistan Earthquake'),
        ('Swat Flood Camp', 'Mingora Cricket Ground, KPK', 400, 180, 'KPK Flash Floods')
      ) AS v(name, location, capacity, occupancy, disaster)`);
    await db.query(`INSERT INTO supplies (camp_id, category, item, quantity, unit)
      SELECT c.id, v.category, v.item, v.quantity, v.unit FROM (VALUES
        ('Sukkur Relief Camp A', 'Food', 'Rice', 500, 'kg'),
        ('Sukkur Relief Camp A', 'Water', 'Mineral water', 2000, 'litres'),
        ('Sukkur Relief Camp A', 'Medicine', 'ORS packets', 1000, 'units'),
        ('Sukkur Relief Camp B', 'Food', 'Canned food', 200, 'boxes'),
        ('Sukkur Relief Camp B', 'Clothing', 'Blankets', 300, 'units'),
        ('Ziarat Earthquake Camp', 'Medicine', 'First aid kits', 35, 'units'),
        ('Ziarat Earthquake Camp', 'Food', 'Ready meal packs', 400, 'units'),
        ('Swat Flood Camp', 'Water', 'Purification tablets', 1500, 'units')
      ) AS v(camp, category, item, quantity, unit) JOIN camps c ON c.name = v.camp`);
  }
  if (await empty('requests')) {
    await db.query(`INSERT INTO requests (user_id, citizen_name, contact_phone, request_type, location, priority, description, disaster_id, created_at)
      SELECT (SELECT id FROM users WHERE email = v.email), v.name, v.phone, v.type, v.location, v.priority, v.description,
             (SELECT id FROM disasters WHERE title = v.disaster ORDER BY id LIMIT 1), NOW() - v.age::interval
      FROM (VALUES
        ('sara@citizen.pk', 'Sara Malik', '03112223344', 'Rescue', 'Street 5, Sukkur', 'Critical', 'Family of five stranded on a rooftop, water still rising.', 'Sindh River Flooding', '35 minutes'),
        (NULL, 'Ali Raza', '03211234567', 'Medical', 'Khanpur village, Sindh', 'High', 'Elderly man with a heart condition needs medicine.', 'Sindh River Flooding', '3 hours'),
        (NULL, 'Hina Qureshi', '03711234567', 'Food', 'Kalam, Swat', 'High', 'Around 50 people cut off from food supplies.', 'KPK Flash Floods', '7 hours'),
        (NULL, 'Bilal Shah', '03611234567', 'Shelter', 'Upper Chitral', 'Medium', 'House damaged by the landslide, three families need shelter.', 'Chitral Landslide', '1 day')
      ) AS v(email, name, phone, type, location, priority, description, disaster, age)`);
    await db.query(`INSERT INTO missions (name, request_id, team_id, assigned_by)
      SELECT 'Medical aid, Khanpur', r.id, t.id, u.id FROM requests r, teams t, users u
      WHERE r.citizen_name = 'Ali Raza' AND t.name = 'Bravo Medical Team' AND t.status = 'Available' AND u.email = 'admin@rescue.pk'
      LIMIT 1`);
  }
}

module.exports = async function seed(db) {
  await secureLegacyAccounts(db);
  await ensureAdmin(db);
  if (config.seedDemo) await seedDemo(db);
};
module.exports.DEMO_ACCOUNTS = DEMO_ACCOUNTS;
module.exports.usesDemoPassword = usesDemoPassword;
