/**
 * Nursing Care Station API Service Layer
 * 
 * Production-ready API service connecting to backend /api/v1/nurse endpoints
 * with JWT bearer authentication, role-based security, and full persistence.
 */

import api from './api';

class NurseService {
  // 1. Dashboard Overview Aggregator
  async getDashboard() {
    const res = await api.get('/nurse/dashboard');
    return res.data || res;
  }

  // 2. Inpatients Directory
  async getInpatients(filter = {}) {
    const params = {};
    if (filter.ward) params.ward = filter.ward;
    if (filter.acuity) params.acuity = filter.acuity;
    if (filter.search) params.search = filter.search;

    const res = await api.get('/nurse/patients', { params });
    return { data: res.data || res || [] };
  }

  async getPatientDetails(id) {
    const res = await api.get(`/nurse/patients/${id}`);
    return res.data || res;
  }

  // 3. Vitals & Clinical Monitoring
  async getVitals(patientIdOrFilter = null, filterOptions = {}) {
    let params = {};
    if (typeof patientIdOrFilter === 'string' && patientIdOrFilter.trim()) {
      params.patientId = patientIdOrFilter.trim();
      params = { ...params, ...filterOptions };
    } else if (patientIdOrFilter && typeof patientIdOrFilter === 'object') {
      params = { ...patientIdOrFilter };
    }
    const res = await api.get('/nurse/vitals', { params });
    return { data: res.data || res || [] };
  }

  async addVitals(vitalsData) {
    const res = await api.post('/nurse/vitals', vitalsData);
    return { success: true, data: res.data || res };
  }

  async getFluidLogs() {
    const res = await api.get('/nurse/monitoring/io');
    return { data: res.data || res || [] };
  }

  async addFluidLog(fluidData) {
    const res = await api.post('/nurse/monitoring/io', fluidData);
    return { success: true, data: res.data || res };
  }

  // 4. eMAR Medication Administration
  async getMedications(filter = {}) {
    const params = {};
    if (filter.status) params.status = filter.status;
    if (filter.patientId) params.patientId = filter.patientId;
    if (filter.search) params.search = filter.search;
    if (filter.ward) params.ward = filter.ward;

    const res = await api.get('/nurse/medications', { params });
    return { data: res.data || res || [] };
  }

  async administerMedication(medId, payload = '') {
    const body = typeof payload === 'string' ? { notes: payload } : payload;
    const res = await api.post(`/nurse/medications/${medId}/administer`, body);
    return { success: true, data: res.data || res };
  }

  async holdMedication(medId, reason = '', notes = '') {
    const res = await api.post(`/nurse/medications/${medId}/hold`, { reason, notes });
    return { success: true, data: res.data || res };
  }

  async omitMedication(medId, reason = '', notes = '') {
    const res = await api.post(`/nurse/medications/${medId}/omit`, { reason, notes });
    return { success: true, data: res.data || res };
  }

  async unholdMedication(medId) {
    const res = await api.post(`/nurse/medications/${medId}/unhold`);
    return { success: true, data: res.data || res };
  }

  // 5. Attending Doctor Instructions
  async getDoctorInstructions(filter = {}) {
    const params = {};
    if (filter.status) params.status = filter.status;
    if (filter.priority) params.priority = filter.priority;
    if (filter.patientId) params.patientId = filter.patientId;
    if (filter.ward) params.ward = filter.ward;
    if (filter.department) params.department = filter.department;
    if (filter.search) params.search = filter.search;

    const res = await api.get('/nurse/instructions', { params });
    return { data: res.data || res || [] };
  }

  async acknowledgeInstruction(instructionId, notes = '') {
    const res = await api.post(`/nurse/instructions/${instructionId}/acknowledge`, { notes });
    return { success: true, data: res.data || res };
  }

  async startInstruction(instructionId, notes = '') {
    const res = await api.post(`/nurse/instructions/${instructionId}/start`, { notes });
    return { success: true, data: res.data || res };
  }

  async completeInstruction(instructionId, notes = '') {
    const res = await api.post(`/nurse/instructions/${instructionId}/complete`, { notes });
    return { success: true, data: res.data || res };
  }

  async cancelInstruction(instructionId, reason = '') {
    const res = await api.post(`/nurse/instructions/${instructionId}/cancel`, { reason });
    return { success: true, data: res.data || res };
  }

  async createCareTaskFromInstruction(instructionId, taskOverrides = {}) {
    const res = await api.post(`/nurse/instructions/${instructionId}/create-task`, taskOverrides);
    return { success: true, data: res.data || res };
  }

  async createDoctorInstruction(instructionData) {
    const res = await api.post('/nurse/instructions', instructionData);
    return { success: true, data: res.data || res };
  }

