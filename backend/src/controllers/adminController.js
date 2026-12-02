const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const v = require('../utils/validate');
const User = require('../models/User');
const Student = require('../models/Student');
const Doctor = require('../models/Doctor');
const HealthRecord = require('../models/HealthRecord');
const Appointment = require('../models/Appointment');
const Prescription = require('../models/Prescription');
const AuditLog = require('../models/AuditLog');
const Counter = require('../models/Counter');
const { ROLES } = require('../utils/constants');
const { logAudit } = require('../services/auditService');

const DOCTOR_PUBLIC = 'doctorId name specialization';

// GET /api/admin/users?role=
exports.listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role !== undefined) filter.role = v.oneOf(req.query.role, 'role', ROLES);
  const users = await User.find(filter).sort({ createdAt: -1 });
  res.status(200).json({ users });
});

// PATCH /api/admin/users/:id/status   body: { isActive }
exports.setUserStatus = asyncHandler(async (req, res) => {
  const id = v.objectId(req.params.id, 'user id');
  const isActive = v.boolean(v.bodyOf(req).isActive, 'isActive');
  if (id === req.user.id) throw new ApiError(400, 'You cannot change your own account status');
  const user = await User.findByIdAndUpdate(id, { isActive }, { new: true });
  if (!user) throw new ApiError(404, 'User not found');
  await logAudit(req, { action: isActive ? 'USER_ENABLED' : 'USER_DISABLED', resource: 'user', targetId: id });
  res.status(200).json({ message: `User ${isActive ? 'enabled' : 'disabled'}`, user });
});

// GET /api/admin/students
exports.listStudents = asyncHandler(async (req, res) => {
  // Least privilege: identity and assignment only. No blood group, allergies, address, phone or date of birth.
  const students = await Student.find()
    .select('studentId name email department assignedDoctor user createdAt')
    .populate('assignedDoctor', DOCTOR_PUBLIC)
    .populate('user', 'isActive')
    .sort({ studentId: 1 });
  await logAudit(req, { action: 'VIEW_STUDENT', resource: 'student-list', details: { count: students.length } });
  res.status(200).json({ students });
});

// GET /api/admin/doctors
exports.listDoctors = asyncHandler(async (_req, res) => {
  const [doctors, counts] = await Promise.all([
    Doctor.find().populate('user', 'isActive lastLoginAt').sort({ doctorId: 1 }).lean(),
    Student.aggregate([{ $match: { assignedDoctor: { $ne: null } } }, { $group: { _id: '$assignedDoctor', n: { $sum: 1 } } }]),
  ]);
  const byDoctor = new Map(counts.map((c) => [String(c._id), c.n]));
  res.status(200).json({ doctors: doctors.map((d) => ({ ...d, studentCount: byDoctor.get(String(d._id)) || 0 })) });
});

// POST /api/admin/doctors
exports.createDoctor = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const name = v.text(b.name, 'name', { max: 100 });
  const email = v.email(b.email);
  const plainPassword = v.password(b.password);
  const specialization = v.text(b.specialization, 'specialization', { required: false, max: 100 });
  const department = v.text(b.department, 'department', { required: false, max: 100 });
  const phone = v.text(b.phone, 'phone', { required: false, max: 30 });
  if (await User.exists({ email })) throw new ApiError(400, 'An account with this email already exists');

  const user = await User.create({ name, email, passwordHash: await User.hashPassword(plainPassword), role: 'doctor' });
  let doctor;
  try {
    doctor = await Doctor.create({ user: user._id, doctorId: await Counter.nextId('DOC'), name, email, specialization, department, phone });
  } catch (err) {
    await User.findByIdAndDelete(user._id);
    throw err;
  }
  await logAudit(req, { action: 'DOCTOR_CREATED', resource: 'doctor', targetId: doctor.doctorId });
  res.status(201).json({ message: 'Doctor account created', doctor });
});

