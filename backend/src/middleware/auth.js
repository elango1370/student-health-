const mongoose = require('mongoose');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../services/tokenService');
const { logAudit } = require('../services/auditService');
const { safeId } = require('../utils/sanitize');
const { getStudentFor, getDoctorFor, assertDoctorAssigned } = require('../services/accessService');

const reject = async (req, reason, message) => {
  await logAudit(req, { action: 'UNAUTHORIZED_API_REQUEST', result: 'DENIED', resource: 'api', details: { reason, method: req.method, path: req.originalUrl } });
  throw new ApiError(401, message);
};

// LAYER 2: who are you?  Verifies the app JWT and loads the user from the database on EVERY request,
// so disabling an account takes effect immediately. The identity comes from the verified token + DB, never from the request body.
// Idempotent: the deny-by-default gate may already have run it.
exports.authenticateJWT = asyncHandler(async (req, _res, next) => {
  if (req.user) return next();

  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    await logAudit(req, { action: 'UNAUTHORIZED_API_REQUEST', result: 'DENIED', resource: 'api', details: { reason: 'missing_token', method: req.method, path: req.originalUrl } });
    throw new ApiError(401, 'Authentication required');
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    return reject(req, err.name, err.name === 'TokenExpiredError' ? 'Session expired. Please log in again.' : 'Invalid authentication token');
  }
  if (!mongoose.isValidObjectId(payload.sub)) return reject(req, 'bad subject', 'Invalid authentication token');

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) return reject(req, 'unknown or disabled user', 'Account not found or disabled');
  // The role inside the token must still be the role in the database.
  if (payload.role !== user.role) return reject(req, 'role claim mismatch', 'Invalid authentication token');

  req.user = user;
  req.auth = payload;
  next();
});

// Deny by default: every /api route needs a valid session unless it is on this short allow-list.
// A route someone forgets to protect is therefore still protected.
const PUBLIC_ROUTES = new Set(['POST /auth/login', 'POST /auth/register', 'GET /auth/config', 'GET /health']);
exports.denyByDefault = (req, res, next) => {
  if (PUBLIC_ROUTES.has(`${req.method} ${req.path}`)) return next();
  return exports.authenticateJWT(req, res, next);
};

// LAYER 3: is your role allowed on this route at all?
exports.requireRole = (...roles) => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    logAudit(req, { action: 'ROLE_VIOLATION', result: 'DENIED', resource: 'route', details: { required: roles, method: req.method, path: req.originalUrl } });
    return next(new ApiError(403, 'You do not have permission to perform this action'));
  }
  next();
};
exports.requireAdmin = exports.requireRole('admin');

// LAYER 4a (resource): a student may only touch their OWN studentId (e.g. STU001), whatever :id says.
exports.authorizeStudentAccess = asyncHandler(async (req, _res, next) => {
  const student = await getStudentFor(req.user);
  if (student.studentId !== String(req.params.id).toUpperCase()) {
    await logAudit(req, { action: 'VIEW_HEALTH_RECORD', result: 'DENIED', resource: 'healthRecord', targetId: safeId(req.params.id), details: { reason: 'not_own_record' } });
    throw new ApiError(403, 'You can only access your own health record');
  }
  req.student = student;
  next();
});

// LAYER 4b (resource): a doctor may only touch students assigned to them.
exports.authorizeDoctorAccess = asyncHandler(async (req, _res, next) => {
  req.doctor = await getDoctorFor(req.user);
  // GET = viewing, anything else = changing the record. Used for the audit entry of a denial.
  const attempted = req.method === 'GET' ? 'VIEW_HEALTH_RECORD' : 'UPDATE_HEALTH_RECORD';
  req.student = await assertDoctorAssigned(req, req.doctor, req.params.id, attempted);
  next();
});
