const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const v = require('../utils/validate');
const Student = require('../models/Student');
const HealthRecord = require('../models/HealthRecord');
const { BLOOD_GROUPS, HISTORY_STATUSES } = require('../utils/constants');
const { getDoctorFor } = require('../services/accessService');
const { buildFullRecord } = require('../services/healthRecordService');
const { logAudit } = require('../services/auditService');

const author = (doctor) => ({ doctor: doctor._id, doctorName: doctor.name });

// Pushes one sub-document onto the student's health record and returns the saved item.
async function pushToRecord(student, field, item) {
  const record = await HealthRecord.findOneAndUpdate(
    { student: student._id },
    { $push: { [field]: item }, $setOnInsert: { student: student._id } },
    { new: true, upsert: true, runValidators: true }
  );
  return record[field][record[field].length - 1];
}

// GET /api/doctors/profile
exports.getProfile = asyncHandler(async (req, res) => {
  const doctor = await getDoctorFor(req.user);
  const studentCount = await Student.countDocuments({ assignedDoctor: doctor._id });
  res.status(200).json({ doctor: { ...doctor.toObject(), studentCount } });
});

// GET /api/doctors/students  -> ONLY students assigned to the calling doctor
exports.listStudents = asyncHandler(async (req, res) => {
  const doctor = await getDoctorFor(req.user);
  const students = await Student.find({ assignedDoctor: doctor._id })
    .select('studentId name email department bloodGroup allergies gender dateOfBirth phone')
    .sort({ studentId: 1 });
  await logAudit(req, { action: 'VIEW_STUDENT', resource: 'student-list', details: { count: students.length } });
  res.status(200).json({ students });
});

// GET /api/doctors/students/:id/health-record
exports.getStudentRecord = asyncHandler(async (req, res) => {
  const record = await buildFullRecord(req.student);
  await logAudit(req, { action: 'VIEW_HEALTH_RECORD', resource: 'healthRecord', targetId: req.student.studentId });
  res.status(200).json(record);
});

// POST /api/doctors/students/:id/medical-notes
exports.addNote = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const item = await pushToRecord(req.student, 'notes', {
    note: v.text(b.note, 'note', { max: 3000 }),
    diagnosis: v.text(b.diagnosis, 'diagnosis', { required: false, max: 300 }),
    ...author(req.doctor),
  });
  await logAudit(req, { action: 'UPDATE_HEALTH_RECORD', resource: 'healthRecord', targetId: req.student.studentId, details: { section: 'note' } });
  res.status(201).json({ message: 'Medical note added', note: item });
});

// POST /api/doctors/students/:id/medical-history
exports.addHistory = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const item = await pushToRecord(req.student, 'medicalHistory', {
    condition: v.text(b.condition, 'condition', { max: 200 }),
    status: v.oneOf(b.status, 'status', HISTORY_STATUSES, { required: false }) || 'active',
    diagnosedOn: v.date(b.diagnosedOn, 'diagnosedOn', { required: false }),
    notes: v.text(b.notes, 'notes', { required: false, max: 1000 }),
    ...author(req.doctor),
  });
  await logAudit(req, { action: 'UPDATE_HEALTH_RECORD', resource: 'healthRecord', targetId: req.student.studentId, details: { section: 'history' } });
  res.status(201).json({ message: 'Medical history entry added', entry: item });
});

// POST /api/doctors/students/:id/vaccinations
exports.addVaccination = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const item = await pushToRecord(req.student, 'vaccinations', {
    vaccine: v.text(b.vaccine, 'vaccine', { max: 150 }),
    dose: v.text(b.dose, 'dose', { required: false, max: 50 }),
    dateAdministered: v.date(b.dateAdministered, 'dateAdministered'),
    nextDueDate: v.date(b.nextDueDate, 'nextDueDate', { required: false }),
    notes: v.text(b.notes, 'notes', { required: false, max: 500 }),
    ...author(req.doctor),
  });
  await logAudit(req, { action: 'UPDATE_HEALTH_RECORD', resource: 'healthRecord', targetId: req.student.studentId, details: { section: 'vaccination' } });
  res.status(201).json({ message: 'Vaccination recorded', vaccination: item });
});

// PUT /api/doctors/students/:id/health-profile  (blood group and allergies)
exports.updateHealthProfile = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const bloodGroup = v.oneOf(b.bloodGroup, 'bloodGroup', BLOOD_GROUPS, { required: false });
  const allergies = v.stringList(b.allergies, 'allergies');
  if (bloodGroup === undefined && allergies === undefined) throw new ApiError(400, 'Provide bloodGroup and/or allergies');
  if (bloodGroup !== undefined) req.student.bloodGroup = bloodGroup;
  if (allergies !== undefined) req.student.allergies = allergies;
  await req.student.save();
  await logAudit(req, { action: 'UPDATE_HEALTH_RECORD', resource: 'healthRecord', targetId: req.student.studentId, details: { section: 'health-profile' } });
  res.status(200).json({ message: 'Health profile updated', bloodGroup: req.student.bloodGroup, allergies: req.student.allergies });
});
