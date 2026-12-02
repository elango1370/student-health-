const router = require('express').Router();
const c = require('../controllers/prescriptionController');
const { authenticateJWT, requireRole } = require('../middleware/auth');

router.use(authenticateJWT);

router.get('/', requireRole('student', 'doctor'), c.list);
router.post('/', requireRole('doctor'), c.create);

module.exports = router;
