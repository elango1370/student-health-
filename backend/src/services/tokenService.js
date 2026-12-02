const jwt = require('jsonwebtoken');
const { jwtSecret, jwtExpiresIn } = require('../config/env');
const Student = require('../models/Student');
const Doctor = require('../models/Doctor');

const ISSUER = 'zt-health-api';
const AUDIENCE = 'zt-health-web';

exports.signToken = (user, expiresIn = jwtExpiresIn) =>
  jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { algorithm: 'HS256', expiresIn, issuer: ISSUER, audience: AUDIENCE });

// Pins algorithm, issuer and audience. Tokens minted by anything else are rejected.
exports.verifyToken = (token) => jwt.verify(token, jwtSecret, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });

// The shape of "who am I" sent to the frontend.
exports.sessionUser = async (user) => {
  const out = { id: user.id, name: user.name, email: user.email, role: user.role };
  if (user.role === 'student') out.studentId = (await Student.findOne({ user: user._id }).select('studentId'))?.studentId;
  if (user.role === 'doctor') out.doctorId = (await Doctor.findOne({ user: user._id }).select('doctorId'))?.doctorId;
  return out;
};
