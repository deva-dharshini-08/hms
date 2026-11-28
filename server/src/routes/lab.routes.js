/**
 * Laboratory Diagnostics Routes
 * 
 * Endpoints mounted under /api/v1/lab.
 * Protected by JWT bearer authentication and role authorization.
 */

const express = require('express');
const router = express.Router();
const labController = require('../controllers/lab.controller');
const { protect, restrictTo } = require('../middleware/auth');
const { uploadDocument } = require('../middleware/upload.middleware');

// Protect all laboratory routes and authorize roles
router.use(protect);
router.use(restrictTo('lab_technician', 'lab_tech', 'super_admin', 'hospital_admin', 'doctor'));

// 1. Dashboard Metrics & Overview
router.get('/dashboard', labController.getDashboardMetrics);
router.get('/performance', labController.getLabPerformance);

// 2. Lab Requests & Orders
router.get('/requests', labController.getLabRequests);
router.post('/requests', labController.createLabRequest);
router.get('/requests/:id', labController.getLabRequestById);
router.patch('/requests/:id/status', labController.updateRequestStatus);
router.patch('/requests/:id/cancel', labController.cancelLabRequest);
router.post('/requests/:id/assign', labController.assignTechnician);

// 2b. Clinical Directories & Staff
router.get('/doctors', labController.getDoctors);
router.get('/technicians', labController.getTechnicians);
router.get('/patients', labController.getPatients);

// 3. Specimen & Sample Management
router.get('/samples', labController.getSamples);
router.get('/samples/:id', labController.getSampleById);
router.post('/samples/collect', labController.collectSample);
router.patch('/samples/:id/handover', labController.handoverSample);
router.patch('/samples/:id/receive', labController.confirmSampleReceipt);
router.patch('/samples/:id/verify-sample', labController.verifySample);
router.patch('/samples/:id/reject', labController.rejectSample);
router.patch('/samples/:id/recollect', labController.requestRecollection);

// 3b. Technicians Directory
router.get('/technicians', labController.getTechnicians);

// 4. Test Catalog
router.get('/tests', labController.getTestCatalog);
router.get('/tests/categories', labController.getCatalogMetadata);
router.get('/tests/:id', labController.getTestById);
router.post('/tests', labController.createTestCatalogItem);
router.put('/tests/:id', labController.updateTestCatalogItem);
router.patch('/tests/:id/status', labController.toggleTestStatus);

// 5. Test Processing Workstation
router.get('/processing', labController.getProcessingQueue);
router.get('/processing/:id', labController.getProcessingDetails);
router.post('/processing/start', labController.startProcessing);
router.put('/processing/:id', labController.updateProcessing);
router.patch('/processing/:id/assign', labController.assignProcessingTechnician);
router.patch('/processing/:id/hold', labController.holdProcessing);
router.patch('/processing/:id/resume', labController.resumeProcessing);
router.post('/processing/:id/exceptions', labController.recordProcessingException);
router.patch('/processing/:id/exceptions/:exceptionId/resolve', labController.resolveProcessingException);
router.post('/processing/:id/reprocess', labController.requestReprocessing);
router.patch('/processing/:id/complete', labController.completeProcessing);

// 6. Results Entry
router.get('/results', labController.getResultsPending);
router.post('/results', labController.enterResults);

// 7. Verification Workstation
router.get('/verification', labController.getVerificationQueue);
router.get('/verification/:id', labController.getVerificationDetails);
router.patch('/results/:id/verify', labController.verifyResult);
router.patch('/results/:id/reject', labController.rejectResult);
router.patch('/results/:id/return', labController.returnResult);
router.post('/results/:id/amend', labController.amendVerifiedResult);

// 8. Critical & Abnormal Results
router.get('/critical-results', labController.getCriticalResults);
router.get('/critical-results/analytics', labController.getCriticalAnalytics);
router.get('/critical-results/:id', labController.getCriticalResultDetails);
router.patch('/critical-results/:id/acknowledge', labController.acknowledgeCritical);
router.post('/critical-results/:id/acknowledge', labController.acknowledgeCritical);
router.post('/critical-results/:id/communicate', labController.recordCriticalCommunication);
router.patch('/critical-results/:id/escalate', labController.escalateCritical);
router.post('/critical-results/:id/escalate', labController.escalateCritical);
router.post('/critical-results/:id/resolve', labController.resolveCritical);
router.post('/critical-results/:id/retry-notification', labController.retryCriticalNotification);

// 9. Lab Reports Archive & Digital Document Publication
router.get('/reports', labController.getLabReports);
router.get('/reports/:id', labController.getLabReportDetails);
router.post('/reports/:id/generate', labController.generateLabReport);
router.post('/reports/:id/publish', labController.publishLabReport);
router.post('/reports/:id/unpublish', labController.unpublishLabReport);
router.post('/reports/:id/regenerate', labController.regenerateLabReport);
router.get('/reports/:id/download', labController.downloadLabReportPdf);
router.get('/reports/:id/preview', labController.previewLabReportPdf);
router.post('/reports/:id/record-print', labController.recordReportPrint);

// 10. Patients Laboratory Directory, Comprehensive Profile & History
router.get('/patients', labController.getPatients);
router.post('/patients', labController.createPatient);
router.get('/patients/:id', labController.getPatientDetails);
router.put('/patients/:id', labController.updatePatient);
router.get('/patients/:id/history', labController.getPatientLabHistory);

// 11. Notifications
router.get('/notifications', labController.getNotifications);
router.get('/notifications/templates', labController.getNotificationTemplates);
router.get('/notifications/analytics', labController.getNotificationAnalytics);
router.post('/notifications/broadcast', labController.broadcastNotification);
router.patch('/notifications/mark-all-read', labController.markAllNotificationsRead);
router.put('/notifications/mark-all-read', labController.markAllNotificationsRead);
router.get('/notifications/:id', labController.getNotificationDetails);
router.patch('/notifications/:id/read', labController.markNotificationRead);
router.put('/notifications/:id/read', labController.markNotificationRead);
router.post('/notifications/:id/retry', labController.retryNotification);

// 12. Profile & Security
router.get('/profile', labController.getProfile);
router.put('/profile', labController.updateProfile);
router.put('/change-password', labController.changePassword);
router.put('/profile/password', labController.changePassword);
router.get('/profile/activity', labController.getProfileActivity);
router.put('/profile/preferences', labController.updatePreferences);
router.post('/profile/documents', uploadDocument.single('document'), labController.uploadProfileDocument);
router.delete('/profile/documents/:documentId', labController.deleteProfileDocument);
router.post('/profile/revoke-other-sessions', labController.revokeOtherSessions);

// 13. Application Settings & Configuration
router.get('/settings', labController.getLabSettings);
router.put('/settings', labController.updateLabSettings);
router.post('/settings/reset', labController.resetLabSettings);
router.get('/settings/history', labController.getLabSettingsHistory);
router.post('/settings/test-connection', labController.testLabIntegrationConnection);

module.exports = router;
