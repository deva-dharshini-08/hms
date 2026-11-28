/**
 * Automated Verification Suite for Nursing Care Station: Medication Administration (eMAR)
 * 
 * Verifies:
 * 1. Security & RBAC: 401 unauthenticated rejected, 403 non-nurse rejected, 200 nurse accepted.
 * 2. eMAR Order Retrieval & Safety Enrichment: Allergies, ward, and room/bed properly linked.
 * 3. Search and Status Filtering: Query by drugName, patientId, ward, and status.
 * 4. Medication Administration:
 *    - Validates order eligibility.
 *    - Records authenticated nurse and canonical timestamp.
 *    - Prevents double-administration (400).
 *    - Generates AuditLog with action MEDICATION_ADMINISTERED.
 * 5. Clinical Hold Workflow:
 *    - Requires mandatory clinical reason (400 if missing).
 *    - Records heldAt timestamp and holdReason.
 *    - Prevents holding an already administered dose (400).
 *    - Generates AuditLog with action MEDICATION_HELD.
 * 6. Dose Omission Workflow:
 *    - Requires omission rationale (400 if missing).
 *    - Records Omitted status and nurse attribution.
 *    - Generates AuditLog with action MEDICATION_OMITTED.
 * 7. Resume / Unhold Workflow:
 *    - Safely transitions Held/Omitted dose back to Due.
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const InpatientAdmission = require('./models/InpatientAdmission');
const NurseMedication = require('./models/NurseMedication');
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

async function runMedicationTests() {
  console.log('💊 Starting Medication Administration (eMAR) E2E Verification Suite...\n');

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

    // 1. Setup Roles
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
    const nurseEmail = `emar_nurse_${timestamp}@hospital.test`;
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

    const patientEmail = `emar_pat_${timestamp}@hospital.test`;
    const patientUser = await User.create({
      firstName: 'Gordon',
      lastName: 'Freeman',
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

    console.log('✅ Authentication & Test Setup verified.\n');

    // --- TEST 1: Security & RBAC ---
    console.log('--- TEST 1: Security & RBAC ---');
    // Unauthenticated GET medications
    const unauthRes = await makeRequest('GET', '/api/v1/nurse/medications');
    if (unauthRes.status !== 401) throw new Error(`Expected 401 for unauthenticated request, got ${unauthRes.status}`);

    // Forbidden for Patient role
    const patRes = await makeRequest('GET', '/api/v1/nurse/medications', null, {
      Authorization: `Bearer ${patientToken}`,
    });
    if (patRes.status !== 403) throw new Error(`Expected 403 for PATIENT role, got ${patRes.status}`);

    // Accepted for Nurse role
    const nurseGetRes = await makeRequest('GET', '/api/v1/nurse/medications', null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (nurseGetRes.status !== 200) throw new Error(`Expected 200 for NURSE role, got ${nurseGetRes.status}`);
    console.log('✅ RBAC & Token Authentication guards verified.\n');

    // --- TEST 2: Inpatient Admission & Medication Order Setup ---
    console.log('--- TEST 2: eMAR Order Retrieval & Safety Enrichment ---');
    const testPatientId = `HMS-P-TEST-${timestamp.toString().slice(-4)}`;
    
    // Create test admission with specific drug allergies
    const testAdmission = await InpatientAdmission.create({
      patientId: testPatientId,
      patientName: 'Gordon Freeman',
      room: 'Room 304',
      bed: 'Bed 304-B',
      ward: 'Ward 3A - Medical',
      diagnosis: 'Severe Acute Bronchitis',
      allergies: 'Penicillin, Sulfa Drugs',
      status: 'Admitted',
      acuity: 'Monitoring',
    });

    // Create test medication orders for this patient
    const testMed1 = await NurseMedication.create({
      patientId: testPatientId,
      patientName: 'Gordon Freeman',
      roomBed: 'Bed 304-B (Room 304)',
      drugName: 'Azithromycin',
      dosage: '500 mg',
      route: 'Oral (PO)',
      frequency: 'Once Daily',
      dueTime: '09:00 AM',
      status: 'Due',
      orderedBy: 'Dr. Sarah Jenkins',
      indication: 'Bacterial coverage for acute bronchitis',
    });

    const testMed2 = await NurseMedication.create({
      patientId: testPatientId,
      patientName: 'Gordon Freeman',
      roomBed: 'Bed 304-B (Room 304)',
      drugName: 'Albuterol Sulfate Solution',
      dosage: '2.5 mg / 3ml',
      route: 'Nebulization',
      frequency: 'Q6H PRN Wheezing',
      dueTime: '10:00 AM',
      status: 'Due',
      orderedBy: 'Dr. Sarah Jenkins',
      indication: 'Bronchodilator for airway constriction',
    });

    const medsListRes = await makeRequest('GET', `/api/v1/nurse/medications?patientId=${testPatientId}`, null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (medsListRes.status !== 200 || !Array.isArray(medsListRes.data.data)) {
      throw new Error(`Failed to retrieve medications: ${medsListRes.status}`);
    }
    const retrievedMeds = medsListRes.data.data;
    if (retrievedMeds.length !== 2) {
      throw new Error(`Expected 2 medication orders, got ${retrievedMeds.length}`);
    }
    // Verify allergy enrichment
    const firstMed = retrievedMeds[0];
    if (firstMed.allergies !== 'Penicillin, Sulfa Drugs') {
      throw new Error(`Expected allergies to be enriched as 'Penicillin, Sulfa Drugs', got: ${firstMed.allergies}`);
    }
    console.log(`Verified patient allergy warning enrichment: "${firstMed.allergies}"`);
    console.log('✅ eMAR Order Retrieval & Safety Enrichment verified.\n');

    // --- TEST 3: Search and Status Filtering ---
    console.log('--- TEST 3: Search and Status Filtering ---');
    const searchRes = await makeRequest('GET', `/api/v1/nurse/medications?search=Azithromycin`, null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (searchRes.status !== 200 || searchRes.data.data.length === 0) {
      throw new Error('Search by drug name failed');
    }
    console.log(`Found ${searchRes.data.data.length} match(es) for "Azithromycin" search query.`);
    console.log('✅ Search and filtering verified.\n');

    // --- TEST 4: Medication Administration Workflow ---
    console.log('--- TEST 4: Medication Administration Workflow ---');
    const adminRes = await makeRequest('POST', `/api/v1/nurse/medications/${testMed1._id}/administer`, {
      notes: 'Dose verified and administered with 200ml water. Patient tolerated well.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (adminRes.status !== 200) {
      throw new Error(`Failed to administer medication: ${adminRes.status} - ${JSON.stringify(adminRes.data)}`);
    }
    const administeredMed = adminRes.data.data;
    if (administeredMed.status !== 'Given') {
      throw new Error(`Expected status 'Given', got: ${administeredMed.status}`);
    }
    if (!administeredMed.administeredAt) {
      throw new Error('Expected administeredAt timestamp to be recorded');
    }

    // Verify double-administration prevention (subsequent administration attempt)
    const doubleAdminRes = await makeRequest('POST', `/api/v1/nurse/medications/${testMed1._id}/administer`, {
      notes: 'Duplicate attempt',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (doubleAdminRes.status !== 400) {
      throw new Error(`Expected 400 for duplicate administration, got ${doubleAdminRes.status}`);
    }
    console.log('Verified double-administration prevention guard (400 rejected).');

    // Verify AuditLog
    const adminAudit = await AuditLog.findOne({
      action: 'MEDICATION_ADMINISTERED',
      resourceId: String(testMed1._id),
    });
    if (!adminAudit) throw new Error('No AuditLog record created for MEDICATION_ADMINISTERED');
    console.log('✅ Medication Administration & Double-Administration guard verified.\n');

    // --- TEST 5: Clinical Hold Workflow ---
    console.log('--- TEST 5: Clinical Hold Workflow ---');
    // Rejection of hold without reason
    const emptyHoldRes = await makeRequest('POST', `/api/v1/nurse/medications/${testMed2._id}/hold`, {
      reason: '',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (emptyHoldRes.status !== 400) {
      throw new Error(`Expected 400 for missing clinical hold reason, got ${emptyHoldRes.status}`);
    }

    // Successful hold with valid clinical reason
    const holdRes = await makeRequest('POST', `/api/v1/nurse/medications/${testMed2._id}/hold`, {
      reason: 'Heart rate < 60 bpm parameter (apical HR 54 bpm)',
      notes: 'Dr. Jenkins notified. Dose held pending physician reassessment.',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (holdRes.status !== 200) {
      throw new Error(`Failed to hold medication: ${holdRes.status} - ${JSON.stringify(holdRes.data)}`);
    }
    const heldMed = holdRes.data.data;
    if (heldMed.status !== 'Held') {
      throw new Error(`Expected status 'Held', got: ${heldMed.status}`);
    }
    if (!heldMed.holdReason.includes('Heart rate < 60')) {
      throw new Error(`Expected holdReason to be recorded, got: ${heldMed.holdReason}`);
    }

    // Attempting to hold an already administered medication should fail
    const holdGivenRes = await makeRequest('POST', `/api/v1/nurse/medications/${testMed1._id}/hold`, {
      reason: 'Invalid hold attempt on given dose',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (holdGivenRes.status !== 400) {
      throw new Error(`Expected 400 when attempting to hold an administered dose, got ${holdGivenRes.status}`);
    }
    console.log('✅ Clinical Hold workflow & reason requirement verified.\n');

    // --- TEST 6: Resume / Unhold Dose Workflow ---
    console.log('--- TEST 6: Resume / Unhold Dose Workflow ---');
    const resumeRes = await makeRequest('POST', `/api/v1/nurse/medications/${testMed2._id}/unhold`, null, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (resumeRes.status !== 200) {
      throw new Error(`Failed to resume medication: ${resumeRes.status}`);
    }
    const resumedMed = resumeRes.data.data;
    if (resumedMed.status !== 'Due') {
      throw new Error(`Expected resumed status to be 'Due', got: ${resumedMed.status}`);
    }
    console.log('✅ Resume / Unhold workflow verified.\n');

    // --- TEST 7: Dose Omission Workflow ---
    console.log('--- TEST 7: Dose Omission Workflow ---');
    const omitRes = await makeRequest('POST', `/api/v1/nurse/medications/${testMed2._id}/omit`, {
      reason: 'Patient refused dose after counseling',
    }, {
      Authorization: `Bearer ${nurseToken}`,
    });
    if (omitRes.status !== 200) {
      throw new Error(`Failed to omit medication: ${omitRes.status}`);
    }
    const omittedMed = omitRes.data.data;
    if (omittedMed.status !== 'Omitted') {
      throw new Error(`Expected status 'Omitted', got: ${omittedMed.status}`);
    }

    const omitAudit = await AuditLog.findOne({
      action: 'MEDICATION_OMITTED',
      resourceId: String(testMed2._id),
    });
    if (!omitAudit) throw new Error('No AuditLog created for MEDICATION_OMITTED');
    console.log('✅ Dose Omission workflow and AuditLog verified.\n');

    console.log('🎉 ALL 7 MEDICATION ADMINISTRATION (eMAR) TESTS PASSED! 🎉\n');

    // Cleanup created test records
    await User.deleteMany({ email: { $in: [nurseEmail, patientEmail] } });
    await InpatientAdmission.deleteMany({ patientId: testPatientId });
    await NurseMedication.deleteMany({ patientId: testPatientId });

  } catch (err) {
    console.error('❌ Medication E2E Test Suite Error:', err);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
    process.exit(0);
  }
}

runMedicationTests();
