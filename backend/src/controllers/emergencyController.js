const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const v = require('../utils/validate');
const Student = require('../models/Student');
const EmergencyAccess = require('../models/EmergencyAccess');
const { emergency: cfg } = require('../config/env');
const { safeId } = require('../utils/sanitize');
const policy = require('../services/emergencyPolicy');
const { getDoctorFor } = require('../services/accessService');
const { buildFullRecord } = require('../services/healthRecordService');
const { logAudit } = require('../services/auditService');

const requireEnabled = () => {
  if (!cfg.enabled) throw new ApiError(403, 'Emergency access is disabled on this system');
};
const view = (g) => ({
  id: g.id,
  studentId: g.studentCode,
  studentName: g.studentName,
  doctorId: g.doctorCode,
  doctorName: g.doctorName,
  reason: g.reason,
  status: policy.effectiveStatus(g),
  createdAt: g.createdAt,
  expiresAt: g.expiresAt,
  usedCount: g.usedCount,
  lastUsedAt: g.lastUsedAt,
  revokedAt: g.revokedAt,
});
// Persist EXPIRED for grants whose time ran out (the effective status is correct either way).
const expireStale = () => EmergencyAccess.updateMany({ status: 'ACTIVE', expiresAt: { $lte: new Date() } }, { status: 'EXPIRED' });

// POST /api/doctors/emergency-access   body: { studentId, reason }
// Authorization checks: caller is a doctor (route) -> feature on -> valid reason -> target exists and is NOT already theirs ->
// not already granted -> concurrent and daily caps. Grants are read-only and expire.
exports.request = asyncHandler(async (req, res) => {
  requireEnabled();
  const b = v.bodyOf(req);
  const doctor = await getDoctorFor(req.user);
  const code = safeId(v.text(b.studentId, 'studentId', { max: 24 }));
  const reasonError = policy.validateReason(b.reason);
  if (reasonError) throw new ApiError(400, reasonError);
  const reason = b.reason.trim();

  const deny = async (status, message, why) => {
    await logAudit(req, { action: 'EMERGENCY_ACCESS_DENIED', result: 'DENIED', resource: 'emergencyAccess', targetId: code, details: { reason: why } });
    throw new ApiError(status, message);
  };

  const student = code === 'INVALID_ID' ? null : await Student.findOne({ studentId: code });
  if (!student) return deny(400, 'Emergency access cannot be granted for that student ID', 'invalid_target');
  if (student.assignedDoctor && student.assignedDoctor.equals(doctor._id)) {
    return deny(400, 'This student is already assigned to you; emergency access is not needed', 'already_assigned');
  }

  await expireStale();
  const now = new Date();
  const existing = await EmergencyAccess.findOne({ doctor: doctor._id, student: student._id, status: 'ACTIVE', expiresAt: { $gt: now } });
  if (existing) return deny(400, 'You already have active emergency access to this student', 'already_active');

  const [activeCount, dayCount] = await Promise.all([
    EmergencyAccess.countDocuments({ doctor: doctor._id, status: 'ACTIVE', expiresAt: { $gt: now } }),
    EmergencyAccess.countDocuments({ doctor: doctor._id, createdAt: { $gte: new Date(now - 24 * 3600 * 1000) } }),
  ]);
  const limit = policy.checkLimits({ activeCount, dayCount }, cfg);
  if (limit) return deny(429, limit, 'limit_reached');

  const grant = await EmergencyAccess.create({
    doctor: doctor._id,
    doctorCode: doctor.doctorId,
    doctorName: doctor.name,
    student: student._id,
    studentCode: student.studentId,
    studentName: student.name,
    reason,
    expiresAt: policy.expiryFrom(now, cfg.minutes),
  });
  // The reason text stays in the grant record. The audit log gets identifiers only, because reasons can mention clinical details.
  await logAudit(req, {
    action: 'EMERGENCY_ACCESS_GRANTED',
    resource: 'emergencyAccess',
    targetId: student.studentId,
    details: { grantId: grant.id, minutes: cfg.minutes, reasonLength: reason.length, expiresAt: grant.expiresAt },
  });
  res.status(201).json({ message: `Emergency access granted for ${cfg.minutes} minutes (read-only)`, grant: view(grant) });
});

// GET /api/doctors/emergency-access  -> the caller's own grants
exports.listMine = asyncHandler(async (req, res) => {
  const doctor = await getDoctorFor(req.user);
  await expireStale();
  const grants = await EmergencyAccess.find({ doctor: doctor._id }).sort({ createdAt: -1 }).limit(30);
  res.status(200).json({ grants: grants.map(view), policy: { minutes: cfg.minutes, maxActive: cfg.maxActivePerDoctor, maxPerDay: cfg.maxPerDay, enabled: cfg.enabled } });
});

// GET /api/doctors/emergency/students/:id/health-record  -> READ-ONLY, only with an active, unexpired grant for exactly this student
exports.viewRecord = asyncHandler(async (req, res) => {
  requireEnabled();
  const doctor = await getDoctorFor(req.user);
  const code = safeId(req.params.id);
  const student = code === 'INVALID_ID' ? null : await Student.findOne({ studentId: code });
  const grant = student && (await EmergencyAccess.findOne({ doctor: doctor._id, student: student._id, status: 'ACTIVE', expiresAt: { $gt: new Date() } }));
  if (!grant) {
    await logAudit(req, { action: 'EMERGENCY_ACCESS_DENIED', result: 'DENIED', resource: 'healthRecord', targetId: code, details: { reason: 'no_active_grant' } });
    throw new ApiError(403, 'You do not have active emergency access to this student');
  }
  grant.usedCount += 1;
  grant.lastUsedAt = new Date();
  await grant.save();
  await logAudit(req, { action: 'EMERGENCY_ACCESS_USED', resource: 'healthRecord', targetId: student.studentId, details: { grantId: grant.id, usedCount: grant.usedCount } });
  const record = await buildFullRecord(student);
  res.status(200).json({ ...record, emergency: { grantId: grant.id, expiresAt: grant.expiresAt, readOnly: true } });
});

// GET /api/admin/emergency-access?status=   oversight: every break-glass grant, with reason
exports.adminList = asyncHandler(async (req, res) => {
  await expireStale();
  const filter = {};
  if (req.query.status !== undefined) filter.status = v.oneOf(req.query.status, 'status', ['ACTIVE', 'EXPIRED', 'REVOKED']);
  const grants = await EmergencyAccess.find(filter).sort({ createdAt: -1 }).limit(100);
  res.status(200).json({ grants: grants.map(view) });
});

// POST /api/admin/emergency-access/:id/revoke
exports.revoke = asyncHandler(async (req, res) => {
  const id = v.objectId(req.params.id, 'grant id');
  const grant = await EmergencyAccess.findById(id);
  if (!grant) throw new ApiError(404, 'Grant not found');
  if (policy.effectiveStatus(grant) !== 'ACTIVE') throw new ApiError(400, 'Only an active grant can be revoked');
  grant.status = 'REVOKED';
  grant.revokedAt = new Date();
  grant.revokedBy = req.user._id;
  await grant.save();
  await logAudit(req, { action: 'EMERGENCY_ACCESS_REVOKED', resource: 'emergencyAccess', targetId: grant.studentCode, details: { grantId: grant.id, doctorId: grant.doctorCode } });
  res.status(200).json({ message: 'Emergency access revoked', grant: view(grant) });
});
