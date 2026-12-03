/**
 * Payroll Calculation & Security Helpers
 *
 * Pure, configurable payroll breakdown calculations integrated with
 * verified attendance, approved leaves, mid-month proration, and
 * bank account masking. Never hardcodes salary amounts.
 */

const { summarizeAttendanceForPayroll } = require('./attendanceHelpers');

function round2(val) {
  return Math.round((Number(val) || 0) * 100) / 100;
}

/**
 * Mask bank account numbers so full account numbers are not exposed unnecessarily.
 */
function maskBankAccount(bankAccount) {
  if (!bankAccount || typeof bankAccount !== 'object') return {};
  const acc = String(bankAccount.accountNumber || '').trim();
  const masked = acc.length > 4
    ? `${'*'.repeat(acc.length - 4)}${acc.slice(-4)}`
    : acc
      ? '****'
      : '';
  return {
    bankName: bankAccount.bankName || '',
    accountHolderName: bankAccount.accountHolderName || '',
    accountNumberMasked: masked,
    ifscOrSwift: bankAccount.ifscOrSwift || '',
  };
}

/**
 * Calculate proration factor [0, 1] when an employee joins or exits mid-month.
 */
function calculateProrationFactor(employee, startDate, endDate) {
  const periodStartMs = new Date(startDate).getTime();
  const periodEndMs = new Date(endDate).getTime();
  if (Number.isNaN(periodStartMs) || Number.isNaN(periodEndMs) || periodEndMs <= periodStartMs) {
    return 1;
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const totalPeriodDays = Math.max(1, Math.round((periodEndMs - periodStartMs) / msPerDay));

  let effectiveStartMs = periodStartMs;
  let effectiveEndMs = periodEndMs;

  if (employee?.joiningDate) {
    const joinMs = new Date(employee.joiningDate).getTime();
    if (!Number.isNaN(joinMs) && joinMs > effectiveStartMs) {
      effectiveStartMs = joinMs;
    }
  }

  const exitDate = employee?.terminationDate || employee?.resignationDate || null;
  if (exitDate) {
    const exitMs = new Date(exitDate).getTime();
    if (!Number.isNaN(exitMs) && exitMs < effectiveEndMs) {
      effectiveEndMs = exitMs;
    }
  }

  if (effectiveEndMs < effectiveStartMs) return 0;
  const activeDays = Math.min(totalPeriodDays, Math.max(1, Math.round((effectiveEndMs - effectiveStartMs) / msPerDay)));
  if (activeDays >= totalPeriodDays) return 1;
  return round2(activeDays / totalPeriodDays);
}

/**
 * Calculate complete transparent payroll breakdown for an employee with an active SalaryStructure.
 */
function calculateEmployeePayrollBreakdown({
  employee,
  salaryStructure,
  attendanceRecords = [],
  approvedLeaves = [],
  totalWorkingDays = 22,
  startDate,
  endDate,
  hrSetting = null,
}) {
  const safeWorkingDays = Math.max(1, Number(totalWorkingDays) || 22);
  const prorationFactor = calculateProrationFactor(employee, startDate, endDate);
  const rawBase = Number(salaryStructure?.baseSalary || 0);
  const baseSalary = round2(rawBase * prorationFactor);

  const { presentDays, totalHours, overtimeHours } = summarizeAttendanceForPayroll(attendanceRecords);

  // Only Approved leaves count; Pending/Rejected/Cancelled are never treated as approved
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  for (const lv of approvedLeaves) {
    if (lv.status && lv.status !== 'Approved') continue;
    const lDays = Number(lv.daysCount) || 1;
    if (lv.isPaid === false || (lv.leaveType && lv.leaveType.toLowerCase().includes('unpaid'))) {
      unpaidLeaveDays += lDays;
    } else {
      paidLeaveDays += lDays;
    }
  }

  // Allowances (configured on SalaryStructure)
  let allowTotal = 0;
  const itemizedAllowances = [];
  for (const a of (salaryStructure?.allowances || [])) {
    const rawAmt = a.type === 'percentage'
      ? (baseSalary * (Number(a.amount) || 0)) / 100
      : (Number(a.amount) || 0) * prorationFactor;
    const amt = round2(rawAmt);
    allowTotal += amt;
    itemizedAllowances.push({ name: a.name, amount: amt });
  }

  // Overtime compensation only when supported by policy and overtimeHours > 0
  const overtimeSupported = hrSetting?.overtimeEnabled !== false;
  let overtimePay = 0;
  if (overtimeSupported && overtimeHours > 0) {
    const multiplier = Number(hrSetting?.overtimeMultiplier) || 1.5;
    const hourlyRate = (rawBase / (safeWorkingDays * 8)) * multiplier;
    overtimePay = round2(hourlyRate * overtimeHours);
    if (overtimePay > 0) {
      itemizedAllowances.push({ name: `Approved Overtime (${round2(overtimeHours)} hrs)`, amount: overtimePay });
      allowTotal += overtimePay;
    }
  }

  const grossSalary = round2(baseSalary + allowTotal);

  // Deductions (configured on SalaryStructure)
  let deductTotal = 0;
  const itemizedDeductions = [];
  for (const d of (salaryStructure?.deductions || [])) {
    const rawAmt = d.type === 'percentage'
      ? (grossSalary * (Number(d.amount) || 0)) / 100
      : (Number(d.amount) || 0) * prorationFactor;
    const amt = round2(rawAmt);
    deductTotal += amt;
    itemizedDeductions.push({ name: d.name, amount: amt });
  }

  // Unpaid leave deduction only (avoids double deduction for absent days + unpaid leave)
  const dailyRate = rawBase / safeWorkingDays;
  const unpaidLeaveDeduction = round2(dailyRate * unpaidLeaveDays);
  if (unpaidLeaveDeduction > 0) {
    itemizedDeductions.push({ name: `Unpaid Leave (${unpaidLeaveDays} days)`, amount: unpaidLeaveDeduction });
    deductTotal += unpaidLeaveDeduction;
  }

  const totalDeductions = round2(deductTotal);
  const netSalary = Math.max(0, round2(grossSalary - totalDeductions));
  const payableDays = Math.max(0, round2(safeWorkingDays * prorationFactor - unpaidLeaveDays));

  return {
    baseSalary,
    prorationFactor,
    itemizedAllowances,
    totalAllowances: round2(allowTotal),
    overtimePay,
    grossSalary,
    itemizedDeductions,
    totalDeductions,
    netSalary,
    attendanceSummary: {
      workingDays: safeWorkingDays,
      presentDays,
      paidLeaveDays,
      unpaidLeaveDays,
      payableDays,
      totalHours: round2(totalHours),
      overtimeHours: round2(overtimeHours),
      unpaidLeaveDeduction,
      prorationFactor,
    },
  };
}

module.exports = {
  round2,
  maskBankAccount,
  calculateProrationFactor,
  calculateEmployeePayrollBreakdown,
};
