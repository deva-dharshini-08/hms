/**
 * Reception & Front Desk Routes
 * 
 * Endpoints under /api/v1/reception.
 * Protected by JWT authentication and restricted to RECEPTIONIST, SUPER_ADMIN, and HOSPITAL_ADMIN.
 */

const express = require('express');
const router = express.Router();
const receptionController = require('../controllers/reception.controller');
const { protect, restrictTo } = require('../middleware/auth');
const { uploadDocument } = require('../middleware/upload.middleware');

// Protect all routes and enforce role authorization
router.use(protect);
router.use(restrictTo('receptionist', 'super_admin', 'hospital_admin'));

// 1. Dashboard Overview
router.get('/dashboard', (req, res, next) => receptionController.getDashboardMetrics(req, res, next));

// 2. Patients Directory & Registration
router.get('/patients', (req, res, next) => receptionController.getPatients(req, res, next));
router.get('/patients/summary', (req, res, next) => receptionController.getPatientsSummary(req, res, next));
router.get('/patients/check-duplicate', (req, res, next) => receptionController.checkDuplicatePatient(req, res, next));
router.get('/patients/:id', (req, res, next) => receptionController.getPatientById(req, res, next));
router.put('/patients/:id', (req, res, next) => receptionController.updatePatient(req, res, next));
router.patch('/patients/:id/status', (req, res, next) => receptionController.updatePatientStatus(req, res, next));
router.post('/patients/:id/verify-identity', (req, res, next) => receptionController.verifyPatientIdentity(req, res, next));
router.post('/patients', (req, res, next) => receptionController.createPatient(req, res, next));

// 3. Clinical Master Data
router.get('/doctors', (req, res, next) => receptionController.getDoctors(req, res, next));
router.get('/departments', (req, res, next) => receptionController.getDepartments(req, res, next));

// 4. Appointments & Front Desk Scheduling
router.get('/appointments/summary', (req, res, next) => receptionController.getAppointmentsSummary(req, res, next));
router.get('/appointments/availability', (req, res, next) => receptionController.getDoctorAvailabilitySlots(req, res, next));
router.get('/appointments/analytics', (req, res, next) => receptionController.getAppointmentsAnalytics(req, res, next));
router.get('/appointments/waiting-list', (req, res, next) => receptionController.getWaitingList(req, res, next));
router.post('/appointments/waiting-list', (req, res, next) => receptionController.addToWaitingList(req, res, next));
router.delete('/appointments/waiting-list/:id', (req, res, next) => receptionController.removeFromWaitingList(req, res, next));
router.post('/appointments/waiting-list/:id/offer-slot', (req, res, next) => receptionController.offerWaitingListSlot(req, res, next));
router.get('/appointments', (req, res, next) => receptionController.getAppointments(req, res, next));
router.get('/appointments/:id', (req, res, next) => receptionController.getAppointmentById(req, res, next));
router.post('/appointments', (req, res, next) => receptionController.bookAppointment(req, res, next));
router.post('/appointments/:id/reschedule', (req, res, next) => receptionController.rescheduleAppointment(req, res, next));
router.post('/appointments/:id/cancel', (req, res, next) => receptionController.cancelAppointment(req, res, next));
router.post('/appointments/:id/check-in', (req, res, next) => receptionController.checkInAppointment(req, res, next));
router.patch('/appointments/:id/status', (req, res, next) => receptionController.updateAppointmentStatus(req, res, next));

// 5. OPD Live Queue & Tokens
router.get('/queue/summary', (req, res, next) => receptionController.getQueueSummary(req, res, next));
router.get('/queue/departments', (req, res, next) => receptionController.getDepartmentQueues(req, res, next));
router.get('/queue/doctors', (req, res, next) => receptionController.getDoctorQueues(req, res, next));
router.get('/queue/analytics', (req, res, next) => receptionController.getQueueAnalytics(req, res, next));
router.get('/queue/public-display', (req, res, next) => receptionController.getPublicQueueDisplay(req, res, next));
router.post('/queue/call-next', (req, res, next) => receptionController.callNextPatient(req, res, next));
router.get('/queue', (req, res, next) => receptionController.getQueueTokens(req, res, next));
router.post('/queue/token', (req, res, next) => receptionController.createOpdToken(req, res, next));
router.patch('/queue/:token/action', (req, res, next) => receptionController.updateQueueToken(req, res, next));

