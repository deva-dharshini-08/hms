/**
 * Doctor Clinical Workspace Routes
 * 
 * Endpoints mounted under /api/v1/doctor.
 * Protected by JWT bearer authentication and role authorization (doctor).
 */

const express = require('express');
const router = express.Router();
const doctorController = require('../controllers/doctor.controller');
const nurseController = require('../controllers/nurse.controller');
const { protect, restrictTo } = require('../middleware/auth');
const { uploadDocument } = require('../middleware/upload.middleware');

// Protect all doctor routes and authorize doctor role
router.use(protect);
router.use(restrictTo('doctor', 'super_admin'));

// 1. Clinical Dashboard Overview (KPIs, Queue, Tasks, Activity, Trends)
router.get('/dashboard', (req, res, next) => doctorController.getDashboardOverview(req, res, next));

// 2. Doctor Appointment Queue & Schedule
router.get('/queue', (req, res, next) => doctorController.getQueue(req, res, next));
router.get('/appointments', (req, res, next) => doctorController.getAppointments(req, res, next));
router.get('/appointments/:id', (req, res, next) => doctorController.getAppointmentById(req, res, next));
router.patch('/appointments/:id/status', (req, res, next) => doctorController.updateAppointmentStatus(req, res, next));
router.patch('/appointments/:id/confirm', (req, res, next) => doctorController.confirmAppointment(req, res, next));
router.patch('/appointments/:id/cancel', (req, res, next) => doctorController.cancelAppointment(req, res, next));
router.patch('/appointments/:id/reschedule', (req, res, next) => doctorController.rescheduleAppointment(req, res, next));

// 2b. Doctor Schedule & Availability Management
router.get('/schedule/summary', (req, res, next) => doctorController.getScheduleSummary(req, res, next));
router.get('/schedule/availability', (req, res, next) => doctorController.getDoctorAvailability(req, res, next));
router.put('/schedule/availability', (req, res, next) => doctorController.updateDoctorAvailability(req, res, next));
router.get('/schedule/available-slots', (req, res, next) => doctorController.getAvailableSlots(req, res, next));
router.post('/schedule/block-date', (req, res, next) => doctorController.blockScheduleDate(req, res, next));
router.delete('/schedule/block-date/:date', (req, res, next) => doctorController.unblockScheduleDate(req, res, next));
router.get('/schedule', (req, res, next) => doctorController.getDoctorSchedule(req, res, next));

// 2c. Doctor Leave Management
router.get('/leave/summary', (req, res, next) => doctorController.getDoctorLeaveSummary(req, res, next));
router.get('/leave/types', (req, res, next) => doctorController.getLeaveTypesConfig(req, res, next));
router.get('/leave/conflicts', (req, res, next) => doctorController.getDoctorLeaveConflicts(req, res, next));
router.get('/leave', (req, res, next) => doctorController.getDoctorLeaves(req, res, next));
router.get('/leave/:id', (req, res, next) => doctorController.getDoctorLeaveById(req, res, next));
router.post('/leave', (req, res, next) => doctorController.applyDoctorLeave(req, res, next));
router.put('/leave/:id', (req, res, next) => doctorController.updateDoctorLeave(req, res, next));
router.patch('/leave/:id/cancel', (req, res, next) => doctorController.cancelDoctorLeave(req, res, next));

// 3. Authorized Patient Directory & Clinical Details
router.get('/patients', (req, res, next) => doctorController.getPatients(req, res, next));
router.get('/patients/:id', (req, res, next) => doctorController.getPatientDetails(req, res, next));

// 4. Clinical Consultations
router.get('/consultations', (req, res, next) => doctorController.getConsultations(req, res, next));
router.get('/consultations/:id', (req, res, next) => doctorController.getConsultationById(req, res, next));
router.post('/consultations', (req, res, next) => doctorController.createConsultation(req, res, next));
router.put('/consultations/:id', (req, res, next) => doctorController.updateConsultation(req, res, next));

// 5. Notifications
router.get('/notifications', (req, res, next) => doctorController.getNotifications(req, res, next));
router.patch('/notifications/mark-all-read', (req, res, next) => doctorController.markAllNotificationsRead(req, res, next));
router.patch('/notifications/:id/read', (req, res, next) => doctorController.markNotificationRead(req, res, next));

