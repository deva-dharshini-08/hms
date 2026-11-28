/**
 * Operation Theatre (OT) Routes
 * 
 * Mounts endpoints for /api/v1/ot
 * Protected by JWT authentication and RBAC guards
 */

const express = require('express');
const router = express.Router();
const otController = require('../controllers/ot.controller');
const { protect, restrictTo } = require('../middleware/auth');

// All OT routes require authentication
router.use(protect);

// Allowed clinical and administrative roles for Operation Theatre operations
const otAuthorized = restrictTo('ot_staff', 'doctor', 'nurse', 'hospital_admin', 'super_admin');

// 1. Dashboard Master Metrics & Operational Indicators
router.get('/dashboard', otAuthorized, otController.getDashboardSummary.bind(otController));

// 2. Today's Surgery Schedule
router.get('/schedule/today', otAuthorized, otController.getTodaySchedule.bind(otController));

// 3. Operation Theatres Availability, Management & Room Status
router.get('/theatres/stats', otAuthorized, otController.getRoomStatusStats.bind(otController));
router.get('/theatres/timeline', otAuthorized, otController.getRoomStatusTimeline.bind(otController));
router.get('/theatres/export', otAuthorized, otController.exportRoomStatus.bind(otController));
router.post('/theatres', otAuthorized, otController.createOperationTheatre.bind(otController));
router.get('/theatres', otAuthorized, otController.getTheatresAvailability.bind(otController));

router.get('/theatres/:id', otAuthorized, otController.getTheatreDetails.bind(otController));
router.put('/theatres/:id', otAuthorized, otController.updateTheatreDetails.bind(otController));
router.put('/theatres/:id/status', otAuthorized, otController.updateTheatreStatus.bind(otController));
router.post('/theatres/:id/occupancy/start', otAuthorized, otController.startRoomOccupancy.bind(otController));
router.post('/theatres/:id/occupancy/end', otAuthorized, otController.endRoomOccupancy.bind(otController));
router.post('/theatres/:id/cleaning/start', otAuthorized, otController.startCleaning.bind(otController));
router.put('/theatres/:id/cleaning', otAuthorized, otController.updateCleaning.bind(otController));
router.post('/theatres/:id/cleaning/complete', otAuthorized, otController.completeCleaning.bind(otController));
router.post('/theatres/:id/cleaning/verify', otAuthorized, otController.verifyCleaning.bind(otController));
router.post('/theatres/:id/cleaning/fail', otAuthorized, otController.failCleaning.bind(otController));
router.post('/theatres/:id/maintenance', otAuthorized, otController.createMaintenanceRequest.bind(otController));
router.put('/theatres/:id/maintenance/:reqId', otAuthorized, otController.updateMaintenanceStatus.bind(otController));
router.post('/theatres/:id/safety-inspection', otAuthorized, otController.recordSafetyInspection.bind(otController));

// 4. Live Operation Tracking & Active Procedures
router.get('/surgeries/active', otAuthorized, otController.getLiveOperationTracking.bind(otController));

// 5. Surgical Teams & Staff Workforce Management
router.get('/teams/stats', otAuthorized, otController.getSurgicalStaffSummary.bind(otController));
router.get('/teams/staff', otAuthorized, otController.getSurgicalStaffDirectory.bind(otController));
router.get('/teams/staff/:id', otAuthorized, otController.getStaffProfileDetails.bind(otController));
router.put('/teams/staff/:id/qualifications', otAuthorized, otController.updateStaffOTQualifications.bind(otController));
router.get('/teams/staff/:id/availability', otAuthorized, otController.checkStaffAvailability.bind(otController));

router.post('/teams/validate-assignment', otAuthorized, otController.validateTeamAssignment.bind(otController));
router.post('/teams/assign-surgery', otAuthorized, otController.assignSurgeryTeam.bind(otController));
router.post('/teams/replace-member', otAuthorized, otController.replaceTeamMember.bind(otController));
router.post('/teams/remove-member', otAuthorized, otController.removeTeamMember.bind(otController));

router.get('/teams/templates', otAuthorized, otController.getSurgicalTeamsList.bind(otController));
router.post('/teams/templates', otAuthorized, otController.createSurgicalTeam.bind(otController));
router.get('/teams/templates/:id', otAuthorized, otController.getSurgicalTeamById.bind(otController));
router.put('/teams/templates/:id', otAuthorized, otController.updateSurgicalTeam.bind(otController));
router.delete('/teams/templates/:id', otAuthorized, otController.deleteSurgicalTeam.bind(otController));

router.get('/teams/schedule', otAuthorized, otController.getSurgicalSchedule.bind(otController));
router.get('/teams/workload', otAuthorized, otController.getSurgicalWorkload.bind(otController));
router.get('/teams/export', otAuthorized, otController.exportSurgicalStaff.bind(otController));

// Backward-compatible summary for OT Dashboard
router.get('/teams', otAuthorized, otController.getSurgicalTeamsOverview.bind(otController));

