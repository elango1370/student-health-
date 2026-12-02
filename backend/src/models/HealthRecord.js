const mongoose = require('mongoose');
const { HISTORY_STATUSES } = require('../utils/constants');

const { ObjectId } = mongoose.Schema.Types;
const authorFields = { doctor: { type: ObjectId, ref: 'Doctor' }, doctorName: String };

const healthRecordSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'Student', required: true, unique: true },
    medicalHistory: [
      new mongoose.Schema(
        {
          condition: { type: String, required: true, trim: true },
          status: { type: String, enum: HISTORY_STATUSES, default: 'active' },
          diagnosedOn: Date,
          notes: String,
          ...authorFields,
        },
        { timestamps: true }
      ),
    ],
    notes: [
      new mongoose.Schema(
        { note: { type: String, required: true }, diagnosis: String, ...authorFields },
        { timestamps: true }
      ),
    ],
    vaccinations: [
      new mongoose.Schema(
        {
          vaccine: { type: String, required: true, trim: true },
          dose: String,
          dateAdministered: { type: Date, required: true },
          nextDueDate: Date,
          notes: String,
          ...authorFields,
        },
        { timestamps: true }
      ),
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('HealthRecord', healthRecordSchema);
