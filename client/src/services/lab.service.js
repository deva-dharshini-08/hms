/**
 * Laboratory Diagnostics API Service
 * 
 * Centralized API client for the HMS Laboratory Diagnostics portal.
 * Connects to backend /api/v1/lab endpoints with JWT bearer authentication.
 */

import api from './api';

export const labService = {
  // 1. Dashboard Overview & Real KPIs
  getDashboard: () => api.get('/lab/dashboard'),
  getPerformance: () => api.get('/lab/performance'),

  // 2. Lab Requests
  getRequests: (params) => api.get('/lab/requests', { params }),
  getRequestById: (id) => api.get(`/lab/requests/${id}`),
  createRequest: (data) => api.post('/lab/requests', data),
  updateRequestStatus: (id, data) => api.patch(`/lab/requests/${id}/status`, data),
  cancelRequest: (id, data) => api.patch(`/lab/requests/${id}/cancel`, data),
  assignTechnician: (id, data) => api.post(`/lab/requests/${id}/assign`, data),

  // 2b. Directory Helpers
  getDoctors: () => api.get('/lab/doctors'),

  // 3. Specimen & Sample Management
  getSamples: (params) => api.get('/lab/samples', { params }),
  getSampleById: (id) => api.get(`/lab/samples/${id}`),
  collectSample: (data) => api.post('/lab/samples/collect', data),
  handoverSample: (id, data) => api.patch(`/lab/samples/${id}/handover`, data),
  confirmSampleReceipt: (id, data) => api.patch(`/lab/samples/${id}/receive`, data),
  verifySample: (id, data) => api.patch(`/lab/samples/${id}/verify-sample`, data),
  rejectSample: (id, data) => api.patch(`/lab/samples/${id}/reject`, data),
  requestRecollection: (id, data) => api.patch(`/lab/samples/${id}/recollect`, data),

  // 3b. Technicians Workload & Directory
  getTechnicians: () => api.get('/lab/technicians'),

  // 4. Test Catalog
  getTests: (params) => api.get('/lab/tests', { params }),
  getTestById: (id) => api.get(`/lab/tests/${id}`),
  createTest: (data) => api.post('/lab/tests', data),
  updateTest: (id, data) => api.put(`/lab/tests/${id}`, data),
  toggleTestStatus: (id, data) => api.patch(`/lab/tests/${id}/status`, data),
  getCatalogCategories: () => api.get('/lab/tests/categories'),

  // 5. Test Processing
  getProcessingQueue: (params) => api.get('/lab/processing', { params }),
  getProcessingDetails: (id) => api.get(`/lab/processing/${id}`),
  startProcessing: (data) => api.post('/lab/processing/start', data),
  updateProcessing: (id, data) => api.put(`/lab/processing/${id}`, data),
  assignProcessingTechnician: (id, data) => api.patch(`/lab/processing/${id}/assign`, data),
  holdProcessing: (id, data) => api.patch(`/lab/processing/${id}/hold`, data),
  resumeProcessing: (id, data) => api.patch(`/lab/processing/${id}/resume`, data),
  recordProcessingException: (id, data) => api.post(`/lab/processing/${id}/exceptions`, data),
  resolveProcessingException: (id, exceptionId, data) => api.patch(`/lab/processing/${id}/exceptions/${exceptionId}/resolve`, data),
  requestReprocessing: (id, data) => api.post(`/lab/processing/${id}/reprocess`, data),
  completeProcessing: (id, data) => api.patch(`/lab/processing/${id}/complete`, data),

  // 6. Results Entry
  getResultsPending: () => api.get('/lab/results'),
  enterResults: (data) => api.post('/lab/results', data),

  // 7. Result Verification Workstation
  getVerificationQueue: (params) => api.get('/lab/verification', { params }),
  getVerificationDetails: (id) => api.get(`/lab/verification/${id}`),
  verifyResult: (id, data) => api.patch(`/lab/results/${id}/verify`, data),
  rejectResult: (id, data) => api.patch(`/lab/results/${id}/reject`, data),
  returnResult: (id, data) => api.patch(`/lab/results/${id}/return`, data),
  amendResult: (id, data) => api.post(`/lab/results/${id}/amend`, data),

  // 8. Critical & Abnormal Results
  getCriticalResults: (params) => api.get('/lab/critical-results', { params }),
  getCriticalResultDetails: (id) => api.get(`/lab/critical-results/${id}`),
  acknowledgeCritical: (id, data) => api.patch(`/lab/critical-results/${id}/acknowledge`, data),
  recordCriticalCommunication: (id, data) => api.post(`/lab/critical-results/${id}/communicate`, data),
  escalateCritical: (id, data) => api.post(`/lab/critical-results/${id}/escalate`, data),
  resolveCritical: (id, data) => api.post(`/lab/critical-results/${id}/resolve`, data),
  retryCriticalNotification: (id) => api.post(`/lab/critical-results/${id}/retry-notification`),
  getCriticalAnalytics: (params) => api.get('/lab/critical-results/analytics', { params }),

  // 9. Diagnostic Reports Archive & Digital Document Management
  getReports: (params) => api.get('/lab/reports', { params }),
  getReportDetails: (id) => api.get(`/lab/reports/${id}`),
  generateReport: (id) => api.post(`/lab/reports/${id}/generate`),
  publishReport: (id, data) => api.post(`/lab/reports/${id}/publish`, data),
  unpublishReport: (id, data) => api.post(`/lab/reports/${id}/unpublish`, data),
  regenerateReport: (id) => api.post(`/lab/reports/${id}/regenerate`),
  downloadReportPdf: (id) => api.get(`/lab/reports/${id}/download`, { responseType: 'blob' }),
  previewReportPdf: (id) => api.get(`/lab/reports/${id}/preview`, { responseType: 'blob' }),
  recordReportPrint: (id) => api.post(`/lab/reports/${id}/record-print`),

  // 10. Patients Laboratory Directory, Comprehensive Profile & History
  getPatients: (params) => api.get('/lab/patients', { params }),
  getPatientDetails: (id) => api.get(`/lab/patients/${id}`),
  createPatient: (data) => api.post('/lab/patients', data),
  updatePatient: (id, data) => api.put(`/lab/patients/${id}`, data),
  getPatientHistory: (id) => api.get(`/lab/patients/${id}/history`),

  // 11. Notifications
  getNotifications: (params) => api.get('/lab/notifications', { params }),
  getNotificationDetails: (id) => api.get(`/lab/notifications/${id}`),
  markNotificationRead: (id) => api.patch(`/lab/notifications/${id}/read`),
  markAllNotificationsRead: () => api.patch('/lab/notifications/mark-all-read'),
  retryNotification: (id) => api.post(`/lab/notifications/${id}/retry`),
  broadcastNotification: (data) => api.post('/lab/notifications/broadcast', data),
  getNotificationTemplates: () => api.get('/lab/notifications/templates'),
  getNotificationAnalytics: () => api.get('/lab/notifications/analytics'),

  // 12. Profile & Security
  getProfile: () => api.get('/lab/profile'),
  updateProfile: (data) => api.put('/lab/profile', data),
  changePassword: (data) => api.put('/lab/change-password', data),
  getProfileActivity: () => api.get('/lab/profile/activity'),
  updatePreferences: (data) => api.put('/lab/profile/preferences', data),
  uploadDocument: (formData) =>
    api.post('/lab/profile/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  deleteDocument: (documentId) => api.delete(`/lab/profile/documents/${documentId}`),
  revokeOtherSessions: () => api.post('/lab/profile/revoke-other-sessions'),

  // 13. Application Settings & Configuration
  getSettings: () => api.get('/lab/settings'),
  updateSettings: (data) => api.put('/lab/settings', data),
  resetSettings: () => api.post('/lab/settings/reset'),
  getSettingsHistory: () => api.get('/lab/settings/history'),
  testConnection: () => api.post('/lab/settings/test-connection'),
};
