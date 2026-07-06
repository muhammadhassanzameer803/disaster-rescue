const express = require('express');
const path = require('path');
const { Pool } = require('pg');
const { exec } = require('child_process');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const connectionString = process.env.DATABASE_URL || null;
let pool = null;
let dbMode = false;

if (connectionString) {
  pool = new Pool({ connectionString, ssl: { rejectUnauthorized: false } });
  dbMode = true;
}

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'frontend')));

const ROLE_PREFIX = {
  Admin: 'ADM',
  Citizen: 'CTZ',
  Volunteer: 'VOL',
  'Rescue Team': 'RSC'
};

const UI_ROLE_TO_DB = {
  admin: 'Admin',
  citizen: 'Citizen',
  rescue: 'Rescue Team',
  volunteer: 'Volunteer'
};

const generateLoginId = (role) => {
  const prefix = ROLE_PREFIX[role] || 'USR';
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${stamp}${rand}`;
};

const findDemoUser = (identifier, password) => {
  const key = String(identifier || '').trim().toLowerCase();
  return demoUsers.find(user => {
    const emailMatch = user.email.toLowerCase() === key;
    const idMatch = user.loginId && user.loginId.toLowerCase() === key;
    return (emailMatch || idMatch) && user.password === password;
  });
};

const demoUsers = [
  { id: 1, fullname: 'Admin User', email: 'admin@rescue.pk', loginId: 'ADM-SEED001', password: 'admin123', role: 'Admin' },
  { id: 2, fullname: 'Sara Malik', email: 'sara@citizen.pk', loginId: 'CTZ-SEED001', password: 'user123', role: 'Citizen', phone: '03112223344', city: 'Sukkur', cnic: '35201-1234567-1' },
  { id: 3, fullname: 'Usman Khan', email: 'usman@rescue.pk', loginId: 'RSC-SEED001', password: 'rescue123', role: 'Rescue Team', phone: '03001234567', teamName: 'Alpha Rescue Unit', specialization: 'Flood Rescue' },
  { id: 4, fullname: 'Zara Ahmed', email: 'zara@volunteer.pk', loginId: 'VOL-SEED001', password: 'vol123', role: 'Volunteer', phone: '03451234567', city: 'Karachi', skills: 'First Aid, Logistics', organization: 'Red Crescent' }
];

const demoDisasters = [
  {
    id: 1,
    title: 'Sindh River Flooding',
    type: 'Flood',
    location: 'Sukkur, Sindh',
    severity: 'Critical',
    affectedPeople: 15000,
    description: 'Heavy flooding has impacted thousands of residents and surrounding villages.',
    status: 'Active',
    createdAt: new Date().toISOString()
  }
];

const demoRequests = [
  {
    id: 1,
    citizenName: 'Sara Malik',
    requestType: 'Rescue',
    location: 'Street 5, Sukkur',
    priority: 'Critical',
    status: 'Pending',
    description: 'Need boat rescue for family trapped in flood water.',
    createdAt: new Date().toISOString()
  }
];

const createTables = async () => {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      fullname TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      role TEXT NOT NULL,
      phone TEXT,
      team_name TEXT,
      specialization TEXT,
      member_id TEXT UNIQUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS disasters (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      location TEXT NOT NULL,
      severity TEXT NOT NULL,
      affected_people INT DEFAULT 0,
      description TEXT,
      status TEXT DEFAULT 'Active',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS requests (
      id SERIAL PRIMARY KEY,
      citizen_name TEXT NOT NULL,
      request_type TEXT NOT NULL,
      location TEXT NOT NULL,
      priority TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT DEFAULT 'Pending',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query('ALTER TABLE disasters ADD COLUMN IF NOT EXISTS description TEXT');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS team_name TEXT');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS specialization TEXT');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS member_id TEXT UNIQUE');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS resolved_by TEXT');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS resolution_note TEXT');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS resolution_photo TEXT');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS login_id TEXT UNIQUE');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS cnic TEXT');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS city TEXT');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS skills TEXT');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS organization TEXT');

  const { rows: missingIds } = await pool.query('SELECT id, role, member_id FROM users WHERE login_id IS NULL');
  for (const row of missingIds) {
    const loginId = row.member_id || generateLoginId(row.role);
    await pool.query('UPDATE users SET login_id = $1 WHERE id = $2', [loginId, row.id]);
  }
};

const seedData = async () => {
  if (!pool) return;
  const { rows: userCount } = await pool.query('SELECT COUNT(*)::int AS count FROM users');
  if (userCount[0].count === 0) {
    await pool.query(`
      INSERT INTO users (fullname, email, password, role, login_id, phone, city, cnic, team_name, specialization, skills, organization) VALUES
      ('Admin User', 'admin@rescue.pk', 'admin123', 'Admin', 'ADM-SEED001', NULL, NULL, NULL, NULL, NULL, NULL, NULL),
      ('Sara Malik', 'sara@citizen.pk', 'user123', 'Citizen', 'CTZ-SEED001', '03112223344', 'Sukkur', '35201-1234567-1', NULL, NULL, NULL, NULL),
      ('Usman Khan', 'usman@rescue.pk', 'rescue123', 'Rescue Team', 'RSC-SEED001', '03001234567', NULL, NULL, 'Alpha Rescue Unit', 'Flood Rescue', NULL, NULL),
      ('Zara Ahmed', 'zara@volunteer.pk', 'vol123', 'Volunteer', 'VOL-SEED001', '03451234567', 'Karachi', NULL, NULL, NULL, 'First Aid, Logistics', 'Red Crescent');
    `);
  }

  const { rows: disasterCount } = await pool.query('SELECT COUNT(*)::int AS count FROM disasters');
  if (disasterCount[0].count === 0) {
    await pool.query(`
      INSERT INTO disasters (title, type, location, severity, affected_people, description, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, ['Sindh River Flooding', 'Flood', 'Sukkur, Sindh', 'Critical', 15000, 'Heavy flooding has impacted thousands of residents and surrounding villages.', 'Active']);
  }

  const { rows: volunteerCount } = await pool.query(`SELECT COUNT(*)::int AS count FROM users WHERE role = 'Volunteer'`);
  if (volunteerCount[0].count === 0) {
    await pool.query(`
      INSERT INTO users (fullname, email, password, role, login_id, phone, city, skills, organization)
      VALUES ('Zara Ahmed', 'zara@volunteer.pk', 'vol123', 'Volunteer', 'VOL-SEED001', '03451234567', 'Karachi', 'First Aid, Logistics', 'Red Crescent')
      ON CONFLICT (email) DO NOTHING
    `);
  }

  const { rows: loginMissing } = await pool.query(`SELECT COUNT(*)::int AS count FROM users WHERE login_id IS NULL`);
  if (loginMissing[0].count > 0) {
    const { rows: users } = await pool.query('SELECT id, role, member_id FROM users WHERE login_id IS NULL');
    for (const row of users) {
      const loginId = row.member_id || generateLoginId(row.role);
      await pool.query('UPDATE users SET login_id = $1 WHERE id = $2', [loginId, row.id]);
    }
  }

  const { rows: requestCount } = await pool.query('SELECT COUNT(*)::int AS count FROM requests');
  if (requestCount[0].count === 0) {
    await pool.query(`
      INSERT INTO requests (citizen_name, request_type, location, priority, description, status)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, ['Sara Malik', 'Rescue', 'Street 5, Sukkur', 'Critical', 'Need boat rescue for family trapped in flood water.', 'Pending']);
  }
};

const initDatabase = async () => {
  if (!pool) {
    console.log('Running in demo mode; Neon DB is not configured.');
    return;
  }

  try {
    await createTables();
    await seedData();
    console.log('Connected to Neon DB and ensured tables exist.');
  } catch (error) {
    console.warn('Neon DB initialization failed; switching to demo mode.', error.message);
    pool = null;
    dbMode = false;
  }
};

app.get('/api/db-status', async (req, res) => {
  if (!pool) {
    return res.json({ connected: false, error: 'Demo mode - Neon DB is not configured or not reachable.' });
  }

  try {
    const result = await pool.query('SELECT NOW() AS now');
    return res.json({ connected: true, now: result.rows[0].now });
  } catch (error) {
    return res.status(500).json({ connected: false, error: error.message });
  }
});

app.post('/api/login', async (req, res) => {
  const { email, identifier, password, role: uiRole } = req.body;
  const loginKey = String(identifier || email || '').trim();
  const expectedRole = UI_ROLE_TO_DB[uiRole] || null;

  if (!loginKey || !password) {
    return res.status(400).json({ success: false, error: 'Please enter your member ID or email and password.' });
  }
  if (!expectedRole) {
    return res.status(400).json({ success: false, error: 'Please select your role before signing in.' });
  }

  const demoMatch = findDemoUser(loginKey, password);
  if (demoMatch) {
    if (demoMatch.role !== expectedRole) {
      return res.status(403).json({ success: false, error: `This account is registered as ${demoMatch.role}. Select the correct role tile.` });
    }
    return res.json({
      success: true,
      fullname: demoMatch.fullname,
      role: demoMatch.role,
      loginId: demoMatch.loginId,
      email: demoMatch.email,
      redirect: '/dashboard.html'
    });
  }

  if (!pool) {
    return res.status(401).json({ success: false, error: 'Invalid credentials in demo mode. Use seeded IDs like CTZ-SEED001.' });
  }

  try {
    const result = await pool.query(
      `SELECT fullname, role, login_id AS "loginId", email
       FROM users
       WHERE password = $2
         AND (LOWER(email) = LOWER($1) OR UPPER(login_id) = UPPER($1))
       LIMIT 1`,
      [loginKey, password]
    );
    if (result.rowCount > 0) {
      const user = result.rows[0];
      if (user.role !== expectedRole) {
        return res.status(403).json({ success: false, error: `This account is registered as ${user.role}. Select the correct role tile.` });
      }
      return res.json({
        success: true,
        fullname: user.fullname || loginKey,
        role: user.role,
        loginId: user.loginId,
        email: user.email,
        redirect: '/dashboard.html'
      });
    }
  } catch (error) {
    console.warn('DB login query failed:', error.message);
  }

  return res.status(401).json({ success: false, error: 'Invalid member ID, email, or password.' });
});

app.post('/api/register', async (req, res) => {
  const { fullname, email, password, role, phone, teamName, specialization, city, cnic, skills, organization } = req.body;
  if (!fullname || !email || !password || !role) {
    return res.status(400).json({ success: false, error: 'Please provide full name, email, password, and role.' });
  }

  const allowedRoles = ['Citizen', 'Volunteer', 'Rescue Team'];
  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ success: false, error: 'Invalid role selected.' });
  }

  const normalizedEmail = email.toLowerCase().trim();
  if (demoUsers.some(user => user.email === normalizedEmail)) {
    return res.status(409).json({ success: false, error: 'Email address already registered.' });
  }

  if (role === 'Citizen' && (!phone || !city)) {
    return res.status(400).json({ success: false, error: 'Citizen registration requires phone and city.' });
  }
  if (role === 'Volunteer' && (!phone || !skills || !organization)) {
    return res.status(400).json({ success: false, error: 'Volunteer registration requires phone, skills, and organization.' });
  }
  if (role === 'Rescue Team' && (!phone || !teamName || !specialization)) {
    return res.status(400).json({ success: false, error: 'Rescue Team registration requires phone, team name, and specialization.' });
  }

  const loginId = generateLoginId(role);
  const memberId = role === 'Rescue Team' ? loginId : null;

  if (!pool) {
    const newUser = {
      id: demoUsers.length + 1,
      fullname,
      email: normalizedEmail,
      loginId,
      password,
      role,
      phone: phone || null,
      city: city || null,
      cnic: cnic || null,
      skills: skills || null,
      organization: organization || null,
      teamName: teamName || null,
      specialization: specialization || null,
      memberId
    };
    demoUsers.push(newUser);
    return res.json({
      success: true,
      message: 'Account created in demo mode. Save your Member ID before signing in.',
      loginId,
      role,
      redirect: '/login.html'
    });
  }

  try {
    await pool.query(
      `INSERT INTO users (fullname, email, password, role, login_id, phone, team_name, specialization, member_id, city, cnic, skills, organization)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [fullname, normalizedEmail, password, role, loginId, phone || null, teamName || null, specialization || null, memberId, city || null, cnic || null, skills || null, organization || null]
    );
    return res.json({
      success: true,
      message: 'Account saved to Neon database. Use your Member ID to sign in.',
      loginId,
      role,
      redirect: '/login.html'
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ success: false, error: 'Email or member ID already registered.' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/stats', async (req, res) => {
  const countOpen = (items) => items.filter(item => (item.status || '').toLowerCase() !== 'resolved').length;
  const countPending = (items) => items.filter(item => (item.status || '').toLowerCase() === 'pending').length;

  if (!pool) {
    return res.json({
      volunteers: demoUsers.filter(u => u.role === 'Volunteer').length,
      openRequests: countOpen(demoRequests),
      pendingRequests: countPending(demoRequests),
      totalRequests: demoRequests.length,
      disasters: demoDisasters.length
    });
  }

  try {
    const [volunteers, requests, disasters] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS count FROM users WHERE role = 'Volunteer'`),
      pool.query('SELECT status FROM requests'),
      pool.query('SELECT COUNT(*)::int AS count FROM disasters')
    ]);
    const requestRows = requests.rows;
    return res.json({
      volunteers: volunteers.rows[0].count,
      openRequests: countOpen(requestRows),
      pendingRequests: countPending(requestRows),
      totalRequests: requestRows.length,
      disasters: disasters.rows[0].count
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/disasters', async (req, res) => {
  if (!pool) {
    return res.json(demoDisasters);
  }

  try {
    const result = await pool.query('SELECT id, title, type, location, severity, affected_people AS "affectedPeople", description, status, created_at AS "createdAt" FROM disasters ORDER BY created_at DESC');
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/disasters', async (req, res) => {
  const { title, type, location, severity, affectedPeople, description } = req.body;
  if (!title || !type || !location || !severity) {
    return res.status(400).json({ error: 'Please fill all required fields.' });
  }

  if (!pool) {
    const newItem = {
      id: demoDisasters.length + 1,
      title,
      type,
      location,
      severity,
      affectedPeople: Number(affectedPeople) || 0,
      description: description || '',
      status: 'Active',
      createdAt: new Date().toISOString()
    };
    demoDisasters.unshift(newItem);
    return res.json(newItem);
  }

  try {
    const result = await pool.query(
      'INSERT INTO disasters (title, type, location, severity, affected_people, description) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, title, type, location, severity, affected_people AS "affectedPeople", description, status, created_at AS "createdAt"',
      [title, type, location, severity, Number(affectedPeople) || 0, description || '']
    );
    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/requests', async (req, res) => {
  if (!pool) {
    return res.json(demoRequests);
  }

  try {
    const result = await pool.query('SELECT id, citizen_name AS "citizenName", request_type AS "requestType", location, priority, status, description, created_at AS "createdAt", resolved_by AS "resolvedBy", resolution_note AS "resolutionNote", resolution_photo AS "resolutionPhoto", resolved_at AS "resolvedAt" FROM requests ORDER BY created_at DESC');
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.patch('/api/requests/:id/resolve', async (req, res) => {
  const { id } = req.params;
  const { resolvedBy, remarks, witnessPhoto } = req.body;
  if (!resolvedBy) {
    return res.status(400).json({ error: 'Resolver name is required.' });
  }

  if (!pool) {
    const request = demoRequests.find(item => String(item.id) === String(id));
    if (!request) {
      return res.status(404).json({ error: 'Request not found.' });
    }
    request.status = 'Resolved';
    request.resolvedBy = resolvedBy;
    request.resolutionNote = remarks || null;
    request.resolutionPhoto = witnessPhoto || null;
    request.resolvedAt = new Date().toISOString();
    return res.json(request);
  }

  try {
    const result = await pool.query(
      'UPDATE requests SET status = $1, resolved_by = $2, resolution_note = $3, resolution_photo = $4, resolved_at = NOW() WHERE id = $5 RETURNING id, citizen_name AS "citizenName", request_type AS "requestType", location, priority, status, description, created_at AS "createdAt", resolved_by AS "resolvedBy", resolution_note AS "resolutionNote", resolution_photo AS "resolutionPhoto", resolved_at AS "resolvedAt"',
      ['Resolved', resolvedBy, remarks || null, witnessPhoto || null, id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Request not found.' });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/requests', async (req, res) => {
  const { citizenName, requestType, location, priority, description } = req.body;
  if (!citizenName || !requestType || !location || !priority || !description) {
    return res.status(400).json({ error: 'Please fill all required fields.' });
  }

  if (!pool) {
    const newItem = {
      id: demoRequests.length + 1,
      citizenName,
      requestType,
      location,
      priority,
      description,
      status: 'Pending',
      createdAt: new Date().toISOString()
    };
    demoRequests.unshift(newItem);
    return res.json(newItem);
  }

  try {
    const result = await pool.query(
      'INSERT INTO requests (citizen_name, request_type, location, priority, description) VALUES ($1, $2, $3, $4, $5) RETURNING id, citizen_name AS "citizenName", request_type AS "requestType", location, priority, description, status, created_at AS "createdAt"',
      [citizenName, requestType, location, priority, description]
    );
    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'frontend', 'login.html'));
});

const openBrowser = (url) => {
  const platform = process.platform;
  if (platform === 'win32') {
    // Prefer Google Chrome on Windows if installed
    const chromePaths = [
      process.env['PROGRAMFILES'] + '\\Google\\Chrome\\Application\\chrome.exe',
      (process.env['PROGRAMFILES(X86)'] || process.env['PROGRAMFILES']) + '\\Google\\Chrome\\Application\\chrome.exe'
    ];
    const chromePath = chromePaths.find(p => p && fs.existsSync(p));
    if (chromePath) {
      exec(`"${chromePath}" "${url}"`);
      return;
    }
    // Fallback to using start which opens the default browser
    exec(`start "" "${url}"`);
  } else if (platform === 'darwin') {
    // macOS: try to open Chrome, otherwise use default
    exec(`open -a "Google Chrome" "${url}" || open "${url}"`);
  } else {
    // Linux: try google-chrome, chromium, then xdg-open
    exec(`which google-chrome >/dev/null 2>&1 && google-chrome "${url}" || (which chromium-browser >/dev/null 2>&1 && chromium-browser "${url}") || xdg-open "${url}"`);
  }
};

const startServer = async (port) => {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, async () => {
      await initDatabase();
      console.log(`Server is running at http://localhost:${port}`);
      console.log(dbMode ? 'Connected to Neon DB.' : 'Running in demo mode without Neon DB.');
      openBrowser(`http://localhost:${port}`);
      resolve(server);
    });

    server.on('error', async (error) => {
      if (error.code === 'EADDRINUSE') {
        reject(error);
      } else {
        reject(error);
      }
    });
  });
};

const tryStart = async () => {
  let currentPort = Number(process.env.PORT) || 3001;
  for (let i = 0; i < 10; i += 1) {
    try {
      await startServer(currentPort);
      return;
    } catch (error) {
      if (error.code === 'EADDRINUSE') {
        console.warn(`Port ${currentPort} is in use, trying ${currentPort + 1}`);
        currentPort += 1;
        continue;
      }
      console.error('Server failed to start:', error);
      process.exit(1);
    }
  }
  console.error('Could not start server on any available port. Please free a port or change PORT in .env.');
  process.exit(1);
};

tryStart();