// 5b. Front-Desk Check-In / Check-Out Workstation
router.get('/check-in-out/summary', (req, res, next) => receptionController.getCheckInOutSummary(req, res, next));
router.get('/check-in-out/records', (req, res, next) => receptionController.getCheckInOutRecords(req, res, next));
router.get('/check-in-out/search-patient', (req, res, next) => receptionController.searchPatientForCheckIn(req, res, next));
router.get('/check-in-out/history', (req, res, next) => receptionController.getCheckInOutHistory(req, res, next));
router.post('/check-in-out/check-in', (req, res, next) => receptionController.processCheckIn(req, res, next));
router.post('/check-in-out/walk-in', (req, res, next) => receptionController.processWalkInCheckIn(req, res, next));
router.post('/check-in-out/emergency', (req, res, next) => receptionController.processEmergencyCheckIn(req, res, next));
router.get('/check-in-out/:id/check-out-validation', (req, res, next) => receptionController.validateCheckOutEligibility(req, res, next));
router.post('/check-in-out/:id/check-out', (req, res, next) => receptionController.processCheckOut(req, res, next));

// 5c. Outpatient (OPD) Registration Workstation
router.get('/opd/summary', (req, res, next) => receptionController.getOpdSummary(req, res, next));
router.get('/opd/records', (req, res, next) => receptionController.getOpdRecords(req, res, next));
router.get('/opd/records/:id', (req, res, next) => receptionController.getOpdRecordById(req, res, next));
router.get('/opd/search-patient', (req, res, next) => receptionController.searchPatientForOpd(req, res, next));
router.post('/opd/register', (req, res, next) => receptionController.registerOpdVisit(req, res, next));
router.post('/opd/records/:id/check-in', (req, res, next) => receptionController.checkInOpdVisit(req, res, next));
router.post('/opd/records/:id/cancel', (req, res, next) => receptionController.cancelOpdVisit(req, res, next));
router.patch('/opd/records/:id', (req, res, next) => receptionController.updateOpdVisit(req, res, next));
router.post('/opd/records/:id/initiate-admission', (req, res, next) => receptionController.initiateOpdAdmission(req, res, next));

// 6. Front-Desk Inpatient Admission & Ward Beds
router.get('/beds', (req, res, next) => receptionController.getBedAvailability(req, res, next));
router.get('/admissions/beds', (req, res, next) => receptionController.getBedAvailability(req, res, next));
router.get('/admissions/summary', (req, res, next) => receptionController.getAdmissionsSummary(req, res, next));
router.get('/admissions/search-patient', (req, res, next) => receptionController.searchPatientForAdmission(req, res, next));
router.get('/admissions', (req, res, next) => receptionController.getAdmissions(req, res, next));
router.get('/admissions/:id', (req, res, next) => receptionController.getAdmissionById(req, res, next));
router.post('/admissions', (req, res, next) => receptionController.createAdmission(req, res, next));
router.post('/admissions/:id/transfer-bed', (req, res, next) => receptionController.transferBed(req, res, next));
router.post('/admissions/:id/discharge-planning', (req, res, next) => receptionController.updateDischargePlanning(req, res, next));
router.post('/admissions/:id/discharge', (req, res, next) => receptionController.dischargePatient(req, res, next));
router.post('/admissions/:id/cancel', (req, res, next) => receptionController.cancelAdmission(req, res, next));
router.patch('/admissions/:id', (req, res, next) => receptionController.updateAdmission(req, res, next));

