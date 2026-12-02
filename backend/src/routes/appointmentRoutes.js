const router = require('express').Router();
const c = require('../controllers/appointmentController');
const { authenticateJWT, requireRole } = require('../middleware/auth');

router.use(authenticateJWT, requireRole('student', 'doctor', 'admin'));

router.get('/', c.list);
router.post('/', c.create);
router.patch('/:id/status', c.updateStatus);

module.exports = router;