// 6. Pre-operative Readiness Checklist Overview
router.get('/checklists', otAuthorized, otController.getPreOpReadinessOverview.bind(otController));

// 7. Equipment and Consumables Status & Alerts
router.get('/equipment-consumables', otAuthorized, otController.getEquipmentAndConsumablesOverview.bind(otController));

// 8. Upcoming Surgeries & Scheduling Alerts
router.get('/surgeries/upcoming', otAuthorized, otController.getUpcomingSurgeriesAndAlerts.bind(otController));

// 9. Procedure and Post-operative Documentation Overview
router.get('/post-op', otAuthorized, otController.getProcedureAndPostOpOverview.bind(otController));

// 10. Surgery Statistics & OT Utilization Analytics
router.get('/reports', otAuthorized, otController.getAnalyticsAndReports.bind(otController));

// 11. Surgery Bookings, Metadata & Lifecycle Actions
router.get('/surgeries/stats', otAuthorized, otController.getSurgeriesStats.bind(otController));
router.get('/surgeries/calendar', otAuthorized, otController.getSurgeriesCalendar.bind(otController));
router.get('/surgeries/export', otAuthorized, otController.exportSurgeries.bind(otController));
router.get('/surgeries/patients/search', otAuthorized, otController.searchPatientsForOT.bind(otController));
router.get('/surgeries/staff-roster', otAuthorized, otController.getStaffRosterForOT.bind(otController));

router.get('/surgeries', otAuthorized, otController.getSurgeries.bind(otController));
router.post('/surgeries', otAuthorized, otController.bookSurgery.bind(otController));
router.get('/surgeries/:id', otAuthorized, otController.getSurgeryById.bind(otController));
router.put('/surgeries/:id', otAuthorized, otController.updateSurgeryDetails.bind(otController));
router.put('/surgeries/:id/status', otAuthorized, otController.updateSurgeryStatus.bind(otController));
router.post('/surgeries/:id/reschedule', otAuthorized, otController.rescheduleSurgery.bind(otController));
router.post('/surgeries/:id/cancel', otAuthorized, otController.cancelSurgery.bind(otController));
router.post('/surgeries/:id/postpone', otAuthorized, otController.postponeSurgery.bind(otController));
router.post('/surgeries/:id/start', otAuthorized, otController.startSurgery.bind(otController));
router.post('/surgeries/:id/complete', otAuthorized, otController.completeSurgery.bind(otController));
router.put('/surgeries/:id/checklist', otAuthorized, otController.updatePreOpChecklist.bind(otController));
router.post('/surgeries/:id/post-op-notes', otAuthorized, otController.savePostOpNotes.bind(otController));

// 12. OT Operational Configurations
router.get('/settings', otAuthorized, otController.getOTSettings.bind(otController));
router.put('/settings', otAuthorized, otController.updateOTSettings.bind(otController));

// 13. Post-Op Recovery (PACU) Workflows & Clinical Monitoring
router.get('/recovery/stats', otAuthorized, otController.getRecoveryStats.bind(otController));
router.get('/recovery/patients', otAuthorized, otController.getRecoveryPatients.bind(otController));
router.get('/recovery/eligible-surgeries', otAuthorized, otController.getEligibleSurgeriesForRecovery.bind(otController));
router.get('/recovery/bays', otAuthorized, otController.getRecoveryBays.bind(otController));
router.post('/recovery/admit', otAuthorized, otController.admitPatientToRecovery.bind(otController));
router.get('/recovery/export', otAuthorized, otController.exportRecoveryCsv.bind(otController));

router.get('/recovery/patients/:id', otAuthorized, otController.getRecoveryDetails.bind(otController));
router.post('/recovery/patients/:id/vitals', otAuthorized, otController.recordRecoveryVitals.bind(otController));
router.post('/recovery/patients/:id/pain', otAuthorized, otController.recordPainAssessment.bind(otController));
router.post('/recovery/patients/:id/notes', otAuthorized, otController.addNursingNote.bind(otController));
router.put('/recovery/patients/:id/medications/:medId', otAuthorized, otController.recordMedicationAdministration.bind(otController));
router.post('/recovery/patients/:id/assessment', otAuthorized, otController.recordRecoveryAssessment.bind(otController));
router.put('/recovery/patients/:id/checklist', otAuthorized, otController.updateRecoveryChecklist.bind(otController));
router.put('/recovery/patients/:id/alerts/:alertId', otAuthorized, otController.resolveClinicalAlert.bind(otController));
router.post('/recovery/patients/:id/doctor-review', otAuthorized, otController.recordDoctorReview.bind(otController));
router.post('/recovery/patients/:id/authorize-transfer', otAuthorized, otController.authorizeTransfer.bind(otController));
router.post('/recovery/patients/:id/complete-transfer', otAuthorized, otController.completeTransfer.bind(otController));
router.get('/recovery/patients/:id/timeline', otAuthorized, otController.getRecoveryTimeline.bind(otController));

module.exports = router;
