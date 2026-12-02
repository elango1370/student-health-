const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const v = require('../utils/validate');
const Student = require('../models/Student');
const Doctor = require('../models/Doctor');
const AuditLog = require('../models/AuditLog');
const { monitoring } = require('../config/env');
const { signToken } = require('../services/tokenService');
const { logAudit } = require('../services/auditService');
const harness = require('../services/demoHarness');

const SCENARIOS = [
  { id: 1, title: "Student opens their own record", expected: 'ALLOWED', explain: 'Own studentId matches the signed-in student.' },
  { id: 2, title: "Student opens another student's record", expected: 'DENIED', explain: 'Changing the ID in the request does not help: ownership is checked on the server.' },
  { id: 3, title: 'Doctor opens an assigned student', expected: 'ALLOWED', explain: 'The student is assigned to this doctor.' },
  { id: 4, title: 'Doctor opens an unassigned student', expected: 'DENIED', explain: 'Least privilege: a doctor sees only their own students.' },
  { id: 5, title: 'Student tries an admin page (API)', expected: 'DENIED', explain: 'The admin area only admits the admin role.' },
  { id: 6, title: 'Unauthenticated request to a protected resource', expected: 'DENIED', explain: 'Deny by default: no session, no entry.' },
  { id: 7, title: 'Repeated unauthorized requests', expected: 'ALERT', explain: 'Many denials in a short time trigger a SECURITY_ALERT.' },
];

// Demo mode may act ONLY as accounts flagged isDemo by the seed script. Real users are never impersonated.
async function buildPlan() {
  const [students, doctors] = await Promise.all([
    Student.find().populate('user', 'email role isActive isDemo').lean(),
    Doctor.find().populate('user', 'email role isActive isDemo').lean(),
  ]);
  const demoStudents = students.filter((s) => s.user?.isDemo && s.user.isActive);
  for (const doctor of doctors.filter((d) => d.user?.isDemo && d.user.isActive)) {
    const own = demoStudents.find((s) => String(s.assignedDoctor) === String(doctor._id));
    const other = demoStudents.find((s) => String(s.assignedDoctor) !== String(doctor._id));
    if (own && other) return { doctor, student: own, other };
  }
  return null;
}

const layerOf = (status, audit) => {
  if (status === 200) return 'Nothing stopped it: every layer allowed the request';
  if (status === 401) return 'JWT authentication (deny by default)';
  if (status === 403 && audit?.action === 'ROLE_VIOLATION') return 'Role authorization (requireRole / requireAdmin)';
  if (status === 403) return 'Resource authorization (own record / assigned student)';
  return `HTTP ${status}`;
};

exports.list = (_req, res) => {
  res.status(200).json({
    enabled: true,
    scenarios: SCENARIOS,
    alertRule: { denials: monitoring.deniedThreshold, windowMinutes: monitoring.windowMinutes },
  });
};

exports.run = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const ids = b.scenario === 'all' ? SCENARIOS.map((s) => s.id) : [Number(b.scenario)];
  if (ids.some((n) => !Number.isInteger(n) || n < 1 || n > SCENARIOS.length)) throw new ApiError(400, 'Unknown scenario');

  const plan = await buildPlan();
  if (!plan) throw new ApiError(409, 'Demo mode needs the seeded demo accounts (run "npm run seed"): two demo students and a demo doctor assigned to only one of them.');

  const base = await harness.start();
  const call = async (actor, path) => {
    const headers = { 'x-demo-key': harness.key() };
    if (actor) {
      headers.Authorization = `Bearer ${signToken({ id: String(actor.user._id), role: actor.user.role }, '2m')}`;
    }
    const r = await fetch(base + path, { headers });
    let body = null;
    try { body = await r.json(); } catch { /* empty */ }
    return { status: r.status, body };
  };
  const latestAudit = (filter, since) => AuditLog.findOne({ ...filter, createdAt: { $gte: since } }).sort({ createdAt: -1 }).lean();
  const pick = (a) => a && { action: a.action, result: a.result, role: a.role, userCode: a.userCode, targetId: a.targetId, severity: a.severity, at: a.createdAt };

  const recordUrl = (s) => `/api/students/${s.studentId}/health-record`;
  const runners = {
    1: () => call(plan.student, recordUrl(plan.student)),
    2: () => call(plan.student, recordUrl(plan.other)),
    3: () => call(plan.doctor, `/api/doctors/students/${plan.student.studentId}/health-record`),
    4: () => call(plan.doctor, `/api/doctors/students/${plan.other.studentId}/health-record`),
    5: () => call(plan.student, '/api/admin/stats'),
    6: () => call(null, recordUrl(plan.student)),
  };

  const results = [];
  for (const id of ids) {
    const scenario = SCENARIOS.find((s) => s.id === id);
    const started = new Date();
    let out;

    if (id === 7) {
      let last;
      for (let i = 0; i < monitoring.deniedThreshold + 1; i++) last = await call(plan.student, recordUrl(plan.other));
      // Look slightly before the start: a recent alert may already exist (cooldown), which is also a valid outcome.
      const alert = await latestAudit({ action: 'SECURITY_ALERT', userId: plan.student.user._id }, new Date(started - 60 * 1000));
      out = {
        status: last.status,
        actual: alert ? 'ALERT' : 'NO ALERT',
        audit: pick(alert),
        stoppedBy: 'Every request was denied; the monitoring rules then raised the alert',
        note: alert ? `${monitoring.deniedThreshold + 1} denied requests -> SECURITY_ALERT (${alert.details?.rule}, severity ${alert.severity}).` : 'No alert was raised. Is SECURITY_MONITORING_ENABLED=true?',
      };
    } else {
      const r = await runners[id]();
      const audit = await latestAudit(id === 6 ? { action: 'UNAUTHORIZED_API_REQUEST' } : { userId: (id <= 2 || id === 5 ? plan.student : plan.doctor).user._id, action: { $ne: 'SECURITY_ALERT' } }, started);
      out = {
        status: r.status,
        actual: r.status === 200 ? 'ALLOWED' : 'DENIED',
        audit: pick(audit),
        stoppedBy: layerOf(r.status, audit),
        note: r.status === 200 ? 'Request succeeded and was recorded in the audit log.' : r.body?.message,
      };
    }
    results.push({ id, title: scenario.title, expected: scenario.expected, explain: scenario.explain, httpStatus: out.status, actual: out.actual, passed: out.actual === scenario.expected, stoppedBy: out.stoppedBy, note: out.note, audit: out.audit });
  }

  await logAudit(req, { action: 'DEMO_SCENARIO_RUN', resource: 'demo', details: { scenarios: ids, passed: results.filter((r) => r.passed).length, of: results.length } });
  res.status(200).json({ actors: { student: plan.student.studentId, otherStudent: plan.other.studentId, doctor: plan.doctor.doctorId }, results });
});
