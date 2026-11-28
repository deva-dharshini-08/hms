/**
 * Emergency Alerts Station E2E Verification Test Suite
 *
 * Comprehensive end-to-end test suite for Nursing Care Station — Emergency Alerts:
 * 1. Authentication & RBAC (401 unauthenticated, 403 PATIENT, 200 NURSE)
 * 2. Manual Alert Activation & Validation (room/bed required, auto alertCode, activityHistory)
 * 3. KPI Summary Metrics (Real database aggregation: activeCritical, highPriority, unacknowledged, etc.)
 * 4. Multi-field Search and Filter Combining (priority, status, category, ward, assignedTo)
 * 5. Complete Lifecycle State Transitions:
 *    - Active -> Acknowledge -> In Progress (Start Response) -> Escalate -> Resolve
 * 6. Lifecycle Transition Guards & Validation (blocking invalid transitions on resolved alerts)
 * 7. Idempotent Clinical Alert Synchronization (abnormal vitals & STAT doctor instructions)
 * 8. Clinical Audit Trail & AuditLog Verification
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const EmergencyAlert = require('./models/EmergencyAlert');
const NurseVital = require('./models/NurseVital');
const DoctorInstruction = require('./models/DoctorInstruction');
const InpatientAdmission = require('./models/InpatientAdmission');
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
  console.log('🚀 Starting Nursing Care Station — Emergency Alerts E2E Verification Suite...\n');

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

    // 1. Roles & Users Setup
    let nurseRole = await Role.findOne({ name: 'NURSE' });
    if (!nurseRole) {
      nurseRole = await Role.create({
        name: 'NURSE',
        displayName: 'Staff Nurse',
        permissions: ['patients:read', 'vitals:write', 'alerts:manage'],
      });
    }

    let patientRole = await Role.findOne({ name: 'PATIENT' });
    if (!patientRole) {
      patientRole = await Role.create({
        name: 'PATIENT',
        displayName: 'Inpatient',
        permissions: [],
      });
    }

    const testNurse = await User.create({
      firstName: 'Florence',
      lastName: 'Nightingale',
      email: `nurse_alert_${timestamp}@hms.test`,
      password: 'Password@123',
      role: nurseRole._id,
      roleName: 'NURSE',
      department: 'Critical Care Unit',
      status: 'active',
      isActive: true,
      isEmailVerified: true,
    });

    const testPatientUser = await User.create({
      firstName: 'Inpatient',
      lastName: 'User',
      email: `patient_alert_${timestamp}@hms.test`,
      password: 'Password@123',
      role: patientRole._id,
      roleName: 'PATIENT',
      status: 'active',
      isActive: true,
      isEmailVerified: true,
    });

    // Login Nurse
    const nurseLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: testNurse.email,
      password: 'Password@123',
    });
    const nurseToken = nurseLoginRes.data?.data?.accessToken || nurseLoginRes.data?.token;
    if (!nurseToken) {
      throw new Error(`Nurse login failed: ${JSON.stringify(nurseLoginRes.data)}`);
    }
    const nurseHeaders = { Authorization: `Bearer ${nurseToken}` };

    // Login Non-Nurse (PATIENT)
    const patientLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: testPatientUser.email,
      password: 'Password@123',
    });
    const patientToken = patientLoginRes.data?.data?.accessToken || patientLoginRes.data?.token;
    const patientHeaders = { Authorization: `Bearer ${patientToken}` };

    console.log('✅ Authentication setup completed.\n');

    // TEST 1: Security & RBAC
    console.log('--- TEST 1: Security & RBAC ---');
    const unauthRes = await makeRequest('GET', '/api/v1/nurse/alerts');
    console.log(`Unauthenticated GET /nurse/alerts -> Status: ${unauthRes.status}`);
    if (unauthRes.status !== 401) throw new Error(`Expected 401 unauth, got ${unauthRes.status}`);

    const patientRes = await makeRequest('GET', '/api/v1/nurse/alerts', null, patientHeaders);
    console.log(`PATIENT role GET /nurse/alerts -> Status: ${patientRes.status}`);
    if (patientRes.status !== 403) throw new Error(`Expected 403 forbidden, got ${patientRes.status}`);

    const nurseRes = await makeRequest('GET', '/api/v1/nurse/alerts', null, nurseHeaders);
    console.log(`NURSE role GET /nurse/alerts -> Status: ${nurseRes.status}`);
    if (nurseRes.status !== 200) throw new Error(`Expected 200 for nurse, got ${nurseRes.status}`);
    console.log('✅ TEST 1 PASSED: Strict RBAC verified.\n');

    // TEST 2: Validation on Manual Alert Activation
    console.log('--- TEST 2: Alert Activation & Validation ---');
    // Missing room/bed
    const badAlertRes = await makeRequest('POST', '/api/v1/nurse/alerts', {
      room: '',
      bed: '',
      details: 'Test without location',
    }, nurseHeaders);
    console.log(`Trigger without room/bed -> Status: ${badAlertRes.status}`);
    if (badAlertRes.status !== 400) throw new Error(`Expected 400 for missing room/bed, got ${badAlertRes.status}`);

    // Valid trigger
    const validAlertRes = await makeRequest('POST', '/api/v1/nurse/alerts', {
      room: 'Room 304',
      bed: 'Bed 304-A',
      ward: 'Ward 3A - Medical',
      patientName: 'Arthur Dent',
      patientId: `P-${timestamp}`,
      category: 'Clinical Vitals',
      priority: 'Critical',
      urgency: 'Critical',
      type: 'Telemetry Alarm',
      details: 'Ventricular tachycardia detected on bedside telemetry',
    }, nurseHeaders);

    console.log(`Trigger valid critical alert -> Status: ${validAlertRes.status}`);
    if (validAlertRes.status !== 201) throw new Error(`Expected 201 created, got ${validAlertRes.status}: ${JSON.stringify(validAlertRes.data)}`);

    const createdAlert = validAlertRes.data.data;
    if (!createdAlert.alertCode || !createdAlert.alertCode.startsWith('ALT-')) {
      throw new Error(`Expected generated alertCode (ALT-...), got ${createdAlert.alertCode}`);
    }
    if (createdAlert.status !== 'Active') {
      throw new Error(`Expected status Active, got ${createdAlert.status}`);
    }
    if (createdAlert.activityHistory.length !== 1) {
      throw new Error(`Expected 1 activity history entry on creation, got ${createdAlert.activityHistory.length}`);
    }
    console.log(`✅ TEST 2 PASSED: Alert created with code ${createdAlert.alertCode} and initial audit trail.\n`);

    // TEST 3: Real Database KPI Aggregation
    console.log('--- TEST 3: Real Database KPI Aggregation ---');
    const kpiRes = await makeRequest('GET', '/api/v1/nurse/alerts/kpi', null, nurseHeaders);
    console.log(`GET /alerts/kpi -> Status: ${kpiRes.status}, data:`, kpiRes.data.data);
    if (kpiRes.status !== 200) throw new Error(`Expected 200 KPI, got ${kpiRes.status}`);
    const kpis = kpiRes.data.data;
    if (kpis.activeCritical < 1 || kpis.unacknowledged < 1 || kpis.totalActive < 1) {
      throw new Error(`Expected at least 1 active critical & unacknowledged alert, got: ${JSON.stringify(kpis)}`);
    }
    console.log('✅ TEST 3 PASSED: KPI aggregation correctly reflects database state.\n');

    // TEST 4: Search & Multi-field Filtering
    console.log('--- TEST 4: Search & Filtering ---');
    // Search by alertCode
    const searchRes = await makeRequest('GET', `/api/v1/nurse/alerts?search=${createdAlert.alertCode}`, null, nurseHeaders);
    if (searchRes.status !== 200 || searchRes.data.data.length === 0) {
      throw new Error(`Expected to find alert by code ${createdAlert.alertCode}`);
    }

    // Filter by priority=Critical
    const priRes = await makeRequest('GET', '/api/v1/nurse/alerts?priority=Critical', null, nurseHeaders);
    const foundCrit = priRes.data.data.some((a) => a._id === createdAlert._id || a.alertCode === createdAlert.alertCode);
    if (!foundCrit) throw new Error('Expected created alert in priority=Critical filter');

    // Filter by category
    const catRes = await makeRequest('GET', '/api/v1/nurse/alerts?category=Clinical%20Vitals', null, nurseHeaders);
    const foundCat = catRes.data.data.some((a) => a._id === createdAlert._id || a.alertCode === createdAlert.alertCode);
    if (!foundCat) throw new Error('Expected created alert in category=Clinical Vitals filter');

    console.log('✅ TEST 4 PASSED: Search and priority/category filtering verified.\n');

    // TEST 5: Complete Lifecycle Transitions
    console.log('--- TEST 5: Complete Alert Lifecycle ---');
    const alertId = createdAlert._id;

    // A. Acknowledge
    const ackRes = await makeRequest('POST', `/api/v1/nurse/alerts/${alertId}/acknowledge`, {
      responderNote: 'Primary nurse acknowledged telemetry alarm',
    }, nurseHeaders);
    console.log(`Acknowledge alert -> Status: ${ackRes.status}`);
    if (ackRes.status !== 200) throw new Error(`Acknowledge failed: ${JSON.stringify(ackRes.data)}`);
    if (ackRes.data.data.status !== 'Acknowledged') {
      throw new Error(`Expected status Acknowledged, got ${ackRes.data.data.status}`);
    }

    // B. Start Response (In Progress)
    const startRes = await makeRequest('POST', `/api/v1/nurse/alerts/${alertId}/start`, {
      notes: 'Bedside assessment in progress; patient being stabilized',
    }, nurseHeaders);
    console.log(`Start response -> Status: ${startRes.status}`);
    if (startRes.status !== 200) throw new Error(`Start response failed: ${JSON.stringify(startRes.data)}`);
    if (startRes.data.data.status !== 'In Progress') {
      throw new Error(`Expected status In Progress, got ${startRes.data.data.status}`);
    }

    // C. Escalate
    const escRes = await makeRequest('POST', `/api/v1/nurse/alerts/${alertId}/escalate`, {
      escalatedToRole: 'CODE_BLUE_TEAM',
      escalatedTo: 'Resuscitation Team Alpha',
      escalationReason: 'Persistent VTach unresponsive to initial interventions',
    }, nurseHeaders);
    console.log(`Escalate alert -> Status: ${escRes.status}`);
    if (escRes.status !== 200) throw new Error(`Escalate failed: ${JSON.stringify(escRes.data)}`);
    if (escRes.data.data.status !== 'Escalated' || escRes.data.data.priority !== 'Critical') {
      throw new Error(`Expected status Escalated & priority Critical, got ${escRes.data.data.status} / ${escRes.data.data.priority}`);
    }

    // D. Resolve
    const resRes = await makeRequest('POST', `/api/v1/nurse/alerts/${alertId}/resolve`, {
      resolutionNotes: 'Normal sinus rhythm restored post-cardioversion. Patient stable in ICU.',
    }, nurseHeaders);
    console.log(`Resolve alert -> Status: ${resRes.status}`);
    if (resRes.status !== 200) throw new Error(`Resolve failed: ${JSON.stringify(resRes.data)}`);
    if (resRes.data.data.status !== 'Resolved') {
      throw new Error(`Expected status Resolved, got ${resRes.data.data.status}`);
    }

    // E. Verify Audit Trail in DB
    const finalAlert = await EmergencyAlert.findById(alertId);
    console.log(`Activity history count for alert: ${finalAlert.activityHistory.length}`);
    if (finalAlert.activityHistory.length < 5) {
      throw new Error(`Expected at least 5 history items (Created, Acknowledged, In Progress, Escalated, Resolved), got ${finalAlert.activityHistory.length}`);
    }
    console.log('✅ TEST 5 PASSED: Full lifecycle transitions and activity trail persisted.\n');

    // TEST 6: Lifecycle Guard Validations
    console.log('--- TEST 6: Lifecycle Guard Validations ---');
    // Cannot acknowledge resolved alert
    const duplicateAck = await makeRequest('POST', `/api/v1/nurse/alerts/${alertId}/acknowledge`, {}, nurseHeaders);
    console.log(`Re-acknowledging resolved alert -> Status: ${duplicateAck.status}`);
    if (duplicateAck.status !== 400) throw new Error(`Expected 400 when acknowledging resolved alert, got ${duplicateAck.status}`);

    // Cannot start response on resolved alert
    const invalidStart = await makeRequest('POST', `/api/v1/nurse/alerts/${alertId}/start`, {}, nurseHeaders);
    console.log(`Starting response on resolved alert -> Status: ${invalidStart.status}`);
    if (invalidStart.status !== 400) throw new Error(`Expected 400 when starting response on resolved alert, got ${invalidStart.status}`);

    // Cannot escalate resolved alert
    const invalidEsc = await makeRequest('POST', `/api/v1/nurse/alerts/${alertId}/escalate`, {
      escalationReason: 'Late attempt',
    }, nurseHeaders);
    console.log(`Escalating resolved alert -> Status: ${invalidEsc.status}`);
    if (invalidEsc.status !== 400) throw new Error(`Expected 400 when escalating resolved alert, got ${invalidEsc.status}`);

    // Escalation requires non-empty reason
    const activeTestAlert = await EmergencyAlert.create({
      room: 'Room 305',
      bed: 'Bed 305-B',
      ward: 'Ward 3A - Medical',
      details: 'Active test alert for validation',
      status: 'Active',
    });
    const emptyReasonEsc = await makeRequest('POST', `/api/v1/nurse/alerts/${activeTestAlert._id}/escalate`, {
      escalationReason: '',
    }, nurseHeaders);
    console.log(`Escalating without reason -> Status: ${emptyReasonEsc.status}`);
    if (emptyReasonEsc.status !== 400) throw new Error(`Expected 400 for empty escalationReason, got ${emptyReasonEsc.status}`);
    console.log('✅ TEST 6 PASSED: Lifecycle state transition guards enforced.\n');

    // TEST 7: Idempotent Clinical Alert Synchronization
    console.log('--- TEST 7: Idempotent Clinical Alert Sync ---');
    // Create an abnormal vital record
    const abnormalVital = await NurseVital.create({
      patientId: `P-${timestamp}-ABN`,
      patientName: 'Jane Critical',
      roomBed: 'Room 306 - Bed 306-A',
      bp: '195/125',
      hr: 142,
      spo2: 84,
      temp: '98.6',
      isAlert: true,
      alertNote: 'Severe Hypertensive Crisis & Hypoxemia',
      recordedBy: testNurse._id,
      recordedByName: 'Nurse Florence',
    });

    // Run first sync
    const syncRes1 = await makeRequest('POST', '/api/v1/nurse/alerts/sync', null, nurseHeaders);
    console.log(`Clinical sync #1 -> Status: ${syncRes1.status}, syncedCount: ${syncRes1.data?.data?.syncedCount}`);
    if (syncRes1.status !== 200 || syncRes1.data?.data?.syncedCount < 1) {
      throw new Error(`Expected at least 1 synced clinical alert on first pass, got: ${JSON.stringify(syncRes1.data)}`);
    }

    // Verify alert exists in database linked to vital
    const syncedAlert = await EmergencyAlert.findOne({ sourceRecordId: abnormalVital._id.toString() });
    if (!syncedAlert) throw new Error(`Expected EmergencyAlert linked to vital ${abnormalVital._id}`);
    if (syncedAlert.priority !== 'Critical') throw new Error(`Expected Critical priority for abnormal vital sync, got ${syncedAlert.priority}`);

    // Run second sync (must be idempotent: no duplicates!)
    const syncRes2 = await makeRequest('POST', '/api/v1/nurse/alerts/sync', null, nurseHeaders);
    console.log(`Clinical sync #2 (Idempotency) -> Status: ${syncRes2.status}, syncedCount: ${syncRes2.data?.data?.syncedCount}`);
    if (syncRes2.status !== 200 || syncRes2.data?.data?.syncedCount !== 0) {
      throw new Error(`Expected 0 synced alerts on second pass (idempotent), got: ${syncRes2.data?.data?.syncedCount}`);
    }

    const totalMatching = await EmergencyAlert.countDocuments({ sourceRecordId: abnormalVital._id.toString() });
    if (totalMatching !== 1) {
      throw new Error(`Expected exactly 1 alert for vital, found ${totalMatching} (duplicate created!)`);
    }
    console.log('✅ TEST 7 PASSED: Clinical alert sync is strictly idempotent.\n');

    // TEST 8: AuditLog Recording
    console.log('--- TEST 8: AuditLog Recording ---');
    const logs = await AuditLog.find({
      user: testNurse._id,
      action: { $regex: /^EMERGENCY_ALERT_/ },
    });
    console.log(`Found ${logs.length} emergency alert audit log entries for nurse Florence`);
    if (logs.length < 4) {
      throw new Error(`Expected at least 4 AuditLog entries for alert actions, found ${logs.length}`);
    }
    console.log('✅ TEST 8 PASSED: Consequential actions logged to AuditLog.\n');

    console.log('🎉 ALL EMERGENCY ALERTS VERIFICATION TESTS PASSED SUCCESSFULLY! 🎉\n');

  } finally {
    if (server) {
      server.close();
    }
    await mongoose.connection.close();
  }
}

runTests().catch((err) => {
  console.error('\n❌ EMERGENCY ALERTS TEST SUITE FAILED:', err);
  process.exit(1);
});
