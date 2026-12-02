const mongoose = require('mongoose');
const ApiError = require('./ApiError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isEmpty = (v) => v === undefined || v === null || v === '';

const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});

function text(value, field, { required = true, min = 1, max = 200 } = {}) {
  if (isEmpty(value)) {
    if (required) throw new ApiError(400, `${field} is required`);
    return undefined;
  }
  if (typeof value !== 'string') throw new ApiError(400, `${field} must be a string`);
  const v = value.trim();
  if (v.length < min || v.length > max) throw new ApiError(400, `${field} must be between ${min} and ${max} characters`);
  return v;
}

function oneOf(value, field, allowed, { required = true } = {}) {
  if (isEmpty(value)) {
    if (required) throw new ApiError(400, `${field} is required`);
    return undefined;
  }
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw new ApiError(400, `${field} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

function date(value, field, { required = true } = {}) {
  if (isEmpty(value)) {
    if (required) throw new ApiError(400, `${field} is required`);
    return undefined;
  }
  const d = typeof value === 'string' || typeof value === 'number' ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) throw new ApiError(400, `${field} must be a valid date`);
  return d;
}

function email(value) {
  const v = text(value, 'email', { max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(v)) throw new ApiError(400, 'A valid email address is required');
  return v;
}

// Passwords are never trimmed. bcrypt only uses the first 72 bytes, so cap the length.
function password(value) {
  if (typeof value !== 'string' || value.length < 8 || Buffer.byteLength(value, 'utf8') > 72) {
    throw new ApiError(400, 'Password must be 8 characters or more (and at most 72 bytes)');
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    throw new ApiError(400, 'Password must contain at least one letter and one number');
  }
  return value;
}

function stringList(value, field, { maxItems = 20, maxLen = 60 } = {}) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > maxItems) throw new ApiError(400, `${field} must be a list of up to ${maxItems} items`);
  return value.map((i) => text(i, field, { max: maxLen }));
}

function objectId(value, field = 'id') {
  if (typeof value !== 'string' || !mongoose.isValidObjectId(value)) throw new ApiError(400, `Invalid ${field}`);
  return value;
}

function boolean(value, field) {
  if (typeof value !== 'boolean') throw new ApiError(400, `${field} must be true or false`);
  return value;
}

module.exports = { bodyOf, text, oneOf, date, email, password, stringList, objectId, boolean };
