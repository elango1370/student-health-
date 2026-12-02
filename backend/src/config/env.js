const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

const missing = ['MONGODB_URI', 'JWT_SECRET'].filter((k) => !process.env[k]);
if (missing.length) {
  fail(`Missing required environment variables: ${missing.join(', ')}\nCopy backend/.env.example to backend/.env and fill in the values.`);
}
if (process.env.JWT_SECRET.length < 32) fail('JWT_SECRET must be at least 32 characters long.');

const isProd = process.env.NODE_ENV === 'production';
const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);
const int = (name, def, min, max) => {
  const n = parseInt(process.env[name], 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : def;
};

// ---- Cloudflare Turnstile (bot protection on login and registration) ----
// Cloudflare's dummy keys look like 1x00000000000000000000AA (site key) and 1x0000000000000000000000000000000AA (secret).
const DUMMY_KEY = /^[123]x0{10,}[A-Z]{2}$/;
const turnstile = {
  enabled: process.env.TURNSTILE_ENABLED !== 'false', // ON unless explicitly switched off
  siteKey: (process.env.TURNSTILE_SITE_KEY || '').trim(), // public: sent to the browser by GET /api/auth/config
  secretKey: (process.env.TURNSTILE_SECRET_KEY || '').trim(), // private: only ever sent to Cloudflare's siteverify
  allowedHostnames: list(process.env.TURNSTILE_ALLOWED_HOSTNAMES), // optional extra check on the hostname Cloudflare reports
  verifyUrl: process.env.TURNSTILE_VERIFY_URL || 'https://challenges.cloudflare.com/turnstile/v0/siteverify', // override for tests only
};
turnstile.isTestKey = DUMMY_KEY.test(turnstile.secretKey) || DUMMY_KEY.test(turnstile.siteKey);
if (turnstile.enabled && (!turnstile.siteKey || !turnstile.secretKey)) {
  fail(
    'Cloudflare Turnstile is enabled but TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY are missing.\n' +
      'While developing, copy the dummy test keys from backend/.env.example. For real use, create a widget in the Cloudflare dashboard.\n' +
      'To switch the bot check off completely, set TURNSTILE_ENABLED=false.'
  );
}
if (isProd) {
  if (!turnstile.enabled && process.env.ALLOW_NO_TURNSTILE !== 'true') {
    fail('NODE_ENV=production requires Cloudflare Turnstile. Enable it, or knowingly set ALLOW_NO_TURNSTILE=true.');
  }
  if (turnstile.enabled && turnstile.isTestKey) {
    fail('Cloudflare dummy test keys must not be used in production: they accept any token. Use the keys of a real Turnstile widget.');
  }
}

// ---- Security monitoring (rule-based detection) ----
const monitoring = {
  enabled: process.env.SECURITY_MONITORING_ENABLED !== 'false',
  windowMinutes: int('MONITOR_WINDOW_MINUTES', 10, 1, 1440),
  failedLoginThreshold: int('MONITOR_FAILED_LOGIN_THRESHOLD', 5, 2, 100),
  deniedThreshold: int('MONITOR_DENIED_THRESHOLD', 5, 2, 100),
  probeDistinctTargets: int('MONITOR_PROBE_DISTINCT_TARGETS', 3, 2, 50),
  bulkViewThreshold: int('MONITOR_BULK_VIEW_THRESHOLD', 20, 5, 1000),
  bulkWindowMinutes: 5,
  unauthThreshold: int('MONITOR_UNAUTH_THRESHOLD', 10, 3, 1000),
  unauthWindowMinutes: 5,
  botChallengeThreshold: int('MONITOR_BOT_CHALLENGE_THRESHOLD', 10, 3, 1000),
  emergencyAlertThreshold: int('MONITOR_EMERGENCY_THRESHOLD', 3, 1, 50),
  alertCooldownMinutes: int('ALERT_COOLDOWN_MINUTES', 10, 1, 1440),
};

// ---- Emergency (break-glass) access: always bounded ----
const emergency = {
  enabled: process.env.EMERGENCY_ACCESS_ENABLED !== 'false',
  minutes: int('EMERGENCY_ACCESS_MINUTES', 30, 5, 120),
  maxActivePerDoctor: int('EMERGENCY_MAX_ACTIVE_PER_DOCTOR', 2, 1, 10),
  maxPerDay: int('EMERGENCY_MAX_PER_DAY', 5, 1, 50),
};

// Demo mode lets an admin run scripted scenarios against the seeded demo accounts. Off unless you turn it on.
const demoMode = { enabled: process.env.DEMO_MODE_ENABLED === 'true' };
if (demoMode.enabled && isProd) console.warn('WARNING: DEMO_MODE_ENABLED=true in production. Turn it off after your presentation.');

module.exports = {
  turnstile,
  monitoring,
  emergency,
  demoMode,
  auditRetentionDays: int('AUDIT_RETENTION_DAYS', 0, 0, 3650), // 0 = keep forever
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  corsOrigins: list(process.env.CORS_ORIGIN || 'http://localhost:5173'),
  isProd,
  // Number of proxy hops to trust for req.ip (use 1 behind one reverse proxy). Empty = trust none.
  trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY : false,
  // Let Express also serve frontend/dist so the SPA and API share ONE origin (no CORS needed).
  serveFrontend: process.env.SERVE_FRONTEND ? process.env.SERVE_FRONTEND === 'true' : isProd,
};
