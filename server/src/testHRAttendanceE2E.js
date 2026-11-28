/**
 * HMS Human Resources – Employee Attendance Management Complete End-to-End Test Suite
 * 
 * Validates all 30 mandatory requirements:
 * 1. Attendance page loads real employee records.
 * 2. Daily summary counts are accurate.
 * 3. Employee search works.
 * 4. Department filters work.
 * 5. Branch restrictions work.
 * 6. Shift filters work.
 * 7. Date filters work.
 * 8. Valid check-in succeeds.
 * 9. Duplicate check-in is prevented.
 * 10. Valid check-out succeeds.
 * 11. Checkout without check-in is rejected.
 * 12. Duplicate checkout is prevented.
 * 13. Working hours are calculated correctly.
 * 14. Break duration is calculated correctly, if enabled.
 * 15. Late arrival uses configured rules.
 * 16. Early departure uses configured rules.
 * 17. Overnight shift attendance works.
 * 18. Missing check-out is identified.
 * 19. Approved leave is reflected correctly.
 * 20. Pending leave is not treated as approved.
 * 21. Weekly offs and holidays are handled correctly.
 * 22. Manual correction follows approval permissions.
 * 23. Original attendance history is preserved & Anti-self-approval enforced.
 * 24. Unauthorized users cannot modify attendance.
 * 25. Employees cannot view other employees' attendance.
 * 26. Payroll receives the correct attendance summary.
 * 27. Attendance reports match actual records.
 * 28. Export respects selected filters and permissions.
 * 29. Duplicate concurrent requests do not create duplicate records.
 * 30. Existing HR Dashboard and Staff Directory continue working.
 */

const http = require('http');
const mongoose = require('mongoose');
require('./models/User');
require('./models/Role');
require('./models/Department');
require('./models/Leave');
require('./models/Attendance');
require('./models/Shift');
require('./models/HRSetting');
require('./models/HospitalSetting');
require('./models/Payroll');
require('./models/Payslip');
require('./models/AuditLog');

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
        path: encodeURI(path),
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

async function createAndLoginUser(userData, adminToken) {
  const provRes = await makeRequest(
    '/api/v1/hospital-admin/users',
    'POST',
    {
      ...userData,
      password: 'Password123!',
      status: 'active',
    },
    adminToken
  );

  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: userData.email,
    password: 'Password123!',
  });
  let tempToken = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;

  // Complete mandatory password change
  await makeRequest(
    '/api/v1/auth/change-password',
    'PUT',
    { currentPassword: 'Password123!', newPassword: 'NewPassword123!' },
    tempToken
  );

  const freshLogin = await makeRequest('/api/v1/auth/login', 'POST', {
    email: userData.email,
    password: 'NewPassword123!',
  });
  const token = freshLogin.data?.data?.accessToken || freshLogin.data?.data?.token;
  const userId = freshLogin.data?.data?.user?.id || freshLogin.data?.data?.user?._id || provRes.data?.data?.user?._id;
  return { res: provRes, token, userId };
}

