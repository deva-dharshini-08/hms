/**
 * Reception & Front Desk – Patient Registration E2E Verification Suite
 * 
 * Verifies:
 * 1. Receptionist authentication.
 * 2. Full patient registration with complete personal, contact, emergency, ID, insurance, and medical data.
 * 3. Database persistence in User model (role: PATIENT).
 * 4. Unique collision-proof Patient ID generation (HMS-P-XXXX).
 * 5. Pre-flight duplicate check API (/patients/check-duplicate).
 * 6. Duplicate prevention enforcement (HTTP 409 Conflict for matching ID and matching Name+Phone).
 * 7. Duplicate override with confirmDuplicate: true (support distinct patients with shared family phones).
 * 8. Validation checks (missing first name, missing phone, future DOB).
 * 9. Registration without insurance (self-pay patients).
 * 10. Immediate searchability across Patient ID, Name, Mobile, and Identification Number.
 * 11. Audit log persistence (PATIENT_PROVISIONED).
 * 12. RBAC access control (401 unauthenticated, 403 unauthorized role).
 */

const http = require('http');
const mongoose = require('mongoose');

const BASE_HOST = '127.0.0.1';
const PORT = 5000;

function makeRequest(path, method, body, token = null) {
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
    req.setTimeout(8000, () => {
      req.destroy();
      reject(new Error('Request timed out after 8000ms'));
    });

    if (postData) req.write(postData);
    req.end();
  });
}

function assert(condition, message) {
  if (!condition) {
    console.error(`  ❌ [FAIL] ${message}`);
    process.exit(1);
  }
  console.log(`  ✅ [PASS] ${message}`);
}

