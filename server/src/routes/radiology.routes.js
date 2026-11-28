/**
 * Radiology & Imaging Routes
 * 
 * Endpoints mounted under /api/v1/radiology.
 * Protected by JWT bearer authentication and role authorization.
 */

const express = require('express');
const router = express.Router();
const radiologyController = require('../controllers/radiology.controller');
const { protect, restrictTo } = require('../middleware/auth');
const { uploadDocument } = require('../middleware/upload.middleware');

// Protect all radiology routes and authorize roles
router.use(protect);
router.use(restrictTo(
  'radiology_staff',
  'radiologist',
  'radiology',
  'doctor',
  'technician',
  'radiology_technician',
  'super_admin',
  'hospital_admin',
  'billing_staff',
  'patient'
));

// 1. Dashboard Metrics & Overview
router.get('/dashboard', radiologyController.getDashboardMetrics);

// 2. Imaging Requests & Workflow Helpers
router.get('/requests/summary', radiologyController.getImagingRequestsSummary);
router.get('/patients/search', radiologyController.searchPatients);
router.get('/doctors', radiologyController.getDoctors);
router.get('/procedures', radiologyController.getAvailableProcedures);
router.post('/upload', uploadDocument.single('file'), radiologyController.uploadImagingAttachment);

router.get('/requests', radiologyController.getImagingRequests);
router.post('/requests', radiologyController.createImagingRequest);
router.get('/requests/:id', radiologyController.getImagingRequestById);
router.put('/requests/:id', radiologyController.updateImagingRequest);
router.patch('/requests/:id/status', radiologyController.updateRequestStatus);
router.patch('/requests/:id/cancel', radiologyController.cancelImagingRequest);
router.patch('/requests/:id/assign', radiologyController.assignStudyStaff);

// 2b. Billing & Invoicing
router.get('/billing/summary', radiologyController.getBillingSummary);
router.get('/billing/analytics', radiologyController.getBillingAnalytics);
router.get('/billing/services', radiologyController.getConfiguredServices);
router.get('/billing/invoices', radiologyController.getBillingInvoices);
router.post('/billing/invoice', radiologyController.createImagingInvoice);
router.get('/billing/invoices/:id/print', radiologyController.getBillingInvoicePrint);
router.get('/billing/invoices/:id/receipt/:receiptId', radiologyController.getBillingReceiptPrint);
router.get('/billing/invoices/:id', radiologyController.getBillingInvoiceById);
router.post('/billing/record-payment', radiologyController.recordBillingPayment);
router.post('/billing/invoices/:id/refund', radiologyController.processBillingRefund);
router.post('/billing/invoices/:id/discount', radiologyController.applyBillingDiscount);
router.put('/billing/invoices/:id/cancel', radiologyController.cancelBillingInvoice);
router.post('/billing/invoices/:id/reminder', radiologyController.sendPaymentReminder);

// 3. Appointments & Scheduling
router.get('/appointments/summary', radiologyController.getAppointmentsSummary);
router.get('/appointments/slots', radiologyController.getAvailableSlots);
router.get('/appointments/analytics', radiologyController.getSchedulingAnalytics);
router.get('/appointments/waiting-list', radiologyController.getWaitingList);
router.post('/appointments/waiting-list', radiologyController.addToWaitingList);
router.post('/appointments/waiting-list/:id/offer-slot', radiologyController.offerWaitingListSlot);

router.get('/appointments', radiologyController.getAppointments);
router.post('/appointments', radiologyController.bookAppointment);
router.get('/appointments/:id', radiologyController.getAppointmentById);
router.patch('/appointments/:id/confirm', radiologyController.confirmAppointment);
router.patch('/appointments/:id/check-in', radiologyController.checkInAppointment);
router.patch('/appointments/:id/reschedule', radiologyController.rescheduleAppointment);
router.patch('/appointments/:id/cancel', radiologyController.cancelAppointment);
router.post('/appointments/:id/reminder', radiologyController.sendAppointmentReminder);

// Backward-compatible aliases for /schedules
router.get('/schedules/summary', radiologyController.getAppointmentsSummary);
router.get('/schedules', radiologyController.getAppointments);
router.post('/schedules', radiologyController.bookAppointment);
router.patch('/schedules/:id', radiologyController.rescheduleAppointment);

// 4. Patient Preparation
router.get('/preparation', radiologyController.getPreparations);
router.patch('/preparation/:id', radiologyController.updatePreparation);

// 5. Imaging Queue
router.get('/queue', radiologyController.getQueue);
router.patch('/queue/:id/status', radiologyController.updateQueueStatus);

