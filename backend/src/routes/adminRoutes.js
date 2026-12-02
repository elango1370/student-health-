const router = require('express').Router();
const c = require('../controllers/adminController');
const sec = require('../controllers/adminSecurityController');
const emergency = require('../controllers/emergencyController');
const { authenticateJWT, requireAdmin } = require('../middleware/auth');
const { demoMode } = require('../config/env');

router.use(authenticateJWT, requireAdmin);

router.get('/users', c.listUsers);
router.patch('/users/:id/status', c.setUserStatus);

router.get('/students', c.listStudents);

router.get('/doctors', c.listDoctors);
router.post('/doctors', c.createDoctor);
router.put('/doctors/:id', c.updateDoctor);

router.get('/assignments', c.listAssignments);
router.post('/assignments', c.assign);
router.delete('/assignments/:studentId', c.unassign);

router.get('/stats', c.stats);

// Security monitoring
router.get('/audit-logs', sec.events); // kept from Phase 2; same handler as /security/events
router.get('/security/summary', sec.summary);
router.get('/security/events', sec.events);
router.get('/security/failed-logins', sec.failedLogins);
router.get('/security/alerts', sec.alerts);

// Emergency access oversight
router.get('/emergency-access', emergency.adminList);
router.post('/emergency-access/:id/revoke', emergency.revoke);

// Presentation helper. Only exists when DEMO_MODE_ENABLED=true.
if (demoMode.enabled) {
  const demo = require('../controllers/demoController');
  router.get('/demo/scenarios', demo.list);
  router.post('/demo/run', demo.run);
}

module.exports = router;
