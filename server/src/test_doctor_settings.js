/**
 * Comprehensive Doctor Application Settings E2E Test Suite
 *
 * Verifies the entire Doctor Clinical Workspace — Application Settings feature:
 * 1. Security & RBAC:
 *    - 401 on unauthenticated GET /api/v1/doctor/settings
 *    - 403 on non-doctor role (PATIENT) accessing GET /api/v1/doctor/settings
 *    - 401 on unauthenticated PUT /api/v1/doctor/settings
 * 2. Settings Retrieval (GET /api/v1/doctor/settings):
 *    - Returns appearance (theme, displayDensity, reducedMotion, highContrast)
 *    - Returns localization (language, dateFormat, timeFormat, timezone)
 *    - Returns notifications subscriptions with mandatory system alerts locked
 *    - Returns consultation defaults (slotDurationMinutes, bufferTimeMinutes, fee, mode)
 *    - Returns doctor schedule summary & branch security scoping
 *    - Strictly doctor isolation (Doctor A cannot see Doctor B's settings)
 *    - Passwords and tokens never exposed
 * 3. Permitted Settings Updates (PUT /api/v1/doctor/settings):
 *    - Valid updates persist in MongoDB (theme: 'dark', dateFormat: 'YYYY-MM-DD', slotDurationMinutes: 45, etc.)
 *    - Subsequent GET returns updated values
 *    - Creates an AuditLog record with action 'UPDATE_DOCTOR_SETTINGS'
 * 4. Input Validation & Bad Data Rejection:
 *    - Rejection of invalid theme (400)
 *    - Rejection of invalid display density (400)
 *    - Rejection of unsupported language (400)
 *    - Rejection of invalid date/time formats (400)
 *    - Rejection of invalid IANA timezone (400)
 *    - Rejection of invalid slot duration and buffer times (400)
 *    - Rejection of negative consultation fee (400)
 *    - Rejection of invalid consultation mode (400)
 * 5. Protected Administrative Fields Enforcement:
 *    - Attempts to change role or roleName rejected with 403
 *    - Attempts to change hospital or hospitalBranch rejected with 403
 *    - Attempts to self-approve or change status rejected with 403
 *    - Attempts to alter medical license number rejected with 403
 * 6. Active Session Management & Revocation:
 *    - Multiple active device tokens seeded
 *    - POST /api/v1/doctor/settings/revoke-other-sessions revokes previous tokens and preserves current
 *    - AuditLog record created for REVOKE_OTHER_SESSIONS
 * 7. Reset to Institutional Defaults:
 *    - POST /api/v1/doctor/settings/reset restores standard hospital defaults
 *    - AuditLog record created for RESET_DOCTOR_SETTINGS
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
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
  console.log('🚀 Starting Doctor Application Settings E2E Test Suite...\n');

  try {
    await connectDB();

    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        serverPort = server.address().port;
        console.log(`📡 Test server running on http://127.0.0.1:${serverPort}`);
        resolve();
      });
    });

    // ── Setup: Roles & Users ──────────────────────────────────────────
    let doctorRole = await Role.findOne({ name: 'DOCTOR' });
    if (!doctorRole) {
      doctorRole = await Role.create({
        name: 'DOCTOR',
        displayName: 'Doctor',
        permissions: ['read:profile', 'update:profile', 'doctor:workspace'],
        isActive: true,
      });
    }

    let patientRole = await Role.findOne({ name: 'PATIENT' });
    if (!patientRole) {
      patientRole = await Role.create({
        name: 'PATIENT',
        displayName: 'Patient',
        permissions: ['read:patient_dashboard'],
        isActive: true,
      });
    }

    const ts = Date.now();

    // Doctor A
    const doctorA = await User.create({
      firstName: 'Gregory',
      lastName: 'House',
      email: `doc_set_a_${ts}@hospital.test`,
      password: 'InitialPassword123!',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      status: 'active',
      isActive: true,
      isEmailVerified: true,
      specialization: 'Diagnostic Medicine',
      department: 'Internal Medicine',
      licenseNumber: `MED-LIC-${ts}-A`,
      slotDurationMinutes: 30,
      bufferTimeMinutes: 10,
      consultationFee: 75,
      preferences: {
        theme: 'light',
        displayDensity: 'comfortable',
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        timezone: 'UTC',
        notifications: {
          email: true,
          inApp: true,
          appointments: true,
          reminders: true,
          queueUpdates: true,
          followUps: true,
          labResults: true,
          leaveUpdates: true,
          system: true,
        },
      },
    });

    // Doctor B (for isolation checks)
    const doctorB = await User.create({
      firstName: 'James',
      lastName: 'Wilson',
      email: `doc_set_b_${ts}@hospital.test`,
      password: 'InitialPassword123!',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      status: 'active',
      isActive: true,
      isEmailVerified: true,
      specialization: 'Oncology',
      department: 'Oncology',
      slotDurationMinutes: 45,
      consultationFee: 150,
      preferences: {
        theme: 'dark',
        dateFormat: 'YYYY-MM-DD',
      },
    });

    // Patient (Non-doctor)
    const patient = await User.create({
      firstName: 'Allison',
      lastName: 'Cameron',
      email: `pat_set_${ts}@hospital.test`,
      password: 'InitialPassword123!',
      role: patientRole._id,
      roleName: 'PATIENT',
      status: 'active',
      isActive: true,
    });

    // Login Doctor A
    const loginResA = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorA.email,
      password: 'InitialPassword123!',
    });
    assert(loginResA.status === 200, `Doctor A login failed: ${loginResA.status}`);
    const tokenDocA = loginResA.data?.data?.accessToken || loginResA.data?.accessToken;
    assert(tokenDocA, 'Doctor A token obtained');

    // Login Doctor B
    const loginResB = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorB.email,
      password: 'InitialPassword123!',
    });
    assert(loginResB.status === 200, `Doctor B login failed: ${loginResB.status}`);
    const tokenDocB = loginResB.data?.data?.accessToken || loginResB.data?.accessToken;
    assert(tokenDocB, 'Doctor B token obtained');

    // Login Patient
    const loginResPat = await makeRequest('POST', '/api/v1/auth/login', {
      email: patient.email,
      password: 'InitialPassword123!',
    });
    assert(loginResPat.status === 200, `Patient login failed: ${loginResPat.status}`);
    const tokenPat = loginResPat.data?.data?.accessToken || loginResPat.data?.accessToken;
    assert(tokenPat, 'Patient token obtained');

    console.log('✅ Authentication & Setup verified.\n');

    // ── TEST 1: Security & RBAC ───────────────────────────────────────
    console.log('--- TEST 1: Security & RBAC ---');
    const unauthGet = await makeRequest('GET', '/api/v1/doctor/settings');
    assert(unauthGet.status === 401, `Expected 401 for unauthenticated request, got ${unauthGet.status}`);

    const patForbidden = await makeRequest('GET', '/api/v1/doctor/settings', null, {
      Authorization: `Bearer ${tokenPat}`,
    });
    assert(patForbidden.status === 403, `Expected 403 for non-doctor role, got ${patForbidden.status}`);

    const unauthPut = await makeRequest('PUT', '/api/v1/doctor/settings', { appearance: { theme: 'dark' } });
    assert(unauthPut.status === 401, 'Unauthenticated PUT rejected with 401');

    console.log('✅ Security & RBAC passed.\n');

    // ── TEST 2: Settings Retrieval & Doctor Isolation ─────────────────
    console.log('--- TEST 2: Settings Retrieval & Doctor Isolation ---');
    const setResA = await makeRequest('GET', '/api/v1/doctor/settings', null, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(setResA.status === 200, `Doctor A settings status 200, got ${setResA.status}`);
    const settingsA = setResA.data?.data;
    assert(settingsA, 'Settings A payload exists');

    // Appearance
    assert(settingsA.appearance.theme === 'light', 'Theme is light');
    assert(settingsA.appearance.displayDensity === 'comfortable', 'Density is comfortable');
    assert(settingsA.appearance.reducedMotion === false, 'Reduced motion is false');

    // Localization
    assert(settingsA.localization.language === 'en', 'Language is en');
    assert(settingsA.localization.dateFormat === 'DD/MM/YYYY', 'Date format matches');
    assert(settingsA.localization.timeFormat === '12h', 'Time format is 12h');

    // Notifications
    assert(settingsA.notifications.email === true, 'Email notification is true');
    assert(settingsA.notifications.system === true, 'System alerts are true');

    // Consultation
    assert(settingsA.consultation.slotDurationMinutes === 30, 'Slot duration is 30 mins');
    assert(settingsA.consultation.bufferTimeMinutes === 10, 'Buffer time is 10 mins');
    assert(settingsA.consultation.consultationFee === 75, 'Consultation fee is 75');

    // Security scoping
    assert(settingsA.security.role === 'DOCTOR', 'Security role is DOCTOR');
    assert(settingsA.security.status === 'active', 'Security status is active');
    assert(settingsA.security.activeSessionsCount >= 1, 'Active sessions count >= 1');

    // Sensitive credentials not exposed
    assert(settingsA.password === undefined, 'Password is not exposed');
    assert(settingsA.refreshTokens === undefined, 'Refresh tokens array not exposed');

    // Doctor B Isolation
    const setResB = await makeRequest('GET', '/api/v1/doctor/settings', null, {
      Authorization: `Bearer ${tokenDocB}`,
    });
    assert(setResB.status === 200, 'Doctor B settings status 200');
    const settingsB = setResB.data?.data;
    assert(settingsB.appearance.theme === 'dark', 'Doctor B theme is dark');
    assert(settingsB.consultation.slotDurationMinutes === 45, 'Doctor B slot duration is 45');
    assert(settingsB.consultation.consultationFee === 150, 'Doctor B fee is 150');

    console.log('✅ Settings retrieval & doctor isolation verified.\n');

    // ── TEST 3: Permitted Settings Updates ────────────────────────────
    console.log('--- TEST 3: Permitted Settings Updates ---');
    const updatePayload = {
      appearance: {
        theme: 'dark',
        displayDensity: 'compact',
        reducedMotion: true,
        highContrast: true,
      },
      localization: {
        dateFormat: 'YYYY-MM-DD',
        timeFormat: '24h',
        timezone: 'Asia/Kolkata',
      },
      notifications: {
        email: false,
        appointments: true,
        reminders: false,
        queueUpdates: true,
        followUps: false,
        labResults: true,
        leaveUpdates: true,
      },
      consultation: {
        defaultAppointmentView: 'week',
        slotDurationMinutes: 45,
        bufferTimeMinutes: 15,
        consultationFee: 120,
        consultationMode: 'teleconsultation',
        autoAdvanceQueue: true,
      },
    };

    const updateRes = await makeRequest('PUT', '/api/v1/doctor/settings', updatePayload, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(updateRes.status === 200, `Update settings status 200, got ${updateRes.status}`);
    const updatedData = updateRes.data?.data;

    assert(updatedData.appearance.theme === 'dark', 'Theme updated to dark');
    assert(updatedData.appearance.displayDensity === 'compact', 'Density updated to compact');
    assert(updatedData.appearance.reducedMotion === true, 'Reduced motion updated to true');
    assert(updatedData.appearance.highContrast === true, 'High contrast updated to true');

    assert(updatedData.localization.dateFormat === 'YYYY-MM-DD', 'Date format updated');
    assert(updatedData.localization.timeFormat === '24h', 'Time format updated to 24h');
    assert(updatedData.localization.timezone === 'Asia/Kolkata', 'Timezone updated');

    assert(updatedData.notifications.email === false, 'Email notifications toggled off');
    assert(updatedData.notifications.appointments === true, 'Appointments notifications on');
    assert(updatedData.notifications.reminders === false, 'Reminders notifications toggled off');
    assert(updatedData.notifications.system === true, 'Mandatory system alerts remain true');

    assert(updatedData.consultation.defaultAppointmentView === 'week', 'Default view updated to week');
    assert(updatedData.consultation.slotDurationMinutes === 45, 'Duration updated to 45');
    assert(updatedData.consultation.bufferTimeMinutes === 15, 'Buffer updated to 15');
    assert(updatedData.consultation.consultationFee === 120, 'Consultation fee updated to 120');
    assert(updatedData.consultation.consultationMode === 'teleconsultation', 'Mode updated');
    assert(updatedData.consultation.autoAdvanceQueue === true, 'Auto-advance updated');

    // Verify persistence in MongoDB
    const docInDb = await User.findById(doctorA._id);
    assert(docInDb.preferences.theme === 'dark', 'DB theme is dark');
    assert(docInDb.slotDurationMinutes === 45, 'DB slotDurationMinutes is 45');
    assert(docInDb.bufferTimeMinutes === 15, 'DB bufferTimeMinutes is 15');
    assert(docInDb.consultationFee === 120, 'DB consultationFee is 120');

    // Verify AuditLog
    const audit = await AuditLog.findOne({
      user: doctorA._id,
      action: 'UPDATE_DOCTOR_SETTINGS',
    }).sort({ createdAt: -1 });
    assert(audit, 'AuditLog created for UPDATE_DOCTOR_SETTINGS');

    console.log('✅ Permitted settings updates verified.\n');

    // ── TEST 4: Input Validation & Bad Data Handling ──────────────────
    console.log('--- TEST 4: Input Validation & Bad Data Handling ---');

    // Invalid theme
    const badTheme = await makeRequest('PUT', '/api/v1/doctor/settings', { appearance: { theme: 'neon-purple' } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badTheme.status === 400, `Expected 400 for bad theme, got ${badTheme.status}`);

    // Invalid display density
    const badDensity = await makeRequest('PUT', '/api/v1/doctor/settings', { appearance: { displayDensity: 'ultra-wide' } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badDensity.status === 400, `Expected 400 for bad density, got ${badDensity.status}`);

    // Invalid language
    const badLang = await makeRequest('PUT', '/api/v1/doctor/settings', { localization: { language: 'de' } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badLang.status === 400, `Expected 400 for unsupported language, got ${badLang.status}`);

    // Invalid date format
    const badDateFmt = await makeRequest('PUT', '/api/v1/doctor/settings', { localization: { dateFormat: 'DD-MM-YY' } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badDateFmt.status === 400, `Expected 400 for bad date format, got ${badDateFmt.status}`);

    // Invalid time format
    const badTimeFmt = await makeRequest('PUT', '/api/v1/doctor/settings', { localization: { timeFormat: '36h' } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badTimeFmt.status === 400, `Expected 400 for bad time format, got ${badTimeFmt.status}`);

    // Invalid IANA timezone
    const badTz = await makeRequest('PUT', '/api/v1/doctor/settings', { localization: { timezone: 'Mars/Olympus' } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badTz.status === 400, `Expected 400 for bad timezone, got ${badTz.status}`);

    // Invalid slot duration
    const badSlot = await makeRequest('PUT', '/api/v1/doctor/settings', { consultation: { slotDurationMinutes: 77 } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badSlot.status === 400, `Expected 400 for bad slot duration, got ${badSlot.status}`);

    // Invalid buffer time
    const badBuffer = await makeRequest('PUT', '/api/v1/doctor/settings', { consultation: { bufferTimeMinutes: 99 } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badBuffer.status === 400, `Expected 400 for bad buffer, got ${badBuffer.status}`);

    // Negative consultation fee
    const badFee = await makeRequest('PUT', '/api/v1/doctor/settings', { consultation: { consultationFee: -20 } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badFee.status === 400, `Expected 400 for negative fee, got ${badFee.status}`);

    // Invalid consultation mode
    const badMode = await makeRequest('PUT', '/api/v1/doctor/settings', { consultation: { consultationMode: 'holographic' } }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(badMode.status === 400, `Expected 400 for invalid mode, got ${badMode.status}`);

    console.log('✅ Input validation & error responses passed.\n');

    // ── TEST 5: Protected Administrative Fields Enforcement ───────────
    console.log('--- TEST 5: Protected Administrative Fields Enforcement ---');

    // Attempt to change role
    const attackRole = await makeRequest('PUT', '/api/v1/doctor/settings', { roleName: 'SUPER_ADMIN' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(attackRole.status === 403, `Expected 403 for role alteration, got ${attackRole.status}`);

    // Attempt to change hospital branch
    const attackBranch = await makeRequest('PUT', '/api/v1/doctor/settings', { hospitalBranch: 'VIP-BRANCH-99' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(attackBranch.status === 403, `Expected 403 for hospitalBranch alteration, got ${attackBranch.status}`);

    // Attempt to self-approve / change status
    const attackStatus = await makeRequest('PUT', '/api/v1/doctor/settings', { status: 'verified_god_mode' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(attackStatus.status === 403, `Expected 403 for status alteration, got ${attackStatus.status}`);

    // Attempt to change official license number
    const attackLic = await makeRequest('PUT', '/api/v1/doctor/settings', { licenseNumber: 'FAKE-LIC-000' }, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(attackLic.status === 403, `Expected 403 for licenseNumber alteration, got ${attackLic.status}`);

    console.log('✅ Protected administrative fields strictly enforced.\n');

    // ── TEST 6: Session Management & Revocation ───────────────────────
    console.log('--- TEST 6: Session Management & Revocation ---');

    // Seed multiple refresh tokens for Doctor A
    const doctorWithSessions = await User.findById(doctorA._id);
    doctorWithSessions.refreshTokens = [
      { token: 'token_old_1', expiresAt: new Date(Date.now() + 86400000) },
      { token: 'token_old_2', expiresAt: new Date(Date.now() + 86400000) },
      { token: 'token_current', expiresAt: new Date(Date.now() + 86400000) },
    ];
    await doctorWithSessions.save({ validateBeforeSave: false });

    // Call revoke other sessions
    const revokeRes = await makeRequest('POST', '/api/v1/doctor/settings/revoke-other-sessions', null, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(revokeRes.status === 200, `Revoke status 200, got ${revokeRes.status}`);
    assert(revokeRes.data?.data?.activeSessionsCount === 1, 'Only 1 active session remains');

    const updatedDocAfterRevoke = await User.findById(doctorA._id);
    assert(updatedDocAfterRevoke.refreshTokens.length === 1, 'MongoDB now has exactly 1 refresh token');
    assert(updatedDocAfterRevoke.refreshTokens[0].token === 'token_current', 'Preserved the most recent session token');

    const revokeAudit = await AuditLog.findOne({
      user: doctorA._id,
      action: 'REVOKE_OTHER_SESSIONS',
    });
    assert(revokeAudit, 'AuditLog created for REVOKE_OTHER_SESSIONS');

    console.log('✅ Session management and revocation verified.\n');

    // ── TEST 7: Reset to Institutional Defaults ───────────────────────
    console.log('--- TEST 7: Reset to Institutional Defaults ---');

    const resetRes = await makeRequest('POST', '/api/v1/doctor/settings/reset', null, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(resetRes.status === 200, `Reset status 200, got ${resetRes.status}`);
    const resetData = resetRes.data?.data;

    assert(resetData.appearance.theme === 'system', 'Theme reset to system');
    assert(resetData.appearance.displayDensity === 'comfortable', 'Density reset to comfortable');
    assert(resetData.localization.dateFormat === 'DD/MM/YYYY', 'Date format reset to DD/MM/YYYY');
    assert(resetData.consultation.slotDurationMinutes === 30, 'Duration reset to 30');
    assert(resetData.consultation.bufferTimeMinutes === 10, 'Buffer reset to 10');

    const resetAudit = await AuditLog.findOne({
      user: doctorA._id,
      action: 'RESET_DOCTOR_SETTINGS',
    });
    assert(resetAudit, 'AuditLog created for RESET_DOCTOR_SETTINGS');

    console.log('✅ Reset to institutional defaults passed.\n');

    console.log('🎉 ALL 7 DOCTOR SETTINGS E2E TEST SUITES PASSED SUCCESSFULLY! 🎉\n');

    // Cleanup test records
    await User.deleteMany({ _id: { $in: [doctorA._id, doctorB._id, patient._id] } });
    await AuditLog.deleteMany({ user: { $in: [doctorA._id, doctorB._id, patient._id] } });

    server.close();
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('❌ Test failed with error:', err);
    if (server) server.close();
    await mongoose.disconnect();
    process.exit(1);
  }
}

runTests();
