/**
 * Configuration Module
 * Centralized configuration for the application
 */

require('dotenv').config();

const config = {
  // Server Configuration
  port: process.env.PORT || 3001,
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Database Configuration
  database: {
    connectionString: process.env.DATABASE_URL || null,
    ssl: {
      rejectUnauthorized: false
    },
    poolMax: 20,
    poolIdleTimeout: 30000,
    poolConnectionTimeout: 2000
  },
  
  // Security Configuration
  session: {
    secret: process.env.SESSION_SECRET || 'your_secret_key_here'
  },
  
  // Role Configuration
  roles: {
    ADMIN: 'Admin',
    CITIZEN: 'Citizen',
    RESCUE_TEAM: 'Rescue Team',
    VOLUNTEER: 'Volunteer'
  },
  
  // Role Prefixes for ID Generation
  rolePrefixes: {
    'Admin': 'ADM',
    'Citizen': 'CTZ',
    'Volunteer': 'VOL',
    'Rescue Team': 'RSC'
  },
  
  // UI to Database Role Mapping
  uiRoleMapping: {
    'admin': 'Admin',
    'citizen': 'Citizen',
    'rescue': 'Rescue Team',
    'volunteer': 'Volunteer'
  },
  
  // Application Settings
  app: {
    name: 'Smart Disaster Rescue System',
    version: '1.0.0',
    maxJsonSize: '10mb'
  }
};

module.exports = config;
