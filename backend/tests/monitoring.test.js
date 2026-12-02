/**
 * Offline unit tests: suspicious-activity rules, log sanitizer, emergency-access policy.
 * No MongoDB: the audit collection is replaced by a small in-memory fake.
 *   node --test tests/monitoring.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');

// ---- in-memory stand-in for the AuditLog model (supports the few operators the rules use) ----
const store = [];
const get = (doc, path) => path.split('.').reduce((o, p) => (o == null ? undefined : o[p]), doc);
function match(doc, filter) {
  return Object.entries(filter).every(([k, cond]) => {
    const v = get(doc, k);
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      if ('$gte' in cond && !(v >= cond.$gte)) return false;
      if ('$in' in cond && !cond.$in.includes(v)) return false;
      return true;
    }
    return String(v) === String(cond);
  });
}
const FakeAuditLog = {
  countDocuments: async (f) => store.filter((d) => match(d, f)).length,
  distinct: async (field, f) => [...new Set(store.filter((d) => match(d, f)).map((d) => get(d, field)))],
  exists: async (f) => (store.find((d) => match(d, f)) ? { _id: 1 } : null),
  create: async (doc) => { const d = { createdAt: new Date(), ...doc }; store.push(d); return d; },
};

let monitor; let sanitize; let policy; let cfg;
test.before(() => {
  Object.assign(process.env, { MONGODB_URI: 'mongodb://unused/test', JWT_SECRET: 'x'.repeat(40), TURNSTILE_ENABLED: 'false' });
  const p = require.resolve('../src/models/AuditLog');
  require.cache[p] = { id: p, filename: p, loaded: true, exports: FakeAuditLog };
  cfg = require('../src/config/env').monitoring;
  monitor = require('../src/services/securityMonitor');
  sanitize = require('../src/utils/sanitize');
  policy = require('../src/services/emergencyPolicy');
});
test.beforeEach(() => { store.length = 0; cfg.enabled = true; });

const minutesAgo = (m) => new Date(Date.now() - m * 60000);
// Writes an event like auditService would, then runs the rules on it.
async function emit(e) {
  const doc = await FakeAuditLog.create({ result: 'SUCCESS', ...e });
  return monitor.evaluate(doc);
}
const alertsOf = () => store.filter((d) => d.action === 'SECURITY_ALERT');

test('brute force: the 5th failed login for one e-mail raises a HIGH alert, earlier ones do not', async () => {
  for (let i = 1; i <= 4; i++) assert.equal((await emit({ action: 'LOGIN_FAILED', result: 'FAILURE', userEmail: 'a@x.test', ip: `1.1.1.${i}` })).length, 0);
  const out = await emit({ action: 'LOGIN_FAILED', result: 'FAILURE', userEmail: 'a@x.test', ip: '1.1.1.9' });
  assert.equal(out.length, 1);
  assert.equal(out[0].details.rule, 'BRUTE_FORCE_LOGIN');
  assert.equal(out[0].severity, 'HIGH');
  assert.equal(out[0].action, 'SECURITY_ALERT');
  assert.equal(out[0].details.subject, 'a@x.test');
});

test('brute force: no duplicate alert inside the cooldown window', async () => {
  for (let i = 0; i < 8; i++) await emit({ action: 'LOGIN_FAILED', result: 'FAILURE', userEmail: 'a@x.test', ip: '2.2.2.2' });
  assert.equal(alertsOf().filter((a) => a.details.rule === 'BRUTE_FORCE_LOGIN').length, 1);
});

test('brute force: severity becomes CRITICAL at twice the threshold', async () => {
  for (let i = 0; i < 9; i++) store.push({ action: 'LOGIN_FAILED', result: 'FAILURE', userEmail: 'b@x.test', ip: '3.3.3.3', createdAt: minutesAgo(2) });
  const out = await emit({ action: 'LOGIN_FAILED', result: 'FAILURE', userEmail: 'b@x.test', ip: '3.3.3.3' });
  assert.equal(out[0].severity, 'CRITICAL');
});

test('brute force: failures older than the window are not counted', async () => {
  for (let i = 0; i < 5; i++) store.push({ action: 'LOGIN_FAILED', result: 'FAILURE', userEmail: 'c@x.test', createdAt: minutesAgo(cfg.windowMinutes + 5) });
  assert.equal((await emit({ action: 'LOGIN_FAILED', result: 'FAILURE', userEmail: 'c@x.test' })).length, 0);
});

test('credential stuffing: one IP failing against many different accounts', async () => {
  let last = [];
  for (let i = 0; i < 5; i++) last = await emit({ action: 'LOGIN_FAILED', result: 'FAILURE', userEmail: `user${i}@x.test`, ip: '9.9.9.9' });
  assert.equal(last[0].details.rule, 'CREDENTIAL_STUFFING');
  assert.equal(last[0].details.subject, '9.9.9.9');
});

test('repeated denied requests: 5 denials by one user raise REPEATED_ACCESS_DENIED', async () => {
  let out = [];
  for (let i = 0; i < 5; i++) out = await emit({ action: 'VIEW_HEALTH_RECORD', result: 'DENIED', userId: 'u1', role: 'student', targetId: 'STU002' });
  assert.equal(out.length, 1);
  assert.equal(out[0].details.rule, 'REPEATED_ACCESS_DENIED');
});

test('doctor probing: denied on 3 DIFFERENT students raises a HIGH alert; the same student 3 times does not', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await emit({ action: 'VIEW_HEALTH_RECORD', result: 'DENIED', userId: 'd1', role: 'doctor', targetId: 'STU002' })).length, 0);
  store.length = 0;
  await emit({ action: 'VIEW_HEALTH_RECORD', result: 'DENIED', userId: 'd2', role: 'doctor', targetId: 'STU002' });
  await emit({ action: 'VIEW_HEALTH_RECORD', result: 'DENIED', userId: 'd2', role: 'doctor', targetId: 'STU003' });
  const out = await emit({ action: 'VIEW_HEALTH_RECORD', result: 'DENIED', userId: 'd2', role: 'doctor', targetId: 'STU004' });
  assert.equal(out[0].details.rule, 'DOCTOR_RECORD_PROBING');
  assert.equal(out[0].severity, 'HIGH');
  assert.equal(out[0].details.message, 'Multiple unauthorized health-record access attempts');
});

test('bulk access: 20 record views in a short window raise a MEDIUM alert, 19 do not', async () => {
  for (let i = 0; i < cfg.bulkViewThreshold - 1; i++) assert.equal((await emit({ action: 'VIEW_HEALTH_RECORD', userId: 'd9', role: 'doctor', targetId: `STU${i}` })).length, 0);
  const out = await emit({ action: 'VIEW_HEALTH_RECORD', userId: 'd9', role: 'doctor', targetId: 'STU99' });
  assert.equal(out[0].details.rule, 'BULK_RECORD_ACCESS');
  assert.equal(out[0].severity, 'MEDIUM');
});

test('unauthenticated flood: many unauthenticated requests from one IP', async () => {
  let out = [];
  for (let i = 0; i < cfg.unauthThreshold; i++) out = await emit({ action: 'UNAUTHORIZED_API_REQUEST', result: 'DENIED', ip: '7.7.7.7' });
  assert.equal(out[0].details.rule, 'UNAUTHENTICATED_FLOOD');
});

test('bot protection: repeated failed Turnstile checks from one IP raise a MEDIUM alert', async () => {
  let out = [];
  for (let i = 0; i < cfg.botChallengeThreshold - 1; i++) assert.equal((await emit({ action: 'TURNSTILE_FAILED', result: 'DENIED', ip: '198.51.100.7' })).length, 0);
  out = await emit({ action: 'TURNSTILE_FAILED', result: 'DENIED', ip: '198.51.100.7' });
  assert.equal(out[0].details.rule, 'BOT_CHALLENGE_FAILURES');
  assert.equal(out[0].severity, 'MEDIUM');
  assert.equal(out[0].details.subject, '198.51.100.7');
  // a different address is counted separately
  assert.equal((await emit({ action: 'TURNSTILE_FAILED', result: 'DENIED', ip: '198.51.100.8' })).length, 0);
});

test('emergency access: frequent break-glass grants raise an alert', async () => {
  let out = [];
  for (let i = 0; i < cfg.emergencyAlertThreshold; i++) out = await emit({ action: 'EMERGENCY_ACCESS_GRANTED', userId: 'd5', role: 'doctor' });
  assert.equal(out[0].details.rule, 'EMERGENCY_ACCESS_FREQUENT');
});

test('alerts never trigger rules themselves, and monitoring can be switched off', async () => {
  assert.deepEqual(await monitor.evaluate({ action: 'SECURITY_ALERT', result: 'DENIED', userId: 'x' }), []);
  cfg.enabled = false;
  for (let i = 0; i < 6; i++) assert.deepEqual(await emit({ action: 'LOGIN_FAILED', result: 'FAILURE', userEmail: 'off@x.test' }), []);
  assert.equal(alertsOf().length, 0);
});

test('cooldown is short for demo-run events, so a presentation can be repeated', async () => {
  store.push({ action: 'SECURITY_ALERT', createdAt: minutesAgo(5), details: { rule: 'REPEATED_ACCESS_DENIED', subject: 'demo-user' } });
  for (let i = 0; i < 5; i++) store.push({ action: 'VIEW_HEALTH_RECORD', result: 'DENIED', userId: 'demo-user', role: 'student', createdAt: minutesAgo(1) });
  const real = await monitor.evaluate({ action: 'VIEW_HEALTH_RECORD', result: 'DENIED', userId: 'demo-user', role: 'student', details: {} });
  assert.equal(real.length, 0); // real traffic: still inside the 10 minute cooldown
  const demo = await monitor.evaluate({ action: 'VIEW_HEALTH_RECORD', result: 'DENIED', userId: 'demo-user', role: 'student', details: { demo: true } });
  assert.equal(demo.length, 1);
  assert.equal(demo[0].details.demo, true);
});

// ---------------- sanitizer ----------------
test('sanitizer: secrets are redacted at any depth, long text is cut, dates are ISO strings', () => {
  const out = sanitize.sanitizeDetails({ reason: 'x'.repeat(500), password: 'hunter2', nested: { jwt: 'abc', ok: 1, deeper: { Authorization: 'Bearer z' } }, list: [{ token: 't' }], at: new Date(0) });
  assert.equal(out.password, '[redacted]');
  assert.equal(out.nested.jwt, '[redacted]');
  assert.equal(out.nested.ok, 1);
  assert.equal(out.nested.deeper.Authorization, '[redacted]');
  assert.equal(out.list[0].token, '[redacted]');
  assert.ok(out.reason.length <= 201);
  assert.equal(out.at, '1970-01-01T00:00:00.000Z');
  assert.equal(JSON.stringify(out).includes('hunter2'), false);
  assert.equal(sanitize.sanitizeDetails(undefined), undefined);
});

test('sanitizer: client-supplied identifiers are normalised before logging', () => {
  assert.equal(sanitize.safeId('stu002'), 'STU002');
  assert.equal(sanitize.safeId('<script>alert(1)</script>'), 'INVALID_ID');
  assert.equal(sanitize.safeId('A'.repeat(50)), 'INVALID_ID');
  assert.equal(sanitize.safeId(undefined), 'INVALID_ID');
});

// ---------------- emergency policy ----------------
test('emergency policy: reason must be present and a sensible length', () => {
  assert.ok(policy.validateReason(undefined));
  assert.ok(policy.validateReason('too short'));
  assert.ok(policy.validateReason('x'.repeat(501)));
  assert.equal(policy.validateReason('Student collapsed at the sports ground'), null);
});

test('emergency policy: grants expire on time and revocation wins', () => {
  const now = new Date('2026-01-01T10:00:00Z');
  const expiry = policy.expiryFrom(now, 30);
  assert.equal(expiry.toISOString(), '2026-01-01T10:30:00.000Z');
  const grant = { status: 'ACTIVE', expiresAt: expiry };
  assert.equal(policy.effectiveStatus(grant, new Date('2026-01-01T10:29:59Z')), 'ACTIVE');
  assert.equal(policy.effectiveStatus(grant, new Date('2026-01-01T10:30:00Z')), 'EXPIRED');
  assert.equal(policy.isUsable({ ...grant, status: 'REVOKED' }, now), false);
  assert.equal(policy.effectiveStatus({ status: 'EXPIRED', expiresAt: expiry }, now), 'EXPIRED');
});

test('emergency policy: access is never unlimited (concurrent and daily caps)', () => {
  const limits = { maxActivePerDoctor: 2, maxPerDay: 5 };
  assert.equal(policy.checkLimits({ activeCount: 1, dayCount: 1 }, limits), null);
  assert.match(policy.checkLimits({ activeCount: 2, dayCount: 2 }, limits), /maximum number of active/);
  assert.match(policy.checkLimits({ activeCount: 0, dayCount: 5 }, limits), /Daily/);
});