  // 6. Shift Care Tasks Checklist
  async getCareTasks(filter = {}) {
    const params = {};
    if (filter.completed !== undefined) params.completed = filter.completed;
    if (filter.patientId) params.patientId = filter.patientId;
    if (filter.category) params.category = filter.category;
    if (filter.priority) params.priority = filter.priority;
    if (filter.ward) params.ward = filter.ward;
    if (filter.search) params.search = filter.search;

    const res = await api.get('/nurse/tasks', { params });
    return { data: res.data || res || [] };
  }

  async createCareTask(taskData) {
    const res = await api.post('/nurse/tasks', taskData);
    return { success: true, data: res.data || res };
  }

  async toggleCareTask(taskId) {
    const res = await api.patch(`/nurse/tasks/${taskId}/toggle`);
    return { success: true, data: res.data || res };
  }

  // 7. Emergency Call Bells / Alerts
  async getAlerts(params = {}) {
    const res = await api.get('/nurse/alerts', { params });
    return { data: res.data || res || [] };
  }

  async getAlertKPIs(params = {}) {
    const res = await api.get('/nurse/alerts/kpi', { params });
    return { data: res.data || res || {} };
  }

  async getAlertById(alertId) {
    const res = await api.get(`/nurse/alerts/${alertId}`);
    return { data: res.data || res };
  }

  async syncClinicalAlerts() {
    const res = await api.post('/nurse/alerts/sync');
    return { success: true, data: res.data || res };
  }

  async triggerAlert(alertData) {
    const res = await api.post('/nurse/alerts', alertData);
    return { success: true, data: res.data || res };
  }

  async acknowledgeAlert(alertId, responderNote = '') {
    const res = await api.post(`/nurse/alerts/${alertId}/acknowledge`, { responderNote });
    return { success: true, data: res.data || res };
  }

  async startAlertResponse(alertId, notes = '') {
    const res = await api.post(`/nurse/alerts/${alertId}/start`, { notes });
    return { success: true, data: res.data || res };
  }

  async escalateAlert(alertId, payload = {}) {
    const res = await api.post(`/nurse/alerts/${alertId}/escalate`, payload);
    return { success: true, data: res.data || res };
  }

  async resolveAlert(alertId, resolutionNotes = '') {
    const res = await api.post(`/nurse/alerts/${alertId}/resolve`, { resolutionNotes });
    return { success: true, data: res.data || res };
  }

  async clearAlert(alertId, resolutionNotes = '') {
    return this.resolveAlert(alertId, resolutionNotes);
  }

  // 8. Shift Handover (SBAR)
  async getHandover(params = {}) {
    const res = await api.get('/nurse/handover', { params });
    return { data: res.data || res };
  }

  async getHandoverById(id) {
    const res = await api.get(`/nurse/handover/${id}`);
    return { data: res.data || res };
  }

  async getLiveHandoverSummary(params = {}) {
    const res = await api.get('/nurse/handover/live-summary', { params });
    return { data: res.data || res };
  }

  async saveHandover(handoverData) {
    const res = await api.post('/nurse/handover', handoverData);
    return { success: true, data: res.data || res };
  }

  async updateHandoverDraft(id, handoverData) {
    const res = await api.put(`/nurse/handover/${id}`, handoverData);
    return { success: true, data: res.data || res };
  }

  async acknowledgeHandover(id, acknowledgementNotes = '') {
    const res = await api.post(`/nurse/handover/${id}/acknowledge`, { acknowledgementNotes });
    return { success: true, data: res.data || res };
  }

  async amendHandover(id, note = '') {
    const res = await api.post(`/nurse/handover/${id}/amend`, { note });
    return { success: true, data: res.data || res };
  }

  async cancelHandover(id, reason = '') {
    const res = await api.post(`/nurse/handover/${id}/cancel`, { reason });
    return { success: true, data: res.data || res };
  }


  // 9. Nursing SOAP Progress Notes
  async getNotes(filterOrPatientId = null) {
    let params = {};
    if (typeof filterOrPatientId === 'string' && filterOrPatientId.trim()) {
      params.patientId = filterOrPatientId.trim();
    } else if (filterOrPatientId && typeof filterOrPatientId === 'object') {
      params = { ...filterOrPatientId };
    }
    const res = await api.get('/nurse/notes', { params });
    return { data: res.data || res || [] };
  }

  async addNote(noteData) {
    const res = await api.post('/nurse/notes', noteData);
    return { success: true, data: res.data || res };
  }

  async createNote(noteData) {
    return this.addNote(noteData);
  }

  // 10. Application Settings — Personal Preferences
  async getSettings() {
    const res = await api.get('/nurse/settings');
    return { data: res.data || res || {} };
  }

  async updateSettings(settingsData) {
    const res = await api.put('/nurse/settings', settingsData);
    return { success: true, data: res.data || res };
  }

  async revokeOtherSessions(currentRefreshToken = '') {
    const res = await api.post('/nurse/settings/revoke-other-sessions', { currentRefreshToken });
    return { success: true, data: res.data || res };
  }

  async resetSettings() {
    const res = await api.post('/nurse/settings/reset');
    return { success: true, data: res.data || res };
  }
}

export const nurseService = new NurseService();
