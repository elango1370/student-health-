const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const prescriptionSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'Student', required: true, index: true },
    studentId: { type: String, required: true },
    studentName: { type: String, required: true },
    doctor: { type: ObjectId, ref: 'Doctor', required: true, index: true },
    doctorName: { type: String, required: true },
    medication: { type: String, required: true, trim: true },
    dosage: { type: String, required: true, trim: true },
    frequency: { type: String, required: true, trim: true },
    duration: { type: String, trim: true },
    instructions: { type: String, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Prescription', prescriptionSchema);
