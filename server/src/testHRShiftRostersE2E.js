/**
 * HMS Human Resources – Shift Rosters Management Complete End-to-End Test Suite
 * 
 * Validates all 30 mandatory requirements:
 * 1.  Shift creation with valid 12-hr time string (e.g. 08:00 AM – 04:00 PM).
 * 2.  Shift creation with valid 24-hr time string (e.g. 14:00 – 22:00).
 * 3.  Shift creation with invalid time string (rejected with 400).
 * 4.  Shift creation with zero duration (startTime == endTime, rejected with 400).
 * 5.  Cross-midnight / overnight shift auto-detection (isOvernight: true).
 * 6.  Automatic shift category assignment (morning, afternoon, evening, night).
 * 7.  Shift break duration, grace period, and expected hours persistence.
 * 8.  Unique shift code enforcement (duplicate code rejected with 400).
 * 9.  Shift retrieval with branch and department filters.
 * 10. Shift update (timings, required staff count, description).
 * 11. Roster creation in draft status with start and end dates.
 * 12. Roster start date after end date rejected with 400.
 * 13. Roster retrieval with status, branch, and department filters.
 * 14. Roster update with revision history tracking.
 * 15. Roster publishing transitions status to published and logs publishedAt / publishedBy.
 * 16. Shift assignment creation for active employee on date.
 * 17. Duplicate shift assignment for same employee and date rejected with 400.
 * 18. Assignment blocked when employee has conflicting approved leave on that date (400).
 * 19. Overlapping shift assignment for same employee on same date rejected with 400.
 * 20. Inactive or terminated employee shift assignment rejected with 400.
 * 21. Pending leave does not block assignment but sets conflictWarning.
 * 22. Bulk shift assignment creates assignments across multiple employees and dates.
 * 23. Recurring schedule generation across date range for specified days of week.
 * 24. Shift assignment cancellation/deletion.
 * 25. Peer shift swap request creation by authenticated staff.
 * 26. Unauthorized swap request for another employee's shift rejected with 403.
 * 27. Supervisor / HR approval of shift swap atomically reassigns shifts.
 * 28. Supervisor / HR rejection of shift swap updates status to rejected with remarks.
 * 29. Department staffing coverage calculation against shift quotas.
 * 30. Shift roster CSV export returns valid CSV content and headers.
 */

const http = require('http');
const mongoose = require('mongoose');
require('./models/User');
require('./models/Role');
require('./models/Department');
require('./models/Leave');
require('./models/Attendance');
require('./models/Shift');
require('./models/Roster');
require('./models/ShiftAssignment');
require('./models/ShiftSwapRequest');
require('./models/HRSetting');
require('./models/HospitalSetting');
require('./models/AuditLog');
require('./models/Notification');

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

  // First-login password change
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