// 7. Billing Coordination & Desk Payment Collection
router.get('/billing/summary', (req, res, next) => receptionController.getBillingSummary(req, res, next));
router.get('/billing/analytics', (req, res, next) => receptionController.getBillingAnalytics(req, res, next));
router.get('/billing/invoices', (req, res, next) => receptionController.getBillingInvoices(req, res, next));
router.get('/billing/invoices/:id', (req, res, next) => receptionController.getBillingInvoiceById(req, res, next));
router.get('/billing/search-patient', (req, res, next) => receptionController.searchPatientForBilling(req, res, next));
router.get('/billing/patient-services/:patientId', (req, res, next) => receptionController.getPatientBillableServices(req, res, next));
router.post('/billing/invoices', (req, res, next) => receptionController.createInvoice(req, res, next));
router.post('/billing/invoices/:id/pay', (req, res, next) => receptionController.collectPayment(req, res, next));
router.post('/billing/invoices/:id/discount', (req, res, next) => receptionController.applyDiscount(req, res, next));
router.post('/billing/invoices/:id/refund', (req, res, next) => receptionController.processRefund(req, res, next));
router.post('/billing/invoices/:id/cancel', (req, res, next) => receptionController.cancelInvoice(req, res, next));
router.post('/billing/invoices/:id/reminder', (req, res, next) => receptionController.sendPaymentReminder(req, res, next));
// Backward compatible aliases
router.get('/bills', (req, res, next) => receptionController.getBillingInvoices(req, res, next));
router.get('/bills/:id', (req, res, next) => receptionController.getBillingInvoiceById(req, res, next));
router.post('/bills/:id/pay', (req, res, next) => receptionController.collectPayment(req, res, next));

// 8. Notifications
router.get('/notifications/summary', (req, res, next) => receptionController.getNotificationsSummary(req, res, next));
router.get('/notifications/preferences', (req, res, next) => receptionController.getNotificationPreferences(req, res, next));
router.put('/notifications/preferences', (req, res, next) => receptionController.updateNotificationPreferences(req, res, next));
router.patch('/notifications/mark-all-read', (req, res, next) => receptionController.markAllNotificationsRead(req, res, next));
router.put('/notifications/mark-all-read', (req, res, next) => receptionController.markAllNotificationsRead(req, res, next));
router.patch('/notifications/:id/read', (req, res, next) => receptionController.markNotificationRead(req, res, next));
router.put('/notifications/:id/read', (req, res, next) => receptionController.markNotificationRead(req, res, next));
router.patch('/notifications/:id/unread', (req, res, next) => receptionController.markNotificationUnread(req, res, next));
router.put('/notifications/:id/unread', (req, res, next) => receptionController.markNotificationUnread(req, res, next));
router.patch('/notifications/:id/important', (req, res, next) => receptionController.toggleNotificationImportant(req, res, next));
router.put('/notifications/:id/important', (req, res, next) => receptionController.toggleNotificationImportant(req, res, next));
router.delete('/notifications/:id', (req, res, next) => receptionController.archiveNotification(req, res, next));
router.get('/notifications', (req, res, next) => receptionController.getNotifications(req, res, next));

// 9. Reception Staff Profile & Security
router.get('/profile', (req, res, next) => receptionController.getProfile(req, res, next));
router.put('/profile', (req, res, next) => receptionController.updateProfile(req, res, next));
router.patch('/profile', (req, res, next) => receptionController.updateProfile(req, res, next));
router.post('/profile/photo', uploadDocument.single('photo'), (req, res, next) => receptionController.uploadProfilePhoto(req, res, next));
router.delete('/profile/photo', (req, res, next) => receptionController.deleteProfilePhoto(req, res, next));
router.post('/profile/documents', uploadDocument.single('document'), (req, res, next) => receptionController.uploadProfileDocument(req, res, next));
router.delete('/profile/documents/:documentId', (req, res, next) => receptionController.deleteProfileDocument(req, res, next));
router.put('/change-password', (req, res, next) => receptionController.changePassword(req, res, next));
router.put('/profile/password', (req, res, next) => receptionController.changePassword(req, res, next));
router.get('/profile/activity', (req, res, next) => receptionController.getProfileActivity(req, res, next));
router.post('/profile/revoke-other-sessions', (req, res, next) => receptionController.revokeOtherSessions(req, res, next));
router.get('/profile/work-summary', (req, res, next) => receptionController.getWorkSummary(req, res, next));

// 10. Reception & Front Desk Application Settings
router.post('/settings/reset', (req, res, next) => receptionController.resetSettings(req, res, next));
router.get('/settings', (req, res, next) => receptionController.getSettings(req, res, next));
router.put('/settings', (req, res, next) => receptionController.updateSettings(req, res, next));
router.patch('/settings', (req, res, next) => receptionController.updateSettings(req, res, next));

module.exports = router;
