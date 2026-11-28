/**
 * Radiology & Imaging API Service
 * 
 * Centralized API client for the HMS Radiology & Imaging portal.
 * Connects to backend /api/v1/radiology endpoints with JWT bearer authentication.
 */

import api from './api';

export const radiologyService = {
  // 1. Dashboard Overview & Real KPIs
  getDashboard: (params) => api.get('/radiology/dashboard', { params }),

  // 2. Imaging Requests
  getRequests: (params) => api.get('/radiology/requests', { params }),
  getRequestsSummary: (params) => api.get('/radiology/requests/summary', { params }),
  getRequestById: (id) => api.get(`/radiology/requests/${id}`),
  createRequest: (data) => api.post('/radiology/requests', data),
  updateRequest: (id, data) => api.put(`/radiology/requests/${id}`, data),
  cancelRequest: (id, data) => api.patch(`/radiology/requests/${id}/cancel`, data),
  assignRequestStaff: (id, data) => api.patch(`/radiology/requests/${id}/assign`, data),
  updateRequestStatus: (id, data) => api.patch(`/radiology/requests/${id}/status`, data),
  searchPatients: (params) => api.get('/radiology/patients/search', { params }),
  getDoctors: (params) => api.get('/radiology/doctors', { params }),
  getProcedures: (params) => api.get('/radiology/procedures', { params }),
  uploadAttachment: (formData) => api.post('/radiology/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),

  // 2b. Invoicing & Billing
  createInvoice: (data) => api.post('/radiology/billing/invoice', data),
  getBillingInvoices: (params) => api.get('/radiology/billing/invoices', { params }),
  getBillingInvoiceById: (id) => api.get(`/radiology/billing/invoices/${id}`),
  getBillingInvoicePrint: (id) => api.get(`/radiology/billing/invoices/${id}/print`),
  getBillingReceiptPrint: (id, receiptId) => api.get(`/radiology/billing/invoices/${id}/receipt/${receiptId}`),
  getBillingSummary: (params) => api.get('/radiology/billing/summary', { params }),
  getBillingAnalytics: (params) => api.get('/radiology/billing/analytics', { params }),
  recordBillingPayment: (data) => api.post('/radiology/billing/record-payment', data),
  processBillingRefund: (id, data) => api.post(`/radiology/billing/invoices/${id}/refund`, data),
  applyBillingDiscount: (id, data) => api.post(`/radiology/billing/invoices/${id}/discount`, data),
  cancelBillingInvoice: (id, data) => api.put(`/radiology/billing/invoices/${id}/cancel`, data),
  sendPaymentReminder: (id, data) => api.post(`/radiology/billing/invoices/${id}/reminder`, data),
  getConfiguredServices: (params) => api.get('/radiology/billing/services', { params }),

  // 3. Appointments & Scheduling
  getAppointments: (params) => api.get('/radiology/appointments', { params }),
  getAppointmentsSummary: (params) => api.get('/radiology/appointments/summary', { params }),
  getAvailableSlots: (params) => api.get('/radiology/appointments/slots', { params }),
  getSchedulingAnalytics: (params) => api.get('/radiology/appointments/analytics', { params }),
  getAppointmentById: (id) => api.get(`/radiology/appointments/${id}`),
  bookAppointment: (data) => api.post('/radiology/appointments', data),
  confirmAppointment: (id, data) => api.patch(`/radiology/appointments/${id}/confirm`, data),
  checkInAppointment: (id, data) => api.patch(`/radiology/appointments/${id}/check-in`, data),
  rescheduleAppointment: (id, data) => api.patch(`/radiology/appointments/${id}/reschedule`, data),
  cancelAppointment: (id, data) => api.patch(`/radiology/appointments/${id}/cancel`, data),
  getWaitingList: (params) => api.get('/radiology/appointments/waiting-list', { params }),
  addToWaitingList: (data) => api.post('/radiology/appointments/waiting-list', data),
  offerWaitingListSlot: (id, data) => api.post(`/radiology/appointments/waiting-list/${id}/offer-slot`, data),
  sendAppointmentReminder: (id, data) => api.post(`/radiology/appointments/${id}/reminder`, data),

  // Backward-compatible aliases
  getSchedules: (params) => api.get('/radiology/appointments', { params }),
  createSchedule: (data) => api.post('/radiology/appointments', data),
  updateSchedule: (id, data) => api.patch(`/radiology/appointments/${id}/reschedule`, data),

  // 4. Patient Preparation & Checklist
  getPreparations: (params) => api.get('/radiology/preparation', { params }),
  updatePreparation: (id, data) => api.patch(`/radiology/preparation/${id}`, data),

  // 5. Imaging Queue & Modality Assignment
  getQueue: (params) => api.get('/radiology/queue', { params }),
  updateQueueStatus: (id, data) => api.patch(`/radiology/queue/${id}/status`, data),

  // 6. Study Processing, Tracking & Acquisition
  getStudiesSummary: (params) => api.get('/radiology/studies/summary', { params }),
  getStudies: (params) => api.get('/radiology/studies', { params }),
  getStudyById: (id) => api.get(`/radiology/studies/${id}`),
  updateStudyStatus: (id, data) => api.patch(`/radiology/studies/${id}/status`, data),
  startStudy: (id, data) => api.patch(`/radiology/studies/${id}/start`, data),
  markImagesAcquired: (id, data) => api.patch(`/radiology/studies/${id}/images-acquired`, data),
  updateQualityCheck: (id, data) => api.patch(`/radiology/studies/${id}/quality-check`, data),
  completeStudy: (id, data) => api.patch(`/radiology/studies/${id}/complete`, data),
  holdStudy: (id, data) => api.patch(`/radiology/studies/${id}/hold`, data),
  resumeStudy: (id, data) => api.patch(`/radiology/studies/${id}/resume`, data),
  assignStudyStaff: (id, data) => api.patch(`/radiology/studies/${id}/assign`, data),
  addStudyNote: (id, data) => api.post(`/radiology/studies/${id}/notes`, data),
  uploadStudyAttachment: (id, formData) =>
    api.post(`/radiology/studies/${id}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  // 7. Report Entry & Interpretation Workstation
  getReportsSummary: (params) => api.get('/radiology/reports/summary', { params }),
  getReports: (params) => api.get('/radiology/reports', { params }),
  getReportById: (id) => api.get(`/radiology/reports/${id}`),
  getReportPrintData: (id) => api.get(`/radiology/reports/${id}/print`),
  getReportsPending: (params) => api.get('/radiology/reports/pending', { params }),
  submitReportEntry: (id, data) => api.post(`/radiology/reports/${id}/entry`, data),
  startReportReview: (id) => api.patch(`/radiology/reports/${id}/review`),
  amendReport: (id, data) => api.patch(`/radiology/reports/${id}/amend`, data),
  addAttachment: (id, data) => api.post(`/radiology/reports/${id}/attachments`, data),
  uploadReportAttachment: (id, formData) =>
    api.post(`/radiology/reports/${id}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  // 8. Report Verification & Release Workstation
  getVerificationQueue: (params) => api.get('/radiology/reports/verification', { params }),
  verifyReport: (id, data) => api.patch(`/radiology/reports/${id}/verify`, data),
  returnReport: (id, data) => api.patch(`/radiology/reports/${id}/return`, data),
  releaseReport: (id, data) => api.patch(`/radiology/reports/${id}/release`, data),

  // 9. Critical & Abnormal Findings
  getCriticalFindings: (params) => api.get('/radiology/critical-findings', { params }),
  acknowledgeCritical: (id, data) => api.patch(`/radiology/critical-findings/${id}/acknowledge`, data),
  // 10. Longitudinal Imaging Records Directory & Archive
  getImagingRecordsSummary: (params) => api.get('/radiology/records/summary', { params }),
  getImagingRecords: (params) => api.get('/radiology/records', { params }),
  getImagingRecordById: (id) => api.get(`/radiology/records/${id}`),
  getRecordTimeline: (id) => api.get(`/radiology/records/${id}/timeline`),
  uploadRecordAttachment: (id, formData) =>
    api.post(`/radiology/records/${id}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  addRecordAttachment: (id, data) => api.post(`/radiology/records/${id}/attachments`, data),
  deleteRecordAttachment: (id, attachmentId) => api.delete(`/radiology/records/${id}/attachments/${attachmentId}`),
  getImagingRecordPrint: (id) => api.get(`/radiology/records/${id}/print`),

  // 11. Staff Lookup & Patients
  getStaff: (params) => api.get('/radiology/staff', { params }),
  getPatients: (params) => api.get('/radiology/patients', { params }),
  getPatientHistory: (id) => api.get(`/radiology/patients/${id}/history`),
  getPatientHistoryPrint: (id) => api.get(`/radiology/patients/${id}/print-history`),

  // 12. Equipment Status & Maintenance
  getEquipment: (params) => api.get('/radiology/equipment', { params }),
  updateEquipment: (id, data) => api.patch(`/radiology/equipment/${id}`, data),

  // 13. Notifications
  getNotifications: () => api.get('/radiology/notifications'),
  markNotificationRead: (id) => api.patch(`/radiology/notifications/${id}/read`),
  markAllNotificationsRead: () => api.patch('/radiology/notifications/mark-all-read'),

  // 14. Profile & Security
  getProfile: () => api.get('/radiology/profile'),
  updateProfile: (data) => api.put('/radiology/profile', data),
  uploadProfilePhoto: (formData) => api.post('/radiology/profile/photo', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  deleteProfilePhoto: () => api.delete('/radiology/profile/photo'),
  changePassword: (data) => api.put('/radiology/change-password', data),
  updatePreferences: (data) => api.put('/radiology/profile/preferences', data),
  revokeOtherSessions: () => api.post('/radiology/profile/revoke-other-sessions'),
  getProfileActivity: () => api.get('/radiology/profile/activity'),

  // 15. Operational Application Settings
  getSettings: () => api.get('/radiology/settings'),
  updateSettings: (data) => api.put('/radiology/settings', data),
  resetSettings: () => api.post('/radiology/settings/reset'),
  getSettingsHistory: () => api.get('/radiology/settings/history'),
};