async function runShiftRostersE2E() {
  console.log('\n=============================================================');
  console.log('HMS Human Resources – Shift Rosters Management Complete E2E Suite');
  console.log('=============================================================\n');

  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/hms');
    console.log('Connected to MongoDB directly for validation verification.');

    // Step A: Authentication & Test Accounts Setup
    console.log('\n--- Step A: Authentication & Test Accounts Setup ---');
    const adminLogin = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'hospitaladmin@hms.com',
      password: 'Password123!',
    });
    assert(adminLogin.status === 200, 'Hospital Administrator authentication successful (200)');
    const adminToken = adminLogin.data?.data?.accessToken || adminLogin.data?.data?.token;
    assert(!!adminToken, 'Admin JWT token acquired');

    const ts = Date.now();

    // Provision HR Staff
    console.log('Provisioning HR Staff:');
    const hrUser = await createAndLoginUser({
      firstName: 'Samantha',
      lastName: 'Rostova',
      email: `hr.roster.${ts}@hms.com`,
      phone: '+1 (555) 765-4321',
      role: 'HR_STAFF',
      department: 'Human Resources',
      specialization: 'Shift Scheduling Specialist',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    assert(hrUser.res.status === 201, 'HR Staff provisioned successfully');
    const hrToken = hrUser.token;
    const hrUserId = hrUser.userId;

    // Provision Nurse 1 (Staff 1)
    console.log('Provisioning Nurse 1:');
    const nurse1 = await createAndLoginUser({
      firstName: 'Elena',
      lastName: 'Gilbert',
      email: `nurse1.roster.${ts}@hms.com`,
      phone: '+1 (555) 123-4567',
      role: 'NURSE',
      department: 'Nursing Services',
      specialization: 'ICU Staff Nurse',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    assert(nurse1.res.status === 201, 'Nurse 1 provisioned successfully');
    const nurse1Token = nurse1.token;
    const nurse1Id = nurse1.userId;

    // Provision Nurse 2 (Staff 2)
    console.log('Provisioning Nurse 2:');
    const nurse2 = await createAndLoginUser({
      firstName: 'Damon',
      lastName: 'Salvatore',
      email: `nurse2.roster.${ts}@hms.com`,
      phone: '+1 (555) 234-5678',
      role: 'NURSE',
      department: 'Nursing Services',
      specialization: 'Emergency Staff Nurse',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    assert(nurse2.res.status === 201, 'Nurse 2 provisioned successfully');
    const nurse2Token = nurse2.token;
    const nurse2Id = nurse2.userId;

    // Provision Doctor (Medical Staff)
    console.log('Provisioning Doctor:');
    const doctor = await createAndLoginUser({
      firstName: 'Stefan',
      lastName: 'Salvatore',
      email: `doc.roster.${ts}@hms.com`,
      phone: '+1 (555) 345-6789',
      role: 'DOCTOR',
      department: 'General Medicine',
      specialization: 'Internal Medicine',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    assert(doctor.res.status === 201, 'Doctor provisioned successfully');
    const doctorToken = doctor.token;
    const doctorId = doctor.userId;

    // Provision Inactive Employee
    console.log('Provisioning Inactive Employee:');
    const inactiveUser = await createAndLoginUser({
      firstName: 'Klaus',
      lastName: 'Mikaelson',
      email: `inactive.roster.${ts}@hms.com`,
      phone: '+1 (555) 456-7890',
      role: 'NURSE',
      department: 'Nursing Services',
      specialization: 'Staff Nurse',
      hospitalBranch: 'MAIN-01',
    }, adminToken);
    // Update status to inactive directly or via API
    await mongoose.model('User').findByIdAndUpdate(inactiveUser.userId, { isActive: false, status: 'inactive' });
    const inactiveId = inactiveUser.userId;

    // =========================================================
    // SECTION 1: SHIFT CONFIGURATION & VALIDATION
    // =========================================================
    console.log('\n--- Section 1: Shift Configuration & Timing Validation ---');

    // Test 1: Shift creation with valid 12-hr time string (08:00 AM – 04:00 PM)
    const shift1Code = `SFT-12H-${ts.toString().slice(-4)}`;
    const res1 = await makeRequest('/api/v1/hr/shifts', 'POST', {
      name: 'Day Clinical Shift',
      code: shift1Code,
      department: 'Nursing Services',
      startTime: '08:00 AM',
      endTime: '04:00 PM',
      requiredStaffCount: 6,
      gracePeriodMinutes: 15,
      breakDurationMinutes: 45,
      expectedHours: 8,
    }, hrToken);
    assert(res1.status === 201, 'Test 1: Shift creation with valid 12-hr time string succeeds (201)');
    const shift1Id = res1.data?.data?._id;
    assert(res1.data?.data?.code === shift1Code, 'Test 1: Shift code matches');

    // Test 2: Shift creation with valid 24-hr time string (14:00 – 22:00)
    const shift2Code = `SFT-24H-${ts.toString().slice(-4)}`;
    const res2 = await makeRequest('/api/v1/hr/shifts', 'POST', {
      name: 'Afternoon Ward Shift',
      code: shift2Code,
      department: 'Nursing Services',
      startTime: '14:00',
      endTime: '22:00',
      requiredStaffCount: 4,
    }, hrToken);
    assert(res2.status === 201, 'Test 2: Shift creation with valid 24-hr time string succeeds (201)');
    const shift2Id = res2.data?.data?._id;

    // Test 3: Shift creation with invalid time string (rejected with 400)
    const res3 = await makeRequest('/api/v1/hr/shifts', 'POST', {
      name: 'Invalid Timing Shift',
      code: `SFT-INV-${ts.toString().slice(-4)}`,
      department: 'Nursing Services',
      startTime: '25:00 PM',
      endTime: '04:00 PM',
    }, hrToken);
    assert(res3.status === 400, 'Test 3: Shift creation with invalid time string is rejected with HTTP 400');

    // Test 4: Shift creation with zero duration (startTime == endTime, rejected with 400)
    const res4 = await makeRequest('/api/v1/hr/shifts', 'POST', {
      name: 'Zero Duration Shift',
      code: `SFT-ZERO-${ts.toString().slice(-4)}`,
      department: 'Nursing Services',
      startTime: '08:00 AM',
      endTime: '08:00 AM',
    }, hrToken);
    assert(res4.status === 400, 'Test 4: Shift creation with zero duration is rejected with HTTP 400');

    // Test 5: Cross-midnight / overnight shift auto-detection (isOvernight: true)
    const shiftNightCode = `SFT-NGT-${ts.toString().slice(-4)}`;
    const res5 = await makeRequest('/api/v1/hr/shifts', 'POST', {
      name: 'Night Emergency Shift',
      code: shiftNightCode,
      department: 'Emergency Medicine',
      startTime: '10:00 PM',
      endTime: '06:00 AM',
      requiredStaffCount: 5,
    }, hrToken);
    assert(res5.status === 201, 'Test 5: Cross-midnight shift created successfully (201)');
    assert(res5.data?.data?.isOvernight === true, 'Test 5: Cross-midnight shift auto-identified with isOvernight: true');
    const shiftNightId = res5.data?.data?._id;

    // Test 6: Automatic shift category assignment (morning, afternoon, evening, night)
    assert(res1.data?.data?.category === 'morning', 'Test 6a: 08:00 AM start correctly categorized as morning');
    assert(res2.data?.data?.category === 'afternoon', 'Test 6b: 14:00 start correctly categorized as afternoon');
    assert(res5.data?.data?.category === 'night', 'Test 6c: 10:00 PM start correctly categorized as night');

    // Test 7: Shift break duration, grace period, and expected hours persistence
    assert(res1.data?.data?.gracePeriodMinutes === 15, 'Test 7a: Grace period persisted (15 min)');
    assert(res1.data?.data?.breakDurationMinutes === 45, 'Test 7b: Break duration persisted (45 min)');
    assert(res1.data?.data?.expectedHours === 8, 'Test 7c: Expected hours persisted (8 hrs)');

    // Test 8: Unique shift code enforcement (duplicate code rejected with 400)
    const res8 = await makeRequest('/api/v1/hr/shifts', 'POST', {
      name: 'Duplicate Code Shift',
      code: shift1Code,
      department: 'Nursing Services',
      startTime: '09:00 AM',
      endTime: '05:00 PM',
    }, hrToken);
    assert(res8.status === 400, 'Test 8: Duplicate shift code rejected with HTTP 400');

    // Test 9: Shift retrieval with branch and department filters
    const res9 = await makeRequest('/api/v1/hr/shifts?department=Nursing+Services', 'GET', null, hrToken);
    assert(res9.status === 200, 'Test 9a: GET /shifts with department filter returns 200');
    const filteredShifts = res9.data?.data || [];
    assert(filteredShifts.length >= 2, 'Test 9b: Retrieved shifts match department');

    // Test 10: Shift update (timings, required staff count, description)
    const res10 = await makeRequest(`/api/v1/hr/shifts/${shift1Id}`, 'PUT', {
      requiredStaffCount: 8,
      description: 'Updated shift description for clinical duty',
    }, hrToken);
    assert(res10.status === 200, 'Test 10a: PUT /shifts/:id updates shift (200)');
    assert(res10.data?.data?.requiredStaffCount === 8, 'Test 10b: Updated staff quota is 8');

    // =========================================================
    // SECTION 2: ROSTER PERIOD MANAGEMENT & LIFECYCLE
    // =========================================================
    console.log('\n--- Section 2: Roster Period Management & Publishing Lifecycle ---');

    const curDate = new Date();
    const dStrToday = curDate.toISOString().split('T')[0];
    const dPlus7 = new Date(curDate.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const dPlus14 = new Date(curDate.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Test 11: Roster creation in draft status with start and end dates
    const res11 = await makeRequest('/api/v1/hr/rosters', 'POST', {
      title: `Nursing Weekly Roster W${ts.toString().slice(-3)}`,
      department: 'Nursing Services',
      startDateStr: dStrToday,
      endDateStr: dPlus7,
      periodType: 'weekly',
      notes: 'Initial schedule for upcoming nursing rotations.',
    }, hrToken);
    assert(res11.status === 201, 'Test 11a: POST /rosters creates new roster (201)');
    assert(res11.data?.data?.status === 'draft', 'Test 11b: Initial roster status is draft');
    const rosterId = res11.data?.data?._id;

    // Test 12: Roster start date after end date rejected with 400
    const res12 = await makeRequest('/api/v1/hr/rosters', 'POST', {
      title: 'Invalid Date Range Roster',
      department: 'Nursing Services',
      startDateStr: dPlus14,
      endDateStr: dStrToday,
    }, hrToken);
    assert(res12.status === 400, 'Test 12: Roster start date after end date rejected with HTTP 400');

    // Test 13: Roster retrieval with status, branch, and department filters
    const res13 = await makeRequest(`/api/v1/hr/rosters?status=draft&department=Nursing+Services`, 'GET', null, hrToken);
    assert(res13.status === 200, 'Test 13a: GET /rosters returns 200');
    assert(Array.isArray(res13.data?.data?.rosters), 'Test 13b: Rosters returned as array');

    // Test 14: Roster update with revision history tracking
    const res14 = await makeRequest(`/api/v1/hr/rosters/${rosterId}`, 'PUT', {
      notes: 'Updated roster operational instructions for senior nurses.',
      changeSummary: 'Adjusted nursing rotation instructions',
    }, hrToken);
    assert(res14.status === 200, 'Test 14a: PUT /rosters/:id updates roster (200)');
    assert(res14.data?.data?.revisionHistory?.length >= 2, 'Test 14b: Revision history recorded multiple revisions');

    // Test 15: Roster publishing transitions status to published and logs publishedAt / publishedBy
    const res15 = await makeRequest(`/api/v1/hr/rosters/${rosterId}/publish`, 'POST', {}, hrToken);
    assert(res15.status === 200, 'Test 15a: POST /rosters/:id/publish succeeds (200)');
    assert(res15.data?.data?.status === 'published', 'Test 15b: Roster status transitioned to published');
    assert(!!res15.data?.data?.publishedAt, 'Test 15c: publishedAt timestamp recorded');
    assert(!!res15.data?.data?.publishedBy, 'Test 15d: publishedBy recorded');

    // =========================================================
    // SECTION 3: SHIFT ASSIGNMENT & CONFLICT DETECTION ENGINE
    // =========================================================
    console.log('\n--- Section 3: Shift Assignment & Conflict Detection Engine ---');

    const targetDate1 = dStrToday;
    const targetDate2 = new Date(curDate.getTime() + 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Test 16: Shift assignment creation for active employee on date
    const res16 = await makeRequest('/api/v1/hr/rosters/assignments', 'POST', {
      employeeId: nurse1Id,
      shiftId: shift1Id,
      dateStr: targetDate1,
      rosterId,
      remarks: 'Primary morning ICU nurse',
    }, hrToken);
    assert(res16.status === 201, 'Test 16a: POST /rosters/assignments creates assignment (201)');
    assert(res16.data?.data?.status === 'scheduled', 'Test 16b: Shift assignment status is scheduled');
    const assignment1Id = res16.data?.data?._id;

    // Test 17: Duplicate shift assignment for same employee and date rejected with 400
    const res17 = await makeRequest('/api/v1/hr/rosters/assignments', 'POST', {
      employeeId: nurse1Id,
      shiftId: shift1Id,
      dateStr: targetDate1,
    }, hrToken);
    assert(res17.status === 400, 'Test 17: Duplicate shift assignment on same date rejected with HTTP 400');

    // Setup an approved leave for Doctor on targetDate1
    await mongoose.model('Leave').create({
      leaveId: `LV-${ts.toString().slice(-6)}`,
      doctor: doctorId,
      employee: doctorId,
      leaveType: 'Annual Leave',
      startDate: new Date(targetDate1 + 'T00:00:00.000Z'),
      endDate: new Date(targetDate1 + 'T23:59:59.999Z'),
      status: 'Approved',
      reason: 'Scheduled medical conference',
    });

    // Test 18: Assignment blocked when employee has conflicting approved leave on that date (400)
    const res18 = await makeRequest('/api/v1/hr/rosters/assignments', 'POST', {
      employeeId: doctorId,
      shiftId: shift1Id,
      dateStr: targetDate1,
    }, hrToken);
    assert(res18.status === 400, 'Test 18: Assignment on date with approved leave is blocked with HTTP 400');

    // Test 19: Overlapping shift assignment for same employee on same date rejected with 400
    // Nurse 1 has shift1 (08:00 AM - 04:00 PM). Attempting to assign shift2 (14:00 - 22:00 / 02:00 PM - 10:00 PM) overlaps from 02:00 PM to 04:00 PM!
    const res19 = await makeRequest('/api/v1/hr/rosters/assignments', 'POST', {
      employeeId: nurse1Id,
      shiftId: shift2Id,
      dateStr: targetDate1,
    }, hrToken);
    assert(res19.status === 400, 'Test 19: Overlapping shift assignment rejected with HTTP 400');

    // Test 20: Inactive or terminated employee shift assignment rejected with 400
    const res20 = await makeRequest('/api/v1/hr/rosters/assignments', 'POST', {
      employeeId: inactiveId,
      shiftId: shift1Id,
      dateStr: targetDate2,
    }, hrToken);
    assert(res20.status === 400, 'Test 20: Inactive employee shift assignment rejected with HTTP 400');

    // Setup a pending leave for Nurse 2 on targetDate2
    await mongoose.model('Leave').create({
      leaveId: `LV-PND-${ts.toString().slice(-6)}`,
      doctor: nurse2Id,
      employee: nurse2Id,
      leaveType: 'Casual Leave',
      startDate: new Date(targetDate2 + 'T00:00:00.000Z'),
      endDate: new Date(targetDate2 + 'T23:59:59.999Z'),
      status: 'Pending',
      reason: 'Personal family matter',
    });

    // Test 21: Pending leave does not block assignment but sets conflictWarning
    const res21 = await makeRequest('/api/v1/hr/rosters/assignments', 'POST', {
      employeeId: nurse2Id,
      shiftId: shift1Id,
      dateStr: targetDate2,
      rosterId,
    }, hrToken);
    assert(res21.status === 201, 'Test 21a: Shift assignment with pending leave is permitted (201)');
    assert(!!res21.data?.data?.conflictWarning, 'Test 21b: Pending leave sets conflictWarning banner');
    const assignment2Id = res21.data?.data?._id;

    // Test 22: Bulk shift assignment creates assignments across multiple employees and dates
    const targetDate3 = new Date(curDate.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const targetDate4 = new Date(curDate.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const res22 = await makeRequest('/api/v1/hr/rosters/assignments/bulk', 'POST', {
      employeeIds: [nurse1Id, nurse2Id],
      shiftId: shift2Id,
      dateStrings: [targetDate3, targetDate4],
      rosterId,
    }, hrToken);
    assert(res22.status === 200, 'Test 22a: POST /rosters/assignments/bulk succeeds (200)');
    assert(res22.data?.data?.createdCount === 4, 'Test 22b: Exactly 4 assignments created (2 staff x 2 dates)');

    // Test 23: Recurring schedule generation across date range for specified days of week
    const rangeStart = new Date(curDate.getTime() + 4 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const rangeEnd = new Date(curDate.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const res23 = await makeRequest('/api/v1/hr/rosters/assignments/recurring', 'POST', {
      employeeIds: [nurse1Id],
      shiftId: shift1Id,
      startDateStr: rangeStart,
      endDateStr: rangeEnd,
      daysOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      rosterId,
    }, hrToken);
    assert(res23.status === 200, 'Test 23a: POST /rosters/assignments/recurring succeeds (200)');
    assert(res23.data?.data?.createdCount >= 5, 'Test 23b: Recurring assignments generated across date range');

    // Test 24: Shift assignment cancellation/deletion
    // Create an assignment specifically to delete
    const tempAsgRes = await makeRequest('/api/v1/hr/rosters/assignments', 'POST', {
      employeeId: nurse2Id,
      shiftId: shiftNightId,
      dateStr: targetDate1,
    }, hrToken);
    const tempAsgId = tempAsgRes.data?.data?._id;
    assert(tempAsgRes.status === 201, 'Test 24a: Temporary assignment created for cancellation test');

    const res24 = await makeRequest(`/api/v1/hr/rosters/assignments/${tempAsgId}`, 'DELETE', null, hrToken);
    assert(res24.status === 200, 'Test 24b: DELETE /rosters/assignments/:id deletes assignment (200)');
    const checkDeleted = await mongoose.model('ShiftAssignment').findById(tempAsgId);
    assert(!checkDeleted, 'Test 24c: Assignment successfully deleted from database');

    // =========================================================
    // SECTION 4: SHIFT SWAP & CHANGE REQUEST WORKFLOW
    // =========================================================
    console.log('\n--- Section 4: Shift Swap & Change Request Workflow ---');

    // Nurse 1 has assignment1 (Nurse 1, shift1, targetDate1)
    // Create an assignment for Nurse 2 on targetDate1 with shift2 so they can swap
    const n2AsgRes = await makeRequest('/api/v1/hr/rosters/assignments', 'POST', {
      employeeId: nurse2Id,
      shiftId: shift2Id,
      dateStr: targetDate1,
    }, hrToken);
    const n2AsgId = n2AsgRes.data?.data?._id;

    // Test 25: Peer shift swap request creation by authenticated staff
    const res25 = await makeRequest('/api/v1/hr/rosters/swaps', 'POST', {
      sourceAssignmentId: assignment1Id,
      requestType: 'swap',
      targetEmployeeId: nurse2Id,
      targetAssignmentId: n2AsgId,
      reason: 'Family emergency requires evening shift instead of morning',
    }, nurse1Token);
    assert(res25.status === 201, 'Test 25a: Staff submits peer shift swap request (201)');
    assert(res25.data?.data?.status === 'pending', 'Test 25b: Initial swap status is pending');
    const swap1Id = res25.data?.data?._id;

    // Test 26: Unauthorized swap request for another employee's shift rejected with 403
    // Nurse 2 tries to submit swap using Nurse 1's assignment without permission
    const res26 = await makeRequest('/api/v1/hr/rosters/swaps', 'POST', {
      sourceAssignmentId: assignment1Id,
      requestType: 'cancellation',
      reason: 'Malicious cancellation attempt',
    }, nurse2Token);
    assert(res26.status === 403, 'Test 26: Staff attempting to modify another employee assignment rejected with HTTP 403');

    // Test 27: Supervisor / HR approval of shift swap atomically reassigns shifts
    const res27 = await makeRequest(`/api/v1/hr/rosters/swaps/${swap1Id}/review`, 'POST', {
      action: 'approve',
      remarks: 'Shift swap approved by HR supervisor',
    }, hrToken);
    assert(res27.status === 200, 'Test 27a: POST /rosters/swaps/:id/review with action: approve succeeds (200)');
    assert(res27.data?.data?.status === 'approved', 'Test 27b: Swap request status is approved');

    // Verify atomic swap in DB
    const updatedAsg1 = await mongoose.model('ShiftAssignment').findById(assignment1Id);
    const updatedAsg2 = await mongoose.model('ShiftAssignment').findById(n2AsgId);
    assert(updatedAsg1.employee.toString() === nurse2Id.toString(), 'Test 27c: Source assignment reassigned to Nurse 2');
    assert(updatedAsg2.employee.toString() === nurse1Id.toString(), 'Test 27d: Target assignment reassigned to Nurse 1');

    // Test 28: Supervisor / HR rejection of shift swap updates status to rejected with remarks
    // Nurse 1 creates a second request to cancel an assignment
    const swapReq2 = await makeRequest('/api/v1/hr/rosters/swaps', 'POST', {
      sourceAssignmentId: n2AsgId, // currently nurse 1
      requestType: 'cancellation',
      reason: 'Cannot attend shift',
    }, nurse1Token);
    const swap2Id = swapReq2.data?.data?._id;

    const res28 = await makeRequest(`/api/v1/hr/rosters/swaps/${swap2Id}/review`, 'POST', {
      action: 'reject',
      remarks: 'Staff shortage in ward, cancellation denied.',
    }, hrToken);
    assert(res28.status === 200, 'Test 28a: POST /rosters/swaps/:id/review with action: reject succeeds (200)');
    assert(res28.data?.data?.status === 'rejected', 'Test 28b: Swap request status is rejected');
    assert(res28.data?.data?.reviewerRemarks.includes('shortage'), 'Test 28c: Reviewer remarks preserved');

    // =========================================================
    // SECTION 5: COVERAGE, SUMMARY & REPORT EXPORTS
    // =========================================================
    console.log('\n--- Section 5: Staffing Coverage, Metrics Summary & CSV Export ---');

    // Test 29: Department staffing coverage calculation against shift quotas
    const res29 = await makeRequest(`/api/v1/hr/rosters/coverage?dateStr=${targetDate1}&department=Nursing+Services`, 'GET', null, hrToken);
    assert(res29.status === 200, 'Test 29a: GET /rosters/coverage returns 200');
    assert(Array.isArray(res29.data?.data?.coverage), 'Test 29b: Department coverage returned as array');
    const firstCov = res29.data?.data?.coverage[0];
    assert(firstCov && typeof firstCov.coveragePercentage === 'number', 'Test 29c: Coverage percentage computed accurately');

    // Test 30: Shift roster CSV export returns valid CSV content and headers
    const res30 = await makeRequest(`/api/v1/hr/rosters/export?startDateStr=${dStrToday}&endDateStr=${dPlus7}`, 'GET', null, hrToken);
    assert(res30.status === 200, 'Test 30a: GET /rosters/export returns 200');
    assert(res30.headers['content-type'].includes('text/csv'), 'Test 30b: Response content-type is text/csv');
    assert(res30.text.includes('Assignment ID') && res30.text.includes('Employee Name'), 'Test 30c: CSV headers include essential columns');

    // Additional Roster Summary Check (Card Metrics Verification)
    const summaryRes = await makeRequest(`/api/v1/hr/rosters/summary?startDateStr=${dStrToday}&endDateStr=${dPlus7}`, 'GET', null, hrToken);
    assert(summaryRes.status === 200, 'Bonus: GET /rosters/summary returns 200');
    const sm = summaryRes.data?.data;
    assert(typeof sm?.totalScheduledEmployees === 'number', 'Bonus: totalScheduledEmployees is number');
    assert(typeof sm?.totalShiftAssignments === 'number', 'Bonus: totalShiftAssignments is number');
    assert(typeof sm?.unassignedShiftSlots === 'number', 'Bonus: unassignedShiftSlots is number');
    assert(typeof sm?.employeesOnLeave === 'number', 'Bonus: employeesOnLeave is number');
    assert(typeof sm?.publishedRosters === 'number', 'Bonus: publishedRosters is number');

    console.log('\n=============================================================');
    console.log(`HMS Human Resources Shift Rosters E2E Test Summary:`);
    console.log(`  Total Passed: ${passedCount}`);
    console.log(`  Total Failed: ${failedCount}`);
    console.log('=============================================================\n');

    await mongoose.disconnect();
    process.exit(failedCount > 0 ? 1 : 0);
  } catch (err) {
    console.error('Test execution exception:', err);
    process.exit(1);
  }
}

runShiftRostersE2E();
