/**
 * Human Resources (HR) Routes
 * 
 * Endpoints for /api/v1/hr
 * Protected by protect and restrictTo('hr_staff', 'hospital_admin', 'super_admin')
 */

const express = require('express');
const router = express.Router();
const hrController = require('../controllers/hr.controller');
const { protect, restrictTo } = require('../middleware/auth');

// All routes require authentication
router.use(protect);

// Role guard for administrative HR operations
const hrAdmin = restrictTo('hr_staff', 'hospital_admin', 'super_admin');

// 1. Dashboard Master Metrics & Analytics (HR Admin)
router.get('/dashboard', hrAdmin, hrController.getDashboardMetrics.bind(hrController));

// 2. Staff & Employee Management (HR Admin)
router.get('/employees/summary', hrAdmin, hrController.getEmployeeSummary.bind(hrController));
router.get('/employees/export', hrAdmin, hrController.exportEmployees.bind(hrController));
router.post('/employees/bulk', hrAdmin, hrController.bulkEmployeeAction.bind(hrController));
router.get('/employees', hrAdmin, hrController.getEmployees.bind(hrController));
router.post('/employees', hrAdmin, hrController.createEmployee.bind(hrController));
router.get('/employees/:id', hrAdmin, hrController.getEmployeeById.bind(hrController));
router.put('/employees/:id', hrAdmin, hrController.updateEmployee.bind(hrController));
router.put('/employees/:id/status', hrAdmin, hrController.updateEmployeeStatus.bind(hrController));
router.post('/employees/:id/documents', hrAdmin, hrController.uploadEmployeeDocument.bind(hrController));
router.put('/employees/:id/documents/:docId/verify', hrAdmin, hrController.verifyEmployeeDocument.bind(hrController));
router.delete('/employees/:id/documents/:docId', hrAdmin, hrController.deleteEmployeeDocument.bind(hrController));

const { isAttendanceEligibleUser } = require('../utils/attendanceEligibility');

// 3. Attendance Management
const nonPatientStaff = (req, res, next) => {
  if (!isAttendanceEligibleUser(req.user)) {
    return res.status(403).json({ success: false, message: 'Access denied: Account is not eligible for staff attendance.' });
  }
  return next();
};

// A. Self-service Attendance Actions (Any eligible non-patient user for self; HR/Admin for anyone)
router.get('/attendance/face/status', nonPatientStaff, hrController.getFaceAttendanceStatus.bind(hrController));
router.post('/attendance/face/challenge', nonPatientStaff, hrController.createFaceChallenge.bind(hrController));
router.post('/attendance/face/enroll', nonPatientStaff, hrController.enrollFaceTemplate.bind(hrController));
router.delete('/attendance/face/enroll', nonPatientStaff, hrController.deleteFaceTemplate.bind(hrController));
router.delete('/attendance/face/employee/:employeeId', hrAdmin, hrController.deleteFaceTemplate.bind(hrController));
router.post('/attendance/face/exception-request', nonPatientStaff, hrController.requestNonBiometricException.bind(hrController));
router.post('/attendance/face/exception/:employeeId/review', hrAdmin, hrController.reviewNonBiometricException.bind(hrController));
router.post('/attendance/face/check-in', nonPatientStaff, (req, res, next) => hrController.faceCheckInOut(req, res, next, 'check_in'));
router.post('/attendance/face/check-out', nonPatientStaff, (req, res, next) => hrController.faceCheckInOut(req, res, next, 'check_out'));
router.post('/attendance/check-in', nonPatientStaff, hrController.checkInAttendance.bind(hrController));
router.post('/attendance/check-out', nonPatientStaff, hrController.checkOutAttendance.bind(hrController));
router.post('/attendance/qr/scan', nonPatientStaff, hrController.scanAttendanceQr.bind(hrController));
router.post('/attendance/break', nonPatientStaff, hrController.recordAttendanceBreak.bind(hrController));
router.post('/attendance/correction-request', nonPatientStaff, hrController.requestAttendanceCorrection.bind(hrController));
router.get('/attendance/employee/:id', nonPatientStaff, hrController.getEmployeeAttendanceHistory.bind(hrController));

