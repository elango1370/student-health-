const router = require('express').Router();
const c = require('../controllers/securityController');
const { authenticateJWT } = require('../middleware/auth');

router.get('/posture', authenticateJWT, c.posture);

module.exports = router;
