/**
 * Doctor Clinical Workspace API Service
 * 
 * Centralized API client for the HMS Doctor Clinical Workspace.
 * Connects to backend /api/v1/doctor endpoints with JWT bearer authentication.
 */

import api from './api';

export const doctorService = {
  // 1. Dashboard Overview & Real KPIs
  getDashboard: () => api.get('/doctor/dashboard'),

  // 2. Doctor Patient Queue & Appointments
  getQueue: (params) => api.get('/doctor/queue', { params }),
  getAppointments: (params) => api.get('/doctor/appointments', { params }),
  getAppointmentById: (id) => api.get(`/doctor/appointments/${id}`),
  updateAppointmentStatus: (id, data) => api.patch(`/doctor/appointments/${id}/status`, data),
  confirmAppointment: (id) => api.patch(`/doctor/appointments/${id}/confirm`),
  cancelAppointment: (id, data) => api.patch(`/doctor/appointments/${id}/cancel`, data),
  rescheduleAppointment: (id, data) => api.patch(`/doctor/appointments/${id}/reschedule`, data),

  // 2b. Doctor Schedule & Availability Management
  getSchedule: (params) => api.get('/doctor/schedule', { params }),
  getScheduleSummary: (params) => api.get('/doctor/schedule/summary', { params }),
  getAvailability: () => api.get('/doctor/schedule/availability'),
  updateAvailability: (data) => api.put('/doctor/schedule/availability', data),
  getAvailableSlots: (params) => api.get('/doctor/schedule/available-slots', { params }),
  blockScheduleDate: (data) => api.post('/doctor/schedule/block-date', data),
  unblockScheduleDate: (date) => api.delete(`/doctor/schedule/block-date/${date}`),

  // 3. Authorized Patient Directory & Clinical Summary
  getPatients: (params) => api.get('/doctor/patients', { params }),
  getPatientDetails: (id) => api.get(`/doctor/patients/${id}`),

  // 4. Clinical Consultations
  getConsultations: (params) => api.get('/doctor/consultations', { params }),
  getConsultationById: (id) => api.get(`/doctor/consultations/${id}`),
  createConsultation: (data) => api.post('/doctor/consultations', data),
  updateConsultation: (id, data) => api.put(`/doctor/consultations/${id}`, data),

  // 5. Prescriptions Workspace
  getPrescriptions: (params) => api.get('/doctor/prescriptions', { params }),
  getPrescriptionById: (id) => api.get(`/doctor/prescriptions/${id}`),
  createPrescription: (data) => api.post('/doctor/prescriptions', data),
  updatePrescriptionStatus: (id, data) => api.patch(`/doctor/prescriptions/${id}/status`, data),
  getMedicines: (params) => api.get('/doctor/medicines', { params }),

  // 6. Notifications
  getNotifications: () => api.get('/doctor/notifications'),
  markNotificationRead: (id) => api.patch(`/doctor/notifications/${id}/read`),
  markAllNotificationsRead: () => api.patch('/doctor/notifications/mark-all-read'),

  // 7. Investigations — Laboratory & Radiology
  getInvestigationsSummary: () => api.get('/doctor/investigations/summary'),
  getLabTestCatalog: (params) => api.get('/doctor/investigations/lab-catalog', { params }),
  getInvestigations: (params) => api.get('/doctor/investigations', { params }),
  getInvestigationById: (id) => api.get(`/doctor/investigations/${id}`),
  createLabInvestigation: (data) => api.post('/doctor/investigations/lab', data),
  createRadiologyInvestigation: (data) => api.post('/doctor/investigations/radiology', data),
  cancelInvestigation: (id, data) => api.patch(`/doctor/investigations/${id}/cancel`, data),
  acknowledgeCriticalResult: (id, data) => api.patch(`/doctor/investigations/${id}/acknowledge-critical`, data),

  // 8. Clinical Follow-ups
  getFollowUpsSummary: () => api.get('/doctor/follow-ups/summary'),
  getFollowUps: (params) => api.get('/doctor/follow-ups', { params }),
  getFollowUpById: (id) => api.get(`/doctor/follow-ups/${id}`),
  createFollowUp: (data) => api.post('/doctor/follow-ups', data),
  rescheduleFollowUp: (id, data) => api.patch(`/doctor/follow-ups/${id}/reschedule`, data),
  cancelFollowUp: (id, data) => api.patch(`/doctor/follow-ups/${id}/cancel`, data),
  updateFollowUpStatus: (id, data) => api.patch(`/doctor/follow-ups/${id}/status`, data),
  sendFollowUpReminder: (id, data) => api.post(`/doctor/follow-ups/${id}/send-reminder`, data),
  getPatientFollowUpHistory: (patientId) => api.get(`/doctor/follow-ups/patient/${patientId}/history`),

  // 9. Doctor Leave Management
  getLeaves: (params) => api.get('/doctor/leave', { params }),
  getLeaveSummary: () => api.get('/doctor/leave/summary'),
  getLeaveTypes: () => api.get('/doctor/leave/types'),
  getLeaveConflicts: (params) => api.get('/doctor/leave/conflicts', { params }),
  getLeaveById: (id) => api.get(`/doctor/leave/${id}`),
  applyLeave: (data) => api.post('/doctor/leave', data),
  updateLeave: (id, data) => api.put(`/doctor/leave/${id}`, data),
  cancelLeave: (id, data) => api.patch(`/doctor/leave/${id}/cancel`, data),

  // 10. Doctor Clinical Reports
  getReportsOverview: (params) => api.get('/doctor/reports/overview', { params }),
  getDetailedReports: (params) => api.get('/doctor/reports/detailed', { params }),
  exportReports: (params) => api.get('/doctor/reports/export', {
    params,
    responseType: params?.format === 'csv' ? 'blob' : 'json',
  }),

  // 11. Doctor Profile & Account Security
  getProfile: () => api.get('/doctor/profile'),
  updateProfile: (data) => api.put('/doctor/profile', data),
  changePassword: (data) => api.put('/doctor/profile/password', data),
  uploadAvatar: (formData) => api.post('/doctor/profile/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),

  // 12. Doctor Application Settings
  getSettings: () => api.get('/doctor/settings'),
  updateSettings: (data) => api.put('/doctor/settings', data),
  revokeOtherSessions: () => api.post('/doctor/settings/revoke-other-sessions'),
  resetSettings: () => api.post('/doctor/settings/reset'),
};




