/**
 * Human Resources (HR) Service
 * 
 * Interacts with backend /api/v1/hr endpoints using authenticated Axios client.
 */

import api from './api';

export const hrService = {
  // 1. Dashboard Metrics & Analytics
  getDashboardMetrics: (params) => api.get('/hr/dashboard', { params }),

  // 2. Staff & Employee Directory
  getEmployeeSummary: (params) => api.get('/hr/employees/summary', { params }),
  getEmployees: (params) => api.get('/hr/employees', { params }),
  getEmployeeById: (id) => api.get(`/hr/employees/${id}`),
  createEmployee: (data) => api.post('/hr/employees', data),
  updateEmployee: (id, data) => api.put(`/hr/employees/${id}`, data),
  updateEmployeeStatus: (id, data) => api.put(`/hr/employees/${id}/status`, data),
  uploadEmployeeDocument: (id, data) => api.post(`/hr/employees/${id}/documents`, data),
  verifyEmployeeDocument: (id, docId, data) => api.put(`/hr/employees/${id}/documents/${docId}/verify`, data),
  deleteEmployeeDocument: (id, docId) => api.delete(`/hr/employees/${id}/documents/${docId}`),
  bulkEmployeeAction: (data) => api.post('/hr/employees/bulk', data),
  exportEmployees: (params) => api.get('/hr/employees/export', { params, responseType: 'blob' }),

  // 3. Attendance Management
  getAttendanceSummary: (params) => api.get('/hr/attendance/summary', { params }),
  getMonthlyAttendanceSummary: (params) => api.get('/hr/attendance/monthly-summary', { params }),
  getAttendance: (params) => api.get('/hr/attendance', { params }),
  getAttendanceAnalytics: (params) => api.get('/hr/attendance/analytics', { params }),
  exportAttendance: (params) => api.get('/hr/attendance/export', { params, responseType: 'blob' }),
  checkInAttendance: (data) => api.post('/hr/attendance/check-in', data),
  checkOutAttendance: (data) => api.post('/hr/attendance/check-out', data),
  generateAttendanceQr: (data = {}) => api.post('/hr/attendance/qr/generate', data),
  scanAttendanceQr: (data) => api.post('/hr/attendance/qr/scan', data),
  getFaceAttendanceStatus: () => api.get('/hr/attendance/face/status'),
  createFaceChallenge: (action) => api.post('/hr/attendance/face/challenge', { action }),
  enrollFaceTemplate: (data) => api.post('/hr/attendance/face/enroll', data),
  deleteFaceTemplate: () => api.delete('/hr/attendance/face/enroll'),
  requestNonBiometricException: (data) => api.post('/hr/attendance/face/exception-request', data),
  reviewNonBiometricException: (employeeId, data) => api.post(`/hr/attendance/face/exception/${employeeId}/review`, data),
  faceCheckIn: (data) => api.post('/hr/attendance/face/check-in', data),
  faceCheckOut: (data) => api.post('/hr/attendance/face/check-out', data),
  recordAttendanceBreak: (data) => api.post('/hr/attendance/break', data),
  requestAttendanceCorrection: (data) => api.post('/hr/attendance/correction-request', data),
  reviewAttendanceCorrection: (id, data) => api.post(`/hr/attendance/corrections/${id}/review`, data),
  getEmployeeAttendanceHistory: (id, params) => api.get(`/hr/attendance/employee/${id}`, { params }),
  recordAttendance: (data) => api.post('/hr/attendance/record', data),
  updateAttendance: (id, data) => api.put(`/hr/attendance/${id}`, data),

  // 4. Shift Rosters & Coverage
  getShifts: (params) => api.get('/hr/shifts', { params }),
  createShift: (data) => api.post('/hr/shifts', data),
  updateShift: (id, data) => api.put(`/hr/shifts/${id}`, data),
  getRosterSummary: (params) => api.get('/hr/rosters/summary', { params }),
  getRosters: (params) => api.get('/hr/rosters', { params }),
  getRosterById: (id) => api.get(`/hr/rosters/${id}`),
  createRoster: (data) => api.post('/hr/rosters', data),
  updateRoster: (id, data) => api.put(`/hr/rosters/${id}`, data),
  publishRoster: (id) => api.post(`/hr/rosters/${id}/publish`),
  archiveRoster: (id) => api.post(`/hr/rosters/${id}/archive`),
  getShiftAssignments: (params) => api.get('/hr/rosters/assignments', { params }),
  getMySchedule: (params) => api.get('/hr/rosters/assignments/my-schedule', { params }),
  createShiftAssignment: (data) => api.post('/hr/rosters/assignments', data),
  bulkShiftAssignment: (data) => api.post('/hr/rosters/assignments/bulk', data),
  generateRecurringSchedule: (data) => api.post('/hr/rosters/assignments/recurring', data),
  deleteShiftAssignment: (id) => api.delete(`/hr/rosters/assignments/${id}`),
  getDepartmentCoverage: (params) => api.get('/hr/rosters/coverage', { params }),
  exportRoster: (params) => api.get('/hr/rosters/export', { params, responseType: 'blob' }),
  createShiftSwapRequest: (data) => api.post('/hr/rosters/swaps', data),
  getShiftSwapRequests: (params) => api.get('/hr/rosters/swaps', { params }),
  reviewShiftSwapRequest: (id, data) => api.post(`/hr/rosters/swaps/${id}/review`, data),

  // 5. Leave Requests & Approvals
  getLeaveSummary: (params) => api.get('/hr/leaves/summary', { params }),
  getLeaveRequests: (params) => api.get('/hr/leaves', { params }),
  getMyLeaves: (params) => api.get('/hr/leaves/my-leaves', { params }),
  getLeaveRequestById: (id) => api.get(`/hr/leaves/${id}`),
  createLeaveRequest: (data) => api.post('/hr/leaves', data),
  approveLeaveRequest: (id, data) => api.post(`/hr/leaves/${id}/approve`, data),
  rejectLeaveRequest: (id, data) => api.post(`/hr/leaves/${id}/reject`, data),
  requestAdditionalInfo: (id, data) => api.post(`/hr/leaves/${id}/request-info`, data),
  respondAdditionalInfo: (id, data) => api.post(`/hr/leaves/${id}/respond-info`, data),
  cancelLeaveRequest: (id, data) => api.post(`/hr/leaves/${id}/cancel`, data),
  getLeaveBalances: (params) => api.get('/hr/leaves/balances', { params }),
  getMyLeaveBalance: () => api.get('/hr/leaves/balances/my-balance'),
  getEmployeeLeaveBalance: (id, params) => api.get(`/hr/leaves/balances/${id}`, { params }),
  adjustLeaveBalance: (data) => api.post('/hr/leaves/balances/adjust', data),
  exportLeaves: (params) => api.get('/hr/leaves/export', { params, responseType: 'blob' }),

  // 6. Salary Structures & Compensation
  getSalaryStructures: (params) => api.get('/hr/salary-structures', { params }),
  getSalaryStructureById: (id) => api.get(`/hr/salary-structures/${id}`),
  saveSalaryStructure: (data) => api.post('/hr/salary-structures', data),
  toggleSalaryStructure: (id) => api.post(`/hr/salary-structures/${id}/toggle`),
  getSalaryStructureRevisions: (id) => api.get(`/hr/salary-structures/${id}/revisions`),

  // 7. Payroll Processing, Approvals, Payments & Payslips
  getPayrollSummary: (params) => api.get('/hr/payroll/summary', { params }),
  previewPayrollRun: (params) => api.get('/hr/payroll/preview', { params }),
  getPayrollRuns: (params) => api.get('/hr/payroll', { params }),
  getPayrollRunById: (id) => api.get(`/hr/payroll/${id}`),
  processPayrollRun: (data) => api.post('/hr/payroll/process', data),
  submitPayrollForApproval: (id) => api.post(`/hr/payroll/${id}/submit`),
  approvePayrollRun: (id, data) => api.post(`/hr/payroll/${id}/approve`, data),
  finalizePayrollRun: (id) => api.post(`/hr/payroll/${id}/finalize`),
  rejectPayrollRun: (id, data) => api.post(`/hr/payroll/${id}/reject`, data),
  correctPayrollRun: (id, data) => api.post(`/hr/payroll/${id}/correct`, data),
  getSalaryPayments: (params) => api.get('/hr/payroll/payments', { params }),
  recordSalaryPayment: (data) => api.post('/hr/payroll/payments', data),
  getPayrollReports: (params) => api.get('/hr/payroll/reports', { params }),
  exportPayrollCSV: (params) => api.get('/hr/payroll/export', { params, responseType: 'blob' }),
  getPayrollSettings: () => api.get('/hr/payroll/settings'),
  updatePayrollSettings: (data) => api.put('/hr/payroll/settings', data),
  getPayslips: (params) => api.get('/hr/payslips', { params }),
  getMyPayslips: (params) => api.get('/hr/payslips/my-payslips', { params }),
  getPayslipById: (id) => api.get(`/hr/payslips/${id}`),

  // 8. Reports & Insights
  getHRReportsSummary: (params) => api.get('/hr/reports/summary', { params }),
  getHRReports: (params) => api.get('/hr/reports', { params }),
  exportHRReport: (params) => api.get('/hr/reports/export', { params, responseType: 'blob' }),

  // 9. Operational Settings
  getHRSettings: () => api.get('/hr/settings'),
  updateHRSettings: (data) => api.put('/hr/settings', data),
};

