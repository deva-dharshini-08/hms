/**
 * Centralized Attendance & Payroll Eligibility Policy
 *
 * Single source of truth for determining which HMS roles and user accounts
 * are eligible for staff self-attendance, face enrollment, and payroll.
 * Patient accounts are strictly excluded.
 */

const ELIGIBLE_STAFF_ROLES = new Set([
  'DOCTOR',
  'NURSE',
  'RECEPTIONIST',
  'HOSPITAL_ADMIN',
  'PHARMACIST',
  'LAB_TECHNICIAN',
  'RADIOLOGIST',
  'RADIOLOGY_STAFF',
  'OT_STAFF',
  'BILLING_STAFF',
  'INSURANCE_STAFF',
  'HR_STAFF',
  'INVENTORY_STAFF',
  'BLOOD_BANK_STAFF',
  'EMERGENCY_STAFF',
]);

function normalizeUserRole(user) {
  if (!user) return '';
  const raw =
    user.roleName ||
    (user.role && typeof user.role === 'object' ? user.role.name : user.role) ||
    '';
  return String(raw).trim().toUpperCase();
}

/**
 * Determine if a user account is eligible for staff attendance & My Payslips.
 * - PATIENT accounts are never eligible.
 * - SUPER_ADMIN is eligible only when tied to a specific hospital as an employee.
 * - All active non-patient hospital staff roles are eligible.
 */
function isAttendanceEligibleUser(user) {
  if (!user) return false;
  const role = normalizeUserRole(user);
  if (!role || role === 'PATIENT') return false;
  if (user.isActive === false || ['inactive', 'terminated', 'resigned'].includes(user.status)) {
    return false;
  }
  if (role === 'SUPER_ADMIN') {
    return Boolean(user.hospital || user.hospitalId);
  }
  return ELIGIBLE_STAFF_ROLES.has(role) || role !== 'PATIENT';
}

/**
 * Determine if a user account is eligible for hospital payroll processing.
 */
function isPayrollEligibleUser(user) {
  if (!isAttendanceEligibleUser(user)) return false;
  const role = normalizeUserRole(user);
  if (role === 'SUPER_ADMIN' && !(user.hospital || user.hospitalId)) {
    return false;
  }
  return true;
}

module.exports = {
  ELIGIBLE_STAFF_ROLES,
  normalizeUserRole,
  isAttendanceEligibleUser,
  isPayrollEligibleUser,
};
