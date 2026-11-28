/**
 * Nursing Care Station Application Settings E2E Test Suite
 *
 * Validates:
 * 1. Security & RBAC:
 *    - 401 on unauthenticated GET /api/v1/nurse/settings
 *    - 403 on non-nurse role accessing GET /api/v1/nurse/settings
 *    - 401 on unauthenticated PUT /api/v1/nurse/settings
 * 2. Settings Retrieval (GET /api/v1/nurse/settings):
 *    - Returns appearance, localization, notifications, workspace
 *    - Mandatory emergency alerts locked to true
 * 3. Settings Updates (PUT /api/v1/nurse/settings):
 *    - Valid updates persist in MongoDB
 *    - Verification via subsequent GET
 * 4. Input Validation & Bad Data Rejection:
 *    - Invalid theme rejected with 400
 *    - Invalid date format rejected with 400
 *    - Invalid timezone rejected with 400
 *    - Unsupported language rejected with 400
 * 5. Active Session Revocation:
 *    - POST /api/v1/nurse/settings/revoke-other-sessions succeeds
 * 6. Reset to Institutional Defaults:
 *    - POST /api/v1/nurse/settings/reset restores standard defaults
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const app = require('./app');

let server;
let serverPort;

function makeRequest(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const dataString = body ? JSON.stringify(body) : '';
    const reqHeaders = { ...headers };
    if (body) {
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
            const parsed = resData ? JSON.parse(resData) : null;
            resolve({ statusCode: res.statusCode, headers: res.headers, body: parsed });
          } catch (e) {
            resolve({ statusCode: res.statusCode, headers: res.headers, raw: resData });
          }
        });
      }
    );

    req.on('error', reject);
    if (body) req.write(dataString);
    req.end();
  });
}

async function runTests() {
  console.log('\n============================================================');
  console.log('   NURSING CARE STATION — APPLICATION SETTINGS TEST SUITE   ');
  console.log('============================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(desc, condition, details = '') {
    if (condition) {
      console.log(`  [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${desc} ${details ? '— ' + details : ''}`);
      failed++;
    }
  }

  try {
    await connectDB();

    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        serverPort = server.address().port;
        console.log(`Test server running on port ${serverPort}\n`);
        resolve();
      });
    });

    // 1. Find or create nurse role and nurse user
    let nurseRole = await Role.findOne({ name: 'nurse' });
    if (!nurseRole) {
      nurseRole = await Role.create({
        name: 'nurse',
        displayName: 'Registered Nurse',
        description: 'Nursing station access',
        permissions: ['nurse_access', 'view_patients'],
      });
    }

    let patientRole = await Role.findOne({ name: 'patient' });
    if (!patientRole) {
      patientRole = await Role.create({
        name: 'patient',
        displayName: 'Patient',
        description: 'Patient portal access',
        permissions: ['patient_access'],
      });
    }

    // Seed test nurse
    const nurseEmail = `test.nurse.settings.${Date.now()}@hms.local`;
    const nursePassword = 'NurseTestPassword123!';
    let nurseUser = await User.create({
      firstName: 'Florence',
      lastName: 'Nightingale',
      email: nurseEmail,
      password: nursePassword,
      role: nurseRole._id,
      roleName: 'nurse',
      approvalStatus: 'approved',
      status: 'active',
    });

    // Seed test patient
    const patientEmail = `test.patient.settings.${Date.now()}@hms.local`;
    let patientUser = await User.create({
      firstName: 'John',
      lastName: 'Doe',
      email: patientEmail,
      password: 'PatientTestPassword123!',
      role: patientRole._id,
      roleName: 'patient',
      approvalStatus: 'approved',
      status: 'active',
    });

    // Login nurse
    const nurseLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: nurseEmail,
      password: nursePassword,
    });
    const nurseToken = nurseLoginRes.body?.data?.accessToken || nurseLoginRes.body?.accessToken;
    const nurseRefreshToken = nurseLoginRes.body?.data?.refreshToken || nurseLoginRes.body?.refreshToken;
    const nurseHeaders = { Authorization: `Bearer ${nurseToken}` };

    // Login patient
    const patientLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: patientEmail,
      password: 'PatientTestPassword123!',
    });
    const patientToken = patientLoginRes.body?.data?.accessToken || patientLoginRes.body?.accessToken;
    const patientHeaders = { Authorization: `Bearer ${patientToken}` };

    console.log('--- 1. Security & Role-Based Access Control ---');

    // 1.1 Unauthenticated GET
    const unauthGetRes = await makeRequest('GET', '/api/v1/nurse/settings');
    assert('Unauthenticated GET /api/v1/nurse/settings returns 401', unauthGetRes.statusCode === 401);

    // 1.2 Non-nurse role GET
    const patientGetRes = await makeRequest('GET', '/api/v1/nurse/settings', null, patientHeaders);
    assert('Patient role GET /api/v1/nurse/settings returns 403', patientGetRes.statusCode === 403);

    // 1.3 Unauthenticated PUT
    const unauthPutRes = await makeRequest('PUT', '/api/v1/nurse/settings', { appearance: { theme: 'dark' } });
    assert('Unauthenticated PUT /api/v1/nurse/settings returns 401', unauthPutRes.statusCode === 401);

    console.log('\n--- 2. Settings Retrieval (GET) ---');

    // 2.1 Authorized nurse GET
    const nurseGetRes = await makeRequest('GET', '/api/v1/nurse/settings', null, nurseHeaders);
    assert('Authorized nurse GET /api/v1/nurse/settings returns 200', nurseGetRes.statusCode === 200);

    const initialData = nurseGetRes.body?.data?.data || nurseGetRes.body?.data;
    assert('Response contains appearance section', !!initialData?.appearance);
    assert('Response contains localization section', !!initialData?.localization);
    assert('Response contains notifications section', !!initialData?.notifications);
    assert('Response contains workspace section', !!initialData?.workspace);
    assert('Emergency alerts is strictly locked to true', initialData?.notifications?.emergencyAlerts === true);

    console.log('\n--- 3. Permitted Settings Updates (PUT) ---');

    // 3.1 Update appearance, localization, notifications, workspace
    const updatePayload = {
      appearance: {
        theme: 'dark',
        displayDensity: 'compact',
        reducedMotion: true,
      },
      localization: {
        dateFormat: 'YYYY-MM-DD',
        timeFormat: '24h',
        timezone: 'Asia/Dubai',
      },
      notifications: {
        doctorInstructions: false,
        careTaskReminders: true,
        shiftHandoverReminders: false,
      },
      workspace: {
        defaultPatientListView: 'card',
        defaultPatientSort: 'room',
        defaultLandingTab: 'vitals',
      },
    };

    const putRes = await makeRequest('PUT', '/api/v1/nurse/settings', updatePayload, nurseHeaders);
    assert('PUT /api/v1/nurse/settings returns 200', putRes.statusCode === 200);

    // 3.2 Verify persistence via subsequent GET
    const verifyGetRes = await makeRequest('GET', '/api/v1/nurse/settings', null, nurseHeaders);
    const updatedData = verifyGetRes.body?.data?.data || verifyGetRes.body?.data;

    assert('Theme updated to dark', updatedData?.appearance?.theme === 'dark');
    assert('Display density updated to compact', updatedData?.appearance?.displayDensity === 'compact');
    assert('Reduced motion updated to true', updatedData?.appearance?.reducedMotion === true);
    assert('Date format updated to YYYY-MM-DD', updatedData?.localization?.dateFormat === 'YYYY-MM-DD');
    assert('Time format updated to 24h', updatedData?.localization?.timeFormat === '24h');
    assert('Timezone updated to Asia/Dubai', updatedData?.localization?.timezone === 'Asia/Dubai');
    assert('Doctor instructions notification updated to false', updatedData?.notifications?.doctorInstructions === false);
    assert('Emergency alerts remains true (mandatory)', updatedData?.notifications?.emergencyAlerts === true);
    assert('Default patient list view updated to card', updatedData?.workspace?.defaultPatientListView === 'card');
    assert('Default landing tab updated to vitals', updatedData?.workspace?.defaultLandingTab === 'vitals');

    console.log('\n--- 4. Input Validation & Bad Data Rejection ---');

    // 4.1 Invalid theme
    const badThemeRes = await makeRequest('PUT', '/api/v1/nurse/settings', { appearance: { theme: 'neon-glow' } }, nurseHeaders);
    assert('Invalid theme is rejected with 400', badThemeRes.statusCode === 400);

    // 4.2 Invalid display density
    const badDensityRes = await makeRequest('PUT', '/api/v1/nurse/settings', { appearance: { displayDensity: 'ultra-wide' } }, nurseHeaders);
    assert('Invalid display density is rejected with 400', badDensityRes.statusCode === 400);

    // 4.3 Invalid date format
    const badDateRes = await makeRequest('PUT', '/api/v1/nurse/settings', { localization: { dateFormat: 'DD.MM.YY' } }, nurseHeaders);
    assert('Invalid date format is rejected with 400', badDateRes.statusCode === 400);

    // 4.4 Invalid timezone
    const badTzRes = await makeRequest('PUT', '/api/v1/nurse/settings', { localization: { timezone: 'Fake/Timezone' } }, nurseHeaders);
    assert('Invalid timezone is rejected with 400', badTzRes.statusCode === 400);

    // 4.5 Unsupported language
    const badLangRes = await makeRequest('PUT', '/api/v1/nurse/settings', { localization: { language: 'fr' } }, nurseHeaders);
    assert('Unsupported language is rejected with 400', badLangRes.statusCode === 400);

    // 4.6 Empty update body
    const emptyRes = await makeRequest('PUT', '/api/v1/nurse/settings', {}, nurseHeaders);
    assert('Empty preference update is rejected with 400', emptyRes.statusCode === 400);

    console.log('\n--- 5. Active Session Management & Revocation ---');

    const revokeRes = await makeRequest(
      'POST',
      '/api/v1/nurse/settings/revoke-other-sessions',
      { currentRefreshToken: nurseRefreshToken },
      nurseHeaders
    );
    assert('POST /api/v1/nurse/settings/revoke-other-sessions returns 200', revokeRes.statusCode === 200);

    console.log('\n--- 6. Reset to Institutional Defaults ---');

    const resetRes = await makeRequest('POST', '/api/v1/nurse/settings/reset', {}, nurseHeaders);
    assert('POST /api/v1/nurse/settings/reset returns 200', resetRes.statusCode === 200);

    const postResetGet = await makeRequest('GET', '/api/v1/nurse/settings', null, nurseHeaders);
    const resetData = postResetGet.body?.data?.data || postResetGet.body?.data;

    assert('Theme restored to system', resetData?.appearance?.theme === 'system');
    assert('Display density restored to comfortable', resetData?.appearance?.displayDensity === 'comfortable');
    assert('Date format restored to DD/MM/YYYY', resetData?.localization?.dateFormat === 'DD/MM/YYYY');
    assert('Time format restored to 12h', resetData?.localization?.timeFormat === '12h');
    assert('Landing tab restored to dashboard', resetData?.workspace?.defaultLandingTab === 'dashboard');

    // Clean up test records
    await User.deleteMany({ _id: { $in: [nurseUser._id, patientUser._id] } });

    console.log('\n============================================================');
    console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================\n');

    process.exit(failed > 0 ? 1 : 0);
  } catch (error) {
    console.error('Test execution error:', error);
    process.exit(1);
  } finally {
    if (server) server.close();
    if (mongoose.connection?.readyState) await mongoose.connection.close();
  }
}

runTests();
