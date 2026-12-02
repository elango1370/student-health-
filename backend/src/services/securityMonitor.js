/**
 * Rule-based suspicious-activity detection. No machine learning: plain counters over the audit log.
 *
 * evaluate(event) runs after each audit event is written. When a rule fires it writes a SECURITY_ALERT
 * audit event. The same rule + subject only alerts once per cooldown window, so one attacker produces one alert, not hundreds.
 *
 * Rules
 *   BRUTE_FORCE_LOGIN          >= N failed logins for one e-mail within the window
 *   CREDENTIAL_STUFFING        failed logins against >= N different e-mails from one IP within the window
 *   REPEATED_ACCESS_DENIED     >= N denied requests by one user within the window
 *   DOCTOR_RECORD_PROBING      a doctor denied on >= N DIFFERENT students within the window
 *   BULK_RECORD_ACCESS         >= N health-record views by one user within a short window
 *   UNAUTHENTICATED_FLOOD      >= N unauthenticated/invalid-token requests from one IP within a short window
 *   BOT_CHALLENGE_FAILURES     >= N failed Turnstile checks from one IP within the window
 *   EMERGENCY_ACCESS_FREQUENT  a doctor takes >= N emergency grants within 24 h
 */
const AuditLog = require('../models/AuditLog');
const { monitoring: cfg } = require('../config/env');

const MIN = 60 * 1000;
const since = (minutes) => new Date(Date.now() - minutes * MIN);

async function raise(event, { rule, severity, subject, message, count, windowMinutes }) {
  const isDemo = !!event.details?.demo;
  const cooldown = isDemo ? 1 : cfg.alertCooldownMinutes; // demo runs can be repeated quickly
  const already = await AuditLog.exists({ action: 'SECURITY_ALERT', 'details.rule': rule, 'details.subject': subject, createdAt: { $gte: since(cooldown) } });
  if (already) return null;
  return AuditLog.create({
    action: 'SECURITY_ALERT',
    result: 'ALERT',
    severity,
    resource: 'security',
    userId: event.userId,
    userCode: event.userCode,
    userEmail: event.userEmail,
    role: event.role,
    targetId: event.targetId,
    ip: event.ip,
    details: { rule, subject, message, count, windowMinutes, ...(isDemo ? { demo: true } : {}) },
  });
}

exports.evaluate = async (ev) => {
  if (!cfg.enabled || !ev || ev.action === 'SECURITY_ALERT') return [];
  const alerts = [];
  const w = cfg.windowMinutes;
  const inWindow = { $gte: since(w) };
  const uid = ev.userId ? String(ev.userId) : null;

  if (ev.action === 'LOGIN_FAILED') {
    if (ev.userEmail) {
      const n = await AuditLog.countDocuments({ action: 'LOGIN_FAILED', userEmail: ev.userEmail, createdAt: inWindow });
      if (n >= cfg.failedLoginThreshold) {
        alerts.push(await raise(ev, { rule: 'BRUTE_FORCE_LOGIN', severity: n >= cfg.failedLoginThreshold * 2 ? 'CRITICAL' : 'HIGH', subject: ev.userEmail, message: 'Repeated failed login attempts', count: n, windowMinutes: w }));
      }
    }
    if (ev.ip) {
      const emails = (await AuditLog.distinct('userEmail', { action: 'LOGIN_FAILED', ip: ev.ip, createdAt: inWindow })).filter(Boolean);
      if (emails.length >= cfg.failedLoginThreshold) {
        alerts.push(await raise(ev, { rule: 'CREDENTIAL_STUFFING', severity: 'HIGH', subject: ev.ip, message: 'Failed logins against many different accounts from one address', count: emails.length, windowMinutes: w }));
      }
    }
  }

  if (ev.result === 'DENIED' && uid) {
    const n = await AuditLog.countDocuments({ userId: uid, result: 'DENIED', createdAt: inWindow });
    if (n >= cfg.deniedThreshold) {
      alerts.push(await raise(ev, { rule: 'REPEATED_ACCESS_DENIED', severity: 'HIGH', subject: uid, message: 'Repeated denied access requests', count: n, windowMinutes: w }));
    }
    if (ev.role === 'doctor' && ev.targetId) {
      const targets = (await AuditLog.distinct('targetId', { userId: uid, result: 'DENIED', createdAt: inWindow })).filter(Boolean);
      if (targets.length >= cfg.probeDistinctTargets) {
        alerts.push(await raise(ev, { rule: 'DOCTOR_RECORD_PROBING', severity: 'HIGH', subject: uid, message: 'Multiple unauthorized health-record access attempts', count: targets.length, windowMinutes: w }));
      }
    }
  }

  if ((ev.action === 'VIEW_HEALTH_RECORD' || ev.action === 'EMERGENCY_ACCESS_USED') && ev.result === 'SUCCESS' && uid) {
    const n = await AuditLog.countDocuments({ userId: uid, action: { $in: ['VIEW_HEALTH_RECORD', 'EMERGENCY_ACCESS_USED'] }, result: 'SUCCESS', createdAt: { $gte: since(cfg.bulkWindowMinutes) } });
    if (n >= cfg.bulkViewThreshold) {
      alerts.push(await raise(ev, { rule: 'BULK_RECORD_ACCESS', severity: 'MEDIUM', subject: uid, message: 'Unusually high number of health-record requests', count: n, windowMinutes: cfg.bulkWindowMinutes }));
    }
  }

  if (ev.action === 'UNAUTHORIZED_API_REQUEST' && ev.ip) {
    const n = await AuditLog.countDocuments({ action: 'UNAUTHORIZED_API_REQUEST', ip: ev.ip, createdAt: { $gte: since(cfg.unauthWindowMinutes) } });
    if (n >= cfg.unauthThreshold) {
      alerts.push(await raise(ev, { rule: 'UNAUTHENTICATED_FLOOD', severity: 'MEDIUM', subject: ev.ip, message: 'Many unauthenticated or invalid-token requests from one address', count: n, windowMinutes: cfg.unauthWindowMinutes }));
    }
  }

  if (ev.action === 'TURNSTILE_FAILED' && ev.ip) {
    const n = await AuditLog.countDocuments({ action: 'TURNSTILE_FAILED', ip: ev.ip, createdAt: inWindow });
    if (n >= cfg.botChallengeThreshold) {
      alerts.push(await raise(ev, { rule: 'BOT_CHALLENGE_FAILURES', severity: 'MEDIUM', subject: ev.ip, message: 'Repeated failed bot-protection checks from one address', count: n, windowMinutes: w }));
    }
  }

  if (ev.action === 'EMERGENCY_ACCESS_GRANTED' && uid) {
    const n = await AuditLog.countDocuments({ userId: uid, action: 'EMERGENCY_ACCESS_GRANTED', createdAt: { $gte: since(24 * 60) } });
    if (n >= cfg.emergencyAlertThreshold) {
      alerts.push(await raise(ev, { rule: 'EMERGENCY_ACCESS_FREQUENT', severity: 'MEDIUM', subject: uid, message: 'Frequent emergency (break-glass) access requests', count: n, windowMinutes: 24 * 60 }));
    }
  }

  return alerts.filter(Boolean);
};
