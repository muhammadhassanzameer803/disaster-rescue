/**
 * Logger Utility
 * Centralized logging for the application
 */

const fs = require('fs');
const path = require('path');

const logDir = path.join(__dirname, '../logs');

// Create logs directory if it doesn't exist
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

/**
 * Log levels
 */
const LogLevel = {
  ERROR: 'ERROR',
  WARN: 'WARN',
  INFO: 'INFO',
  DEBUG: 'DEBUG'
};

/**
 * Format log message with timestamp
 */
function formatLog(level, message, data = null) {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [${level}]`;
  const msg = data ? `${message}: ${JSON.stringify(data)}` : message;
  return `${prefix} ${msg}`;
}

/**
 * Write log to file and console
 */
function writeLog(level, message, data = null) {
  const logMessage = formatLog(level, message, data);
  
  // Console output
  if (level === LogLevel.ERROR) {
    console.error(logMessage);
  } else if (level === LogLevel.WARN) {
    console.warn(logMessage);
  } else {
    console.log(logMessage);
  }

  // File output
  const logFile = path.join(logDir, `${level.toLowerCase()}.log`);
  fs.appendFileSync(logFile, logMessage + '\n', 'utf8');
}

/**
 * Public logging methods
 */
const logger = {
  error: (message, data) => writeLog(LogLevel.ERROR, message, data),
  warn: (message, data) => writeLog(LogLevel.WARN, message, data),
  info: (message, data) => writeLog(LogLevel.INFO, message, data),
  debug: (message, data) => writeLog(LogLevel.DEBUG, message, data)
};

module.exports = logger;
