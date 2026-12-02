const express = require('express');
const controller = require('../controllers/clinicController');
const requireAuth = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/doctors', controller.listDoctors);
router.patch('/doctors/:id', requireAuth, controller.updateDoctorAvailability);

router.get('/appointments/availability', controller.getAvailability);
router.get('/appointments', requireAuth, controller.listAppointments);
router.post('/appointments', requireAuth, controller.createAppointment);
router.patch('/appointments/:id', requireAuth, controller.updateAppointment);

router.get('/records', requireAuth, controller.listRecords);
router.post('/records', requireAuth, controller.createRecord);

router.get('/settings', controller.getSettings);
router.put('/settings', requireAuth, controller.updateSettings);

module.exports = router;
