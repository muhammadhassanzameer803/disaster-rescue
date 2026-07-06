/**
 * Authentication Routes
 * Handles user login and registration
 */

const express = require('express');
const router = express.Router();
const db = require('../db');
const config = require('../config');

/**
 * POST /api/auth/login
 * Authenticate user with email and password
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    // If database is connected, query user from database
    if (db.isConnected()) {
      const result = await db.executeQuery(
        'SELECT * FROM "Users" WHERE email = $1 AND password = $2 LIMIT 1',
        [email, password]
      );

      if (result.rows.length === 0) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password'
        });
      }

      const user = result.rows[0];
      const roleResult = await db.executeQuery(
        'SELECT "RoleName" FROM "Roles" WHERE "RoleID" = $1',
        [user.roleID]
      );

      const role = roleResult.rows[0]?.RoleName || 'Citizen';

      return res.json({
        success: true,
        message: 'Login successful',
        session: {
          userId: user.userID,
          email: user.email,
          role: role,
          loginId: user.loginId
        }
      });
    }

    // Demo mode - fallback to demo users
    const demoUsers = [
      { email: 'admin@rescue.pk', password: 'admin123', role: 'Admin', userId: 'ADM-123456' },
      { email: 'sara@citizen.pk', password: 'user123', role: 'Citizen', userId: 'CTZ-123456' },
      { email: 'usman@rescue.pk', password: 'rescue123', role: 'Rescue Team', userId: 'RSC-123456' }
    ];

    const user = demoUsers.find(u => u.email === email && u.password === password);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    res.json({
      success: true,
      message: 'Login successful (Demo Mode)',
      session: {
        userId: user.userId,
        email: user.email,
        role: user.role,
        isDemo: true
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed',
      error: error.message
    });
  }
});

/**
 * POST /api/auth/register
 * Register new user
 */
router.post('/register', async (req, res) => {
  try {
    const { email, password, fullName, role } = req.body;

    if (!email || !password || !fullName || !role) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      });
    }

    const dbRole = config.uiRoleMapping[role] || 'Citizen';

    if (db.isConnected()) {
      // Check if user already exists
      const existingUser = await db.executeQuery(
        'SELECT * FROM "Users" WHERE email = $1',
        [email]
      );

      if (existingUser.rows.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Email already registered'
        });
      }

      // Get role ID
      const roleResult = await db.executeQuery(
        'SELECT "RoleID" FROM "Roles" WHERE "RoleName" = $1',
        [dbRole]
      );

      if (roleResult.rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid role'
        });
      }

      const roleID = roleResult.rows[0].RoleID;
      const loginId = generateLoginId(dbRole);

      // Create new user
      const newUser = await db.executeQuery(
        'INSERT INTO "Users" (email, password, "fullName", "RoleID", "loginId") VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [email, password, fullName, roleID, loginId]
      );

      return res.status(201).json({
        success: true,
        message: 'Registration successful',
        session: {
          userId: newUser.rows[0].userID,
          email: newUser.rows[0].email,
          role: dbRole,
          loginId: loginId
        }
      });
    }

    // Demo mode registration
    res.status(201).json({
      success: true,
      message: 'Registration successful (Demo Mode)',
      session: {
        userId: generateLoginId(dbRole),
        email: email,
        role: dbRole,
        isDemo: true
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Registration failed',
      error: error.message
    });
  }
});

/**
 * Helper function to generate login ID
 */
function generateLoginId(role) {
  const prefix = config.rolePrefixes[role] || 'USR';
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${stamp}${rand}`;
}

module.exports = router;
