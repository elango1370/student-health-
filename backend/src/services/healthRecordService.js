const HealthRecord = require('../models/HealthRecord');
const Prescription = require('../models/Prescription');

const byNewest = (field) => (a, b) => new Date(b[field]) - new Date(a[field]);

exports.getOrCreateRecord = (student) =>
  HealthRecord.findOneAndUpdate({ student: student._id }, { $setOnInsert: { student: student._id } }, { new: true, upsert: true });

exports.buildFullRecord = async (student) => {
  await student.populate('assignedDoctor', 'doctorId name specialization');
  const [record, prescriptions] = await Promise.all([
    exports.getOrCreateRecord(student),
    Prescription.find({ student: student._id }).sort({ createdAt: -1 }).lean(),
  ]);
  const { user, __v, ...studentData } = student.toObject();
  const plain = (list) => list.map((i) => i.toObject());
  return {
    student: studentData,
    medicalHistory: plain(record.medicalHistory).sort(byNewest('createdAt')),
    notes: plain(record.notes).sort(byNewest('createdAt')),
    vaccinations: plain(record.vaccinations).sort(byNewest('dateAdministered')),
    prescriptions,
  };
};
