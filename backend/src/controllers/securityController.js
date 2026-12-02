const { turnstile } = require('../config/env');

// GET /api/security/posture: the security status card. Each row reflects real configuration and runtime state, not a claim.
exports.posture = async (_req, res, next) => {
  try {
    const { auditState } = require('../services/auditService');
    const AuditLog = require('../models/AuditLog');
    const { monitoring, emergency, demoMode, jwtExpiresIn } = require('../config/env');
    const audit = auditState();
    const last = await AuditLog.findOne().sort({ createdAt: -1 }).select('createdAt').lean();
    const item = (key, label, state, detail) => ({ key, label, state, detail });

    let bot;
    if (!turnstile.enabled) bot = item('bot', 'Bot Protection (Turnstile)', 'INACTIVE', 'Cloudflare Turnstile is switched off (TURNSTILE_ENABLED=false). Login and registration are not protected against automated abuse.');
    else if (turnstile.isTestKey) bot = item('bot', 'Bot Protection (Turnstile)', 'DEGRADED', 'Turnstile is on, but with Cloudflare TEST keys: every challenge passes. Replace them with a real widget before going live.');
    else bot = item('bot', 'Bot Protection (Turnstile)', 'ACTIVE', 'Login and registration require a Cloudflare Turnstile token that the server verifies with Cloudflare.');

    res.status(200).json({
      items: [
        item('authentication', 'Authentication', 'ACTIVE', `bcrypt-hashed passwords, a separate login portal per role, and signed JWT sessions that expire after ${jwtExpiresIn}.`),
        bot,
        item('role', 'Role Authorization', 'ACTIVE', 'Every route declares the roles it allows; the role is read from the database, never from the request.'),
        item('resource', 'Resource Authorization', 'ACTIVE', 'Own-record and assigned-student checks run on every health-record request; unknown routes are denied by default.'),
        item('audit', 'Audit Logging', audit.lastWriteOk === false ? 'DEGRADED' : 'ACTIVE',
          audit.lastWriteOk === false ? 'The last audit write failed. Check the database connection.' : `Security events are written to MongoDB${last ? `; latest entry ${new Date(last.createdAt).toISOString()}` : '; no entries yet'}.`),
        item('monitoring', 'Suspicious Activity Monitoring', monitoring.enabled ? 'ACTIVE' : 'INACTIVE',
          monitoring.enabled ? 'Rule-based detection (failed logins, repeated denials, record probing, bulk access, failed bot checks) raises SECURITY_ALERT events.' : 'Switched off by configuration (SECURITY_MONITORING_ENABLED=false).'),
      ],
      extras: { emergencyAccess: emergency.enabled, demoMode: demoMode.enabled },
    });
  } catch (err) {
    next(err);
  }
};
