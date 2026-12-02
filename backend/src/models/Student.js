const mongoose = require('mongoose');
const { BLOOD_GROUPS, GENDERS } = require('../utils/constants');

const studentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    studentId: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    dateOfBirth: Date,
    gender: { type: String, enum: GENDERS },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    department: { type: String, trim: true },
    emergencyContact: {
      name: { type: String, trim: true },
      phone: { type: String, trim: true },
      relation: { type: String, trim: true },
    },
    bloodGroup: { type: String, enum: BLOOD_GROUPS, default: 'Unknown' },
    allergies: [{ type: String, trim: true }],
    assignedDoctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Student', studentSchema);
