const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validate');
const Prescription = require('../models/Prescription');
const { getStudentFor, getDoctorFor, assertDoctorAssigned } = require('../services/accessService');
const { logAudit } = require('../services/auditService');

// GET /api/prescriptions  -> students see their own; doctors see ones they issued
exports.list = asyncHandler(async (req, res) => {
  let filter;
  if (req.user.role === 'student') {
    filter = { student: (await getStudentFor(req.user))._id };
  } else {
    filter = { doctor: (await getDoctorFor(req.user))._id };
    if (typeof req.query.studentId === 'string') filter.studentId = req.query.studentId.toUpperCase();
  }
  const prescriptions = await Prescription.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  await logAudit(req, { action: 'VIEW_PRESCRIPTION', resource: 'prescription', details: { count: prescriptions.length } });
  res.status(200).json({ prescriptions });
});

// POST /api/prescriptions  (doctor, for an assigned student only)
exports.create = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const doctor = await getDoctorFor(req.user);
  const student = await assertDoctorAssigned(req, doctor, v.text(b.studentId, 'studentId', { max: 20 }), 'ADD_PRESCRIPTION');

  const prescription = await Prescription.create({
    student: student._id,
    studentId: student.studentId,
    studentName: student.name,
    doctor: doctor._id,
    doctorName: doctor.name,
    medication: v.text(b.medication, 'medication', { max: 150 }),
    dosage: v.text(b.dosage, 'dosage', { max: 100 }),
    frequency: v.text(b.frequency, 'frequency', { max: 100 }),
    duration: v.text(b.duration, 'duration', { required: false, max: 100 }),
    instructions: v.text(b.instructions, 'instructions', { required: false, max: 500 }),
  });
  await logAudit(req, { action: 'ADD_PRESCRIPTION', resource: 'prescription', targetId: prescription.id, details: { studentId: student.studentId } });
  res.status(201).json({ message: 'Prescription added', prescription });
});
