const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// A time-boxed, read-only grant letting a doctor view ONE unassigned student's record.
const emergencyAccessSchema = new mongoose.Schema(
  {
    doctor: { type: ObjectId, ref: 'Doctor', required: true },
    doctorCode: { type: String, required: true },
    doctorName: { type: String, required: true },
    student: { type: ObjectId, ref: 'Student', required: true },
    studentCode: { type: String, required: true },
    studentName: { type: String, required: true },
    reason: { type: String, required: true, maxlength: 500 }, // kept here for review, never copied into audit logs
    status: { type: String, enum: ['ACTIVE', 'EXPIRED', 'REVOKED'], default: 'ACTIVE' },
    expiresAt: { type: Date, required: true },
    usedCount: { type: Number, default: 0 },
    lastUsedAt: Date,
    revokedAt: Date,
    revokedBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
emergencyAccessSchema.index({ doctor: 1, createdAt: -1 });
emergencyAccessSchema.index({ student: 1, doctor: 1, status: 1 });

module.exports = mongoose.model('EmergencyAccess', emergencyAccessSchema);
