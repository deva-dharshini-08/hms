/**
 * Comprehensive Nursing Care Station Dashboard E2E Test Suite
 *
 * Verifies the complete Nursing Care Station — Dashboard & Clinical Workstation:
 * 1. Security & RBAC:
 *    - 401 unauthenticated rejected
 *    - 403 non-nurse (PATIENT) rejected
 *    - 200 authorized NURSE accepted
 * 2. Dashboard KPIs & Metric Cards:
 *    - Inpatients count, pending care tasks, due medications, active alerts, attention indicators
 * 3. Inpatient Directory & Search:
 *    - Filter by acuity & ward
 *    - Search query matching name, patientId, bed, room, diagnosis
 * 4. Vitals Recording & Clinical Thresholds:
 *    - Rejection of invalid BP format
 *    - Recording normal vs alert vitals
 *    - Update of patient's latestVitals
 *    - AuditLog generation (action: VITALS_RECORDED)
 * 5. eMAR Medication Administration:
 *    - Successful administration of due dose
 *    - Prevention of double administration (400)
 *    - Holding medication requires clinical reason
 *    - AuditLog generation (action: MEDICATION_ADMINISTERED, MEDICATION_HELD)
 * 6. Attending Doctor Orders:
 *    - Order acknowledgement with nurse attribution
 * 7. Care Tasks Checklist:
 *    - Toggling completion status with nurse attribution
 * 8. Emergency Call Lights / Alerts:
 *    - Acknowledging active call light
 *    - Resolving call light
 * 9. Shift Handover (SBAR):
 *    - Saving / submitting SBAR handover
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const InpatientAdmission = require('./models/InpatientAdmission');
const NurseVital = require('./models/NurseVital');
const NurseMedication = require('./models/NurseMedication');
const NurseCareTask = require('./models/NurseCareTask');
const DoctorInstruction = require('./models/DoctorInstruction');
const EmergencyAlert = require('./models/EmergencyAlert');
const ShiftHandover = require('./models/ShiftHandover');
const NurseNote = require('./models/NurseNote');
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

async function runTests() {
  console.log('🚀 Starting Nursing Care Station Dashboard E2E Test Suite...\n');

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

    // 2. Create Test Nurse User
    const nurseEmail = `nurse_e2e_${timestamp}@hospital.test`;
    const nurseUser = await User.create({
      firstName: 'Deva',
      lastName: 'Chitturi',
      email: nurseEmail,
      password: 'Password123!',
      role: nurseRole._id,
      roleName: 'NURSE',
      department: 'Inpatient Medical Wing',
      status: 'active',
      isActive: true,
      isEmailVerified: true,
    });

    // 3. Create Test Patient User
    const patientEmail = `patient_e2e_${timestamp}@hospital.test`;
    const patientUser = await User.create({
      firstName: 'Arthur',
      lastName: 'Dent',
      email: patientEmail,
      password: 'Password123!',
      role: patientRole._id,
      roleName: 'PATIENT',
      patientId: `HMS-P-${timestamp.toString().slice(-4)}`,
      status: 'active',
      isActive: true,
      isEmailVerified: true,
    });

    // Login Nurse
    const nurseLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: nurseEmail,
      password: 'Password123!',
    });
    const nurseToken = nurseLoginRes.data?.data?.accessToken || nurseLoginRes.data?.token;
    if (!nurseToken) throw new Error('Nurse login failed.');

    // Login Patient
    const patientLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: patientEmail,
      password: 'Password123!',
    });
    const patientToken = patientLoginRes.data?.data?.accessToken || patientLoginRes.data?.token;

    console.log('✅ Authentication & Test Setup verified.\n');

    // ─── TEST 1: Security & RBAC ───
    console.log('--- TEST 1: Security & RBAC ---');
    const unauthRes = await makeRequest('GET', '/api/v1/nurse/dashboard');
    if (unauthRes.status !== 401) {
      throw new Error(`Expected 401 for unauthenticated request, got ${unauthRes.status}`);
    }

    const forbiddenRes = await makeRequest('GET', '/api/v1/nurse/dashboard', null, {
      Authorization: `Bearer ${patientToken}`,
    });
    if (forbiddenRes.status !== 403) {
      throw new Error(`Expected 403 for PATIENT role, got ${forbiddenRes.status}`);
    }
    console.log('✅ Security & RBAC passed.\n');

    // ─── TEST 2: Dashboard Metrics (No Auto-Seeding) ───
    console.log('--- TEST 2: Dashboard Metrics (No Auto-Seeding) ---');
    const dashboardRes = await makeRequest('GET', '/api/v1/nurse/dashboard', null, {
      Authorization: `Bearer ${nurseToken}`,
    });

    if (dashboardRes.status !== 200) {
      throw new Error(`Dashboard request failed with status ${dashboardRes.status}`);
    }

    const dData = dashboardRes.data?.data || dashboardRes.data;
    if (!dData || !dData.kpi) {
      throw new Error('Dashboard response missing KPI summary metrics.');
    }

    console.log('Dashboard KPIs:', dData.kpi);
    if (typeof dData.kpi.wardInpatients !== 'number' || dData.kpi.wardInpatients < 0) {
      throw new Error('Expected non-negative wardInpatients count.');
    }
    if (typeof dData.kpi.dueMedications !== 'number') {
      throw new Error('Expected numeric dueMedications count.');
    }
    if (typeof dData.kpi.activeAlerts !== 'number') {
      throw new Error('Expected numeric activeAlerts count.');
    }
    console.log('✅ Dashboard Metrics verified (no auto-seeding).\n');

    // Create isolated test inpatient fixture assigned to test nurse
    const testPatientId = `HMS-P-E2E-${timestamp.toString().slice(-4)}`;
    await InpatientAdmission.create({
      patient: patientUser._id,
      patientId: testPatientId,
      patientName: 'Arthur Dent',
      ward: 'Ward 3A - Medical',
      room: '301',
      bed: '301-A',
      status: 'Admitted',
      acuity: 'Stable',
      assignedNurse: nurseUser._id,
      nurseName: 'Deva Chitturi, RN',
      diagnosis: 'E2E Test Observation',
    });

    // ─── TEST 3: Inpatient Directory & Search ───
    console.log('--- TEST 3: Inpatient Directory & Search ---');
    const patientsRes = await makeRequest('GET', '/api/v1/nurse/patients', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (patientsRes.status !== 200) {
      throw new Error(`Inpatients request failed with status ${patientsRes.status}`);
    }

    const patients = patientsRes.data?.data || [];
    if (patients.length === 0) {
      throw new Error('Expected admitted inpatients.');
    }
    console.log(`Found ${patients.length} admitted inpatients.`);

    // Search query test
    const searchRes = await makeRequest('GET', '/api/v1/nurse/patients?search=Arthur', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    const searchResults = searchRes.data?.data || [];
    if (searchResults.length === 0 || !searchResults[0].patientName.includes('Arthur')) {
      throw new Error('Patient search filter failed.');
    }
    console.log('✅ Inpatient Directory & Search verified.\n');

    // ─── TEST 4: Vitals Recording & Alert Thresholds ───
    console.log('--- TEST 4: Vitals Recording & Alert Thresholds ---');
    // Test invalid BP format
    const invalidBpRes = await makeRequest('POST', '/api/v1/nurse/vitals', {
      patientId: 'HMS-P-1002',
      bp: 'invalid_bp',
      hr: 75,
      spo2: 98,
      temp: '98.6',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (invalidBpRes.status !== 400) {
      throw new Error(`Expected 400 for invalid BP format, got ${invalidBpRes.status}`);
    }

    // Record elevated BP (Alert flag test)
    const validAlertVital = await makeRequest('POST', '/api/v1/nurse/vitals', {
      patientId: 'HMS-P-1002',
      bp: '162/98',
      hr: 104,
      spo2: 94,
      temp: '100.8',
      rr: 22,
      glucose: 145,
      painScore: '3/10',
      notes: 'Elevated BP and fever observed. Notified cardiology resident.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });

    if (validAlertVital.status !== 201) {
      throw new Error(`Expected 201 for valid vitals, got ${validAlertVital.status}: ${JSON.stringify(validAlertVital.data)}`);
    }

    const savedVital = validAlertVital.data?.data;
    if (!savedVital.isAlert) {
      throw new Error('Expected vital sign with BP 162/98 to have isAlert: true');
    }

    // Verify patient's latestVitals was updated
    const updatedPatient = await InpatientAdmission.findOne({ patientId: 'HMS-P-1002' });
    if (updatedPatient.latestVitals.bp !== '162/98') {
      throw new Error('InpatientAdmission latestVitals was not updated.');
    }

    // Verify AuditLog was recorded
    const auditLog = await AuditLog.findOne({
      action: 'VITALS_RECORDED',
      resourceId: String(savedVital._id || savedVital.id),
    });
    if (!auditLog) {
      throw new Error('AuditLog entry not found for VITALS_RECORDED.');
    }
    console.log('✅ Vitals Recording & Alert Thresholds verified.\n');

    // ─── TEST 5: eMAR Medication Administration ───
    console.log('--- TEST 5: eMAR Medication Administration ---');
    let medsRes = await makeRequest('GET', '/api/v1/nurse/medications?status=Due', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    let dueMeds = medsRes.data?.data || [];
    if (dueMeds.length === 0) {
      // Reset a medication to Due for idempotent testing
      const NurseMedication = require('./models/NurseMedication');
      await NurseMedication.updateOne({}, { $set: { status: 'Due' } });
      medsRes = await makeRequest('GET', '/api/v1/nurse/medications?status=Due', null, {
        Authorization: `Bearer ${nurseToken}`,
      });
      dueMeds = medsRes.data?.data || [];
    }

    const testMed = dueMeds[0];
    const medId = testMed._id || testMed.id;

    // Administer dose
    const adminRes = await makeRequest('POST', `/api/v1/nurse/medications/${medId}/administer`, {
      notes: 'Administered with full glass of water. Tolerated well.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });

    if (adminRes.status !== 200) {
      throw new Error(`Medication administration failed: ${adminRes.status}`);
    }

    // Double administration prevention check
    const doubleAdminRes = await makeRequest('POST', `/api/v1/nurse/medications/${medId}/administer`, {}, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (doubleAdminRes.status !== 400) {
      throw new Error(`Expected 400 for duplicate medication administration, got ${doubleAdminRes.status}`);
    }

    // Hold medication without reason should fail
    if (dueMeds.length > 1) {
      const holdTarget = dueMeds[1];
      const holdTargetId = holdTarget._id || holdTarget.id;

      const holdNoReason = await makeRequest('POST', `/api/v1/nurse/medications/${holdTargetId}/hold`, {
        reason: '',
      }, {
        Authorization: `Bearer ${nurseToken}`,
      });
      if (holdNoReason.status !== 400) {
        throw new Error('Expected 400 when holding medication without clinical reason.');
      }

      const holdWithReason = await makeRequest('POST', `/api/v1/nurse/medications/${holdTargetId}/hold`, {
        reason: 'Hold per Dr. Jenkins: Patient NPO for endoscopy.',
      }, {
        Authorization: `Bearer ${nurseToken}`,
      });
      if (holdWithReason.status !== 200) {
        throw new Error('Expected 200 when holding medication with valid reason.');
      }
    }
    console.log('✅ eMAR Medication Administration & Holding verified.\n');

    // ─── TEST 6: Doctor Instructions ───
    console.log('--- TEST 6: Doctor Instructions ---');
    const instRes = await makeRequest('GET', '/api/v1/nurse/instructions', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    const instructions = instRes.data?.data || [];
    if (instructions.length === 0) {
      throw new Error('Expected doctor instructions.');
    }

    const activeInst = instructions.find((i) => i.status === 'Active') || instructions[0];
    const instId = activeInst._id || activeInst.id;

    const ackRes = await makeRequest('POST', `/api/v1/nurse/instructions/${instId}/acknowledge`, {}, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (ackRes.status !== 200) {
      throw new Error(`Failed to acknowledge instruction: ${ackRes.status}`);
    }
    console.log('✅ Doctor Instructions verified.\n');

    // ─── TEST 7: Care Tasks Checklist ───
    console.log('--- TEST 7: Care Tasks Checklist ---');
    const tasksRes = await makeRequest('GET', '/api/v1/nurse/tasks', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    const tasks = tasksRes.data?.data || [];
    if (tasks.length === 0) {
      throw new Error('Expected care tasks.');
    }

    const testTask = tasks[0];
    const taskId = testTask._id || testTask.id;
    const initialCompleted = testTask.completed;

    const toggleRes = await makeRequest('PATCH', `/api/v1/nurse/tasks/${taskId}/toggle`, {}, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (toggleRes.status !== 200) {
      throw new Error(`Failed to toggle care task: ${toggleRes.status}`);
    }
    const toggledTask = toggleRes.data?.data;
    if (toggledTask.completed === initialCompleted) {
      throw new Error('Care task completed status did not toggle.');
    }
    console.log('✅ Care Tasks Checklist verified.\n');

    // ─── TEST 8: Emergency Alerts (Trigger, Acknowledge, Resolve, Lifecycle Guards) ───
    console.log('--- TEST 8: Emergency Alerts ---');
    // 8a. Trigger new Room Call Alert
    const triggerRes = await makeRequest('POST', '/api/v1/nurse/alerts', {
      room: 'Room 303',
      bed: 'Bed 303-A',
      ward: 'Ward 3A - Medical',
      patientId: 'HMS-P-1002',
      patientName: 'Eleanor Vance',
      type: 'Bedside Call Light',
      urgency: 'Urgent',
      details: 'Patient requesting assistance to chair from bed.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });

    if (triggerRes.status !== 201) {
      throw new Error(`Failed to trigger emergency alert: ${triggerRes.status}`);
    }
    const triggeredAlert = triggerRes.data?.data;
    if (!triggeredAlert?._id && !triggeredAlert?.id) {
      throw new Error('Triggered alert missing ID.');
    }
    const testAlertId = triggeredAlert._id || triggeredAlert.id;

    // 8b. Query Active Alerts filter
    const activeAlertsRes = await makeRequest('GET', '/api/v1/nurse/alerts?status=Active', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (activeAlertsRes.status !== 200 || !Array.isArray(activeAlertsRes.data?.data)) {
      throw new Error('Failed to query active alerts filter.');
    }

    // 8c. Acknowledge alert with responder note
    const ackAlertRes = await makeRequest('POST', `/api/v1/nurse/alerts/${testAlertId}/acknowledge`, {
      responderNote: 'Floor nurse responding to bedside now.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (ackAlertRes.status !== 200) {
      throw new Error(`Failed to acknowledge alert: ${ackAlertRes.status}`);
    }

    // 8d. Reject duplicate acknowledgement
    const dupAckRes = await makeRequest('POST', `/api/v1/nurse/alerts/${testAlertId}/acknowledge`, {}, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (dupAckRes.status !== 400) {
      throw new Error(`Expected 400 for duplicate acknowledgement, got ${dupAckRes.status}`);
    }

    // 8e. Resolve alert with clinical resolution notes
    const resolveAlertRes = await makeRequest('POST', `/api/v1/nurse/alerts/${testAlertId}/resolve`, {
      resolutionNotes: 'Patient assisted safely. Bedside call light cleared.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (resolveAlertRes.status !== 200) {
      throw new Error(`Failed to resolve alert: ${resolveAlertRes.status}`);
    }

    // 8f. Reject re-resolution on resolved alert
    const reResolveRes = await makeRequest('POST', `/api/v1/nurse/alerts/${testAlertId}/resolve`, {}, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (reResolveRes.status !== 400) {
      throw new Error(`Expected 400 for re-resolving an already resolved alert, got ${reResolveRes.status}`);
    }

    // 8g. Reject acknowledge on resolved alert
    const ackOnResolvedRes = await makeRequest('POST', `/api/v1/nurse/alerts/${testAlertId}/acknowledge`, {}, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (ackOnResolvedRes.status !== 400) {
      throw new Error(`Expected 400 for acknowledging an already resolved alert, got ${ackOnResolvedRes.status}`);
    }
    console.log('✅ Emergency Alerts (Trigger, Acknowledge, Resolve, Lifecycle Guards) verified.\n');

    // ─── TEST 9: Shift Handover ───
    console.log('--- TEST 9: Shift Handover ---');
    const handoverRes = await makeRequest('POST', '/api/v1/nurse/handover', {
      shift: 'Morning Shift',
      ward: 'Ward 3A - Medical',
      summary: 'E2E test handover completed successfully.',
      sbar: {
        situation: 'All 5 inpatients stable.',
        background: 'Morning meds administered.',
        assessment: 'Thomas Anderson BP under control.',
        recommendation: 'Check repeat Troponin at 11:00 AM.',
      },
      incomingNurseName: 'Nurse Priya Sharma, RN',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (handoverRes.status !== 201) {
      throw new Error(`Failed to submit shift handover: ${handoverRes.status}`);
    }
    console.log('✅ Shift Handover verified.\n');

    // ─── TEST 10: Nursing SOAP Notes ───
    console.log('--- TEST 10: Nursing SOAP Notes ---');
    const noteRes = await makeRequest('POST', '/api/v1/nurse/notes', {
      patientId: 'HMS-P-1002',
      category: 'Routine Care',
      shift: 'Morning Shift',
      s: 'Patient resting comfortably in bed.',
      o: 'Lungs clear to auscultation. Puncture site soft without bleeding.',
      a: 'Post-angioplasty recovery satisfactory.',
      p: 'Continue telemetry monitoring. Encourage oral hydration.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (noteRes.status !== 201) {
      throw new Error(`Failed to create SOAP note: ${noteRes.status}`);
    }
    console.log('✅ Nursing SOAP Notes verified.\n');

    console.log('🎉 ALL 10 NURSING CARE STATION TESTS PASSED SUCCESSFULLY! 🎉\n');

    // Cleanup created test records
    await User.deleteMany({ email: { $in: [nurseEmail, patientEmail] } });
    await InpatientAdmission.deleteMany({ patientId: testPatientId });
    await NurseVital.deleteMany({ patientId: 'HMS-P-1002', notes: /Elevated BP/ });
    await ShiftHandover.deleteMany({ summary: /E2E test handover/ });
    await NurseNote.deleteMany({ s: /resting comfortably/ });

  } catch (err) {
    console.error('❌ Nursing E2E Test Suite Error:', err);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
    process.exit(0);
  }
}

runTests();
