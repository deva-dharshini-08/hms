/**
 * Operation Theatre (OT) API Service
 * 
 * Provides HTTP client integration for Operation Theatre endpoints under /api/v1/ot
 */

import api from './api';

export const otService = {
  // 1. Dashboard Master Metrics & Indicators
  getDashboardSummary: (params) => api.get('/ot/dashboard', { params }),
  getSummaryMetrics: (params) => api.get('/ot/dashboard', { params }),

  // 2. Today's Surgery Schedule
  getTodaySchedule: (params) => api.get('/ot/schedule/today', { params }),

  // 3. Operation Theatres Availability, Management & Room Status
  getTheatresAvailability: (params) => api.get('/ot/theatres', { params }),
  getTheatreAvailability: (params) => api.get('/ot/theatres', { params }),
  getTheatres: (params) => api.get('/ot/theatres', { params }),
  getRoomStatusStats: (params) => api.get('/ot/theatres/stats', { params }),
  getRoomStatusTimeline: (params) => api.get('/ot/theatres/timeline', { params }),
  exportRoomStatus: (params) => api.get('/ot/theatres/export', { params, responseType: 'blob' }),
  createTheatre: (data) => api.post('/ot/theatres', data),
  getTheatreDetails: (id) => api.get(`/ot/theatres/${id}`),
  updateTheatreDetails: (id, data) => api.put(`/ot/theatres/${id}`, data),
  updateTheatreStatus: (id, data) => api.put(`/ot/theatres/${id}/status`, data),
  startRoomOccupancy: (id, data) => api.post(`/ot/theatres/${id}/occupancy/start`, data),
  endRoomOccupancy: (id, data) => api.post(`/ot/theatres/${id}/occupancy/end`, data),
  startCleaning: (id, data) => api.post(`/ot/theatres/${id}/cleaning/start`, data),
  updateCleaning: (id, data) => api.put(`/ot/theatres/${id}/cleaning`, data),
  completeCleaning: (id, data) => api.post(`/ot/theatres/${id}/cleaning/complete`, data),
  verifyCleaning: (id, data) => api.post(`/ot/theatres/${id}/cleaning/verify`, data),
  failCleaning: (id, data) => api.post(`/ot/theatres/${id}/cleaning/fail`, data),
  createMaintenanceRequest: (id, data) => api.post(`/ot/theatres/${id}/maintenance`, data),
  updateMaintenanceStatus: (id, reqId, data) => api.put(`/ot/theatres/${id}/maintenance/${reqId}`, data),
  recordSafetyInspection: (id, data) => api.post(`/ot/theatres/${id}/safety-inspection`, data),

  // 4. Live Operation Tracking & Active Procedures
  getLiveOperationTracking: (params) => api.get('/ot/surgeries/active', { params }),
  getActiveSurgeries: (params) => api.get('/ot/surgeries/active', { params }),

  // 5. Surgical Teams & Staff Availability Overview
  getSurgicalTeamsOverview: (params) => api.get('/ot/teams', { params }),
  getTeamAvailability: (params) => api.get('/ot/teams', { params }),
  getSurgicalStaffSummary: (params) => api.get('/ot/teams/stats', { params }),
  getSurgicalStaffDirectory: (params) => api.get('/ot/teams/staff', { params }),
  getStaffProfileDetails: (id) => api.get(`/ot/teams/staff/${id}`),
  updateStaffOTQualifications: (id, data) => api.put(`/ot/teams/staff/${id}/qualifications`, data),
  checkStaffAvailability: (id, params) => api.get(`/ot/teams/staff/${id}/availability`, { params }),
  validateTeamAssignment: (data) => api.post('/ot/teams/validate-assignment', data),
  getSurgicalTeamsList: (params) => api.get('/ot/teams/templates', { params }),
  createSurgicalTeam: (data) => api.post('/ot/teams/templates', data),
  getSurgicalTeamById: (id) => api.get(`/ot/teams/templates/${id}`),
  updateSurgicalTeam: (id, data) => api.put(`/ot/teams/templates/${id}`, data),
  deleteSurgicalTeam: (id) => api.delete(`/ot/teams/templates/${id}`),
  assignSurgeryTeam: (data) => api.post('/ot/teams/assign-surgery', data),
  replaceTeamMember: (data) => api.post('/ot/teams/replace-member', data),
  removeTeamMember: (data) => api.post('/ot/teams/remove-member', data),
  getSurgicalSchedule: (params) => api.get('/ot/teams/schedule', { params }),
  getSurgicalWorkload: (params) => api.get('/ot/teams/workload', { params }),
  exportSurgicalStaff: (params) => api.get('/ot/teams/export', { params, responseType: 'blob' }),

  // 6. Pre-operative Readiness Checklist Overview
  getPreOpReadinessOverview: (params) => api.get('/ot/checklists', { params }),
  getPreOpReadiness: (params) => api.get('/ot/checklists', { params }),

  // 7. Equipment and Consumables Overview & Alerts
  getEquipmentAndConsumablesOverview: (params) => api.get('/ot/equipment-consumables', { params }),
  getEquipment: async (params) => {
    try {
      const res = await api.get('/ot/equipment-consumables', { params });
      if (res?.success && res.data?.equipment) {
        return { success: true, data: res.data.equipment };
      }
      if (res?.data?.equipment) {
        return { success: true, data: res.data.equipment };
      }
      return { success: true, data: res?.data || [] };
    } catch (err) {
      return { success: false, data: [], message: err?.message };
    }
  },
  getConsumables: async (params) => {
    try {
      const res = await api.get('/ot/equipment-consumables', { params });
      if (res?.success && res.data?.consumables) {
        return { success: true, data: res.data.consumables };
      }
      if (res?.data?.consumables) {
        return { success: true, data: res.data.consumables };
      }
      return { success: true, data: res?.data || [] };
    } catch (err) {
      return { success: false, data: [], message: err?.message };
    }
  },

  // 8. Upcoming Surgeries & Real-time Scheduling Alerts
  getUpcomingSurgeriesAndAlerts: (params) => api.get('/ot/surgeries/upcoming', { params }),
  getUpcomingAlerts: (params) => api.get('/ot/surgeries/upcoming', { params }),

  // 9. Procedure and Post-operative Overview
  getProcedureAndPostOpOverview: (params) => api.get('/ot/post-op', { params }),

  // 10. Operational Analytics & Utilization Breakdown
  getAnalyticsAndReports: (params) => api.get('/ot/reports', { params }),

  // 11. Surgery Bookings & Lifecycle Actions
  getSurgeriesStats: (params) => api.get('/ot/surgeries/stats', { params }),
  getSurgeriesCalendar: (params) => api.get('/ot/surgeries/calendar', { params }),
  exportSurgeries: (params) => api.get('/ot/surgeries/export', { params, responseType: 'blob' }),
  searchPatients: (params) => api.get('/ot/surgeries/patients/search', { params }),
  getStaffRoster: (params) => api.get('/ot/surgeries/staff-roster', { params }),

  bookSurgery: (data) => api.post('/ot/surgeries', data),
  getSurgeries: (params) => api.get('/ot/surgeries', { params }),
  getSurgeryById: (id) => api.get(`/ot/surgeries/${id}`),
  updateSurgery: (id, data) => api.put(`/ot/surgeries/${id}`, data),
  updateSurgeryStatus: (id, data) => api.put(`/ot/surgeries/${id}/status`, data),
  rescheduleSurgery: (id, data) => api.post(`/ot/surgeries/${id}/reschedule`, data),
  cancelSurgery: (id, data) => api.post(`/ot/surgeries/${id}/cancel`, data),
  postponeSurgery: (id, data) => api.post(`/ot/surgeries/${id}/postpone`, data),
  startSurgery: (id, data) => api.post(`/ot/surgeries/${id}/start`, data),
  completeSurgery: (id, data) => api.post(`/ot/surgeries/${id}/complete`, data),
  updatePreOpChecklist: (id, data) => api.put(`/ot/surgeries/${id}/checklist`, data),
  savePostOpNotes: (id, data) => api.post(`/ot/surgeries/${id}/post-op-notes`, data),

  // 12. OT Operational Configurations
  getSettings: () => api.get('/ot/settings'),
  getOTSettings: () => api.get('/ot/settings'),
  updateOTSettings: (data) => api.put('/ot/settings', data),

  // 13. Post-Op Recovery (PACU) Workflows
  getRecoveryStats: (params) => api.get('/ot/recovery/stats', { params }),
  getRecoveryPatients: (params) => api.get('/ot/recovery/patients', { params }),
  getEligibleSurgeriesForRecovery: (params) => api.get('/ot/recovery/eligible-surgeries', { params }),
  getRecoveryBays: (params) => api.get('/ot/recovery/bays', { params }),
  admitPatientToRecovery: (data) => api.post('/ot/recovery/admit', data),
  exportRecoveryCsv: (params) => api.get('/ot/recovery/export', { params, responseType: 'blob' }),
  getRecoveryDetails: (id) => api.get(`/ot/recovery/patients/${id}`),
  recordRecoveryVitals: (id, data) => api.post(`/ot/recovery/patients/${id}/vitals`, data),
  recordPainAssessment: (id, data) => api.post(`/ot/recovery/patients/${id}/pain`, data),
  addNursingNote: (id, data) => api.post(`/ot/recovery/patients/${id}/notes`, data),
  recordMedicationAdministration: (id, medId, data) => api.put(`/ot/recovery/patients/${id}/medications/${medId}`, data),
  recordRecoveryAssessment: (id, data) => api.post(`/ot/recovery/patients/${id}/assessment`, data),
  updateRecoveryChecklist: (id, data) => api.put(`/ot/recovery/patients/${id}/checklist`, data),
  resolveClinicalAlert: (id, alertId, data) => api.put(`/ot/recovery/patients/${id}/alerts/${alertId}`, data),
  recordDoctorReview: (id, data) => api.post(`/ot/recovery/patients/${id}/doctor-review`, data),
  authorizeTransfer: (id, data) => api.post(`/ot/recovery/patients/${id}/authorize-transfer`, data),
  completeTransfer: (id, data) => api.post(`/ot/recovery/patients/${id}/complete-transfer`, data),
  getRecoveryTimeline: (id) => api.get(`/ot/recovery/patients/${id}/timeline`),
};

export default otService;
