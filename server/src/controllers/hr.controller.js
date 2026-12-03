/**
 * Human Resources (HR) Controller
 * 
 * Provides centralized, database-driven endpoints for the HMS HR Portal:
 * 1.  getDashboardMetrics     - Complete workforce, attendance, shift, leave & payroll KPI overview
 * 2.  getEmployees            - Staff directory listing with search, filtering & pagination
 * 3.  getEmployeeById         - Comprehensive employee profile, documents, leave & attendance history
 * 4.  getAttendance           - Daily attendance roster, check-in/out logs & status
 * 5.  recordAttendance        - Check-in/check-out recording with late arrival calculation
 * 6.  getShifts               - Hospital shift roster, department coverage & assignments
 * 7.  createShift             - Define new hospital shift
 * 8.  updateShift             - Update shift details or staff assignments
 * 9.  getLeaveRequests        - Leave requests queue with status filters & pagination
 * 10. approveLeaveRequest     - Approve staff leave with attendance synchronization & audit log
 * 11. rejectLeaveRequest      - Reject staff leave with remarks, notification & audit log
 * 12. getSalaryStructures     - Employee compensation & salary packages (permission-gated)
 * 13. saveSalaryStructure     - Configure base salary, allowances & deductions (permission-gated)
 * 14. getPayrollRuns          - Institutional payroll runs, period aggregates & status (permission-gated)
 * 15. createPayrollRun        - Process payroll period & generate itemized payslips (permission-gated)
 * 16. updatePayrollStatus     - Transition payroll workflow (approved, processed, paid)
 * 17. getPayslips             - Itemized employee payslip records
 * 18. getHRReports            - Exportable workforce, attendance, shift, leave & payroll reports
 * 19. getHRSettings           - Hospital HR operational configurations
 * 20. updateHRSettings        - Update attendance grace periods, leave rules & payroll schedules
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const Department = require('../models/Department');
const Role = require('../models/Role');
const Leave = require('../models/Leave');
const LeaveBalance = require('../models/LeaveBalance');
const Attendance = require('../models/Attendance');
const AttendanceQrToken = require('../models/AttendanceQrToken');
const FaceTemplate = require('../models/FaceTemplate');
const FaceChallenge = require('../models/FaceChallenge');
const Shift = require('../models/Shift');
const Roster = require('../models/Roster');
const ShiftAssignment = require('../models/ShiftAssignment');
const ShiftSwapRequest = require('../models/ShiftSwapRequest');
const SalaryStructure = require('../models/SalaryStructure');
const Payroll = require('../models/Payroll');
const Payslip = require('../models/Payslip');
const HRSetting = require('../models/HRSetting');
const HospitalSetting = require('../models/HospitalSetting');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const ApiResponse = require('../utils/ApiResponse');
const {
  generateQrNonce,
  createSignedAttendanceQr,
  verifySignedAttendanceQr,
} = require('../utils/attendanceQrToken');
const {
  calculateEmployeePayrollBreakdown,
  maskBankAccount,
} = require('../utils/payrollHelpers');
const {
  isAttendanceEligibleUser,
  isPayrollEligibleUser,
} = require('../utils/attendanceEligibility');
const {
  CURRENT_FACE_MODEL_VERSION,
  encryptFaceDescriptor,
  validateLivenessPayload,
  assertCompatibleModelVersion,
  verifyFaceMatch,
} = require('../utils/faceRecognitionHelper');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const hrReportService = require('../services/hrReport.service');
const {
  getDateStrInTimezone,
  parseTimeToMinutes,
  parseShiftTimes,
  computeAttendanceMetrics,
  findMatchingHoliday,
  isWeeklyOffDay,
  summarizeAttendanceForPayroll,
  NON_PUNCH_STATUSES,
} = require('../utils/attendanceHelpers');

function validateTimeFormat(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return false;
  const trimmed = timeStr.trim();
  const match12 = trimmed.match(/^([0-1]?[0-9]|1[0-2]):([0-5][0-9])\s*(AM|PM)$/i);
  const match24 = trimmed.match(/^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/);
  return Boolean(match12 || match24);
}

function deriveShiftCategory(startTimeStr) {
  const startMinutes = parseTimeToMinutes(startTimeStr);
  if (startMinutes >= 300 && startMinutes < 720) return 'morning'; // 05:00 AM - 11:59 AM
  if (startMinutes >= 720 && startMinutes < 960) return 'afternoon'; // 12:00 PM - 03:59 PM
  if (startMinutes >= 960 && startMinutes < 1260) return 'evening'; // 04:00 PM - 08:59 PM
  return 'night'; // 09:00 PM - 04:59 AM
}

async function checkShiftAssignmentConflicts({
  employeeId,
  shiftId,
  dateStr,
  hospitalId,
  excludeAssignmentId = null,
  forceOverride = false,
}) {
  const employee = await User.findById(employeeId).lean();
  if (!employee) {
    return { hasConflict: true, status: 404, message: 'Employee not found.' };
  }
  if (!employee.isActive || ['inactive', 'resigned', 'terminated'].includes(employee.status)) {
    return {
      hasConflict: true,
      status: 400,
      conflictType: 'inactive_employee',
      message: `Employee '${employee.firstName} ${employee.lastName}' is inactive/terminated and cannot be assigned shifts.`,
    };
  }

  const shift = await Shift.findById(shiftId).lean();
  if (!shift) {
    return { hasConflict: true, status: 404, message: 'Shift not found.' };
  }

  // Duplicate assignment check
  const dupQuery = {
    employee: employeeId,
    dateStr,
    shift: shiftId,
    status: { $nin: ['cancelled', 'swapped'] },
  };
  if (excludeAssignmentId) {
    dupQuery._id = { $ne: excludeAssignmentId };
  }
  const duplicate = await ShiftAssignment.findOne(dupQuery);
  if (duplicate) {
    return {
      hasConflict: true,
      status: 400,
      conflictType: 'duplicate_assignment',
      message: `Employee '${employee.firstName} ${employee.lastName}' is already assigned to shift '${shift.name}' on ${dateStr}.`,
    };
  }

  // Leave conflict check
  const targetDateStart = new Date(dateStr + 'T00:00:00.000Z');
  const targetDateEnd = new Date(dateStr + 'T23:59:59.999Z');

  const leaveFilter = {
    $or: [{ doctor: employeeId }, { employee: employeeId }],
    status: { $in: ['approved', 'Approved', 'pending', 'Pending'] },
    startDate: { $lte: targetDateEnd },
    endDate: { $gte: targetDateStart },
  };
  const leaves = await Leave.find(leaveFilter).lean();
  const approvedLeave = leaves.find((l) => (l.status || '').toLowerCase() === 'approved');
  const pendingLeave = leaves.find((l) => (l.status || '').toLowerCase() === 'pending');

  if (approvedLeave && !forceOverride) {
    return {
      hasConflict: true,
      status: 400,
      conflictType: 'approved_leave',
      message: `Employee '${employee.firstName} ${employee.lastName}' is on approved leave (${approvedLeave.leaveType || 'Leave'}) on ${dateStr}.`,
    };
  }

  // Overlapping Shift check
  const newShiftTimes = parseShiftTimes(shift.startTime, shift.endTime, dateStr);
  const newStartMs = newShiftTimes.scheduledStart.getTime();
  const newEndMs = newShiftTimes.scheduledEnd.getTime();

  const otherAssignments = await ShiftAssignment.find({
    employee: employeeId,
    dateStr,
    status: { $nin: ['cancelled', 'swapped'] },
    ...(excludeAssignmentId ? { _id: { $ne: excludeAssignmentId } } : {}),
  }).populate('shift').lean();

  for (const existing of otherAssignments) {
    const existingStart = existing.shiftStartTime || existing.shift?.startTime;
    const existingEnd = existing.shiftEndTime || existing.shift?.endTime;
    if (!existingStart || !existingEnd) continue;

    const existingTimes = parseShiftTimes(existingStart, existingEnd, existing.dateStr);
    const existingStartMs = existingTimes.scheduledStart.getTime();
    const existingEndMs = existingTimes.scheduledEnd.getTime();

    // Check overlap: max(newStart, existingStart) < min(newEnd, existingEnd)
    if (Math.max(newStartMs, existingStartMs) < Math.min(newEndMs, existingEndMs)) {
      return {
        hasConflict: true,
        status: 400,
        conflictType: 'overlapping_shift',
        message: `Shift '${shift.name}' (${shift.startTime}-${shift.endTime}) overlaps with existing shift '${existing.shiftName || existing.shift?.name}' (${existingStart}-${existingEnd}) for ${employee.firstName} ${employee.lastName} on ${dateStr}.`,
      };
    }
  }

  return {
    hasConflict: false,
    warning: pendingLeave ? `Note: Employee has a pending leave request (${pendingLeave.leaveType}) on ${dateStr}.` : null,
    employee,
    shift,
    shiftTimes: newShiftTimes,
  };
}

function getLeaveTypeKey(leaveType) {
  if (!leaveType) return 'casualLeave';
  const clean = leaveType.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (clean.includes('casual')) return 'casualLeave';
  if (clean.includes('sick')) return 'sickLeave';
  if (clean.includes('annual') || clean.includes('earned') || clean.includes('privilege')) return 'annualLeave';
  if (clean.includes('emergency')) return 'emergencyLeave';
  if (clean.includes('maternity')) return 'maternityLeave';
  if (clean.includes('paternity')) return 'paternityLeave';
  if (clean.includes('study') || clean.includes('conference')) return 'studyLeave';
  if (clean.includes('unpaid')) return 'unpaidLeave';
  if (clean.includes('comp') || clean.includes('off')) return 'compensatoryOff';
  return 'other';
}

function calculateLeaveDays(startDate, endDate, isHalfDay = false, weeklyOffDays = ['Sunday']) {
  if (isHalfDay) return 0.5;

  const start = new Date(startDate);
  const end = new Date(endDate);

  if (start > end) return 0;

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const offDaysSet = new Set((weeklyOffDays || []).map((d) => d.toLowerCase()));

  let days = 0;
  const cur = new Date(start);

  while (cur <= end) {
    const dayName = dayNames[cur.getUTCDay()].toLowerCase();
    if (!offDaysSet.has(dayName)) {
      days++;
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  return Math.max(1, days);
}

async function getOrCreateEmployeeLeaveBalance(employeeId, hospitalId, year = new Date().getFullYear()) {
  let leaveBal = await LeaveBalance.findOne({ employee: employeeId, year });
  if (!leaveBal) {
    const [employee, hrConf] = await Promise.all([
      User.findById(employeeId).lean(),
      HRSetting.findOne({ hospital: hospitalId }).lean(),
    ]);

    const defaultEntitlements = hrConf?.defaultLeaveEntitlements || {};
    const empEntitlements = employee?.leaveEntitlements || {};

    const initialBalances = {
      casualLeave: { entitled: empEntitlements.casualLeave ?? defaultEntitlements.casualLeave ?? 12, used: 0, pending: 0, adjusted: 0 },
      sickLeave: { entitled: empEntitlements.sickLeave ?? defaultEntitlements.sickLeave ?? 10, used: 0, pending: 0, adjusted: 0 },
      annualLeave: { entitled: empEntitlements.annualLeave ?? defaultEntitlements.annualLeave ?? 15, used: 0, pending: 0, adjusted: 0 },
      emergencyLeave: { entitled: empEntitlements.emergencyLeave ?? defaultEntitlements.emergencyLeave ?? 5, used: 0, pending: 0, adjusted: 0 },
      maternityLeave: { entitled: defaultEntitlements.maternityLeave ?? 84, used: 0, pending: 0, adjusted: 0 },
      paternityLeave: { entitled: 14, used: 0, pending: 0, adjusted: 0 },
      studyLeave: { entitled: empEntitlements.studyLeave ?? 7, used: 0, pending: 0, adjusted: 0 },
      unpaidLeave: { entitled: 999, used: 0, pending: 0, adjusted: 0 },
      compensatoryOff: { entitled: 0, used: 0, pending: 0, adjusted: 0 },
      other: { entitled: 5, used: 0, pending: 0, adjusted: 0 },
    };

    leaveBal = await LeaveBalance.create({
      employee: employeeId,
      hospital: hospitalId,
      hospitalBranch: employee?.branchCode || employee?.hospitalBranch || 'MAIN-01',
      year,
      balances: initialBalances,
      adjustments: [],
    });
  }
  return leaveBal;
}

function calculateWorkingDaysInPeriod(startDate, endDate, weeklyOffDayNames = ['Sunday']) {
  const dayNameMap = {
    'sunday': 0, 'sun': 0,
    'monday': 1, 'mon': 1,
    'tuesday': 2, 'tue': 2,
    'wednesday': 3, 'wed': 3,
    'thursday': 4, 'thu': 4,
    'friday': 5, 'fri': 5,
    'saturday': 6, 'sat': 6,
  };
  const offNumbers = weeklyOffDayNames.map((d) => (typeof d === 'string' ? dayNameMap[d.toLowerCase()] : d)).filter((n) => n !== undefined);
  let workingDays = 0;
  const cur = new Date(startDate);
  const end = new Date(endDate);
  while (cur <= end) {
    if (!offNumbers.includes(cur.getDay())) {
      workingDays++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return Math.max(1, workingDays);
}

function maskAccountNumber(acc) {
  if (!acc || typeof acc !== 'string') return '';
  const trimmed = acc.trim();
  if (trimmed.length <= 4) return trimmed;
  return '••••••' + trimmed.slice(-4);
}

class HRController {
  /**
   * Internal helper: Resolves the active hospital, branch access, and role capabilities
   */
  async _resolveContext(req) {
    let hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    if (!hospitalId) {
      const defaultHs = await HospitalSetting.findOne({ isActive: { $ne: false } });
      hospitalId = defaultHs?._id || null;
    }

    const userBranch = req.user?.branchCode || req.user?.hospitalBranch || 'MAIN-01';
    const rawRole = (
      req.user?.roleName ||
      (req.user?.role && req.user.role.name) ||
      (typeof req.user?.role === 'string' ? req.user.role : '')
    ).toUpperCase();

    const isAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN'].includes(rawRole);
    const isHR = ['HR_STAFF', 'SUPER_ADMIN', 'HOSPITAL_ADMIN'].includes(rawRole);
    const canAccessPayroll = isHR || (Array.isArray(req.user?.permissions) && req.user.permissions.includes('payroll:manage'));

    let hospitalSetting = null;
    if (hospitalId) {
      hospitalSetting = await HospitalSetting.findById(hospitalId).lean();
    }
    if (!hospitalSetting) {
      hospitalSetting = await HospitalSetting.findOne({ isActive: { $ne: false } }).lean();
    }

    const currency = hospitalSetting?.currency || 'USD';
    const currencySymbol = hospitalSetting?.currencySymbol || '$';
    const availableBranches = (hospitalSetting?.branches || []).filter((b) => b.isActive !== false);

    return {
      hospitalId,
      userBranch,
      rawRole,
      isAdmin,
      isHR,
      canAccessPayroll,
      hospitalSetting,
      currency,
      currencySymbol,
      availableBranches,
    };
  }

  /**
   * Internal helper: Computes date ranges safely
   */
  _getDateBounds(rangeType = 'month', customStart = null, customEnd = null) {
    const now = new Date();
    let start = new Date(now);
    let end = new Date(now);

    switch (rangeType) {
      case 'today':
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        break;
      case 'week':
        const day = start.getDay();
        const diff = start.getDate() - day + (day === 0 ? -6 : 1);
        start.setDate(diff);
        start.setHours(0, 0, 0, 0);
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);
        break;
      case 'month':
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
        end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
        break;
      case 'quarter':
        const currentQuarter = Math.floor(now.getMonth() / 3);
        start = new Date(now.getFullYear(), currentQuarter * 3, 1, 0, 0, 0, 0);
        end = new Date(now.getFullYear(), (currentQuarter + 1) * 3, 0, 23, 59, 59, 999);
        break;
      case 'year':
        start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
        end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
        break;
      case 'custom':
        if (customStart) {
          start = new Date(customStart);
          start.setHours(0, 0, 0, 0);
        } else {
          start.setDate(1);
          start.setHours(0, 0, 0, 0);
        }
        if (customEnd) {
          end = new Date(customEnd);
          end.setHours(23, 59, 59, 999);
        } else {
          end.setHours(23, 59, 59, 999);
        }
        break;
      default:
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
        end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
    }

    return { start, end };
  }

  /**
   * GET /api/v1/hr/dashboard
   * Consolidated HR Dashboard KPI and Analytics Master Endpoint
   */
  async getDashboardMetrics(req, res, next) {
    try {
      const {
        branch = 'all',
        department = 'all',
        date: requestedDate,
        dateRange = 'month',
        startDate,
        endDate,
      } = req.query;

      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      // Restrict non-admins to their assigned branch
      let activeBranch = branch;
      if (!ctx.isAdmin && branch === 'all') {
        activeBranch = ctx.userBranch;
      }

      // Base employee query (excluding Patients and Super Admins)
      const empFilter = {
        roleName: { $nin: ['PATIENT', 'SUPER_ADMIN'] },
      };
      if (hospitalId) {
        empFilter.$or = [{ hospital: hospitalId }, { hospitalId: hospitalId }];
      }
      if (activeBranch && activeBranch !== 'all') {
        empFilter.$and = [
          { $or: [{ hospitalBranch: activeBranch }, { branchCode: activeBranch }] },
        ];
      }
      if (department && department !== 'all') {
        empFilter.department = new RegExp(`^${department.trim()}$`, 'i');
      }

      // Target Selected Date for Attendance & Shifts (defaults to today)
      const todayStr = requestedDate || new Date().toISOString().split('T')[0];
      const targetDateObj = new Date(`${todayStr}T00:00:00.000Z`);
      const targetDateEnd = new Date(`${todayStr}T23:59:59.999Z`);

      // Date Range for Analytics & Trends
      const { start: rangeStart, end: rangeEnd } = this._getDateBounds(dateRange, startDate, endDate);

      // Current 30-day window for newly joined employees
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      // Current month for payroll
      const currentPeriod = todayStr.substring(0, 7); // 'YYYY-MM'

      // 1. Employee Aggregates
      const [
        totalEmployees,
        activeEmployees,
        inactiveEmployees,
        newlyJoined,
        employeesList,
        departmentsList,
      ] = await Promise.all([
        User.countDocuments(empFilter),
        User.countDocuments({ ...empFilter, isActive: true, status: 'active' }),
        User.countDocuments({
          ...empFilter,
          $or: [{ isActive: false }, { status: { $in: ['inactive', 'suspended', 'rejected'] } }],
        }),
        User.countDocuments({ ...empFilter, createdAt: { $gte: thirtyDaysAgo } }),
        User.find(empFilter)
          .select('firstName lastName email phone roleName department designation status isActive createdAt employeeId hospitalBranch')
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),
        Department.find(hospitalId ? { hospital: hospitalId, isActive: { $ne: false } } : { isActive: { $ne: false } })
          .select('name code')
          .lean(),
      ]);

      // Distribution aggregations
      const [deptDist, roleDist, statusDist] = await Promise.all([
        User.aggregate([
          { $match: empFilter },
          { $group: { _id: '$department', count: { $sum: 1 }, activeCount: { $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] } } } },
          { $sort: { count: -1 } },
        ]),
        User.aggregate([
          { $match: empFilter },
          { $group: { _id: '$roleName', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
        User.aggregate([
          { $match: empFilter },
          { $group: { _id: '$status', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
      ]);

      // 2. Leaves Statistics & Queries
      const leaveBaseFilter = {};
      if (hospitalId) leaveBaseFilter.hospital = hospitalId;
      if (activeBranch && activeBranch !== 'all') leaveBaseFilter.hospitalBranch = activeBranch;
      if (department && department !== 'all') leaveBaseFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const [
        pendingLeavesCount,
        approvedLeavesCount,
        rejectedLeavesCount,
        currentlyOnLeaveCount,
        upcomingLeavesCount,
        pendingLeaveRequestsList,
        leavesByStatusAgg,
        leavesByTypeAgg,
      ] = await Promise.all([
        Leave.countDocuments({ ...leaveBaseFilter, status: 'Pending' }),
        Leave.countDocuments({ ...leaveBaseFilter, status: 'Approved' }),
        Leave.countDocuments({ ...leaveBaseFilter, status: 'Rejected' }),
        Leave.countDocuments({
          ...leaveBaseFilter,
          status: 'Approved',
          startDate: { $lte: targetDateEnd },
          endDate: { $gte: targetDateObj },
        }),
        Leave.countDocuments({
          ...leaveBaseFilter,
          status: 'Approved',
          startDate: { $gt: targetDateEnd, $lte: new Date(Date.now() + 14 * 86400000) },
        }),
        Leave.find({ ...leaveBaseFilter, status: 'Pending' })
          .populate('doctor', 'firstName lastName email department specialization employeeId')
          .populate('employee', 'firstName lastName email department specialization employeeId')
          .sort({ appliedAt: -1 })
          .limit(8)
          .lean(),
        Leave.aggregate([
          { $match: leaveBaseFilter },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        Leave.aggregate([
          { $match: leaveBaseFilter },
          { $group: { _id: '$leaveType', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
      ]);

      // 3. Attendance Statistics (for selected date)
      const attFilter = { dateStr: todayStr };
      if (hospitalId) attFilter.hospital = hospitalId;
      if (activeBranch && activeBranch !== 'all') attFilter.hospitalBranch = activeBranch;
      if (department && department !== 'all') attFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const attendanceRecordsToday = await Attendance.find(attFilter)
        .populate('employee', 'firstName lastName email department designation employeeId')
        .sort({ checkIn: -1 })
        .lean();

      let presentCount = 0;
      let lateCount = 0;
      let onLeaveAttCount = currentlyOnLeaveCount;
      let halfDayCount = 0;
      let absentCount = 0;

      for (const rec of attendanceRecordsToday) {
        if (rec.status === 'present') presentCount++;
        else if (rec.status === 'late') {
          presentCount++;
          lateCount++;
        } else if (rec.status === 'half_day') halfDayCount++;
        else if (rec.status === 'on_leave') onLeaveAttCount++;
        else if (rec.status === 'absent') absentCount++;
      }

      const checkedInTotal = presentCount + halfDayCount;
      const notYetCheckedIn = Math.max(0, activeEmployees - checkedInTotal - onLeaveAttCount - absentCount);
      const attendancePercentage = activeEmployees > 0
        ? Math.min(100, Math.round((checkedInTotal / activeEmployees) * 100))
        : 0;

      // Attendance Trends over the selected date range
      const rangeDateStrs = [];
      const cur = new Date(rangeStart);
      const maxDays = 31;
      let dayCounter = 0;
      while (cur <= rangeEnd && dayCounter < maxDays) {
        rangeDateStrs.push(cur.toISOString().split('T')[0]);
        cur.setDate(cur.getDate() + 1);
        dayCounter++;
      }

      const trendFilter = { dateStr: { $in: rangeDateStrs } };
      if (hospitalId) trendFilter.hospital = hospitalId;
      if (activeBranch && activeBranch !== 'all') trendFilter.hospitalBranch = activeBranch;
      if (department && department !== 'all') trendFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const attendanceRangeAgg = await Attendance.aggregate([
        { $match: trendFilter },
        {
          $group: {
            _id: { dateStr: '$dateStr', status: '$status' },
            count: { $sum: 1 },
          },
        },
      ]);

      const attendanceTrendMap = {};
      for (const d of rangeDateStrs) {
        attendanceTrendMap[d] = { date: d, present: 0, absent: 0, onLeave: 0, late: 0 };
      }
      for (const item of attendanceRangeAgg) {
        const d = item._id.dateStr;
        const st = item._id.status;
        if (attendanceTrendMap[d]) {
          if (st === 'present') attendanceTrendMap[d].present += item.count;
          else if (st === 'late') {
            attendanceTrendMap[d].present += item.count;
            attendanceTrendMap[d].late += item.count;
          } else if (st === 'absent') attendanceTrendMap[d].absent += item.count;
          else if (st === 'on_leave') attendanceTrendMap[d].onLeave += item.count;
        }
      }
      const attendanceTrends = Object.values(attendanceTrendMap);

      // 4. Shift Statistics
      const shiftFilter = { isActive: true };
      if (hospitalId) shiftFilter.hospital = hospitalId;
      if (activeBranch && activeBranch !== 'all') shiftFilter.hospitalBranch = activeBranch;
      if (department && department !== 'all') shiftFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const shiftsList = await Shift.find(shiftFilter)
        .populate('assignedEmployees', 'firstName lastName email department designation')
        .lean();

      let totalScheduledShifts = shiftsList.length;
      let ongoingShiftsCount = 0;
      let upcomingShiftsCount = 0;
      let unassignedShiftsCount = 0;
      let totalStaffRequired = 0;
      let totalStaffAssigned = 0;

      const currentHour = new Date().getHours();
      for (const s of shiftsList) {
        const assignedCount = (s.assignedEmployees || []).length;
        const requiredCount = s.requiredStaffCount || 5;
        totalStaffRequired += requiredCount;
        totalStaffAssigned += assignedCount;

        if (assignedCount === 0 || assignedCount < requiredCount) {
          unassignedShiftsCount++;
        }

        // Parse approximate start hour
        const startMatch = String(s.startTime || '').match(/(\d+)/);
        const isPM = String(s.startTime || '').toLowerCase().includes('pm');
        let startH = startMatch ? parseInt(startMatch[1], 10) : 9;
        if (isPM && startH < 12) startH += 12;

        if (currentHour >= startH && currentHour < startH + 8) {
          ongoingShiftsCount++;
        } else if (startH > currentHour) {
          upcomingShiftsCount++;
        }
      }

      const shiftCoverageStatus = totalStaffRequired > 0
        ? Math.min(100, Math.round((totalStaffAssigned / totalStaffRequired) * 100))
        : 100;

      // 5. Payroll Statistics (strictly permission-gated)
      let payrollStats = { isAuthorized: false };
      let payrollTrends = [];
      let recentPayrollRuns = [];

      if (ctx.canAccessPayroll) {
        const payFilter = {};
        if (hospitalId) payFilter.hospital = hospitalId;
        if (activeBranch && activeBranch !== 'all') payFilter.hospitalBranch = activeBranch;

        const [
          allPayrollRuns,
          periodPayrolls,
          salaryStructuresCount,
          salaryAgg,
        ] = await Promise.all([
          Payroll.find(payFilter).sort({ createdAt: -1 }).limit(6).lean(),
          Payroll.find({ ...payFilter, period: currentPeriod }).lean(),
          SalaryStructure.countDocuments({ ...payFilter, isActive: true }),
          SalaryStructure.aggregate([
            { $match: { ...payFilter, isActive: true } },
            {
              $group: {
                _id: null,
                totalNet: { $sum: '$netSalary' },
                totalGross: { $sum: '$grossSalary' },
                totalAllowances: { $sum: '$totalAllowances' },
                totalDeductions: { $sum: '$totalDeductions' },
              },
            },
          ]),
        ]);

        let totalPayrollAmount = 0;
        let processedPayroll = 0;
        let pendingPayroll = 0;
        let payslipsGenerated = 0;
        let pendingApprovalsCount = 0;

        for (const pr of periodPayrolls) {
          totalPayrollAmount += pr.totalNet || 0;
          payslipsGenerated += pr.payslipsCount || 0;
          if (['processed', 'paid'].includes(pr.status)) {
            processedPayroll += pr.totalNet || 0;
          } else {
            pendingPayroll += pr.totalNet || 0;
          }
          if (pr.status === 'pending_approval') {
            pendingApprovalsCount++;
          }
        }

        // If no period run created yet, estimate from configured active salary structures
        if (periodPayrolls.length === 0 && salaryAgg.length > 0) {
          totalPayrollAmount = salaryAgg[0].totalNet || 0;
          pendingPayroll = totalPayrollAmount;
        }

        const payslipsPending = Math.max(0, activeEmployees - payslipsGenerated);

        payrollStats = {
          isAuthorized: true,
          currentPeriod,
          currency: ctx.currency,
          currencySymbol: ctx.currencySymbol,
          totalPayrollAmount,
          processedPayroll,
          pendingPayroll,
          payslipsGenerated,
          payslipsPending,
          pendingApprovals: pendingApprovalsCount,
          activeSalaryStructuresCount: salaryStructuresCount,
        };

        recentPayrollRuns = allPayrollRuns;

        // Payroll trends by month
        const monthlyPayrollAgg = await Payroll.aggregate([
          { $match: payFilter },
          {
            $group: {
              _id: '$period',
              totalNet: { $sum: '$totalNet' },
              processedNet: {
                $sum: { $cond: [{ $in: ['$status', ['processed', 'paid']] }, '$totalNet', 0] },
              },
              pendingNet: {
                $sum: { $cond: [{ $in: ['$status', ['draft', 'pending_approval', 'approved']] }, '$totalNet', 0] },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          { $limit: 6 },
        ]);

        payrollTrends = monthlyPayrollAgg.map((m) => ({
          period: m._id,
          total: m.totalNet,
          processed: m.processedNet,
          pending: m.pendingNet,
        }));
      }

      // 6. Actionable HR Alerts
      const alerts = [];
      if (pendingLeavesCount > 0) {
        alerts.push({
          id: 'alert-pending-leaves',
          type: 'warning',
          title: 'Pending Leave Requests',
          message: `${pendingLeavesCount} employee leave request(s) awaiting administrative review and approval.`,
          actionTab: 'leaves',
          actionLabel: 'Review Requests',
        });
      }
      if (unassignedShiftsCount > 0) {
        alerts.push({
          id: 'alert-unassigned-shifts',
          type: 'info',
          title: 'Shift Coverage Notice',
          message: `${unassignedShiftsCount} shift(s) are operating below required department staff coverage.`,
          actionTab: 'rosters',
          actionLabel: 'Manage Rosters',
        });
      }
      if (notYetCheckedIn > 0 && new Date().getHours() >= 10) {
        alerts.push({
          id: 'alert-missing-checkins',
          type: 'warning',
          title: 'Pending Attendance Check-ins',
          message: `${notYetCheckedIn} active employee(s) have not recorded attendance past the standard morning cutoff.`,
          actionTab: 'attendance',
          actionLabel: 'View Attendance',
        });
      }
      if (ctx.canAccessPayroll && payrollStats.payslipsPending > 0) {
        alerts.push({
          id: 'alert-pending-payroll',
          type: 'info',
          title: 'Payroll Processing Notice',
          message: `${payrollStats.payslipsPending} employee payslip(s) pending generation for period ${currentPeriod}.`,
          actionTab: 'payroll',
          actionLabel: 'Process Payroll',
        });
      }

      return ApiResponse.success(res, 'HR Dashboard metrics retrieved successfully', {
        filters: {
          branch: activeBranch,
          department,
          date: todayStr,
          dateRange,
          startDate: rangeStart,
          endDate: rangeEnd,
        },
        workforce: {
          totalEmployees,
          activeEmployees,
          inactiveEmployees,
          newlyJoined,
          onLeaveToday: currentlyOnLeaveCount,
          byDepartment: deptDist.map((d) => ({
            department: d._id || 'Unassigned',
            count: d.count,
            activeCount: d.activeCount,
          })),
          byRole: roleDist.map((r) => ({
            role: r._id || 'Staff',
            count: r.count,
          })),
          byStatus: statusDist.map((s) => ({
            status: s._id || 'active',
            count: s.count,
          })),
        },
        attendance: {
          selectedDate: todayStr,
          present: presentCount,
          absent: absentCount,
          onLeave: onLeaveAttCount,
          late: lateCount,
          halfDay: halfDayCount,
          notCheckedIn: notYetCheckedIn,
          attendancePercentage,
          trends: attendanceTrends,
        },
        shifts: {
          totalScheduledShifts,
          activeShifts: ongoingShiftsCount,
          upcomingShifts: upcomingShiftsCount,
          unassignedShifts: unassignedShiftsCount,
          coverageStatus: shiftCoverageStatus,
          list: shiftsList.map((s) => ({
            id: s._id,
            shiftId: s.shiftId,
            name: s.name,
            code: s.code,
            department: s.department,
            startTime: s.startTime,
            endTime: s.endTime,
            assignedCount: (s.assignedEmployees || []).length,
            requiredStaffCount: s.requiredStaffCount,
            coverage: s.requiredStaffCount > 0 ? Math.round(((s.assignedEmployees || []).length / s.requiredStaffCount) * 100) : 100,
            color: s.color,
          })),
        },
        leaves: {
          pendingRequests: pendingLeavesCount,
          approvedLeaves: approvedLeavesCount,
          rejectedLeaves: rejectedLeavesCount,
          currentlyOnLeave: currentlyOnLeaveCount,
          upcomingLeaves: upcomingLeavesCount,
          byStatus: leavesByStatusAgg.map((s) => ({ status: s._id, count: s.count })),
          byType: leavesByTypeAgg.map((t) => ({ type: t._id, count: t.count })),
          pendingList: pendingLeaveRequestsList.map((l) => ({
            id: l._id,
            leaveId: l.leaveId,
            employeeName: l.employee
              ? `${l.employee.firstName || ''} ${l.employee.lastName || ''}`.trim()
              : (l.doctor ? `${l.doctor.firstName || ''} ${l.doctor.lastName || ''}`.trim() : 'Staff Member'),
            employeeId: l.employee?.employeeId || l.doctor?.employeeId || 'EMP',
            department: l.department,
            leaveType: l.leaveType,
            startDate: l.startDate,
            endDate: l.endDate,
            daysCount: l.daysCount,
            reason: l.reason,
            status: l.status,
            appliedAt: l.appliedAt,
          })),
        },
        payroll: payrollStats,
        payrollTrends,
        recentPayrollRuns,
        recentEmployees: employeesList.map((e) => ({
          id: e._id,
          employeeId: e.employeeId || `EMP-${String(e._id).slice(-4).toUpperCase()}`,
          name: `${e.firstName || ''} ${e.lastName || ''}`.trim(),
          email: e.email,
          phone: e.phone,
          department: e.department || 'General Medicine',
          designation: e.designation || e.roleName || 'Staff Member',
          roleName: e.roleName,
          status: e.status || (e.isActive !== false ? 'active' : 'inactive'),
          joiningDate: e.createdAt,
          branch: e.hospitalBranch || 'MAIN-01',
        })),
        todayAttendance: attendanceRecordsToday.slice(0, 8).map((a) => ({
          id: a._id,
          employeeName: a.employee ? `${a.employee.firstName} ${a.employee.lastName}`.trim() : 'Staff Member',
          employeeId: a.employee?.employeeId || 'EMP',
          department: a.department,
          shiftName: a.shiftName,
          checkIn: a.checkIn,
          checkOut: a.checkOut,
          status: a.status,
          lateMinutes: a.lateMinutes,
          workingHours: a.workingHours,
        })),
        alerts,
        departments: departmentsList,
        availableBranches: ctx.availableBranches,
        lastUpdated: new Date().toISOString(),
      });
    } catch (err) {
      logger.error('HR getDashboardMetrics error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/employees/summary
   * Employee summary cards metrics (total, active, inactive, on probation, on notice, newly joined, on leave, department count)
   */
  async getEmployeeSummary(req, res, next) {
    try {
      const { branch = 'all', department = 'all' } = req.query;
      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const filter = {
        roleName: { $nin: ['PATIENT', 'SUPER_ADMIN'] },
      };
      if (hospitalId) {
        filter.$or = [{ hospital: hospitalId }, { hospitalId: hospitalId }];
      }
      if (branch && branch !== 'all') {
        filter.hospitalBranch = branch;
      } else if (!ctx.isAdmin) {
        filter.hospitalBranch = ctx.userBranch;
      }
      if (department && department !== 'all') {
        filter.department = new RegExp(`^${department.trim()}$`, 'i');
      }

      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayEnd = new Date(today);
      todayEnd.setHours(23, 59, 59, 999);

      const [
        totalEmployees,
        activeEmployees,
        inactiveEmployees,
        onProbation,
        onNoticePeriod,
        newlyJoined,
        activeLeavesToday,
        departments,
      ] = await Promise.all([
        User.countDocuments(filter),
        User.countDocuments({ ...filter, status: 'active', isActive: true }),
        User.countDocuments({
          ...filter,
          $or: [
            { isActive: false },
            { status: { $in: ['inactive', 'suspended', 'rejected', 'resigned', 'terminated'] } },
          ],
        }),
        User.countDocuments({ ...filter, status: 'on_probation' }),
        User.countDocuments({ ...filter, status: 'on_notice' }),
        User.countDocuments({
          ...filter,
          $or: [
            { createdAt: { $gte: thirtyDaysAgo } },
            { joiningDate: { $gte: thirtyDaysAgo } },
          ],
        }),
        Leave.distinct('employee', {
          status: 'Approved',
          startDate: { $lte: todayEnd },
          endDate: { $gte: today },
        }),
        User.distinct('department', filter),
      ]);

      const onLeaveCount = Array.isArray(activeLeavesToday) ? activeLeavesToday.length : 0;
      const cleanDeptCount = (departments || []).filter((d) => d && d.trim()).length;

      return ApiResponse.success(res, 'Employee summary retrieved successfully', {
        totalEmployees,
        activeEmployees,
        inactiveEmployees,
        onProbation,
        onNoticePeriod,
        newlyJoined,
        onLeave: onLeaveCount,
        departmentCount: cleanDeptCount,
      });
    } catch (err) {
      logger.error('HR getEmployeeSummary error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/employees
   * Paginated Staff & Employee Directory with advanced multi-field search and filters
   */
  async getEmployees(req, res, next) {
    try {
      const {
        search = '',
        department = 'all',
        status = 'all',
        role = 'all',
        branch = 'all',
        designation = 'all',
        employmentType = 'all',
        startDate,
        endDate,
        page = 1,
        limit = 20,
        sortBy = 'createdAt',
        sortOrder = 'desc',
      } = req.query;

      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const filter = {
        roleName: { $nin: ['PATIENT', 'SUPER_ADMIN'] },
      };
      if (hospitalId) {
        filter.$or = [{ hospital: hospitalId }, { hospitalId: hospitalId }];
      }
      if (branch && branch !== 'all') {
        filter.hospitalBranch = branch;
      } else if (!ctx.isAdmin) {
        filter.hospitalBranch = ctx.userBranch;
      }
      if (department && department !== 'all') {
        filter.department = new RegExp(`^${department.trim()}$`, 'i');
      }
      if (designation && designation !== 'all') {
        filter.designation = new RegExp(`^${designation.trim()}$`, 'i');
      }
      if (employmentType && employmentType !== 'all') {
        filter.employmentType = employmentType;
      }
      if (status && status !== 'all') {
        if (status === 'active') {
          filter.isActive = true;
          filter.status = 'active';
        } else if (status === 'inactive') {
          filter.$or = [{ isActive: false }, { status: { $in: ['inactive', 'suspended', 'rejected'] } }];
        } else {
          filter.status = status;
        }
      }
      if (role && role !== 'all') {
        filter.roleName = role.toUpperCase();
      }
      if (startDate || endDate) {
        const dateCond = {};
        if (startDate) dateCond.$gte = new Date(startDate);
        if (endDate) {
          const eD = new Date(endDate);
          eD.setHours(23, 59, 59, 999);
          dateCond.$lte = eD;
        }
        filter.joiningDate = dateCond;
      }
      if (search && search.trim()) {
        const sRegex = new RegExp(search.trim(), 'i');
        filter.$and = [
          {
            $or: [
              { firstName: sRegex },
              { lastName: sRegex },
              { email: sRegex },
              { phone: sRegex },
              { employeeId: sRegex },
              { designation: sRegex },
              { department: sRegex },
            ],
          },
        ];
      }

      const p = Math.max(1, parseInt(page, 10));
      const l = Math.min(100, Math.max(1, parseInt(limit, 10)));
      const skip = (p - 1) * l;
      const sortDirection = sortOrder === 'asc' ? 1 : -1;

      const [employees, total] = await Promise.all([
        User.find(filter)
          .select('-password -refreshTokens')
          .sort({ [sortBy]: sortDirection })
          .skip(skip)
          .limit(l)
          .lean(),
        User.countDocuments(filter),
      ]);

      const mapped = employees.map((e) => ({
        id: e._id,
        employeeId: e.employeeId || `EMP-${String(e._id).slice(-4).toUpperCase()}`,
        firstName: e.firstName,
        middleName: e.middleName || '',
        lastName: e.lastName,
        fullName: `${e.firstName || ''} ${e.lastName || ''}`.trim(),
        email: e.email,
        phone: e.phone,
        alternatePhone: e.alternatePhone || '',
        profileImage: e.profileImage || '',
        department: e.department || 'General Medicine',
        designation: e.designation || e.roleName || 'Staff Member',
        roleName: e.roleName,
        status: e.status || (e.isActive !== false ? 'active' : 'inactive'),
        isActive: e.isActive !== false,
        employmentType: e.employmentType || 'full_time',
        joiningDate: e.joiningDate || e.createdAt,
        branch: e.hospitalBranch || 'MAIN-01',
        hospital: e.hospital || e.hospitalId || hospitalId,
        dateOfBirth: e.dateOfBirth,
        gender: e.gender,
        bloodGroup: e.bloodGroup,
        maritalStatus: e.maritalStatus,
        highestQualification: e.highestQualification,
        specialization: e.specialization,
        qualification: e.qualification,
        licenseNumber: e.licenseNumber,
        licenseExpiryDate: e.licenseExpiryDate,
        documentsCount: (e.documents || []).length,
        pendingDocumentsCount: (e.documents || []).filter((d) => d.verificationStatus === 'pending').length,
        address: e.address,
        permanentAddress: e.permanentAddress,
        emergencyContact: e.emergencyContact,
      }));

      return ApiResponse.success(res, 'Employees retrieved successfully', {
        employees: mapped,
        pagination: {
          total,
          page: p,
          limit: l,
          totalPages: Math.ceil(total / l),
        },
      });
    } catch (err) {
      logger.error('HR getEmployees error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/employees
   * Create New Staff / Employee Record
   */
  async createEmployee(req, res, next) {
    try {
      const {
        firstName,
        middleName = '',
        lastName,
        email,
        phone,
        alternatePhone = '',
        dateOfBirth,
        gender = 'prefer_not_to_say',
        bloodGroup = 'Unknown',
        maritalStatus = 'single',
        profileImage = '',
        address = {},
        permanentAddress = {},
        emergencyContact = {},
        employeeId: customEmpId,
        joiningDate,
        employmentType = 'full_time',
        status = 'active',
        designation,
        roleName = 'STAFF',
        department = 'General Medicine',
        hospitalBranch,
        reportingManager,
        probationEndDate,
        noticePeriodDays = 30,
        highestQualification = '',
        qualification = '',
        specialization = '',
        yearsOfExperience = 0,
        previousOrganization = '',
        licenseNumber = '',
        licenseExpiryDate,
        documents = [],
        password = 'Password123!',
      } = req.body;

      if (!firstName || !lastName || !email || !phone) {
        throw new ApiError(400, 'First name, last name, email, and phone number are required.');
      }
      if (!department || !designation || !roleName) {
        throw new ApiError(400, 'Department, designation, and system role are required.');
      }

      const normalizedEmail = email.toLowerCase().trim();
      const existingUser = await User.findOne({ email: normalizedEmail });
      if (existingUser) {
        throw new ApiError(400, `An employee or user account with email '${normalizedEmail}' already exists.`);
      }

      let assignedEmpId = customEmpId ? customEmpId.trim().toUpperCase() : '';
      if (assignedEmpId) {
        const dupId = await User.findOne({ employeeId: assignedEmpId });
        if (dupId) {
          throw new ApiError(400, `Employee ID '${assignedEmpId}' is already assigned to another staff member.`);
        }
      } else {
        const year = new Date().getFullYear();
        const count = await User.countDocuments({ roleName: { $nin: ['PATIENT', 'SUPER_ADMIN'] } });
        assignedEmpId = `EMP-${year}-${String(count + 1).padStart(4, '0')}`;
      }

      const ctx = await this._resolveContext(req);
      const cleanRole = roleName.trim().toUpperCase();
      let roleDoc = await Role.findOne({ name: cleanRole });
      if (!roleDoc) {
        roleDoc = await Role.findOne({ name: 'STAFF' });
      }
      if (!roleDoc) {
        roleDoc = await Role.findOne();
      }

      const isAccountActive = !['inactive', 'resigned', 'terminated'].includes(status);

      const user = await User.create({
        firstName: firstName.trim(),
        middleName: middleName.trim(),
        lastName: lastName.trim(),
        email: normalizedEmail,
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim(),
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        gender,
        bloodGroup,
        maritalStatus,
        profileImage,
        address: {
          street: address.street || '',
          line2: address.line2 || '',
          city: address.city || '',
          state: address.state || '',
          postalCode: address.postalCode || '',
          country: address.country || 'USA',
        },
        permanentAddress: {
          street: permanentAddress.street || address.street || '',
          line2: permanentAddress.line2 || address.line2 || '',
          city: permanentAddress.city || address.city || '',
          state: permanentAddress.state || address.state || '',
          postalCode: permanentAddress.postalCode || address.postalCode || '',
          country: permanentAddress.country || address.country || 'USA',
        },
        emergencyContact: {
          name: emergencyContact.name || '',
          relation: emergencyContact.relationship || emergencyContact.relation || '',
          relationship: emergencyContact.relationship || emergencyContact.relation || '',
          phone: emergencyContact.phone || '',
          alternatePhone: emergencyContact.alternatePhone || '',
          address: emergencyContact.address || '',
        },
        employeeId: assignedEmpId,
        joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
        employmentType,
        status,
        isActive: isAccountActive,
        designation: designation.trim(),
        role: roleDoc ? roleDoc._id : null,
        roleName: cleanRole,
        department: department.trim(),
        hospital: ctx.hospitalId,
        hospitalBranch: hospitalBranch || ctx.userBranch || 'MAIN-01',
        reportingManager: reportingManager || null,
        probationEndDate: probationEndDate ? new Date(probationEndDate) : null,
        noticePeriodDays: Number(noticePeriodDays) || 30,
        highestQualification: highestQualification.trim(),
        qualification: qualification.trim(),
        specialization: specialization.trim(),
        yearsOfExperience: Number(yearsOfExperience) || 0,
        previousOrganization: previousOrganization.trim(),
        licenseNumber: licenseNumber.trim(),
        licenseExpiryDate: licenseExpiryDate ? new Date(licenseExpiryDate) : null,
        password,
        mustChangePassword: true,
        createdBy: req.user?._id,
        statusHistory: [
          {
            status,
            previousStatus: '',
            changedAt: new Date(),
            effectiveDate: joiningDate ? new Date(joiningDate) : new Date(),
            changedBy: req.user?._id,
            changerName: req.user?.fullName || req.user?.email || 'HR Administrator',
            reason: 'Initial staff provisioning & profile creation',
          },
        ],
        documents: (Array.isArray(documents) ? documents : []).map((d) => ({
          documentName: d.documentName || 'Document',
          documentType: d.category || d.documentType || 'other',
          category: d.category || d.documentType || 'other',
          fileUrl: d.fileUrl || '',
          originalName: d.originalName || d.documentName || 'Document',
          fileSize: d.fileSize || 0,
          mimeType: d.mimeType || 'application/pdf',
          uploadDate: new Date(),
          expiryDate: d.expiryDate ? new Date(d.expiryDate) : null,
          uploadedBy: req.user?._id,
          uploaderName: req.user?.fullName || req.user?.email || 'HR Officer',
          verificationStatus: 'pending',
        })),
      });

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'CREATE_EMPLOYEE',
        module: 'hr',
        resourceId: user._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: user.employeeId,
          name: `${user.firstName} ${user.lastName}`,
          email: user.email,
          roleName: user.roleName,
          department: user.department,
          designation: user.designation,
        },
      });

      const responseUser = await User.findById(user._id).select('-password -refreshTokens').lean();
      return ApiResponse.created(res, 'Employee created successfully', responseUser);
    } catch (err) {
      logger.error('HR createEmployee error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/employees/:id
   * Detailed single employee view including documents, attendance, shifts, leave summary, and payroll
   */
  async getEmployeeById(req, res, next) {
    try {
      const { id } = req.params;
      const ctx = await this._resolveContext(req);

      const user = await User.findById(id)
        .select('-password -refreshTokens')
        .populate('reportingManager', 'firstName lastName email designation employeeId')
        .lean();

      if (!user) {
        throw new ApiError(404, 'Employee record not found.');
      }

      // Check hospital isolation
      if (ctx.hospitalId && user.hospital && user.hospital.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized access to employee from another hospital.');
      }

      const [
        recentLeaves,
        leavesAgg,
        recentAttendance,
        attendanceStatsAgg,
        assignedShifts,
        salaryStructure,
        recentPayslips,
      ] = await Promise.all([
        Leave.find({ $or: [{ employee: user._id }, { doctor: user._id }] })
          .sort({ startDate: -1 })
          .limit(20)
          .lean(),
        Leave.aggregate([
          { $match: { $or: [{ employee: user._id }, { doctor: user._id }] } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        Attendance.find({ employee: user._id })
          .sort({ dateStr: -1 })
          .limit(30)
          .lean(),
        Attendance.aggregate([
          { $match: { employee: user._id } },
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
              totalHours: { $sum: '$workingHours' },
            },
          },
        ]),
        Shift.find({ assignedEmployees: user._id }).lean(),
        ctx.canAccessPayroll
          ? SalaryStructure.findOne({ employee: user._id, isActive: true }).lean()
          : null,
        ctx.canAccessPayroll
          ? Payslip.find({ employee: user._id }).sort({ createdAt: -1 }).limit(12).lean()
          : [],
      ]);

      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let onLeaveCount = 0;
      let totalWorkHours = 0;
      for (const stat of attendanceStatsAgg) {
        if (stat._id === 'present') presentCount += stat.count;
        if (stat._id === 'absent') absentCount += stat.count;
        if (stat._id === 'late') {
          lateCount += stat.count;
          presentCount += stat.count;
        }
        if (stat._id === 'on_leave') onLeaveCount += stat.count;
        totalWorkHours += stat.totalHours || 0;
      }

      let pendingLeaves = 0;
      let approvedLeaves = 0;
      let rejectedLeaves = 0;
      for (const lv of leavesAgg) {
        if (lv._id === 'Pending') pendingLeaves = lv.count;
        if (lv._id === 'Approved') approvedLeaves = lv.count;
        if (lv._id === 'Rejected') rejectedLeaves = lv.count;
      }

      return ApiResponse.success(res, 'Employee profile retrieved', {
        employee: user,
        attendanceSummary: {
          present: presentCount,
          absent: absentCount,
          late: lateCount,
          onLeave: onLeaveCount,
          totalWorkHours: Math.round(totalWorkHours * 10) / 10,
        },
        recentAttendance,
        leaveSummary: {
          pending: pendingLeaves,
          approved: approvedLeaves,
          rejected: rejectedLeaves,
          total: pendingLeaves + approvedLeaves + rejectedLeaves,
        },
        recentLeaves,
        assignedShifts,
        salaryStructure: ctx.canAccessPayroll ? salaryStructure : null,
        recentPayslips: ctx.canAccessPayroll ? recentPayslips : [],
      });
    } catch (err) {
      logger.error('HR getEmployeeById error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/hr/employees/:id
   * Update Employee Profile Information
   */
  async updateEmployee(req, res, next) {
    try {
      const { id } = req.params;
      const ctx = await this._resolveContext(req);

      const user = await User.findById(id);
      if (!user) {
        throw new ApiError(404, 'Employee record not found.');
      }

      if (ctx.hospitalId && user.hospital && user.hospital.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized access to employee from another hospital.');
      }

      const {
        firstName,
        middleName,
        lastName,
        phone,
        alternatePhone,
        dateOfBirth,
        gender,
        bloodGroup,
        maritalStatus,
        profileImage,
        address,
        permanentAddress,
        emergencyContact,
        designation,
        department,
        hospitalBranch,
        employmentType,
        probationEndDate,
        noticePeriodDays,
        reportingManager,
        highestQualification,
        qualification,
        specialization,
        yearsOfExperience,
        previousOrganization,
        licenseNumber,
        licenseExpiryDate,
        roleName,
        employeeId: updatedEmpId,
      } = req.body;

      if (updatedEmpId && updatedEmpId.trim().toUpperCase() !== user.employeeId) {
        const cleanEmpId = updatedEmpId.trim().toUpperCase();
        const duplicate = await User.findOne({ employeeId: cleanEmpId, _id: { $ne: user._id } });
        if (duplicate) {
          throw new ApiError(400, `Employee ID '${cleanEmpId}' is already in use by another staff member.`);
        }
        user.employeeId = cleanEmpId;
      }

      if (firstName) user.firstName = firstName.trim();
      if (middleName !== undefined) user.middleName = middleName.trim();
      if (lastName) user.lastName = lastName.trim();
      if (phone) user.phone = phone.trim();
      if (alternatePhone !== undefined) user.alternatePhone = alternatePhone.trim();
      if (dateOfBirth !== undefined) user.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : null;
      if (gender) user.gender = gender;
      if (bloodGroup) user.bloodGroup = bloodGroup;
      if (maritalStatus) user.maritalStatus = maritalStatus;
      if (profileImage !== undefined) user.profileImage = profileImage;

      if (address) {
        user.address = {
          street: address.street !== undefined ? address.street : user.address?.street,
          line2: address.line2 !== undefined ? address.line2 : user.address?.line2,
          city: address.city !== undefined ? address.city : user.address?.city,
          state: address.state !== undefined ? address.state : user.address?.state,
          postalCode: address.postalCode !== undefined ? address.postalCode : user.address?.postalCode,
          country: address.country !== undefined ? address.country : user.address?.country,
        };
      }
      if (permanentAddress) {
        user.permanentAddress = {
          street: permanentAddress.street !== undefined ? permanentAddress.street : user.permanentAddress?.street,
          line2: permanentAddress.line2 !== undefined ? permanentAddress.line2 : user.permanentAddress?.line2,
          city: permanentAddress.city !== undefined ? permanentAddress.city : user.permanentAddress?.city,
          state: permanentAddress.state !== undefined ? permanentAddress.state : user.permanentAddress?.state,
          postalCode: permanentAddress.postalCode !== undefined ? permanentAddress.postalCode : user.permanentAddress?.postalCode,
          country: permanentAddress.country !== undefined ? permanentAddress.country : user.permanentAddress?.country,
        };
      }
      if (emergencyContact) {
        user.emergencyContact = {
          name: emergencyContact.name !== undefined ? emergencyContact.name : user.emergencyContact?.name,
          relation: emergencyContact.relationship || emergencyContact.relation || user.emergencyContact?.relation,
          relationship: emergencyContact.relationship || emergencyContact.relation || user.emergencyContact?.relationship,
          phone: emergencyContact.phone !== undefined ? emergencyContact.phone : user.emergencyContact?.phone,
          alternatePhone: emergencyContact.alternatePhone !== undefined ? emergencyContact.alternatePhone : user.emergencyContact?.alternatePhone,
          address: emergencyContact.address !== undefined ? emergencyContact.address : user.emergencyContact?.address,
        };
      }

      if (designation) user.designation = designation.trim();
      if (department) user.department = department.trim();
      if (hospitalBranch) user.hospitalBranch = hospitalBranch.trim();
      if (employmentType) user.employmentType = employmentType;
      if (probationEndDate !== undefined) user.probationEndDate = probationEndDate ? new Date(probationEndDate) : null;
      if (noticePeriodDays !== undefined) user.noticePeriodDays = Number(noticePeriodDays) || 30;
      if (reportingManager !== undefined) user.reportingManager = reportingManager || null;

      if (highestQualification !== undefined) user.highestQualification = highestQualification.trim();
      if (qualification !== undefined) user.qualification = qualification.trim();
      if (specialization !== undefined) user.specialization = specialization.trim();
      if (yearsOfExperience !== undefined) user.yearsOfExperience = Number(yearsOfExperience) || 0;
      if (previousOrganization !== undefined) user.previousOrganization = previousOrganization.trim();
      if (licenseNumber !== undefined) user.licenseNumber = licenseNumber.trim();
      if (licenseExpiryDate !== undefined) user.licenseExpiryDate = licenseExpiryDate ? new Date(licenseExpiryDate) : null;

      // Role modification requires administrator privileges
      if (roleName && roleName.toUpperCase() !== user.roleName) {
        if (!ctx.isAdmin && (!req.user.permissions || !req.user.permissions.includes('users:manage'))) {
          throw new ApiError(403, 'Permission denied: Only administrators can modify system roles.');
        }
        const cleanRole = roleName.trim().toUpperCase();
        const roleDoc = await Role.findOne({ name: cleanRole });
        if (roleDoc) {
          user.role = roleDoc._id;
          user.roleName = cleanRole;
        }
      }

      await user.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'UPDATE_EMPLOYEE',
        module: 'hr',
        resourceId: user._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: user.employeeId,
          updatedFields: Object.keys(req.body),
        },
      });

      const updated = await User.findById(user._id).select('-password -refreshTokens').lean();
      return ApiResponse.success(res, 'Employee updated successfully', updated);
    } catch (err) {
      logger.error('HR updateEmployee error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/hr/employees/:id/status
   * Change Employment Status (Active, Inactive, On Probation, On Notice, Resigned, Terminated)
   */
  async updateEmployeeStatus(req, res, next) {
    try {
      const { id } = req.params;
      const { status, reason = '', effectiveDate = new Date() } = req.body;
      const ctx = await this._resolveContext(req);

      const validStatuses = ['active', 'inactive', 'on_probation', 'on_notice', 'resigned', 'terminated'];
      if (!validStatuses.includes(status)) {
        throw new ApiError(400, `Invalid status '${status}'. Must be one of: ${validStatuses.join(', ')}`);
      }

      const user = await User.findById(id);
      if (!user) {
        throw new ApiError(404, 'Employee record not found.');
      }

      if (ctx.hospitalId && user.hospital && user.hospital.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized access to employee from another hospital.');
      }

      // Self-deactivation prevention
      if (req.user?._id && req.user._id.toString() === user._id.toString() && ['inactive', 'resigned', 'terminated'].includes(status)) {
        throw new ApiError(403, 'Security guardrail: You cannot deactivate your own administrative account.');
      }

      const previousStatus = user.status;
      user.status = status;

      if (['inactive', 'resigned', 'terminated'].includes(status)) {
        user.isActive = false;
        user.refreshTokens = []; // Revoke active sessions to block future logins
      } else {
        user.isActive = true;
      }

      if (!user.statusHistory) user.statusHistory = [];
      user.statusHistory.push({
        status,
        previousStatus,
        changedAt: new Date(),
        effectiveDate: new Date(effectiveDate),
        changedBy: req.user?._id,
        changerName: req.user?.fullName || req.user?.email || 'HR Administrator',
        reason: reason.trim(),
      });

      await user.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'CHANGE_EMPLOYEE_STATUS',
        module: 'hr',
        resourceId: user._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: user.employeeId,
          previousStatus,
          newStatus: status,
          reason,
          effectiveDate,
        },
      });

      return ApiResponse.success(res, `Employee status changed to '${status}' successfully`, {
        id: user._id,
        employeeId: user.employeeId,
        status: user.status,
        isActive: user.isActive,
        statusHistory: user.statusHistory,
      });
    } catch (err) {
      logger.error('HR updateEmployeeStatus error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/employees/:id/documents
   * Upload and Attach Employee Document
   */
  async uploadEmployeeDocument(req, res, next) {
    try {
      const { id } = req.params;
      const {
        documentName,
        category = 'other',
        fileUrl,
        originalName = '',
        fileSize = 0,
        mimeType = 'application/pdf',
        expiryDate,
      } = req.body;

      if (!documentName || !fileUrl) {
        throw new ApiError(400, 'Document name and file attachment are required.');
      }

      // Max 10MB limit
      if (Number(fileSize) > 10 * 1024 * 1024) {
        throw new ApiError(400, 'File size exceeds maximum allowed limit of 10MB.');
      }

      const allowedMimes = [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/webp',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ];
      if (mimeType && !allowedMimes.includes(mimeType.toLowerCase())) {
        throw new ApiError(400, 'Invalid file format. Only PDF, PNG, JPEG, WEBP, and Word documents are permitted.');
      }

      const user = await User.findById(id);
      if (!user) {
        throw new ApiError(404, 'Employee record not found.');
      }

      const newDoc = {
        documentName: documentName.trim(),
        documentType: category,
        category,
        fileUrl,
        originalName: originalName || documentName.trim(),
        fileSize: Number(fileSize) || 0,
        mimeType: mimeType || 'application/pdf',
        uploadDate: new Date(),
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        uploadedBy: req.user?._id,
        uploaderName: req.user?.fullName || req.user?.email || 'HR Administrator',
        verificationStatus: 'pending',
      };

      if (!user.documents) user.documents = [];
      user.documents.push(newDoc);
      await user.save();

      const savedDoc = user.documents[user.documents.length - 1];

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'UPLOAD_EMPLOYEE_DOCUMENT',
        module: 'hr',
        resourceId: user._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: user.employeeId,
          documentId: savedDoc._id,
          documentName: savedDoc.documentName,
          category,
        },
      });

      return ApiResponse.created(res, 'Document uploaded successfully', savedDoc);
    } catch (err) {
      logger.error('HR uploadEmployeeDocument error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/hr/employees/:id/documents/:docId/verify
   * Verify or Reject Uploaded Document
   */
  async verifyEmployeeDocument(req, res, next) {
    try {
      const { id, docId } = req.params;
      const { status, notes = '' } = req.body;

      if (!['verified', 'rejected'].includes(status)) {
        throw new ApiError(400, "Verification status must be either 'verified' or 'rejected'.");
      }

      const user = await User.findById(id);
      if (!user) {
        throw new ApiError(404, 'Employee record not found.');
      }

      const doc = user.documents.id(docId);
      if (!doc) {
        throw new ApiError(404, 'Document record not found.');
      }

      doc.verificationStatus = status;
      doc.verifiedBy = req.user?._id;
      doc.verifierName = req.user?.fullName || req.user?.email || 'HR Verifier';
      doc.verifiedAt = new Date();
      doc.verificationNotes = notes.trim();

      await user.save();

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'VERIFY_EMPLOYEE_DOCUMENT',
        module: 'hr',
        resourceId: user._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: user.employeeId,
          documentId: docId,
          status,
          notes,
        },
      });

      return ApiResponse.success(res, `Document marked as '${status}' successfully`, doc);
    } catch (err) {
      logger.error('HR verifyEmployeeDocument error:', err);
      return next(err);
    }
  }

  /**
   * DELETE /api/v1/hr/employees/:id/documents/:docId
   * Delete Employee Document
   */
  async deleteEmployeeDocument(req, res, next) {
    try {
      const { id, docId } = req.params;
      const user = await User.findById(id);
      if (!user) {
        throw new ApiError(404, 'Employee record not found.');
      }

      const doc = user.documents.id(docId);
      if (!doc) {
        throw new ApiError(404, 'Document record not found.');
      }

      user.documents.pull(docId);
      await user.save();

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'DELETE_EMPLOYEE_DOCUMENT',
        module: 'hr',
        resourceId: user._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: user.employeeId,
          documentId: docId,
        },
      });

      return ApiResponse.success(res, 'Document removed successfully');
    } catch (err) {
      logger.error('HR deleteEmployeeDocument error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/employees/bulk
   * Execute Bulk Actions across multiple staff records
   */
  async bulkEmployeeAction(req, res, next) {
    try {
      const { action, employeeIds = [], payload = {} } = req.body;
      if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
        throw new ApiError(400, 'Please select at least one employee for bulk action.');
      }

      const ctx = await this._resolveContext(req);
      const successful = [];
      const failed = [];

      for (const empId of employeeIds) {
        try {
          const user = await User.findById(empId);
          if (!user) {
            failed.push({ id: empId, error: 'Employee not found' });
            continue;
          }
          if (ctx.hospitalId && user.hospital && user.hospital.toString() !== ctx.hospitalId.toString()) {
            failed.push({ id: empId, error: 'Cross-hospital access prohibited' });
            continue;
          }

          if (action === 'status_change') {
            const { status, reason = '' } = payload;
            if (!['active', 'inactive', 'on_probation', 'on_notice', 'resigned', 'terminated'].includes(status)) {
              throw new Error(`Invalid status '${status}'`);
            }
            const prev = user.status;
            user.status = status;
            if (['inactive', 'resigned', 'terminated'].includes(status)) {
              user.isActive = false;
              user.refreshTokens = [];
            } else {
              user.isActive = true;
            }
            if (!user.statusHistory) user.statusHistory = [];
            user.statusHistory.push({
              status,
              previousStatus: prev,
              changedAt: new Date(),
              changedBy: req.user?._id,
              changerName: req.user?.fullName || req.user?.email || 'HR Administrator',
              reason: `Bulk status update: ${reason}`,
            });
            await user.save();
          } else if (action === 'department_change') {
            const { department } = payload;
            if (!department) throw new Error('Department is required');
            user.department = department.trim();
            await user.save();
          } else if (action === 'branch_change') {
            const { branch } = payload;
            if (!branch) throw new Error('Branch is required');
            user.hospitalBranch = branch.trim();
            await user.save();
          } else {
            throw new Error(`Unsupported bulk action '${action}'`);
          }

          successful.push(empId);

          await AuditLog.create({
            user: req.user?._id,
            userEmail: req.user?.email || 'hr@hospital.org',
            action: `BULK_${action.toUpperCase()}`,
            module: 'hr',
            resourceId: user._id.toString(),
            status: 'SUCCESS',
            details: { employeeId: user.employeeId, action, payload },
          });
        } catch (itemErr) {
          failed.push({ id: empId, error: itemErr.message });
        }
      }

      return ApiResponse.success(res, `Bulk action '${action}' completed`, {
        action,
        total: employeeIds.length,
        successfulCount: successful.length,
        failedCount: failed.length,
        successful,
        failed,
      });
    } catch (err) {
      logger.error('HR bulkEmployeeAction error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/employees/export
   * Export Filtered Staff Records to CSV
   */
  async exportEmployees(req, res, next) {
    try {
      const {
        search = '',
        department = 'all',
        status = 'all',
        role = 'all',
        branch = 'all',
        employmentType = 'all',
      } = req.query;

      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const filter = {
        roleName: { $nin: ['PATIENT', 'SUPER_ADMIN'] },
      };
      if (hospitalId) {
        filter.$or = [{ hospital: hospitalId }, { hospitalId: hospitalId }];
      }
      if (branch && branch !== 'all') {
        filter.hospitalBranch = branch;
      } else if (!ctx.isAdmin) {
        filter.hospitalBranch = ctx.userBranch;
      }
      if (department && department !== 'all') {
        filter.department = new RegExp(`^${department.trim()}$`, 'i');
      }
      if (status && status !== 'all') {
        if (status === 'active') {
          filter.isActive = true;
          filter.status = 'active';
        } else if (status === 'inactive') {
          filter.$or = [{ isActive: false }, { status: { $in: ['inactive', 'suspended', 'rejected'] } }];
        } else {
          filter.status = status;
        }
      }
      if (employmentType && employmentType !== 'all') {
        filter.employmentType = employmentType;
      }
      if (role && role !== 'all') {
        filter.roleName = role.toUpperCase();
      }
      if (search && search.trim()) {
        const sRegex = new RegExp(search.trim(), 'i');
        filter.$and = [
          {
            $or: [
              { firstName: sRegex },
              { lastName: sRegex },
              { email: sRegex },
              { phone: sRegex },
              { employeeId: sRegex },
              { designation: sRegex },
              { department: sRegex },
            ],
          },
        ];
      }

      const employees = await User.find(filter)
        .select('-password -refreshTokens')
        .sort({ createdAt: -1 })
        .lean();

      const escapeCSV = (val) => {
        if (val === null || val === undefined) return '""';
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      };

      const headers = [
        'Employee ID',
        'Full Name',
        'Email',
        'Phone',
        'Designation',
        'System Role',
        'Department',
        'Branch',
        'Employment Type',
        'Employment Status',
        'Joining Date',
      ];

      const rows = employees.map((e) => [
        escapeCSV(e.employeeId || ''),
        escapeCSV(`${e.firstName || ''} ${e.lastName || ''}`.trim()),
        escapeCSV(e.email || ''),
        escapeCSV(e.phone || ''),
        escapeCSV(e.designation || ''),
        escapeCSV(e.roleName || ''),
        escapeCSV(e.department || ''),
        escapeCSV(e.hospitalBranch || 'MAIN-01'),
        escapeCSV(e.employmentType || 'full_time'),
        escapeCSV(e.status || (e.isActive !== false ? 'active' : 'inactive')),
        escapeCSV(e.joiningDate ? new Date(e.joiningDate).toISOString().split('T')[0] : (e.createdAt ? new Date(e.createdAt).toISOString().split('T')[0] : '')),
      ]);

      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="staff_directory_${Date.now()}.csv"`);
      return res.status(200).send(csvContent);
    } catch (err) {
      logger.error('HR exportEmployees error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/attendance/summary
   * Real-time dynamic attendance KPIs and workforce metrics for selected date
   */
  async getAttendanceSummary(req, res, next) {
    try {
      const {
        date: requestedDate,
        department = 'all',
        branch = 'all',
      } = req.query;

      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const timezone = ctx.hospitalSetting?.timezone || 'UTC';
      const dateStr = requestedDate || getDateStrInTimezone(new Date(), timezone);
      const targetDateStart = new Date(`${dateStr}T00:00:00.000Z`);
      const targetDateEnd = new Date(`${dateStr}T23:59:59.999Z`);

      // 1. Total Active Eligible Employees
      const empFilter = {
        roleName: { $nin: ['PATIENT'] },
        isActive: true,
        status: 'active',
      };
      if (hospitalId) empFilter.$or = [{ hospital: hospitalId }, { hospitalId: hospitalId }];
      if (branch && branch !== 'all') empFilter.hospitalBranch = branch;
      if (department && department !== 'all') empFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const totalActiveEmployees = await User.countDocuments(empFilter);

      // 2. Approved Leaves for selected date (never pending)
      const leaveFilter = {
        status: { $regex: /^approved$/i },
        startDate: { $lte: targetDateEnd },
        endDate: { $gte: targetDateStart },
      };
      if (hospitalId) {
        leaveFilter.$or = [{ hospital: hospitalId }, { hospital: null }, { hospital: { $exists: false } }];
      }
      if (branch && branch !== 'all') leaveFilter.hospitalBranch = branch;
      if (department && department !== 'all') leaveFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const approvedLeaves = await Leave.find(leaveFilter).select('employee doctor').lean();
      const leaveEmployeeIds = new Set(
        approvedLeaves.map((l) => (l.employee || l.doctor)?.toString()).filter(Boolean)
      );
      const onLeaveCount = leaveEmployeeIds.size;

      // 3. Weekly Off & Holiday Policy check
      const hrSetting = hospitalId ? await HRSetting.findOne({ hospital: hospitalId }).lean() : null;
      const weeklyOffDays = hrSetting?.weeklyOffDays || ['Sunday'];
      const dateParts = dateStr.split('-').map(Number);
      const dayIndex = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]).getDay();
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const dayName = dayNames[dayIndex];
      const isWeeklyOffDay = weeklyOffDays.includes(dayName);

      // 4. Actual Attendance records for selected date
      const attFilter = { dateStr };
      if (hospitalId) attFilter.hospital = hospitalId;
      if (branch && branch !== 'all') attFilter.hospitalBranch = branch;
      if (department && department !== 'all') attFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const records = await Attendance.find(attFilter).populate('employee', 'isActive status').lean();

      let presentCount = 0;
      let lateArrivalsCount = 0;
      let earlyDeparturesCount = 0;
      let absentCount = 0;
      let halfDayCount = 0;
      let missingCheckoutsCount = 0;
      let overtimeHoursTotal = 0;
      const recordedEmployeeIds = new Set();
      const now = new Date();

      for (const rec of records) {
        if (rec.employee && rec.employee.isActive === false) continue;
        if (rec.employee?._id) recordedEmployeeIds.add(rec.employee._id.toString());

        if (['present', 'late', 'half_day', 'checked_in'].includes(rec.status) || rec.checkIn) {
          presentCount++;
          if (rec.status === 'half_day') halfDayCount++;
          if (rec.status === 'late') lateArrivalsCount++;
        } else if (rec.status === 'absent') {
          absentCount++;
        }

        if (rec.lateMinutes > 0 && rec.status !== 'late') {
          lateArrivalsCount++;
        }
        if (rec.earlyDepartureMinutes > 0) {
          earlyDeparturesCount++;
        }
        if (rec.overtimeHours > 0) {
          overtimeHoursTotal += rec.overtimeHours;
        }

        // Missing check-out detection
        if (rec.checkIn && !rec.checkOut) {
          let isMissing = rec.status === 'missing_checkout';
          if (!isMissing && rec.shiftEndTime) {
            const shiftTimes = parseShiftTimes(rec.shiftStartTime || '09:00 AM', rec.shiftEndTime, rec.dateStr);
            if (now.getTime() > shiftTimes.scheduledEnd.getTime() + 60 * 60 * 1000) {
              isMissing = true;
            }
          }
          if (isMissing) {
            missingCheckoutsCount++;
          }
        }
      }

      // 5. Not Yet Checked In calculation
      let notCheckedInCount = Math.max(0, totalActiveEmployees - recordedEmployeeIds.size - onLeaveCount);
      if (isWeeklyOffDay && recordedEmployeeIds.size === 0) {
        notCheckedInCount = 0;
      }

      // 6. Attendance Percentage based on eligible employees
      const eligibleEmployees = Math.max(0, totalActiveEmployees - onLeaveCount);
      const attendancePercentage = eligibleEmployees > 0
        ? parseFloat(Math.min(100, (presentCount / eligibleEmployees) * 100).toFixed(1))
        : 0;

      // 7. Pending Correction Requests count
      const pendingCorrectionsCount = await Attendance.countDocuments({
        ...(hospitalId ? { hospital: hospitalId } : {}),
        correctionStatus: 'pending',
      });

      return ApiResponse.success(res, 'Attendance summary retrieved successfully', {
        date: dateStr,
        dayOfWeek: dayName,
        isWeeklyOffDay,
        totalActiveEmployees,
        presentCount,
        absentCount,
        onLeaveCount,
        lateArrivalsCount,
        earlyDeparturesCount,
        notCheckedInCount,
        attendancePercentage,
        halfDayCount,
        missingCheckoutsCount,
        overtimeHoursTotal: parseFloat(overtimeHoursTotal.toFixed(2)),
        pendingCorrectionsCount,
      });
    } catch (err) {
      logger.error('HR getAttendanceSummary error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/attendance/monthly-summary
   * Monthly attendance aggregation across all eligible staff with department & branch isolation
   */
  async getMonthlyAttendanceSummary(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const timezone = ctx.hospitalSetting?.timezone || 'UTC';
      const nowDateStr = getDateStrInTimezone(new Date(), timezone);
      const [defaultYear, defaultMonth] = nowDateStr.split('-').map(Number);

      const year = Math.max(2000, parseInt(req.query.year, 10) || defaultYear);
      const month = Math.min(12, Math.max(1, parseInt(req.query.month, 10) || defaultMonth));
      const { department = 'all', branch = 'all', search = '' } = req.query;

      const monthStr = String(month).padStart(2, '0');
      const monthPrefix = `${year}-${monthStr}`;

      const empFilter = {
        roleName: { $nin: ['PATIENT', 'SUPER_ADMIN'] },
        isActive: true,
        status: { $ne: 'inactive' },
      };
      if (ctx.hospitalId) {
        empFilter.$or = [{ hospital: ctx.hospitalId }, { hospitalId: ctx.hospitalId }];
      }
      if (branch && branch !== 'all') empFilter.hospitalBranch = branch;
      if (department && department !== 'all') empFilter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (search && search.trim()) {
        const sRegex = new RegExp(search.trim(), 'i');
        empFilter.$and = [
          { $or: [{ firstName: sRegex }, { lastName: sRegex }, { employeeId: sRegex }, { email: sRegex }] },
        ];
      }

      const employees = await User.find(empFilter)
        .select('_id firstName lastName email department designation employeeId hospitalBranch avatar')
        .sort({ department: 1, firstName: 1 })
        .lean();

      const attFilter = {
        dateStr: { $regex: new RegExp(`^${monthPrefix}`) },
      };
      if (ctx.hospitalId) attFilter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') attFilter.hospitalBranch = branch;
      if (department && department !== 'all') attFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const records = await Attendance.find(attFilter).lean();
      const byEmployee = new Map();
      for (const rec of records) {
        const key = rec.employee?.toString();
        if (!key) continue;
        if (!byEmployee.has(key)) byEmployee.set(key, []);
        byEmployee.get(key).push(rec);
      }

      let totalPresentDays = 0;
      let totalLateDays = 0;
      let totalHalfDays = 0;
      let totalAbsentDays = 0;
      let totalLeaveDays = 0;
      let totalHolidayDays = 0;
      let totalWorkingHours = 0;
      let totalOvertimeHours = 0;

      const staffSummaries = employees.map((emp) => {
        const empRecords = byEmployee.get(emp._id.toString()) || [];
        const agg = summarizeAttendanceForPayroll(empRecords);
        const recordedDays = empRecords.length;
        const attendancePercentage =
          recordedDays > 0 ? parseFloat(((agg.presentDays / recordedDays) * 100).toFixed(1)) : 0;

        totalPresentDays += agg.presentDays;
        totalLateDays += agg.lateDays;
        totalHalfDays += agg.halfDays;
        totalAbsentDays += agg.absentDays;
        totalLeaveDays += agg.leaveDays;
        totalHolidayDays += agg.holidayDays;
        totalWorkingHours += agg.totalHours;
        totalOvertimeHours += agg.overtimeHours;

        return {
          employee: emp,
          recordedDays,
          presentDays: agg.presentDays,
          lateDays: agg.lateDays,
          halfDays: agg.halfDays,
          absentDays: agg.absentDays,
          leaveDays: agg.leaveDays,
          holidayDays: agg.holidayDays,
          totalWorkingHours: agg.totalHours,
          totalOvertimeHours: agg.overtimeHours,
          attendancePercentage,
        };
      });

      const totalRecordedDays = records.length;
      const overallAttendanceRate =
        totalRecordedDays > 0 ? parseFloat(((totalPresentDays / totalRecordedDays) * 100).toFixed(1)) : 0;

      return ApiResponse.success(res, 'Monthly attendance summary retrieved', {
        month,
        year,
        monthPrefix,
        kpis: {
          totalStaff: employees.length,
          totalRecords: totalRecordedDays,
          totalPresentDays,
          totalLateDays,
          totalHalfDays,
          totalAbsentDays,
          totalLeaveDays,
          totalHolidayDays,
          totalWorkingHours: parseFloat(totalWorkingHours.toFixed(2)),
          totalOvertimeHours: parseFloat(totalOvertimeHours.toFixed(2)),
          overallAttendanceRate,
        },
        staffSummaries,
      });
    } catch (err) {
      logger.error('HR getMonthlyAttendanceSummary error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/attendance
   * Daily & Date-Range Attendance Roster with multi-criteria filtering & search
   */
  async getAttendance(req, res, next) {
    try {
      const {
        date: requestedDate,
        startDate,
        endDate,
        department = 'all',
        status = 'all',
        branch = 'all',
        shift = 'all',
        correctionStatus = 'all',
        search = '',
        sortBy = 'checkIn',
        sortOrder = 'desc',
        page = 1,
        limit = 50,
      } = req.query;

      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const filter = {};
      if (hospitalId) filter.hospital = hospitalId;
      if (branch && branch !== 'all') filter.hospitalBranch = branch;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (status && status !== 'all') filter.status = status;
      if (shift && shift !== 'all') filter.shift = shift;
      if (correctionStatus && correctionStatus !== 'all') filter.correctionStatus = correctionStatus;

      if (startDate && endDate) {
        filter.dateStr = { $gte: startDate, $lte: endDate };
      } else if (requestedDate) {
        filter.dateStr = requestedDate;
      } else {
        const timezone = ctx.hospitalSetting?.timezone || 'UTC';
        filter.dateStr = getDateStrInTimezone(new Date(), timezone);
      }

      // Search by employee name, ID, email
      if (search && search.trim()) {
        const s = search.trim();
        const userMatches = await User.find({
          ...(hospitalId ? { $or: [{ hospital: hospitalId }, { hospitalId }] } : {}),
          $or: [
            { firstName: { $regex: s, $options: 'i' } },
            { lastName: { $regex: s, $options: 'i' } },
            { email: { $regex: s, $options: 'i' } },
            { employeeId: { $regex: s, $options: 'i' } },
            { phone: { $regex: s, $options: 'i' } },
          ],
        }).select('_id').lean();

        const userIds = userMatches.map((u) => u._id);
        filter.employee = { $in: userIds };
      }

      const p = Math.max(1, parseInt(page, 10));
      const l = Math.min(100, Math.max(1, parseInt(limit, 10)));
      const skip = (p - 1) * l;

      const sortDir = sortOrder === 'asc' ? 1 : -1;
      const sortOptions = {};
      if (sortBy === 'employee') {
        sortOptions['employee.firstName'] = sortDir;
      } else if (sortBy === 'workingHours') {
        sortOptions.workingHours = sortDir;
      } else if (sortBy === 'dateStr') {
        sortOptions.dateStr = sortDir;
      } else {
        sortOptions.checkIn = sortDir;
        sortOptions.createdAt = sortDir;
      }

      const [records, total] = await Promise.all([
        Attendance.find(filter)
          .populate('employee', 'firstName lastName email department designation employeeId hospitalBranch phone avatar')
          .populate('shift', 'name startTime endTime code')
          .populate('recordedBy', 'firstName lastName')
          .populate('lastUpdatedBy', 'firstName lastName')
          .populate('correctionRequest.requestedBy', 'firstName lastName email')
          .populate('correctionRequest.reviewedBy', 'firstName lastName email')
          .sort(sortOptions)
          .skip(skip)
          .limit(l)
          .lean(),
        Attendance.countDocuments(filter),
      ]);

      return ApiResponse.success(res, 'Attendance records retrieved', {
        attendance: records,
        pagination: {
          total,
          page: p,
          limit: l,
          totalPages: Math.ceil(total / l) || 1,
        },
      });
    } catch (err) {
      logger.error('HR getAttendance error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/check-in
   * Staff Check-In event with shift timing validation, late calculation, and duplicate prevention
   */
  async checkInAttendance(req, res, next) {
    try {
      const {
        employeeId,
        shiftId,
        checkInTime,
        notes = '',
        checkInSource = 'web_portal',
        checkInIp = '',
      } = req.body;

      const ctx = await this._resolveContext(req);
      const callerRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toString().toUpperCase();
      if (callerRole === 'PATIENT') {
        throw new ApiError(403, 'Access denied: Patient accounts cannot access staff attendance.');
      }

      let targetEmpId = req.user?._id;

      // Non-HR users can only check in for themselves
      if (employeeId && employeeId !== req.user?._id?.toString()) {
        if (!ctx.isHR) {
          throw new ApiError(403, 'Access denied: You can only record check-in for your own account.');
        }
        targetEmpId = employeeId;
      }

      const emp = await User.findById(targetEmpId);
      if (!emp || !emp.isActive || emp.status === 'inactive' || emp.roleName === 'PATIENT') {
        throw new ApiError(404, 'Active eligible employee record not found.');
      }

      const empHospitalId = (emp.hospital || emp.hospitalId)?.toString();
      if (!ctx.isSuperAdmin && ctx.hospitalId && empHospitalId && empHospitalId !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Access denied: Employee belongs to a different hospital.');
      }

      const timezone = ctx.hospitalSetting?.timezone || 'Asia/Kolkata';
      // Enforce server-generated timestamp for self-service check-in (prevent client timestamp manipulation)
      const checkInDate = ctx.isHR && checkInTime ? new Date(checkInTime) : new Date();
      if (Number.isNaN(checkInDate.getTime())) {
        throw new ApiError(400, 'Invalid check-in timestamp.');
      }
      const dateStr = getDateStrInTimezone(checkInDate, timezone);

      // Approved Leave Rule: block self/standard check-in on an approved leave day
      const approvedLeave = await Leave.findOne({
        $or: [{ employee: emp._id }, { doctor: emp._id }],
        status: 'Approved',
        startDate: { $lte: new Date(`${dateStr}T23:59:59.999Z`) },
        endDate: { $gte: new Date(`${dateStr}T00:00:00.000Z`) },
      }).lean();
      if (approvedLeave) {
        throw new ApiError(400, `Employee is on approved leave on ${dateStr} (${approvedLeave.leaveType || 'Leave'}).`);
      }

      // Shift Lookup & Timing Verification
      let shiftDoc = null;
      if (shiftId) {
        shiftDoc = await Shift.findById(shiftId);
      } else {
        shiftDoc = await Shift.findOne({
          assignedEmployees: emp._id,
          isActive: { $ne: false },
        });
      }

      // Concurrency & Duplicate Check-In Prevention (allows multiple distinct shifts once prior shift is checked out)
      const openCheckIn = await Attendance.findOne({
        employee: emp._id,
        dateStr,
        checkIn: { $ne: null },
        checkOut: null,
      });
      if (openCheckIn) {
        throw new ApiError(400, `Duplicate check-in: Employee is already checked in for ${dateStr} at ${openCheckIn.checkIn.toLocaleTimeString()}. Please check out first.`);
      }

      const sameShiftExisting = await Attendance.findOne({
        employee: emp._id,
        dateStr,
        shift: shiftDoc?._id || null,
      });
      if (sameShiftExisting && sameShiftExisting.checkIn) {
        throw new ApiError(400, `Duplicate check-in: Employee already has a check-in for this shift on ${dateStr}.`);
      }

      const nullShiftNonPunch = await Attendance.findOne({
        employee: emp._id,
        dateStr,
        shift: null,
        status: { $in: ['absent', 'on_leave', 'holiday', 'weekly_off'] },
      });
      if (nullShiftNonPunch) {
        throw new ApiError(
          409,
          `Attendance conflict: A ${nullShiftNonPunch.status} record already exists for ${dateStr}. An HR administrator must update the existing record before check-in.`
        );
      }

      const shiftStartTimeStr = shiftDoc?.startTime || '09:00 AM';
      const shiftEndTimeStr = shiftDoc?.endTime || '05:00 PM';

      // Hospital HR Policy Grace Period
      const hrSetting = ctx.hospitalId ? await HRSetting.findOne({ hospital: ctx.hospitalId }).lean() : null;
      const lateGraceMinutes = hrSetting?.lateGracePeriodMinutes ?? 15;

      const metrics = computeAttendanceMetrics({
        checkIn: checkInDate,
        checkOut: null,
        shiftStartTime: shiftStartTimeStr,
        shiftEndTime: shiftEndTimeStr,
        workDateStr: dateStr,
        timezone,
        lateGraceMinutes,
        workHoursPerDay: hrSetting?.workHoursPerDay ?? 8,
        halfDayCutoffHours: hrSetting?.halfDayCutoffHours ?? 4,
        requestedStatus: 'checked_in',
      });
      const lateMinutes = metrics.lateMinutes;
      const status = metrics.status;
      const shiftTimes = metrics.shiftTimes;

      const record = await Attendance.findOneAndUpdate(
        { employee: emp._id, dateStr, shift: shiftDoc?._id || null },
        {
          $set: {
            employee: emp._id,
            hospital: ctx.hospitalId || emp.hospital,
            hospitalBranch: emp.hospitalBranch || 'MAIN-01',
            department: emp.department || 'General Medicine',
            date: new Date(`${dateStr}T00:00:00.000Z`),
            dateStr,
            shift: shiftDoc?._id || null,
            shiftName: shiftDoc?.name || 'General Shift',
            shiftStartTime: shiftStartTimeStr,
            shiftEndTime: shiftEndTimeStr,
            checkIn: checkInDate,
            status,
            lateMinutes,
            isOvernight: shiftTimes.isOvernight,
            shiftEndDateStr: shiftTimes.shiftEndDateStr,
            checkInSource,
            checkInIp: req.ip || checkInIp || '',
            recordedBy: req.user?._id,
            notes: notes.trim(),
          },
        },
        { upsert: true, new: true, runValidators: true }
      ).populate('employee', 'firstName lastName email department designation employeeId');

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'system@hospital.org',
        action: 'ATTENDANCE_CHECK_IN',
        module: 'attendance',
        resourceId: record._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: emp.employeeId,
          checkIn: checkInDate,
          lateMinutes,
          status,
          shift: record.shiftName,
        },
      });

      return ApiResponse.success(res, 'Check-in recorded successfully', record);
    } catch (err) {
      if (err.code === 11000) {
        return next(new ApiError(400, 'Duplicate check-in: Employee is already checked in for today.'));
      }
      logger.error('HR checkInAttendance error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/face/challenge
   * Issue a short-lived (60s), single-use cryptographic challenge bound to employee, hospital & action.
   */
  async createFaceChallenge(req, res, next) {
    try {
      if (!isAttendanceEligibleUser(req.user)) {
        throw new ApiError(403, 'Access denied: Account is not eligible for staff attendance.');
      }
      const { action } = req.body || {};
      if (!['enroll', 'check_in', 'check_out'].includes(action)) {
        throw new ApiError(400, "Invalid challenge action. Must be 'enroll', 'check_in', or 'check_out'.");
      }

      const emp = await User.findById(req.user._id).select('hospital hospitalId isActive status roleName').lean();
      if (!emp || !isAttendanceEligibleUser(emp)) {
        throw new ApiError(404, 'Active eligible staff account not found.');
      }
      const hospitalId = emp.hospital || emp.hospitalId || req.user?.hospital || req.user?.hospitalId;
      if (!hospitalId) {
        throw new ApiError(400, 'Hospital association is required for biometric verification.');
      }

      const nonce = generateQrNonce();
      const expiresAt = new Date(Date.now() + 60 * 1000);
      await FaceChallenge.create({
        nonce,
        employee: emp._id,
        hospital: hospitalId,
        action,
        promptType: 'blink_or_head_turn',
        expiresAt,
      });

      return ApiResponse.success(res, 'Face verification challenge issued', {
        challengeNonce: nonce,
        action,
        expiresAt,
        expiresInSeconds: 60,
      });
    } catch (err) {
      logger.error('HR createFaceChallenge error:', err);
      return next(err);
    }
  }

  async _consumeFaceChallenge({ nonce, employeeId, hospitalId, action }) {
    if (!nonce || typeof nonce !== 'string' || !nonce.trim()) {
      throw new ApiError(400, 'A valid server-issued face verification challenge is required.');
    }
    const consumed = await FaceChallenge.findOneAndUpdate(
      {
        nonce: nonce.trim(),
        employee: employeeId,
        hospital: hospitalId,
        action,
        usedAt: null,
        expiresAt: { $gt: new Date() },
      },
      {
        $set: { usedAt: new Date() },
      },
      { new: true }
    );
    if (!consumed) {
      throw new ApiError(409, 'Face verification challenge is invalid, expired, or already used. Please request a fresh challenge.');
    }
    return consumed;
  }

  /**
   * GET /api/v1/hr/attendance/face/status
   * Retrieve authenticated employee's face enrollment, consent, and exception status (never exposes template vectors).
   */
  async getFaceAttendanceStatus(req, res, next) {
    try {
      if (!isAttendanceEligibleUser(req.user)) {
        throw new ApiError(403, 'Access denied: Account is not eligible for staff attendance.');
      }
      const tpl = await FaceTemplate.findOne({ employee: req.user._id }).lean();
      const isActive = Boolean(tpl && tpl.status === 'active' && tpl.encryptedDescriptor);
      const isCompatibleModel = Boolean(tpl && tpl.templateVersion === CURRENT_FACE_MODEL_VERSION);
      return ApiResponse.success(res, 'Face attendance status retrieved', {
        enrolled: isActive && isCompatibleModel,
        requiresReEnrollment: isActive && !isCompatibleModel,
        status: tpl?.status || 'not_enrolled',
        consentGiven: Boolean(tpl?.consentGiven),
        consentGivenAt: tpl?.consentGivenAt || null,
        templateVersion: tpl?.templateVersion || null,
        expectedModelVersion: CURRENT_FACE_MODEL_VERSION,
        lastVerifiedAt: tpl?.lastVerifiedAt || null,
        nonBiometricException: tpl?.nonBiometricException || { status: 'none' },
      });
    } catch (err) {
      logger.error('HR getFaceAttendanceStatus error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/face/enroll
   * Enroll or re-enroll authenticated employee's own encrypted face template with explicit consent.
   */
  async enrollFaceTemplate(req, res, next) {
    try {
      if (!isAttendanceEligibleUser(req.user)) {
        throw new ApiError(403, 'Access denied: Account is not eligible for staff biometric enrollment.');
      }

      const {
        descriptor,
        liveness,
        consentGiven,
        consentTextVersion = 'v1.0',
        modelVersion = CURRENT_FACE_MODEL_VERSION,
        challengeNonce,
      } = req.body || {};
      if (consentGiven !== true) {
        throw new ApiError(400, 'Explicit informed biometric consent is required before enrollment.');
      }

      const emp = await User.findById(req.user._id).select('hospital hospitalId email roleName').lean();
      const hospitalId = emp?.hospital || emp?.hospitalId || req.user?.hospital || req.user?.hospitalId;
      if (!hospitalId) {
        throw new ApiError(400, 'Hospital association is required for biometric enrollment.');
      }

      await this._consumeFaceChallenge({
        nonce: challengeNonce,
        employeeId: req.user._id,
        hospitalId,
        action: 'enroll',
      });
      assertCompatibleModelVersion(modelVersion);
      validateLivenessPayload(liveness);
      const encrypted = encryptFaceDescriptor(descriptor);

      const existing = await FaceTemplate.findOne({ employee: req.user._id });
      const actionType = existing && existing.encryptedDescriptor ? 're_enroll' : 'enroll';

      const doc = existing || new FaceTemplate({ employee: req.user._id, hospital: hospitalId });
      doc.hospital = hospitalId;
      doc.encryptedDescriptor = encrypted.encryptedDescriptor;
      doc.iv = encrypted.iv;
      doc.authTag = encrypted.authTag;
      doc.descriptorLength = encrypted.descriptorLength;
      doc.templateVersion = CURRENT_FACE_MODEL_VERSION;
      doc.consentGiven = true;
      doc.consentGivenAt = new Date();
      doc.consentTextVersion = String(consentTextVersion || 'v1.0');
      doc.status = 'active';
      doc.enrollmentHistory.push({
        action: actionType,
        performedBy: req.user._id,
        performedAt: new Date(),
        notes: actionType === 're_enroll' ? 'Employee re-enrolled face template' : 'Initial employee face enrollment',
      });

      await doc.save();

      await AuditLog.create({
        user: req.user._id,
        userEmail: emp?.email || req.user?.email || 'staff@hospital.org',
        action: actionType === 're_enroll' ? 'FACE_RE_ENROLL' : 'FACE_ENROLL',
        module: 'attendance',
        resourceId: String(doc._id),
        hospital: hospitalId,
        status: 'SUCCESS',
        details: { consentTextVersion: doc.consentTextVersion, descriptorLength: doc.descriptorLength },
      });

      return ApiResponse.success(res, 'Face template enrolled securely', {
        enrolled: true,
        status: doc.status,
        consentGiven: doc.consentGiven,
        consentGivenAt: doc.consentGivenAt,
      });
    } catch (err) {
      logger.error('HR enrollFaceTemplate error:', err);
      return next(err);
    }
  }

  /**
   * DELETE /api/v1/hr/attendance/face/enroll
   * Delete/revoke authenticated employee's own face template (or HR/Admin for a hospital employee).
   */
  async deleteFaceTemplate(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const targetEmployeeId = req.params.employeeId || req.user?._id;
      if (!targetEmployeeId) throw new ApiError(401, 'Authentication required.');

      if (String(targetEmployeeId) !== String(req.user._id) && !ctx.isHR) {
        throw new ApiError(403, 'Access denied: You can only delete your own biometric template.');
      }

      const doc = await FaceTemplate.findOne({ employee: targetEmployeeId });
      if (!doc) {
        throw new ApiError(404, 'No biometric template found.');
      }
      if (!ctx.isSuperAdmin && ctx.hospitalId && String(doc.hospital) !== String(ctx.hospitalId)) {
        throw new ApiError(403, 'Access denied: Cross-hospital biometric deletion is not permitted.');
      }

      doc.encryptedDescriptor = '';
      doc.iv = '';
      doc.authTag = '';
      doc.descriptorLength = 0;
      doc.status = doc.nonBiometricException?.status === 'approved' ? 'exception_approved' : 'revoked';
      doc.enrollmentHistory.push({
        action: 'delete',
        performedBy: req.user._id,
        performedAt: new Date(),
        notes: String(targetEmployeeId) === String(req.user._id) ? 'Deleted by employee' : 'Revoked by HR/Admin',
      });
      await doc.save();

      await AuditLog.create({
        user: req.user._id,
        userEmail: req.user?.email || 'staff@hospital.org',
        action: 'FACE_TEMPLATE_DELETE',
        module: 'attendance',
        resourceId: String(doc._id),
        hospital: doc.hospital,
        status: 'SUCCESS',
        details: { targetEmployeeId: String(targetEmployeeId) },
      });

      return ApiResponse.success(res, 'Biometric face template deleted', { enrolled: false, status: doc.status });
    } catch (err) {
      logger.error('HR deleteFaceTemplate error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/face/exception-request
   * Request a non-biometric attendance exception for employees unable to use face verification.
   */
  async requestNonBiometricException(req, res, next) {
    try {
      if (!isAttendanceEligibleUser(req.user)) {
        throw new ApiError(403, 'Access denied: Account is not eligible for staff attendance.');
      }
      const { reason = '' } = req.body || {};
      if (!reason || reason.trim().length < 5) {
        throw new ApiError(400, 'Please provide a valid reason (minimum 5 characters) for the non-biometric exception.');
      }
      const emp = await User.findById(req.user._id).select('hospital hospitalId').lean();
      const hospitalId = emp?.hospital || emp?.hospitalId || req.user?.hospital || req.user?.hospitalId;
      if (!hospitalId) {
        throw new ApiError(400, 'Hospital association is required.');
      }

      const doc = (await FaceTemplate.findOne({ employee: req.user._id })) ||
        new FaceTemplate({ employee: req.user._id, hospital: hospitalId, consentGiven: false, status: 'revoked' });

      doc.nonBiometricException = {
        status: 'pending',
        reason: reason.trim(),
        requestedAt: new Date(),
        reviewedBy: null,
        reviewedAt: null,
        reviewerRemarks: '',
      };
      doc.enrollmentHistory.push({
        action: 'exception_request',
        performedBy: req.user._id,
        performedAt: new Date(),
        notes: reason.trim(),
      });
      await doc.save();

      return ApiResponse.success(res, 'Non-biometric attendance exception request submitted for HR review', {
        nonBiometricException: doc.nonBiometricException,
      });
    } catch (err) {
      logger.error('HR requestNonBiometricException error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/face/exception/:employeeId/review
   * HR/Admin approves or rejects a non-biometric attendance exception.
   */
  async reviewNonBiometricException(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.isHR) {
        throw new ApiError(403, 'Access denied: Only HR/Admin can review biometric exception requests.');
      }
      const { employeeId } = req.params;
      const { decision, remarks = '' } = req.body || {};
      if (!['approved', 'rejected'].includes(decision)) {
        throw new ApiError(400, "Decision must be 'approved' or 'rejected'.");
      }
      if (String(employeeId) === String(req.user._id) && !ctx.isSuperAdmin) {
        throw new ApiError(403, 'Access denied: You cannot approve your own biometric exception.');
      }

      const doc = await FaceTemplate.findOne({ employee: employeeId });
      if (!doc) {
        throw new ApiError(404, 'Biometric exception request not found.');
      }
      if (!ctx.isSuperAdmin && ctx.hospitalId && String(doc.hospital) !== String(ctx.hospitalId)) {
        throw new ApiError(403, 'Access denied: Cross-hospital review is not permitted.');
      }

      doc.nonBiometricException.status = decision;
      doc.nonBiometricException.reviewedBy = req.user._id;
      doc.nonBiometricException.reviewedAt = new Date();
      doc.nonBiometricException.reviewerRemarks = String(remarks || '').trim();
      if (decision === 'approved' && !doc.encryptedDescriptor) {
        doc.status = 'exception_approved';
      }
      doc.enrollmentHistory.push({
        action: decision === 'approved' ? 'exception_approve' : 'exception_reject',
        performedBy: req.user._id,
        performedAt: new Date(),
        notes: String(remarks || '').trim(),
      });
      await doc.save();

      await AuditLog.create({
        user: req.user._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'FACE_EXCEPTION_REVIEW',
        module: 'attendance',
        resourceId: String(doc._id),
        hospital: doc.hospital,
        status: 'SUCCESS',
        details: { employeeId: String(employeeId), decision, remarks },
      });

      return ApiResponse.success(res, `Biometric exception ${decision}`, {
        nonBiometricException: doc.nonBiometricException,
        status: doc.status,
      });
    } catch (err) {
      logger.error('HR reviewNonBiometricException error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/face/check-in & check-out
   * Verify liveness + face descriptor (or approved non-biometric exception) and record server-timestamped attendance.
   */
  async faceCheckInOut(req, res, next, action = 'check_in') {
    try {
      if (!isAttendanceEligibleUser(req.user)) {
        throw new ApiError(403, 'Access denied: Patient or inactive accounts cannot access staff attendance.');
      }

      const {
        descriptor,
        liveness,
        notes = '',
        useException = false,
        modelVersion = CURRENT_FACE_MODEL_VERSION,
        challengeNonce,
      } = req.body || {};
      const emp = await User.findById(req.user._id).select('hospital hospitalId isActive status roleName');
      if (!emp || !isAttendanceEligibleUser(emp)) {
        throw new ApiError(404, 'Active eligible staff account not found.');
      }

      const empHospitalId = (emp.hospital || emp.hospitalId)?.toString();
      const template = await FaceTemplate.findOne({ employee: emp._id });
      if (!template) {
        throw new ApiError(400, 'Face enrollment is required before using Face Check-In / Check-Out.');
      }
      if (empHospitalId && String(template.hospital) !== empHospitalId) {
        throw new ApiError(403, 'Cross-hospital biometric attendance is not permitted.');
      }

      let source = 'face_recognition';
      let matchResult = null;

      if (useException && template.nonBiometricException?.status === 'approved') {
        source = 'biometric_exception';
      } else {
        if (template.status !== 'active' || !template.consentGiven || !template.encryptedDescriptor) {
          throw new ApiError(400, 'Active face enrollment with consent is required (or use an approved non-biometric exception).');
        }
        assertCompatibleModelVersion(modelVersion, template.templateVersion);
        await this._consumeFaceChallenge({
          nonce: challengeNonce,
          employeeId: emp._id,
          hospitalId: template.hospital,
          action,
        });
        validateLivenessPayload(liveness);
        matchResult = verifyFaceMatch(descriptor, template);
        if (!matchResult.matched) {
          await AuditLog.create({
            user: emp._id,
            userEmail: req.user?.email || 'staff@hospital.org',
            action: action === 'check_in' ? 'FACE_CHECK_IN_FAILED' : 'FACE_CHECK_OUT_FAILED',
            module: 'attendance',
            resourceId: String(template._id),
            hospital: template.hospital,
            status: 'FAILURE',
            details: {
              distance: matchResult.distance,
              similarity: matchResult.similarity,
              threshold: matchResult.threshold,
              modelVersion: template.templateVersion,
            },
          });
          throw new ApiError(401, 'Face verification did not match your enrolled template. Please try again in good lighting.');
        }
        template.lastVerifiedAt = new Date();
        await template.save();
      }

      const sanitizedReq = {
        user: req.user,
        ip: req.ip,
        headers: req.headers,
        body: {
          notes: typeof notes === 'string' ? notes : '',
          checkInSource: source,
          checkOutSource: source,
          checkInIp: req.ip || '',
          checkOutIp: req.ip || '',
        },
      };

      if (matchResult !== null) {
        logger.info(`Face ${action} verified for user ${emp._id} (distance=${matchResult.distance}, similarity=${matchResult.similarity})`);
      }

      if (action === 'check_in') {
        return this.checkInAttendance(sanitizedReq, res, next);
      }
      return this.checkOutAttendance(sanitizedReq, res, next);
    } catch (err) {
      logger.error(`HR faceCheckInOut (${action}) error:`, err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/qr/generate
   * Generate a short-lived, cryptographically signed, single-use hospital attendance QR token.
   * Restricted to HR_STAFF, HOSPITAL_ADMIN, and SUPER_ADMIN.
   */
  async generateAttendanceQr(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.isHR) {
        throw new ApiError(403, 'Access denied: Only HR or Hospital Admin can generate attendance QR codes.');
      }

      const targetHospitalId = (ctx.isSuperAdmin && req.body?.hospitalId) ? req.body.hospitalId : ctx.hospitalId;
      if (!targetHospitalId) {
        throw new ApiError(400, 'Hospital context is required to generate an attendance QR code.');
      }

      const hospitalDoc = await HospitalSetting.findById(targetHospitalId).select('hospitalName name timezone').lean();
      if (!hospitalDoc) {
        throw new ApiError(404, 'Hospital configuration not found.');
      }

      const requestedTtl = Number(req.body?.ttlSeconds) || 45;
      const ttlSeconds = Math.min(60, Math.max(30, requestedTtl));
      const requestedAction = ['any', 'check_in', 'check_out'].includes(req.body?.action)
        ? req.body.action
        : 'any';

      const nonce = generateQrNonce();
      const signed = createSignedAttendanceQr({
        hospitalId: targetHospitalId,
        nonce,
        ttlSeconds,
        action: requestedAction,
      });

      await AttendanceQrToken.create({
        nonce: signed.nonce,
        hospital: targetHospitalId,
        issuedBy: req.user._id,
        action: requestedAction,
        expiresAt: signed.expiresAt,
      });

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'system@hospital.org',
        userRole: (req.user?.roleName || req.user?.role || 'HR_STAFF').toString().toUpperCase(),
        action: 'GENERATE_ATTENDANCE_QR',
        module: 'attendance',
        resourceId: signed.nonce,
        hospital: targetHospitalId,
        status: 'SUCCESS',
        details: {
          expiresAt: signed.expiresAt,
          ttlSeconds: signed.expiresInSeconds,
          action: requestedAction,
        },
      });

      return ApiResponse.success(res, 'Hospital attendance QR generated successfully', {
        token: signed.token,
        expiresAt: signed.expiresAt,
        expiresInSeconds: signed.expiresInSeconds,
        hospitalId: String(targetHospitalId),
        hospitalName: hospitalDoc.hospitalName || hospitalDoc.name || 'Hospital',
        action: requestedAction,
      });
    } catch (err) {
      logger.error('HR generateAttendanceQr error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/qr/scan
   * Verify a scanned hospital QR token and record server-timestamped check-in or check-out.
   */
  async scanAttendanceQr(req, res, next) {
    try {
      const { qrToken, action = 'check_in', notes = '' } = req.body || {};
      const callerRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toString().toUpperCase();
      if (callerRole === 'PATIENT') {
        throw new ApiError(403, 'Access denied: Patient accounts cannot access staff attendance.');
      }

      if (!['check_in', 'check_out'].includes(action)) {
        throw new ApiError(400, "Invalid QR attendance action. Must be 'check_in' or 'check_out'.");
      }

      const emp = await User.findById(req.user?._id).select('hospital hospitalId isActive status roleName');
      if (!emp || !emp.isActive || emp.status === 'inactive' || emp.roleName === 'PATIENT') {
        throw new ApiError(404, 'Active eligible staff account not found.');
      }

      const decoded = verifySignedAttendanceQr(qrToken);
      if (decoded.action !== 'any' && decoded.action !== action) {
        throw new ApiError(400, `This QR code is only valid for ${decoded.action.replace('_', '-')}.`);
      }

      const empHospitalId = (emp.hospital || emp.hospitalId)?.toString();
      if (empHospitalId && empHospitalId !== decoded.hospitalId) {
        throw new ApiError(403, 'Cross-hospital QR attendance is not permitted.');
      }

      // Atomically consume single-use nonce to prevent replay attacks
      const consumed = await AttendanceQrToken.findOneAndUpdate(
        {
          nonce: decoded.nonce,
          hospital: decoded.hospitalId,
          usedAt: null,
          expiresAt: { $gt: new Date() },
        },
        {
          $set: {
            usedAt: new Date(),
            usedBy: emp._id,
            usedAction: action,
          },
        },
        { new: true }
      );

      if (!consumed) {
        throw new ApiError(409, 'Attendance QR code has already been used or has expired. Please scan a new QR code.');
      }

      const sanitizedReq = {
        user: req.user,
        ip: req.ip,
        headers: req.headers,
        body: {
          notes: typeof notes === 'string' ? notes : '',
          checkInSource: 'qr_scan',
          checkOutSource: 'qr_scan',
          checkInIp: req.ip || '',
          checkOutIp: req.ip || '',
        },
      };

      if (action === 'check_in') {
        return this.checkInAttendance(sanitizedReq, res, next);
      }
      return this.checkOutAttendance(sanitizedReq, res, next);
    } catch (err) {
      logger.error('HR scanAttendanceQr error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/check-out
   * Staff Check-Out event with working duration, breaks deduction, early departure, and status calculation
   */
  async checkOutAttendance(req, res, next) {
    try {
      const {
        attendanceId,
        employeeId,
        checkOutTime,
        notes = '',
        checkOutSource = 'web_portal',
        checkOutIp = '',
      } = req.body;

      const ctx = await this._resolveContext(req);
      const callerRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toString().toUpperCase();
      if (callerRole === 'PATIENT') {
        throw new ApiError(403, 'Access denied: Patient accounts cannot access staff attendance.');
      }

      let targetEmpId = req.user?._id;

      if (employeeId && employeeId !== req.user?._id?.toString()) {
        if (!ctx.isHR) {
          throw new ApiError(403, 'Access denied: You can only record check-out for your own account.');
        }
        targetEmpId = employeeId;
      }

      let record = null;
      if (attendanceId) {
        record = await Attendance.findById(attendanceId);
      } else {
        record = await Attendance.findOne({
          employee: targetEmpId,
          checkIn: { $ne: null },
          checkOut: null,
        }).sort({ checkIn: -1 });
      }

      if (!record || !record.checkIn) {
        throw new ApiError(400, 'Checkout without check-in is rejected. No active check-in record found for this employee.');
      }

      if (!ctx.isSuperAdmin && ctx.hospitalId && record.hospital?.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Access denied: Attendance record belongs to a different hospital.');
      }

      if (record.checkOut) {
        throw new ApiError(400, 'Duplicate checkout is prevented. This attendance record already has a recorded check-out.');
      }

      const checkOutDate = ctx.isHR && checkOutTime ? new Date(checkOutTime) : new Date();
      if (Number.isNaN(checkOutDate.getTime())) {
        throw new ApiError(400, 'Invalid checkout timestamp.');
      }

      if (checkOutDate.getTime() < record.checkIn.getTime()) {
        throw new ApiError(400, 'Invalid checkout time: Checkout cannot be earlier than check-in time.');
      }

      // HR Operational Policies
      const hrSetting = ctx.hospitalId ? await HRSetting.findOne({ hospital: ctx.hospitalId }).lean() : null;
      const timezone = ctx.hospitalSetting?.timezone || 'UTC';
      const metrics = computeAttendanceMetrics({
        checkIn: record.checkIn,
        checkOut: checkOutDate,
        totalBreakMinutes: record.totalBreakMinutes || 0,
        shiftStartTime: record.shiftStartTime,
        shiftEndTime: record.shiftEndTime,
        workDateStr: record.dateStr,
        timezone,
        lateGraceMinutes: hrSetting?.lateGracePeriodMinutes ?? 15,
        workHoursPerDay: hrSetting?.workHoursPerDay ?? 8,
        halfDayCutoffHours: hrSetting?.halfDayCutoffHours ?? 4,
      });

      const workingHours = metrics.workingHours;
      const earlyDepartureMinutes = metrics.earlyDepartureMinutes;
      const overtimeHours = metrics.overtimeHours;
      const finalStatus = metrics.status;

      record.checkOut = checkOutDate;
      record.workingHours = workingHours;
      record.earlyDepartureMinutes = earlyDepartureMinutes;
      record.overtimeHours = overtimeHours;
      record.status = finalStatus;
      record.checkOutSource = checkOutSource;
      record.checkOutIp = req.ip || checkOutIp || '';
      record.lastUpdatedBy = req.user?._id;
      if (notes.trim()) {
        record.notes = record.notes ? `${record.notes}; ${notes.trim()}` : notes.trim();
      }

      await record.save();
      await record.populate('employee', 'firstName lastName email department designation employeeId');

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'system@hospital.org',
        action: 'ATTENDANCE_CHECK_OUT',
        module: 'attendance',
        resourceId: record._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: record.employee?.employeeId,
          checkOut: checkOutDate,
          workingHours,
          earlyDepartureMinutes,
          status: finalStatus,
        },
      });

      return ApiResponse.success(res, 'Check-out recorded successfully', record);
    } catch (err) {
      logger.error('HR checkOutAttendance error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/break
   * Start or end an employee break with duration accounting
   */
  async recordAttendanceBreak(req, res, next) {
    try {
      const {
        attendanceId,
        employeeId,
        action, // 'start' | 'end'
        breakTime,
        reason = 'Standard meal/rest break',
      } = req.body;

      if (!['start', 'end'].includes(action)) {
        throw new ApiError(400, "Invalid break action. Must be 'start' or 'end'.");
      }

      const ctx = await this._resolveContext(req);
      const callerRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toString().toUpperCase();
      if (callerRole === 'PATIENT') {
        throw new ApiError(403, 'Access denied: Patient accounts cannot access staff attendance.');
      }

      let targetEmpId = req.user?._id;

      if (employeeId && employeeId !== req.user?._id?.toString()) {
        if (!ctx.isHR) throw new ApiError(403, 'Access denied.');
        targetEmpId = employeeId;
      }

      let record = null;
      if (attendanceId) {
        record = await Attendance.findById(attendanceId);
      } else {
        record = await Attendance.findOne({
          employee: targetEmpId,
          checkIn: { $ne: null },
          checkOut: null,
        }).sort({ checkIn: -1 });
      }

      if (!record || !record.checkIn) {
        throw new ApiError(400, 'No active check-in found to record break for.');
      }

      if (!ctx.isHR && record.employee?.toString() !== req.user?._id?.toString()) {
        throw new ApiError(403, 'Access denied: You can only record breaks for your own attendance.');
      }

      if (!ctx.isSuperAdmin && ctx.hospitalId && record.hospital?.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Access denied: Attendance record belongs to a different hospital.');
      }

      const eventTime = breakTime ? new Date(breakTime) : new Date();

      if (action === 'start') {
        const ongoing = (record.breaks || []).find((b) => !b.endTime);
        if (ongoing) {
          throw new ApiError(400, 'An active break is already in progress. End the existing break before starting a new one.');
        }
        if (!record.breaks) record.breaks = [];
        record.breaks.push({
          startTime: eventTime,
          endTime: null,
          durationMinutes: 0,
          reason: reason.trim(),
        });
      } else if (action === 'end') {
        const ongoing = (record.breaks || []).find((b) => !b.endTime);
        if (!ongoing) {
          throw new ApiError(400, 'No active break in progress to end.');
        }
        ongoing.endTime = eventTime;
        const duration = Math.max(0, Math.round((eventTime.getTime() - ongoing.startTime.getTime()) / 60000));
        ongoing.durationMinutes = duration;
        record.totalBreakMinutes = (record.breaks || []).reduce((sum, b) => sum + (b.durationMinutes || 0), 0);

        // Recalculate net working hours if checkout has already been stamped
        if (record.checkOut) {
          const gross = Math.max(0, Math.round((record.checkOut.getTime() - record.checkIn.getTime()) / 60000));
          const net = Math.max(0, gross - record.totalBreakMinutes);
          record.workingHours = parseFloat((net / 60).toFixed(2));
        }
      }

      record.lastUpdatedBy = req.user?._id;
      await record.save();

      return ApiResponse.success(res, `Break ${action} recorded successfully`, record);
    } catch (err) {
      logger.error('HR recordAttendanceBreak error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/correction-request
   * Submit an attendance correction request for supervisor/HR review
   */
  async requestAttendanceCorrection(req, res, next) {
    try {
      const {
        attendanceId,
        requestedCheckIn,
        requestedCheckOut,
        requestedStatus,
        reason,
      } = req.body;

      if (!attendanceId) {
        throw new ApiError(400, 'Attendance record ID is required.');
      }
      if (!reason || reason.trim().length < 5) {
        throw new ApiError(400, 'A detailed reason (at least 5 characters) is required for attendance correction.');
      }

      const ctx = await this._resolveContext(req);
      const record = await Attendance.findById(attendanceId);
      if (!record) {
        throw new ApiError(404, 'Attendance record not found.');
      }

      // Regular employee can only submit corrections for their own records
      if (!ctx.isHR && record.employee.toString() !== req.user?._id?.toString()) {
        throw new ApiError(403, 'Access denied: You can only request corrections for your own attendance.');
      }

      if (!ctx.isSuperAdmin && ctx.hospitalId && record.hospital?.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Access denied: Attendance record belongs to a different hospital.');
      }

      if (record.correctionStatus === 'pending') {
        throw new ApiError(400, 'A correction request is already pending review for this record.');
      }

      record.correctionStatus = 'pending';
      record.correctionRequest = {
        requestedCheckIn: requestedCheckIn ? new Date(requestedCheckIn) : null,
        requestedCheckOut: requestedCheckOut ? new Date(requestedCheckOut) : null,
        requestedStatus: requestedStatus || record.status,
        reason: reason.trim(),
        requestedBy: req.user?._id,
        requestedAt: new Date(),
        reviewedBy: null,
        reviewedAt: null,
        reviewerRemarks: '',
      };
      record.lastUpdatedBy = req.user?._id;

      await record.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'system@hospital.org',
        action: 'ATTENDANCE_CORRECTION_REQUESTED',
        module: 'attendance',
        resourceId: record._id.toString(),
        status: 'SUCCESS',
        details: {
          attendanceId: record._id,
          reason,
          requestedStatus,
        },
      });

      return ApiResponse.success(res, 'Attendance correction request submitted for review', record);
    } catch (err) {
      logger.error('HR requestAttendanceCorrection error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/corrections/:id/review
   * Review and Approve or Reject attendance correction request with anti-self-approval rule
   */
  async reviewAttendanceCorrection(req, res, next) {
    try {
      const { id } = req.params;
      const { action, reviewerRemarks = '' } = req.body;

      if (!['approve', 'reject'].includes(action)) {
        throw new ApiError(400, "Action must be either 'approve' or 'reject'.");
      }

      const ctx = await this._resolveContext(req);
      if (!ctx.isHR) {
        throw new ApiError(403, 'Unauthorized: Only HR staff and administrators can review attendance corrections.');
      }

      const record = await Attendance.findById(id);
      if (!record) {
        throw new ApiError(404, 'Attendance record not found.');
      }

      if (record.correctionStatus !== 'pending') {
        throw new ApiError(400, 'No pending correction request found on this record.');
      }

      // Mandatory Anti-Self-Approval Enforcement
      if (
        record.correctionRequest?.requestedBy &&
        record.correctionRequest.requestedBy.toString() === req.user?._id?.toString()
      ) {
        throw new ApiError(
          403,
          'Anti-self-approval rule violation: You cannot approve or review your own attendance correction request. Another HR manager or administrator must review it.'
        );
      }

      if (action === 'approve') {
        // Preserve original values into audit history before modifying
        const prevValues = {
          previousCheckIn: record.checkIn,
          previousCheckOut: record.checkOut,
          previousStatus: record.status,
          previousWorkingHours: record.workingHours,
          correctedCheckIn: record.correctionRequest.requestedCheckIn || record.checkIn,
          correctedCheckOut: record.correctionRequest.requestedCheckOut || record.checkOut,
          correctedStatus: record.correctionRequest.requestedStatus || record.status,
          correctedWorkingHours: record.workingHours,
          reason: record.correctionRequest.reason,
          changedBy: req.user?._id,
          changedAt: new Date(),
        };

        // Apply corrected values
        if (record.correctionRequest.requestedCheckIn) {
          record.checkIn = record.correctionRequest.requestedCheckIn;
        }
        if (record.correctionRequest.requestedCheckOut) {
          record.checkOut = record.correctionRequest.requestedCheckOut;
        }
        if (record.correctionRequest.requestedStatus) {
          record.status = record.correctionRequest.requestedStatus;
        }

        // Recalculate duration & late/early minutes
        if (record.checkIn && record.checkOut) {
          const gross = Math.max(0, Math.round((record.checkOut.getTime() - record.checkIn.getTime()) / 60000));
          const net = Math.max(0, gross - (record.totalBreakMinutes || 0));
          record.workingHours = parseFloat((net / 60).toFixed(2));
          prevValues.correctedWorkingHours = record.workingHours;
        }

        if (!record.correctionHistory) record.correctionHistory = [];
        record.correctionHistory.push(prevValues);

        record.correctionStatus = 'approved';
        record.correctionRequest.reviewedBy = req.user?._id;
        record.correctionRequest.reviewedAt = new Date();
        record.correctionRequest.reviewerRemarks = reviewerRemarks.trim() || 'Approved';
      } else {
        if (!reviewerRemarks || reviewerRemarks.trim().length < 3) {
          throw new ApiError(400, 'Rejection remarks (at least 3 characters) are required when rejecting a correction.');
        }
        record.correctionStatus = 'rejected';
        record.correctionRequest.reviewedBy = req.user?._id;
        record.correctionRequest.reviewedAt = new Date();
        record.correctionRequest.reviewerRemarks = reviewerRemarks.trim();
      }

      record.lastUpdatedBy = req.user?._id;
      await record.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'system@hospital.org',
        action: `ATTENDANCE_CORRECTION_${action.toUpperCase()}`,
        module: 'attendance',
        resourceId: record._id.toString(),
        status: 'SUCCESS',
        details: {
          attendanceId: record._id,
          action,
          reviewerRemarks,
        },
      });

      return ApiResponse.success(res, `Correction request ${action}d successfully`, record);
    } catch (err) {
      logger.error('HR reviewAttendanceCorrection error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/attendance/employee/:id
   * Employee attendance history with statistical totals
   */
  async getEmployeeAttendanceHistory(req, res, next) {
    try {
      const { id } = req.params;
      const { startDate, endDate, month, year, status = 'all', page = 1, limit = 50 } = req.query;

      const ctx = await this._resolveContext(req);
      const callerRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toString().toUpperCase();
      if (callerRole === 'PATIENT') {
        throw new ApiError(403, 'Access denied: Patient accounts cannot access staff attendance.');
      }

      // Non-HR employees can only view their own records
      if (!ctx.isHR && id !== req.user?._id?.toString()) {
        throw new ApiError(403, "Access denied: Employees cannot view other employees' attendance.");
      }

      const emp = await User.findById(id).select('firstName lastName email department designation employeeId hospitalBranch hospital hospitalId roleName avatar').lean();
      if (!emp || emp.roleName === 'PATIENT') {
        throw new ApiError(404, 'Eligible employee record not found.');
      }

      const empHospitalId = (emp.hospital || emp.hospitalId)?.toString();
      if (!ctx.isSuperAdmin && ctx.hospitalId && empHospitalId && empHospitalId !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Access denied: Employee belongs to a different hospital.');
      }

      const filter = { employee: id };
      if (status && status !== 'all') filter.status = status;

      if (startDate && endDate) {
        filter.dateStr = { $gte: startDate, $lte: endDate };
      } else if (month && year) {
        const m = String(month).padStart(2, '0');
        filter.dateStr = { $regex: new RegExp(`^${year}-${m}`) };
      }

      const p = Math.max(1, parseInt(page, 10));
      const l = Math.min(100, Math.max(1, parseInt(limit, 10)));
      const skip = (p - 1) * l;

      const [records, total] = await Promise.all([
        Attendance.find(filter)
          .populate('shift', 'name startTime endTime code')
          .sort({ dateStr: -1, checkIn: -1 })
          .skip(skip)
          .limit(l)
          .lean(),
        Attendance.countDocuments(filter),
      ]);

      // Calculate aggregate stats for the queried period
      const allPeriodRecords = await Attendance.find(filter).lean();
      let presentDays = 0;
      let lateDays = 0;
      let halfDays = 0;
      let absentDays = 0;
      let leaveDays = 0;
      let totalWorkingHours = 0;
      let totalOvertimeHours = 0;

      for (const rec of allPeriodRecords) {
        if (['present', 'late', 'half_day', 'checked_in'].includes(rec.status) || rec.checkIn) {
          presentDays++;
          if (rec.status === 'late') lateDays++;
          if (rec.status === 'half_day') halfDays++;
        } else if (rec.status === 'absent') {
          absentDays++;
        } else if (rec.status === 'on_leave') {
          leaveDays++;
        }

        if (rec.workingHours) totalWorkingHours += rec.workingHours;
        if (rec.overtimeHours) totalOvertimeHours += rec.overtimeHours;
      }

      const totalDays = allPeriodRecords.length;
      const attendancePercentage = totalDays > 0 ? parseFloat(((presentDays / totalDays) * 100).toFixed(1)) : 0;

      const timezone = ctx.hospitalSetting?.timezone || 'UTC';
      return ApiResponse.success(res, 'Employee attendance history retrieved', {
        employee: emp,
        timezone,
        todayDateStr: getDateStrInTimezone(new Date(), timezone),
        stats: {
          totalDays,
          presentDays,
          lateDays,
          halfDays,
          absentDays,
          leaveDays,
          totalWorkingHours: parseFloat(totalWorkingHours.toFixed(2)),
          totalOvertimeHours: parseFloat(totalOvertimeHours.toFixed(2)),
          attendancePercentage,
        },
        records,
        pagination: {
          total,
          page: p,
          limit: l,
          totalPages: Math.ceil(total / l) || 1,
        },
      });
    } catch (err) {
      logger.error('HR getEmployeeAttendanceHistory error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/attendance/analytics
   * Attendance trends, department/shift distribution, and actionable alerts
   */
  async getAttendanceAnalytics(req, res, next) {
    try {
      const { days = 7, branch = 'all', department = 'all' } = req.query;
      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const numDays = Math.min(31, Math.max(1, parseInt(days, 10)));
      const trends = [];
      const today = new Date();

      for (let i = numDays - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(today.getDate() - i);
        const dStr = d.toISOString().split('T')[0];

        const f = { dateStr: dStr };
        if (hospitalId) f.hospital = hospitalId;
        if (branch && branch !== 'all') f.hospitalBranch = branch;
        if (department && department !== 'all') f.department = new RegExp(`^${department.trim()}$`, 'i');

        const dayRecords = await Attendance.find(f).select('status checkIn lateMinutes').lean();
        let present = 0;
        let absent = 0;
        let late = 0;
        let onLeave = 0;

        for (const r of dayRecords) {
          if (['present', 'late', 'half_day', 'checked_in'].includes(r.status) || r.checkIn) {
            present++;
            if (r.status === 'late' || r.lateMinutes > 0) late++;
          } else if (r.status === 'absent') {
            absent++;
          } else if (r.status === 'on_leave') {
            onLeave++;
          }
        }

        trends.push({
          dateStr: dStr,
          present,
          absent,
          late,
          onLeave,
          total: dayRecords.length,
        });
      }

      // Department breakdown for today
      const todayStr = today.toISOString().split('T')[0];
      const deptAgg = await Attendance.aggregate([
        { $match: { dateStr: todayStr, ...(hospitalId ? { hospital: hospitalId } : {}) } },
        {
          $group: {
            _id: '$department',
            total: { $sum: 1 },
            present: {
              $sum: {
                $cond: [{ $in: ['$status', ['present', 'late', 'half_day', 'checked_in']] }, 1, 0],
              },
            },
            late: {
              $sum: {
                $cond: [{ $or: [{ $eq: ['$status', 'late'] }, { $gt: ['$lateMinutes', 0] }] }, 1, 0],
              },
            },
            absent: {
              $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] },
            },
          },
        },
        { $sort: { total: -1 } },
      ]);

      // Shift breakdown for today
      const shiftAgg = await Attendance.aggregate([
        { $match: { dateStr: todayStr, ...(hospitalId ? { hospital: hospitalId } : {}) } },
        {
          $group: {
            _id: '$shiftName',
            total: { $sum: 1 },
            present: {
              $sum: {
                $cond: [{ $in: ['$status', ['present', 'late', 'half_day', 'checked_in']] }, 1, 0],
              },
            },
          },
        },
      ]);

      // Actionable Alerts
      const alerts = [];
      const pendingCorrections = await Attendance.countDocuments({
        ...(hospitalId ? { hospital: hospitalId } : {}),
        correctionStatus: 'pending',
      });
      if (pendingCorrections > 0) {
        alerts.push({
          type: 'warning',
          title: 'Pending Attendance Corrections',
          message: `${pendingCorrections} attendance correction request(s) are awaiting review.`,
          count: pendingCorrections,
          action: 'view_corrections',
        });
      }

      // Repeated Late Arrivals alert
      const monthStartStr = `${todayStr.slice(0, 7)}-01`;
      const lateRepeats = await Attendance.aggregate([
        {
          $match: {
            dateStr: { $gte: monthStartStr },
            lateMinutes: { $gt: 0 },
            ...(hospitalId ? { hospital: hospitalId } : {}),
          },
        },
        { $group: { _id: '$employee', lateCount: { $sum: 1 } } },
        { $match: { lateCount: { $gte: 3 } } },
      ]);

      if (lateRepeats.length > 0) {
        alerts.push({
          type: 'info',
          title: 'Repeated Late Arrivals',
          message: `${lateRepeats.length} employee(s) have been late 3 or more times this month.`,
          count: lateRepeats.length,
          action: 'view_late_report',
        });
      }

      return ApiResponse.success(res, 'Attendance analytics retrieved', {
        trends,
        departmentBreakdown: deptAgg,
        shiftBreakdown: shiftAgg,
        alerts,
      });
    } catch (err) {
      logger.error('HR getAttendanceAnalytics error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/attendance/export
   * Export attendance records as a downloadable CSV report
   */
  async exportAttendance(req, res, next) {
    try {
      const {
        date: requestedDate,
        startDate,
        endDate,
        department = 'all',
        status = 'all',
        branch = 'all',
      } = req.query;

      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const filter = {};
      if (hospitalId) filter.hospital = hospitalId;
      if (branch && branch !== 'all') filter.hospitalBranch = branch;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (status && status !== 'all') filter.status = status;

      if (startDate && endDate) {
        filter.dateStr = { $gte: startDate, $lte: endDate };
      } else if (requestedDate) {
        filter.dateStr = requestedDate;
      } else {
        const timezone = ctx.hospitalSetting?.timezone || 'UTC';
        filter.dateStr = getDateStrInTimezone(new Date(), timezone);
      }

      const records = await Attendance.find(filter)
        .populate('employee', 'firstName lastName email department designation employeeId hospitalBranch')
        .sort({ dateStr: -1, checkIn: -1 })
        .limit(2000)
        .lean();

      const headers = [
        'Date',
        'Employee ID',
        'Employee Name',
        'Email',
        'Department',
        'Designation',
        'Branch',
        'Shift',
        'Check-In',
        'Check-Out',
        'Working Hours',
        'Late (Mins)',
        'Early Departure (Mins)',
        'Break (Mins)',
        'Overtime (Hours)',
        'Status',
        'Correction Status',
      ];

      const escapeCsv = (val) => {
        if (val === null || val === undefined) return '""';
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      };

      const rows = records.map((r) => [
        escapeCsv(r.dateStr),
        escapeCsv(r.employee?.employeeId || 'N/A'),
        escapeCsv(`${r.employee?.firstName || ''} ${r.employee?.lastName || ''}`.trim() || 'Unknown'),
        escapeCsv(r.employee?.email || ''),
        escapeCsv(r.department || ''),
        escapeCsv(r.employee?.designation || ''),
        escapeCsv(r.hospitalBranch || ''),
        escapeCsv(r.shiftName || 'General Shift'),
        escapeCsv(r.checkIn ? new Date(r.checkIn).toLocaleTimeString() : 'N/A'),
        escapeCsv(r.checkOut ? new Date(r.checkOut).toLocaleTimeString() : 'N/A'),
        escapeCsv(r.workingHours ?? 0),
        escapeCsv(r.lateMinutes ?? 0),
        escapeCsv(r.earlyDepartureMinutes ?? 0),
        escapeCsv(r.totalBreakMinutes ?? 0),
        escapeCsv(r.overtimeHours ?? 0),
        escapeCsv(r.status || 'not_checked_in'),
        escapeCsv(r.correctionStatus || 'none'),
      ]);

      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="attendance_report_${Date.now()}.csv"`);
      return res.status(200).send(csvContent);
    } catch (err) {
      logger.error('HR exportAttendance error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/hr/attendance/:id
   * Direct administrative update of attendance record with audit trail
   */
  async updateAttendance(req, res, next) {
    try {
      const { id } = req.params;
      const {
        checkIn,
        checkOut,
        status,
        shiftId,
        notes = '',
        reason = 'Administrative adjustment',
      } = req.body;

      const ctx = await this._resolveContext(req);
      if (!ctx.isHR) {
        throw new ApiError(403, 'Unauthorized: Only HR staff and administrators can directly modify attendance records.');
      }

      const record = await Attendance.findById(id);
      if (!record) {
        throw new ApiError(404, 'Attendance record not found.');
      }

      if (!ctx.isSuperAdmin && ctx.hospitalId && record.hospital?.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Access denied: Attendance record belongs to a different hospital.');
      }

      const nextCheckIn = checkIn !== undefined ? (checkIn ? new Date(checkIn) : null) : record.checkIn;
      const nextCheckOut = checkOut !== undefined ? (checkOut ? new Date(checkOut) : null) : record.checkOut;

      if (nextCheckIn && nextCheckOut && nextCheckOut.getTime() < nextCheckIn.getTime()) {
        throw new ApiError(400, 'Invalid checkout time: Checkout cannot be earlier than check-in time.');
      }

      // Preserve previous values in correction history
      const prev = {
        previousCheckIn: record.checkIn,
        previousCheckOut: record.checkOut,
        previousStatus: record.status,
        previousWorkingHours: record.workingHours,
        correctedCheckIn: nextCheckIn,
        correctedCheckOut: nextCheckOut,
        correctedStatus: status || record.status,
        correctedWorkingHours: record.workingHours,
        reason: reason.trim(),
        changedBy: req.user?._id,
        changedAt: new Date(),
      };

      record.checkIn = nextCheckIn;
      record.checkOut = nextCheckOut;
      if (status) record.status = status;
      if (notes) record.notes = notes.trim();

      if (shiftId) {
        const sDoc = await Shift.findById(shiftId);
        if (sDoc) {
          record.shift = sDoc._id;
          record.shiftName = sDoc.name;
          record.shiftStartTime = sDoc.startTime;
          record.shiftEndTime = sDoc.endTime;
        }
      }

      const hrSetting = ctx.hospitalId ? await HRSetting.findOne({ hospital: ctx.hospitalId }).lean() : null;
      const timezone = ctx.hospitalSetting?.timezone || 'UTC';
      const metrics = computeAttendanceMetrics({
        checkIn: record.checkIn,
        checkOut: record.checkOut,
        totalBreakMinutes: record.totalBreakMinutes || 0,
        shiftStartTime: record.shiftStartTime,
        shiftEndTime: record.shiftEndTime,
        workDateStr: record.dateStr,
        timezone,
        lateGraceMinutes: hrSetting?.lateGracePeriodMinutes ?? 15,
        workHoursPerDay: hrSetting?.workHoursPerDay ?? 8,
        halfDayCutoffHours: hrSetting?.halfDayCutoffHours ?? 4,
        requestedStatus: status || record.status,
      });

      record.lateMinutes = metrics.lateMinutes;
      record.earlyDepartureMinutes = metrics.earlyDepartureMinutes;
      record.workingHours = metrics.workingHours;
      record.overtimeHours = metrics.overtimeHours;
      record.isOvernight = metrics.isOvernight;
      record.shiftEndDateStr = metrics.shiftEndDateStr;
      prev.correctedWorkingHours = record.workingHours;

      if (!record.correctionHistory) record.correctionHistory = [];
      record.correctionHistory.push(prev);
      record.lastUpdatedBy = req.user?._id;

      await record.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'system@hospital.org',
        action: 'ATTENDANCE_ADMIN_UPDATE',
        module: 'attendance',
        resourceId: record._id.toString(),
        status: 'SUCCESS',
        details: {
          attendanceId: record._id,
          reason,
          newStatus: record.status,
        },
      });

      return ApiResponse.success(res, 'Attendance record updated successfully', record);
    } catch (err) {
      logger.error('HR updateAttendance error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/attendance/record
   * Backward-compatible manual attendance recording endpoint
   */
  async recordAttendance(req, res, next) {
    try {
      const {
        employeeId,
        date: reqDate,
        checkInTime,
        checkOutTime,
        status = 'present',
        shiftId,
        notes = '',
      } = req.body;

      if (!employeeId) {
        throw new ApiError(400, 'Employee ID is required.');
      }

      const ctx = await this._resolveContext(req);
      if (!ctx.isHR) {
        throw new ApiError(403, 'Unauthorized: Only HR staff and administrators can record attendance.');
      }

      const emp = await User.findById(employeeId);
      if (!emp || !emp.isActive || emp.status === 'inactive' || emp.roleName === 'PATIENT') {
        throw new ApiError(404, 'Active eligible employee not found.');
      }

      const empHospitalId = (emp.hospital || emp.hospitalId)?.toString();
      if (!ctx.isSuperAdmin && ctx.hospitalId && empHospitalId && empHospitalId !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Access denied: Employee belongs to a different hospital.');
      }

      const timezone = ctx.hospitalSetting?.timezone || 'UTC';
      const dateStr = reqDate || getDateStrInTimezone(new Date(), timezone);
      const dateObj = new Date(`${dateStr}T00:00:00.000Z`);

      let shiftDoc = null;
      if (shiftId) {
        shiftDoc = await Shift.findById(shiftId);
      } else {
        shiftDoc = await Shift.findOne({ assignedEmployees: emp._id, isActive: { $ne: false } });
      }

      // Prevent accidental duplicate attendance record for the same employee, date & shift
      const existing = await Attendance.findOne({
        employee: emp._id,
        dateStr,
        shift: shiftDoc?._id || null,
      });
      if (existing) {
        throw new ApiError(409, `Duplicate attendance prevented: A record already exists for this staff member on ${dateStr}. Use update/correction instead.`);
      }

      if (shiftDoc?._id) {
        const nullShiftNonPunch = await Attendance.findOne({
          employee: emp._id,
          dateStr,
          shift: null,
          status: { $in: ['absent', 'on_leave', 'holiday', 'weekly_off'] },
        });
        if (nullShiftNonPunch) {
          throw new ApiError(
            409,
            `Attendance conflict: A ${nullShiftNonPunch.status} record already exists for ${dateStr}. Use administrative update so correction history is preserved.`
          );
        }
      }

      const hrSetting = ctx.hospitalId ? await HRSetting.findOne({ hospital: ctx.hospitalId }).lean() : null;
      const matchingHoliday = findMatchingHoliday(ctx.hospitalSetting, dateStr, emp.hospitalBranch);
      const weeklyOff = isWeeklyOffDay(hrSetting, dateStr);

      let effectiveStatus = status;
      if (!req.body.status && matchingHoliday) effectiveStatus = 'holiday';
      else if (!req.body.status && weeklyOff) effectiveStatus = 'weekly_off';

      const isNonPunch = NON_PUNCH_STATUSES.has(effectiveStatus);
      const checkInDate = checkInTime ? new Date(checkInTime) : (isNonPunch ? null : new Date());
      const checkOutDate = checkOutTime ? new Date(checkOutTime) : null;

      const shiftStartStr = shiftDoc?.startTime || '09:00 AM';
      const shiftEndStr = shiftDoc?.endTime || '05:00 PM';

      let metrics;
      try {
        metrics = computeAttendanceMetrics({
          checkIn: checkInDate,
          checkOut: checkOutDate,
          shiftStartTime: shiftStartStr,
          shiftEndTime: shiftEndStr,
          workDateStr: dateStr,
          timezone,
          lateGraceMinutes: hrSetting?.lateGracePeriodMinutes ?? 15,
          workHoursPerDay: hrSetting?.workHoursPerDay ?? 8,
          halfDayCutoffHours: hrSetting?.halfDayCutoffHours ?? 4,
          requestedStatus: effectiveStatus,
        });
      } catch (calcErr) {
        throw new ApiError(calcErr.statusCode || 400, calcErr.message);
      }

      const record = await Attendance.create({
        employee: emp._id,
        hospital: ctx.hospitalId || emp.hospital,
        hospitalBranch: emp.hospitalBranch || 'MAIN-01',
        department: emp.department || 'General Medicine',
        date: dateObj,
        dateStr,
        shift: shiftDoc?._id || null,
        shiftName: shiftDoc?.name || 'General Shift',
        shiftStartTime: shiftStartStr,
        shiftEndTime: shiftEndStr,
        checkIn: checkInDate,
        checkOut: checkOutDate,
        status: metrics.status,
        lateMinutes: metrics.lateMinutes,
        earlyDepartureMinutes: metrics.earlyDepartureMinutes,
        workingHours: metrics.workingHours,
        overtimeHours: metrics.overtimeHours,
        isOvernight: metrics.isOvernight,
        shiftEndDateStr: metrics.shiftEndDateStr,
        notes: notes.trim(),
        recordedBy: req.user?._id,
        lastUpdatedBy: req.user?._id,
      });

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'system@hospital.org',
        action: 'ATTENDANCE_MANUAL_RECORD',
        module: 'attendance',
        resourceId: record._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: emp.employeeId,
          dateStr,
          status: record.status,
          workingHours: record.workingHours,
        },
      });

      await record.populate('employee', 'firstName lastName email department designation employeeId');
      return ApiResponse.success(res, 'Attendance recorded successfully', record);
    } catch (err) {
      logger.error('HR recordAttendance error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/shifts
   * Hospital Shift Roster & Department Coverage
   */
  async getShifts(req, res, next) {
    try {
      const { branch = 'all', department = 'all' } = req.query;
      const ctx = await this._resolveContext(req);

      const filter = { isActive: true };
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') filter.hospitalBranch = branch;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');

      let shifts = await Shift.find(filter)
        .populate('assignedEmployees', 'firstName lastName email department designation employeeId')
        .sort({ startTime: 1 })
        .lean();

      // If no shifts yet configured for hospital, auto-seed standard institutional shifts
      if (shifts.length === 0 && ctx.hospitalId) {
        const standardShifts = [
          {
            shiftId: 'SFT-GEN-01',
            name: 'General Day Shift',
            code: 'DAY-GEN',
            hospital: ctx.hospitalId,
            department: 'General Medicine',
            startTime: '08:00 AM',
            endTime: '04:00 PM',
            requiredStaffCount: 8,
            color: '#0891b2',
            description: 'Standard hospital daytime clinical and administrative operations.',
          },
          {
            shiftId: 'SFT-EVE-02',
            name: 'Evening Clinical Shift',
            code: 'EVE-CLN',
            hospital: ctx.hospitalId,
            department: 'Emergency Medicine',
            startTime: '04:00 PM',
            endTime: '12:00 AM',
            requiredStaffCount: 6,
            color: '#f59e0b',
            description: 'Evening outpatient, inpatient ward monitoring, and emergency triage.',
          },
          {
            shiftId: 'SFT-NGT-03',
            name: 'Night Emergency Shift',
            code: 'NGT-EMR',
            hospital: ctx.hospitalId,
            department: 'Emergency Medicine',
            startTime: '12:00 AM',
            endTime: '08:00 AM',
            requiredStaffCount: 5,
            color: '#6366f1',
            description: 'Overnight critical care, acute resuscitation, and inpatient safety coverage.',
          },
        ];

        for (const s of standardShifts) {
          await Shift.findOneAndUpdate(
            { hospital: ctx.hospitalId, code: s.code },
            { $setOnInsert: s },
            { upsert: true }
          );
        }

        shifts = await Shift.find(filter)
          .populate('assignedEmployees', 'firstName lastName email department designation employeeId')
          .sort({ startTime: 1 })
          .lean();
      }

      return ApiResponse.success(res, 'Hospital shifts retrieved', shifts);
    } catch (err) {
      logger.error('HR getShifts error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/shifts
   * Create New Shift
   */
  async createShift(req, res, next) {
    try {
      const {
        name,
        code,
        department = 'General Medicine',
        startTime,
        endTime,
        requiredStaffCount = 5,
        assignedEmployees = [],
        category,
        gracePeriodMinutes = 15,
        breakDurationMinutes = 30,
        expectedHours = 8,
        color = '#0891b2',
        description = '',
      } = req.body;

      if (!name || !code || !startTime || !endTime) {
        throw new ApiError(400, 'Shift name, code, start time, and end time are required.');
      }

      if (!validateTimeFormat(startTime) || !validateTimeFormat(endTime)) {
        throw new ApiError(400, 'Invalid time format. Use HH:MM AM/PM or HH:MM 24-hr format.');
      }

      const parsedTimes = parseShiftTimes(startTime, endTime);
      if (parsedTimes.durationHours <= 0) {
        throw new ApiError(400, 'Shift duration must be greater than zero.');
      }

      const ctx = await this._resolveContext(req);
      if (!ctx.hospitalId) {
        throw new ApiError(400, 'Hospital facility context could not be determined.');
      }

      const shiftId = `SFT-${Date.now().toString().slice(-6)}`;
      const cleanCode = code.trim().toUpperCase();

      const existing = await Shift.findOne({ hospital: ctx.hospitalId, code: cleanCode });
      if (existing) {
        throw new ApiError(400, `A shift with code '${cleanCode}' already exists.`);
      }

      const resolvedCategory = category && category !== 'general' ? category : deriveShiftCategory(startTime);

      const shift = await Shift.create({
        shiftId,
        name: name.trim(),
        code: cleanCode,
        hospital: ctx.hospitalId,
        hospitalBranch: req.body.hospitalBranch || ctx.userBranch,
        department: department.trim(),
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        category: resolvedCategory,
        gracePeriodMinutes: Number(gracePeriodMinutes) || 15,
        breakDurationMinutes: Number(breakDurationMinutes) || 30,
        expectedHours: Number(expectedHours) || Math.round(parsedTimes.durationHours) || 8,
        isOvernight: parsedTimes.isOvernight,
        requiredStaffCount: Number(requiredStaffCount) || 5,
        assignedEmployees,
        color,
        description: description.trim(),
      });

      return ApiResponse.created(res, 'Shift created successfully', shift);
    } catch (err) {
      logger.error('HR createShift error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/hr/shifts/:id
   * Update Shift
   */
  async updateShift(req, res, next) {
    try {
      const { id } = req.params;
      const ctx = await this._resolveContext(req);

      const shift = await Shift.findById(id);
      if (!shift) {
        throw new ApiError(404, 'Shift not found.');
      }

      if (ctx.hospitalId && shift.hospital.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized access to another hospital shift.');
      }

      if (req.body.startTime && !validateTimeFormat(req.body.startTime)) {
        throw new ApiError(400, 'Invalid startTime format. Use HH:MM AM/PM or HH:MM.');
      }
      if (req.body.endTime && !validateTimeFormat(req.body.endTime)) {
        throw new ApiError(400, 'Invalid endTime format. Use HH:MM AM/PM or HH:MM.');
      }

      const newStart = req.body.startTime || shift.startTime;
      const newEnd = req.body.endTime || shift.endTime;
      const parsedTimes = parseShiftTimes(newStart, newEnd);
      if (parsedTimes.durationHours <= 0) {
        throw new ApiError(400, 'Shift duration must be greater than zero.');
      }
      shift.isOvernight = parsedTimes.isOvernight;

      if (!req.body.category && req.body.startTime) {
        shift.category = deriveShiftCategory(req.body.startTime);
      }

      const fields = [
        'name',
        'department',
        'startTime',
        'endTime',
        'category',
        'gracePeriodMinutes',
        'breakDurationMinutes',
        'expectedHours',
        'requiredStaffCount',
        'assignedEmployees',
        'color',
        'description',
        'isActive',
      ];
      for (const f of fields) {
        if (req.body[f] !== undefined) {
          shift[f] = req.body[f];
        }
      }

      await shift.save();
      const updated = await Shift.findById(shift._id)
        .populate('assignedEmployees', 'firstName lastName email department designation employeeId')
        .lean();

      return ApiResponse.success(res, 'Shift updated successfully', updated);
    } catch (err) {
      logger.error('HR updateShift error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/rosters/summary
   * Real-Time Shift Roster Summary Metrics
   */
  async getRosterSummary(req, res, next) {
    try {
      const {
        startDateStr,
        endDateStr,
        department = 'all',
        branch = 'all',
      } = req.query;

      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const today = new Date().toISOString().split('T')[0];
      const start = startDateStr || today;
      let end = endDateStr;
      if (!end) {
        const d = new Date();
        d.setDate(d.getDate() + 6);
        end = d.toISOString().split('T')[0];
      }

      const matchQuery = {
        dateStr: { $gte: start, $lte: end },
        status: { $nin: ['cancelled'] },
      };
      if (hospitalId) matchQuery.hospital = hospitalId;
      if (branch && branch !== 'all') matchQuery.hospitalBranch = branch;
      if (department && department !== 'all') matchQuery.department = new RegExp(`^${department.trim()}$`, 'i');

      const assignments = await ShiftAssignment.find(matchQuery).lean();

      const scheduledEmployeeIds = new Set();
      let morningAssignments = 0;
      let eveningAssignments = 0;
      let nightAssignments = 0;
      let conflictCount = 0;

      assignments.forEach((a) => {
        if (a.employee) scheduledEmployeeIds.add(a.employee.toString());
        const cat = (a.shiftCategory || '').toLowerCase();
        if (cat === 'morning') morningAssignments++;
        else if (cat === 'evening') eveningAssignments++;
        else if (cat === 'night') nightAssignments++;
        if (a.conflictWarning) conflictCount++;
      });

      const shiftFilter = { isActive: true };
      if (hospitalId) shiftFilter.hospital = hospitalId;
      if (branch && branch !== 'all') shiftFilter.hospitalBranch = branch;
      if (department && department !== 'all') shiftFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const activeShifts = await Shift.find(shiftFilter).lean();
      const totalRequiredDaily = activeShifts.reduce((acc, s) => acc + (s.requiredStaffCount || 5), 0);

      const d1 = new Date(start);
      const d2 = new Date(end);
      const diffDays = Math.max(1, Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1);
      const totalSlotsRequired = totalRequiredDaily * diffDays;
      const unassignedSlots = Math.max(0, totalSlotsRequired - assignments.length);

      const sDate = new Date(start + 'T00:00:00.000Z');
      const eDate = new Date(end + 'T23:59:59.999Z');
      const leaveFilter = {
        status: { $in: ['approved', 'Approved'] },
        startDate: { $lte: eDate },
        endDate: { $gte: sDate },
      };
      if (hospitalId) {
        leaveFilter.$or = [{ hospital: hospitalId }, { hospital: null }, { hospital: { $exists: false } }];
      }
      const approvedLeaves = await Leave.find(leaveFilter).lean();
      const employeesOnLeaveSet = new Set();
      approvedLeaves.forEach((l) => {
        const empId = l.doctor || l.employee;
        if (empId) employeesOnLeaveSet.add(empId.toString());
      });

      const swapFilter = { status: 'pending' };
      if (hospitalId) swapFilter.hospital = hospitalId;
      const pendingSwapRequests = await ShiftSwapRequest.countDocuments(swapFilter);

      const rosterFilter = {};
      if (hospitalId) rosterFilter.hospital = hospitalId;
      if (branch && branch !== 'all') rosterFilter.hospitalBranch = branch;
      if (department && department !== 'all') rosterFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const [publishedRosters, draftRosters] = await Promise.all([
        Roster.countDocuments({ ...rosterFilter, status: 'published' }),
        Roster.countDocuments({ ...rosterFilter, status: 'draft' }),
      ]);

      const coveragePercentage = totalSlotsRequired > 0
        ? Math.min(100, Math.round((assignments.length / totalSlotsRequired) * 100))
        : 100;

      const summary = {
        totalScheduledEmployees: scheduledEmployeeIds.size,
        totalShiftAssignments: assignments.length,
        morningShiftAssignments: morningAssignments,
        eveningShiftAssignments: eveningAssignments,
        nightShiftAssignments: nightAssignments,
        unassignedShiftSlots: unassignedSlots,
        employeesOnLeave: employeesOnLeaveSet.size,
        pendingShiftChangeRequests: pendingSwapRequests,
        publishedRosters,
        draftRosters,
        schedulingConflicts: conflictCount,
        coveragePercentage,
        period: {
          startDateStr: start,
          endDateStr: end,
          days: diffDays,
        },
      };

      return ApiResponse.success(res, 'Roster summary metrics calculated', summary);
    } catch (err) {
      logger.error('HR getRosterSummary error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/rosters
   * List Roster Periods
   */
  async getRosters(req, res, next) {
    try {
      const {
        status = 'all',
        department = 'all',
        branch = 'all',
        periodType = 'all',
        page = 1,
        limit = 50,
      } = req.query;

      const ctx = await this._resolveContext(req);
      const filter = {};
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') filter.hospitalBranch = branch;
      if (status && status !== 'all') filter.status = status;
      if (periodType && periodType !== 'all') filter.periodType = periodType;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');

      const p = Math.max(1, parseInt(page, 10));
      const l = Math.min(100, Math.max(1, parseInt(limit, 10)));
      const skip = (p - 1) * l;

      const [rosters, total] = await Promise.all([
        Roster.find(filter)
          .populate('createdBy', 'firstName lastName email designation')
          .populate('publishedBy', 'firstName lastName email designation')
          .sort({ startDate: -1 })
          .skip(skip)
          .limit(l)
          .lean(),
        Roster.countDocuments(filter),
      ]);

      return ApiResponse.success(res, 'Rosters retrieved', {
        rosters,
        pagination: { total, page: p, limit: l, totalPages: Math.ceil(total / l) },
      });
    } catch (err) {
      logger.error('HR getRosters error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/rosters/:id
   * Get Roster By Id
   */
  async getRosterById(req, res, next) {
    try {
      const { id } = req.params;
      const ctx = await this._resolveContext(req);

      const roster = await Roster.findById(id)
        .populate('createdBy', 'firstName lastName email designation')
        .populate('publishedBy', 'firstName lastName email designation')
        .populate('revisionHistory.changedBy', 'firstName lastName')
        .lean();

      if (!roster) {
        throw new ApiError(404, 'Roster not found.');
      }

      if (ctx.hospitalId && roster.hospital.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized access to another hospital roster.');
      }

      const assignmentsCount = await ShiftAssignment.countDocuments({
        roster: roster._id,
        status: { $ne: 'cancelled' },
      });

      return ApiResponse.success(res, 'Roster retrieved', { ...roster, assignmentsCount });
    } catch (err) {
      logger.error('HR getRosterById error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/rosters
   * Create Draft Roster
   */
  async createRoster(req, res, next) {
    try {
      const {
        title,
        department = 'All Departments',
        hospitalBranch,
        startDateStr,
        endDateStr,
        periodType = 'weekly',
        notes = '',
      } = req.body;

      if (!title || !startDateStr || !endDateStr) {
        throw new ApiError(400, 'Title, startDateStr, and endDateStr are required.');
      }

      if (startDateStr > endDateStr) {
        throw new ApiError(400, 'Start date cannot be after end date.');
      }

      const ctx = await this._resolveContext(req);
      if (!ctx.hospitalId) {
        throw new ApiError(400, 'Hospital facility context could not be determined.');
      }

      const rosterId = `RST-${Date.now().toString().slice(-6)}`;
      const roster = await Roster.create({
        rosterId,
        title: title.trim(),
        hospital: ctx.hospitalId,
        hospitalBranch: hospitalBranch || ctx.userBranch,
        department: department.trim(),
        startDate: new Date(startDateStr + 'T00:00:00.000Z'),
        endDate: new Date(endDateStr + 'T23:59:59.999Z'),
        startDateStr,
        endDateStr,
        periodType,
        status: 'draft',
        createdBy: req.user._id,
        notes: notes.trim(),
        revisionHistory: [
          {
            version: 1,
            changedBy: req.user._id,
            changedAt: new Date(),
            changeSummary: 'Roster initial draft created',
          },
        ],
      });

      return ApiResponse.created(res, 'Roster created successfully', roster);
    } catch (err) {
      logger.error('HR createRoster error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/hr/rosters/:id
   * Update Roster
   */
  async updateRoster(req, res, next) {
    try {
      const { id } = req.params;
      const ctx = await this._resolveContext(req);

      const roster = await Roster.findById(id);
      if (!roster) {
        throw new ApiError(404, 'Roster not found.');
      }

      if (ctx.hospitalId && roster.hospital.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized access to another hospital roster.');
      }

      const fields = ['title', 'department', 'hospitalBranch', 'periodType', 'notes', 'status'];
      for (const f of fields) {
        if (req.body[f] !== undefined) {
          roster[f] = req.body[f];
        }
      }

      if (req.body.startDateStr) {
        roster.startDateStr = req.body.startDateStr;
        roster.startDate = new Date(req.body.startDateStr + 'T00:00:00.000Z');
      }
      if (req.body.endDateStr) {
        roster.endDateStr = req.body.endDateStr;
        roster.endDate = new Date(req.body.endDateStr + 'T23:59:59.999Z');
      }

      roster.revisionHistory.push({
        version: roster.revisionHistory.length + 1,
        changedBy: req.user._id,
        changedAt: new Date(),
        changeSummary: req.body.changeSummary || 'Roster details updated',
      });

      await roster.save();

      return ApiResponse.success(res, 'Roster updated successfully', roster);
    } catch (err) {
      logger.error('HR updateRoster error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/rosters/:id/publish
   * Publish Roster & Notify Scheduled Staff
   */
  async publishRoster(req, res, next) {
    try {
      const { id } = req.params;
      const ctx = await this._resolveContext(req);

      const roster = await Roster.findById(id);
      if (!roster) {
        throw new ApiError(404, 'Roster not found.');
      }

      if (ctx.hospitalId && roster.hospital.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized access to another hospital roster.');
      }

      roster.status = 'published';
      roster.publishedAt = new Date();
      roster.publishedBy = req.user._id;

      roster.revisionHistory.push({
        version: roster.revisionHistory.length + 1,
        changedBy: req.user._id,
        changedAt: new Date(),
        changeSummary: 'Roster published to staff',
      });

      await roster.save();

      const assignmentQuery = {
        hospital: roster.hospital,
        dateStr: { $gte: roster.startDateStr, $lte: roster.endDateStr },
        status: { $ne: 'cancelled' },
      };
      if (roster.department && roster.department !== 'All Departments') {
        assignmentQuery.department = roster.department;
      }

      const assignedEmployees = await ShiftAssignment.distinct('employee', assignmentQuery);

      const notifs = assignedEmployees.map((empId) => ({
        recipient: empId,
        sender: req.user._id,
        title: 'New Shift Roster Published',
        message: `The shift roster "${roster.title}" for ${roster.startDateStr} to ${roster.endDateStr} has been published. Please check your schedule.`,
        type: 'ROSTER_PUBLISHED',
        link: '/hr?tab=shifts',
      }));

      if (notifs.length > 0) {
        await Notification.insertMany(notifs);
      }

      await AuditLog.create({
        action: 'PUBLISH_ROSTER',
        module: 'HR',
        user: req.user._id,
        details: {
          rosterId: roster.rosterId,
          title: roster.title,
          department: roster.department,
          startDateStr: roster.startDateStr,
          endDateStr: roster.endDateStr,
          employeesNotified: assignedEmployees.length,
        },
      });

      const updated = await Roster.findById(roster._id)
        .populate('createdBy', 'firstName lastName')
        .populate('publishedBy', 'firstName lastName')
        .lean();

      return ApiResponse.success(res, 'Roster published successfully and staff notified', updated);
    } catch (err) {
      logger.error('HR publishRoster error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/rosters/:id/archive
   * Archive Roster
   */
  async archiveRoster(req, res, next) {
    try {
      const { id } = req.params;
      const ctx = await this._resolveContext(req);

      const roster = await Roster.findById(id);
      if (!roster) {
        throw new ApiError(404, 'Roster not found.');
      }

      roster.status = 'archived';
      await roster.save();

      return ApiResponse.success(res, 'Roster archived successfully', roster);
    } catch (err) {
      logger.error('HR archiveRoster error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/rosters/assignments
   * Get Shift Assignments (Calendar / List Views)
   */
  async getShiftAssignments(req, res, next) {
    try {
      const {
        startDateStr,
        endDateStr,
        dateStr,
        department = 'all',
        branch = 'all',
        shiftId = 'all',
        shiftCategory = 'all',
        employeeId = 'all',
        status = 'all',
        mySchedule = 'false',
      } = req.query;

      const ctx = await this._resolveContext(req);
      const filter = {};
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') filter.hospitalBranch = branch;

      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      if (!isHrAdmin || mySchedule === 'true') {
        filter.employee = req.user._id;
      } else if (employeeId && employeeId !== 'all') {
        filter.employee = employeeId;
      }

      if (dateStr) {
        filter.dateStr = dateStr;
      } else if (startDateStr && endDateStr) {
        filter.dateStr = { $gte: startDateStr, $lte: endDateStr };
      } else if (startDateStr) {
        filter.dateStr = { $gte: startDateStr };
      }

      if (department && department !== 'all') {
        filter.department = new RegExp(`^${department.trim()}$`, 'i');
      }
      if (shiftId && shiftId !== 'all') {
        filter.shift = shiftId;
      }
      if (shiftCategory && shiftCategory !== 'all') {
        filter.shiftCategory = shiftCategory;
      }
      if (status && status !== 'all') {
        filter.status = status;
      }

      const assignments = await ShiftAssignment.find(filter)
        .populate('employee', 'firstName lastName email department designation employeeId avatar')
        .populate('shift', 'name code category startTime endTime color requiredStaffCount gracePeriodMinutes breakDurationMinutes')
        .populate('assignedBy', 'firstName lastName')
        .sort({ dateStr: 1, shiftStartTime: 1 })
        .lean();

      return ApiResponse.success(res, 'Shift assignments retrieved', assignments);
    } catch (err) {
      logger.error('HR getShiftAssignments error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/rosters/assignments
   * Create Shift Assignment with Conflict Validation
   */
  async createShiftAssignment(req, res, next) {
    try {
      const {
        employeeId,
        shiftId,
        dateStr,
        rosterId,
        remarks = '',
        forceOverride = false,
      } = req.body;

      if (!employeeId || !shiftId || !dateStr) {
        throw new ApiError(400, 'employeeId, shiftId, and dateStr are required.');
      }

      const ctx = await this._resolveContext(req);
      if (!ctx.hospitalId) {
        throw new ApiError(400, 'Hospital facility context could not be determined.');
      }

      const conflictCheck = await checkShiftAssignmentConflicts({
        employeeId,
        shiftId,
        dateStr,
        hospitalId: ctx.hospitalId,
        forceOverride,
      });

      if (conflictCheck.hasConflict) {
        throw new ApiError(conflictCheck.status || 400, conflictCheck.message);
      }

      const { employee, shift, shiftTimes } = conflictCheck;
      const assignmentId = `ASG-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

      const assignment = await ShiftAssignment.create({
        assignmentId,
        roster: rosterId || null,
        hospital: ctx.hospitalId,
        hospitalBranch: req.body.hospitalBranch || employee.branchCode || ctx.userBranch,
        department: shift.department || employee.department || 'General Medicine',
        employee: employee._id,
        shift: shift._id,
        shiftName: shift.name,
        shiftCode: shift.code,
        shiftCategory: shift.category || deriveShiftCategory(shift.startTime),
        shiftStartTime: shift.startTime,
        shiftEndTime: shift.endTime,
        date: new Date(dateStr + 'T00:00:00.000Z'),
        dateStr,
        isOvernight: shiftTimes.isOvernight,
        shiftEndDateStr: shiftTimes.shiftEndDateStr,
        status: 'scheduled',
        conflictWarning: conflictCheck.warning || '',
        assignedBy: req.user._id,
        remarks: remarks.trim(),
      });

      await Shift.findByIdAndUpdate(shift._id, {
        $addToSet: { assignedEmployees: employee._id },
      });

      await AuditLog.create({
        action: 'CREATE_SHIFT_ASSIGNMENT',
        module: 'HR',
        user: req.user._id,
        details: {
          assignmentId,
          employeeId: employee._id,
          employeeName: `${employee.firstName} ${employee.lastName}`,
          shiftName: shift.name,
          dateStr,
        },
      });

      const populated = await ShiftAssignment.findById(assignment._id)
        .populate('employee', 'firstName lastName email department designation employeeId')
        .populate('shift', 'name code category startTime endTime color')
        .lean();

      return ApiResponse.created(res, 'Shift assigned successfully', populated);
    } catch (err) {
      logger.error('HR createShiftAssignment error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/rosters/assignments/bulk
   * Bulk Shift Assignment Across Multiple Employees & Dates
   */
  async bulkShiftAssignment(req, res, next) {
    try {
      const {
        employeeIds = [],
        shiftId,
        dateStrings = [],
        rosterId = null,
        forceOverride = false,
      } = req.body;

      if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
        throw new ApiError(400, 'employeeIds array must contain at least one employee.');
      }
      if (!shiftId) {
        throw new ApiError(400, 'shiftId is required.');
      }
      if (!Array.isArray(dateStrings) || dateStrings.length === 0) {
        throw new ApiError(400, 'dateStrings array must contain at least one date string.');
      }

      const ctx = await this._resolveContext(req);
      const shift = await Shift.findById(shiftId).lean();
      if (!shift) {
        throw new ApiError(404, 'Shift not found.');
      }

      const created = [];
      const skipped = [];

      for (const empId of employeeIds) {
        for (const dStr of dateStrings) {
          const check = await checkShiftAssignmentConflicts({
            employeeId: empId,
            shiftId,
            dateStr: dStr,
            hospitalId: ctx.hospitalId,
            forceOverride,
          });

          if (check.hasConflict) {
            skipped.push({
              employeeId: empId,
              dateStr: dStr,
              reason: check.message,
            });
            continue;
          }

          const { employee, shiftTimes } = check;
          const assignmentId = `ASG-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

          const asg = await ShiftAssignment.create({
            assignmentId,
            roster: rosterId || null,
            hospital: ctx.hospitalId,
            hospitalBranch: employee.branchCode || ctx.userBranch,
            department: shift.department || employee.department || 'General Medicine',
            employee: employee._id,
            shift: shift._id,
            shiftName: shift.name,
            shiftCode: shift.code,
            shiftCategory: shift.category || deriveShiftCategory(shift.startTime),
            shiftStartTime: shift.startTime,
            shiftEndTime: shift.endTime,
            date: new Date(dStr + 'T00:00:00.000Z'),
            dateStr: dStr,
            isOvernight: shiftTimes.isOvernight,
            shiftEndDateStr: shiftTimes.shiftEndDateStr,
            status: 'scheduled',
            conflictWarning: check.warning || '',
            assignedBy: req.user._id,
          });

          created.push(asg);
        }

        await Shift.findByIdAndUpdate(shift._id, {
          $addToSet: { assignedEmployees: empId },
        });
      }

      return ApiResponse.success(res, `Bulk assignment completed: ${created.length} created, ${skipped.length} skipped.`, {
        createdCount: created.length,
        skippedCount: skipped.length,
        assignments: created,
        skipped,
      });
    } catch (err) {
      logger.error('HR bulkShiftAssignment error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/rosters/assignments/recurring
   * Generate Recurring Shift Schedule
   */
  async generateRecurringSchedule(req, res, next) {
    try {
      const {
        employeeIds = [],
        shiftId,
        startDateStr,
        endDateStr,
        daysOfWeek = [],
        rosterId = null,
        forceOverride = false,
      } = req.body;

      if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
        throw new ApiError(400, 'employeeIds array must contain at least one employee.');
      }
      if (!shiftId || !startDateStr || !endDateStr) {
        throw new ApiError(400, 'shiftId, startDateStr, and endDateStr are required.');
      }

      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const targetDays = daysOfWeek.length > 0 ? daysOfWeek : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

      const dateStrings = [];
      const cur = new Date(startDateStr);
      const end = new Date(endDateStr);

      while (cur <= end) {
        const dayName = dayNames[cur.getUTCDay()];
        if (targetDays.includes(dayName)) {
          dateStrings.push(cur.toISOString().split('T')[0]);
        }
        cur.setUTCDate(cur.getUTCDate() + 1);
      }

      req.body.dateStrings = dateStrings;
      return this.bulkShiftAssignment(req, res, next);
    } catch (err) {
      logger.error('HR generateRecurringSchedule error:', err);
      return next(err);
    }
  }

  /**
   * DELETE /api/v1/hr/rosters/assignments/:id
   * Delete / Cancel Shift Assignment
   */
  async deleteShiftAssignment(req, res, next) {
    try {
      const { id } = req.params;
      const ctx = await this._resolveContext(req);

      const assignment = await ShiftAssignment.findById(id);
      if (!assignment) {
        throw new ApiError(404, 'Shift assignment not found.');
      }

      if (ctx.hospitalId && assignment.hospital.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized access to another hospital shift assignment.');
      }

      await ShiftAssignment.findByIdAndDelete(id);

      await AuditLog.create({
        action: 'DELETE_SHIFT_ASSIGNMENT',
        module: 'HR',
        user: req.user._id,
        details: {
          assignmentId: assignment.assignmentId,
          employeeId: assignment.employee,
          dateStr: assignment.dateStr,
          shiftName: assignment.shiftName,
        },
      });

      return ApiResponse.success(res, 'Shift assignment cancelled/deleted successfully');
    } catch (err) {
      logger.error('HR deleteShiftAssignment error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/rosters/swaps
   * Submit Shift Swap / Change Request
   */
  async createShiftSwapRequest(req, res, next) {
    try {
      const {
        sourceAssignmentId,
        requestType = 'swap',
        targetEmployeeId,
        targetAssignmentId,
        requestedShiftId,
        requestedDateStr,
        reason,
      } = req.body;

      if (!sourceAssignmentId || !reason) {
        throw new ApiError(400, 'sourceAssignmentId and reason are required.');
      }

      const ctx = await this._resolveContext(req);
      const sourceAssignment = await ShiftAssignment.findById(sourceAssignmentId);
      if (!sourceAssignment) {
        throw new ApiError(404, 'Source shift assignment not found.');
      }

      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      if (!isHrAdmin && sourceAssignment.employee.toString() !== req.user._id.toString()) {
        throw new ApiError(403, 'You can only request shift changes/swaps for your own assignments.');
      }

      const swapId = `SWP-${Date.now().toString().slice(-6)}`;
      const swapRequest = await ShiftSwapRequest.create({
        swapId,
        hospital: ctx.hospitalId,
        hospitalBranch: sourceAssignment.hospitalBranch || ctx.userBranch,
        requestType,
        requestingEmployee: sourceAssignment.employee,
        targetEmployee: targetEmployeeId || null,
        sourceAssignment: sourceAssignment._id,
        targetAssignment: targetAssignmentId || null,
        requestedShift: requestedShiftId || null,
        requestedDateStr: requestedDateStr || '',
        reason: reason.trim(),
        status: 'pending',
      });

      if (targetEmployeeId) {
        await Notification.create({
          recipient: targetEmployeeId,
          sender: req.user._id,
          title: 'Shift Swap Request Received',
          message: `${req.user.firstName} ${req.user.lastName} requested to swap shifts with you for date ${sourceAssignment.dateStr}.`,
          type: 'SHIFT_SWAP_REQUEST',
          link: '/hr?tab=shifts',
        });
      }

      return ApiResponse.created(res, 'Shift swap request submitted successfully', swapRequest);
    } catch (err) {
      logger.error('HR createShiftSwapRequest error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/rosters/swaps
   * List Shift Swap / Change Requests
   */
  async getShiftSwapRequests(req, res, next) {
    try {
      const { status = 'all', requestType = 'all' } = req.query;
      const ctx = await this._resolveContext(req);

      const filter = {};
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (status && status !== 'all') filter.status = status;
      if (requestType && requestType !== 'all') filter.requestType = requestType;

      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      if (!isHrAdmin) {
        filter.$or = [{ requestingEmployee: req.user._id }, { targetEmployee: req.user._id }];
      }

      const swaps = await ShiftSwapRequest.find(filter)
        .populate('requestingEmployee', 'firstName lastName email department designation employeeId')
        .populate('targetEmployee', 'firstName lastName email department designation employeeId')
        .populate({
          path: 'sourceAssignment',
          populate: { path: 'shift', select: 'name code startTime endTime color category' },
        })
        .populate({
          path: 'targetAssignment',
          populate: { path: 'shift', select: 'name code startTime endTime color category' },
        })
        .populate('requestedShift', 'name code startTime endTime color category')
        .populate('reviewedBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .lean();

      return ApiResponse.success(res, 'Shift swap requests retrieved', swaps);
    } catch (err) {
      logger.error('HR getShiftSwapRequests error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/rosters/swaps/:id/review
   * Review (Approve / Reject) Shift Swap Request
   */
  async reviewShiftSwapRequest(req, res, next) {
    try {
      const { id } = req.params;
      const { action, remarks = '' } = req.body;

      if (!['approve', 'reject'].includes(action)) {
        throw new ApiError(400, "Action must be 'approve' or 'reject'.");
      }

      const ctx = await this._resolveContext(req);
      const swap = await ShiftSwapRequest.findById(id)
        .populate('sourceAssignment')
        .populate('targetAssignment');

      if (!swap) {
        throw new ApiError(404, 'Shift swap request not found.');
      }

      if (swap.status !== 'pending') {
        throw new ApiError(400, `Shift swap request is already ${swap.status}.`);
      }

      if (action === 'approve') {
        swap.status = 'approved';
        swap.reviewedBy = req.user._id;
        swap.reviewedAt = new Date();
        swap.reviewerRemarks = remarks.trim();

        if (swap.requestType === 'swap' && swap.sourceAssignment && swap.targetAssignment) {
          const emp1 = swap.sourceAssignment.employee;
          const emp2 = swap.targetAssignment.employee;

          await ShiftAssignment.findByIdAndUpdate(swap.sourceAssignment._id, {
            employee: emp2,
            remarks: `Swapped with ${emp1} via request ${swap.swapId}`,
          });
          await ShiftAssignment.findByIdAndUpdate(swap.targetAssignment._id, {
            employee: emp1,
            remarks: `Swapped with ${emp2} via request ${swap.swapId}`,
          });
        } else if (swap.requestType === 'change' && swap.sourceAssignment && swap.requestedShift) {
          const newShift = await Shift.findById(swap.requestedShift).lean();
          if (newShift) {
            await ShiftAssignment.findByIdAndUpdate(swap.sourceAssignment._id, {
              shift: newShift._id,
              shiftName: newShift.name,
              shiftCode: newShift.code,
              shiftCategory: newShift.category,
              shiftStartTime: newShift.startTime,
              shiftEndTime: newShift.endTime,
              ...(swap.requestedDateStr ? { dateStr: swap.requestedDateStr, date: new Date(swap.requestedDateStr + 'T00:00:00.000Z') } : {}),
            });
          }
        } else if (swap.requestType === 'cancellation' && swap.sourceAssignment) {
          await ShiftAssignment.findByIdAndUpdate(swap.sourceAssignment._id, {
            status: 'cancelled',
            remarks: `Cancelled via swap request ${swap.swapId}: ${remarks}`,
          });
        }

        await Notification.create({
          recipient: swap.requestingEmployee,
          sender: req.user._id,
          title: 'Shift Change Request Approved',
          message: `Your shift request (${swap.swapId}) has been approved by HR.`,
          type: 'SHIFT_SWAP_APPROVED',
          link: '/hr?tab=shifts',
        });

        if (swap.targetEmployee) {
          await Notification.create({
            recipient: swap.targetEmployee,
            sender: req.user._id,
            title: 'Shift Swap Request Approved',
            message: `The shift swap (${swap.swapId}) with your colleague has been approved by HR.`,
            type: 'SHIFT_SWAP_APPROVED',
            link: '/hr?tab=shifts',
          });
        }
      } else {
        swap.status = 'rejected';
        swap.reviewedBy = req.user._id;
        swap.reviewedAt = new Date();
        swap.reviewerRemarks = remarks.trim();

        await Notification.create({
          recipient: swap.requestingEmployee,
          sender: req.user._id,
          title: 'Shift Change Request Rejected',
          message: `Your shift request (${swap.swapId}) was rejected: ${remarks || 'No remarks provided.'}`,
          type: 'SHIFT_SWAP_REJECTED',
          link: '/hr?tab=shifts',
        });
      }

      await swap.save();

      await AuditLog.create({
        action: action === 'approve' ? 'APPROVE_SHIFT_SWAP' : 'REJECT_SHIFT_SWAP',
        module: 'HR',
        user: req.user._id,
        details: {
          swapId: swap.swapId,
          requestType: swap.requestType,
          action,
          remarks,
        },
      });

      return ApiResponse.success(res, `Shift swap request ${action}d successfully`, swap);
    } catch (err) {
      logger.error('HR reviewShiftSwapRequest error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/rosters/coverage
   * Department Shift Staffing Coverage vs Quotas
   */
  async getDepartmentCoverage(req, res, next) {
    try {
      const {
        dateStr = new Date().toISOString().split('T')[0],
        department = 'all',
        branch = 'all',
      } = req.query;

      const ctx = await this._resolveContext(req);
      const shiftFilter = { isActive: true };
      if (ctx.hospitalId) shiftFilter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') shiftFilter.hospitalBranch = branch;
      if (department && department !== 'all') shiftFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      const shifts = await Shift.find(shiftFilter).lean();

      const asgFilter = {
        dateStr,
        status: { $nin: ['cancelled'] },
      };
      if (ctx.hospitalId) asgFilter.hospital = ctx.hospitalId;

      const assignments = await ShiftAssignment.find(asgFilter)
        .populate('employee', 'firstName lastName department designation')
        .lean();

      const asgMap = new Map();
      assignments.forEach((a) => {
        const sId = (a.shift || '').toString();
        if (!asgMap.has(sId)) asgMap.set(sId, []);
        asgMap.get(sId).push(a);
      });

      const coverage = shifts.map((s) => {
        const assignedList = asgMap.get(s._id.toString()) || [];
        const assignedCount = assignedList.length;
        const requiredCount = s.requiredStaffCount || 5;
        const coveragePct = requiredCount > 0 ? Math.round((assignedCount / requiredCount) * 100) : 100;
        let coverageStatus = 'optimal';
        if (assignedCount < requiredCount) coverageStatus = 'understaffed';
        else if (assignedCount > requiredCount) coverageStatus = 'surplus';

        return {
          shiftId: s._id,
          shiftCode: s.code,
          shiftName: s.name,
          department: s.department,
          category: s.category,
          startTime: s.startTime,
          endTime: s.endTime,
          requiredStaffCount: requiredCount,
          assignedStaffCount: assignedCount,
          coveragePercentage: coveragePct,
          coverageStatus,
          assignedEmployees: assignedList.map((a) => a.employee).filter(Boolean),
        };
      });

      return ApiResponse.success(res, 'Department shift coverage calculated', {
        dateStr,
        department,
        coverage,
      });
    } catch (err) {
      logger.error('HR getDepartmentCoverage error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/rosters/export
   * Export Shift Roster Schedule as CSV
   */
  async exportRoster(req, res, next) {
    try {
      const {
        startDateStr,
        endDateStr,
        department = 'all',
        branch = 'all',
      } = req.query;

      const ctx = await this._resolveContext(req);
      const today = new Date().toISOString().split('T')[0];
      const start = startDateStr || today;
      let end = endDateStr;
      if (!end) {
        const d = new Date();
        d.setDate(d.getDate() + 6);
        end = d.toISOString().split('T')[0];
      }

      const filter = {
        dateStr: { $gte: start, $lte: end },
        status: { $nin: ['cancelled'] },
      };
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') filter.hospitalBranch = branch;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');

      const assignments = await ShiftAssignment.find(filter)
        .populate('employee', 'firstName lastName employeeId department designation')
        .sort({ dateStr: 1, shiftStartTime: 1 })
        .lean();

      const headers = [
        'Assignment ID',
        'Date',
        'Employee Name',
        'Employee ID',
        'Department',
        'Designation',
        'Shift Name',
        'Shift Code',
        'Start Time',
        'End Time',
        'Category',
        'Status',
        'Conflict Warning',
      ];

      const rows = assignments.map((a) => [
        `"${a.assignmentId || ''}"`,
        `"${a.dateStr || ''}"`,
        `"${a.employee ? `${a.employee.firstName} ${a.employee.lastName}` : 'Unassigned'}"`,
        `"${a.employee?.employeeId || ''}"`,
        `"${a.department || a.employee?.department || ''}"`,
        `"${a.employee?.designation || ''}"`,
        `"${a.shiftName || ''}"`,
        `"${a.shiftCode || ''}"`,
        `"${a.shiftStartTime || ''}"`,
        `"${a.shiftEndTime || ''}"`,
        `"${a.shiftCategory || ''}"`,
        `"${a.status || ''}"`,
        `"${a.conflictWarning || 'None'}"`,
      ]);

      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="shift_roster_${start}_to_${end}.csv"`);
      return res.status(200).send(csvContent);
    } catch (err) {
      logger.error('HR exportRoster error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/leaves/summary
   * Real-Time Leave Requests Summary Metrics (6 Mandatory Cards)
   */
  async getLeaveSummary(req, res, next) {
    try {
      const {
        startDate,
        endDate,
        department = 'all',
        branch = 'all',
      } = req.query;

      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const filter = {};
      if (hospitalId) filter.hospital = hospitalId;
      if (branch && branch !== 'all') filter.hospitalBranch = branch;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');

      const todayStr = new Date().toISOString().split('T')[0];
      const todayStart = new Date(todayStr + 'T00:00:00.000Z');
      const todayEnd = new Date(todayStr + 'T23:59:59.999Z');

      // Date range filtering for period reports
      if (startDate && endDate) {
        filter.startDate = { $lte: new Date(endDate + 'T23:59:59.999Z') };
        filter.endDate = { $gte: new Date(startDate + 'T00:00:00.000Z') };
      }

      // Fetch all matching leaves
      const leaves = await Leave.find(filter).lean();

      let totalRequests = 0;
      let pendingRequests = 0;
      let approvedRequests = 0;
      let rejectedRequests = 0;
      let cancelledRequests = 0;
      let leaveDaysTaken = 0;
      const onLeaveEmployeeSet = new Set();
      const byTypeMap = {};
      const byDeptMap = {};

      leaves.forEach((l) => {
        const s = (l.status || 'Pending').toLowerCase();
        const empId = (l.employee || l.doctor)?.toString();

        if (s === 'pending' || s === 'under review' || s === 'information requested') {
          pendingRequests++;
          totalRequests++;
        } else if (s === 'approved') {
          approvedRequests++;
          totalRequests++;
          leaveDaysTaken += Number(l.daysCount) || 1;

          // Check if employee is currently on leave today
          const lStart = new Date(l.startDate);
          const lEnd = new Date(l.endDate);
          if (lStart <= todayEnd && lEnd >= todayStart && empId) {
            onLeaveEmployeeSet.add(empId);
          }
        } else if (s === 'rejected') {
          rejectedRequests++;
          totalRequests++;
        } else if (s === 'cancelled' || s === 'withdrawn') {
          cancelledRequests++;
        }

        // Tally by type and department (for active non-cancelled requests)
        if (s !== 'cancelled' && s !== 'withdrawn') {
          const type = l.leaveType || 'Casual Leave';
          byTypeMap[type] = (byTypeMap[type] || 0) + 1;
          const dept = l.department || 'General Medicine';
          byDeptMap[dept] = (byDeptMap[dept] || 0) + 1;
        }
      });

      const summary = {
        totalRequests,
        pendingRequests,
        approvedRequests,
        rejectedRequests,
        cancelledRequests,
        employeesOnLeave: onLeaveEmployeeSet.size,
        leaveDaysTaken,
        byType: Object.keys(byTypeMap).map((k) => ({ type: k, count: byTypeMap[k] })),
        byDepartment: Object.keys(byDeptMap).map((k) => ({ department: k, count: byDeptMap[k] })),
      };

      return ApiResponse.success(res, 'Leave summary calculated successfully', summary);
    } catch (err) {
      logger.error('HR getLeaveSummary error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/leaves
   * Leave Requests Ledger with Filters, Search, and Role-Based Scope
   */
  async getLeaveRequests(req, res, next) {
    try {
      const {
        status = 'all',
        department = 'all',
        branch = 'all',
        leaveType = 'all',
        employeeId = 'all',
        startDate,
        endDate,
        search = '',
        myLeaves = 'false',
        page = 1,
        limit = 20,
      } = req.query;

      const ctx = await this._resolveContext(req);
      const hospitalId = ctx.hospitalId;

      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      const filter = {};
      if (hospitalId) filter.hospital = hospitalId;
      if (branch && branch !== 'all') filter.hospitalBranch = branch;
      if (status && status !== 'all') filter.status = new RegExp(`^${status.trim()}$`, 'i');
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (leaveType && leaveType !== 'all') filter.leaveType = new RegExp(`^${leaveType.trim()}$`, 'i');

      // Self-service isolation: non-HR users only see their own leave requests
      if (!isHrAdmin || myLeaves === 'true') {
        filter.$or = [{ employee: req.user._id }, { doctor: req.user._id }];
      } else if (employeeId && employeeId !== 'all') {
        filter.$or = [{ employee: employeeId }, { doctor: employeeId }];
      }

      if (startDate && endDate) {
        filter.startDate = { $lte: new Date(endDate + 'T23:59:59.999Z') };
        filter.endDate = { $gte: new Date(startDate + 'T00:00:00.000Z') };
      } else if (startDate) {
        filter.startDate = { $gte: new Date(startDate + 'T00:00:00.000Z') };
      }

      // Search by text query
      if (search && search.trim()) {
        const q = search.trim();
        const userMatches = await User.find({
          $or: [
            { firstName: new RegExp(q, 'i') },
            { lastName: new RegExp(q, 'i') },
            { employeeId: new RegExp(q, 'i') },
            { email: new RegExp(q, 'i') },
          ],
        }).select('_id').lean();

        const userIds = userMatches.map((u) => u._id);

        filter.$and = filter.$and || [];
        filter.$and.push({
          $or: [
            { leaveId: new RegExp(q, 'i') },
            { department: new RegExp(q, 'i') },
            { reason: new RegExp(q, 'i') },
            { employee: { $in: userIds } },
            { doctor: { $in: userIds } },
          ],
        });
      }

      const p = Math.max(1, parseInt(page, 10));
      const l = Math.min(100, Math.max(1, parseInt(limit, 10)));
      const skip = (p - 1) * l;

      const [leaves, total] = await Promise.all([
        Leave.find(filter)
          .populate('doctor', 'firstName lastName email department designation specialization employeeId')
          .populate('employee', 'firstName lastName email department designation specialization employeeId')
          .populate('reviewedBy', 'firstName lastName email roleName')
          .populate('statusHistory.actionBy', 'firstName lastName email')
          .sort({ appliedAt: -1, createdAt: -1 })
          .skip(skip)
          .limit(l)
          .lean(),
        Leave.countDocuments(filter),
      ]);

      const mapped = leaves.map((lv) => {
        const staff = lv.employee || lv.doctor;
        return {
          id: lv._id,
          leaveId: lv.leaveId,
          employeeName: staff ? `${staff.firstName || ''} ${staff.lastName || ''}`.trim() : 'Staff Member',
          employeeId: staff?.employeeId || 'EMP',
          employeeEmail: staff?.email || '',
          employeeDesignation: staff?.designation || staff?.specialization || 'Staff',
          department: lv.department,
          branch: lv.hospitalBranch || 'MAIN-01',
          leaveType: lv.leaveType,
          startDate: lv.startDate,
          endDate: lv.endDate,
          startDateStr: lv.startDateStr || (lv.startDate ? new Date(lv.startDate).toISOString().split('T')[0] : ''),
          endDateStr: lv.endDateStr || (lv.endDate ? new Date(lv.endDate).toISOString().split('T')[0] : ''),
          isHalfDay: lv.isHalfDay,
          halfDayType: lv.halfDayType,
          daysCount: lv.daysCount,
          reason: lv.reason,
          status: lv.status,
          appliedAt: lv.appliedAt || lv.createdAt,
          attachmentUrl: lv.attachmentUrl,
          documentName: lv.documentName,
          documentSize: lv.documentSize,
          contactDuringLeave: lv.contactDuringLeave,
          additionalInfo: lv.additionalInfo,
          statusHistory: lv.statusHistory || [],
          balanceSnapshot: lv.balanceSnapshot || null,
          reviewedBy: lv.reviewedBy ? `${lv.reviewedBy.firstName || ''} ${lv.reviewedBy.lastName || ''}`.trim() : null,
          reviewedAt: lv.reviewedAt,
          reviewerRemarks: lv.reviewerRemarks,
          cancellationReason: lv.cancellationReason,
          cancelledAt: lv.cancelledAt,
        };
      });

      return ApiResponse.success(res, 'Leave requests retrieved', {
        leaves: mapped,
        pagination: {
          total,
          page: p,
          limit: l,
          totalPages: Math.ceil(total / l),
        },
      });
    } catch (err) {
      logger.error('HR getLeaveRequests error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/leaves/:id
   * Get Leave Request Details with Balance Snapshot & History
   */
  async getLeaveRequestById(req, res, next) {
    try {
      const { id } = req.params;
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const leave = await Leave.findOne(isObjectId ? { $or: [{ _id: id }, { leaveId: id }] } : { leaveId: id })
        .populate('doctor', 'firstName lastName email department designation specialization employeeId phone hospitalBranch')
        .populate('employee', 'firstName lastName email department designation specialization employeeId phone hospitalBranch')
        .populate('reviewedBy', 'firstName lastName email roleName')
        .populate('statusHistory.actionBy', 'firstName lastName email')
        .populate('additionalInfo.requestedBy', 'firstName lastName email')
        .lean();

      if (!leave) {
        throw new ApiError(404, 'Leave request not found.');
      }

      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      const staffId = (leave.employee?._id || leave.doctor?._id || leave.employee || leave.doctor).toString();
      if (!isHrAdmin && req.user?._id && req.user._id.toString() !== staffId) {
        throw new ApiError(403, 'Unauthorized access to another employee private leave details.');
      }

      // Compute current employee leave balance
      let currentBalance = null;
      try {
        const balDoc = await getOrCreateEmployeeLeaveBalance(staffId, leave.hospital);
        const typeKey = getLeaveTypeKey(leave.leaveType);
        const bRaw = balDoc.balances?.[typeKey];
        const b = bRaw?.toObject ? bRaw.toObject() : (bRaw || { entitled: 12, used: 0, pending: 0, adjusted: 0 });
        const available = Math.max(0, (b.entitled || 0) + (b.adjusted || 0) - (b.used || 0) - (b.pending || 0));
        currentBalance = {
          leaveType: leave.leaveType,
          entitled: b.entitled || 0,
          used: b.used || 0,
          pending: b.pending || 0,
          adjusted: b.adjusted || 0,
          available,
          projectedAfterApproval: Math.max(0, available - leave.daysCount),
        };
      } catch (balErr) {
        logger.warn('Failed to compute real-time balance for leave detail:', balErr.message);
      }

      return ApiResponse.success(res, 'Leave request details retrieved', {
        ...leave,
        currentBalance,
      });
    } catch (err) {
      logger.error('HR getLeaveRequestById error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/leaves
   * Create / Apply for Leave Request with Full Validation & Balance Reservation
   */
  async createLeaveRequest(req, res, next) {
    try {
      const {
        employeeId: rawEmployeeId,
        leaveType = 'Casual Leave',
        startDate,
        endDate,
        isHalfDay = false,
        halfDayType = 'None',
        reason,
        attachmentUrl = '',
        documentName = '',
        documentSize = 0,
        contactDuringLeave = {},
        status = 'Pending',
      } = req.body;

      if (!startDate || !endDate || !reason || !reason.trim()) {
        throw new ApiError(400, 'Start date, end date, and leave reason are required.');
      }

      const ctx = await this._resolveContext(req);
      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      // Self-service safety: ordinary employees can only apply for themselves
      let targetEmployeeId = req.user._id;
      if (isHrAdmin && rawEmployeeId) {
        targetEmployeeId = rawEmployeeId;
      }

      const employee = await User.findById(targetEmployeeId);
      if (!employee) {
        throw new ApiError(404, 'Employee not found.');
      }

      if (!employee.isActive || ['inactive', 'resigned', 'terminated'].includes(employee.status)) {
        throw new ApiError(400, 'Inactive or terminated employees cannot apply for leave.');
      }

      const sDate = new Date(startDate);
      const eDate = new Date(endDate);

      if (isNaN(sDate.getTime()) || isNaN(eDate.getTime())) {
        throw new ApiError(400, 'Invalid start date or end date format.');
      }

      if (sDate > eDate) {
        throw new ApiError(400, 'Leave start date cannot be after end date.');
      }

      const sDateStr = sDate.toISOString().split('T')[0];
      const eDateStr = eDate.toISOString().split('T')[0];

      // Retrieve HR Configuration for weekly off rules
      const hrConf = await HRSetting.findOne({ hospital: ctx.hospitalId }).lean();
      const weeklyOffDays = hrConf?.weeklyOffDays || ['Sunday'];

      // Calculate days count
      const daysCount = calculateLeaveDays(sDate, eDate, Boolean(isHalfDay), weeklyOffDays);

      // 1. Check for overlapping active leave requests
      const overlappingLeave = await Leave.findOne({
        $or: [{ employee: employee._id }, { doctor: employee._id }],
        status: { $in: ['Pending', 'Approved', 'Under Review', 'Information Requested'] },
        startDate: { $lte: new Date(eDateStr + 'T23:59:59.999Z') },
        endDate: { $gte: new Date(sDateStr + 'T00:00:00.000Z') },
      });

      if (overlappingLeave) {
        throw new ApiError(
          400,
          `An active leave request already exists overlapping these dates (${overlappingLeave.leaveId}: ${overlappingLeave.status}).`
        );
      }

      // 2. Leave Balance Verification
      const typeKey = getLeaveTypeKey(leaveType);
      const isUnpaid = leaveType.toLowerCase().includes('unpaid');
      const balDoc = await getOrCreateEmployeeLeaveBalance(employee._id, ctx.hospitalId);

      const rawEntry = balDoc.balances?.[typeKey];
      const balEntry = rawEntry?.toObject ? rawEntry.toObject() : (rawEntry || {
        entitled: 12,
        used: 0,
        pending: 0,
        adjusted: 0,
      });

      const availableBalance = (balEntry.entitled || 0) + (balEntry.adjusted || 0) - (balEntry.used || 0) - (balEntry.pending || 0);

      if (!isUnpaid && availableBalance < daysCount) {
        throw new ApiError(
          400,
          `Insufficient ${leaveType} balance. Available: ${Math.max(0, availableBalance)} days, requested: ${daysCount} days.`
        );
      }

      // Reserve balance for pending application
      if (status === 'Pending' || status === 'Under Review') {
        const newPending = (balEntry.pending || 0) + daysCount;
        if (!balDoc.balances[typeKey]) {
          balDoc.balances[typeKey] = { entitled: 12, used: 0, pending: 0, adjusted: 0 };
        }
        balDoc.balances[typeKey].pending = newPending;
        if (typeof balDoc.markModified === 'function') {
          balDoc.markModified('balances');
        }
        await balDoc.save();
      }

      // 3. Shift conflict awareness (query active shift assignments)
      const conflictingShifts = await ShiftAssignment.find({
        employee: employee._id,
        dateStr: { $gte: sDateStr, $lte: eDateStr },
        status: { $ne: 'cancelled' },
      }).lean();

      const leaveId = `LV-${Date.now().toString().slice(-6)}`;
      const leave = await Leave.create({
        leaveId,
        doctor: employee._id,
        employee: employee._id,
        hospital: ctx.hospitalId,
        hospitalBranch: employee.branchCode || employee.hospitalBranch || ctx.userBranch,
        department: employee.department || 'General Medicine',
        leaveType,
        startDate: sDate,
        endDate: eDate,
        startDateStr: sDateStr,
        endDateStr: eDateStr,
        isPaid: !isUnpaid,
        isHalfDay: Boolean(isHalfDay),
        halfDayType: isHalfDay ? halfDayType : 'None',
        daysCount,
        reason: reason.trim(),
        attachmentUrl,
        documentName,
        documentSize,
        contactDuringLeave,
        status: status || 'Pending',
        appliedAt: new Date(),
        statusHistory: [
          {
            status: status || 'Pending',
            actionBy: req.user._id,
            actionAt: new Date(),
            remarks: 'Leave application submitted.',
          },
        ],
        balanceSnapshot: {
          opening: balEntry.entitled || 0,
          used: balEntry.used || 0,
          pending: (balEntry.pending || 0) + daysCount,
          available: Math.max(0, availableBalance - daysCount),
        },
      });

      // Audit Log
      await AuditLog.create({
        user: req.user._id,
        userEmail: req.user.email,
        action: 'CREATE_LEAVE_REQUEST',
        module: 'hr',
        resourceId: leave.leaveId,
        status: 'SUCCESS',
        details: {
          leaveId: leave.leaveId,
          employee: employee._id,
          leaveType,
          startDate: sDateStr,
          endDate: eDateStr,
          daysCount,
          conflictingShiftsCount: conflictingShifts.length,
        },
      });

      return ApiResponse.created(res, 'Leave application submitted successfully', leave);
    } catch (err) {
      logger.error('HR createLeaveRequest error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/leaves/:id/approve
   * Approve Leave Request, Update Balance, Sync Attendance & Alert Schedulers
   */
  async approveLeaveRequest(req, res, next) {
    try {
      const { id } = req.params;
      const { remarks = '' } = req.body;
      const ctx = await this._resolveContext(req);

      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const leave = await Leave.findOne(isObjectId ? { $or: [{ _id: id }, { leaveId: id }] } : { leaveId: id });

      if (!leave) {
        throw new ApiError(404, 'Leave request not found.');
      }

      const currentStatus = leave.status || 'Pending';
      if (!['Pending', 'Under Review', 'Information Requested'].includes(currentStatus)) {
        throw new ApiError(400, `Cannot approve a leave request with status '${currentStatus}'.`);
      }

      // Anti-self-approval prohibition
      const staffId = (leave.employee || leave.doctor).toString();
      if (req.user?._id && req.user._id.toString() === staffId) {
        throw new ApiError(403, 'Unauthorized: Employees cannot approve their own leave requests.');
      }

      leave.status = 'Approved';
      leave.reviewedBy = req.user?._id;
      leave.reviewedAt = new Date();
      leave.reviewerRemarks = remarks.trim() || 'Approved by HR Administrator';

      leave.statusHistory.push({
        status: 'Approved',
        actionBy: req.user?._id,
        actionAt: new Date(),
        remarks: remarks.trim() || 'Approved by HR Administrator',
      });

      await leave.save();

      // Update LeaveBalance: transition from pending reservation to actual used
      try {
        const balDoc = await getOrCreateEmployeeLeaveBalance(staffId, leave.hospital);
        const typeKey = getLeaveTypeKey(leave.leaveType);
        const rawEntry = balDoc.balances?.[typeKey];
        const balEntry = rawEntry?.toObject ? rawEntry.toObject() : (rawEntry || {
          entitled: 12,
          used: 0,
          pending: 0,
          adjusted: 0,
        });

        const updatedPending = Math.max(0, (balEntry.pending || 0) - (leave.daysCount || 1));
        const updatedUsed = (balEntry.used || 0) + (leave.daysCount || 1);

        if (!balDoc.balances[typeKey]) {
          balDoc.balances[typeKey] = { entitled: 12, used: 0, pending: 0, adjusted: 0 };
        }
        balDoc.balances[typeKey].pending = updatedPending;
        balDoc.balances[typeKey].used = updatedUsed;
        if (typeof balDoc.markModified === 'function') {
          balDoc.markModified('balances');
        }
        await balDoc.save();
      } catch (balErr) {
        logger.warn('Non-fatal: Failed to deduct leave balance upon approval:', balErr.message);
      }

      // Synchronize Attendance: mark staff on_leave for the approved date window
      try {
        const cur = new Date(leave.startDate);
        const end = new Date(leave.endDate);
        while (cur <= end) {
          const dStr = cur.toISOString().split('T')[0];
          await Attendance.findOneAndUpdate(
            { employee: leave.employee || leave.doctor, dateStr: dStr },
            {
              $set: {
                employee: leave.employee || leave.doctor,
                hospital: leave.hospital,
                hospitalBranch: leave.hospitalBranch || 'MAIN-01',
                department: leave.department,
                date: new Date(cur),
                dateStr: dStr,
                status: 'on_leave',
                notes: `Approved leave: ${leave.leaveType}`,
              },
            },
            { upsert: true }
          );
          cur.setDate(cur.getDate() + 1);
        }
      } catch (attSyncErr) {
        logger.warn('Non-fatal: Failed to pre-seed on_leave attendance record:', attSyncErr.message);
      }

      // Shift Roster Integration: Alert schedulers of shift conflicts
      try {
        const sDateStr = new Date(leave.startDate).toISOString().split('T')[0];
        const eDateStr = new Date(leave.endDate).toISOString().split('T')[0];
        await ShiftAssignment.updateMany(
          {
            employee: leave.employee || leave.doctor,
            dateStr: { $gte: sDateStr, $lte: eDateStr },
            status: { $ne: 'cancelled' },
          },
          {
            $set: { conflictWarning: `Staff on approved ${leave.leaveType}` },
          }
        );
      } catch (rosterSyncErr) {
        logger.warn('Non-fatal: Failed to flag shift roster conflicts upon leave approval:', rosterSyncErr.message);
      }

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'APPROVE_LEAVE',
        module: 'hr',
        resourceId: leave.leaveId,
        status: 'SUCCESS',
        details: {
          leaveId: leave.leaveId,
          employee: staffId,
          leaveType: leave.leaveType,
          startDate: leave.startDate,
          endDate: leave.endDate,
          reviewerRemarks: remarks.trim(),
        },
      });

      // Notify Staff Member
      try {
        await Notification.create({
          recipient: leave.employee || leave.doctor,
          title: 'Leave Request Approved',
          message: `Your ${leave.leaveType} application (${leave.leaveId}) from ${new Date(leave.startDate).toLocaleDateString()} to ${new Date(leave.endDate).toLocaleDateString()} has been approved.`,
          type: 'leave',
          module: 'hr',
          priority: 'medium',
          relatedId: leave._id,
        });
      } catch (notifErr) {
        logger.warn('Non-fatal: Failed to send leave approval notification:', notifErr.message);
      }

      return ApiResponse.success(res, 'Leave request approved successfully', leave);
    } catch (err) {
      logger.error('HR approveLeaveRequest error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/leaves/:id/reject
   * Reject Leave Request with Mandatory Remarks & Balance Restoration
   */
  async rejectLeaveRequest(req, res, next) {
    try {
      const { id } = req.params;
      const { remarks = '' } = req.body;

      if (!remarks || !remarks.trim()) {
        throw new ApiError(400, 'Rejection remarks/reason are required.');
      }

      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const leave = await Leave.findOne(isObjectId ? { $or: [{ _id: id }, { leaveId: id }] } : { leaveId: id });

      if (!leave) {
        throw new ApiError(404, 'Leave request not found.');
      }

      const currentStatus = leave.status || 'Pending';
      if (!['Pending', 'Under Review', 'Information Requested'].includes(currentStatus)) {
        throw new ApiError(400, `Cannot reject a leave request with status '${currentStatus}'.`);
      }

      // Self-rejection prohibition
      const staffId = (leave.employee || leave.doctor).toString();
      if (req.user?._id && req.user._id.toString() === staffId) {
        throw new ApiError(403, 'Unauthorized: Employees cannot reject their own leave requests.');
      }

      leave.status = 'Rejected';
      leave.reviewedBy = req.user?._id;
      leave.reviewedAt = new Date();
      leave.reviewerRemarks = remarks.trim();

      leave.statusHistory.push({
        status: 'Rejected',
        actionBy: req.user?._id,
        actionAt: new Date(),
        remarks: remarks.trim(),
      });

      await leave.save();

      // Release reserved pending balance
      try {
        const balDoc = await getOrCreateEmployeeLeaveBalance(staffId, leave.hospital);
        const typeKey = getLeaveTypeKey(leave.leaveType);
        const rawEntry = balDoc.balances?.[typeKey];
        const balEntry = rawEntry?.toObject ? rawEntry.toObject() : (rawEntry || {
          entitled: 12,
          used: 0,
          pending: 0,
          adjusted: 0,
        });

        const updatedPending = Math.max(0, (balEntry.pending || 0) - (leave.daysCount || 1));
        if (!balDoc.balances[typeKey]) {
          balDoc.balances[typeKey] = { entitled: 12, used: 0, pending: 0, adjusted: 0 };
        }
        balDoc.balances[typeKey].pending = updatedPending;
        if (typeof balDoc.markModified === 'function') {
          balDoc.markModified('balances');
        }
        await balDoc.save();
      } catch (balErr) {
        logger.warn('Non-fatal: Failed to restore pending leave balance upon rejection:', balErr.message);
      }

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'REJECT_LEAVE',
        module: 'hr',
        resourceId: leave.leaveId,
        status: 'SUCCESS',
        details: {
          leaveId: leave.leaveId,
          employee: staffId,
          leaveType: leave.leaveType,
          reviewerRemarks: remarks.trim(),
        },
      });

      // Notify Staff Member
      try {
        await Notification.create({
          recipient: leave.employee || leave.doctor,
          title: 'Leave Request Rejected',
          message: `Your ${leave.leaveType} application (${leave.leaveId}) was rejected. Reason: ${remarks.trim()}`,
          type: 'leave',
          module: 'hr',
          priority: 'high',
          relatedId: leave._id,
        });
      } catch (notifErr) {
        logger.warn('Non-fatal: Failed to send leave rejection notification:', notifErr.message);
      }

      return ApiResponse.success(res, 'Leave request rejected successfully', leave);
    } catch (err) {
      logger.error('HR rejectLeaveRequest error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/leaves/:id/request-info
   * Reviewer Requests Additional Information from Employee
   */
  async requestAdditionalInfo(req, res, next) {
    try {
      const { id } = req.params;
      const { prompt } = req.body;

      if (!prompt || !prompt.trim()) {
        throw new ApiError(400, 'Information request prompt is required.');
      }

      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const leave = await Leave.findOne(isObjectId ? { $or: [{ _id: id }, { leaveId: id }] } : { leaveId: id });

      if (!leave) {
        throw new ApiError(404, 'Leave request not found.');
      }

      if (['Approved', 'Rejected', 'Cancelled'].includes(leave.status)) {
        throw new ApiError(400, `Cannot request information for a ${leave.status} leave request.`);
      }

      leave.status = 'Information Requested';
      leave.additionalInfo = {
        requestPrompt: prompt.trim(),
        requestedBy: req.user._id,
        requestedAt: new Date(),
        response: '',
        respondedAt: null,
      };

      leave.statusHistory.push({
        status: 'Information Requested',
        actionBy: req.user._id,
        actionAt: new Date(),
        remarks: prompt.trim(),
      });

      await leave.save();

      // Notify employee
      try {
        await Notification.create({
          recipient: leave.employee || leave.doctor,
          title: 'Additional Information Requested for Leave',
          message: `HR requested additional details for your ${leave.leaveType} (${leave.leaveId}): "${prompt.trim()}".`,
          type: 'leave',
          module: 'hr',
          priority: 'medium',
          relatedId: leave._id,
        });
      } catch (notifErr) {
        logger.warn('Non-fatal: Failed to send info request notification:', notifErr.message);
      }

      return ApiResponse.success(res, 'Additional information requested successfully', leave);
    } catch (err) {
      logger.error('HR requestAdditionalInfo error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/leaves/:id/respond-info
   * Employee Responds to Information Request
   */
  async respondAdditionalInfo(req, res, next) {
    try {
      const { id } = req.params;
      const { response, attachmentUrl } = req.body;

      if (!response || !response.trim()) {
        throw new ApiError(400, 'Response text is required.');
      }

      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const leave = await Leave.findOne(isObjectId ? { $or: [{ _id: id }, { leaveId: id }] } : { leaveId: id });

      if (!leave) {
        throw new ApiError(404, 'Leave request not found.');
      }

      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      const staffId = (leave.employee || leave.doctor).toString();
      if (!isHrAdmin && req.user._id.toString() !== staffId) {
        throw new ApiError(403, 'Unauthorized: You can only respond to your own leave requests.');
      }

      leave.status = 'Under Review';
      leave.additionalInfo.response = response.trim();
      leave.additionalInfo.respondedAt = new Date();
      if (attachmentUrl) {
        leave.attachmentUrl = attachmentUrl;
      }

      leave.statusHistory.push({
        status: 'Under Review',
        actionBy: req.user._id,
        actionAt: new Date(),
        remarks: `Employee responded: ${response.trim()}`,
      });

      await leave.save();

      return ApiResponse.success(res, 'Response submitted successfully. Request is now Under Review.', leave);
    } catch (err) {
      logger.error('HR respondAdditionalInfo error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/leaves/:id/cancel
   * Cancel / Withdraw Leave Request
   */
  async cancelLeaveRequest(req, res, next) {
    try {
      const { id } = req.params;
      const { reason = '' } = req.body;

      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const leave = await Leave.findOne(isObjectId ? { $or: [{ _id: id }, { leaveId: id }] } : { leaveId: id });

      if (!leave) {
        throw new ApiError(404, 'Leave request not found.');
      }

      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      const staffId = (leave.employee || leave.doctor).toString();
      if (!isHrAdmin && req.user._id.toString() !== staffId) {
        throw new ApiError(403, 'Unauthorized: You can only cancel your own leave requests.');
      }

      if (leave.status === 'Cancelled' || leave.status === 'Rejected') {
        throw new ApiError(400, `Leave request is already ${leave.status}.`);
      }

      const previousStatus = leave.status;
      leave.status = 'Cancelled';
      leave.cancellationReason = reason.trim() || 'Cancelled by staff member';
      leave.cancelledAt = new Date();

      leave.statusHistory.push({
        status: 'Cancelled',
        actionBy: req.user._id,
        actionAt: new Date(),
        remarks: reason.trim() || 'Leave request cancelled',
      });

      await leave.save();

      // Balance Reversion
      try {
        const balDoc = await getOrCreateEmployeeLeaveBalance(staffId, leave.hospital);
        const typeKey = getLeaveTypeKey(leave.leaveType);
        const rawEntry = balDoc.balances?.[typeKey];
        const balEntry = rawEntry?.toObject ? rawEntry.toObject() : (rawEntry || {
          entitled: 12,
          used: 0,
          pending: 0,
          adjusted: 0,
        });

        if (!balDoc.balances[typeKey]) {
          balDoc.balances[typeKey] = { entitled: 12, used: 0, pending: 0, adjusted: 0 };
        }

        if (previousStatus === 'Approved') {
          // Deduct from used days
          const updatedUsed = Math.max(0, (balEntry.used || 0) - (leave.daysCount || 1));
          balDoc.balances[typeKey].used = updatedUsed;

          // Revert attendance status
          const cur = new Date(leave.startDate);
          const end = new Date(leave.endDate);
          while (cur <= end) {
            const dStr = cur.toISOString().split('T')[0];
            await Attendance.deleteOne({ employee: leave.employee || leave.doctor, dateStr: dStr, status: 'on_leave' });
            cur.setDate(cur.getDate() + 1);
          }
        } else {
          // Release pending reservation
          const updatedPending = Math.max(0, (balEntry.pending || 0) - (leave.daysCount || 1));
          balDoc.balances[typeKey].pending = updatedPending;
        }
        if (typeof balDoc.markModified === 'function') {
          balDoc.markModified('balances');
        }
        await balDoc.save();
      } catch (balErr) {
        logger.warn('Non-fatal: Failed to adjust balance upon leave cancellation:', balErr.message);
      }

      // Audit Log
      await AuditLog.create({
        user: req.user._id,
        userEmail: req.user.email,
        action: 'CANCEL_LEAVE',
        module: 'hr',
        resourceId: leave.leaveId,
        status: 'SUCCESS',
        details: {
          leaveId: leave.leaveId,
          previousStatus,
          reason,
        },
      });

      return ApiResponse.success(res, 'Leave request cancelled successfully', leave);
    } catch (err) {
      logger.error('HR cancelLeaveRequest error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/leaves/balances
   * List Leave Balances for Employees
   */
  async getLeaveBalances(req, res, next) {
    try {
      const { department = 'all', branch = 'all', year = new Date().getFullYear() } = req.query;
      const ctx = await this._resolveContext(req);

      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      const userFilter = { isActive: { $ne: false } };
      if (ctx.hospitalId) userFilter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') userFilter.hospitalBranch = branch;
      if (department && department !== 'all') userFilter.department = new RegExp(`^${department.trim()}$`, 'i');

      if (!isHrAdmin) {
        userFilter._id = req.user._id;
      }

      const users = await User.find(userFilter)
        .select('firstName lastName email department designation employeeId hospitalBranch leaveEntitlements')
        .lean();

      const balancesList = await Promise.all(
        users.map(async (u) => {
          const balDoc = await getOrCreateEmployeeLeaveBalance(u._id, ctx.hospitalId, parseInt(year, 10));
          const balObj = {};
          const keys = ['casualLeave', 'sickLeave', 'annualLeave', 'emergencyLeave', 'maternityLeave', 'paternityLeave', 'studyLeave', 'unpaidLeave', 'compensatoryOff', 'other'];

          keys.forEach((k) => {
            const bRaw = balDoc.balances?.[k];
            const b = bRaw?.toObject ? bRaw.toObject() : (bRaw || { entitled: 10, used: 0, pending: 0, adjusted: 0 });
            const available = Math.max(0, (b.entitled || 0) + (b.adjusted || 0) - (b.used || 0) - (b.pending || 0));
            balObj[k] = {
              entitled: b.entitled || 0,
              used: b.used || 0,
              pending: b.pending || 0,
              adjusted: b.adjusted || 0,
              available,
            };
          });

          return {
            employee: u,
            year: balDoc.year,
            balances: balObj,
            adjustments: balDoc.adjustments || [],
          };
        })
      );

      return ApiResponse.success(res, 'Employee leave balances retrieved', balancesList);
    } catch (err) {
      logger.error('HR getLeaveBalances error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/leaves/balances/:employeeId
   * Detailed Leave Balance for Individual Employee
   */
  async getEmployeeLeaveBalance(req, res, next) {
    try {
      const { employeeId } = req.params;
      const { year = new Date().getFullYear() } = req.query;
      const ctx = await this._resolveContext(req);

      const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(
        (req.user?.roleName || (req.user?.role && req.user.role.name) || (typeof req.user?.role === 'string' ? req.user.role : '')).toUpperCase()
      );

      if (!isHrAdmin && req.user._id.toString() !== employeeId.toString()) {
        throw new ApiError(403, 'Unauthorized access to another employee leave balance.');
      }

      const employee = await User.findById(employeeId)
        .select('firstName lastName email department designation employeeId hospitalBranch')
        .lean();

      if (!employee) {
        throw new ApiError(404, 'Employee not found.');
      }

      const balDoc = await getOrCreateEmployeeLeaveBalance(employee._id, ctx.hospitalId, parseInt(year, 10));
      const balObj = {};
      const keys = ['casualLeave', 'sickLeave', 'annualLeave', 'emergencyLeave', 'maternityLeave', 'paternityLeave', 'studyLeave', 'unpaidLeave', 'compensatoryOff', 'other'];

      keys.forEach((k) => {
        const bRaw = balDoc.balances?.[k];
        const b = bRaw?.toObject ? bRaw.toObject() : (bRaw || { entitled: 10, used: 0, pending: 0, adjusted: 0 });
        const available = Math.max(0, (b.entitled || 0) + (b.adjusted || 0) - (b.used || 0) - (b.pending || 0));
        balObj[k] = {
          entitled: b.entitled || 0,
          used: b.used || 0,
          pending: b.pending || 0,
          adjusted: b.adjusted || 0,
          available,
        };
      });

      return ApiResponse.success(res, 'Employee leave balance retrieved', {
        employee,
        year: balDoc.year,
        balances: balObj,
        adjustments: balDoc.adjustments || [],
      });
    } catch (err) {
      logger.error('HR getEmployeeLeaveBalance error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/leaves/balances/adjust
   * Manual Leave Balance Adjustment by HR Admin
   */
  async adjustLeaveBalance(req, res, next) {
    try {
      const { employeeId, leaveType, amount, reason } = req.body;

      if (!employeeId || !leaveType || amount === undefined || !reason || !reason.trim()) {
        throw new ApiError(400, 'EmployeeId, leaveType, adjustment amount, and reason are required.');
      }

      const ctx = await this._resolveContext(req);
      const employee = await User.findById(employeeId);
      if (!employee) {
        throw new ApiError(404, 'Employee not found.');
      }

      const year = new Date().getFullYear();
      const balDoc = await getOrCreateEmployeeLeaveBalance(employee._id, ctx.hospitalId, year);
      const typeKey = getLeaveTypeKey(leaveType);

      const rawEntry = balDoc.balances?.[typeKey];
      const balEntry = rawEntry?.toObject ? rawEntry.toObject() : (rawEntry || {
        entitled: 12,
        used: 0,
        pending: 0,
        adjusted: 0,
      });

      const newAdjusted = (balEntry.adjusted || 0) + Number(amount);

      if (!balDoc.balances[typeKey]) {
        balDoc.balances[typeKey] = { entitled: 12, used: 0, pending: 0, adjusted: 0 };
      }
      balDoc.balances[typeKey].adjusted = newAdjusted;
      if (typeof balDoc.markModified === 'function') {
        balDoc.markModified('balances');
      }

      balDoc.adjustments.push({
        leaveType,
        amount: Number(amount),
        reason: reason.trim(),
        adjustedBy: req.user._id,
        adjustedAt: new Date(),
      });

      await balDoc.save();

      // Audit Log
      await AuditLog.create({
        user: req.user._id,
        userEmail: req.user.email,
        action: 'ADJUST_LEAVE_BALANCE',
        module: 'hr',
        resourceId: employee._id.toString(),
        status: 'SUCCESS',
        details: {
          employeeId: employee._id,
          leaveType,
          amount,
          newAdjusted,
          reason,
        },
      });

      return ApiResponse.success(res, 'Leave balance adjusted successfully', {
        employeeId: employee._id,
        leaveType,
        amount,
        newAdjusted,
      });
    } catch (err) {
      logger.error('HR adjustLeaveBalance error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/leaves/export
   * Export Leave Requests as Downloadable CSV
   */
  async exportLeaves(req, res, next) {
    try {
      const { status = 'all', department = 'all', branch = 'all', startDate, endDate } = req.query;
      const ctx = await this._resolveContext(req);

      const filter = {};
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') filter.hospitalBranch = branch;
      if (status && status !== 'all') filter.status = new RegExp(`^${status.trim()}$`, 'i');
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');

      if (startDate && endDate) {
        filter.startDate = { $lte: new Date(endDate + 'T23:59:59.999Z') };
        filter.endDate = { $gte: new Date(startDate + 'T00:00:00.000Z') };
      }

      const leaves = await Leave.find(filter)
        .populate('employee', 'firstName lastName email department designation employeeId')
        .populate('reviewedBy', 'firstName lastName')
        .sort({ appliedAt: -1 })
        .lean();

      const headers = [
        'Request ID',
        'Employee ID',
        'Employee Name',
        'Department',
        'Leave Type',
        'Start Date',
        'End Date',
        'Days Count',
        'Half Day',
        'Reason',
        'Status',
        'Applied Date',
        'Reviewed By',
        'Reviewed Date',
        'Reviewer Remarks',
      ];

      const rows = leaves.map((l) => [
        `"${l.leaveId || ''}"`,
        `"${l.employee?.employeeId || ''}"`,
        `"${l.employee ? `${l.employee.firstName} ${l.employee.lastName}` : 'Staff'}"`,
        `"${l.department || ''}"`,
        `"${l.leaveType || ''}"`,
        `"${l.startDate ? new Date(l.startDate).toISOString().split('T')[0] : ''}"`,
        `"${l.endDate ? new Date(l.endDate).toISOString().split('T')[0] : ''}"`,
        `"${l.daysCount || 1}"`,
        `"${l.isHalfDay ? l.halfDayType || 'Yes' : 'No'}"`,
        `"${(l.reason || '').replace(/"/g, '""')}"`,
        `"${l.status || 'Pending'}"`,
        `"${l.appliedAt ? new Date(l.appliedAt).toISOString().split('T')[0] : ''}"`,
        `"${l.reviewedBy ? `${l.reviewedBy.firstName} ${l.reviewedBy.lastName}` : 'Unreviewed'}"`,
        `"${l.reviewedAt ? new Date(l.reviewedAt).toISOString().split('T')[0] : ''}"`,
        `"${(l.reviewerRemarks || '').replace(/"/g, '""')}"`,
      ]);

      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="leave_requests_${new Date().toISOString().split('T')[0]}.csv"`);
      return res.status(200).send(csvContent);
    } catch (err) {
      logger.error('HR exportLeaves error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/salary-structures
   * List Employee Salary Structures (Permission-Gated with Masked Bank Details)
   */
  async getSalaryStructures(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view employee salary structures.');
      }

      const { search = '', department = 'all', status = 'all', page = 1, limit = 20 } = req.query;

      const filter = {};
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (status === 'active') filter.isActive = true;
      if (status === 'inactive') filter.isActive = false;

      // Search across employee name or ID
      if (search && search.trim()) {
        const q = search.trim();
        const matchingUsers = await User.find({
          $or: [
            { firstName: { $regex: q, $options: 'i' } },
            { lastName: { $regex: q, $options: 'i' } },
            { email: { $regex: q, $options: 'i' } },
            { employeeId: { $regex: q, $options: 'i' } },
          ],
        }).select('_id').lean();
        filter.employee = { $in: matchingUsers.map((u) => u._id) };
      }

      const p = Math.max(1, parseInt(page, 10));
      const l = Math.min(100, Math.max(1, parseInt(limit, 10)));
      const skip = (p - 1) * l;

      const [structures, total] = await Promise.all([
        SalaryStructure.find(filter)
          .populate('employee', 'firstName lastName email department designation employeeId hospitalBranch')
          .sort({ updatedAt: -1 })
          .skip(skip)
          .limit(l)
          .lean(),
        SalaryStructure.countDocuments(filter),
      ]);

      // Mask bank account numbers in general directory for privacy
      const sanitized = structures.map((st) => ({
        ...st,
        bankAccount: st.bankAccount
          ? {
              ...st.bankAccount,
              accountNumber: maskAccountNumber(st.bankAccount.accountNumber),
            }
          : {},
      }));

      return ApiResponse.success(res, 'Salary structures retrieved', {
        structures: sanitized,
        pagination: { total, page: p, limit: l, totalPages: Math.ceil(total / l) },
      });
    } catch (err) {
      logger.error('HR getSalaryStructures error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/salary-structures/:id
   * Get Individual Salary Structure with Revisions
   */
  async getSalaryStructureById(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view salary details.');
      }

      const { id } = req.params;
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      let struct = null;
      if (isObjectId) {
        struct = await SalaryStructure.findOne({
          $or: [{ _id: id }, { employee: id }],
        })
          .populate('employee', 'firstName lastName email department designation employeeId hospitalBranch phone')
          .populate('revisions.changedBy', 'firstName lastName email')
          .lean();
      }

      if (!struct) {
        throw new ApiError(404, 'Salary structure not found.');
      }

      return ApiResponse.success(res, 'Salary structure details retrieved', struct);
    } catch (err) {
      logger.error('HR getSalaryStructureById error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/salary-structures
   * Configure or Update Employee Salary Package with Revision Tracking
   */
  async saveSalaryStructure(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to configure salary structures.');
      }

      const employeeId = req.body.employeeId || req.body.employee;
      const {
        structureName = 'Standard Compensation',
        baseSalary,
        currency = 'USD',
        payFrequency = 'monthly',
        allowances = [],
        deductions = [],
        employerContributions = [],
        effectiveFrom = new Date(),
        effectiveTo = null,
        bankAccount = {},
        taxId = '',
        reason = '',
        changeReason = '',
        notes = '',
      } = req.body;

      if (!employeeId || baseSalary === undefined || Number(baseSalary) < 0) {
        throw new ApiError(400, 'Valid Employee ID and non-negative base salary are required.');
      }

      const emp = await User.findById(employeeId);
      if (!emp) {
        throw new ApiError(404, 'Employee not found.');
      }

      let struct = await SalaryStructure.findOne({ employee: emp._id });
      const isNew = !struct;

      if (!struct) {
        let hospId = ctx.hospitalId || emp.hospital;
        if (!hospId) {
          const defaultHs = await HospitalSetting.findOne({ isActive: { $ne: false } });
          hospId = defaultHs?._id || new mongoose.Types.ObjectId();
        }
        struct = new SalaryStructure({
          employee: emp._id,
          hospital: hospId,
          hospitalBranch: emp.hospitalBranch || 'MAIN-01',
          department: emp.department || 'General Medicine',
          designation: emp.designation || emp.roleName || 'Staff Member',
        });
      } else {
        // Track salary revision in history if financial components changed
        const prevBase = struct.baseSalary;
        const prevGross = struct.grossSalary;
        const newBase = Number(baseSalary);
        if (prevBase !== newBase || allowances.length > 0 || deductions.length > 0) {
          struct.revisions.push({
            previousBase: prevBase,
            newBase,
            previousGross: prevGross,
            newGross: 0, // Recalculated on save
            effectiveDate: effectiveFrom ? new Date(effectiveFrom) : new Date(),
            reason: (changeReason || reason || 'Salary package revision').trim(),
            changedBy: req.user?._id,
            changedAt: new Date(),
          });
        }
      }

      struct.structureName = structureName.trim();
      struct.baseSalary = Number(baseSalary);
      struct.currency = currency;
      struct.payFrequency = payFrequency;
      struct.allowances = allowances;
      struct.deductions = deductions;
      struct.employerContributions = employerContributions;
      struct.effectiveFrom = effectiveFrom ? new Date(effectiveFrom) : new Date();
      struct.effectiveTo = effectiveTo ? new Date(effectiveTo) : null;
      if (bankAccount) struct.bankAccount = bankAccount;
      if (taxId) struct.taxId = taxId.trim();
      if (notes) struct.notes = notes.trim();
      struct.isActive = true;

      await struct.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: isNew ? 'CREATE_SALARY_STRUCTURE' : 'UPDATE_SALARY_STRUCTURE',
        module: 'hr',
        resourceId: String(struct._id),
        status: 'SUCCESS',
        details: {
          employee: emp._id,
          baseSalary: struct.baseSalary,
          grossSalary: struct.grossSalary,
          netSalary: struct.netSalary,
          totalEmployerCost: struct.totalEmployerCost,
          reason,
        },
      });

      return ApiResponse.success(res, 'Salary structure saved successfully', struct);
    } catch (err) {
      logger.error('HR saveSalaryStructure error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/salary-structures/:id/toggle
   * Toggle Salary Structure Active Status
   */
  async toggleSalaryStructure(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to modify salary structures.');
      }

      const { id } = req.params;
      const struct = await SalaryStructure.findById(id);
      if (!struct) {
        throw new ApiError(404, 'Salary structure not found.');
      }

      struct.isActive = !struct.isActive;
      await struct.save();

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'TOGGLE_SALARY_STRUCTURE',
        module: 'hr',
        resourceId: String(struct._id),
        status: 'SUCCESS',
        details: { isActive: struct.isActive },
      });

      return ApiResponse.success(res, `Salary structure ${struct.isActive ? 'activated' : 'deactivated'} successfully`, struct);
    } catch (err) {
      logger.error('HR toggleSalaryStructure error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/salary-structures/:id/revisions
   * Fetch Salary Revision History
   */
  async getSalaryStructureRevisions(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view salary revisions.');
      }

      const { id } = req.params;
      const struct = await SalaryStructure.findById(id)
        .populate('revisions.changedBy', 'firstName lastName email')
        .lean();

      if (!struct) {
        throw new ApiError(404, 'Salary structure not found.');
      }

      const revs = (struct.revisions || []).map(r => ({
        ...r,
        changeReason: r.reason,
        baseSalary: r.previousBase,
        netSalary: r.previousGross,
      }));
      return ApiResponse.success(res, 'Salary revisions retrieved', {
        revisions: revs,
        currentStructure: struct,
      });
    } catch (err) {
      logger.error('HR getSalaryStructureRevisions error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payroll/summary
   * Real-Time Dashboard KPI Cards & Summary
   */
  async getPayrollSummary(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view payroll summary.');
      }

      const {
        period,
        month,
        year,
        department = 'all',
        designation = 'all',
        role = 'all',
        status = 'all',
        branch = 'all',
      } = req.query;

      const resolvedPeriod = period || (year && month ? `${year}-${String(month).padStart(2, '0')}` : null);

      const empFilter = {
        roleName: { $nin: ['PATIENT', 'SUPER_ADMIN'] },
        isActive: { $ne: false },
      };
      if (ctx.hospitalId) empFilter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') empFilter.hospitalBranch = branch;
      if (department && department !== 'all') empFilter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (designation && designation !== 'all') empFilter.designation = new RegExp(`^${designation.trim()}$`, 'i');
      if (role && role !== 'all') empFilter.roleName = role.trim().toUpperCase();

      const structFilter = {};
      if (ctx.hospitalId) structFilter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') structFilter.hospitalBranch = branch;
      if (department && department !== 'all') structFilter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (designation && designation !== 'all') structFilter.designation = new RegExp(`^${designation.trim()}$`, 'i');
      structFilter.isActive = true;

      const runFilter = {};
      if (ctx.hospitalId) runFilter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') runFilter.hospitalBranch = branch;
      if (department && department !== 'all') runFilter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (resolvedPeriod) runFilter.period = resolvedPeriod;
      if (status && status !== 'all') runFilter.status = status.toLowerCase();

      const payslipFilter = {};
      if (ctx.hospitalId) payslipFilter.hospital = ctx.hospitalId;
      if (branch && branch !== 'all') payslipFilter.hospitalBranch = branch;
      if (department && department !== 'all') payslipFilter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (resolvedPeriod) payslipFilter.period = resolvedPeriod;

      const [totalEmployees, eligibleEmployees, allRuns, paidEmployees, unpaidEmployees] = await Promise.all([
        User.countDocuments(empFilter),
        SalaryStructure.countDocuments(structFilter),
        Payroll.find(runFilter).sort({ period: -1 }).lean(),
        Payslip.countDocuments({ ...payslipFilter, paymentStatus: 'paid' }),
        Payslip.countDocuments({ ...payslipFilter, paymentStatus: { $ne: 'paid' } }),
      ]);

      let totalGross = 0;
      let totalDeductions = 0;
      let totalNet = 0;
      let totalPaid = 0;
      let totalRemaining = 0;
      let pendingApproval = 0;
      let processed = 0;

      const statusMap = {};
      const deptMap = {};

      allRuns.forEach((r) => {
        const s = (r.status || 'draft').toLowerCase();
        statusMap[s] = (statusMap[s] || 0) + 1;

        if (s === 'pending_approval') pendingApproval++;
        if (['processed', 'approved', 'finalized', 'paid', 'partially_paid'].includes(s)) {
          processed++;
        }

        if (!['cancelled', 'rejected'].includes(s)) {
          totalGross += Number(r.totalGross || 0);
          totalDeductions += Number(r.totalDeductions || 0);
          totalNet += Number(r.totalNet || 0);
          totalPaid += Number(r.totalPaid || 0);
          totalRemaining += Number(r.totalRemaining !== undefined ? r.totalRemaining : (r.totalNet - (r.totalPaid || 0)));
        }

        const dept = r.department || 'All Departments';
        deptMap[dept] = (deptMap[dept] || 0) + (r.totalNet || 0);
      });

      const summary = {
        period: resolvedPeriod,
        totalEmployees,
        eligibleEmployees,
        paidEmployees,
        unpaidEmployees,
        payrollStatus: allRuns[0]?.status || 'not_started',
        totalGross: parseFloat(totalGross.toFixed(2)),
        totalDeductions: parseFloat(totalDeductions.toFixed(2)),
        totalNet: parseFloat(totalNet.toFixed(2)),
        totalPaid: parseFloat(totalPaid.toFixed(2)),
        totalRemaining: Math.max(0, parseFloat(totalRemaining.toFixed(2))),
        pendingApproval,
        processed,
        paymentsPending: unpaidEmployees,
        statusBreakdown: Object.keys(statusMap).map((k) => ({ status: k, count: statusMap[k] })),
        departmentSummary: Object.keys(deptMap).map((k) => ({ department: k, totalNet: parseFloat(deptMap[k].toFixed(2)) })),
        recentRuns: allRuns.slice(0, 5),
      };

      return ApiResponse.success(res, 'Payroll summary retrieved successfully', summary);
    } catch (err) {
      logger.error('HR getPayrollSummary error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payroll/preview
   * Authoritative Preview of Payroll Calculations with Attendance & Leave Integration
   */
  async previewPayrollRun(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to preview payroll.');
      }

      const { period, department = 'All Departments', branch = 'all' } = req.query;
      if (!period || !/^\d{4}-\d{2}$/.test(period)) {
        throw new ApiError(400, 'Valid payroll period in format YYYY-MM is required (e.g. 2026-11).');
      }

      const [year, month] = period.split('-').map((v) => parseInt(v, 10));
      const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
      const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59));
      const startDateStr = startDate.toISOString().split('T')[0];
      const endDateStr = endDate.toISOString().split('T')[0];

      // Fetch HR setting for weekly off days
      const hrConf = await HRSetting.findOne({ hospital: ctx.hospitalId }).lean();
      const weeklyOffDays = hrConf?.weeklyOffDays || ['Sunday'];
      const totalWorkingDays = calculateWorkingDaysInPeriod(startDate, endDate, weeklyOffDays);

      // Find active hospital employees
      const empFilter = {
        roleName: { $nin: ['PATIENT'] },
        isActive: true,
        status: 'active',
      };
      if (ctx.hospitalId) {
        empFilter.$or = [{ hospital: ctx.hospitalId }, { hospitalId: ctx.hospitalId }];
      }
      if (branch && branch !== 'all') empFilter.hospitalBranch = branch;
      const rawDept = decodeURIComponent(department || '').trim();
      if (rawDept && !['all', 'all departments'].includes(rawDept.toLowerCase())) {
        empFilter.department = new RegExp(`^${rawDept}$`, 'i');
      }

      const employees = await User.find(empFilter)
        .select('_id firstName lastName email department designation employeeId hospitalBranch joiningDate terminationDate resignationDate')
        .sort({ department: 1, lastName: 1 })
        .lean();

      let previewGross = 0;
      let previewAllowances = 0;
      let previewDeductions = 0;
      let previewNet = 0;
      const previewItems = [];
      const warnings = [];
      const unconfiguredEmployees = [];

      for (const emp of employees) {
        const struct = await SalaryStructure.findOne({
          employee: emp._id,
          ...(ctx.hospitalId ? { hospital: ctx.hospitalId } : {}),
          isActive: true,
        }).lean();

        if (!struct) {
          warnings.push(`Employee ${emp.firstName} ${emp.lastName} (${emp.employeeId || 'ID'}) has no active salary configuration and was skipped.`);
          unconfiguredEmployees.push({
            _id: emp._id,
            employeeId: emp.employeeId,
            name: `${emp.firstName} ${emp.lastName || ''}`.trim(),
            department: emp.department,
          });
          continue;
        }

        const [attRecords, leaves] = await Promise.all([
          Attendance.find({
            employee: emp._id,
            dateStr: { $gte: startDateStr, $lte: endDateStr },
          }).lean(),
          Leave.find({
            $or: [{ employee: emp._id }, { doctor: emp._id }],
            status: 'Approved',
            startDate: { $lte: endDate },
            endDate: { $gte: startDate },
          }).lean(),
        ]);

        const calc = calculateEmployeePayrollBreakdown({
          employee: emp,
          salaryStructure: struct,
          attendanceRecords: attRecords,
          approvedLeaves: leaves,
          totalWorkingDays,
          startDate,
          endDate,
          hrSetting: hrConf,
        });

        previewGross += calc.grossSalary;
        previewAllowances += calc.totalAllowances;
        previewDeductions += calc.totalDeductions;
        previewNet += calc.netSalary;

        previewItems.push({
          employee: emp,
          hasCustomStructure: true,
          baseSalary: calc.baseSalary,
          allowances: calc.itemizedAllowances,
          deductions: calc.itemizedDeductions,
          employerContributions: struct.employerContributions || [],
          workingDays: calc.attendanceSummary.workingDays,
          presentDays: calc.attendanceSummary.presentDays,
          paidLeaveDays: calc.attendanceSummary.paidLeaveDays,
          unpaidLeaveDays: calc.attendanceSummary.unpaidLeaveDays,
          overtimeHours: calc.attendanceSummary.overtimeHours,
          overtimePay: calc.overtimePay,
          unpaidLeaveDeduction: calc.attendanceSummary.unpaidLeaveDeduction,
          prorationFactor: calc.prorationFactor,
          grossSalary: calc.grossSalary,
          totalDeductions: calc.totalDeductions,
          netSalary: calc.netSalary,
          bankAccount: maskBankAccount(struct.bankAccount),
        });
      }

      return ApiResponse.success(res, 'Payroll preview calculated', {
        period,
        department,
        totalWorkingDays,
        totalEmployees: previewItems.length,
        unconfiguredEmployees,
        totalGross: parseFloat(previewGross.toFixed(2)),
        totalAllowances: parseFloat(previewAllowances.toFixed(2)),
        totalDeductions: parseFloat(previewDeductions.toFixed(2)),
        totalNet: parseFloat(previewNet.toFixed(2)),
        warnings,
        items: previewItems,
      });
    } catch (err) {
      logger.error('HR previewPayrollRun error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payroll
   * List Institutional Payroll Runs with Filtering
   */
  async getPayrollRuns(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view payroll records.');
      }

      const { period, status = 'all', department = 'all' } = req.query;
      const filter = {};
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (period) filter.period = period;
      if (status && status !== 'all') filter.status = status;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');

      const runs = await Payroll.find(filter)
        .populate('processedBy', 'firstName lastName email')
        .populate('approvedBy', 'firstName lastName email')
        .populate('finalizedBy', 'firstName lastName email')
        .sort({ period: -1, createdAt: -1 })
        .lean();

      return ApiResponse.success(res, 'Payroll runs retrieved', runs);
    } catch (err) {
      logger.error('HR getPayrollRuns error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payroll/:id
   * Get Payroll Run Details & Itemized Payslips
   */
  async getPayrollRunById(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view payroll details.');
      }

      const { id } = req.params;
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const payrollRun = await Payroll.findOne(isObjectId ? { $or: [{ _id: id }, { payrollId: id }] } : { payrollId: id })
        .populate('processedBy', 'firstName lastName email')
        .populate('approvedBy', 'firstName lastName email')
        .populate('finalizedBy', 'firstName lastName email')
        .populate('statusHistory.actionBy', 'firstName lastName email')
        .lean();

      if (!payrollRun) {
        throw new ApiError(404, 'Payroll run not found.');
      }

      const payslips = await Payslip.find({ payroll: payrollRun._id })
        .populate('employee', 'firstName lastName email department designation employeeId hospitalBranch')
        .sort({ department: 1, 'employee.lastName': 1 })
        .lean();

      return ApiResponse.success(res, 'Payroll run details retrieved', {
        payroll: payrollRun,
        payslips,
      });
    } catch (err) {
      logger.error('HR getPayrollRunById error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/payroll/process
   * Process Monthly Payroll Run, Generate Itemized Payslips & Prevent Duplicates
   */
  async processPayrollRun(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to process payroll.');
      }

      const { period, department = 'All Departments', notes = '' } = req.body;
      if (!period || !/^\d{4}-\d{2}$/.test(period)) {
        throw new ApiError(400, 'Valid payroll period in format YYYY-MM is required (e.g. 2026-11).');
      }

      // Duplicate prevention: check if an active or processed run exists for this period and department
      const rawDeptName = decodeURIComponent(department || '').trim();
      const existingRun = await Payroll.findOne({
        hospital: ctx.hospitalId,
        period,
        department: rawDeptName,
        status: { $nin: ['cancelled', 'rejected'] },
      });

      if (existingRun) {
        throw new ApiError(
          400,
          `Duplicate payroll run prevented: Payroll for period ${period} (${rawDeptName}) already exists (status: ${existingRun.status}).`
        );
      }

      const [year, month] = period.split('-').map((v) => parseInt(v, 10));
      const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
      const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59));
      const startDateStr = startDate.toISOString().split('T')[0];
      const endDateStr = endDate.toISOString().split('T')[0];
      const periodName = startDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

      const hrConf = await HRSetting.findOne({ hospital: ctx.hospitalId }).lean();
      const weeklyOffDays = hrConf?.weeklyOffDays || ['Sunday'];
      const totalWorkingDays = calculateWorkingDaysInPeriod(startDate, endDate, weeklyOffDays);

      const empFilter = {
        roleName: { $nin: ['PATIENT'] },
        isActive: true,
        status: 'active',
      };
      if (ctx.hospitalId) {
        empFilter.$or = [{ hospital: ctx.hospitalId }, { hospitalId: ctx.hospitalId }];
      }
      const rawDept = decodeURIComponent(department || '').trim();
      if (rawDept && !['all', 'all departments'].includes(rawDept.toLowerCase())) {
        empFilter.department = new RegExp(`^${rawDept}$`, 'i');
      }

      const employees = await User.find(empFilter)
        .select('_id firstName lastName email department designation employeeId hospitalBranch joiningDate terminationDate resignationDate')
        .lean();

      // Find or create payroll document
      let payrollRun = await Payroll.findOne({
        hospital: ctx.hospitalId,
        period,
        department,
        status: { $in: ['draft', 'pending_approval'] },
      });

      const payrollId = payrollRun ? payrollRun.payrollId : `PAY-${period}-${Date.now().toString().slice(-4)}`;

      if (!payrollRun) {
        payrollRun = new Payroll({
          payrollId,
          hospital: ctx.hospitalId,
          hospitalBranch: ctx.userBranch,
          department,
          period,
          periodName,
          startDate,
          endDate,
          status: 'draft',
          statusHistory: [],
        });
      }

      let totalGross = 0;
      let totalAllowances = 0;
      let totalDeductions = 0;
      let totalNet = 0;
      let payslipsCreated = 0;

      for (const emp of employees) {
        const struct = await SalaryStructure.findOne({
          employee: emp._id,
          ...(ctx.hospitalId ? { hospital: ctx.hospitalId } : {}),
          isActive: true,
        }).lean();
        if (!struct) {
          continue;
        }

        const [attRecords, leaves] = await Promise.all([
          Attendance.find({
            employee: emp._id,
            dateStr: { $gte: startDateStr, $lte: endDateStr },
          }).lean(),
          Leave.find({
            $or: [{ employee: emp._id }, { doctor: emp._id }],
            status: 'Approved',
            startDate: { $lte: endDate },
            endDate: { $gte: startDate },
          }).lean(),
        ]);

        const calc = calculateEmployeePayrollBreakdown({
          employee: emp,
          salaryStructure: struct,
          attendanceRecords: attRecords,
          approvedLeaves: leaves,
          totalWorkingDays,
          startDate,
          endDate,
          hrSetting: hrConf,
        });

        totalGross += calc.grossSalary;
        totalAllowances += calc.totalAllowances;
        totalDeductions += calc.totalDeductions;
        totalNet += calc.netSalary;

        const pslId = `PSL-${period}-${String(emp._id).slice(-4).toUpperCase()}`;

        await Payslip.findOneAndUpdate(
          { hospital: ctx.hospitalId, employee: emp._id, period },
          {
            $set: {
              payslipId: pslId,
              payroll: payrollRun._id,
              employee: emp._id,
              hospital: ctx.hospitalId,
              hospitalBranch: emp.hospitalBranch || 'MAIN-01',
              department: emp.department || 'General Medicine',
              designation: emp.designation || 'Staff Member',
              period,
              periodName,
              baseSalary: calc.baseSalary,
              allowances: calc.itemizedAllowances,
              deductions: calc.itemizedDeductions,
              employerContributions: struct.employerContributions || [],
              grossSalary: calc.grossSalary,
              netSalary: calc.netSalary,
              amountPaid: 0,
              remainingAmount: calc.netSalary,
              paymentStatus: 'pending',
              generatedAt: new Date(),
              bankDetails: maskBankAccount(struct.bankAccount),
              taxId: struct.taxId || '',
              attendanceSummary: calc.attendanceSummary,
            },
          },
          { upsert: true }
        );
        payslipsCreated++;
      }

      if (payslipsCreated === 0) {
        throw new ApiError(400, 'No eligible employees with configured salary structures found for this payroll period.');
      }

      payrollRun.totalEmployees = payslipsCreated;
      payrollRun.totalGross = parseFloat(totalGross.toFixed(2));
      payrollRun.totalAllowances = parseFloat(totalAllowances.toFixed(2));
      payrollRun.totalDeductions = parseFloat(totalDeductions.toFixed(2));
      payrollRun.totalNet = parseFloat(totalNet.toFixed(2));
      payrollRun.totalRemaining = parseFloat(totalNet.toFixed(2));
      payrollRun.totalPaid = 0;
      payrollRun.payslipsCount = payslipsCreated;
      payrollRun.status = 'draft';
      payrollRun.processedBy = req.user?._id;
      payrollRun.processedAt = new Date();
      payrollRun.notes = notes.trim();

      payrollRun.statusHistory.push({
        status: 'draft',
        actionBy: req.user?._id,
        actionAt: new Date(),
        remarks: notes.trim() || 'Payroll processed as draft',
      });

      await payrollRun.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'PROCESS_PAYROLL',
        module: 'hr',
        resourceId: payrollRun.payrollId,
        status: 'SUCCESS',
        details: {
          payrollId: payrollRun.payrollId,
          period,
          totalEmployees: employees.length,
          totalNet: payrollRun.totalNet,
        },
      });

      return ApiResponse.created(res, 'Payroll processed and submitted for approval', payrollRun);
    } catch (err) {
      logger.error('HR processPayrollRun error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/payroll/:id/submit
   * Submit Draft Payroll for Approval
   */
  async submitPayrollForApproval(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized to submit payroll.');
      }

      const { id } = req.params;
      const payroll = await Payroll.findById(id);
      if (!payroll) throw new ApiError(404, 'Payroll run not found.');

      if (payroll.status !== 'draft') {
        throw new ApiError(400, `Cannot submit payroll with status '${payroll.status}'.`);
      }

      payroll.status = 'pending_approval';
      payroll.statusHistory.push({
        status: 'pending_approval',
        actionBy: req.user?._id,
        actionAt: new Date(),
        remarks: 'Submitted for managerial approval',
      });
      await payroll.save();

      return ApiResponse.success(res, 'Payroll submitted for approval', payroll);
    } catch (err) {
      logger.error('HR submitPayrollForApproval error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/payroll/:id/approve
   * Reviewer Approves Payroll Run with Anti-Self-Approval Enforcement
   */
  async approvePayrollRun(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to approve payroll.');
      }

      const { id } = req.params;
      const { remarks = '' } = req.body;
      const payroll = await Payroll.findById(id);
      if (!payroll) throw new ApiError(404, 'Payroll run not found.');
      if (!ctx.isSuperAdmin && ctx.hospitalId && payroll.hospital?.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized: Cross-hospital payroll approval is not permitted.');
      }

      if (payroll.status !== 'pending_approval') {
        throw new ApiError(400, `Cannot approve payroll with status '${payroll.status}'. Must be pending_approval.`);
      }

      // Separation of duties: Creator cannot approve their own payroll run (unless Super Admin)
      if (payroll.processedBy && req.user?._id && payroll.processedBy.toString() === req.user._id.toString() && ctx.rawRole !== 'SUPER_ADMIN') {
        throw new ApiError(403, 'Unauthorized: Separation of duties requires an independent reviewer. Creator cannot approve own payroll run.');
      }

      payroll.status = 'approved';
      payroll.approvedBy = req.user?._id;
      payroll.approvedAt = new Date();
      payroll.statusHistory.push({
        status: 'approved',
        actionBy: req.user?._id,
        actionAt: new Date(),
        remarks: remarks.trim() || 'Approved by HR Administrator',
      });

      await payroll.save();

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'APPROVE_PAYROLL',
        module: 'hr',
        resourceId: payroll.payrollId,
        status: 'SUCCESS',
        details: { payrollId: payroll.payrollId, period: payroll.period, remarks },
      });

      return ApiResponse.success(res, 'Payroll run approved successfully', payroll);
    } catch (err) {
      logger.error('HR approvePayrollRun error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/payroll/:id/finalize
   * Finalize Payroll Run & Lock Generated Payslips
   */
  async finalizePayrollRun(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to finalize payroll.');
      }

      const { id } = req.params;
      const payroll = await Payroll.findById(id);
      if (!payroll) throw new ApiError(404, 'Payroll run not found.');
      if (!ctx.isSuperAdmin && ctx.hospitalId && payroll.hospital?.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized: Cross-hospital payroll finalization is not permitted.');
      }

      if (payroll.status !== 'approved') {
        throw new ApiError(400, `Cannot finalize payroll with status '${payroll.status}'. Must be approved first.`);
      }

      payroll.status = 'finalized';
      payroll.finalizedBy = req.user?._id;
      payroll.finalizedAt = new Date();
      payroll.statusHistory.push({
        status: 'finalized',
        actionBy: req.user?._id,
        actionAt: new Date(),
        remarks: 'Finalized and locked for salary payments',
      });

      await payroll.save();

      // Lock all child payslips as finalized
      await Payslip.updateMany(
        { payroll: payroll._id },
        { $set: { isFinalized: true } }
      );

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'FINALIZE_PAYROLL',
        module: 'hr',
        resourceId: payroll.payrollId,
        status: 'SUCCESS',
        details: { payrollId: payroll.payrollId, period: payroll.period },
      });

      return ApiResponse.success(res, 'Payroll finalized and locked for disbursement', payroll);
    } catch (err) {
      logger.error('HR finalizePayrollRun error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/payroll/:id/reject
   * Reject Payroll Run back to Draft with Mandatory Remarks
   */
  async rejectPayrollRun(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to reject payroll.');
      }

      const { id } = req.params;
      const { remarks = '' } = req.body;
      if (!remarks || !remarks.trim()) {
        throw new ApiError(400, 'Rejection remarks/reason are required.');
      }

      const payroll = await Payroll.findById(id);
      if (!payroll) throw new ApiError(404, 'Payroll run not found.');
      if (!ctx.isSuperAdmin && ctx.hospitalId && payroll.hospital?.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized: Cross-hospital payroll rejection is not permitted.');
      }

      payroll.status = 'rejected';
      payroll.rejectionRemarks = remarks.trim();
      payroll.statusHistory.push({
        status: 'rejected',
        actionBy: req.user?._id,
        actionAt: new Date(),
        remarks: `Rejected: ${remarks.trim()}`,
      });

      await payroll.save();

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'REJECT_PAYROLL',
        module: 'hr',
        resourceId: payroll.payrollId,
        status: 'SUCCESS',
        details: { payrollId: payroll.payrollId, period: payroll.period, remarks },
      });

      return ApiResponse.success(res, 'Payroll rejected with remarks', payroll);
    } catch (err) {
      logger.error('HR rejectPayrollRun error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/payroll/:id/correct
   * Documented correction workflow for Approved/Finalized Payroll Runs
   */
  async correctPayrollRun(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to correct payroll.');
      }

      const { id } = req.params;
      const { reason = '', adjustmentAmount = 0 } = req.body || {};
      if (!reason || reason.trim().length < 5) {
        throw new ApiError(400, 'A detailed correction reason (minimum 5 characters) is required.');
      }

      const payroll = await Payroll.findById(id);
      if (!payroll) throw new ApiError(404, 'Payroll run not found.');
      if (!ctx.isSuperAdmin && ctx.hospitalId && payroll.hospital?.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized: Cross-hospital payroll correction is not permitted.');
      }

      if (!['approved', 'finalized', 'processed', 'partially_paid'].includes(payroll.status)) {
        throw new ApiError(400, `Documented correction applies only to approved/finalized payrolls (current status: '${payroll.status}').`);
      }

      const adj = Number(adjustmentAmount) || 0;
      const prevNet = Number(payroll.totalNet || 0);
      const nextNet = Math.max(0, Math.round((prevNet + adj) * 100) / 100);
      const paidSoFar = Number(payroll.totalPaid || 0);

      payroll.correctionHistory = payroll.correctionHistory || [];
      payroll.correctionHistory.push({
        reason: reason.trim(),
        adjustmentAmount: adj,
        previousTotalNet: prevNet,
        newTotalNet: nextNet,
        correctedBy: req.user?._id,
        correctedAt: new Date(),
      });
      payroll.totalNet = nextNet;
      payroll.totalRemaining = Math.max(0, Math.round((nextNet - paidSoFar) * 100) / 100);
      payroll.statusHistory.push({
        status: payroll.status,
        actionBy: req.user?._id,
        actionAt: new Date(),
        remarks: `Documented correction (${adj >= 0 ? '+' : ''}${adj}): ${reason.trim()}`,
      });

      await payroll.save();

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'CORRECT_PAYROLL',
        module: 'hr',
        resourceId: payroll.payrollId,
        hospital: payroll.hospital,
        status: 'SUCCESS',
        details: { payrollId: payroll.payrollId, adjustmentAmount: adj, previousTotalNet: prevNet, newTotalNet: nextNet, reason: reason.trim() },
      });

      return ApiResponse.success(res, 'Payroll correction recorded with audit trail', payroll);
    } catch (err) {
      logger.error('HR correctPayrollRun error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/hr/payroll/payments
   * Record Salary Payment Transaction with Verification & Audit Logging
   */
  async recordSalaryPayment(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to disburse salary payments.');
      }

      const payslipId = req.params.id || req.params.payslipId || req.body.payslipId;
      const {
        amount,
        paymentMethod = 'bank_transfer',
        paymentReference,
        paymentDate = new Date(),
        notes = '',
      } = req.body;

      if (!payslipId || amount === undefined || Number(amount) <= 0) {
        throw new ApiError(400, 'Valid payslipId and positive payment amount are required.');
      }

      if (!paymentReference || !paymentReference.trim()) {
        throw new ApiError(400, 'Authorized payment reference / transaction identifier is required.');
      }

      const isObjectId = mongoose.Types.ObjectId.isValid(payslipId);
      const payslip = await Payslip.findOne(isObjectId ? { $or: [{ _id: payslipId }, { payslipId }] } : { payslipId });

      if (!payslip) {
        throw new ApiError(404, 'Payslip not found.');
      }
      if (!ctx.isSuperAdmin && ctx.hospitalId && payslip.hospital?.toString() !== ctx.hospitalId.toString()) {
        throw new ApiError(403, 'Unauthorized: Cross-hospital salary payment is not permitted.');
      }

      if (payslip.payroll) {
        const parentPayroll = await Payroll.findById(payslip.payroll).select('status').lean();
        if (parentPayroll && !['approved', 'finalized', 'processed', 'partially_paid', 'paid'].includes(parentPayroll.status)) {
          throw new ApiError(400, `Cannot record payment for unapproved payroll (status: '${parentPayroll.status}').`);
        }
      }

      const duplicateRef = (payslip.paymentHistory || []).some(
        (p) => p.paymentReference && p.paymentReference.trim().toLowerCase() === paymentReference.trim().toLowerCase()
      );
      if (duplicateRef) {
        throw new ApiError(409, 'Duplicate payment reference detected for this payslip.');
      }

      if (payslip.paymentStatus === 'paid' && payslip.remainingAmount <= 0) {
        throw new ApiError(400, 'This payslip has already been fully paid.');
      }

      const paymentAmt = Number(amount);
      const currentRemaining = payslip.remainingAmount !== undefined ? payslip.remainingAmount : (payslip.netSalary - (payslip.amountPaid || 0));
      if (paymentAmt > currentRemaining + 0.01) {
        throw new ApiError(400, `Payment amount cannot exceed remaining balance of $${currentRemaining}.`);
      }
      payslip.amountPaid = (payslip.amountPaid || 0) + paymentAmt;
      payslip.remainingAmount = Math.max(0, parseFloat((payslip.netSalary - payslip.amountPaid).toFixed(2)));
      payslip.paymentMethod = paymentMethod;
      payslip.paymentReference = paymentReference.trim();
      payslip.paymentDate = new Date(paymentDate);

      if (payslip.amountPaid >= payslip.netSalary) {
        payslip.paymentStatus = 'paid';
        payslip.paidAt = new Date();
      } else {
        payslip.paymentStatus = 'partially_paid';
      }

      payslip.paymentHistory.push({
        amount: paymentAmt,
        paymentMethod,
        paymentReference: paymentReference.trim(),
        paymentDate: new Date(paymentDate),
        paidBy: req.user?._id,
        notes: notes.trim(),
      });

      await payslip.save();

      // Recalculate parent Payroll aggregates
      if (payslip.payroll) {
        const allPayslips = await Payslip.find({ payroll: payslip.payroll });
        let totalDisbursed = 0;
        let allPaid = true;
        allPayslips.forEach((p) => {
          totalDisbursed += (p.amountPaid || 0);
          if (p.paymentStatus !== 'paid') allPaid = false;
        });

        const payroll = await Payroll.findById(payslip.payroll);
        if (payroll) {
          payroll.totalPaid = parseFloat(totalDisbursed.toFixed(2));
          payroll.totalRemaining = Math.max(0, parseFloat((payroll.totalNet - totalDisbursed).toFixed(2)));
          if (allPaid && allPayslips.length > 0) {
            payroll.status = 'paid';
            payroll.paidAt = new Date();
          } else if (totalDisbursed > 0) {
            payroll.status = 'partially_paid';
          }
          await payroll.save();
        }
      }

      // Audit Log
      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'RECORD_SALARY_PAYMENT',
        module: 'hr',
        resourceId: payslip.payslipId,
        status: 'SUCCESS',
        details: {
          payslipId: payslip.payslipId,
          amount: paymentAmt,
          paymentReference: paymentReference.trim(),
          remainingAmount: payslip.remainingAmount,
          paymentStatus: payslip.paymentStatus,
        },
      });

      // Notify Employee
      try {
        await Notification.create({
          recipient: payslip.employee,
          title: 'Salary Payment Confirmed',
          message: `Your salary payout of $${paymentAmt.toLocaleString()} for ${payslip.periodName} has been processed via ${paymentMethod} (Ref: ${paymentReference.trim()}).`,
          type: 'payroll',
          module: 'hr',
          priority: 'medium',
          relatedId: payslip._id,
        });
      } catch (notifErr) {
        logger.warn('Failed to send payment notification:', notifErr.message);
      }

      return ApiResponse.success(res, 'Salary payment recorded successfully', {
        ...payslip.toObject(),
        payslip,
      });
    } catch (err) {
      logger.error('HR recordSalaryPayment error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payroll/payments
   * List Salary Payment Transactions
   */
  async getSalaryPayments(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view payment records.');
      }

      const { period, department = 'all', page = 1, limit = 50 } = req.query;
      const filter = { amountPaid: { $gt: 0 } };
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (period) filter.period = period;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');

      const payslips = await Payslip.find(filter)
        .populate('employee', 'firstName lastName email department designation employeeId')
        .sort({ paidAt: -1, updatedAt: -1 })
        .lean();

      return ApiResponse.success(res, 'Salary payments retrieved', payslips);
    } catch (err) {
      logger.error('HR getSalaryPayments error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payslips
   * List Itemized Payslips with Filters & Search (HR Admin)
   */
  async getPayslips(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view payslips.');
      }

      const { period, department = 'all', paymentStatus = 'all', search = '', page = 1, limit = 50 } = req.query;
      const filter = {};
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (period) filter.period = period;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (paymentStatus && paymentStatus !== 'all') filter.paymentStatus = paymentStatus;

      if (search && search.trim()) {
        const q = search.trim();
        const matchingUsers = await User.find({
          $or: [
            { firstName: { $regex: q, $options: 'i' } },
            { lastName: { $regex: q, $options: 'i' } },
            { employeeId: { $regex: q, $options: 'i' } },
          ],
        }).select('_id').lean();
        filter.$or = [
          { payslipId: { $regex: q, $options: 'i' } },
          { employee: { $in: matchingUsers.map((u) => u._id) } },
        ];
      }

      const p = Math.max(1, parseInt(page, 10));
      const l = Math.min(100, Math.max(1, parseInt(limit, 10)));
      const skip = (p - 1) * l;

      const [payslips, total] = await Promise.all([
        Payslip.find(filter)
          .populate('employee', 'firstName lastName email department designation employeeId hospitalBranch')
          .sort({ generatedAt: -1 })
          .skip(skip)
          .limit(l)
          .lean(),
        Payslip.countDocuments(filter),
      ]);

      return ApiResponse.success(res, 'Payslips retrieved', {
        payslips,
        pagination: { total, page: p, limit: l, totalPages: Math.ceil(total / l) },
      });
    } catch (err) {
      logger.error('HR getPayslips error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payslips/my-payslips
   * Employee Self-Service: View Own Finalized Payslips
   */
  async getMyPayslips(req, res, next) {
    try {
      const employeeId = req.user?._id;
      if (!employeeId) throw new ApiError(401, 'Authentication required.');

      const { month, year, period } = req.query || {};
      const filter = { employee: employeeId };
      if (req.user?.hospital || req.user?.hospitalId) {
        filter.hospital = req.user.hospital || req.user.hospitalId;
      }
      if (period && /^\d{4}-\d{2}$/.test(period)) {
        filter.period = period;
      } else if (year && month) {
        filter.period = `${year}-${String(month).padStart(2, '0')}`;
      } else if (year) {
        filter.period = new RegExp(`^${String(year).trim()}-`);
      }

      const payslips = await Payslip.find(filter)
        .populate('employee', 'firstName lastName email department designation employeeId')
        .populate('hospital', 'hospitalName address logo')
        .sort({ period: -1 })
        .lean();

      const sanitized = payslips.map((p) => ({
        ...p,
        bankDetails: maskBankAccount(p.bankDetails || p.bankAccount),
      }));

      return ApiResponse.success(res, 'My payslips retrieved', {
        payslips: sanitized,
        count: sanitized.length,
      });
    } catch (err) {
      logger.error('HR getMyPayslips error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payslips/:id
   * Get Full Payslip Details with Access Control
   */
  async getPayslipById(req, res, next) {
    try {
      const { id } = req.params;
      const ctx = await this._resolveContext(req);

      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const payslip = await Payslip.findOne(isObjectId ? { $or: [{ _id: id }, { payslipId: id }] } : { payslipId: id })
        .populate('employee', 'firstName lastName email department designation employeeId hospitalBranch phone')
        .populate('hospital', 'hospitalName address logo')
        .populate('payroll', 'payrollId status periodName')
        .lean();

      if (!payslip) {
        throw new ApiError(404, 'Payslip not found.');
      }

      // Access control: only authorized HR staff in same hospital or the owner employee may view
      const isOwner = req.user?._id && payslip.employee?._id && req.user._id.toString() === payslip.employee._id.toString();
      const sameHospital = ctx.isSuperAdmin || !ctx.hospitalId || !payslip.hospital?._id || payslip.hospital._id.toString() === ctx.hospitalId.toString();
      if (!isOwner && (!ctx.canAccessPayroll || !sameHospital)) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view another employee payslip.');
      }

      payslip.bankDetails = maskBankAccount(payslip.bankDetails || payslip.bankAccount);
      return ApiResponse.success(res, 'Payslip details retrieved', payslip);
    } catch (err) {
      logger.error('HR getPayslipById error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payroll/reports
   * Aggregated Compensation & Payroll Analytics
   */
  async getPayrollReports(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to view payroll reports.');
      }

      const { period, department = 'all', branch = 'all' } = req.query;
      const filter = {};
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (period) filter.period = period;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');
      if (branch && branch !== 'all') filter.hospitalBranch = branch;

      const [runs, payslips] = await Promise.all([
        Payroll.find(filter).sort({ period: -1 }).lean(),
        Payslip.find(filter).populate('employee', 'firstName lastName employeeId department designation').lean(),
      ]);

      let totalGross = 0;
      let totalDeductions = 0;
      let totalNet = 0;
      let totalPaid = 0;
      const deptExpenditure = {};
      const statusCounts = {};

      payslips.forEach((p) => {
        totalGross += (p.grossSalary || 0);
        totalDeductions += (p.grossSalary - p.netSalary || 0);
        totalNet += (p.netSalary || 0);
        totalPaid += (p.amountPaid || 0);

        const d = p.department || 'General Medicine';
        deptExpenditure[d] = (deptExpenditure[d] || 0) + (p.netSalary || 0);

        const st = p.paymentStatus || 'pending';
        statusCounts[st] = (statusCounts[st] || 0) + 1;
      });

      const report = {
        title: 'Institutional Payroll & Compensation Analytics',
        generatedAt: new Date().toISOString(),
        totalPayrollRuns: runs.length,
        totalPayslips: payslips.length,
        totalExpenditure: parseFloat(totalNet.toFixed(2)),
        deptBreakdown: deptExpenditure,
        totals: {
          grossSalary: parseFloat(totalGross.toFixed(2)),
          deductions: parseFloat(totalDeductions.toFixed(2)),
          netSalary: parseFloat(totalNet.toFixed(2)),
          amountPaid: parseFloat(totalPaid.toFixed(2)),
          remainingPayable: Math.max(0, parseFloat((totalNet - totalPaid).toFixed(2))),
        },
        departmentExpenditure: Object.keys(deptExpenditure).map((d) => ({
          department: d,
          netPayout: parseFloat(deptExpenditure[d].toFixed(2)),
        })),
        paymentStatusBreakdown: Object.keys(statusCounts).map((k) => ({
          status: k,
          count: statusCounts[k],
        })),
        recentRuns: runs.slice(0, 5),
      };

      return ApiResponse.success(res, 'Payroll report generated', report);
    } catch (err) {
      logger.error('HR getPayrollReports error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payroll/export
   * Export Payroll Run & Payslips to CSV
   */
  async exportPayrollCSV(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.canAccessPayroll) {
        throw new ApiError(403, 'Unauthorized: You do not have permission to export payroll.');
      }

      const { period, department = 'all' } = req.query;
      const filter = {};
      if (ctx.hospitalId) filter.hospital = ctx.hospitalId;
      if (period) filter.period = period;
      if (department && department !== 'all') filter.department = new RegExp(`^${department.trim()}$`, 'i');

      const payslips = await Payslip.find(filter)
        .populate('employee', 'firstName lastName employeeId department designation')
        .sort({ period: -1, department: 1 })
        .lean();

      const headers = [
        'Payslip ID',
        'Employee ID',
        'Employee Name',
        'Department',
        'Designation',
        'Period',
        'Base Salary',
        'Gross Salary',
        'Total Deductions',
        'Net Salary',
        'Amount Paid',
        'Remaining Amount',
        'Payment Status',
        'Payment Method',
        'Payment Reference',
        'Present Days',
        'Paid Leave Days',
        'Unpaid Leave Days',
      ];

      const rows = payslips.map((p) => {
        const empName = p.employee ? `${p.employee.firstName || ''} ${p.employee.lastName || ''}`.trim() : 'Staff';
        const empId = p.employee?.employeeId || 'EMP';
        const att = p.attendanceSummary || {};
        return [
          `"${p.payslipId || ''}"`,
          `"${empId}"`,
          `"${empName}"`,
          `"${p.department || ''}"`,
          `"${p.designation || ''}"`,
          `"${p.periodName || p.period || ''}"`,
          p.baseSalary || 0,
          p.grossSalary || 0,
          parseFloat(((p.grossSalary || 0) - (p.netSalary || 0)).toFixed(2)),
          p.netSalary || 0,
          p.amountPaid || 0,
          p.remainingAmount !== undefined ? p.remainingAmount : (p.netSalary - (p.amountPaid || 0)),
          `"${p.paymentStatus || 'pending'}"`,
          `"${p.paymentMethod || 'bank_transfer'}"`,
          `"${p.paymentReference || ''}"`,
          att.presentDays || 0,
          att.paidLeaveDays || 0,
          att.unpaidLeaveDays || 0,
        ].join(',');
      });

      const csvContent = [headers.join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=Payroll_Export_${period || 'All'}.csv`);
      return res.status(200).send(csvContent);
    } catch (err) {
      logger.error('HR exportPayrollCSV error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/payroll/settings
   * Fetch Payroll Configuration
   */
  async getPayrollSettings(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const hrConf = await HRSetting.findOne({ hospital: ctx.hospitalId }).lean();
      return ApiResponse.success(res, 'Payroll settings retrieved', hrConf?.payrollCycle || {
        frequency: 'monthly',
        payDay: 28,
        taxDeductionRate: 10,
      });
    } catch (err) {
      logger.error('HR getPayrollSettings error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/hr/payroll/settings
   * Update Payroll Operational Configurations
   */
  async updatePayrollSettings(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.isAdmin && !ctx.isHR) {
        throw new ApiError(403, 'Unauthorized: Only HR Administrators can modify payroll settings.');
      }

      const { frequency = 'monthly', payDay = 28, taxDeductionRate = 10 } = req.body;
      const hrConf = await HRSetting.findOneAndUpdate(
        { hospital: ctx.hospitalId },
        {
          $set: {
            'payrollCycle.frequency': frequency,
            'payrollCycle.payDay': Math.min(31, Math.max(1, Number(payDay))),
            'payrollCycle.taxDeductionRate': Math.min(50, Math.max(0, Number(taxDeductionRate))),
            lastUpdatedBy: req.user?._id,
          },
        },
        { new: true, upsert: true }
      );

      await AuditLog.create({
        user: req.user?._id,
        userEmail: req.user?.email || 'hr@hospital.org',
        action: 'UPDATE_PAYROLL_SETTINGS',
        module: 'hr',
        resourceId: String(hrConf._id),
        status: 'SUCCESS',
        details: { frequency, payDay, taxDeductionRate },
      });

      return ApiResponse.success(res, 'Payroll settings updated successfully', hrConf.payrollCycle);
    } catch (err) {
      logger.error('HR updatePayrollSettings error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/reports/summary
   * High-level Executive KPI Metrics for HR Reports Hub
   */
  async getHRReportsSummary(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const summary = await hrReportService.getReportsSummary(ctx, req.query);
      return ApiResponse.success(res, 'HR Reports summary loaded', summary);
    } catch (err) {
      logger.error('HR getHRReportsSummary error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/reports
   * Generate Aggregated HR and Payroll Reports across 8 Categories
   */
  async getHRReports(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const query = { ...req.query };

      // Backwards-compatibility aliases
      if (query.reportType === 'attendance_report') query.reportType = 'attendance_daily';
      if (query.reportType === 'leave_report') query.reportType = 'leave_summary';
      if (query.reportType === 'payroll_summary') query.reportType = 'payroll_monthly';

      const reportData = await hrReportService.generateReport(ctx, query);
      return ApiResponse.success(res, `${reportData.title} generated successfully`, reportData);
    } catch (err) {
      logger.error('HR getHRReports error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/reports/export
   * Export Filtered HR and Payroll Reports with Formula Injection Defense
   */
  async exportHRReport(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const query = { ...req.query };

      // Backwards-compatibility aliases
      if (query.reportType === 'attendance_report') query.reportType = 'attendance_daily';
      if (query.reportType === 'leave_report') query.reportType = 'leave_summary';
      if (query.reportType === 'payroll_summary') query.reportType = 'payroll_monthly';

      const exportResult = await hrReportService.exportReport(ctx, query);
      res.setHeader('Content-Type', exportResult.contentType || 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${exportResult.filename}"`);
      return res.status(200).send(exportResult.content);
    } catch (err) {
      logger.error('HR exportHRReport error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/hr/settings
   * Fetch Hospital HR Operational Configurations
   */
  async getHRSettings(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.hospitalId) {
        throw new ApiError(400, 'Hospital facility context could not be determined.');
      }

      let settings = await HRSetting.findOne({ hospital: ctx.hospitalId }).lean();
      if (!settings) {
        settings = await HRSetting.create({
          hospital: ctx.hospitalId,
          hospitalBranch: ctx.userBranch,
        });
      }

      return ApiResponse.success(res, 'HR settings retrieved', settings);
    } catch (err) {
      logger.error('HR getHRSettings error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/hr/settings
   * Update Hospital HR Operational Configurations
   */
  async updateHRSettings(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.isHR && !ctx.isAdmin) {
        throw new ApiError(403, 'Unauthorized: Only authorized HR staff or Hospital Admins can update HR settings.');
      }

      const settings = await HRSetting.findOneAndUpdate(
        { hospital: ctx.hospitalId },
        {
          $set: {
            ...req.body,
            lastUpdatedBy: req.user?._id,
          },
        },
        { upsert: true, new: true, runValidators: true }
      );

      return ApiResponse.success(res, 'HR settings updated successfully', settings);
    } catch (err) {
      logger.error('HR updateHRSettings error:', err);
      return next(err);
    }
  }
}

module.exports = new HRController();
