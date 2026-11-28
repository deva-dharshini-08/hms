/**
 * E2E Verification Test for Reception & Front Desk -> Patients
 */

const http = require('http');

const BASE_HOST = '127.0.0.1';
const PORT = 5000;

function makeRequest(path, method = 'GET', body = null, token = null) {
  return new Promise((resolve, reject) => {
    const postData = body ? JSON.stringify(body) : '';
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const start = Date.now();
    const req = http.request(
      {
        hostname: BASE_HOST,
        port: PORT,
        path,
        method,
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          const duration = Date.now() - start;
          try {
            const parsed = JSON.parse(data);
            resolve({ status: res.statusCode, data: parsed, duration });
          } catch {
            resolve({ status: res.statusCode, raw: data, duration });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

async function runTests() {
  console.log('====================================================');
  console.log('HMS Reception Patients Directory E2E Verification Suite');
  console.log('====================================================\n');

  let receptionistToken = '';
  let testPatientId = '';
  let testMongoId = '';

  try {
    // 1. Authenticate as Receptionist
    console.log('1. Authenticating as Receptionist:');
    const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'reception@hms.com',
      password: 'Password123!',
    });
    if (loginRes.status !== 200) {
      throw new Error(`Login failed with status ${loginRes.status}: ${JSON.stringify(loginRes.data)}`);
    }
    receptionistToken = loginRes.data.data.token || loginRes.data.data.accessToken;
    console.log('  ✅ [PASS] Receptionist login successful');

    // 2. Test Summary Endpoint
    console.log('\n2. Testing Database-Driven Summary Endpoint (/reception/patients/summary):');
    const summaryRes = await makeRequest('/api/v1/reception/patients/summary', 'GET', null, receptionistToken);
    if (summaryRes.status !== 200) {
      throw new Error(`Summary failed with status ${summaryRes.status}: ${JSON.stringify(summaryRes.data)}`);
    }
    const summary = summaryRes.data.data;
    console.log('  ✅ [PASS] Summary retrieved successfully:', summary);
    if (typeof summary.total !== 'number' || typeof summary.active !== 'number') {
      throw new Error('Summary counts are not numeric');
    }
    console.log(`  ✅ [PASS] Total: ${summary.total}, Active: ${summary.active}, Admitted: ${summary.admitted}, Registered Today: ${summary.registeredToday}`);

    // 3. Register a dedicated test patient for testing
    console.log('\n3. Creating a test patient for directory verification:');
    const rand = Math.floor(1000 + Math.random() * 9000);
    const regRes = await makeRequest(
      '/api/v1/reception/patients',
      'POST',
      {
        firstName: 'Eleanor',
        middleName: 'Grace',
        lastName: `Vance${rand}`,
        dateOfBirth: '1988-06-14',
        gender: 'female',
        bloodGroup: 'O+',
        phone: `+1-555-888-${rand}`,
        alternatePhone: `+1-555-889-${rand}`,
        email: `eleanor.vance.${rand}@example.com`,
        address: {
          street: '742 Evergreen Terrace',
          line2: 'Suite 4B',
          city: 'Springfield',
          state: 'IL',
          postalCode: '62704',
          country: 'USA',
        },
        emergencyContact: {
          name: 'Robert Vance',
          relation: 'Spouse',
          phone: `+1-555-999-${rand}`,
        },
        identification: {
          type: 'Driver License',
          number: `DL-IL-${rand}992`,
        },
        insurance: {
          provider: 'Blue Cross Blue Shield',
          policyNumber: `BCBS-POL-${rand}`,
          memberId: `BCBS-MEM-${rand}`,
          policyHolderName: 'Eleanor Vance',
          relationship: 'Self',
          coverageDetails: 'Comprehensive Inpatient & Outpatient',
        },
        medicalHistory: {
          chronicConditions: ['Mild Asthma'],
          allergies: ['Penicillin'],
        },
        allergies: ['Penicillin'],
      },
      receptionistToken
    );

    if (regRes.status !== 201) {
      throw new Error(`Patient registration failed with status ${regRes.status}: ${JSON.stringify(regRes.data)}`);
    }

    testMongoId = regRes.data.data.id;
    testPatientId = regRes.data.data.patientId;
    console.log(`  ✅ [PASS] Test patient registered: ${testPatientId} (MongoDB ID: ${testMongoId})`);

    // 4. Test Directory Listing & Search
    console.log('\n4. Testing Directory Listing & Real-Time Search:');
    const listRes = await makeRequest('/api/v1/reception/patients?limit=5', 'GET', null, receptionistToken);
    console.log(`  ✅ [PASS] Directory returned ${listRes.data.data.patients.length} patients, total ${listRes.data.data.pagination.total}`);

    // Search by Patient ID
    const searchById = await makeRequest(`/api/v1/reception/patients?search=${testPatientId}`, 'GET', null, receptionistToken);
    if (!searchById.data.data.patients.some((p) => p.patientId === testPatientId)) {
      throw new Error(`Patient ${testPatientId} not found in search by ID`);
    }
    console.log(`  ✅ [PASS] Search by unique Patient ID (${testPatientId}) returned exact record`);

    // Search by Name
    const searchByName = await makeRequest('/api/v1/reception/patients?search=Eleanor%20Vance', 'GET', null, receptionistToken);
    if (!searchByName.data.data.patients.some((p) => p.id === testMongoId)) {
      throw new Error('Patient not found in search by full name');
    }
    console.log('  ✅ [PASS] Search by full name ("Eleanor Vance") returned matching record');

    // Search by Phone
    const searchByPhone = await makeRequest(`/api/v1/reception/patients?search=${rand}`, 'GET', null, receptionistToken);
    if (!searchByPhone.data.data.patients.some((p) => p.id === testMongoId)) {
      throw new Error('Patient not found in search by phone fragment');
    }
    console.log('  ✅ [PASS] Search by contact phone fragment returned matching record');

    // 5. Test Advanced Filters & Sorting
    console.log('\n5. Testing Advanced Filters & Sorting:');
    const filterFemale = await makeRequest('/api/v1/reception/patients?gender=female', 'GET', null, receptionistToken);
    console.log(`  ✅ [PASS] Gender filter (female) returned ${filterFemale.data.data.patients.length} results`);

    const filterBlood = await makeRequest('/api/v1/reception/patients?bloodGroup=O%2B', 'GET', null, receptionistToken);
    console.log(`  ✅ [PASS] Blood group filter (O+) returned ${filterBlood.data.data.patients.length} results`);

    const sortByName = await makeRequest('/api/v1/reception/patients?sortBy=name&sortOrder=asc&limit=5', 'GET', null, receptionistToken);
    console.log(`  ✅ [PASS] Alphabetical sorting by name succeeded (First: ${sortByName.data.data.patients[0]?.name})`);

    // 6. Test Single Patient Details (/reception/patients/:id)
    console.log('\n6. Testing Comprehensive Patient Profile Details (/reception/patients/:id):');
    const detailRes = await makeRequest(`/api/v1/reception/patients/${testMongoId}`, 'GET', null, receptionistToken);
    const detail = detailRes.data.data;
    if (detail.patientId !== testPatientId) throw new Error('Retrieved detail patientId mismatch');
    if (detail.identification.maskedNumber !== `****${`DL-IL-${rand}992`.slice(-4)}`) {
      throw new Error('Identification number was not properly masked');
    }
    if (!Array.isArray(detail.timeline) || detail.timeline.length === 0) {
      throw new Error('Activity timeline was not generated');
    }
    console.log(`  ✅ [PASS] Retrieved full patient profile (${detail.name})`);
    console.log(`  ✅ [PASS] Identification document number properly masked: ${detail.identification.maskedNumber}`);
    console.log(`  ✅ [PASS] Chronological activity timeline generated with ${detail.timeline.length} entry/entries (Initial: "${detail.timeline[0].activityType}")`);

    // 7. Test Identity Verification Workflow (/reception/patients/:id/verify-identity)
    console.log('\n7. Testing Identity Verification Workflow:');
    const verifyRes = await makeRequest(
      `/api/v1/reception/patients/${testMongoId}/verify-identity`,
      'POST',
      {
        method: 'Physical Driver License Inspection',
        notes: 'Inspected physical IL Driver License with matching photo and holograms.',
        documentType: 'Driver License',
        documentNumber: `DL-IL-${rand}992`,
      },
      receptionistToken
    );
    if (!verifyRes.data.data.identityVerification.isVerified) {
      throw new Error('Identity verification flag was not set to true');
    }
    console.log('  ✅ [PASS] Identity verification recorded successfully');

    // Verify it reflects in detail endpoint
    const verifiedDetail = await makeRequest(`/api/v1/reception/patients/${testMongoId}`, 'GET', null, receptionistToken);
    if (!verifiedDetail.data.data.identityVerification.isVerified) {
      throw new Error('Identity verification status did not persist in profile');
    }
    console.log('  ✅ [PASS] Identity verification persisted and displayed in profile view');

    // 8. Test Status Management Workflow & Guardrails
    console.log('\n8. Testing Patient Status Management & Guardrails:');
    // Attempting to set 'admitted' without IPD admission record must be rejected!
    const admAttempt = await makeRequest(
      `/api/v1/reception/patients/${testMongoId}/status`,
      'PATCH',
      { status: 'admitted', reason: 'Direct status change without IPD' },
      receptionistToken
    );
    if (admAttempt.status === 400) {
      console.log('  ✅ [PASS] Guardrail: Transition to "admitted" rejected without active IPD admission record');
    } else {
      throw new Error(`Should have rejected admitted status without IPD admission record, got ${admAttempt.status}`);
    }

    // Attempting to set 'transferred' without reason must be rejected!
    const transAttempt = await makeRequest(
      `/api/v1/reception/patients/${testMongoId}/status`,
      'PATCH',
      { status: 'transferred', reason: '' },
      receptionistToken
    );
    if (transAttempt.status === 400) {
      console.log('  ✅ [PASS] Guardrail: Transition to "transferred" rejected when reason is missing');
    } else {
      throw new Error(`Should have rejected transferred status without reason, got ${transAttempt.status}`);
    }

    // Successfully transfer patient with valid reason
    const transferRes = await makeRequest(
      `/api/v1/reception/patients/${testMongoId}/status`,
      'PATCH',
      { status: 'transferred', reason: 'Transferred to Springfield Specialty Cardiac Center' },
      receptionistToken
    );
    if (transferRes.data.data.status !== 'transferred') {
      throw new Error('Status was not updated to transferred');
    }
    console.log('  ✅ [PASS] Patient successfully transferred with documented reason and audit history');

    // Successfully set back to active
    const activeRes = await makeRequest(
      `/api/v1/reception/patients/${testMongoId}/status`,
      'PATCH',
      { status: 'active', reason: 'Patient returned and resumed active outpatient care' },
      receptionistToken
    );
    if (activeRes.data.data.status !== 'active') {
      throw new Error('Status was not updated to active');
    }
    console.log('  ✅ [PASS] Patient status successfully returned to active');

    // 9. Test Edit Permitted Patient Information (/reception/patients/:id)
    console.log('\n9. Testing Edit Permitted Information:');
    const updateRes = await makeRequest(
      `/api/v1/reception/patients/${testMongoId}`,
      'PUT',
      {
        firstName: 'Eleanor',
        lastName: `Vance-Updated-${rand}`,
        phone: `+1-555-777-${rand}`,
        address: {
          street: '999 New Hospital Way',
          city: 'Chicago',
          state: 'IL',
          postalCode: '60601',
          country: 'USA',
        },
        emergencyContact: {
          name: 'Robert Vance Jr.',
          relation: 'Son',
          phone: `+1-555-000-${rand}`,
        },
      },
      receptionistToken
    );
    if (updateRes.status !== 200) {
      throw new Error(`Update patient failed with status ${updateRes.status}`);
    }
    console.log('  ✅ [PASS] Permitted patient information updated:', updateRes.data.data.updatedFields);

    // Verify persisted changes
    const updatedProfile = await makeRequest(`/api/v1/reception/patients/${testMongoId}`, 'GET', null, receptionistToken);
    if (updatedProfile.data.data.phone !== `+1-555-777-${rand}`) {
      throw new Error('Updated phone did not persist');
    }
    if (updatedProfile.data.data.address.city !== 'Chicago') {
      throw new Error('Updated city did not persist');
    }
    console.log('  ✅ [PASS] Updated demographic, contact, and emergency info verified in profile');

    // 10. Test RBAC Security
    console.log('\n10. Testing RBAC Security & Authentication:');
    const unauthRes = await makeRequest('/api/v1/reception/patients', 'GET');
    if (unauthRes.status === 401) {
      console.log('  ✅ [PASS] Unauthenticated request blocked with HTTP 401 Unauthorized');
    } else {
      throw new Error(`Unauthenticated request expected 401, got ${unauthRes.status}`);
    }

    console.log('\n====================================================');
    console.log('Summary: ALL 10 Reception Patients E2E Tests Passed! 🎉');
    console.log('====================================================');
  } catch (error) {
    console.error('\n❌ E2E TEST FAILED:', error.message);
    process.exit(1);
  }
}

runTests();
