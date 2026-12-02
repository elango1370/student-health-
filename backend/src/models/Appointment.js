const mongoose = require('mongoose');
const { APPOINTMENT_STATUSES } = require('../utils/constants');

const { ObjectId } = mongoose.Schema.Types;

const appointmentSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'Student', required: true, index: true },
    doctor: { type: ObjectId, ref: 'Doctor', required: true, index: true },
    date: { type: Date, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: APPOINTMENT_STATUSES, default: 'scheduled' },
    notes: { type: String, trim: true, maxlength: 1000 },
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Appointment', appointmentSchema);
