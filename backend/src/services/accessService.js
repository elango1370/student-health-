const Student = require('../models/Student');
const Doctor = require('../models/Doctor');
const ApiError = require('../utils/ApiError');
const { safeId } = require('../utils/sanitize');
const { logAudit } = require('./auditService');

exports.getStudentFor = async (user) => {
  const student = await Student.findOne({ user: user._id });
  if (!student) throw new ApiError(404, 'Student profile not found');
  return student;
};

exports.getDoctorFor = async (user) => {
  const doctor = await Doctor.findOne({ user: user._id });
  if (!doctor) throw new ApiError(404, 'Doctor profile not found');
  return doctor;
};

// Core doctor->student rule: a doctor may only touch students assigned to them.
// An unknown ID and an unassigned student get the SAME answer, so IDs cannot be enumerated.
// `action` is the operation the doctor attempted, so the audit entry reads e.g. "VIEW_HEALTH_RECORD / STU002 / DENIED".
exports.assertDoctorAssigned = async (req, doctor, studentCode, action = 'VIEW_HEALTH_RECORD') => {
  const code = safeId(studentCode);
  const student = code === 'INVALID_ID' ? null : await Student.findOne({ studentId: code });
  if (!student || !student.assignedDoctor || !student.assignedDoctor.equals(doctor._id)) {
    await logAudit(req, { action, result: 'DENIED', resource: 'student', targetId: code, details: { reason: 'not_assigned_or_unknown' } });
    throw new ApiError(403, 'You do not have access to this student');
  }
  return student;
};
