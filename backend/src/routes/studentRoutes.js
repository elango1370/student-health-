const router = require('express').Router();
const c = require('../controllers/studentController');
const { authenticateJWT, requireRole, authorizeStudentAccess } = require('../middleware/auth');

router.use(authenticateJWT, requireRole('student'));

router.get('/profile', c.getProfile);
router.put('/profile', c.updateProfile);
router.get('/:id/health-record', authorizeStudentAccess, c.getHealthRecord);

module.exports = router;
