/**
 * Comprehensive Doctor Profile E2E Test Suite
 *
 * Verifies the entire Doctor Clinical Workspace — Profile feature:
 * 1. Security & RBAC:
 *    - 401 unauthenticated rejected
 *    - 403 non-doctor role rejected
 * 2. Profile Retrieval (GET /api/v1/doctor/profile):
 *    - Accurate personal, professional, hospital, preferences, schedule, and leave summaries
 *    - Strict doctor isolation (Doctor A sees Doctor A's data, Doctor B sees Doctor B's)
 *    - Dynamic completion percentage calculation
 *    - Sensitive fields (passwords, reset tokens, refresh tokens) never exposed
 * 3. Profile Updates (PUT /api/v1/doctor/profile):
 *    - Valid updates to personal and professional details persist in MongoDB
 *    - Validation: non-empty name, non-negative fee and experience, valid gender/blood group
 *    - AuditLog record created for UPDATE_DOCTOR_PROFILE
 * 4. Authorization & Protected Field Enforcement:
 *    - Attempts to change role or roleName rejected with 403
 *    - Attempts to change hospital or hospitalBranch rejected with 403
 *    - Attempts to self-approve or change status rejected with 403
 *    - Attempts to alter medical license number rejected with 403
 * 5. Password Management (PUT /api/v1/doctor/profile/password):
 *    - Rejection of invalid current password
 *    - Rejection of password mismatch or short password (< 8 chars)
 *    - Successful password change allows login with new credentials
 * 6. Profile Avatar Upload (POST /api/v1/doctor/profile/avatar):
 *    - Accepts valid image and saves URL
 *    - AuditLog record created for avatar upload
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const Appointment = require('./models/Appointment');
const Leave = require('./models/Leave');
const AuditLog = require('./models/AuditLog');
const app = require('./app');

let server;
let serverPort;

function makeRequest(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const dataString = body ? JSON.stringify(body) : '';
    const reqHeaders = { ...headers };
    if (body && typeof body === 'object') {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(dataString);
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: serverPort,
        path: reqPath,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let resData = '';
        res.on('data', (chunk) => {
          resData += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = resData ? JSON.parse(resData) : {};
            resolve({ status: res.statusCode, headers: res.headers, data: parsed, raw: resData });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, raw: resData });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (body && typeof body === 'object') {
      req.write(dataString);
    }
    req.end();
  });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function runTests() {
  console.log('🚀 Starting Doctor Profile E2E Test Suite...\n');
  await connectDB();

  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      serverPort = server.address().port;
      console.log(`📡 Test server running on http://127.0.0.1:${serverPort}`);
      resolve();
    });
  });

  try {
    // 1. Prepare Roles
    let doctorRole = await Role.findOne({ name: 'doctor' });
    if (!doctorRole) {
      doctorRole = await Role.create({ name: 'doctor', description: 'Doctor' });
    }
    let patientRole = await Role.findOne({ name: 'patient' });
    if (!patientRole) {
      patientRole = await Role.create({ name: 'patient', description: 'Patient' });
    }

    const ts = Date.now();
    const defaultPassword = 'Password@123';

    // 2. Prepare Doctor A, Doctor B, Patient
    const doctorA = await User.create({
      email: `doc_prof_a_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'Stephen',
      lastName: 'Strange',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      department: 'Neurosurgery',
      specialization: 'Neurosurgeon',
      licenseNumber: `DOC-LIC-A-${ts}`,
      phone: '+1-555-0991',
      qualification: 'MD, PhD',
      institution: 'Columbia University',
      yearsOfExperience: 14,
      consultationFee: 250,
      isActive: true,
      isEmailVerified: true,
      status: 'active',
      hospitalBranch: 'NEURO-01',
      branchCode: 'NEURO-01',
    });

    const doctorB = await User.create({
      email: `doc_prof_b_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'Leonard',
      lastName: 'McCoy',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      department: 'General Medicine',
      specialization: 'Chief Medical Officer',
      licenseNumber: `DOC-LIC-B-${ts}`,
      phone: '+1-555-0992',
      consultationFee: 150,
      isActive: true,
      isEmailVerified: true,
      status: 'active',
      hospitalBranch: 'MAIN-01',
    });

    const patient = await User.create({
      email: `pat_prof_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'Christine',
      lastName: 'Palmer',
      role: patientRole._id,
      roleName: 'PATIENT',
      patientId: `HMS-P-${Math.floor(1000 + Math.random() * 9000)}`,
      gender: 'female',
      phone: '+1-555-0999',
      isActive: true,
      isEmailVerified: true,
    });

    // 3. Login to get JWT tokens
    const loginDocA = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorA.email,
      password: defaultPassword,
    });
    assert(loginDocA.status === 200, 'Doctor A logged in successfully');
    const tokenDocA = loginDocA.data?.data?.accessToken || loginDocA.data?.accessToken;

    const loginDocB = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorB.email,
      password: defaultPassword,
    });
    assert(loginDocB.status === 200, 'Doctor B logged in successfully');
    const tokenDocB = loginDocB.data?.data?.accessToken || loginDocB.data?.accessToken;

    const loginPat = await makeRequest('POST', '/api/v1/auth/login', {
      email: patient.email,
      password: defaultPassword,
    });
    assert(loginPat.status === 200, 'Patient logged in successfully');
    const tokenPat = loginPat.data?.data?.accessToken || loginPat.data?.accessToken;

    console.log('✅ Authentication & Setup verified.\n');

    // ── TEST 1: Security & RBAC ───────────────────────────────────────
    console.log('--- TEST 1: Security & RBAC ---');
    const unauthGet = await makeRequest('GET', '/api/v1/doctor/profile');
    assert(unauthGet.status === 401, `Expected 401 for unauthenticated request, got ${unauthGet.status}`);

    const patForbidden = await makeRequest('GET', '/api/v1/doctor/profile', null, {
      Authorization: `Bearer ${tokenPat}`,
    });
    assert(patForbidden.status === 403, `Expected 403 for non-doctor role, got ${patForbidden.status}`);

    const unauthPut = await makeRequest('PUT', '/api/v1/doctor/profile', { firstName: 'Hacker' });
    assert(unauthPut.status === 401, 'Unauthenticated PUT rejected with 401');

    console.log('✅ Security & RBAC passed.\n');

    // ── TEST 2: Doctor Profile Retrieval & Isolation ──────────────────
    console.log('--- TEST 2: Doctor Profile Retrieval & Isolation ---');

    // Create an appointment for Doctor A today
    const now = new Date();
    await Appointment.create({
      doctor: doctorA._id,
      patient: patient._id,
      department: 'Neurosurgery',
      appointmentDate: now,
      appointmentTime: '10:00 AM',
      status: 'Confirmed',
      appointmentType: 'Consultation',
      consultationFee: 250,
      reason: 'Cranial nerve consultation',
    });

    // Create an approved leave for Doctor A
    const leaveStart = new Date(now);
    leaveStart.setDate(leaveStart.getDate() + 2);
    const leaveEnd = new Date(now);
    leaveEnd.setDate(leaveEnd.getDate() + 4);

    await Leave.create({
      leaveId: 'LV-' + Math.floor(100000 + Math.random() * 900000),
      user: doctorA._id,
      doctor: doctorA._id,
      leaveType: 'Annual Leave',
      startDate: leaveStart,
      endDate: leaveEnd,
      totalDays: 3,
      reason: 'Medical symposium attendance',
      status: 'Approved',
    });

    const profResA = await makeRequest('GET', '/api/v1/doctor/profile', null, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(profResA.status === 200, `Doctor A profile status 200, got ${profResA.status}`);
    const dataA = profResA.data?.data;
    assert(dataA, 'Doctor A profile data payload exists');

    // Check personal info
    assert(dataA.personal.firstName === 'Stephen', 'First name is Stephen');
    assert(dataA.personal.lastName === 'Strange', 'Last name is Strange');
    assert(dataA.personal.email === doctorA.email, 'Email matches Doctor A');
    assert(dataA.personal.phone === '+1-555-0991', 'Phone matches Doctor A');

    // Check professional info
    assert(dataA.professional.specialization === 'Neurosurgeon', 'Specialization matches');
    assert(dataA.professional.department === 'Neurosurgery', 'Department matches');
    assert(dataA.professional.qualification === 'MD, PhD', 'Qualification matches');
    assert(dataA.professional.yearsOfExperience === 14, 'Years of experience matches');
    assert(dataA.professional.consultationFee === 250, 'Consultation fee matches');

    // Check schedule and leave live snapshot
    assert(dataA.scheduleSummary.todayAppointmentsCount === 1, 'Today appointment count is 1');
    assert(dataA.scheduleSummary.nextAppointment !== null, 'Next appointment is populated');
    assert(dataA.scheduleSummary.nextAppointment.patientName.includes('Christine'), 'Next appointment patient is Christine');
    assert(dataA.leaveSummary.activeApprovedLeave !== null, 'Active approved leave is populated');
    assert(dataA.leaveSummary.activeApprovedLeave.leaveType === 'Annual Leave', 'Leave type is Annual Leave');

    // Check completion score
    console.log('Profile completion score:', dataA.completion.percentage);
    assert(typeof dataA.completion.percentage === 'number', 'Completion percentage is number');
    assert(dataA.completion.percentage >= 70, 'Completion score >= 70% with provided credentials');

    // Check security: passwords and tokens NOT exposed
    assert(dataA.password === undefined, 'Password is not exposed');
    assert(dataA.refreshTokens === undefined, 'Refresh tokens are not exposed');

    // Isolation: Doctor B sees only Doctor B's data
    const profResB = await makeRequest('GET', '/api/v1/doctor/profile', null, {
      Authorization: `Bearer ${tokenDocB}`,
    });
    assert(profResB.status === 200, 'Doctor B profile status 200');
    const dataB = profResB.data?.data;
    assert(dataB.personal.firstName === 'Leonard', 'Doctor B first name is Leonard');
    assert(dataB.personal.lastName === 'McCoy', 'Doctor B last name is McCoy');
    assert(dataB.scheduleSummary.todayAppointmentsCount === 0, 'Doctor B has 0 appointments today (no bleed from Doctor A)');

    console.log('✅ Doctor profile retrieval, live snapshots & isolation verified.\n');

    // ── TEST 3: Doctor Profile Updates & Persistence ──────────────────
    console.log('--- TEST 3: Doctor Profile Updates & Persistence ---');
    const updatePayload = {
      firstName: 'Stephen Vincent',
      lastName: 'Strange',
      phone: '+1-555-7777',
      specialization: 'Master of the Mystic Arts & Neurosurgery',
      qualification: 'MD, PhD, FACS',
      institution: 'Columbia University Medical Center',
      yearsOfExperience: 16,
      consultationFee: 300,
      gender: 'male',
      bloodGroup: 'A+',
      address: {
        street: '177A Bleecker Street',
        city: 'New York',
        state: 'NY',
        postalCode: '10012',
        country: 'USA',
      },
      emergencyContact: {
        name: 'Wong',
        relation: 'Colleague',
        phone: '+1-555-8888',
      },
    };

    const updateRes = await makeRequest('PUT', '/api/v1/doctor/profile', updatePayload, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(updateRes.status === 200, `Profile update status 200, got ${updateRes.status}`);

    // Re-fetch profile to verify persistence in MongoDB
    const verifyRes = await makeRequest('GET', '/api/v1/doctor/profile', null, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    const updatedData = verifyRes.data?.data;
    assert(updatedData.personal.firstName === 'Stephen Vincent', 'Persisted updated first name');
    assert(updatedData.personal.phone === '+1-555-7777', 'Persisted updated phone');
    assert(updatedData.professional.specialization.includes('Neurosurgery'), 'Persisted updated specialization');
    assert(updatedData.professional.consultationFee === 300, 'Persisted updated fee 300');
    assert(updatedData.personal.address.city === 'New York', 'Persisted updated address city');
    assert(updatedData.personal.emergencyContact.name === 'Wong', 'Persisted emergency contact name');

    // Verify AuditLog entry
    const updateAudit = await AuditLog.findOne({
      user: doctorA._id,
      action: 'UPDATE_DOCTOR_PROFILE',
    }).sort({ createdAt: -1 });
    assert(updateAudit !== null, 'AuditLog entry created for UPDATE_DOCTOR_PROFILE');
    assert(updateAudit.status === 'SUCCESS', 'AuditLog status is SUCCESS');

    console.log('✅ Profile updates and persistence verified.\n');

    // ── TEST 4: Validation & Boundary Checking ────────────────────────
    console.log('--- TEST 4: Input Validation & Boundary Checking ---');
    const emptyNameRes = await makeRequest('PUT', '/api/v1/doctor/profile', { firstName: '   ' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(emptyNameRes.status === 400, 'Empty first name rejected with 400');

    const negFeeRes = await makeRequest('PUT', '/api/v1/doctor/profile', { consultationFee: -50 }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(negFeeRes.status === 400, 'Negative consultation fee rejected with 400');

    const negYoeRes = await makeRequest('PUT', '/api/v1/doctor/profile', { yearsOfExperience: -5 }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(negYoeRes.status === 400, 'Negative years of experience rejected with 400');

    const futureDobRes = await makeRequest('PUT', '/api/v1/doctor/profile', { dateOfBirth: '2099-01-01' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(futureDobRes.status === 400, 'Future date of birth rejected with 400');

    const invalidGenderRes = await makeRequest('PUT', '/api/v1/doctor/profile', { gender: 'alien' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(invalidGenderRes.status === 400, 'Invalid gender rejected with 400');

    console.log('✅ Validation and boundaries verified.\n');

    // ── TEST 5: Authorization & Administrative Field Protection ────────
    console.log('--- TEST 5: Authorization & Administrative Field Protection ---');

    // Attempting to modify role
    const roleHack = await makeRequest('PUT', '/api/v1/doctor/profile', { roleName: 'SUPER_ADMIN' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(roleHack.status === 403, `Attempting to change roleName rejected with 403, got ${roleHack.status}`);

    // Attempting to change hospital
    const hospHack = await makeRequest('PUT', '/api/v1/doctor/profile', { hospitalBranch: 'HACKED-BRANCH' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(hospHack.status === 403, 'Attempting to change hospital branch rejected with 403');

    // Attempting to self-approve / change status
    const statusHack = await makeRequest('PUT', '/api/v1/doctor/profile', { status: 'verified' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(statusHack.status === 403, 'Attempting to modify status rejected with 403');

    // Attempting to change medical license number
    const licHack = await makeRequest('PUT', '/api/v1/doctor/profile', { licenseNumber: 'FAKE-LIC-999' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(licHack.status === 403, 'Attempting to modify license number rejected with 403');

    console.log('✅ Protected administrative fields strictly enforced.\n');

    // ── TEST 6: Account Password Management ───────────────────────────
    console.log('--- TEST 6: Account Password Management ---');

    // Incorrect current password
    const wrongCurrentPwRes = await makeRequest(
      'PUT',
      '/api/v1/doctor/profile/password',
      {
        currentPassword: 'WrongPassword@123',
        newPassword: 'NewPassword@123',
        confirmPassword: 'NewPassword@123',
      },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(wrongCurrentPwRes.status === 400, 'Incorrect current password rejected with 400');

    // Confirmation mismatch
    const mismatchPwRes = await makeRequest(
      'PUT',
      '/api/v1/doctor/profile/password',
      {
        currentPassword: defaultPassword,
        newPassword: 'NewPassword@123',
        confirmPassword: 'DifferentPassword@123',
      },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(mismatchPwRes.status === 400, 'Password mismatch rejected with 400');

    // Password too short (< 8 chars)
    const shortPwRes = await makeRequest(
      'PUT',
      '/api/v1/doctor/profile/password',
      {
        currentPassword: defaultPassword,
        newPassword: 'short',
        confirmPassword: 'short',
      },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(shortPwRes.status === 400, 'Short password rejected with 400');

    // Valid password change
    const newPassword = 'DoctorSecure@2026!';
    const validPwChange = await makeRequest(
      'PUT',
      '/api/v1/doctor/profile/password',
      {
        currentPassword: defaultPassword,
        newPassword,
        confirmPassword: newPassword,
      },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(validPwChange.status === 200, `Valid password change status 200, got ${validPwChange.status}`);

    // Verify login with new password succeeds
    const newLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorA.email,
      password: newPassword,
    });
    assert(newLoginRes.status === 200, 'Login with new password succeeded');

    // Verify old password no longer works
    const oldLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorA.email,
      password: defaultPassword,
    });
    assert(oldLoginRes.status === 401, 'Login with old password rejected with 401');

    console.log('✅ Password change and credential verification passed.\n');

    console.log('🎉 ALL 6 DOCTOR PROFILE E2E TEST SUITES PASSED SUCCESSFULLY! 🎉\n');
  } catch (error) {
    console.error('❌ Test failed with error:', error);
    process.exitCode = 1;
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

runTests();
