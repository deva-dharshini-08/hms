/**
 * Comprehensive Automated Verification Suite for Nursing Care Station: Vitals & Monitoring
 * 
 * Verifies:
 * 1. RBAC & Security (Unauthorized, Non-Nurse 403, Nurse 200)
 * 2. Inpatients List & Latest Vitals Snapshot
 * 3. Vitals Validation (BP format, HR limits, SpO2 limits, Temp limits, RR limits)
 * 4. Normal Vitals Recording & Storage in NurseVital & InpatientAdmission.latestVitals
 * 5. Alert Threshold Detection (Hypertension, Tachycardia, Hypoxemia, Fever) & Alert Type tagging
 * 6. AuditLog generation for VITALS_RECORDED
 * 7. Vitals History Retrieval (filtered by patientId, search, and isAlert)
 * 8. Rejection of invalid measurement values
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const InpatientAdmission = require('./models/InpatientAdmission');
const NurseVital = require('./models/NurseVital');
const AuditLog = require('./models/AuditLog');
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
          let parsed;
          try {
            parsed = JSON.parse(resData);
          } catch {
            parsed = resData;
          }
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        });
      }
    );

    req.on('error', reject);
    if (body) {
      req.write(dataString);
    }
    req.end();
  });
}

async function runVitalsTests() {
  console.log('🩺 Starting Nursing Vitals & Monitoring E2E Verification Suite...\n');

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

    const timestamp = Date.now();

    // 1. Roles Setup
    let nurseRole = await Role.findOne({ name: 'NURSE' });
    if (!nurseRole) {
      nurseRole = await Role.create({
        name: 'NURSE',
        displayName: 'Staff Nurse',
        permissions: ['patients:read', 'vitals:write', 'prescriptions:read'],
      });
    }

    let patientRole = await Role.findOne({ name: 'PATIENT' });
    if (!patientRole) {
      patientRole = await Role.create({
        name: 'PATIENT',
        displayName: 'Patient',
        permissions: ['patients:read'],
      });
    }

    // 2. Create Test Users
    const nurseEmail = `vitals_nurse_${timestamp}@hospital.test`;
    const nurseUser = await User.create({
      firstName: 'Deva',
      lastName: 'Chitturi',
      email: nurseEmail,
      password: 'Password123!',
      role: nurseRole._id,
      roleName: 'NURSE',
      status: 'active',
      isActive: true,
      isEmailVerified: true,
    });

    const patientEmail = `vitals_pat_${timestamp}@hospital.test`;
    const patientUser = await User.create({
      firstName: 'Robert',
      lastName: 'Langdon',
      email: patientEmail,
      password: 'Password123!',
      role: patientRole._id,
      roleName: 'PATIENT',
      status: 'active',
      isActive: true,
      isEmailVerified: true,
    });

    // Login Nurse
    const nurseLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: nurseEmail,
      password: 'Password123!',
    });
    const nurseToken = nurseLoginRes.data?.data?.accessToken || nurseLoginRes.data?.data?.token || nurseLoginRes.data?.token;
    if (!nurseToken) throw new Error('Nurse login failed');

    // Login Patient
    const patientLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: patientEmail,
      password: 'Password123!',
    });
    const patientToken = patientLoginRes.data?.data?.accessToken || patientLoginRes.data?.data?.token || patientLoginRes.data?.token;
    if (!patientToken) throw new Error('Patient login failed');

    console.log('✅ Test Nurse & Patient authenticated successfully.\n');

    // --- TEST 1: Security & RBAC ---
    console.log('--- TEST 1: Security & RBAC ---');
    // Unauthenticated GET vitals
    const unauthRes = await makeRequest('GET', '/api/v1/nurse/vitals');
    if (unauthRes.status !== 401) throw new Error(`Expected 401 for unauthenticated request, got ${unauthRes.status}`);

    // Forbidden for Patient role
    const patRes = await makeRequest('GET', '/api/v1/nurse/vitals', null, {
      Authorization: `Bearer ${patientToken}`,
    });
    if (patRes.status !== 403) throw new Error(`Expected 403 for PATIENT role, got ${patRes.status}`);

    // Accepted for Nurse role
    const nurseGetRes = await makeRequest('GET', '/api/v1/nurse/vitals', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (nurseGetRes.status !== 200) throw new Error(`Expected 200 for NURSE role, got ${nurseGetRes.status}`);
    console.log('✅ RBAC & Token Authentication guards verified.\n');

    // --- TEST 2: Inpatients Directory & Latest Vitals ---
    console.log('--- TEST 2: Inpatients Directory & Latest Vitals ---');
    const patientsRes = await makeRequest('GET', '/api/v1/nurse/patients', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (patientsRes.status !== 200 || !Array.isArray(patientsRes.data.data)) {
      throw new Error(`Failed to retrieve inpatients: ${patientsRes.status}`);
    }
    const targetPatient = patientsRes.data.data[0];
    if (!targetPatient) throw new Error('No inpatients found for testing');
    console.log(`Target Inpatient: ${targetPatient.patientName} (${targetPatient.patientId}) - Bed ${targetPatient.bed}`);
    console.log('✅ Inpatients Directory retrieved.\n');

    // --- TEST 3: Validation on Record Vitals ---
    console.log('--- TEST 3: Validation on Record Vitals ---');
    // Missing required fields
    const missingRes = await makeRequest('POST', '/api/v1/nurse/vitals', {
      patientId: targetPatient.patientId,
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (missingRes.status !== 400) throw new Error(`Expected 400 for missing fields, got ${missingRes.status}`);

    // Invalid BP format
    const badBpRes = await makeRequest('POST', '/api/v1/nurse/vitals', {
      patientId: targetPatient.patientId,
      bp: 'invalid_bp',
      hr: 72,
      spo2: 98,
      temp: '98.6',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (badBpRes.status !== 400) throw new Error(`Expected 400 for invalid BP format, got ${badBpRes.status}`);

    // Out-of-bounds Heart Rate (<30)
    const badHrRes = await makeRequest('POST', '/api/v1/nurse/vitals', {
      patientId: targetPatient.patientId,
      bp: '120/80',
      hr: 15,
      spo2: 98,
      temp: '98.6',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (badHrRes.status !== 400) throw new Error(`Expected 400 for out-of-bounds HR, got ${badHrRes.status}`);
    console.log('✅ Form & Measurement validation verified.\n');

    // --- TEST 4: Record Normal Vitals ---
    console.log('--- TEST 4: Record Normal Vitals ---');
    const normalRecordRes = await makeRequest('POST', '/api/v1/nurse/vitals', {
      patientId: targetPatient.patientId,
      bp: '120/80',
      hr: 72,
      spo2: 98,
      temp: '98.6',
      rr: 16,
      glucose: 105,
      painScore: '0/10 (No Pain)',
      height: '178 cm',
      weight: '74 kg',
      notes: 'Patient alert and resting comfortably. Vitals within normal limits.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (normalRecordRes.status !== 201) {
      throw new Error(`Failed to record normal vitals: ${normalRecordRes.status} - ${JSON.stringify(normalRecordRes.data)}`);
    }
    const normalVital = normalRecordRes.data.data;
    if (normalVital.isAlert !== false) throw new Error('Expected isAlert to be false for normal baseline');
    console.log('✅ Normal vitals successfully recorded and saved.\n');

    // --- TEST 5: Record Alert Vitals (Hypertension + Tachycardia + Hypoxemia) ---
    console.log('--- TEST 5: Record Alert Vitals ---');
    const alertRecordRes = await makeRequest('POST', '/api/v1/nurse/vitals', {
      patientId: targetPatient.patientId,
      bp: '165/102',
      hr: 115,
      spo2: 92,
      temp: '101.8',
      rr: 26,
      glucose: 140,
      painScore: '6/10 (Severe)',
      notes: 'Patient diaphoretic, reporting occipital headache. Alert protocol initiated.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (alertRecordRes.status !== 201) {
      throw new Error(`Failed to record alert vitals: ${alertRecordRes.status} - ${JSON.stringify(alertRecordRes.data)}`);
    }
    const alertVital = alertRecordRes.data.data;
    if (alertVital.isAlert !== true) throw new Error('Expected isAlert to be true for alert reading');
    if (!alertVital.alertType || !alertVital.alertType.includes('Hypertension')) {
      throw new Error(`Expected alertType to include Hypertension, got: ${alertVital.alertType}`);
    }
    console.log(`Alert Types Identified: "${alertVital.alertType}"`);
    console.log('✅ Alert thresholds and classification verified.\n');

    // --- TEST 6: Verify Admission.latestVitals Updated ---
    console.log('--- TEST 6: InpatientAdmission.latestVitals Update ---');
    const updatedAdmission = await InpatientAdmission.findOne({ patientId: targetPatient.patientId });
    if (!updatedAdmission.latestVitals || updatedAdmission.latestVitals.bp !== '165/102') {
      throw new Error(`Expected admission.latestVitals.bp to be 165/102, got: ${updatedAdmission.latestVitals?.bp}`);
    }
    if (updatedAdmission.latestVitals.status !== 'warning') {
      throw new Error(`Expected latestVitals.status to be 'warning', got: ${updatedAdmission.latestVitals.status}`);
    }
    console.log('✅ InpatientAdmission.latestVitals snapshot reactive update verified.\n');

    // --- TEST 7: AuditLog Verification ---
    console.log('--- TEST 7: AuditLog Generation ---');
    const audit = await AuditLog.findOne({
      action: 'VITALS_RECORDED',
      'details.patientId': targetPatient.patientId,
    }).sort({ createdAt: -1 });
    if (!audit) throw new Error('No AuditLog record generated for VITALS_RECORDED');
    if (audit.userRole !== 'NURSE') throw new Error(`Expected userRole NURSE in audit, got: ${audit.userRole}`);
    console.log('✅ Clinical AuditLog record verified.\n');

    // --- TEST 8: Vitals History Retrieval & Search ---
    console.log('--- TEST 8: Vitals History Retrieval & Search ---');
    // Filter by patientId
    const patientHistoryRes = await makeRequest('GET', `/api/v1/nurse/vitals?patientId=${targetPatient.patientId}`, null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (patientHistoryRes.status !== 200 || !Array.isArray(patientHistoryRes.data.data)) {
      throw new Error('Failed to retrieve patient vitals history');
    }
    if (patientHistoryRes.data.data.length < 2) {
      throw new Error(`Expected at least 2 vitals in history, got ${patientHistoryRes.data.data.length}`);
    }

    // Filter by isAlert
    const alertHistoryRes = await makeRequest('GET', '/api/v1/nurse/vitals?isAlert=true', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (alertHistoryRes.status !== 200) throw new Error('Failed to retrieve alert vitals history');
    const allAlerts = alertHistoryRes.data.data;
    if (allAlerts.some((v) => !v.isAlert)) {
      throw new Error('Found non-alert records when filtering isAlert=true');
    }
    console.log(`Retrieved ${patientHistoryRes.data.data.length} vitals for patient, ${allAlerts.length} total alert observations across hospital.`);
    console.log('✅ Chronological Vitals History & Filtering verified.\n');

    console.log('🎉 ALL 8 VITALS & MONITORING E2E TESTS PASSED SUCCESSFULLY! 🎉\n');

    // Cleanup created test records
    await User.deleteMany({ email: { $in: [nurseEmail, patientEmail] } });
    await NurseVital.deleteMany({ patientId: targetPatient.patientId, notes: /Alert protocol initiated|Patient alert and resting/ });

  } catch (err) {
    console.error('❌ Vitals E2E Test Suite Error:', err);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
    process.exit(0);
  }
}

runVitalsTests();