// PUT /api/admin/doctors/:id   (:id is the doctorId, e.g. DOC001)
exports.updateDoctor = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const doctor = await Doctor.findOne({ doctorId: String(req.params.id).toUpperCase() });
  if (!doctor) throw new ApiError(404, 'Doctor not found');
  const name = v.text(b.name, 'name', { required: false, max: 100 });
  const specialization = v.text(b.specialization, 'specialization', { required: false, max: 100 });
  const department = v.text(b.department, 'department', { required: false, max: 100 });
  const phone = v.text(b.phone, 'phone', { required: false, max: 30 });
  if (name) {
    doctor.name = name;
    await User.findByIdAndUpdate(doctor.user, { name });
  }
  if (specialization) doctor.specialization = specialization;
  if (department !== undefined) doctor.department = department;
  if (phone !== undefined) doctor.phone = phone;
  await doctor.save();
  await logAudit(req, { action: 'DOCTOR_UPDATED', resource: 'doctor', targetId: doctor.doctorId });
  res.status(200).json({ message: 'Doctor updated', doctor });
});

// GET /api/admin/assignments  -> every student with their current doctor
exports.listAssignments = asyncHandler(async (_req, res) => {
  const assignments = await Student.find().select('studentId name department assignedDoctor').populate('assignedDoctor', DOCTOR_PUBLIC).sort({ studentId: 1 });
  res.status(200).json({ assignments });
});

// POST /api/admin/assignments   body: { studentId: "STU001", doctorId: "DOC001" }
exports.assign = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const student = await Student.findOne({ studentId: v.text(b.studentId, 'studentId', { max: 20 }).toUpperCase() });
  const doctor = await Doctor.findOne({ doctorId: v.text(b.doctorId, 'doctorId', { max: 20 }).toUpperCase() });
  if (!student) throw new ApiError(404, 'Student not found');
  if (!doctor) throw new ApiError(404, 'Doctor not found');
  student.assignedDoctor = doctor._id;
  await student.save();
  await logAudit(req, { action: 'STUDENT_ASSIGNED', resource: 'student', targetId: student.studentId, details: { doctorId: doctor.doctorId } });
  res.status(200).json({ message: `${student.name} assigned to ${doctor.name}`, studentId: student.studentId, doctorId: doctor.doctorId });
});

// DELETE /api/admin/assignments/:studentId
exports.unassign = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ studentId: String(req.params.studentId).toUpperCase() });
  if (!student) throw new ApiError(404, 'Student not found');
  student.assignedDoctor = null;
  await student.save();
  await logAudit(req, { action: 'STUDENT_UNASSIGNED', resource: 'student', targetId: student.studentId });
  res.status(200).json({ message: `${student.name} is no longer assigned to a doctor` });
});

// GET /api/admin/stats  (counts only. No medical content.)
exports.stats = asyncHandler(async (_req, res) => {
  const now = new Date();
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000);
  const [users, students, doctors, admins, unassigned, disabled, scheduled, completed, cancelled, upcoming, prescriptions, records, logins24h, failed24h, denied24h] =
    await Promise.all([
      User.countDocuments(),
      Student.countDocuments(),
      Doctor.countDocuments(),
      User.countDocuments({ role: 'admin' }),
      Student.countDocuments({ assignedDoctor: null }),
      User.countDocuments({ isActive: false }),
      Appointment.countDocuments({ status: 'scheduled' }),
      Appointment.countDocuments({ status: 'completed' }),
      Appointment.countDocuments({ status: 'cancelled' }),
      Appointment.countDocuments({ status: 'scheduled', date: { $gte: now } }),
      Prescription.countDocuments(),
      HealthRecord.countDocuments(),
      AuditLog.countDocuments({ action: 'LOGIN_SUCCESS', createdAt: { $gte: dayAgo } }),
      AuditLog.countDocuments({ result: 'FAILURE', createdAt: { $gte: dayAgo } }),
      AuditLog.countDocuments({ result: 'DENIED', createdAt: { $gte: dayAgo } }),
    ]);
  res.status(200).json({
    stats: {
      users: { total: users, students, doctors, admins, disabled },
      unassignedStudents: unassigned,
      appointments: { scheduled, completed, cancelled, upcoming },
      prescriptions,
      healthRecords: records,
      last24h: { logins: logins24h, failedAttempts: failed24h, deniedRequests: denied24h },
    },
  });
});