// 6. Clinical Prescriptions & Medicines Catalog
router.get('/prescriptions', (req, res, next) => doctorController.getPrescriptions(req, res, next));
router.get('/prescriptions/:id', (req, res, next) => doctorController.getPrescriptionById(req, res, next));
router.post('/prescriptions', (req, res, next) => doctorController.createPrescription(req, res, next));
router.patch('/prescriptions/:id/status', (req, res, next) => doctorController.updatePrescriptionStatus(req, res, next));
router.get('/medicines', (req, res, next) => doctorController.getMedicinesCatalog(req, res, next));

// 6b. Attending Doctor Clinical Orders & Instructions
router.get('/instructions', (req, res, next) => nurseController.getDoctorInstructions(req, res, next));
router.post('/instructions', (req, res, next) => nurseController.createDoctorInstruction(req, res, next));
router.patch('/instructions/:id/cancel', (req, res, next) => nurseController.cancelInstruction(req, res, next));

// 7. Investigations — Laboratory & Radiology
// NOTE: /investigations/summary and /investigations/lab-catalog must come before /:id
router.get('/investigations/summary', (req, res, next) => doctorController.getInvestigationsSummary(req, res, next));
router.get('/investigations/lab-catalog', (req, res, next) => doctorController.getLabTestCatalog(req, res, next));
router.get('/investigations', (req, res, next) => doctorController.getInvestigations(req, res, next));
router.get('/investigations/:id/download', (req, res, next) => doctorController.downloadInvestigationReport(req, res, next));
router.get('/investigations/:id/preview', (req, res, next) => doctorController.previewInvestigationReport(req, res, next));
router.get('/investigations/:id', (req, res, next) => doctorController.getInvestigationById(req, res, next));
router.post('/investigations/lab', (req, res, next) => doctorController.createLabInvestigation(req, res, next));
router.post('/investigations/radiology', (req, res, next) => doctorController.createRadiologyInvestigation(req, res, next));
router.patch('/investigations/:id/cancel', (req, res, next) => doctorController.cancelInvestigation(req, res, next));
router.patch('/investigations/:id/acknowledge-critical', (req, res, next) => doctorController.acknowledgeCriticalResult(req, res, next));

// 8. Clinical Follow-ups
// NOTE: /follow-ups/summary and /follow-ups/patient/:patientId/history must precede /:id
router.get('/follow-ups/summary', (req, res, next) => doctorController.getFollowUpsSummary(req, res, next));
router.get('/follow-ups/patient/:patientId/history', (req, res, next) => doctorController.getPatientFollowUpHistory(req, res, next));
router.get('/follow-ups', (req, res, next) => doctorController.getFollowUps(req, res, next));
router.get('/follow-ups/:id', (req, res, next) => doctorController.getFollowUpById(req, res, next));
router.post('/follow-ups', (req, res, next) => doctorController.createFollowUp(req, res, next));
router.patch('/follow-ups/:id/reschedule', (req, res, next) => doctorController.rescheduleFollowUp(req, res, next));
router.patch('/follow-ups/:id/cancel', (req, res, next) => doctorController.cancelFollowUp(req, res, next));
router.patch('/follow-ups/:id/status', (req, res, next) => doctorController.updateFollowUpStatus(req, res, next));
router.post('/follow-ups/:id/send-reminder', (req, res, next) => doctorController.sendFollowUpReminder(req, res, next));

// 10. Doctor Clinical Reports
router.get('/reports/overview', (req, res, next) => doctorController.getDoctorReportsOverview(req, res, next));
router.get('/reports/detailed', (req, res, next) => doctorController.getDoctorReportsDetailed(req, res, next));
router.get('/reports/export', (req, res, next) => doctorController.exportDoctorReports(req, res, next));

// 11. Doctor Profile & Account Security
router.get('/profile', (req, res, next) => doctorController.getDoctorProfile(req, res, next));
router.put('/profile', (req, res, next) => doctorController.updateDoctorProfile(req, res, next));
router.put('/profile/password', (req, res, next) => doctorController.changeDoctorPassword(req, res, next));
router.post('/profile/avatar', uploadDocument.single('avatar'), (req, res, next) => doctorController.uploadProfilePhoto(req, res, next));

// 12. Doctor Application Settings
router.get('/settings', (req, res, next) => doctorController.getDoctorSettings(req, res, next));
router.put('/settings', (req, res, next) => doctorController.updateDoctorSettings(req, res, next));
router.post('/settings/revoke-other-sessions', (req, res, next) => doctorController.revokeOtherSessions(req, res, next));
router.post('/settings/reset', (req, res, next) => doctorController.resetDoctorSettings(req, res, next));

module.exports = router;



