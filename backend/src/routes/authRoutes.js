const router = require('express').Router();
const c = require('../controllers/authController');
const { authenticateJWT } = require('../middleware/auth');
const { verifyTurnstile } = require('../middleware/turnstile');

router.get('/config', c.config);
// Bot check first, so a failed challenge costs the server no database or bcrypt work.
router.post('/register', verifyTurnstile('register'), c.register);
router.post('/login', verifyTurnstile('login'), c.login);
router.get('/me', authenticateJWT, c.me);
router.post('/logout', authenticateJWT, c.logout);

module.exports = router;