// B. Administrative Attendance Management (HR Admin)
router.post('/attendance/qr/generate', hrAdmin, hrController.generateAttendanceQr.bind(hrController));
router.get('/attendance/summary', hrAdmin, hrController.getAttendanceSummary.bind(hrController));
router.get('/attendance/monthly-summary', hrAdmin, hrController.getMonthlyAttendanceSummary.bind(hrController));
router.get('/attendance/analytics', hrAdmin, hrController.getAttendanceAnalytics.bind(hrController));
router.get('/attendance/export', hrAdmin, hrController.exportAttendance.bind(hrController));
router.get('/attendance', hrAdmin, hrController.getAttendance.bind(hrController));
router.post('/attendance/record', hrAdmin, hrController.recordAttendance.bind(hrController));
router.put('/attendance/:id', hrAdmin, hrController.updateAttendance.bind(hrController));
router.post('/attendance/corrections/:id/review', hrAdmin, hrController.reviewAttendanceCorrection.bind(hrController));

// 4. Shift Rosters & Coverage
// A. Self-service Shift Actions (Any authenticated user)
router.get('/rosters/assignments/my-schedule', hrController.getShiftAssignments.bind(hrController));
router.post('/rosters/swaps', hrController.createShiftSwapRequest.bind(hrController));
router.get('/rosters/swaps', hrController.getShiftSwapRequests.bind(hrController));
router.get('/shifts', hrController.getShifts.bind(hrController));

// B. Administrative Roster Management (HR Admin)
router.get('/rosters/summary', hrAdmin, hrController.getRosterSummary.bind(hrController));
router.get('/rosters/coverage', hrAdmin, hrController.getDepartmentCoverage.bind(hrController));
router.get('/rosters/export', hrAdmin, hrController.exportRoster.bind(hrController));
router.get('/rosters', hrAdmin, hrController.getRosters.bind(hrController));
router.post('/rosters', hrAdmin, hrController.createRoster.bind(hrController));
router.get('/rosters/:id', hrAdmin, hrController.getRosterById.bind(hrController));
router.put('/rosters/:id', hrAdmin, hrController.updateRoster.bind(hrController));
router.post('/rosters/:id/publish', hrAdmin, hrController.publishRoster.bind(hrController));
router.post('/rosters/:id/archive', hrAdmin, hrController.archiveRoster.bind(hrController));
router.get('/rosters/assignments', hrAdmin, hrController.getShiftAssignments.bind(hrController));
router.post('/rosters/assignments', hrAdmin, hrController.createShiftAssignment.bind(hrController));
router.post('/rosters/assignments/bulk', hrAdmin, hrController.bulkShiftAssignment.bind(hrController));
router.post('/rosters/assignments/recurring', hrAdmin, hrController.generateRecurringSchedule.bind(hrController));
router.delete('/rosters/assignments/:id', hrAdmin, hrController.deleteShiftAssignment.bind(hrController));
router.post('/rosters/swaps/:id/review', hrAdmin, hrController.reviewShiftSwapRequest.bind(hrController));
router.post('/shifts', hrAdmin, hrController.createShift.bind(hrController));
router.put('/shifts/:id', hrAdmin, hrController.updateShift.bind(hrController));

// 5. Leave Requests & Approvals
// A. Self-service Leave Actions (Any authenticated user)
router.post('/leaves', hrController.createLeaveRequest.bind(hrController));
router.get('/leaves/my-leaves', hrController.getLeaveRequests.bind(hrController));
router.get('/leaves/balances/my-balance', (req, res, next) => {
  req.params.employeeId = req.user._id.toString();
  return hrController.getEmployeeLeaveBalance(req, res, next);
});

// B. Administrative Leave Management (HR Admin)
router.get('/leaves/summary', hrAdmin, hrController.getLeaveSummary.bind(hrController));
router.get('/leaves/balances', hrAdmin, hrController.getLeaveBalances.bind(hrController));
router.get('/leaves/balances/:employeeId', hrAdmin, hrController.getEmployeeLeaveBalance.bind(hrController));
router.post('/leaves/balances/adjust', hrAdmin, hrController.adjustLeaveBalance.bind(hrController));
router.get('/leaves/export', hrAdmin, hrController.exportLeaves.bind(hrController));
router.get('/leaves', hrAdmin, hrController.getLeaveRequests.bind(hrController));

