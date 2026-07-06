/**
 * API Routes
 * Main application API endpoints for disasters, requests, and statistics
 */

const express = require('express');
const router = express.Router();
const db = require('../db');

/**
 * GET /api/db-status
 * Check database connection status
 */
router.get('/db-status', (req, res) => {
  try {
    const connected = db.isConnected();
    res.json({
      success: true,
      connected: connected,
      mode: connected ? 'Database' : 'Demo Mode'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to check database status',
      error: error.message
    });
  }
});

/**
 * GET /api/disasters
 * Fetch all disaster incidents
 */
router.get('/disasters', async (req, res) => {
  try {
    if (db.isConnected()) {
      const result = await db.executeQuery(
        'SELECT * FROM "DisasterIncidents" ORDER BY "CreatedAt" DESC'
      );
      return res.json({ success: true, data: result.rows });
    }

    // Demo mode
    res.json({
      success: true,
      data: [],
      message: 'Demo mode: No disasters in database'
    });
  } catch (error) {
    console.error('Fetch disasters error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch disasters',
      error: error.message
    });
  }
});

/**
 * POST /api/disasters
 * Create new disaster incident
 */
router.post('/disasters', async (req, res) => {
  try {
    const { typeID, description, severity, affectedPeople, location } = req.body;

    if (!typeID || !description) {
      return res.status(400).json({
        success: false,
        message: 'Type and description are required'
      });
    }

    if (db.isConnected()) {
      const result = await db.executeQuery(
        `INSERT INTO "DisasterIncidents" ("TypeID", "Description", "Severity", "AffectedPeople", "Location", "Status")
         VALUES ($1, $2, $3, $4, $5, 'Active')
         RETURNING *`,
        [typeID, description, severity || 'Medium', affectedPeople || 0, location || '']
      );

      return res.status(201).json({
        success: true,
        message: 'Disaster incident created',
        data: result.rows[0]
      });
    }

    res.status(503).json({
      success: false,
      message: 'Database not available',
      mode: 'Demo'
    });
  } catch (error) {
    console.error('Create disaster error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create disaster',
      error: error.message
    });
  }
});

/**
 * GET /api/requests
 * Fetch all emergency requests
 */
router.get('/requests', async (req, res) => {
  try {
    if (db.isConnected()) {
      const result = await db.executeQuery(
        'SELECT * FROM "EmergencyRequests" ORDER BY "CreatedAt" DESC'
      );
      return res.json({ success: true, data: result.rows });
    }

    res.json({
      success: true,
      data: [],
      message: 'Demo mode: No requests in database'
    });
  } catch (error) {
    console.error('Fetch requests error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch requests',
      error: error.message
    });
  }
});

/**
 * POST /api/requests
 * Create new emergency request
 */
router.post('/requests', async (req, res) => {
  try {
    const { citizenID, incidentID, requestType, priority, description } = req.body;

    if (!citizenID || !requestType) {
      return res.status(400).json({
        success: false,
        message: 'Citizen ID and request type are required'
      });
    }

    if (db.isConnected()) {
      const result = await db.executeQuery(
        `INSERT INTO "EmergencyRequests" ("CitizenID", "IncidentID", "RequestType", "Priority", "Description", "Status")
         VALUES ($1, $2, $3, $4, $5, 'Pending')
         RETURNING *`,
        [citizenID, incidentID || null, requestType, priority || 'High', description || '']
      );

      return res.status(201).json({
        success: true,
        message: 'Emergency request created',
        data: result.rows[0]
      });
    }

    res.status(503).json({
      success: false,
      message: 'Database not available',
      mode: 'Demo'
    });
  } catch (error) {
    console.error('Create request error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create request',
      error: error.message
    });
  }
});

/**
 * GET /api/dashboard-stats
 * Fetch dashboard statistics
 */
router.get('/dashboard-stats', async (req, res) => {
  try {
    if (db.isConnected()) {
      const stats = await db.executeQuery(
        'SELECT * FROM sp_GetDashboardStats()'
      );

      return res.json({
        success: true,
        data: stats.rows[0] || {}
      });
    }

    // Demo mode stats
    res.json({
      success: true,
      data: {
        totalDisasters: 0,
        activeIncidents: 0,
        totalRequests: 0,
        pendingRequests: 0,
        completedMissions: 0,
        activeMissions: 0
      },
      mode: 'Demo'
    });
  } catch (error) {
    console.error('Fetch stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch statistics',
      error: error.message
    });
  }
});

module.exports = router;
