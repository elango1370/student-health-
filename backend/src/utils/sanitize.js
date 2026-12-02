// Keeps secrets and clutter out of audit logs. Pure functions, unit-tested offline.
const SENSITIVE_KEY = /pass(word)?|secret|token|authorization|jwt|cookie|credential|hash|api[-_]?key/i;
const MAX_STRING = 200;

function sanitizeDetails(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (typeof value !== 'object') return value;
  if (depth >= 3) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitizeDetails(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value).slice(0, 30)) {
    out[k] = SENSITIVE_KEY.test(k) ? '[redacted]' : sanitizeDetails(v, depth + 1);
  }
  return out;
}

// Identifiers that came from the client (URL params, bodies) are cleaned before they are logged.
function safeId(value) {
  const s = String(value ?? '');
  return /^[A-Za-z0-9_-]{1,24}$/.test(s) ? s.toUpperCase() : 'INVALID_ID';
}

module.exports = { sanitizeDetails, safeId };