// Parameterized Leave routes (must be after static routes)
router.get('/leaves/:id', hrController.getLeaveRequestById.bind(hrController));
router.post('/leaves/:id/respond-info', hrController.respondAdditionalInfo.bind(hrController));
router.post('/leaves/:id/cancel', hrController.cancelLeaveRequest.bind(hrController));
router.post('/leaves/:id/approve', hrAdmin, hrController.approveLeaveRequest.bind(hrController));
router.post('/leaves/:id/reject', hrAdmin, hrController.rejectLeaveRequest.bind(hrController));
router.post('/leaves/:id/request-info', hrAdmin, hrController.requestAdditionalInfo.bind(hrController));

// 6. Salary Structures & Compensation (HR Admin & Permission-gated)
router.get('/salary-structures', hrAdmin, hrController.getSalaryStructures.bind(hrController));
router.post('/salary-structures', hrAdmin, hrController.saveSalaryStructure.bind(hrController));
router.get('/salary-structures/:id/revisions', hrAdmin, hrController.getSalaryStructureRevisions.bind(hrController));
router.post('/salary-structures/:id/toggle', hrAdmin, hrController.toggleSalaryStructure.bind(hrController));
router.get('/salary-structures/:id', hrAdmin, hrController.getSalaryStructureById.bind(hrController));

// 7. Payroll Processing, Approvals, Payments & Payslips
// Static Payroll routes (must precede /payroll/:id)
router.get('/payroll/summary', hrAdmin, hrController.getPayrollSummary.bind(hrController));
router.get('/payroll/preview', hrAdmin, hrController.previewPayrollRun.bind(hrController));
router.get('/payroll/reports', hrAdmin, hrController.getPayrollReports.bind(hrController));
router.get('/payroll/export', hrAdmin, hrController.exportPayrollCSV.bind(hrController));
router.get('/payroll/settings', hrAdmin, hrController.getPayrollSettings.bind(hrController));
router.put('/payroll/settings', hrAdmin, hrController.updatePayrollSettings.bind(hrController));
router.get('/payroll/payments', hrAdmin, hrController.getSalaryPayments.bind(hrController));
router.post('/payroll/payments', hrAdmin, hrController.recordSalaryPayment.bind(hrController));
router.post('/payroll/payments/:id', hrAdmin, hrController.recordSalaryPayment.bind(hrController));
router.put('/payroll/payments/:id', hrAdmin, hrController.recordSalaryPayment.bind(hrController));
router.post('/payroll/process', hrAdmin, hrController.processPayrollRun.bind(hrController));
router.get('/payroll', hrAdmin, hrController.getPayrollRuns.bind(hrController));

// Parameterized Payroll routes
router.get('/payroll/:id', hrAdmin, hrController.getPayrollRunById.bind(hrController));
router.post('/payroll/:id/submit', hrAdmin, hrController.submitPayrollForApproval.bind(hrController));
router.put('/payroll/:id/submit', hrAdmin, hrController.submitPayrollForApproval.bind(hrController));
router.post('/payroll/:id/approve', hrAdmin, hrController.approvePayrollRun.bind(hrController));
router.put('/payroll/:id/approve', hrAdmin, hrController.approvePayrollRun.bind(hrController));
router.post('/payroll/:id/finalize', hrAdmin, hrController.finalizePayrollRun.bind(hrController));
router.put('/payroll/:id/finalize', hrAdmin, hrController.finalizePayrollRun.bind(hrController));
router.post('/payroll/:id/reject', hrAdmin, hrController.rejectPayrollRun.bind(hrController));
router.put('/payroll/:id/reject', hrAdmin, hrController.rejectPayrollRun.bind(hrController));
router.post('/payroll/:id/correct', hrAdmin, hrController.correctPayrollRun.bind(hrController));

// Payslips routes (Static /my-payslips must precede :id)
router.get('/payslips/my-payslips', hrController.getMyPayslips.bind(hrController));
router.get('/payslips', hrAdmin, hrController.getPayslips.bind(hrController));
router.get('/payslips/:id', hrController.getPayslipById.bind(hrController));

// 8. Reports & Insights (HR Admin)
router.get('/reports/summary', hrAdmin, hrController.getHRReportsSummary.bind(hrController));
router.get('/reports/export', hrAdmin, hrController.exportHRReport.bind(hrController));
router.get('/reports', hrAdmin, hrController.getHRReports.bind(hrController));

// 9. Operational Settings (HR Admin)
router.get('/settings', hrAdmin, hrController.getHRSettings.bind(hrController));
router.put('/settings', hrAdmin, hrController.updateHRSettings.bind(hrController));

module.exports = router;

