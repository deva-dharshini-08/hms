/**
 * E2E Verification Test Suite for Reception & Front Desk -> OPD Registration Module
 * Tests comprehensive outpatient registration, appointment validation, walk-in visits,
 * emergency triage, unique OPD Visit ID generation, check-in integration, queue tokens,
 * billing coordination, inpatient admission initiation, cancellation, and audit logging.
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
  console.log('\n=============================================================');
  console.log('HMS Reception & Front Desk – OPD Registration E2E Verification');
  console.log('=============================================================\n');

  let passedTests = 0;
  const runTest = (condition, desc) => {
    assert(condition, desc);
    passedTests++;
  };

  // 1. Authenticate as Receptionist
  console.log('1. Authenticating as Receptionist:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'reception@hms.com',
    password: 'Password123!',
  });
  runTest(loginRes.status === 200, `Login response status is 200 (took ${loginRes.duration}ms)`);
  const token = loginRes.data?.data?.accessToken;
  runTest(!!token, 'Obtained valid JWT accessToken');

  // 2. Initial Summary Metrics (10 Real KPI Cards)
  console.log('\n2. Testing GET /api/v1/reception/opd/summary (10 KPI Metrics):');
  const summaryRes = await makeRequest('/api/v1/reception/opd/summary', 'GET', null, token);
  runTest(summaryRes.status === 200, 'OPD summary endpoint returned 200 OK');
  const kpis = summaryRes.data?.data;
  runTest(kpis !== undefined, 'KPI summary payload exists');
  runTest(typeof kpis.totalOpdToday === 'number', `totalOpdToday is a number: ${kpis.totalOpdToday}`);
  runTest(typeof kpis.appointmentBased === 'number', `appointmentBased is a number: ${kpis.appointmentBased}`);
  runTest(typeof kpis.walkIn === 'number', `walkIn is a number: ${kpis.walkIn}`);
  runTest(typeof kpis.emergency === 'number', `emergency is a number: ${kpis.emergency}`);
  runTest(typeof kpis.checkedIn === 'number', `checkedIn is a number: ${kpis.checkedIn}`);
  runTest(typeof kpis.waiting === 'number', `waiting is a number: ${kpis.waiting}`);
  runTest(typeof kpis.inConsultation === 'number', `inConsultation is a number: ${kpis.inConsultation}`);
  runTest(typeof kpis.completed === 'number', `completed is a number: ${kpis.completed}`);
  runTest(typeof kpis.pendingBilling === 'number', `pendingBilling is a number: ${kpis.pendingBilling}`);
  runTest(typeof kpis.cancelled === 'number', `cancelled is a number: ${kpis.cancelled}`);

  // 3. Retrieve Master Data (Patients, Doctors, Departments)
  console.log('\n3. Retrieving Master Data:');
  const [patientsRes, doctorsRes, deptsRes] = await Promise.all([
    makeRequest('/api/v1/reception/patients?limit=5', 'GET', null, token),
    makeRequest('/api/v1/reception/doctors', 'GET', null, token),
    makeRequest('/api/v1/reception/departments', 'GET', null, token),
  ]);
  runTest(patientsRes.status === 200, 'Patients master data retrieved');
  runTest(doctorsRes.status === 200, 'Doctors master data retrieved');
  runTest(deptsRes.status === 200, 'Departments master data retrieved');

  const doctorsList = doctorsRes.data?.data?.doctors || doctorsRes.data?.data || [];
  const deptsList = deptsRes.data?.data || [];
  const patientsList = patientsRes.data?.data?.patients || patientsRes.data?.data || [];
  runTest(doctorsList.length > 0, `Found ${doctorsList.length} active doctors`);
  runTest(deptsList.length > 0, `Found ${deptsList.length} active departments`);

  // Provision a dedicated test patient for this E2E run
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const newPtRes = await makeRequest('/api/v1/reception/patients', 'POST', {
    firstName: 'OpdTest',
    lastName: `Patient${randomSuffix}`,
    email: `opdtest${randomSuffix}@hospital.org`,
    phone: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
    dateOfBirth: '1990-05-15',
    gender: 'female',
    bloodGroup: 'B+',
    address: { street: '123 Test St', city: 'Metro', state: 'NY', postalCode: '10001' },
    emergencyContact: { name: 'Emergency Kin', relation: 'Spouse', phone: '9876500001' },
    allergies: ['Penicillin'],
  }, token);
  runTest(newPtRes.status === 201, 'Dedicated test patient created for E2E suite');
  const testPatient = newPtRes.data?.data?.patient || newPtRes.data?.data;

  const testDoctor = doctorsList[0];
  const testDept = testDoctor.department || deptsList[0].name || 'General Medicine';
  console.log(`  Selected Patient: ${testPatient.firstName} ${testPatient.lastName} (${testPatient.patientId})`);
  console.log(`  Selected Doctor: Dr. ${testDoctor.firstName} ${testDoctor.lastName} (${testDept})`);

  // 4. Patient Search for OPD Registration
  console.log('\n4. Testing GET /api/v1/reception/opd/search-patient:');
  const searchRes = await makeRequest(`/api/v1/reception/opd/search-patient?query=${testPatient.patientId}`, 'GET', null, token);
  runTest(searchRes.status === 200, 'Patient search endpoint returned 200 OK');
  const matchedPatients = searchRes.data?.data?.patients || [];
  runTest(matchedPatients.length > 0, `Found matched patient record: ${matchedPatients[0].name}`);
  runTest(matchedPatients[0].patientId === testPatient.patientId, 'Matched patient ID verified');
  runTest(matchedPatients[0].allergies !== undefined, 'Patient allergies mapped');
  runTest(matchedPatients[0].hasActiveVisit !== undefined, 'Active visit status checked');

  // 5. Walk-In OPD Registration
  console.log('\n5. Testing POST /api/v1/reception/opd/register (Walk-In Registration):');
  const walkInRes = await makeRequest('/api/v1/reception/opd/register', 'POST', {
    patientId: testPatient.id || testPatient._id,
    registrationType: 'Walk-In',
    department: testDept,
    doctorId: testDoctor.id || testDoctor._id,
    priority: 'Normal',
    visitType: 'General OPD',
    reason: 'Mild migraine and blurred vision',
    consultationFee: 75,
    autoCheckIn: false,
    notes: 'Walk-in arrival registered at front desk',
  }, token);
  runTest(walkInRes.status === 201, 'Walk-In OPD visit registered with status 201');
  const walkInData = walkInRes.data?.data;
  runTest(!!walkInData.opdVisitId, `Generated unique OPD Visit ID: ${walkInData.opdVisitId}`);
  runTest(walkInData.status === 'Registered', 'Visit status initialized to Registered');
  runTest(walkInData.checkInStatus === 'Not Arrived', 'Check-In status initialized to Not Arrived');
  runTest(walkInData.nextActions?.checkIn === true, 'Next action permitted: checkIn');
  const walkInVisitId = walkInData.visitId;

  // 6. Duplicate Active Visit Guardrail
  console.log('\n6. Testing Duplicate Active Visit Guardrail:');
  const dupRes = await makeRequest('/api/v1/reception/opd/register', 'POST', {
    patientId: testPatient.id || testPatient._id,
    registrationType: 'Walk-In',
    department: testDept,
    reason: 'Duplicate walk-in attempt',
  }, token);
  runTest(dupRes.status === 409, 'Duplicate active visit in same clinic correctly rejected with HTTP 409 Conflict');

  // 7. Check-In Integration for OPD Visit
  console.log('\n7. Testing POST /api/v1/reception/opd/records/:id/check-in:');
  const checkInRes = await makeRequest(`/api/v1/reception/opd/records/${walkInVisitId}/check-in`, 'POST', {}, token);
  runTest(checkInRes.status === 200, 'OPD check-in endpoint returned 200 OK');
  const checkInData = checkInRes.data?.data;
  runTest(checkInData.checkInStatus === 'Checked In', 'Check-in status transitioned to Checked In');
  runTest(!!checkInData.tokenNumber, `Assigned OPD queue token: #${checkInData.tokenNumber}`);
  runTest(checkInData.status === 'Checked In' || checkInData.status === 'Waiting', 'Visit status updated');

  // 8. Duplicate Check-In Guardrail
  console.log('\n8. Testing Duplicate Check-In Guardrail:');
  const dupCheckInRes = await makeRequest(`/api/v1/reception/opd/records/${walkInVisitId}/check-in`, 'POST', {}, token);
  runTest(dupCheckInRes.status === 409, 'Duplicate check-in correctly rejected with HTTP 409 Conflict');

  // 9. Appointment-Based OPD Registration
  console.log('\n9. Testing Appointment-Based OPD Registration:');
  const patient2 = patientsList[1] || patientsList[0];
  const todayDateStr = new Date().toISOString().split('T')[0];

  // Find a doctor with an available slot today
  let slotDoctor = testDoctor;
  let slotTime = '11:00 AM';
  for (const doc of doctorsList) {
    const availRes = await makeRequest(
      `/api/v1/reception/appointments/availability?doctorId=${doc.id || doc._id}&date=${todayDateStr}`,
      'GET',
      null,
      token
    );
    const data = availRes.data?.data;
    if (data?.isWorkingDay && !data?.isOnLeave && !data?.isBlocked) {
      const openSlots = (data.slots || []).filter((s) => s.isAvailable);
      if (openSlots.length > 0) {
        slotDoctor = doc;
        slotTime = openSlots[0].time;
        break;
      }
    }
  }

  const aptBookingRes = await makeRequest('/api/v1/reception/appointments', 'POST', {
    patientId: patient2.id || patient2._id,
    doctorId: slotDoctor.id || slotDoctor._id,
    department: slotDoctor.department || testDept,
    appointmentDate: todayDateStr,
    appointmentTime: slotTime,
    reason: 'Follow-up cardiology consultation',
  }, token);
  runTest(aptBookingRes.status === 201, 'Created appointment for OPD registration testing');
  const bookedApt = aptBookingRes.data?.data;
  const bookedAptId = bookedApt?.id || bookedApt?._id;

  // Now register OPD visit against that appointment
  const aptOpdRes = await makeRequest('/api/v1/reception/opd/register', 'POST', {
    patientId: patient2.id || patient2._id,
    registrationType: 'Appointment',
    appointmentId: bookedAptId,
    consultationFee: 50,
    autoCheckIn: true,
  }, token);
  runTest(aptOpdRes.status === 201, 'Appointment-based OPD registration succeeded with status 201');
  const aptOpdData = aptOpdRes.data?.data;
  runTest(!!aptOpdData.opdVisitId, `Assigned OPD Visit ID to appointment: ${aptOpdData.opdVisitId}`);
  runTest(aptOpdData.checkInStatus === 'Checked In', 'Immediate auto-check-in processed');
  runTest(!!aptOpdData.tokenNumber, `Assigned queue token: #${aptOpdData.tokenNumber}`);

  // 10. Double Registration on Same Appointment Guardrail
  console.log('\n10. Testing Double Registration on Same Appointment Guardrail:');
  const doubleAptRes = await makeRequest('/api/v1/reception/opd/register', 'POST', {
    patientId: patient2.id || patient2._id,
    registrationType: 'Appointment',
    appointmentId: bookedAptId,
  }, token);
  runTest(doubleAptRes.status === 409, 'Double registration on same appointment correctly rejected with HTTP 409 Conflict');

  // 11. Emergency OPD Registration
  console.log('\n11. Testing Emergency OPD Registration:');
  const emergRes = await makeRequest('/api/v1/reception/opd/register', 'POST', {
    patientId: testPatient.id || testPatient._id,
    registrationType: 'Emergency',
    department: 'Emergency Medicine',
    priority: 'Emergency',
    visitType: 'Emergency',
    reason: 'Acute shortness of breath and diaphoresis',
    emergencyReason: 'Severe cardiac distress - priority triage code RED',
    consultationFee: 100,
    autoCheckIn: true,
  }, token);
  runTest(emergRes.status === 201, 'Emergency OPD visit registered with status 201');
  const emergData = emergRes.data?.data;
  runTest(!!emergData.opdVisitId, `Emergency visit ID generated: ${emergData.opdVisitId}`);
  runTest(!!emergData.tokenNumber, `Emergency queue token dispatched: #${emergData.tokenNumber}`);
  const emergVisitId = emergData.visitId;

  // 12. OPD Records Listing & Filters
  console.log('\n12. Testing GET /api/v1/reception/opd/records:');
  const recordsRes = await makeRequest('/api/v1/reception/opd/records?date=today', 'GET', null, token);
  runTest(recordsRes.status === 200, 'OPD records list returned 200 OK');
  const recList = recordsRes.data?.data?.records || [];
  runTest(recList.length >= 2, `Retrieved ${recList.length} OPD records for today`);

  // Search by OPD Visit ID
  const searchVisitRes = await makeRequest(`/api/v1/reception/opd/records?search=${walkInData.opdVisitId}`, 'GET', null, token);
  runTest(searchVisitRes.status === 200, 'Search by OPD Visit ID successful');
  const foundRecs = searchVisitRes.data?.data?.records || [];
  runTest(foundRecs.some((r) => r.opdVisitId === walkInData.opdVisitId), `Found visit record ${walkInData.opdVisitId}`);

  // 13. Single OPD Record Detailed View
  console.log('\n13. Testing GET /api/v1/reception/opd/records/:id:');
  const singleRes = await makeRequest(`/api/v1/reception/opd/records/${walkInVisitId}`, 'GET', null, token);
  runTest(singleRes.status === 200, 'OPD visit details endpoint returned 200 OK');
  const singleData = singleRes.data?.data;
  runTest(singleData.visit !== undefined, 'Visit details populated');
  runTest(singleData.visit.patient !== undefined, 'Patient demographics populated');
  runTest(Array.isArray(singleData.pastVisits), 'Past visits history array returned');

  // 14. Update / Correction of OPD Visit
  console.log('\n14. Testing PATCH /api/v1/reception/opd/records/:id (Visit correction):');
  const updateRes = await makeRequest(`/api/v1/reception/opd/records/${walkInVisitId}`, 'PATCH', {
    reason: 'Updated complaint: severe unilateral migraine with nausea',
    notes: 'Prescription for pain relief requested',
  }, token);
  runTest(updateRes.status === 200, 'OPD visit updated successfully');
  runTest(updateRes.data?.data?.visit?.reason.includes('nausea'), 'Visit reason verified updated');

  // 15. Inpatient Admission Initiation
  console.log('\n15. Testing POST /api/v1/reception/opd/records/:id/initiate-admission:');
  const admRes = await makeRequest(`/api/v1/reception/opd/records/${emergVisitId}/initiate-admission`, 'POST', {
    ward: 'Ward 1C - Emergency ICU',
    room: 'Room 101',
    bed: 'Bed ICU-01',
    diagnosis: 'Acute Coronary Syndrome requiring continuous cardiac monitoring',
    notes: 'Transferred directly from OPD Emergency triage',
  }, token);
  runTest(admRes.status === 200, 'Inpatient admission initiated with status 200');
  const admData = admRes.data?.data;
  runTest(!!admData.admissionNumber, `Assigned Admission Number: ${admData.admissionNumber}`);
  runTest(admData.status === 'Admitted', 'Admission status set to Admitted');

  // 16. Controlled Cancellation of OPD Visit
  console.log('\n16. Testing POST /api/v1/reception/opd/records/:id/cancel:');
  // Attempt without reason -> expect 400
  const noReasonRes = await makeRequest(`/api/v1/reception/opd/records/${walkInVisitId}/cancel`, 'POST', {}, token);
  runTest(noReasonRes.status === 400, 'Cancellation without reason rejected with HTTP 400');

  // Cancel with valid reason
  const cancelRes = await makeRequest(`/api/v1/reception/opd/records/${walkInVisitId}/cancel`, 'POST', {
    reason: 'Patient decided to consult private clinic instead',
  }, token);
  runTest(cancelRes.status === 200, 'OPD visit cancelled successfully');
  runTest(cancelRes.data?.data?.status === 'Cancelled', 'Status transitioned to Cancelled');

  // 17. Audit History Verification
  console.log('\n17. Verifying Audit History:');
  const auditRes = await makeRequest('/api/v1/reception/check-in-out/history?limit=10', 'GET', null, token);
  runTest(auditRes.status === 200, 'Audit history endpoint accessible');

  // 18. Re-verify Summary Metrics After All Operations
  console.log('\n18. Re-verifying OPD Summary Metrics:');
  const summaryFinal = await makeRequest('/api/v1/reception/opd/summary', 'GET', null, token);
  runTest(summaryFinal.status === 200, 'Re-queried OPD summary');
  const finalKpis = summaryFinal.data?.data;
  runTest(finalKpis.totalOpdToday >= 3, `Total OPD today is at least 3 (actual: ${finalKpis.totalOpdToday})`);
  runTest(finalKpis.cancelled >= 1, `Cancelled count updated (actual: ${finalKpis.cancelled})`);

  console.log('\n=============================================================');
  console.log(`E2E TEST SUITE COMPLETE: ${passedTests} checks passed successfully!`);
  console.log('=============================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ E2E TEST FAILED:', err);
  process.exit(1);
});
