const router = require('express').Router();
const c = require('../controllers/doctorController');
const emergency = require('../controllers/emergencyController');
const { authenticateJWT, requireRole, authorizeDoctorAccess } = require('../middleware/auth');

router.use(authenticateJWT, requireRole('doctor'));

router.get('/profile', c.getProfile);
router.get('/students', c.listStudents);

// Emergency (break-glass) access: time-boxed, read-only, reason required, fully audited.
router.post('/emergency-access', emergency.request);
router.get('/emergency-access', emergency.listMine);
router.get('/emergency/students/:id/health-record', emergency.viewRecord);

// Every route below is scoped to ONE student and requires that student to be assigned to the caller.
router.get('/students/:id/health-record', authorizeDoctorAccess, c.getStudentRecord);
router.post('/students/:id/medical-notes', authorizeDoctorAccess, c.addNote);
router.post('/students/:id/medical-history', authorizeDoctorAccess, c.addHistory);
router.post('/students/:id/vaccinations', authorizeDoctorAccess, c.addVaccination);
router.put('/students/:id/health-profile', authorizeDoctorAccess, c.updateHealthProfile);

module.exports = router;
