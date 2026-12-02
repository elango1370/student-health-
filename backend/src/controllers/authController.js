const bcrypt = require('bcrypt');
const User = require('../models/User');
const Student = require('../models/Student');
const HealthRecord = require('../models/HealthRecord');
const Counter = require('../models/Counter');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validate');
const { BLOOD_GROUPS, GENDERS, ROLES } = require('../utils/constants');
const { signToken, sessionUser } = require('../services/tokenService');
const { logAudit } = require('../services/auditService');
const { turnstile } = require('../config/env');

// Compared against when the email is unknown so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// POST /api/auth/register  (students only. The role is never read from the request.)
exports.register = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const name = v.text(b.name, 'name', { max: 100 });
  const email = v.email(b.email);
  const plainPassword = v.password(b.password);
  const dateOfBirth = v.date(b.dateOfBirth, 'dateOfBirth', { required: false });
  if (dateOfBirth && dateOfBirth > new Date()) throw new ApiError(400, 'dateOfBirth cannot be in the future');
  const gender = v.oneOf(b.gender, 'gender', GENDERS, { required: false });
  const phone = v.text(b.phone, 'phone', { required: false, max: 30 });
  const department = v.text(b.department, 'department', { required: false, max: 100 });
  const bloodGroup = v.oneOf(b.bloodGroup, 'bloodGroup', BLOOD_GROUPS, { required: false }) || 'Unknown';
  const allergies = v.stringList(b.allergies, 'allergies') || [];

  if (await User.exists({ email })) throw new ApiError(400, 'An account with this email already exists');

  const user = await User.create({ name, email, passwordHash: await User.hashPassword(plainPassword), role: 'student' });
  try {
    const student = await Student.create({
      user: user._id,
      studentId: await Counter.nextId('STU'),
      name,
      email,
      dateOfBirth,
      gender,
      phone,
      department,
      bloodGroup,
      allergies,
    });
    await HealthRecord.create({ student: student._id });
  } catch (err) {
    await User.findByIdAndDelete(user._id); // don't leave an orphan login behind
    throw err;
  }

  await logAudit(req, { action: 'REGISTER', actor: user, resource: 'user', targetId: user.id });
  res.status(201).json({ message: 'Registration successful', token: signToken(user), user: await sessionUser(user) });
});

// POST /api/auth/login   body: { portal: 'student' | 'doctor' | 'admin', email, password }
// Each role has its own login portal. A correct password for the WRONG portal is refused.
exports.login = asyncHandler(async (req, res) => {
  const b = v.bodyOf(req);
  const portal = v.oneOf(b.portal, 'portal', ROLES);
  // Only plain strings are accepted, so operator objects like {"$ne": ""} can never reach the query.
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase().slice(0, 254) : '';
  const plainPassword = typeof b.password === 'string' ? b.password : '';
  if (!email || !plainPassword) throw new ApiError(400, 'Email and password are required');

  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordOk = await bcrypt.compare(plainPassword, user ? user.passwordHash : DUMMY_HASH);

  if (!user || !passwordOk) {
    await logAudit(req, { action: 'LOGIN_FAILED', result: 'FAILURE', email, resource: 'login', details: { reason: 'invalid_credentials', portal } });
    throw new ApiError(401, 'Invalid email or password');
  }
  if (!user.isActive) {
    await logAudit(req, { action: 'LOGIN_BLOCKED_DISABLED', result: 'DENIED', actor: user, resource: 'login' });
    throw new ApiError(403, 'This account has been disabled. Contact an administrator.');
  }

  if (user.role !== portal) {
    // Only reachable with a correct password, so this reveals the role only to the account owner.
    await logAudit(req, { action: 'ROLE_VIOLATION', result: 'DENIED', actor: user, resource: 'login_portal', details: { reason: 'wrong_portal', portal } });
    throw new ApiError(403, `This is not a ${portal} account. Please use the ${user.role} login.`);
  }

  user.lastLoginAt = new Date();
  await user.save();
  await logAudit(req, { action: 'LOGIN_SUCCESS', actor: user, resource: 'login', details: { portal } });
  res.status(200).json({ message: 'Login successful', token: signToken(user), user: await sessionUser(user) });
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  res.status(200).json({ user: await sessionUser(req.user) });
});

// POST /api/auth/logout  (JWTs are stateless; the client discards the token. This records the event.)
exports.logout = asyncHandler(async (req, res) => {
  await logAudit(req, { action: 'LOGOUT', resource: 'user', targetId: req.user.id });
  res.status(200).json({ message: 'Logged out' });
});

// GET /api/auth/config  (public): tells the login/register pages whether to show the Turnstile widget.
// The SITE key is public by design. The secret key is never sent anywhere except to Cloudflare.
exports.config = (_req, res) => {
  res.status(200).json({ turnstile: { enabled: turnstile.enabled, siteKey: turnstile.enabled ? turnstile.siteKey : null } });
};
