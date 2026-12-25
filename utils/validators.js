/** Input validation. Every helper returns a clean value or throws a 400 with a readable message. */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (message) => { throw new HttpError(400, message); };

function text(body, field, label, { max = 200, min = 1, required = true } = {}) {
  const raw = body[field];
  if (raw === undefined || raw === null || raw === '') {
    if (required) fail(`${label} is required.`);
    return null;
  }
  if (typeof raw !== 'string') fail(`${label} must be text.`);
  // Control characters (including NUL, which PostgreSQL rejects) are dropped.
  const value = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!value) {
    if (required) fail(`${label} is required.`);
    return null;
  }
  if (value.length < min) fail(`${label} must be at least ${min} characters.`);
  if (value.length > max) fail(`${label} must be ${max} characters or fewer.`);
  return value;
}

function oneOf(body, field, label, allowed) {
  if (!allowed.includes(body[field])) fail(`${label} must be one of: ${allowed.join(', ')}.`);
  return body[field];
}

function integer(body, field, label, { min = 0, max = 100_000_000, fallback } = {}) {
  const raw = body[field];
  if ((raw === undefined || raw === null || raw === '') && fallback !== undefined) return fallback;
  const value = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
  if (!Number.isInteger(value) || value < min || value > max) {
    fail(`${label} must be a whole number between ${min} and ${max}.`);
  }
  return value;
}

const id = (value, label = 'ID') => integer({ value }, 'value', label, { min: 1, max: 2147483647 });

function email(body) {
  const value = text(body, 'email', 'Email', { max: 254 }).toLowerCase();
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(value)) fail('Enter a valid email address.');
  return value;
}

function phone(body, field = 'phone', required = true) {
  const value = text(body, field, 'Phone number', { max: 20, required });
  if (value === null) return null;
  if (!/^\+?[\d\s()-]+$/.test(value) || value.replace(/\D/g, '').length < 10) {
    fail('Enter a valid phone number, for example 03001234567.');
  }
  return value;
}

const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwerty123',
  'admin123', 'rescue123', 'iloveyou', '11111111', 'qwertyuiop', 'pakistan', 'pakistan123']);

function newPassword(body, field = 'password') {
  const value = body[field];
  if (typeof value !== 'string' || value.length < 8) fail('Password must be at least 8 characters.');
  if (value.length > 128) fail('Password must be 128 characters or fewer.');
  if (COMMON.has(value.toLowerCase())) fail('That password is too common. Choose another one.');
  return value;
}

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const SIGNATURES = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'
};

/** Splits a stored/submitted data URL. SVG is refused because it can carry scripts. */
function parsePhoto(dataUrl) {
  const match = typeof dataUrl === 'string'
    && /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) return null;
  const buffer = Buffer.from(match[2], 'base64');
  return SIGNATURES[match[1]](buffer) ? { type: match[1], buffer } : null;
}

function photo(body, field) {
  const raw = body[field];
  if (raw === undefined || raw === null || raw === '') return null;
  const parsed = parsePhoto(raw);
  if (!parsed) fail('The photo must be a JPEG, PNG or WebP image.');
  if (parsed.buffer.length > MAX_PHOTO_BYTES) fail('The photo must be smaller than 2 MB.');
  return raw;
}

module.exports = { HttpError, text, oneOf, integer, id, email, phone, newPassword, photo, parsePhoto };
