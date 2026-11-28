/**
 * E2E Verification Test for Reception & Front Desk -> Check-In / Check-Out Module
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

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`  ✅ [PASS] ${message}`);
}

async function runTestSuite() {
  console.log('\n====================================================');
  console.log('HMS Reception Check-In / Check-Out E2E Verification');
  console.log('====================================================\n');

  // 1. Authenticate as Receptionist
  console.log('1. Authenticating as Receptionist:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'reception@hms.com',
    password: 'Password123!',
  });
  assert(loginRes.status === 200, 'Receptionist login successful');
  const token = loginRes.data?.data?.token || loginRes.data?.data?.accessToken || loginRes.data?.accessToken;
  assert(!!token, 'Access token obtained');

  // 2. Summary KPI Cards
  console.log('\n2. Testing Database-Driven Summary Endpoint (/check-in-out/summary):');
  const summaryRes = await makeRequest('/api/v1/reception/check-in-out/summary?date=today', 'GET', null, token);
  assert(summaryRes.status === 200, 'Summary endpoint responded HTTP 200');
  const sData = summaryRes.data.data;
  assert(typeof sData.totalExpectedToday === 'number', 'Contains numeric totalExpectedToday');
  assert(typeof sData.checkedInPatients === 'number', 'Contains numeric checkedInPatients');
  assert(typeof sData.waitingPatients === 'number', 'Contains numeric waitingPatients');
  assert(typeof sData.patientsBeingServed === 'number', 'Contains numeric patientsBeingServed');
  assert(typeof sData.completedVisits === 'number', 'Contains numeric completedVisits');
  assert(typeof sData.checkedOutPatients === 'number', 'Contains numeric checkedOutPatients');
  assert(typeof sData.pendingCheckOuts === 'number', 'Contains numeric pendingCheckOuts');
  assert(typeof sData.walkInPatients === 'number', 'Contains numeric walkInPatients');
  assert(typeof sData.emergencyPatients === 'number', 'Contains numeric emergencyPatients');
  assert(typeof sData.pendingBilling === 'number', 'Contains numeric pendingBilling');
  console.log('  Summary metrics:', sData);

  // 3. Retrieve Doctors and Patients for Testing
  console.log('\n3. Retrieving Test Data:');
  const docsRes = await makeRequest('/api/v1/reception/doctors', 'GET', null, token);
  const doctors = Array.isArray(docsRes.data.data) ? docsRes.data.data : docsRes.data.data?.doctors || [];
  assert(doctors.length > 0, `Found ${doctors.length} active doctors`);
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = dayNames[new Date().getDay()];
  const testDoctor = doctors.find((d) => d.availableDays?.includes(dayName)) || doctors[0];
  console.log(`  Selected Doctor: Dr. ${testDoctor.firstName} ${testDoctor.lastName} (${testDoctor.department}, Available: ${testDoctor.availableDays?.join(', ')})`);

  const ptsRes = await makeRequest('/api/v1/reception/patients?limit=5', 'GET', null, token);
  const patients = ptsRes.data.data?.patients || [];
  assert(patients.length > 0, `Found ${patients.length} registered patients`);
  const testPatient = patients[0];
  console.log(`  Selected Patient: ${testPatient.firstName} ${testPatient.lastName} (${testPatient.patientId})`);

  // 4. Patient Search for Check-In
  console.log('\n4. Testing Patient Search for Check-In (/check-in-out/search-patient):');
  const searchRes = await makeRequest(`/api/v1/reception/check-in-out/search-patient?q=${encodeURIComponent(testPatient.patientId)}`, 'GET', null, token);
  assert(searchRes.status === 200, 'Search patient responded HTTP 200');
  const foundPatients = searchRes.data.data?.patients || [];
  assert(foundPatients.length > 0, 'Found matching patient record');
  const matchedPt = foundPatients[0];
  assert(matchedPt.patientId === testPatient.patientId, 'Matched patient ID matches search term');
  assert(typeof matchedPt.hasActiveCheckIn === 'boolean', 'Includes hasActiveCheckIn flag');

  // 5. Test Appointment-Based Check-In
  console.log('\n5. Testing Appointment-Based Check-In:');
  const todayStr = new Date().toISOString().split('T')[0];
  let selectedDoc = testDoctor;
  let openSlot = '09:00 AM';
  for (const doc of doctors) {
    const availRes = await makeRequest(
      `/api/v1/reception/appointments/availability?doctorId=${doc._id || doc.id}&date=${todayStr}`,
      'GET',
      null,
      token
    );
    const slots = (availRes.data?.data?.slots || []).filter((s) => s.isAvailable);
    if (availRes.data?.data?.isWorkingDay && slots.length > 0) {
      selectedDoc = doc;
      openSlot = slots[0].time;
      break;
    }
  }

  const bookRes = await makeRequest(
    '/api/v1/reception/appointments',
    'POST',
    {
      patientId: testPatient._id || testPatient.id,
      doctorId: selectedDoc._id || selectedDoc.id,
      appointmentDate: todayStr,
      appointmentTime: openSlot,
      department: selectedDoc.department || 'General Medicine',
      reason: 'Routine consultation check-in test',
      priority: 'Normal',
    },
    token
  );
  if (bookRes.status !== 201) {
    console.error('Book appointment response:', bookRes.status, bookRes.data);
  }
  assert(bookRes.status === 201, 'Created appointment for today');
  const testAppointmentId = bookRes.data.data?.appointment?.id || bookRes.data.data?.appointment?._id || bookRes.data.data?.id;

  // Process check-in
  const checkInRes = await makeRequest('/api/v1/reception/check-in-out/check-in', 'POST', {
    appointmentId: testAppointmentId,
    priority: 'Normal',
  }, token);
  assert(checkInRes.status === 200, 'Appointment-based check-in succeeded (HTTP 200)');
  assert(checkInRes.data.data.status === 'Checked In', 'Status updated to Checked In');
  assert(!!checkInRes.data.data.opdToken, `Assigned OPD Token: ${checkInRes.data.data.opdToken}`);
  assert(!!checkInRes.data.data.slip, 'Generated printable token slip payload');

  // 6. Test Duplicate Check-In Prevention
  console.log('\n6. Testing Duplicate Check-In Guardrail:');
  const dupCheckInRes = await makeRequest('/api/v1/reception/check-in-out/check-in', 'POST', {
    appointmentId: testAppointmentId,
  }, token);
  assert(dupCheckInRes.status === 409, 'Duplicate check-in correctly rejected with HTTP 409 Conflict');

  // 7. Test Walk-In Check-In
  console.log('\n7. Testing Walk-In Check-In (/check-in-out/walk-in):');
  const uniqueId = Date.now().toString().slice(-6);
  const regWalkIn = await makeRequest('/api/v1/reception/patients', 'POST', {
    firstName: 'WalkInPatient',
    lastName: `Test${uniqueId}`,
    dateOfBirth: '1990-05-12',
    gender: 'male',
    phone: `+1555${uniqueId}`,
    identification: {
      type: 'National ID',
      number: `ID-${uniqueId}`,
    },
    consent: { dataAccuracyConfirmed: true, dataStorageConsent: true },
  }, token);
  const walkInPtId = regWalkIn.data?.data?.id || regWalkIn.data?.data?._id;

  const walkInRes = await makeRequest('/api/v1/reception/check-in-out/walk-in', 'POST', {
    patientId: walkInPtId,
    doctorId: testDoctor._id || testDoctor.id,
    department: testDoctor.department,
    reason: 'Acute walk-in consult',
    priority: 'Normal',
    consultationFee: 65,
  }, token);
  assert(walkInRes.status === 201, 'Walk-in check-in succeeded with HTTP 201 Created');
  assert(walkInRes.data.data.status === 'Checked In', 'Walk-in status initialized to Checked In');
  assert(!!walkInRes.data.data.opdToken, `Assigned Walk-in Token: ${walkInRes.data.data.opdToken}`);

  // 8. Test Emergency Check-In
  console.log('\n8. Testing Emergency / Priority Check-In (/check-in-out/emergency):');
  const regEmerg = await makeRequest('/api/v1/reception/patients', 'POST', {
    firstName: 'EmergPatient',
    lastName: `Test${uniqueId}`,
    dateOfBirth: '1985-08-20',
    gender: 'female',
    phone: `+1554${uniqueId}`,
    identification: {
      type: 'Passport',
      number: `EM-${uniqueId}`,
    },
    consent: { dataAccuracyConfirmed: true, dataStorageConsent: true },
  }, token);
  const emergencyPtId = regEmerg.data?.data?.id || regEmerg.data?.data?._id;

  const emergencyRes = await makeRequest('/api/v1/reception/check-in-out/emergency', 'POST', {
    patientId: emergencyPtId,
    doctorId: testDoctor._id || testDoctor.id,
    department: 'Emergency Medicine',
    emergencyReason: 'Acute chest pain and shortness of breath',
    priority: 'Urgent',
  }, token);
  assert(emergencyRes.status === 201, 'Emergency check-in succeeded with HTTP 201 Created');
  assert(emergencyRes.data.data.status === 'Checked In', 'Emergency status initialized to Checked In');
  assert(emergencyRes.data.data.queueToken.priority === 'Emergency', 'Emergency token marked priority');

  // 9. Test Active Records Table Listing
  console.log('\n9. Testing Active Records Listing (/check-in-out/records):');
  const recordsRes = await makeRequest('/api/v1/reception/check-in-out/records?date=today', 'GET', null, token);
  assert(recordsRes.status === 200, 'Records endpoint responded HTTP 200');
  const recs = recordsRes.data.data?.records || [];
  assert(recs.length > 0, `Returned ${recs.length} check-in records for today`);
  const firstRec = recs[0];
  assert(!!firstRec.tokenNumber, 'Record includes tokenNumber');
  assert(typeof firstRec.waitingDurationMinutes === 'number', 'Calculated dynamic waiting duration');
  assert(!!firstRec.queueStatus, 'Includes queueStatus');
  assert(!!firstRec.visitStatus, 'Includes visitStatus');
  assert(Array.isArray(firstRec.checkOutBlockers), 'Includes checkOutBlockers array');

  // 10. Test Check-Out Validation
  console.log('\n10. Testing Pre-Checkout Validation (/check-in-out/:id/check-out-validation):');
  const valRes = await makeRequest(`/api/v1/reception/check-in-out/${testAppointmentId}/check-out-validation`, 'GET', null, token);
  assert(valRes.status === 200, 'Validation endpoint responded HTTP 200');
  assert(valRes.data.data.isEligible === false, 'Blocked because consultation is not yet completed by doctor');
  assert(valRes.data.data.blockers.length > 0, 'Contains explicit blocker explanation');

  // 11. Test Clinical Completion Check-Out Guardrail
  console.log('\n11. Testing Clinical Completion Check-Out Guardrail:');
  const earlyCheckOutAttempt = await makeRequest(`/api/v1/reception/check-in-out/${testAppointmentId}/check-out`, 'POST', {
    forceEarlyDeparture: false,
  }, token);
  assert(earlyCheckOutAttempt.status === 400, 'Check-out rejected with HTTP 400 when consultation not completed');

  // Mark appointment completed (as if doctor completed consultation)
  await makeRequest(`/api/v1/reception/appointments/${testAppointmentId}/status`, 'PATCH', {
    status: 'Completed',
  }, token);

  // Now perform authorized check-out
  const checkOutSuccessRes = await makeRequest(`/api/v1/reception/check-in-out/${testAppointmentId}/check-out`, 'POST', {
    forceBypassBilling: true,
    checkOutNotes: 'Consultation finished, pharmacy prescription issued.',
  }, token);
  assert(checkOutSuccessRes.status === 200, 'Check-out succeeded with HTTP 200');
  assert(checkOutSuccessRes.data.data.status === 'Checked Out', 'Status transitioned to Checked Out');
  assert(!!checkOutSuccessRes.data.data.checkOutTime, 'Check-out timestamp recorded');

  // 12. Test History / Audit Trail
  console.log('\n12. Testing Check-In / Check-Out History (/check-in-out/history):');
  const histRes = await makeRequest('/api/v1/reception/check-in-out/history', 'GET', null, token);
  assert(histRes.status === 200, 'History endpoint responded HTTP 200');
  const logs = histRes.data.data?.logs || [];
  assert(logs.length > 0, `Audit logs captured: ${logs.length} entries`);

  console.log('\n====================================================');
  console.log('Summary: ALL 12 Reception Check-In / Check-Out E2E Tests Passed! 🎉');
  console.log('====================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ E2E TEST FAILED:', err.message);
  process.exit(1);
});
