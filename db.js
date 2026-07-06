/**
 * Database Module
 * Handles PostgreSQL connection pool and database operations
 */

const { Pool } = require('pg');
const config = require('./config');

let pool = null;
let dbConnected = false;

/**
 * Initialize Database Connection Pool
 * @returns {Promise<Pool>} PostgreSQL connection pool
 */
async function initializePool() {
  try {
    if (!config.database.connectionString) {
      console.warn('⚠️  DATABASE_URL not configured. Running in demo mode.');
      dbConnected = false;
      return null;
    }

    pool = new Pool({
      connectionString: config.database.connectionString,
      ssl: config.database.ssl,
      max: config.database.poolMax,
      idleTimeoutMillis: config.database.poolIdleTimeout,
      connectionTimeoutMillis: config.database.poolConnectionTimeout
    });

    // Test connection
    const client = await pool.connect();
    await client.query('SELECT NOW()');
    client.release();

    dbConnected = true;
    console.log('✅ PostgreSQL connection established successfully');
    return pool;
  } catch (error) {
    console.error('❌ Failed to connect to database:', error.message);
    dbConnected = false;
    return null;
  }
}

/**
 * Get Database Connection Pool
 * @returns {Pool|null} PostgreSQL connection pool or null
 */
function getPool() {
  return pool;
}

/**
 * Check Database Connection Status
 * @returns {boolean} Connection status
 */
function isConnected() {
  return dbConnected && pool !== null;
}

/**
 * Execute Query
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<Object>} Query result
 */
async function executeQuery(sql, params = []) {
  if (!pool) {
    throw new Error('Database pool not initialized');
  }

  try {
    const result = await pool.query(sql, params);
    return result;
  } catch (error) {
    console.error('Database query error:', error.message);
    throw error;
  }
}

/**
 * Execute Transaction
 * @param {Function} callback - Transaction callback with client
 * @returns {Promise<any>} Transaction result
 */
async function executeTransaction(callback) {
  if (!pool) {
    throw new Error('Database pool not initialized');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Transaction error:', error.message);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Close Database Connection Pool
 * @returns {Promise<void>}
 */
async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    dbConnected = false;
    console.log('Database connection pool closed');
  }
}

module.exports = {
  initializePool,
  getPool,
  isConnected,
  executeQuery,
  executeTransaction,
  closePool
};