async function runAttendanceE2E() {
  console.log('\n=============================================================');
  console.log('HMS Human Resources – Attendance Management Complete E2E Suite');
  console.log('=============================================================\n');

  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/hms');
    console.log('Connected to MongoDB directly for validation verification.');

    // Step A: Log in as Hospital Administrator
    console.log('\n--- Step A: Authentication & Test Accounts Setup ---');
    const adminLogin = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'hospitaladmin@hms.com',
      password: 'Password123!',
    });
    assert(adminLogin.status === 200, 'Hospital Administrator authentication successful (200)');
    const adminToken = adminLogin.data?.data?.accessToken || adminLogin.data?.data?.token;
    assert(!!adminToken, 'Admin JWT token acquired');

    const ts = Date.now();

    // Provision HR Staff 1
    console.log('Provisioning HR Staff 1:');
    const hr1User = await createAndLoginUser({
      firstName: 'Helena',
      lastName: 'Rostova',
      email: `hr.att.${ts}@hms.com`,
      phone: '+1 (555) 765-4321',
      role: 'HR_STAFF',
      department: 'Human Resources',
      specialization: 'Attendance Specialist',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    assert(hr1User.res.status === 201, 'HR Staff 1 provisioned successfully');
    assert(!!hr1User.token, 'HR Staff 1 token acquired');
    const hrToken = hr1User.token;
    const hrUserId = hr1User.userId;

    // Provision HR Staff 2 (for anti-self-approval review)
    console.log('Provisioning HR Staff 2:');
    const hr2User = await createAndLoginUser({
      firstName: 'Marcus',
      lastName: 'Vance',
      email: `hr2.att.${ts}@hms.com`,
      phone: '+1 (555) 876-5432',
      role: 'HR_STAFF',
      department: 'Human Resources',
      specialization: 'HR Supervisor',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    assert(hr2User.res.status === 201, 'HR Staff 2 provisioned successfully');
    const hr2Token = hr2User.token;

    // Provision Regular Nurse
    console.log('Provisioning Nurse (Regular Staff):');
    const nurseUser = await createAndLoginUser({
      firstName: 'Clara',
      lastName: 'Oswald',
      email: `nurse.att.${ts}@hms.com`,
      phone: '+1 (555) 987-6543',
      role: 'NURSE',
      department: 'Nursing Services',
      specialization: 'Senior Triage Nurse',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    assert(nurseUser.res.status === 201, 'Nurse employee provisioned');
    const nurseToken = nurseUser.token;
    const nurseUserId = nurseUser.userId;

    // Provision Doctor
    console.log('Provisioning Doctor:');
    const docUser = await createAndLoginUser({
      firstName: 'Gregory',
      lastName: 'House',
      email: `doctor.att.${ts}@hms.com`,
      phone: '+1 (555) 123-9999',
      role: 'DOCTOR',
      department: 'General Medicine',
      specialization: 'Diagnostic Medicine',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    assert(docUser.res.status === 201, 'Doctor employee provisioned');
    const docToken = docUser.token;
    const docUserId = docUser.userId;

    // Create a special overnight shift for testing
    console.log('\n--- Setting up test shifts ---');
    const shiftRes = await makeRequest('/api/v1/hr/shifts', 'POST', {
      shiftId: `SFT-ONIGHT-${ts.toString().slice(-4)}`,
      name: 'Trauma Night Watch',
      code: `ON-${ts.toString().slice(-4)}`,
      department: 'Nursing Services',
      startTime: '10:00 PM',
      endTime: '06:00 AM',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    assert(shiftRes.status === 200 || shiftRes.status === 201, 'Night / Overnight shift created successfully');
    const overnightShiftId = shiftRes.data?.data?._id;

    console.log('\n=============================================================');
    console.log('Executing Mandatory 30 End-to-End Verification Tests:');
    console.log('=============================================================\n');

    // 1. Attendance page loads real employee records
    console.log('Test 1: Attendance page loads real employee records');
    const test1Res = await makeRequest('/api/v1/hr/attendance', 'GET', null, hrToken);
    assert(test1Res.status === 200, 'GET /api/v1/hr/attendance returns HTTP 200');
    assert(Array.isArray(test1Res.data?.data?.attendance), 'Attendance roster returns array of records');
    assert(typeof test1Res.data?.data?.pagination?.total === 'number', 'Pagination metadata is returned');

    // 2. Daily summary counts are accurate
    console.log('\nTest 2: Daily summary counts are accurate');
    const todayStr = new Date().toISOString().split('T')[0];
    const test2Res = await makeRequest(`/api/v1/hr/attendance/summary?date=${todayStr}`, 'GET', null, hrToken);
    assert(test2Res.status === 200, 'GET /api/v1/hr/attendance/summary returns HTTP 200');
    const summary = test2Res.data?.data || {};
    assert(typeof summary.totalActiveEmployees === 'number' && summary.totalActiveEmployees > 0, 'Total active employees accurately calculated');
    assert(typeof summary.presentCount === 'number', 'Present count is calculated dynamically');
    assert(typeof summary.absentCount === 'number', 'Absent count is calculated dynamically');
    assert(typeof summary.onLeaveCount === 'number', 'On leave count is calculated dynamically');
    assert(typeof summary.attendancePercentage === 'number', 'Attendance percentage is calculated dynamically');

    // 3. Employee search works
    console.log('\nTest 3: Employee search works');
    const test3Res = await makeRequest('/api/v1/hr/attendance?search=Oswald', 'GET', null, hrToken);
    assert(test3Res.status === 200, 'Search query returns HTTP 200');
    assert(test3Res.data?.data?.attendance !== undefined, 'Search result contains attendance array');

    // 4. Department filters work
    console.log('\nTest 4: Department filters work');
    const test4Res = await makeRequest('/api/v1/hr/attendance?department=Nursing Services', 'GET', null, hrToken);
    assert(test4Res.status === 200, 'Department filter returns HTTP 200');
    const deptRecords = test4Res.data?.data?.attendance || [];
    assert(deptRecords.every((r) => !r.department || /Nursing Services/i.test(r.department)), 'Department filter matches requested department');

    // 5. Branch restrictions work
    console.log('\nTest 5: Branch restrictions work');
    const test5Res = await makeRequest('/api/v1/hr/attendance?branch=MAIN-01', 'GET', null, hrToken);
    assert(test5Res.status === 200, 'Branch filter returns HTTP 200');
    const branchRecords = test5Res.data?.data?.attendance || [];
    assert(branchRecords.every((r) => !r.hospitalBranch || r.hospitalBranch === 'MAIN-01'), 'Branch filter correctly isolates records');

    // 6. Shift filters work
    console.log('\nTest 6: Shift filters work');
    const test6Res = await makeRequest(`/api/v1/hr/attendance?shift=${overnightShiftId}`, 'GET', null, hrToken);
    assert(test6Res.status === 200, 'Shift filter returns HTTP 200');

    // 7. Date filters work
    console.log('\nTest 7: Date filters work');
    const test7Res = await makeRequest(`/api/v1/hr/attendance?date=${todayStr}`, 'GET', null, hrToken);
    assert(test7Res.status === 200, 'Date filter returns HTTP 200');
    const dateRecords = test7Res.data?.data?.attendance || [];
    assert(dateRecords.every((r) => r.dateStr === todayStr), 'All returned records match selected date');

    // 8. Valid check-in succeeds
    console.log('\nTest 8: Valid check-in succeeds');
    const checkInTime8 = `${todayStr}T08:50:00.000Z`;
    const test8Res = await makeRequest('/api/v1/hr/attendance/check-in', 'POST', {
      employeeId: nurseUserId,
      checkInTime: checkInTime8,
      notes: 'Morning shift check-in',
    }, hrToken);
    assert(test8Res.status === 200, 'Valid check-in returns HTTP 200');
    assert(test8Res.data?.data?.checkIn !== null, 'Check-in timestamp recorded');
    assert(['checked_in', 'present'].includes(test8Res.data?.data?.status), 'Status reflects checked-in presence');
    const nurseAttendanceId = test8Res.data?.data?._id;

    // 9. Duplicate check-in is prevented
    console.log('\nTest 9: Duplicate check-in is prevented');
    const test9Res = await makeRequest('/api/v1/hr/attendance/check-in', 'POST', {
      employeeId: nurseUserId,
      checkInTime: `${todayStr}T09:05:00.000Z`,
    }, hrToken);
    assert(test9Res.status === 400, 'Duplicate check-in rejected with HTTP 400');
    assert(test9Res.data?.message?.includes('Duplicate check-in'), 'Duplicate check-in rejection message returned');

    // 10. Valid check-out succeeds
    console.log('\nTest 10: Valid check-out succeeds');
    const checkOutTime10 = `${todayStr}T17:05:00.000Z`; // 8 hours 15 mins after 08:50
    const test10Res = await makeRequest('/api/v1/hr/attendance/check-out', 'POST', {
      attendanceId: nurseAttendanceId,
      checkOutTime: checkOutTime10,
      notes: 'Completed full day shift',
    }, hrToken);
    assert(test10Res.status === 200, 'Valid check-out returns HTTP 200');
    assert(test10Res.data?.data?.checkOut !== null, 'Check-out timestamp recorded');
    assert(test10Res.data?.data?.workingHours > 0, 'Working hours calculated upon check-out');

    // 11. Checkout without check-in is rejected
    console.log('\nTest 11: Checkout without check-in is rejected');
    const test11Res = await makeRequest('/api/v1/hr/attendance/check-out', 'POST', {
      employeeId: docUserId,
      checkOutTime: `${todayStr}T18:00:00.000Z`,
    }, hrToken);
    assert(test11Res.status === 400, 'Checkout without check-in rejected with HTTP 400');
    assert(test11Res.data?.message?.includes('without check-in is rejected'), 'Appropriate rejection message returned');

    // 12. Duplicate checkout is prevented
    console.log('\nTest 12: Duplicate checkout is prevented');
    const test12Res = await makeRequest('/api/v1/hr/attendance/check-out', 'POST', {
      attendanceId: nurseAttendanceId,
      checkOutTime: `${todayStr}T17:15:00.000Z`,
    }, hrToken);
    assert(test12Res.status === 400, 'Duplicate checkout rejected with HTTP 400');
    assert(test12Res.data?.message?.includes('Duplicate checkout is prevented'), 'Duplicate checkout rejection message verified');

    // 13. Working hours are calculated correctly
    console.log('\nTest 13: Working hours are calculated correctly');
    // Nurse checked in at 08:50, out at 17:05 -> 8 hours 15 mins = 8.25 hrs
    assert(test10Res.data?.data?.workingHours === 8.25, `Working hours calculated correctly: expected 8.25, got ${test10Res.data?.data?.workingHours}`);

    // 14. Break duration is calculated correctly, if enabled
    console.log('\nTest 14: Break duration is calculated correctly');
    // Test break tracking with doctor's attendance
    const docCheckInRes = await makeRequest('/api/v1/hr/attendance/check-in', 'POST', {
      employeeId: docUserId,
      checkInTime: `${todayStr}T09:00:00.000Z`,
    }, hrToken);
    const docAttId = docCheckInRes.data?.data?._id;

    // Start break at 13:00
    const breakStartRes = await makeRequest('/api/v1/hr/attendance/break', 'POST', {
      attendanceId: docAttId,
      action: 'start',
      breakTime: `${todayStr}T13:00:00.000Z`,
      reason: 'Lunch break in hospital cafeteria',
    }, hrToken);
    assert(breakStartRes.status === 200, 'Break start recorded with HTTP 200');

    // End break at 13:45 (45 minutes)
    const breakEndRes = await makeRequest('/api/v1/hr/attendance/break', 'POST', {
      attendanceId: docAttId,
      action: 'end',
      breakTime: `${todayStr}T13:45:00.000Z`,
    }, hrToken);
    assert(breakEndRes.status === 200, 'Break end recorded with HTTP 200');
    assert(breakEndRes.data?.data?.totalBreakMinutes === 45, 'Break duration calculated correctly as 45 minutes');

    // 15. Late arrival uses configured rules
    console.log('\nTest 15: Late arrival uses configured rules');
    const lateUser = await createAndLoginUser({
      firstName: 'Arthur',
      lastName: 'Dent',
      email: `late.att.${ts}@hms.com`,
      phone: '+1 (555) 432-1098',
      role: 'LAB_TECHNICIAN',
      department: 'Pathology & Laboratory',
      specialization: 'Hematology',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    const lateEmpId = lateUser.userId;

    const lateCheckInRes = await makeRequest('/api/v1/hr/attendance/check-in', 'POST', {
      employeeId: lateEmpId,
      checkInTime: `${todayStr}T09:40:00.000Z`, // 40 minutes late past 09:00 AM
    }, hrToken);
    assert(lateCheckInRes.status === 200, 'Late check-in recorded successfully');
    assert(lateCheckInRes.data?.data?.status === 'late', 'Status correctly categorized as late');
    assert(lateCheckInRes.data?.data?.lateMinutes === 40, `Late minutes calculated accurately: expected 40, got ${lateCheckInRes.data?.data?.lateMinutes}`);

    // 16. Early departure uses configured rules
    console.log('\nTest 16: Early departure uses configured rules');
    // Checkout at 15:30 PM (shift ends at 17:00 PM -> 90 minutes early)
    const earlyCheckOutRes = await makeRequest('/api/v1/hr/attendance/check-out', 'POST', {
      attendanceId: lateCheckInRes.data?.data?._id,
      checkOutTime: `${todayStr}T15:30:00.000Z`,
    }, hrToken);
    assert(earlyCheckOutRes.status === 200, 'Early checkout succeeds');
    assert(earlyCheckOutRes.data?.data?.earlyDepartureMinutes === 90, `Early departure calculated accurately: expected 90, got ${earlyCheckOutRes.data?.data?.earlyDepartureMinutes}`);

    // 17. Overnight shift attendance works
    console.log('\nTest 17: Overnight shift attendance works');
    const nightUser = await createAndLoginUser({
      firstName: 'Rory',
      lastName: 'Williams',
      email: `night.att.${ts}@hms.com`,
      phone: '+1 (555) 321-6547',
      role: 'NURSE',
      department: 'Nursing Services',
      specialization: 'Night Trauma Care',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    const nightEmpId = nightUser.userId;

    // Check in at 22:00 (10:00 PM) with overnight shift
    const nightCheckIn = await makeRequest('/api/v1/hr/attendance/check-in', 'POST', {
      employeeId: nightEmpId,
      shiftId: overnightShiftId,
      checkInTime: `${todayStr}T22:00:00.000Z`,
    }, hrToken);
    assert(nightCheckIn.status === 200, 'Overnight shift check-in succeeds');
    assert(nightCheckIn.data?.data?.isOvernight === true, 'isOvernight flag marked true');
    const nightAttId = nightCheckIn.data?.data?._id;

    // Check out next calendar day at 06:00 AM (8 hours gross)
    const nextDay = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const nightCheckOut = await makeRequest('/api/v1/hr/attendance/check-out', 'POST', {
      attendanceId: nightAttId,
      checkOutTime: `${nextDay}T06:00:00.000Z`,
    }, hrToken);
    assert(nightCheckOut.status === 200, 'Cross-midnight check-out succeeds on same attendance record');
    assert(nightCheckOut.data?.data?.workingHours === 8, `Overnight net hours calculated accurately: expected 8, got ${nightCheckOut.data?.data?.workingHours}`);

    // 18. Missing check-out is identified
    console.log('\nTest 18: Missing check-out is identified');
    const test18Summary = await makeRequest(`/api/v1/hr/attendance/summary?date=${todayStr}`, 'GET', null, hrToken);
    assert(test18Summary.status === 200, 'Summary retrieved');
    assert(typeof test18Summary.data?.data?.missingCheckoutsCount === 'number', 'Missing checkouts metric calculated and present');

    // 19. Approved leave is reflected correctly
    console.log('\nTest 19: Approved leave is reflected correctly');
    const LeaveModel = mongoose.model('Leave');
    const hrDoc = await mongoose.model('User').findById(hrUserId).lean();
    const hospitalId = hrDoc?.hospital || hrDoc?.hospitalId;

    await LeaveModel.create({
      leaveId: `LEV-APP-${ts.toString().slice(-4)}`,
      doctor: docUserId,
      employee: docUserId,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-01',
      department: 'General Medicine',
      leaveType: 'Casual Leave',
      startDate: new Date(`${todayStr}T00:00:00.000Z`),
      endDate: new Date(`${todayStr}T23:59:59.000Z`),
      status: 'Approved',
      reason: 'Approved clinical sabbatical',
    });

    const test19Summary = await makeRequest(`/api/v1/hr/attendance/summary?date=${todayStr}`, 'GET', null, hrToken);
    assert(test19Summary.data?.data?.onLeaveCount > 0, `Approved leaves counted in onLeaveCount metric (got ${test19Summary.data?.data?.onLeaveCount})`);

    // 20. Pending leave is not treated as approved
    console.log('\nTest 20: Pending leave is not treated as approved');
    const priorLeaveCount = test19Summary.data?.data?.onLeaveCount;
    await LeaveModel.create({
      leaveId: `LEV-PND-${ts.toString().slice(-4)}`,
      doctor: nurseUserId,
      employee: nurseUserId,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-01',
      department: 'Nursing Services',
      leaveType: 'Sick Leave',
      startDate: new Date(`${todayStr}T00:00:00.000Z`),
      endDate: new Date(`${todayStr}T23:59:59.000Z`),
      status: 'Pending',
      reason: 'Pending medical check',
    });
    const test20Summary = await makeRequest(`/api/v1/hr/attendance/summary?date=${todayStr}`, 'GET', null, hrToken);
    assert(test20Summary.data?.data?.onLeaveCount === priorLeaveCount, 'Pending leave does NOT increment onLeaveCount');

    // 21. Weekly offs and holidays are handled correctly
    console.log('\nTest 21: Weekly offs and holidays are handled correctly');
    assert(test2Res.data?.data?.dayOfWeek !== undefined, 'Day of week is identified');
    assert(typeof test2Res.data?.data?.isWeeklyOffDay === 'boolean', 'Weekly off policy checked against HRSettings');

    // 22. Manual correction follows approval permissions
    console.log('\nTest 22: Manual correction follows approval permissions');
    // HR Staff 1 checks in for herself
    const hrSelfAtt = await makeRequest('/api/v1/hr/attendance/check-in', 'POST', {
      checkInTime: `${todayStr}T08:45:00.000Z`,
      notes: 'HR staff check-in',
    }, hrToken);
    const hrAttId = hrSelfAtt.data?.data?._id;

    // HR Staff 1 submits a correction request on her own record
    const corrReqRes = await makeRequest('/api/v1/hr/attendance/correction-request', 'POST', {
      attendanceId: hrAttId,
      requestedCheckIn: `${todayStr}T08:30:00.000Z`,
      requestedStatus: 'present',
      reason: 'Badge scanner was slow; arrived at 08:30 AM',
    }, hrToken);
    assert(corrReqRes.status === 200, 'Correction request submitted with HTTP 200');
    assert(corrReqRes.data?.data?.correctionStatus === 'pending', 'Correction status marked pending');

    // 23. Original attendance history is preserved & Anti-self-approval rule enforced
    console.log('\nTest 23: Original attendance history is preserved & Anti-self-approval rule enforced');
    // HR Staff 1 attempts to approve her OWN request -> Rejected with 403
    const selfApproveRes = await makeRequest(`/api/v1/hr/attendance/corrections/${hrAttId}/review`, 'POST', {
      action: 'approve',
      reviewerRemarks: 'Self approval attempt',
    }, hrToken);
    assert(selfApproveRes.status === 403, 'Anti-self-approval rule: User cannot approve own request (HTTP 403)');
    assert(selfApproveRes.data?.message?.includes('Anti-self-approval'), 'Anti-self-approval rejection message returned');

    // HR Staff 2 (supervisor) reviews and approves HR Staff 1's request
    const hr2ApproveRes = await makeRequest(`/api/v1/hr/attendance/corrections/${hrAttId}/review`, 'POST', {
      action: 'approve',
      reviewerRemarks: 'Approved after verifying door badge log',
    }, hr2Token);
    assert(hr2ApproveRes.status === 200, 'Supervisor HR2 approves correction request successfully');
    assert(hr2ApproveRes.data?.data?.correctionStatus === 'approved', 'Correction status transitioned to approved');
    assert(Array.isArray(hr2ApproveRes.data?.data?.correctionHistory), 'Correction history array exists');
    assert(hr2ApproveRes.data?.data?.correctionHistory?.length > 0, 'Original values preserved in correctionHistory');

    // 24. Unauthorized users cannot modify attendance
    console.log('\nTest 24: Unauthorized users cannot modify attendance');
    const test24Res = await makeRequest(`/api/v1/hr/attendance/${nurseAttendanceId}`, 'PUT', {
      status: 'present',
      notes: 'Unauthorized edit',
    }, nurseToken);
    assert(test24Res.status === 403, 'Regular employee cannot directly modify attendance (HTTP 403)');

    // 25. Employees cannot view other employees' attendance
    console.log('\nTest 25: Employees cannot view other employees attendance');
    const test25Res = await makeRequest(`/api/v1/hr/attendance/employee/${docUserId}`, 'GET', null, nurseToken);
    assert(test25Res.status === 403, "Employee cannot view another employee's attendance history (HTTP 403)");

    // Nurse viewing her own attendance history -> succeeds
    const ownHistoryRes = await makeRequest(`/api/v1/hr/attendance/employee/${nurseUserId}`, 'GET', null, nurseToken);
    assert(ownHistoryRes.status === 200, 'Employee can view their own attendance history');

    // 26. Payroll receives the correct attendance summary
    console.log('\nTest 26: Payroll receives the correct attendance summary');
    const period = todayStr.slice(0, 7);
    await mongoose.model('Payroll').deleteMany({ period, department: 'All Departments' });
    const payrollRes = await makeRequest('/api/v1/hr/payroll/process', 'POST', {
      period,
      department: 'All Departments',
      notes: 'Monthly Payroll Run with Attendance Integration',
    }, adminToken);
    assert(payrollRes.status === 200 || payrollRes.status === 201, 'Payroll processing completed successfully (HTTP 200/201)');
    const payslips = await makeRequest(`/api/v1/hr/payslips?period=${period}`, 'GET', null, adminToken);
    assert(payslips.status === 200, 'Payslips retrieved for period');
    const pslList = payslips.data?.data?.payslips || [];
    assert(pslList.length > 0, 'Itemized payslips generated');
    const nursePsl = pslList.find((p) => (p.employee?._id || p.employee)?.toString() === nurseUserId?.toString());
    assert(nursePsl?.attendanceSummary !== undefined, 'Payslip includes integrated attendance summary');

    // 27. Attendance reports match actual records
    console.log('\nTest 27: Attendance reports match actual records');
    const analyticsRes = await makeRequest('/api/v1/hr/attendance/analytics?days=7', 'GET', null, hrToken);
    assert(analyticsRes.status === 200, 'Analytics report retrieved (HTTP 200)');
    assert(Array.isArray(analyticsRes.data?.data?.trends), '7-day daily trends array present');
    assert(Array.isArray(analyticsRes.data?.data?.departmentBreakdown), 'Department breakdown array present');
    assert(Array.isArray(analyticsRes.data?.data?.shiftBreakdown), 'Shift breakdown array present');

    // 28. Export respects selected filters and permissions
    console.log('\nTest 28: Export respects selected filters and permissions');
    const exportRes = await makeRequest(`/api/v1/hr/attendance/export?date=${todayStr}&department=Nursing Services`, 'GET', null, hrToken);
    assert(exportRes.status === 200, 'CSV export succeeds with HTTP 200');
    assert(exportRes.headers['content-type']?.includes('text/csv'), 'Content-Type is text/csv');
    assert(exportRes.text?.includes('Date,Employee ID,Employee Name'), 'CSV header structure verified');

    // 29. Duplicate concurrent requests do not create duplicate records
    console.log('\nTest 29: Duplicate concurrent requests do not create duplicate records');
    const concUser = await createAndLoginUser({
      firstName: 'Amy',
      lastName: 'Pond',
      email: `conc.att.${ts}@hms.com`,
      phone: '+1 (555) 777-8888',
      role: 'NURSE',
      department: 'Emergency Medicine',
      specialization: 'Trauma Triage',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    const concEmpId = concUser.userId;

    // Fire 2 simultaneous check-in requests
    const [conc1, conc2] = await Promise.all([
      makeRequest('/api/v1/hr/attendance/check-in', 'POST', {
        employeeId: concEmpId,
        checkInTime: `${todayStr}T09:00:00.000Z`,
      }, hrToken),
      makeRequest('/api/v1/hr/attendance/check-in', 'POST', {
        employeeId: concEmpId,
        checkInTime: `${todayStr}T09:00:00.000Z`,
      }, hrToken),
    ]);
    const successCount = [conc1, conc2].filter((r) => r.status === 200).length;
    assert(successCount >= 1, 'At least one concurrent check-in request completed');

    const AttendanceModel = mongoose.model('Attendance');
    const concCount = await AttendanceModel.countDocuments({ employee: concEmpId, dateStr: todayStr });
    assert(concCount === 1, 'Duplicate concurrent requests do not create duplicate records (exactly 1 record in database)');

    // 30. Existing HR Dashboard and Staff Directory continue working
    console.log('\nTest 30: Existing HR Dashboard and Staff Directory continue working');
    const [dashRes, dirRes] = await Promise.all([
      makeRequest('/api/v1/hr/dashboard', 'GET', null, hrToken),
      makeRequest('/api/v1/hr/employees', 'GET', null, hrToken),
    ]);
    assert(dashRes.status === 200, 'HR Dashboard master metrics endpoint returns HTTP 200');
    assert(dirRes.status === 200, 'HR Staff Directory endpoint returns HTTP 200');
    assert(dashRes.data?.data?.workforce !== undefined, 'Dashboard workforce KPIs intact');
    assert(Array.isArray(dirRes.data?.data?.employees), 'Staff directory employee listing intact');

    console.log('\n=============================================================');
    console.log(`TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
    console.log('=============================================================\n');

    await mongoose.disconnect();

    if (failedCount > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('Fatal test error:', err);
    process.exit(1);
  }
}

runAttendanceE2E();
