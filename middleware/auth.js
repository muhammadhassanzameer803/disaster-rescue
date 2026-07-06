/**
 * Authentication Middleware
 * Handles user authentication and authorization
 */

const config = require('../config');

/**
 * Verify JWT Token (Placeholder for token-based auth)
 * Current implementation uses session-based auth
 */
function verifyToken(token) {
  // Implementation for JWT verification if needed
  return token !== null;
}

/**
 * Authentication Middleware
 * Verifies user is authenticated
 */
function authenticate(req, res, next) {
  const session = req.session || req.body.session;

  if (!session || !session.userId) {
    return res.status(401).json({ success: false, message: 'Unauthorized: No session found' });
  }

  req.user = session;
  next();
}

/**
 * Role-Based Authorization Middleware
 * @param {string|Array} allowedRoles - Role or array of roles
 */
function authorize(allowedRoles) {
  return (req, res, next) => {
    const userRole = req.user?.role;
    const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

    if (!roles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: User role '${userRole}' is not authorized`
      });
    }

    next();
  };
}

/**
 * Error Handler Middleware
 */
function errorHandler(err, req, res, next) {
  console.error('Error:', err);

  if (err.code === '23505') {
    // Unique constraint violation
    return res.status(400).json({
      success: false,
      message: 'Duplicate entry: This record already exists'
    });
  }

  if (err.code === '23503') {
    // Foreign key violation
    return res.status(400).json({
      success: false,
      message: 'Invalid reference: Related record not found'
    });
  }

  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
}

/**
 * Request Logging Middleware
 */
function requestLogger(req, res, next) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next();
}

module.exports = {
  verifyToken,
  authenticate,
  authorize,
  errorHandler,
  requestLogger
};
