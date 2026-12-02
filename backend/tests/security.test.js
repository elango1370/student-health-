/**
 * Integration tests. They run against a RUNNING API and a SEEDED database:
 *   1) npm run seed   2) npm run dev (other terminal)   3) npm test
 * Cloudflare Turnstile: with the dummy test keys from .env.example the server accepts the dummy token below, so these
 * tests work as-is (the server needs internet access to reach Cloudflare's siteverify). With TURNSTILE_ENABLED=false the
 * token is simply ignored. The verification logic itself is covered offline by tests/turnstile.test.js.
 * Override the API location with TEST_API_URL (default http://localhost:5000/api).
 * Tip: the API rate-limits logins (50 per 15 min per IP) and caps emergency grants per doctor (5/day). If a re-run
 * hits 429, restart the API and run `npm run seed` again.
 * If you changed the seed e-mails, set SEED_*_EMAIL in backend/.env: the tests read the same variables.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const BASE = process.env.TEST_API_URL || 'http://localhost:5000/api';
const E = {
  admin: process.env.SEED_ADMIN_EMAIL || 'admin@school.test',
  doctor: process.env.SEED_DOCTOR_EMAIL || 'doctor@school.test',
  student: process.env.SEED_STUDENT_EMAIL || 'student@school.test',
};
const run = Date.now();
const NEW_STUDENT = { name: 'Test Student', email: `new.student.${run}@school.test`, password: 'Secret123' };
const ctx = {};

// What Cloudflare's dummy test site keys produce. Real keys would reject it, so these tests are for development setups.
const DUMMY_TURNSTILE_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

// `bare: true` sends the body exactly as given (used to test the Turnstile check itself).
async function call(method, url, { token, body, bare = false } = {}) {
  if (!bare && body && (url === '/auth/login' || url === '/auth/register')) body = { turnstileToken: DUMMY_TURNSTILE_TOKEN, ...body };
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  return { status: res.status, data, headers: res.headers };
}
async function login(portal, email, password) {
  const r = await call('POST', '/auth/login', { body: { portal, email, password } });
  assert.equal(r.status, 200, `login failed for ${email}: ${JSON.stringify(r.data)}`);
  return r.data.token;
}
// Mint a token exactly like the server would (needs the same JWT_SECRET): used to simulate expired / forged tokens.
const mint = (claims, opts = {}) =>
  jwt.sign(claims, process.env.JWT_SECRET, { algorithm: 'HS256', issuer: 'zt-health-api', audience: 'zt-health-web', ...opts });

test('1. student registration works (and ignores a role sent by the client)', async () => {
  const r = await call('POST', '/auth/register', { body: { ...NEW_STUDENT, role: 'admin' } });
  assert.equal(r.status, 201);
  assert.equal(r.data.user.role, 'student');
  assert.match(r.data.user.studentId, /^STU\d+$/);
  ctx.newStudentId = r.data.user.studentId;
  ctx.newStudentToken = r.data.token;
});

test('1b. duplicate registration and weak passwords are rejected with 400', async () => {
  assert.equal((await call('POST', '/auth/register', { body: NEW_STUDENT })).status, 400);
  assert.equal((await call('POST', '/auth/register', { body: { ...NEW_STUDENT, email: `w${run}@school.test`, password: 'short' } })).status, 400);
});

test('2. each role logs in through its OWN portal', async () => {
  ctx.student = await login('student', E.student, 'Student@12345');
  ctx.doctor = await login('doctor', E.doctor, 'Doctor@12345');
  ctx.admin = await login('admin', E.admin, 'Admin@12345');
});

test('2b. wrong password -> 401, missing/invalid portal -> 400, injection object -> 400', async () => {
  assert.equal((await call('POST', '/auth/login', { body: { portal: 'student', email: E.student, password: 'wrong-password1' } })).status, 401);
  assert.equal((await call('POST', '/auth/login', { body: { email: E.student, password: 'Student@12345' } })).status, 400);
  assert.equal((await call('POST', '/auth/login', { body: { portal: 'superuser', email: E.student, password: 'Student@12345' } })).status, 400);
  assert.equal((await call('POST', '/auth/login', { body: { portal: 'student', email: { $ne: '' }, password: { $ne: '' } } })).status, 400);
});

test('2c. correct password on the WRONG portal is refused (403) and gives no token', async () => {
  for (const [portal, email, pw] of [['admin', E.student, 'Student@12345'], ['student', E.doctor, 'Doctor@12345'], ['doctor', E.admin, 'Admin@12345']]) {
    const r = await call('POST', '/auth/login', { body: { portal, email, password: pw } });
    assert.equal(r.status, 403, `${email} via ${portal} portal`);
    assert.equal(r.data.token, undefined);
  }
});

test('3. student reads only their own record (STU001)', async () => {
  const me = await call('GET', '/auth/me', { token: ctx.student });
  assert.equal(me.data.user.studentId, 'STU001');
  const r = await call('GET', '/students/STU001/health-record', { token: ctx.student });
  assert.equal(r.status, 200);
  assert.equal(r.data.student.studentId, 'STU001');
  assert.equal((await call('GET', '/students/profile', { token: ctx.student })).status, 200);
});

test('4. student cannot access another student\'s record by changing the ID', async () => {
  for (const id of ['STU002', 'stu002', ctx.newStudentId]) {
    const r = await call('GET', `/students/${id}/health-record`, { token: ctx.student });
    assert.equal(r.status, 403, `expected 403 for ${id}`);
    assert.equal(r.data.student, undefined);
  }
});

test('5. doctor can access assigned students and add records', async () => {
  const list = await call('GET', '/doctors/students', { token: ctx.doctor });
  assert.deepEqual(list.data.students.map((s) => s.studentId), ['STU001']);
  assert.equal((await call('GET', '/doctors/students/STU001/health-record', { token: ctx.doctor })).status, 200);
  assert.equal((await call('POST', '/doctors/students/STU001/medical-notes', { token: ctx.doctor, body: { note: 'Test note', diagnosis: 'Test' } })).status, 201);
  assert.equal((await call('POST', '/prescriptions', { token: ctx.doctor, body: { studentId: 'STU001', medication: 'Paracetamol', dosage: '500mg', frequency: 'Twice daily' } })).status, 201);
  assert.equal((await call('POST', '/doctors/students/STU001/vaccinations', { token: ctx.doctor, body: { vaccine: 'Flu', dateAdministered: '2026-01-15' } })).status, 201);
});

test('6. doctor cannot access unassigned or unknown students (same 403)', async () => {
  for (const id of ['STU002', ctx.newStudentId]) {
    assert.equal((await call('GET', `/doctors/students/${id}/health-record`, { token: ctx.doctor })).status, 403);
    assert.equal((await call('POST', `/doctors/students/${id}/medical-notes`, { token: ctx.doctor, body: { note: 'x' } })).status, 403);
    assert.equal((await call('POST', '/prescriptions', { token: ctx.doctor, body: { studentId: id, medication: 'x', dosage: 'x', frequency: 'x' } })).status, 403);
  }
  // An unknown ID gets the SAME answer as an unassigned one, so student IDs cannot be enumerated.
  assert.equal((await call('GET', '/doctors/students/STU999/health-record', { token: ctx.doctor })).status, 403);
});

test('7. cross-portal API access is denied: doctor/student -> admin, student -> doctor, doctor -> student', async () => {
  for (const url of ['/admin/users', '/admin/stats', '/admin/doctors', '/admin/audit-logs']) {
    assert.equal((await call('GET', url, { token: ctx.doctor })).status, 403, `doctor ${url}`);
    assert.equal((await call('GET', url, { token: ctx.student })).status, 403, `student ${url}`);
  }
  assert.equal((await call('POST', '/admin/assignments', { token: ctx.doctor, body: { studentId: 'STU002', doctorId: 'DOC001' } })).status, 403);
  assert.equal((await call('GET', '/doctors/students', { token: ctx.student })).status, 403);
  assert.equal((await call('GET', '/students/profile', { token: ctx.doctor })).status, 403);
});

test('8. admin functions work (stats, lists, create doctor, assign / unassign)', async () => {
  const t = ctx.admin;
  for (const url of ['/admin/stats', '/admin/users', '/admin/students', '/admin/doctors', '/admin/audit-logs', '/admin/assignments']) {
    assert.equal((await call('GET', url, { token: t })).status, 200, url);
  }
  const created = await call('POST', '/admin/doctors', { token: t, body: { name: 'Dr. Test', email: `dr.${run}@school.test`, password: 'Doctor123', specialization: 'ENT' } });
  assert.equal(created.status, 201);
  assert.equal((await call('POST', '/admin/assignments', { token: t, body: { studentId: ctx.newStudentId, doctorId: 'DOC001' } })).status, 200);
  assert.equal((await call('GET', `/doctors/students/${ctx.newStudentId}/health-record`, { token: ctx.doctor })).status, 200); // assignment drives access
  assert.equal((await call('DELETE', `/admin/assignments/${ctx.newStudentId}`, { token: t })).status, 200);
  assert.equal((await call('GET', `/doctors/students/${ctx.newStudentId}/health-record`, { token: ctx.doctor })).status, 403);
});

test('9. invalid, tampered and alg=none JWTs are rejected (401)', async () => {
  assert.equal((await call('GET', '/auth/me', { token: 'not.a.jwt' })).status, 401);
  const tampered = ctx.student.slice(0, -4) + (ctx.student.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  assert.equal((await call('GET', '/students/STU001/health-record', { token: tampered })).status, 401);
  const noneAlg = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: 'x', role: 'admin' })).toString('base64url')}.`;
  assert.equal((await call('GET', '/admin/users', { token: noneAlg })).status, 401);
});

test('10. expired JWT is rejected (401)', async () => {
  const me = await call('GET', '/auth/me', { token: ctx.student });
  const expired = mint({ sub: me.data.user.id, role: 'student', exp: Math.floor(Date.now() / 1000) - 60 });
  const r = await call('GET', '/students/STU001/health-record', { token: expired });
  assert.equal(r.status, 401);
  assert.match(r.data.message, /expired/i);
});

test('10b. a token with a forged role claim, or foreign issuer/audience, is rejected (401)', async () => {
  const me = await call('GET', '/auth/me', { token: ctx.student });
  const id = me.data.user.id;
  assert.equal((await call('GET', '/admin/users', { token: mint({ sub: id, role: 'admin' }, { expiresIn: '5m' }) })).status, 401);
  assert.equal((await call('GET', '/auth/me', { token: mint({ sub: id, role: 'student' }, { expiresIn: '5m', issuer: 'someone-else' }) })).status, 401);
  assert.equal((await call('GET', '/auth/me', { token: mint({ sub: id, role: 'student' }, { expiresIn: '5m', audience: 'another-app' }) })).status, 401);
});

test('11. missing JWT is rejected (401) on every protected route, including unknown ones (deny by default)', async () => {
  for (const url of ['/auth/me', '/students/profile', '/students/STU001/health-record', '/doctors/students', '/admin/stats', '/appointments', '/prescriptions', '/security/posture', '/this/route/does/not/exist']) {
    assert.equal((await call('GET', url)).status, 401, url);
  }
  assert.equal((await call('GET', '/health')).status, 200); // the only open GET
});

test('12. public config tells the browser whether to show Turnstile, and never leaks the secret key', async () => {
  const r = await call('GET', '/auth/config'); // public: no token needed
  assert.equal(r.status, 200);
  assert.equal(typeof r.data.turnstile.enabled, 'boolean');
  if (r.data.turnstile.enabled) assert.ok(r.data.turnstile.siteKey);
  const blob = JSON.stringify(r.data).toLowerCase();
  assert.equal(blob.includes('secret'), false);
  if (process.env.TURNSTILE_SECRET_KEY) assert.equal(blob.includes(process.env.TURNSTILE_SECRET_KEY.toLowerCase()), false);
  ctx.turnstileOn = r.data.turnstile.enabled;
});

test('12b. Turnstile: login and registration are refused without a token, and the refusal is audited', async (t) => {
  if (!ctx.turnstileOn) return t.skip('Turnstile is off on the server');
  const login = await call('POST', '/auth/login', { bare: true, body: { portal: 'student', email: E.student, password: 'Student@12345' } });
  assert.equal(login.status, 400);
  assert.equal(login.data.token, undefined);
  const reg = await call('POST', '/auth/register', { bare: true, body: { name: 'No Token', email: `notoken.${run}@school.test`, password: 'Secret123' } });
  assert.equal(reg.status, 400);
  // junk of the wrong type is rejected too
  assert.equal((await call('POST', '/auth/login', { bare: true, body: { portal: 'student', email: E.student, password: 'x', turnstileToken: { $ne: '' } } })).status, 400);
  // nothing was created, and the failures are in the audit log (only the admin can read it)
  const events = await call('GET', '/admin/security/events?action=TURNSTILE_FAILED&hours=1&limit=50', { token: ctx.admin });
  assert.ok(events.data.logs.length >= 3, 'expected TURNSTILE_FAILED audit entries');
  assert.equal(JSON.stringify(events.data.logs).includes(DUMMY_TURNSTILE_TOKEN), false);
  assert.equal((await call('POST', '/auth/login', { body: { portal: 'student', email: `notoken.${run}@school.test`, password: 'Secret123' } })).status, 401); // account does not exist
});


// ======================= Phase 3: audit, monitoring, emergency access, least privilege =======================

test('16. a denied access is audited with who, what, target and result, and no secrets', async () => {
  const r = await call('GET', '/admin/security/events?action=VIEW_HEALTH_RECORD&result=DENIED&hours=1&limit=100', { token: ctx.admin });
  assert.equal(r.status, 200);
  const hit = r.data.logs.find((l) => l.role === 'student' && l.userCode === 'STU001' && l.targetId === 'STU002');
  assert.ok(hit, 'expected a VIEW_HEALTH_RECORD / DENIED entry for STU001 -> STU002');
  assert.equal(hit.result, 'DENIED');
  assert.ok(hit.createdAt && hit.ip);
  const blob = JSON.stringify(r.data.logs).toLowerCase();
  for (const word of ['passwordhash', 'bearer ', 'eyj', 'jwt_secret']) assert.equal(blob.includes(word), false, `audit data must not contain "${word}"`);
});

test('17. logins and failed logins are audited', async () => {
  const r = await call('GET', '/admin/security/events?group=auth&hours=1&limit=200', { token: ctx.admin });
  const actions = new Set(r.data.logs.map((l) => l.action));
  assert.ok(actions.has('LOGIN_SUCCESS') && actions.has('LOGIN_FAILED'));
  assert.equal((await call('GET', '/admin/security/events?action=not-valid', { token: ctx.admin })).status, 400);
  assert.equal((await call('GET', '/admin/security/events?result=NOPE', { token: ctx.admin })).status, 400);
});

test('18. 5 failed logins for one e-mail -> BRUTE_FORCE_LOGIN alert and "Suspicious" status', async () => {
  const email = `bf.${run}@school.test`;
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/auth/login', { body: { portal: 'student', email, password: 'Wrong-pass1' } })).status, 401);
  const alerts = await call('GET', '/admin/security/alerts?hours=1', { token: ctx.admin });
  const alert = alerts.data.alerts.find((a) => a.details.rule === 'BRUTE_FORCE_LOGIN' && a.details.subject === email);
  assert.ok(alert, 'expected a BRUTE_FORCE_LOGIN alert');
  assert.equal(alert.action, 'SECURITY_ALERT');
  assert.equal(alert.severity, 'HIGH');
  const failed = await call('GET', '/admin/security/failed-logins?hours=1', { token: ctx.admin });
  const row = failed.data.accounts.find((a) => a.email === email);
  assert.equal(row.attempts, 5);
  assert.equal(row.status, 'Suspicious');
});

test('19. repeated unauthorized record requests -> REPEATED_ACCESS_DENIED alert', async () => {
  const probe = await call('POST', '/auth/register', { body: { name: 'Probe Student', email: `probe.${run}@school.test`, password: 'Secret123' } });
  assert.equal(probe.status, 201);
  for (let i = 0; i < 6; i++) assert.equal((await call('GET', '/students/STU001/health-record', { token: probe.data.token })).status, 403);
  const alerts = await call('GET', '/admin/security/alerts?hours=1', { token: ctx.admin });
  assert.ok(alerts.data.alerts.find((a) => a.details.rule === 'REPEATED_ACCESS_DENIED' && a.userEmail === `probe.${run}@school.test`));
  const sum = await call('GET', '/admin/security/summary?hours=1', { token: ctx.admin });
  assert.ok(sum.data.totals.deniedRequests >= 6);
  assert.ok(sum.data.totals.suspiciousActivity >= 1);
  assert.ok(Array.isArray(sum.data.series) && sum.data.series.length >= 1);
});

test('20. doctor probing several unassigned students -> DOCTOR_RECORD_PROBING (HIGH) alert', async () => {
  for (const id of ['STU002', ctx.newStudentId, 'STU998']) assert.equal((await call('GET', `/doctors/students/${id}/health-record`, { token: ctx.doctor })).status, 403);
  const alerts = await call('GET', '/admin/security/alerts?hours=1', { token: ctx.admin });
  const a = alerts.data.alerts.find((x) => x.details.rule === 'DOCTOR_RECORD_PROBING' && x.role === 'doctor');
  assert.ok(a, 'expected a DOCTOR_RECORD_PROBING alert');
  assert.equal(a.severity, 'HIGH');
});

test('21. security dashboard APIs are admin-only', async () => {
  for (const url of ['/admin/security/summary', '/admin/security/events', '/admin/security/failed-logins', '/admin/security/alerts', '/admin/emergency-access']) {
    assert.equal((await call('GET', url, { token: ctx.student })).status, 403, `student ${url}`);
    assert.equal((await call('GET', url, { token: ctx.doctor })).status, 403, `doctor ${url}`);
    assert.equal((await call('GET', url)).status, 401, `anonymous ${url}`);
  }
});

test('22. emergency access: bounded, read-only, audited, revocable', async (t) => {
  const post = (body, token = ctx.doctor) => call('POST', '/doctors/emergency-access', { token, body });
  const reason = 'Student collapsed during sports day; own doctor unreachable';

  assert.equal((await post({ studentId: 'STU002', reason: 'short' })).status, 400); // reason too short
  assert.equal((await post({ studentId: 'STU001', reason })).status, 400); // already assigned: not needed
  assert.equal((await post({ studentId: 'NOPE999', reason })).status, 400); // unknown target
  assert.equal((await post({ studentId: 'STU002', reason }, ctx.student)).status, 403); // only doctors
  assert.equal((await call('GET', '/doctors/emergency/students/STU002/health-record', { token: ctx.doctor })).status, 403); // no grant yet

  const grant = await post({ studentId: 'STU002', reason });
  if (grant.status === 429) return t.skip('daily emergency cap reached from earlier runs: run "npm run seed" to reset');
  assert.equal(grant.status, 201);
  assert.equal(grant.data.grant.status, 'ACTIVE');
  assert.ok(new Date(grant.data.grant.expiresAt) > new Date());
  assert.equal((await post({ studentId: 'STU002', reason })).status, 400); // no stacking / extending

  const rec = await call('GET', '/doctors/emergency/students/STU002/health-record', { token: ctx.doctor });
  assert.equal(rec.status, 200);
  assert.equal(rec.data.emergency.readOnly, true);
  assert.equal(rec.data.student.studentId, 'STU002');

  // The grant does NOT widen normal access, and it is read-only.
  assert.equal((await call('GET', '/doctors/students/STU002/health-record', { token: ctx.doctor })).status, 403);
  assert.equal((await call('POST', '/doctors/students/STU002/medical-notes', { token: ctx.doctor, body: { note: 'x' } })).status, 403);
  assert.equal((await call('POST', '/prescriptions', { token: ctx.doctor, body: { studentId: 'STU002', medication: 'x', dosage: 'x', frequency: 'x' } })).status, 403);
  // ...and only for that one student.
  assert.equal((await call('GET', `/doctors/emergency/students/${ctx.newStudentId}/health-record`, { token: ctx.doctor })).status, 403);

  // Audited, without the free-text reason.
  const ev = await call('GET', '/admin/security/events?hours=1&limit=200', { token: ctx.admin });
  const actions = new Set(ev.data.logs.map((l) => l.action));
  for (const a of ['EMERGENCY_ACCESS_GRANTED', 'EMERGENCY_ACCESS_USED', 'EMERGENCY_ACCESS_DENIED']) assert.ok(actions.has(a), `missing audit event ${a}`);
  assert.equal(JSON.stringify(ev.data.logs).includes('sports day'), false, 'reason text must not be copied into audit logs');

  // Admin oversight and revocation.
  const list = await call('GET', '/admin/emergency-access?status=ACTIVE', { token: ctx.admin });
  const mine = list.data.grants.find((g) => g.id === grant.data.grant.id);
  assert.ok(mine && mine.reason.includes('sports day'));
  assert.equal((await call('POST', `/admin/emergency-access/${mine.id}/revoke`, { token: ctx.admin })).status, 200);
  assert.equal((await call('GET', '/doctors/emergency/students/STU002/health-record', { token: ctx.doctor })).status, 403);
  assert.equal((await call('POST', `/admin/emergency-access/${mine.id}/revoke`, { token: ctx.admin })).status, 400); // already revoked
});

test('23. least privilege: admin gets no medical fields; API responses are not cacheable', async () => {
  const students = await call('GET', '/admin/students', { token: ctx.admin });
  assert.equal(students.status, 200);
  const first = students.data.students[0];
  for (const field of ['bloodGroup', 'allergies', 'address', 'phone', 'dateOfBirth', 'emergencyContact']) assert.equal(field in first, false, `admin must not see ${field}`);
  const appts = await call('GET', '/appointments', { token: ctx.admin });
  assert.equal(appts.status, 200);
  for (const a of appts.data.appointments) assert.equal('reason' in a || 'notes' in a, false);
  assert.equal((await call('GET', '/admin/stats', { token: ctx.admin })).headers.get('cache-control'), 'no-store');
  // Admin has no route to medical content.
  assert.equal((await call('GET', '/students/STU001/health-record', { token: ctx.admin })).status, 403);
  assert.equal((await call('GET', '/prescriptions', { token: ctx.admin })).status, 403);
});

test('24. security status card reports real state', async () => {
  const r = await call('GET', '/security/posture', { token: ctx.student });
  assert.equal(r.status, 200);
  const keys = r.data.items.map((i) => i.key);
  assert.deepEqual(keys, ['authentication', 'bot', 'role', 'resource', 'audit', 'monitoring']);
  const byKey = Object.fromEntries(r.data.items.map((i) => [i.key, i.state]));
  assert.equal(byKey.audit, 'ACTIVE');
  // Honest about the bot check: INACTIVE when off, DEGRADED with Cloudflare's dummy keys (every challenge passes), ACTIVE with real keys.
  assert.ok(['INACTIVE', 'DEGRADED', 'ACTIVE'].includes(byKey.bot));
  if (!ctx.turnstileOn) assert.equal(byKey.bot, 'INACTIVE');
});

test('25. demo mode (only when DEMO_MODE_ENABLED=true on the server): every scenario matches its expectation', async (t) => {
  const list = await call('GET', '/admin/demo/scenarios', { token: ctx.admin });
  if (list.status === 404) return t.skip('demo mode is off on the server');
  assert.equal(list.status, 200);
  assert.equal((await call('GET', '/admin/demo/scenarios', { token: ctx.student })).status, 403);
  const r = await call('POST', '/admin/demo/run', { token: ctx.admin, body: { scenario: 'all' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.results.length, 7);
  for (const s of r.data.results) assert.equal(s.passed, true, `scenario ${s.id} (${s.title}) expected ${s.expected} but was ${s.actual}`);
});

test('26. logout works', async () => {
  assert.equal((await call('POST', '/auth/logout', { token: ctx.newStudentToken })).status, 200);
});

test('27. a disabled account loses access immediately, even with a still-valid token', async () => {
  const users = await call('GET', '/admin/users?role=student', { token: ctx.admin });
  const target = users.data.users.find((u) => u.email === NEW_STUDENT.email);
  assert.equal((await call('GET', '/auth/me', { token: ctx.newStudentToken })).status, 200);
  assert.equal((await call('PATCH', `/admin/users/${target._id}/status`, { token: ctx.admin, body: { isActive: false } })).status, 200);
  assert.equal((await call('GET', '/auth/me', { token: ctx.newStudentToken })).status, 401);
  assert.equal((await call('PATCH', `/admin/users/${target._id}/status`, { token: ctx.admin, body: { isActive: true } })).status, 200);
});

test('28. passwords are stored as bcrypt hashes', async () => {
  assert.ok(process.env.MONGODB_URI, 'MONGODB_URI is needed for this check (backend/.env)');
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const docs = await mongoose.connection.collection('users').find({}).toArray();
    assert.ok(docs.length >= 4);
    for (const u of docs) {
      assert.match(u.passwordHash, /^\$2[aby]\$12\$/, `${u.email} is not a bcrypt hash`);
      assert.equal(u.password, undefined);
    }
    assert.notEqual(docs.find((u) => u.email === NEW_STUDENT.email).passwordHash, NEW_STUDENT.password);
  } finally {
    await mongoose.disconnect();
  }
});