// 6. Study Processing & Tracking
router.get('/studies/summary', radiologyController.getStudiesSummary);
router.get('/studies', radiologyController.getStudies);
router.get('/studies/:id', radiologyController.getStudyById);
router.patch('/studies/:id/status', radiologyController.updateStudyStatus);
router.patch('/studies/:id/assign', radiologyController.assignStudyStaff);
router.patch('/studies/:id/start', radiologyController.startStudy);
router.patch('/studies/:id/images-acquired', radiologyController.markImagesAcquired);
router.patch('/studies/:id/quality-check', radiologyController.updateQualityCheck);
router.patch('/studies/:id/complete', radiologyController.completeStudy);
router.patch('/studies/:id/hold', radiologyController.holdStudy);
router.patch('/studies/:id/resume', radiologyController.resumeStudy);
router.post('/studies/:id/notes', radiologyController.addStudyNote);
router.post('/studies/:id/attachments', uploadDocument.single('file'), radiologyController.uploadStudyAttachment);

// 7. Report Entry & Diagnostic Interpretation Workstation
router.get('/reports/summary', radiologyController.getReportsSummary);
router.get('/reports/pending', radiologyController.getReportsPending);
router.get('/reports/verification', radiologyController.getVerificationQueue);
router.get('/reports', radiologyController.getImagingReports);
router.get('/reports/:id/print', radiologyController.getReportPrintData);
router.get('/reports/:id', radiologyController.getReportById);
router.post('/reports/:id/entry', radiologyController.submitReportEntry);
router.patch('/reports/:id/review', radiologyController.startReportReview);
router.patch('/reports/:id/verify', radiologyController.verifyReport);
router.patch('/reports/:id/return', radiologyController.returnReport);
router.patch('/reports/:id/release', radiologyController.releaseReport);
router.patch('/reports/:id/amend', radiologyController.amendReport);
router.post('/reports/:id/attachments', uploadDocument.single('file'), (req, res, next) => {
  if (req.file) return radiologyController.uploadReportAttachment(req, res, next);
  return radiologyController.addReportAttachment(req, res, next);
});

// 9. Critical / Abnormal Findings
router.get('/critical-findings', radiologyController.getCriticalFindings);
router.patch('/critical-findings/:id/acknowledge', radiologyController.acknowledgeCritical);

// 10. Imaging Records Directory & Archive
router.get('/reports', radiologyController.getImagingReports);
router.get('/records/summary', radiologyController.getImagingRecordsSummary);
router.get('/records', radiologyController.getImagingRecords);
router.get('/records/:id/print', radiologyController.getImagingRecordPrint);
router.get('/records/:id/timeline', radiologyController.getRecordTimeline);
router.post('/records/:id/attachments', uploadDocument.single('file'), (req, res, next) => {
  if (req.file) return radiologyController.uploadRecordAttachmentFile(req, res, next);
  return radiologyController.addRecordAttachment(req, res, next);
});
router.delete('/records/:id/attachments/:attachmentId', radiologyController.deleteRecordAttachment);
router.get('/records/:id', radiologyController.getImagingRecordById);

// 11. Staff & Patients
router.get('/staff', radiologyController.getRadiologyStaff);
router.get('/patients', radiologyController.getPatients);
router.get('/patients/:id/print-history', radiologyController.getPatientHistoryPrint);
router.get('/patients/:id/history', radiologyController.getPatientImagingHistory);

// 12. Equipment
router.get('/equipment', radiologyController.getEquipment);
router.patch('/equipment/:id', radiologyController.updateEquipment);

// 13. Notifications
router.get('/notifications', radiologyController.getNotifications);
router.patch('/notifications/mark-all-read', radiologyController.markAllNotificationsRead);
router.put('/notifications/mark-all-read', radiologyController.markAllNotificationsRead);
router.patch('/notifications/:id/read', radiologyController.markNotificationRead);
router.put('/notifications/:id/read', radiologyController.markNotificationRead);

// 14. Profile & Security
router.get('/profile', radiologyController.getProfile);
router.put('/profile', radiologyController.updateProfile);
router.patch('/profile', radiologyController.updateProfile);
router.post('/profile/photo', uploadDocument.single('photo'), radiologyController.uploadProfilePhoto);
router.delete('/profile/photo', radiologyController.deleteProfilePhoto);
router.put('/profile/preferences', radiologyController.updatePreferences);
router.patch('/profile/preferences', radiologyController.updatePreferences);
router.post('/profile/revoke-other-sessions', radiologyController.revokeOtherSessions);
router.get('/profile/activity', radiologyController.getProfileActivity);
router.put('/change-password', radiologyController.changePassword);
router.post('/change-password', radiologyController.changePassword);

// 15. Operational Application Settings
router.get('/settings', radiologyController.getRadiologySettings);
router.put('/settings', radiologyController.updateRadiologySettings);
router.patch('/settings', radiologyController.updateRadiologySettings);
router.post('/settings/reset', radiologyController.resetRadiologySettings);
router.get('/settings/history', radiologyController.getRadiologySettingsHistory);

module.exports = router;
