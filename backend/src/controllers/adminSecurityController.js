const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const v = require('../utils/validate');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const EmergencyAccess = require('../models/EmergencyAccess');
const { monitoring } = require('../config/env');
const { ROLES, AUDIT_RESULTS, ACCESS_ACTIONS, AUTH_ACTIONS } = require('../utils/constants');

const hoursOf = (q) => {
  const h = parseInt(q.hours, 10);
  return Number.isFinite(h) ? Math.min(Math.max(h, 1), 168) : 24;
};
const sinceHours = (h) => new Date(Date.now() - h * 3600 * 1000);

// GET /api/admin/security/summary?hours=24   headline numbers + chart series
exports.summary = asyncHandler(async (req, res) => {
  const hours = hoursOf(req.query);
  const since = sinceHours(hours);
  const inRange = { createdAt: { $gte: since } };
  const byDay = hours > 48;
  const fmt = byDay ? '%Y-%m-%dT00:00:00.000Z' : '%Y-%m-%dT%H:00:00.000Z';

  const [totalUsers, activeStudents, activeDoctors, successfulLogins, failedLogins, deniedRequests, alerts, activeEmergency, grouped] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'student', isActive: true }),
    User.countDocuments({ role: 'doctor', isActive: true }),
    AuditLog.countDocuments({ action: 'LOGIN_SUCCESS', ...inRange }),
    AuditLog.countDocuments({ action: 'LOGIN_FAILED', ...inRange }),
    AuditLog.countDocuments({ result: 'DENIED', ...inRange }),
    AuditLog.countDocuments({ action: 'SECURITY_ALERT', ...inRange }),
    EmergencyAccess.countDocuments({ status: 'ACTIVE', expiresAt: { $gt: new Date() } }),
    AuditLog.aggregate([
      { $match: { ...inRange, $or: [{ action: 'LOGIN_SUCCESS' }, { action: 'LOGIN_FAILED' }, { result: 'DENIED' }] } },
      {
        $group: {
          _id: {
            t: { $dateToString: { format: fmt, date: '$createdAt', timezone: 'UTC' } },
            k: { $cond: [{ $eq: ['$result', 'DENIED'] }, 'denied', { $cond: [{ $eq: ['$action', 'LOGIN_FAILED'] }, 'failed', 'success'] }] },
          },
          n: { $sum: 1 },
        },
      },
    ]),
  ]);

  // Zero-filled series so the chart shows quiet periods as quiet, not as missing.
  const step = byDay ? 86400000 : 3600000;
  const start = Math.floor(since.getTime() / step) * step;
  const series = [];
  for (let t = start; t <= Date.now(); t += step) series.push({ t: new Date(t).toISOString(), success: 0, failed: 0, denied: 0 });
  const index = new Map(series.map((p) => [p.t, p]));
  for (const g of grouped) {
    const point = index.get(g._id.t);
    if (point) point[g._id.k] += g.n;
  }

  res.status(200).json({
    hours,
    bucket: byDay ? 'day' : 'hour',
    totals: { totalUsers, activeStudents, activeDoctors, successfulLogins, failedLogins, deniedRequests, suspiciousActivity: alerts, activeEmergencyAccess: activeEmergency },
    series,
    rules: monitoring, // admin-only: the detection thresholds
  });
});

// GET /api/admin/security/events?hours&action&result&role&group&page&limit
exports.events = asyncHandler(async (req, res) => {
  const q = req.query;
  const filter = {};
  if (q.hours !== undefined) filter.createdAt = { $gte: sinceHours(hoursOf(q)) };
  if (q.result !== undefined) filter.result = v.oneOf(q.result, 'result', AUDIT_RESULTS);
  if (q.role !== undefined) filter.role = v.oneOf(q.role, 'role', ROLES);
  if (q.action !== undefined) {
    if (typeof q.action !== 'string' || !/^[A-Z_]{3,50}$/.test(q.action)) throw new ApiError(400, 'Invalid action filter');
    filter.action = q.action;
  }
  if (q.group !== undefined) {
    const groups = { access: ACCESS_ACTIONS, auth: AUTH_ACTIONS, security: ['SECURITY_ALERT'] };
    if (typeof q.group !== 'string' || !groups[q.group]) throw new ApiError(400, 'Invalid group filter');
    filter.action = { $in: groups[q.group] };
  }
  const limit = Math.min(Math.max(parseInt(q.limit, 10) || 50, 1), 200);
  const page = Math.max(parseInt(q.page, 10) || 1, 1);
  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  res.status(200).json({ logs, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
});

// GET /api/admin/security/failed-logins?hours=24   one row per e-mail
exports.failedLogins = asyncHandler(async (req, res) => {
  const hours = hoursOf(req.query);
  const windowStart = new Date(Date.now() - monitoring.windowMinutes * 60000);
  const rows = await AuditLog.aggregate([
    { $match: { action: 'LOGIN_FAILED', createdAt: { $gte: sinceHours(hours) } } },
    {
      $group: {
        _id: '$userEmail',
        attempts: { $sum: 1 },
        recentAttempts: { $sum: { $cond: [{ $gte: ['$createdAt', windowStart] }, 1, 0] } },
        lastAttempt: { $max: '$createdAt' },
        ips: { $addToSet: '$ip' },
      },
    },
    { $sort: { attempts: -1 } },
    { $limit: 50 },
  ]);
  const accounts = rows.map((r) => ({
    email: r._id || '(none)',
    attempts: r.attempts,
    recentAttempts: r.recentAttempts,
    lastAttempt: r.lastAttempt,
    distinctIps: r.ips.filter(Boolean).length,
    // Suspicious = the brute-force threshold was reached inside the detection window.
    status: r.recentAttempts >= monitoring.failedLoginThreshold ? 'Suspicious' : r.attempts >= 3 ? 'Watch' : 'Normal',
  }));
  res.status(200).json({ hours, threshold: monitoring.failedLoginThreshold, windowMinutes: monitoring.windowMinutes, accounts });
});

// GET /api/admin/security/alerts?hours=168
exports.alerts = asyncHandler(async (req, res) => {
  const alerts = await AuditLog.find({ action: 'SECURITY_ALERT', createdAt: { $gte: sinceHours(hoursOf({ hours: req.query.hours || 168 })) } })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.status(200).json({ alerts });
});
