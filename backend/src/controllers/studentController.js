const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const v = require('../utils/validate');
const User = require('../models/User');
const { getStudentFor } = require('../services/accessService');
const { buildFullRecord } = require('../services/healthRecordService');
const { logAudit } = require('../services/auditService');

// GET /api/students/profile
exports.getProfile = asyncHandler(async (req, res) => {
  const student = await getStudentFor(req.user);
  await student.populate('assignedDoctor', 'doctorId name specialization');
  res.status(200).json({ student });
});

// PUT /api/students/profile  -> students may edit ONLY these fields.
// Blood group, allergies, assigned doctor, studentId, email and role are not editable here.
exports.updateProfile = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const student = await getStudentFor(req.user);
  const updates = {};

  if (b.name !== undefined) updates.name = v.text(b.name, 'name', { max: 100 });
  if (b.phone !== undefined) updates.phone = v.text(b.phone, 'phone', { required: false, max: 30 }) || '';
  if (b.address !== undefined) updates.address = v.text(b.address, 'address', { required: false, max: 300 }) || '';
  if (b.emergencyContact !== undefined) {
    const ec = b.emergencyContact && typeof b.emergencyContact === 'object' ? b.emergencyContact : {};
    updates.emergencyContact = {
      name: v.text(ec.name, 'emergencyContact.name', { required: false, max: 100 }) || '',
      phone: v.text(ec.phone, 'emergencyContact.phone', { required: false, max: 30 }) || '',
      relation: v.text(ec.relation, 'emergencyContact.relation', { required: false, max: 50 }) || '',
    };
  }
  if (!Object.keys(updates).length) throw new ApiError(400, 'No editable fields were provided');

  student.set(updates);
  await student.save();
  if (updates.name) await User.findByIdAndUpdate(req.user._id, { name: updates.name });

  await logAudit(req, { action: 'UPDATE_PROFILE', resource: 'student', targetId: student.studentId, details: { fields: Object.keys(updates) } });
  await student.populate('assignedDoctor', 'doctorId name specialization');
  res.status(200).json({ message: 'Profile updated', student });
});

// GET /api/students/:id/health-record  (authorizeStudentAccess guarantees :id is the caller's own ID)
exports.getHealthRecord = asyncHandler(async (req, res) => {
  const record = await buildFullRecord(req.student);
  await logAudit(req, { action: 'VIEW_HEALTH_RECORD', resource: 'healthRecord', targetId: req.student.studentId });
  res.status(200).json(record);
});
