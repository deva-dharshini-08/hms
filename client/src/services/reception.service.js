/**
 * Reception API Service
 * 
 * Interacts with backend /api/v1/reception endpoints using the authenticated Axios client.
 */

import api from './api';

export const receptionService = {
  // 1. Dashboard Overview
  getDashboard: () => api.get('/reception/dashboard'),

  // 2. Patients
  getPatients: (params) => api.get('/reception/patients', { params }),
  getPatientsSummary: () => api.get('/reception/patients/summary'),
  checkDuplicatePatient: (params) => api.get('/reception/patients/check-duplicate', { params }),
  getPatientById: (id) => api.get(`/reception/patients/${id}`),
  updatePatient: (id, data) => api.put(`/reception/patients/${id}`, data),
  updatePatientStatus: (id, data) => api.patch(`/reception/patients/${id}/status`, data),
  verifyPatientIdentity: (id, data) => api.post(`/reception/patients/${id}/verify-identity`, data),
  createPatient: (data) => api.post('/reception/patients', data),

  // 3. Clinical Master Data
  getDoctors: (params) => api.get('/reception/doctors', { params }),
  getDepartments: () => api.get('/reception/departments'),

  // 4. Appointments
  getAppointments: (params) => api.get('/reception/appointments', { params }),
  getAppointmentsSummary: (params) => api.get('/reception/appointments/summary', { params }),
  getDoctorAvailabilitySlots: (params) => api.get('/reception/appointments/availability', { params }),
  getAppointmentsAnalytics: (params) => api.get('/reception/appointments/analytics', { params }),
  getWaitingList: (params) => api.get('/reception/appointments/waiting-list', { params }),
  addToWaitingList: (data) => api.post('/reception/appointments/waiting-list', data),
  removeFromWaitingList: (id) => api.delete(`/reception/appointments/waiting-list/${id}`),
  offerWaitingListSlot: (id, data) => api.post(`/reception/appointments/waiting-list/${id}/offer-slot`, data),
  getAppointmentById: (id) => api.get(`/reception/appointments/${id}`),
  bookAppointment: (data) => api.post('/reception/appointments', data),
  rescheduleAppointment: (id, data) => api.post(`/reception/appointments/${id}/reschedule`, data),
  cancelAppointment: (id, data) => api.post(`/reception/appointments/${id}/cancel`, data),
  checkInAppointment: (id) => api.post(`/reception/appointments/${id}/check-in`),
  updateAppointmentStatus: (id, data) => api.patch(`/reception/appointments/${id}/status`, data),

  // 5. Live Queue & Tokens
  getQueueTokens: (params) => api.get('/reception/queue', { params }),
  getQueueSummary: (params) => api.get('/reception/queue/summary', { params }),
  getDepartmentQueues: (params) => api.get('/reception/queue/departments', { params }),
  getDoctorQueues: (params) => api.get('/reception/queue/doctors', { params }),
  getQueueAnalytics: (params) => api.get('/reception/queue/analytics', { params }),
  getPublicQueueDisplay: () => api.get('/reception/queue/public-display'),
  callNextPatient: (data) => api.post('/reception/queue/call-next', data),
  createOpdToken: (data) => api.post('/reception/queue/token', data),
  updateQueueAction: (token, action, extra = {}) => api.patch(`/reception/queue/${token}/action`, { action, ...extra }),

  // 5b. Front-Desk Check-In / Check-Out Workstation
  getCheckInOutSummary: (params) => api.get('/reception/check-in-out/summary', { params }),
  getCheckInOutRecords: (params) => api.get('/reception/check-in-out/records', { params }),
  searchPatientForCheckIn: (params) => api.get('/reception/check-in-out/search-patient', { params }),
  getCheckInOutHistory: (params) => api.get('/reception/check-in-out/history', { params }),
  processCheckIn: (data) => api.post('/reception/check-in-out/check-in', data),
  processWalkInCheckIn: (data) => api.post('/reception/check-in-out/walk-in', data),
  processEmergencyCheckIn: (data) => api.post('/reception/check-in-out/emergency', data),
  validateCheckOutEligibility: (id) => api.get(`/reception/check-in-out/${id}/check-out-validation`),
  processCheckOut: (id, data) => api.post(`/reception/check-in-out/${id}/check-out`, data),

  // 5c. Outpatient (OPD) Registration Workstation
  getOpdSummary: (params) => api.get('/reception/opd/summary', { params }),
  getOpdRecords: (params) => api.get('/reception/opd/records', { params }),
  getOpdRecordById: (id) => api.get(`/reception/opd/records/${id}`),
  searchPatientForOpd: (params) => api.get('/reception/opd/search-patient', { params }),
  registerOpdVisit: (data) => api.post('/reception/opd/register', data),
  checkInOpdVisit: (id) => api.post(`/reception/opd/records/${id}/check-in`),
  cancelOpdVisit: (id, data) => api.post(`/reception/opd/records/${id}/cancel`, data),
  updateOpdVisit: (id, data) => api.patch(`/reception/opd/records/${id}`, data),
  initiateOpdAdmission: (id, data) => api.post(`/reception/opd/records/${id}/initiate-admission`, data),

  // 6. Bed Availability & Inpatient Admission
  getBedAvailability: (params) => api.get('/reception/beds', { params }),
  getAdmissionsSummary: (params) => api.get('/reception/admissions/summary', { params }),
  getAdmissions: (params) => api.get('/reception/admissions', { params }),
  getAdmissionById: (id) => api.get(`/reception/admissions/${id}`),
  searchPatientForAdmission: (params) => api.get('/reception/admissions/search-patient', { params }),
  createAdmission: (data) => api.post('/reception/admissions', data),
  transferBed: (id, data) => api.post(`/reception/admissions/${id}/transfer-bed`, data),
  updateDischargePlanning: (id, data) => api.post(`/reception/admissions/${id}/discharge-planning`, data),
  dischargePatient: (id, data) => api.post(`/reception/admissions/${id}/discharge`, data),
  cancelAdmission: (id, data) => api.post(`/reception/admissions/${id}/cancel`, data),
  updateAdmission: (id, data) => api.patch(`/reception/admissions/${id}`, data),

  // 7. Billing Coordination
  getBills: (params) => api.get('/reception/billing/invoices', { params }),
  getBillingSummary: (params) => api.get('/reception/billing/summary', { params }),
  getBillingInvoices: (params) => api.get('/reception/billing/invoices', { params }),
  getBillingInvoiceById: (id) => api.get(`/reception/billing/invoices/${id}`),
  searchPatientForBilling: (params) => api.get('/reception/billing/search-patient', { params }),
  getPatientBillableServices: (patientId, params) => api.get(`/reception/billing/patient-services/${patientId}`, { params }),
  createInvoice: (data) => api.post('/reception/billing/invoices', data),
  collectPayment: (id, data) => api.post(`/reception/billing/invoices/${id}/pay`, data),
  applyDiscount: (id, data) => api.post(`/reception/billing/invoices/${id}/discount`, data),
  processRefund: (id, data) => api.post(`/reception/billing/invoices/${id}/refund`, data),
  cancelInvoice: (id, data) => api.post(`/reception/billing/invoices/${id}/cancel`, data),
  sendPaymentReminder: (id, data) => api.post(`/reception/billing/invoices/${id}/reminder`, data),
  getBillingAnalytics: (params) => api.get('/reception/billing/analytics', { params }),

  // 8. Notifications
  getNotifications: (params) => api.get('/reception/notifications', { params }),
  getNotificationsSummary: () => api.get('/reception/notifications/summary'),
  markNotificationRead: (id) => api.patch(`/reception/notifications/${id}/read`),
  markNotificationUnread: (id) => api.patch(`/reception/notifications/${id}/unread`),
  toggleNotificationImportant: (id, data) => api.patch(`/reception/notifications/${id}/important`, data),
  markAllNotificationsRead: () => api.patch('/reception/notifications/mark-all-read'),
  archiveNotification: (id) => api.delete(`/reception/notifications/${id}`),
  getNotificationPreferences: () => api.get('/reception/notifications/preferences'),
  updateNotificationPreferences: (data) => api.put('/reception/notifications/preferences', data),

  // 9. Profile & Security
  getProfile: () => api.get('/reception/profile'),
  updateProfile: (data) => api.put('/reception/profile', data),
  uploadProfilePhoto: (formData) => api.post('/reception/profile/photo', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  deleteProfilePhoto: () => api.delete('/reception/profile/photo'),
  uploadProfileDocument: (formData) => api.post('/reception/profile/documents', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  deleteProfileDocument: (documentId) => api.delete(`/reception/profile/documents/${documentId}`),
  changePassword: (data) => api.put('/reception/change-password', data),
  getProfileActivity: () => api.get('/reception/profile/activity'),
  revokeOtherSessions: () => api.post('/reception/profile/revoke-other-sessions'),
  getWorkSummary: () => api.get('/reception/profile/work-summary'),

  // 10. Application Settings
  getSettings: () => api.get('/reception/settings'),
  updateSettings: (data) => api.put('/reception/settings', data),
  resetSettings: () => api.post('/reception/settings/reset'),
};
