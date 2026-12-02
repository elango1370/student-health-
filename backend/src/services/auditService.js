const AuditLog = require('../models/AuditLog');
const Student = require('../models/Student');
const Doctor = require('../models/Doctor');
const { monitoring } = require('../config/env');
const { sanitizeDetails } = require('../utils/sanitize');
const monitor = require('./securityMonitor');

// Health of the audit pipeline itself. Shown honestly on the security status card.
const state = { lastWriteOk: null, lastWriteAt: null, lastError: null };
exports.auditState = () => ({ ...state });

// STU001 / DOC001 never change, so they are cached for the life of the process.
const codeCache = new Map();
async function userCode(user) {
  if (!user?._id || !['student', 'doctor'].includes(user.role)) return undefined;
  const key = String(user._id);
  if (codeCache.has(key)) return codeCache.get(key);
  const profile = user.role === 'student' ? await Student.findOne({ user: user._id }).select('studentId') : await Doctor.findOne({ user: user._id }).select('doctorId');
  const code = profile?.studentId || profile?.doctorId;
  if (code) codeCache.set(key, code);
  return code;
}

/**
 * Writes one audit event and runs the detection rules on it. Never throws (an audit failure must not break a request).
 * Recorded: who (user, role), what (action, resource, target), outcome, where (IP, user agent).
 * Never recorded: passwords, tokens, medical content (details are sanitized, and callers pass identifiers only).
 */
exports.logAudit = async (req, { action, result = 'SUCCESS', resource, targetId, details, actor, email, severity } = {}) => {
  try {
    const user = actor || req.user;
    const ip = req.ip; // set TRUST_PROXY when running behind a reverse proxy so this is the real client address
    const cleaned = sanitizeDetails(details);
    // Only the internal demo harness (never the public app) may flag events as demo events.
    const finalDetails = req.demoHarness ? { ...(cleaned || {}), demo: true } : cleaned;

    const doc = await AuditLog.create({
      userId: user?._id,
      userCode: await userCode(user),
      userEmail: user?.email || email,
      role: user?.role,
      action,
      result,
      severity,
      resource,
      targetId,
      ip,
      userAgent: (req.get('user-agent') || '').slice(0, 200) || undefined,
      details: finalDetails,
    });
    state.lastWriteOk = true;
    state.lastWriteAt = new Date();

    if (monitoring.enabled) {
      try {
        await monitor.evaluate(doc);
      } catch (err) {
        console.error('Security monitor failed:', err.message);
      }
    }
    return doc;
  } catch (err) {
    state.lastWriteOk = false;
    state.lastError = err.message;
    console.error('Audit log write failed:', err.message);
    return null;
  }
};