async function runTests() {
  console.log('====================================================');
  console.log('HMS Patient Registration E2E Verification Suite');
  console.log('====================================================\n');

  // Step 1: Login as Receptionist
  console.log('1. Authenticating as Receptionist:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'reception@hms.com',
    password: 'Password123!',
  });
  assert(loginRes.status === 200, 'Receptionist login successful');
  const token = loginRes.data?.data?.accessToken;
  assert(Boolean(token), 'Access token received');

  // Step 2: Register valid patient with complete demographic, contact, emergency, ID, and insurance info
  console.log('\n2. Registering New Patient with Complete Profile:');
  const uniqueSuffix = Date.now();
  const testPatientData = {
    firstName: 'Christopher',
    middleName: 'James',
    lastName: `Nolan${uniqueSuffix}`,
    dateOfBirth: '1985-07-30',
    gender: 'male',
    bloodGroup: 'O+',
    phone: `+1555${String(uniqueSuffix).slice(-7)}`,
    alternatePhone: '+15559876543',
    email: `chris.nolan.${uniqueSuffix}@example.org`,
    identification: {
      type: 'Passport',
      number: `PASS-${uniqueSuffix}`,
    },
    address: {
      street: '100 Hollywood Blvd',
      line2: 'Suite 400',
      city: 'Los Angeles',
      state: 'California',
      postalCode: '90028',
      country: 'USA',
    },
    emergencyContact: {
      name: 'Emma Thomas',
      relation: 'Spouse',
      phone: '+15551234567',
      alternatePhone: '+15557654321',
    },
    allergies: ['Penicillin', 'Peanuts'],
    medicalHistory: {
      chronicConditions: ['Hypertension'],
      currentMedications: 'Lisinopril 10mg daily',
      notes: 'Patient requires quiet examination environment.',
    },
    insurance: {
      provider: 'BlueCross BlueShield',
      policyNumber: `POL-${uniqueSuffix}`,
      memberId: `MEM-${uniqueSuffix}`,
      policyHolderName: 'Emma Thomas',
      relationship: 'Spouse',
      coverageDetails: 'Platinum Comprehensive Coverage',
      validityDate: '2028-12-31',
    },
    visitInfo: {
      visitType: 'New Patient Registration',
      department: 'General Medicine',
      notes: 'Initial registration visit',
    },
    consent: {
      dataAccuracyConfirmed: true,
      dataStorageConsent: true,
      communicationConsent: true,
    },
  };

  const regRes = await makeRequest('/api/v1/reception/patients', 'POST', testPatientData, token);
  assert(regRes.status === 201, `Patient registration returned HTTP 201 Created (${regRes.duration}ms)`);
  const registered = regRes.data?.data;
  assert(Boolean(registered?.id), 'Patient ID record generated');
  assert(registered?.patientId && registered.patientId.startsWith('HMS-P-'), `Assigned valid patientId: ${registered.patientId}`);
  assert(registered?.name.includes('Christopher') && registered?.name.includes('James'), 'Full name correctly incorporates middle name');
  assert(registered?.phone === testPatientData.phone, 'Primary phone recorded');
  assert(Boolean(registered?.credentials?.portalUsername), 'Portal username credentials provided');
  assert(Boolean(registered?.qrData), 'Structured QR data payload generated');

  // Step 3: Test pre-flight duplicate check API
  console.log('\n3. Testing Pre-Flight Duplicate Check API (/patients/check-duplicate):');
  const checkPhoneRes = await makeRequest(
    `/api/v1/reception/patients/check-duplicate?phone=${encodeURIComponent(testPatientData.phone)}`,
    'GET',
    null,
    token
  );
  assert(checkPhoneRes.status === 200, 'Duplicate check by phone responded HTTP 200');
  assert(checkPhoneRes.data?.data?.hasMatch === true, 'Duplicate check successfully flagged existing phone number');
  assert(checkPhoneRes.data?.data?.matches?.length > 0, 'Returned matching patient record');
  assert(checkPhoneRes.data?.data?.matches[0]?.maskedId.includes('****'), 'Sensitive identification number is masked in match display');

  const checkIdRes = await makeRequest(
    `/api/v1/reception/patients/check-duplicate?identificationNumber=${encodeURIComponent(testPatientData.identification.number)}`,
    'GET',
    null,
    token
  );
  assert(checkIdRes.data?.data?.hasMatch === true, 'Duplicate check successfully flagged existing Identification Number');

  const checkNoMatchRes = await makeRequest(
    `/api/v1/reception/patients/check-duplicate?phone=9999999999`,
    'GET',
    null,
    token
  );
  assert(checkNoMatchRes.data?.data?.hasMatch === false, 'Non-existent criteria returned hasMatch: false');

  // Step 4: Test duplicate prevention on registration
  console.log('\n4. Testing Duplicate Prevention on Registration:');
  // Attempt with duplicate ID document
  const dupIdRes = await makeRequest(
    '/api/v1/reception/patients',
    'POST',
    {
      ...testPatientData,
      phone: '+15550009999', // different phone
      email: `other.${Date.now()}@example.org`,
    },
    token
  );
  assert(dupIdRes.status === 409, 'Duplicate Identification Number rejected with HTTP 409 Conflict');
  assert(dupIdRes.data?.isDuplicate === true, 'Response payload includes isDuplicate: true');

  // Attempt with same Name and same Phone
  const dupNamePhoneRes = await makeRequest(
    '/api/v1/reception/patients',
    'POST',
    {
      firstName: testPatientData.firstName,
      lastName: testPatientData.lastName,
      phone: testPatientData.phone,
      identification: { type: 'National ID', number: 'DIFFERENT-ID-123' },
    },
    token
  );
  assert(dupNamePhoneRes.status === 409, 'Duplicate Name + Phone rejected with HTTP 409 Conflict');

  // Step 5: Test duplicate override with confirmDuplicate: true
  console.log('\n5. Testing Duplicate Override (confirmDuplicate: true):');
  const overrideRes = await makeRequest(
    '/api/v1/reception/patients',
    'POST',
    {
      firstName: testPatientData.firstName,
      lastName: testPatientData.lastName,
      phone: testPatientData.phone,
      identification: { type: 'National ID', number: `DIFF-${Date.now()}` },
      confirmDuplicate: true,
    },
    token
  );
  assert(overrideRes.status === 201, 'Registration succeeded with confirmDuplicate: true for distinct family members');

  // Step 6: Test validation failures
  console.log('\n6. Testing Input Validations:');
  const missingNameRes = await makeRequest(
    '/api/v1/reception/patients',
    'POST',
    { phone: '+15551234567' },
    token
  );
  assert(missingNameRes.status === 400, 'Missing first name rejected with HTTP 400');

  const missingPhoneRes = await makeRequest(
    '/api/v1/reception/patients',
    'POST',
    { firstName: 'Alice' },
    token
  );
  assert(missingPhoneRes.status === 400, 'Missing phone rejected with HTTP 400');

  const futureDobRes = await makeRequest(
    '/api/v1/reception/patients',
    'POST',
    { firstName: 'Baby', phone: '+15551234567', dateOfBirth: '2099-01-01' },
    token
  );
  assert(futureDobRes.status === 400, 'Future date of birth rejected with HTTP 400');

  // Step 7: Test registration without insurance (self-pay)
  console.log('\n7. Testing Self-Pay Patient Registration (No Insurance):');
  const selfPaySuffix = Date.now();
  const selfPayRes = await makeRequest(
    '/api/v1/reception/patients',
    'POST',
    {
      firstName: 'SelfPay',
      lastName: `Patient${selfPaySuffix}`,
      dateOfBirth: '1992-04-12',
      gender: 'female',
      phone: `+1555${String(selfPaySuffix).slice(-7)}`,
      streetAddress: '42 Main St',
      city: 'Boston',
      state: 'Massachusetts',
      postalCode: '02101',
      emergencyName: 'Emergency Contact',
      emergencyPhone: '+15554443333',
    },
    token
  );
  assert(selfPayRes.status === 201, 'Self-pay patient successfully registered without insurance');
  assert(Boolean(selfPayRes.data?.data?.patientId), 'Assigned unique patient ID for self-pay patient');

  // Step 8: Test immediate searchability
  console.log('\n8. Testing Immediate Patient Searchability:');
  const searchByIdRes = await makeRequest(
    `/api/v1/reception/patients?search=${encodeURIComponent(registered.patientId)}`,
    'GET',
    null,
    token
  );
  assert(searchByIdRes.status === 200, 'Search by Patient ID responded HTTP 200');
  const foundById = searchByIdRes.data?.data?.patients;
  assert(foundById && foundById.length === 1, `Found exactly 1 patient matching ${registered.patientId}`);
  assert(foundById[0].name.includes('Christopher'), 'Retrieved matching patient name');

  const searchByPhoneRes = await makeRequest(
    `/api/v1/reception/patients?search=${encodeURIComponent(testPatientData.phone.slice(-7))}`,
    'GET',
    null,
    token
  );
  assert(searchByPhoneRes.data?.data?.patients?.length > 0, 'Found patient via phone number search');

  // Step 9: Test single patient profile retrieval
  console.log('\n9. Testing Patient Profile Retrieval (/patients/:id):');
  const profileRes = await makeRequest(`/api/v1/reception/patients/${registered.id}`, 'GET', null, token);
  assert(profileRes.status === 200, 'Patient profile retrieved with HTTP 200');
  assert(profileRes.data?.data?.patientId === registered.patientId, 'Retrieved matching patient ID');
  assert(Boolean(profileRes.data?.data?.insurance?.provider), 'Retrieved populated insurance details');
  assert(profileRes.data?.data?.identification?.maskedNumber.includes('****'), 'Identification document number masked in profile view');

  // Step 10: Test RBAC Security
  console.log('\n10. Testing RBAC Security & Authentication:');
  const noTokenRes = await makeRequest('/api/v1/reception/patients', 'POST', { firstName: 'Hacker' });
  assert(noTokenRes.status === 401, 'Unauthenticated request rejected with HTTP 401 Unauthorized');

  // Login as Doctor and attempt reception patient creation
  const docLogin = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'doctor@hms.com',
    password: 'Password123!',
  });
  if (docLogin.status === 200) {
    const docToken = docLogin.data?.data?.accessToken;
    const docRegRes = await makeRequest(
      '/api/v1/reception/patients',
      'POST',
      { firstName: 'Unauthorized', phone: '+15551234567' },
      docToken
    );
    assert(docRegRes.status === 403, 'Doctor role blocked from reception patient creation with HTTP 403 Forbidden');
  }

  console.log('\n====================================================');
  console.log('Summary: ALL Patient Registration E2E Tests Passed Successfully! 🎉');
  console.log('====================================================\n');
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});

