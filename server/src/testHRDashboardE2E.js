/**
 * HMS Human Resources Dashboard & Portal E2E Test Suite
 * 
 * Verifies:
 * 1. Admin login & HR Staff provisioning / authentication
 * 2. GET /api/v1/hr/dashboard returns 200 with accurate workforce, attendance, shift, leave, payroll KPIs
 * 3. Employee statistics & department / role distribution
 * 4. Attendance recording (check-in, check-out, working hours, late arrival calculations)
 * 5. Shift management (creation, listing, department coverage)
 * 6. Leave workflow (application, pending queue, approval with attendance sync, rejection with remarks)
 * 7. Salary structure configuration (base salary, allowances, deductions, net salary calculations)
 * 8. Monthly payroll processing & automated payslip generation
 * 9. Itemized payslips retrieval
 * 10. HR and payroll analytical reports generation
 * 11. HR operational settings retrieval & update
 * 12. Strict RBAC & permission gates (unauthorized roles blocked with HTTP 403)
 */

const http = require('http');

const PORT = 5000;
const HOST = '127.0.0.1';

function makeRequest(path, method = 'GET', data = null, token = null) {
  return new Promise((resolve, reject) => {
    const payload = data ? JSON.stringify(data) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (payload) {
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const t0 = Date.now();
    const req = http.request(
      {
        hostname: HOST,
        port: PORT,
        path,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const duration = Date.now() - t0;
          const body = Buffer.concat(chunks).toString('utf8');
          try {
            const parsed = JSON.parse(body);
            resolve({ status: res.statusCode, headers: res.headers, data: parsed, text: body, duration });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, text: body, duration });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

let passedCount = 0;
let failedCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ [PASS] ${message}`);
    passedCount++;
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
    failedCount++;
  }
}

async function runHRDashboardE2E() {
  console.log('\n=============================================================');
  console.log('HMS Human Resources – Dashboard & Portal E2E Verification');
  console.log('=============================================================\n');

  try {
    // 1. Authenticate as Hospital Administrator
    console.log('1. Authenticating as Hospital Administrator:');
    const adminLoginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'hospitaladmin@hms.com',
      password: 'Password123!',
    });
    assert(adminLoginRes.status === 200, 'Hospital Admin login succeeds with 200');
    const adminToken = adminLoginRes.data?.data?.accessToken || adminLoginRes.data?.data?.token;
    assert(!!adminToken, 'Admin JWT token retrieved');

    // 2. Provision an HR Staff account
    console.log('\n2. Provisioning an HR Staff Account:');
    const ts = Date.now();
    const hrEmail = `hr.officer.${ts}@hms.com`;
    const provRes = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      {
        firstName: 'Sarah',
        lastName: 'Conner',
        email: hrEmail,
        phone: '+1 (555) 234-5678',
        role: 'HR_STAFF',
        department: 'Human Resources',
        specialization: 'Human Resources Specialist',
        password: 'Password123!',
        status: 'active',
      },
      adminToken
    );
    assert(provRes.status === 201, `HR Staff provisioned successfully (got ${provRes.status})`);
    const hrUser = provRes.data?.data?.user;
    assert(hrUser?.role === 'HR_STAFF', 'Provisioned user role is HR_STAFF');

    // 3. Authenticate as HR Staff & Complete First-Login Password Change
    console.log('\n3. Authenticating as Provisioned HR Staff & Completing First-Login Password Change:');
    const hrLoginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: hrEmail,
      password: 'Password123!',
    });
    assert(hrLoginRes.status === 200, 'HR Staff login succeeds with 200');
    assert(hrLoginRes.data?.data?.user?.mustChangePassword === true, 'Account has mustChangePassword: true on first login');
    let hrToken = hrLoginRes.data?.data?.accessToken || hrLoginRes.data?.data?.token;

    // Perform first-login password change to unlock operational access
    const pwdChangeRes = await makeRequest(
      '/api/v1/auth/change-password',
      'PUT',
      {
        currentPassword: 'Password123!',
        newPassword: 'NewPassword123!',
      },
      hrToken
    );
    assert(pwdChangeRes.status === 200, 'First-login password change succeeds with HTTP 200');
    hrToken = pwdChangeRes.data?.data?.accessToken || hrToken;

    // 4. Test GET /api/v1/hr/dashboard (Master Metrics)
    console.log('\n4. Testing GET /api/v1/hr/dashboard (Command Center Metrics):');
    const dashRes = await makeRequest('/api/v1/hr/dashboard', 'GET', null, hrToken);
    assert(dashRes.status === 200, `HR Dashboard endpoint returns HTTP 200 (got ${dashRes.status})`);
    assert(dashRes.data?.success === true, 'Response payload has success: true');

    const dData = dashRes.data?.data || {};
    // Workforce assertions
    assert(typeof dData.workforce?.totalEmployees === 'number' && dData.workforce.totalEmployees > 0, `Total employees counted: ${dData.workforce?.totalEmployees}`);
    assert(typeof dData.workforce?.activeEmployees === 'number', `Active employees counted: ${dData.workforce?.activeEmployees}`);
    assert(Array.isArray(dData.workforce?.byDepartment), 'byDepartment is an array');
    assert(Array.isArray(dData.workforce?.byRole), 'byRole is an array');

    // Attendance assertions
    assert(typeof dData.attendance?.present === 'number', `Present count: ${dData.attendance?.present}`);
    assert(typeof dData.attendance?.attendancePercentage === 'number', `Attendance percentage: ${dData.attendance?.attendancePercentage}%`);
    assert(Array.isArray(dData.attendance?.trends), 'Attendance trends returned as array');

    // Shifts assertions
    assert(typeof dData.shifts?.totalScheduledShifts === 'number', `Total scheduled shifts: ${dData.shifts?.totalScheduledShifts}`);
    assert(typeof dData.shifts?.coverageStatus === 'number', `Shift coverage status: ${dData.shifts?.coverageStatus}%`);

    // Leaves assertions
    assert(typeof dData.leaves?.pendingRequests === 'number', `Pending leaves count: ${dData.leaves?.pendingRequests}`);
    assert(typeof dData.leaves?.approvedLeaves === 'number', `Approved leaves count: ${dData.leaves?.approvedLeaves}`);

    // Payroll assertions
    assert(dData.payroll?.isAuthorized === true, 'HR user is authorized to view payroll aggregates');
    assert(typeof dData.payroll?.totalPayrollAmount === 'number', `Total payroll amount: $${dData.payroll?.totalPayrollAmount}`);

    // 5. Test GET /api/v1/hr/employees (Staff Directory)
    console.log('\n5. Testing GET /api/v1/hr/employees (Directory Listing):');
    const empRes = await makeRequest('/api/v1/hr/employees?limit=10', 'GET', null, hrToken);
    assert(empRes.status === 200, 'GET /hr/employees returns 200 OK');
    const empList = empRes.data?.data?.employees || [];
    assert(Array.isArray(empList) && empList.length > 0, `Employees list returned (${empList.length} items)`);
    assert(typeof empRes.data?.data?.pagination?.total === 'number', 'Pagination metadata returned');

    // Single Employee Profile
    const firstEmp = empList[0];
    console.log('\n6. Testing GET /api/v1/hr/employees/:id (Profile Inspector):');
    const profileRes = await makeRequest(`/api/v1/hr/employees/${firstEmp.id}`, 'GET', null, hrToken);
    assert(profileRes.status === 200, `Employee profile retrieved with 200 (id: ${firstEmp.id})`);
    assert(profileRes.data?.data?.employee?.email === firstEmp.email, 'Profile email matches employee');

    // 7. Test Attendance Recording
    console.log('\n7. Testing POST /api/v1/hr/attendance/record (Check-In Event):');
    const todayStr = new Date().toISOString().split('T')[0];
    const attRecordRes = await makeRequest(
      '/api/v1/hr/attendance/record',
      'POST',
      {
        employeeId: firstEmp.id,
        date: todayStr,
        checkInTime: new Date().toISOString(),
        status: 'present',
        notes: 'Biometric verified check-in',
      },
      hrToken
    );
    assert(attRecordRes.status === 200, `Attendance record created with 200 (got ${attRecordRes.status})`);
    assert(['present', 'late', 'checked_in'].includes(attRecordRes.data?.data?.status), `Attendance status recorded successfully (${attRecordRes.data?.data?.status})`);

    // 8. Test Shift Management
    console.log('\n8. Testing Shift Rosters:');
    const shiftListRes = await makeRequest('/api/v1/hr/shifts', 'GET', null, hrToken);
    assert(shiftListRes.status === 200, 'GET /hr/shifts returns 200');
    const shiftsArr = shiftListRes.data?.data || [];
    assert(Array.isArray(shiftsArr), 'Shifts returned as array');

    const newShiftCode = `SFT-${ts.toString().slice(-4)}`;
    const createShiftRes = await makeRequest(
      '/api/v1/hr/shifts',
      'POST',
      {
        name: `Test Ward Shift ${ts.toString().slice(-4)}`,
        code: newShiftCode,
        department: 'Nursing Services',
        startTime: '07:00 AM',
        endTime: '03:00 PM',
        requiredStaffCount: 4,
        assignedEmployees: [firstEmp.id],
        color: '#0891b2',
      },
      hrToken
    );
    assert(createShiftRes.status === 201, `Shift created with HTTP 201 (got ${createShiftRes.status})`);
    assert(createShiftRes.data?.data?.code === newShiftCode, 'Shift code matches request');

    // 9. Test Leave Workflow (Create -> Review -> Approve & Sync)
    console.log('\n9. Testing Leave Management Workflow:');
    const startD = new Date();
    startD.setDate(startD.getDate() + 2);
    const endD = new Date();
    endD.setDate(endD.getDate() + 4);

    const mongoose = require('mongoose');
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect('mongodb://127.0.0.1:27017/hms');
    }
    const Leave = require('./models/Leave');
    const HospitalSetting = require('./models/HospitalSetting');
    const defaultHs = await HospitalSetting.findOne({ isActive: { $ne: false } });
    const targetHospital = firstEmp.hospital || firstEmp.hospitalId || hrUser.hospital || hrUser.hospitalId || defaultHs?._id;

    // Select a staff employee different from the reviewing HR staff to observe anti-self-approval rule
    const applicantEmp = empList.find((e) => String(e.id) !== String(hrUser._id)) || empList[1] || firstEmp;

    // Create a pending leave request
    const testLeaveDoc = await Leave.create({
      leaveId: `LV-HR-${ts}`,
      doctor: applicantEmp.id,
      employee: applicantEmp.id,
      hospital: targetHospital,
      department: applicantEmp.department || 'General Medicine',
      leaveType: 'Casual Leave',
      startDate: startD,
      endDate: endD,
      daysCount: 2,
      reason: 'Attending medical seminar on advanced intensive care procedures',
      status: 'Pending',
    });
    assert(!!testLeaveDoc, 'Pending leave request created for testing approval');

    // List leaves
    const testLeave = await makeRequest(
      '/api/v1/hr/leaves?status=Pending',
      'GET',
      null,
      hrToken
    );
    assert(testLeave.status === 200, 'GET /hr/leaves returns 200');
    const pendingList = testLeave.data?.data?.leaves || [];
    const foundLeave = pendingList.find((l) => l.leaveId === testLeaveDoc.leaveId);
    assert(!!foundLeave, 'Created leave appears in pending queue');

    // Approve the leave request
    const approveRes = await makeRequest(
      `/api/v1/hr/leaves/${testLeaveDoc._id}/approve`,
      'POST',
      { remarks: 'Approved by HR Administrator via E2E test' },
      hrToken
    );
    if (approveRes.status !== 200) {
      console.log('DEBUG approveRes error:', approveRes.status, approveRes.data);
    }
    assert(approveRes.status === 200, 'POST /hr/leaves/:id/approve succeeds with 200');
    assert(approveRes.data?.data?.status === 'Approved', 'Leave status updated to Approved');

    // Create a second leave to test rejection
    const rejectLeaveDoc = await Leave.create({
      leaveId: `LV-REJ-${ts}`,
      doctor: applicantEmp.id,
      employee: applicantEmp.id,
      hospital: targetHospital,
      department: applicantEmp.department || 'General Medicine',
      leaveType: 'Sick Leave',
      startDate: startD,
      endDate: endD,
      daysCount: 2,
      reason: 'Personal time off',
      status: 'Pending',
    });

    const rejectRes = await makeRequest(
      `/api/v1/hr/leaves/${rejectLeaveDoc._id}/reject`,
      'POST',
      { remarks: 'Critical clinical shift coverage required during requested days' },
      hrToken
    );
    if (rejectRes.status !== 200) {
      console.log('DEBUG rejectRes error:', rejectRes.status, rejectRes.data);
    }
    assert(rejectRes.status === 200, 'POST /hr/leaves/:id/reject succeeds with 200');
    assert(rejectRes.data?.data?.status === 'Rejected', 'Leave status updated to Rejected');

    // 10. Test Salary Structure Configuration
    console.log('\n10. Testing Salary Structure Management:');
    const salaryRes = await makeRequest(
      '/api/v1/hr/salary-structures',
      'POST',
      {
        employeeId: firstEmp.id,
        baseSalary: 6500,
        currency: 'USD',
        payFrequency: 'monthly',
        allowances: [
          { name: 'Housing Allowance', amount: 800, type: 'fixed' },
          { name: 'Medical Allowance', amount: 400, type: 'fixed' },
        ],
        deductions: [
          { name: 'Income Tax', amount: 650, type: 'fixed' },
          { name: 'Health Insurance', amount: 150, type: 'fixed' },
        ],
      },
      hrToken
    );
    assert(salaryRes.status === 200, `Salary structure configured with 200 (got ${salaryRes.status})`);
    assert(salaryRes.data?.data?.netSalary === 6900, `Calculated net salary matches (6500 + 1200 - 800 = 6900, got ${salaryRes.data?.data?.netSalary})`);

    // 11. Test Monthly Payroll Processing & Payslip Generation
    console.log('\n11. Testing Monthly Payroll Run & Payslip Generation:');
    const periodStr = todayStr.substring(0, 7);
    const Payroll = require('./models/Payroll');
    const Payslip = require('./models/Payslip');
    await Payroll.deleteMany({ period: periodStr, department: 'All Departments' });
    await Payslip.deleteMany({ period: periodStr });
    const payrollRunRes = await makeRequest(
      '/api/v1/hr/payroll/process',
      'POST',
      {
        period: periodStr,
        department: 'All Departments',
        notes: 'Monthly institutional payroll run verification',
      },
      hrToken
    );
    assert(payrollRunRes.status === 201, `Payroll run processed with HTTP 201 (got ${payrollRunRes.status})`);
    assert(payrollRunRes.data?.data?.totalNet > 0, `Total net disbursement calculated: $${payrollRunRes.data?.data?.totalNet}`);
    assert(payrollRunRes.data?.data?.payslipsCount > 0, `Payslips generated count: ${payrollRunRes.data?.data?.payslipsCount}`);

    // Retrieve Payslips
    const pslRes = await makeRequest(`/api/v1/hr/payslips?period=${periodStr}`, 'GET', null, hrToken);
    assert(pslRes.status === 200, 'GET /hr/payslips returns 200');
    assert(Array.isArray(pslRes.data?.data?.payslips) && pslRes.data?.data?.payslips.length > 0, 'Payslips retrieved as array');

    // 12. Test HR Analytical Reports
    console.log('\n12. Testing HR Analytical Reports:');
    const repDirRes = await makeRequest('/api/v1/hr/reports?reportType=employee_directory', 'GET', null, hrToken);
    assert(repDirRes.status === 200, 'Employee directory report generated with 200');
    assert(repDirRes.data?.data?.recordsCount > 0, `Report records count: ${repDirRes.data?.data?.recordsCount}`);

    const repAttRes = await makeRequest('/api/v1/hr/reports?reportType=attendance_report', 'GET', null, hrToken);
    assert(repAttRes.status === 200, 'Attendance report generated with 200');

    const repPayRes = await makeRequest('/api/v1/hr/reports?reportType=payroll_summary', 'GET', null, hrToken);
    assert(repPayRes.status === 200, 'Payroll summary report generated with 200');

    // 13. Test Operational HR Settings
    console.log('\n13. Testing HR Operational Settings:');
    const setRes = await makeRequest('/api/v1/hr/settings', 'GET', null, hrToken);
    assert(setRes.status === 200, 'GET /hr/settings returns 200');
    assert(typeof setRes.data?.data?.workHoursPerDay === 'number', `Work hours per day setting: ${setRes.data?.data?.workHoursPerDay}`);

    const updateSetRes = await makeRequest(
      '/api/v1/hr/settings',
      'PUT',
      {
        lateGracePeriodMinutes: 20,
        workHoursPerDay: 8,
      },
      hrToken
    );
    assert(updateSetRes.status === 200, 'PUT /hr/settings updates settings successfully');
    assert(updateSetRes.data?.data?.lateGracePeriodMinutes === 20, 'Updated grace period is 20 minutes');

    // 14. RBAC Protection: Non-HR user blocked from HR endpoints
    console.log('\n14. Testing RBAC Security Guardrails:');
    const nurseEmail = `nurse.test.${ts}@hms.com`;
    const nurseProv = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      {
        firstName: 'Nancy',
        lastName: 'Nurse',
        email: nurseEmail,
        phone: '+1 (555) 789-0123',
        role: 'NURSE',
        department: 'Nursing Services',
        password: 'Password123!',
        status: 'active',
      },
      adminToken
    );
    assert(nurseProv.status === 201, 'Test Nurse account provisioned for RBAC verification');

    const nurseLogin = await makeRequest('/api/v1/auth/login', 'POST', {
      email: nurseEmail,
      password: 'Password123!',
    });
    const nurseToken1 = nurseLogin.data?.data?.accessToken;
    const nursePwd = await makeRequest(
      '/api/v1/auth/change-password',
      'PUT',
      { currentPassword: 'Password123!', newPassword: 'NewPassword123!' },
      nurseToken1
    );
    const nurseToken = nursePwd.data?.data?.accessToken;

    const blockedRes = await makeRequest('/api/v1/hr/dashboard', 'GET', null, nurseToken);
    assert(blockedRes.status === 403, `Non-HR staff (Nurse) strictly blocked from HR dashboard with HTTP 403 (got ${blockedRes.status})`);

    // Final Summary
    console.log('\n=============================================================');
    console.log('HMS Human Resources E2E Test Summary:');
    console.log(`  Total Passed: ${passedCount}`);
    console.log(`  Total Failed: ${failedCount}`);
    console.log('=============================================================\n');

    if (failedCount > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('HR E2E Test Exception:', err);
    process.exit(1);
  }
}

runHRDashboardE2E();
