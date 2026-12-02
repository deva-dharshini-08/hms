/**
 * Nursing Care Station Routes
 * 
 * Secure API endpoints for the Nursing Care Station:
 * Dashboard, Inpatients, Vitals, Medications (eMAR), Doctor Instructions,
 * Care Tasks, Emergency Alerts, Handover, and Nursing Notes.
 */

const express = require('express');
const router = express.Router();
const nurseController = require('../controllers/nurse.controller');
const { protect } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

// All nurse routes require valid JWT and appropriate clinical role
router.use(protect);
router.use(requireRole('NURSE', 'SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR'));

// 1. Dashboard Overview
router.get('/dashboard', (req, res, next) => nurseController.getDashboard(req, res, next));

// 2. Inpatients Directory
router.get('/patients', (req, res, next) => nurseController.getPatients(req, res, next));
router.get('/patients/:id', (req, res, next) => nurseController.getPatientDetails(req, res, next));

// 3. Vitals & Monitoring
router.get('/vitals', (req, res, next) => nurseController.getVitals(req, res, next));
router.post('/vitals', (req, res, next) => nurseController.recordVitals(req, res, next));
router.get('/monitoring/io', (req, res, next) => nurseController.getFluidLogs(req, res, next));
router.post('/monitoring/io', (req, res, next) => nurseController.logFluidEntry(req, res, next));

// 4. eMAR Medication Administration
router.get('/medications', (req, res, next) => nurseController.getMedications(req, res, next));
router.post('/medications/:id/administer', (req, res, next) => nurseController.administerMedication(req, res, next));
router.post('/medications/:id/hold', (req, res, next) => nurseController.holdMedication(req, res, next));
router.post('/medications/:id/omit', (req, res, next) => nurseController.omitMedication(req, res, next));
router.post('/medications/:id/unhold', (req, res, next) => nurseController.unholdMedication(req, res, next));

// 5. Attending Doctor Instructions
router.get('/instructions', (req, res, next) => nurseController.getDoctorInstructions(req, res, next));
router.post('/instructions', (req, res, next) => nurseController.createDoctorInstruction(req, res, next));
router.post('/instructions/:id/acknowledge', (req, res, next) => nurseController.acknowledgeInstruction(req, res, next));
router.post('/instructions/:id/start', (req, res, next) => nurseController.startInstruction(req, res, next));
router.post('/instructions/:id/complete', (req, res, next) => nurseController.completeInstruction(req, res, next));
router.post('/instructions/:id/cancel', (req, res, next) => nurseController.cancelInstruction(req, res, next));
router.post('/instructions/:id/create-task', (req, res, next) => nurseController.createCareTaskFromInstruction(req, res, next));

// 6. Shift Care Tasks Checklist
router.get('/tasks', (req, res, next) => nurseController.getCareTasks(req, res, next));
router.post('/tasks', (req, res, next) => nurseController.createCareTask(req, res, next));
router.patch('/tasks/:id/toggle', (req, res, next) => nurseController.toggleCareTask(req, res, next));

// 7. Emergency Call Bells & Alerts
router.get('/alerts/kpi', (req, res, next) => nurseController.getAlertKPIs(req, res, next));
router.post('/alerts/sync', (req, res, next) => nurseController.syncClinicalAlerts(req, res, next));
router.get('/alerts', (req, res, next) => nurseController.getAlerts(req, res, next));
router.get('/alerts/:id', (req, res, next) => nurseController.getAlertById(req, res, next));
router.post('/alerts', (req, res, next) => nurseController.triggerAlert(req, res, next));
router.post('/alerts/:id/acknowledge', (req, res, next) => nurseController.acknowledgeAlert(req, res, next));
router.post('/alerts/:id/start', (req, res, next) => nurseController.startAlertResponse(req, res, next));
router.post('/alerts/:id/escalate', (req, res, next) => nurseController.escalateAlert(req, res, next));
router.post('/alerts/:id/resolve', (req, res, next) => nurseController.resolveAlert(req, res, next));

// 8. Shift Handover (SBAR)
router.get('/handover/live-summary', (req, res, next) => nurseController.getLiveHandoverSummary(req, res, next));
router.get('/handover', (req, res, next) => nurseController.getHandover(req, res, next));
router.get('/handover/:id', (req, res, next) => nurseController.getHandoverById(req, res, next));
router.post('/handover', (req, res, next) => nurseController.saveHandover(req, res, next));
router.put('/handover/:id', (req, res, next) => nurseController.updateHandoverDraft(req, res, next));
router.post('/handover/:id/acknowledge', (req, res, next) => nurseController.acknowledgeHandover(req, res, next));
router.post('/handover/:id/amend', (req, res, next) => nurseController.amendHandover(req, res, next));
router.post('/handover/:id/cancel', (req, res, next) => nurseController.cancelHandover(req, res, next));

// 9. Nursing SOAP Progress Notes
router.get('/notes', (req, res, next) => nurseController.getNotes(req, res, next));
router.post('/notes', (req, res, next) => nurseController.createNote(req, res, next));

// 10. Application Settings — Personal Preferences
// NOTE: /settings/revoke-other-sessions and /settings/reset must precede the generic /settings routes
router.post('/settings/revoke-other-sessions', (req, res, next) => nurseController.revokeOtherSessions(req, res, next));
router.post('/settings/reset', (req, res, next) => nurseController.resetNurseSettings(req, res, next));
router.get('/settings', (req, res, next) => nurseController.getNurseSettings(req, res, next));
router.put('/settings', (req, res, next) => nurseController.updateNurseSettings(req, res, next));

module.exports = router;
