/**
 * Validators Utility
 * Common validation functions for data validation
 */

/**
 * Validate email format
 */
function isValidEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validate password strength
 */
function isValidPassword(password) {
  return password && password.length >= 6;
}

/**
 * Validate required fields
 */
function validateRequired(data, fields) {
  const missing = fields.filter(field => !data[field]);
  return missing.length === 0 ? { valid: true } : { 
    valid: false, 
    message: `Missing required fields: ${missing.join(', ')}` 
  };
}

/**
 * Validate email format
 */
function validateEmail(email) {
  if (!email || !isValidEmail(email)) {
    return { valid: false, message: 'Invalid email format' };
  }
  return { valid: true };
}

/**
 * Validate password
 */
function validatePassword(password) {
  if (!password || !isValidPassword(password)) {
    return { valid: false, message: 'Password must be at least 6 characters' };
  }
  return { valid: true };
}

/**
 * Validate phone number
 */
function isValidPhoneNumber(phone) {
  const phoneRegex = /^\d{10,}$/;
  return phoneRegex.test(phone.replace(/\D/g, ''));
}

/**
 * Validate positive number
 */
function isPositiveNumber(num) {
  return !isNaN(num) && num > 0;
}

/**
 * Sanitize input string
 */
function sanitizeString(input) {
  return String(input).trim().replace(/[<>]/g, '');
}

module.exports = {
  isValidEmail,
  isValidPassword,
  validateRequired,
  validateEmail,
  validatePassword,
  isValidPhoneNumber,
  isPositiveNumber,
  sanitizeString
};
