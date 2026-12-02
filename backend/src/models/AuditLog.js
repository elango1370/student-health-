const mongoose = require('mongoose');
const { AUDIT_RESULTS, SEVERITIES } = require('../utils/constants');
const { auditRetentionDays } = require('../config/env');

const { ObjectId } = mongoose.Schema.Types;

// Append-only security record. The API offers no way to edit or delete entries.
// It stores identifiers, never passwords, tokens or medical content.
const auditLogSchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: 'User' },
    userCode: String, // human ID: STU001, DOC001
    userEmail: String,
    role: String,
    action: { type: String, required: true }, // e.g. VIEW_HEALTH_RECORD, LOGIN_FAILED, SECURITY_ALERT
    resource: String, // e.g. healthRecord, prescription, login
    targetId: String, // e.g. STU002, DOC001, a grant ID
    result: { type: String, enum: AUDIT_RESULTS, default: 'SUCCESS' },
    severity: { type: String, enum: SEVERITIES }, // SECURITY_ALERT only
    ip: String,
    userAgent: String,
    details: mongoose.Schema.Types.Mixed, // small, sanitized context
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ result: 1, createdAt: -1 });
auditLogSchema.index({ userId: 1, createdAt: -1 });
auditLogSchema.index({ userEmail: 1, action: 1, createdAt: -1 });
auditLogSchema.index({ ip: 1, action: 1, createdAt: -1 });
if (auditRetentionDays > 0) auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: auditRetentionDays * 86400 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
