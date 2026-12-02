const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const v = require('../utils/validate');
const Appointment = require('../models/Appointment');
const Student = require('../models/Student');
const Doctor = require('../models/Doctor');
const { APPOINTMENT_STATUSES } = require('../utils/constants');
const { getStudentFor, getDoctorFor, assertDoctorAssigned } = require('../services/accessService');
const { logAudit } = require('../services/auditService');

const populate = (q) => q.populate('student', 'studentId name').populate('doctor', 'doctorId name specialization');

// GET /api/appointments  -> scoped by role
exports.list = asyncHandler(async (req, res) => {
  let filter = {};
  if (req.user.role === 'student') filter = { student: (await getStudentFor(req.user))._id };
  else if (req.user.role === 'doctor') filter = { doctor: (await getDoctorFor(req.user))._id };
  let query = Appointment.find(filter).sort({ date: 1 }).limit(300);
  // Least privilege: an administrator sees who/when/status, never the reason or notes (they can contain medical details).
  if (req.user.role === 'admin') query = query.select('-reason -notes');
  const appointments = await populate(query);
  res.status(200).json({ appointments });
});

// POST /api/appointments
//  student: books with their assigned doctor      body: { date, reason }
//  doctor:  schedules for an assigned student      body: { studentId, date, reason }
//  admin:   schedules any pair                     body: { studentId, doctorId, date, reason }
exports.create = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const date = v.date(b.date, 'date');
  if (date <= new Date()) throw new ApiError(400, 'Appointment date must be in the future');
  const reason = v.text(b.reason, 'reason', { max: 500 });

  let student;
  let doctor;
  if (req.user.role === 'student') {
    student = await getStudentFor(req.user);
    if (!student.assignedDoctor) throw new ApiError(400, 'You have no assigned doctor yet. Please contact an administrator.');
    doctor = await Doctor.findById(student.assignedDoctor);
  } else if (req.user.role === 'doctor') {
    doctor = await getDoctorFor(req.user);
    student = await assertDoctorAssigned(req, doctor, v.text(b.studentId, 'studentId', { max: 20 }), 'SCHEDULE_APPOINTMENT');
  } else {
    student = await Student.findOne({ studentId: v.text(b.studentId, 'studentId', { max: 20 }).toUpperCase() });
    doctor = await Doctor.findOne({ doctorId: v.text(b.doctorId, 'doctorId', { max: 20 }).toUpperCase() });
  }
  if (!student) throw new ApiError(404, 'Student not found');
  if (!doctor) throw new ApiError(404, 'Doctor not found');

  const appt = await Appointment.create({ student: student._id, doctor: doctor._id, date, reason, createdBy: req.user._id });
  await logAudit(req, { action: 'APPOINTMENT_CREATED', resource: 'appointment', targetId: appt.id });
  res.status(201).json({ message: 'Appointment scheduled', appointment: await populate(Appointment.findById(appt._id)) });
});

// PATCH /api/appointments/:id/status   body: { status, notes? }
//  student: may only cancel their own scheduled appointment
//  doctor:  any status change on their own appointments
//  admin:   any appointment
exports.updateStatus = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const id = v.objectId(req.params.id, 'appointment id');
  const status = v.oneOf(b.status, 'status', APPOINTMENT_STATUSES);
  const notes = v.text(b.notes, 'notes', { required: false, max: 1000 });

  const appt = await Appointment.findById(id);
  if (!appt) throw new ApiError(404, 'Appointment not found');

  let allowed = false;
  if (req.user.role === 'admin') allowed = true;
  else if (req.user.role === 'doctor') allowed = appt.doctor.equals((await getDoctorFor(req.user))._id);
  else if (req.user.role === 'student') {
    const own = appt.student.equals((await getStudentFor(req.user))._id);
    if (own && (status !== 'cancelled' || appt.status !== 'scheduled')) {
      throw new ApiError(403, 'Students can only cancel their own scheduled appointments');
    }
    allowed = own;
  }
  if (!allowed) {
    await logAudit(req, { action: 'ACCESS_DENIED', result: 'DENIED', resource: 'appointment', targetId: id });
    throw new ApiError(403, 'You do not have access to this appointment');
  }

  appt.status = status;
  if (notes !== undefined && req.user.role !== 'student') appt.notes = notes;
  await appt.save();
  await logAudit(req, { action: 'APPOINTMENT_STATUS_CHANGED', resource: 'appointment', targetId: id, details: { status } });
  res.status(200).json({ message: `Appointment ${status}`, appointment: await populate(Appointment.findById(id)) });
});
