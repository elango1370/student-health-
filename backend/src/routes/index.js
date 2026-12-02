const router = require('express').Router();
const { denyByDefault } = require('../middleware/auth');
const { notFound } = require('../middleware/errorHandler');

// The complete API. Mounted by the public app AND by the demo harness, so the demo exercises the real routes and middleware.
router.use(denyByDefault); // deny by default: no session, no entry (except the allow-listed public routes)
router.use('/auth', require('./authRoutes'));
router.use('/students', require('./studentRoutes'));
router.use('/doctors', require('./doctorRoutes'));
router.use('/admin', require('./adminRoutes'));
router.use('/appointments', require('./appointmentRoutes'));
router.use('/prescriptions', require('./prescriptionRoutes'));
router.use('/security', require('./securityRoutes'));
router.use(notFound);

module.exports = router;
