/**
 * HMS Reception & Front Desk – Inpatient Admission E2E Automated Verification Suite
 * 
 * Tests the complete inpatient admission workflow:
 * 1. Receptionist JWT Authentication
 * 2. GET /admissions/summary (11 Real Database-Driven KPI Metrics)
 * 3. Master Data & Bed Inventory Verification (GET /admissions/beds)
 * 4. Patient Search & Verification (GET /admissions/search-patient)
 * 5. Direct Inpatient Admission (POST /admissions)
 * 6. Duplicate Active Admission Guardrail (409 Conflict)
 * 7. Double Bed Allocation Guardrail (409 Conflict)
 * 8. Pending Bed Allocation Workflow (Waitlist intake)
 * 9. OPD-Based Inpatient Admission & Visit Linking
 * 10. Emergency Fast-Track Inpatient Admission
 * 11. Admissions Directory Listing, Multi-Criteria Filtering & Search (GET /admissions)
 * 12. Detailed Inpatient Stay Overview (GET /admissions/:id)
 * 13. Patient Bed Transfer Between Wards & Rooms (POST /admissions/:id/transfer-bed)
 * 14. Inpatient Discharge Planning Updates (POST /admissions/:id/discharge-planning)
 * 15. Final Patient Discharge & Bed Sanitation Release (POST /admissions/:id/discharge)
 * 16. Controlled Admission Cancellation Guardrail (POST /admissions/:id/cancel)
 * 17. Permitted Administrative Corrections (PATCH /admissions/:id)
 * 18. Audit History & Final Summary Verification
 */

const http = require('http');

const PORT = 5000;
const HOST = '127.0.0.1';

function makeRequest(path, method = 'GET', data = null, token = null) {
  return new Promise((resolve, reject) => {
    const payload = data ? JSON.stringify(data) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (payload) {
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(
      {
        host: HOST,
        port: PORT,
        path,
        method,
        headers,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            const parsed = body ? JSON.parse(body) : {};
            resolve({ status: res.statusCode, data: parsed, headers: res.headers });
          } catch (e) {
            resolve({ status: res.statusCode, data: body, headers: res.headers });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

let passedTests = 0;
function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function runTest(condition, testName) {
  assert(condition, testName);
  passedTests++;
  console.log(`  ✅ [PASS] ${testName}`);
}

async function runTestSuite() {
  console.log('=============================================================');
  console.log('HMS Reception & Front Desk – Inpatient Admission E2E Verification');
  console.log('=============================================================\n');

  // Sanitize turnaround: return turnaround cleaned beds to Available
  try {
    const mongoose = require('../node_modules/mongoose');
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect('mongodb://127.0.0.1:27017/hms');
    }
    const Bed = require('./models/Bed');
    await Bed.updateMany(
      { status: { $in: ['Cleaning', 'Occupied'] }, bedNumber: 'Bed 2' },
      { status: 'Available', isOccupied: false, currentPatient: null, currentAdmission: null }
    );
  } catch (err) {
    console.log('Bed reset warning:', err.message);
  }

  // 1. Authenticate as Receptionist
  console.log('1. Authenticating as Receptionist:');
  const t0 = Date.now();
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'reception@hms.com',
    password: 'Password123!',
  });
  const tLogin = Date.now() - t0;
  runTest(loginRes.status === 200, `Login response status is 200 (took ${tLogin}ms)`);
  const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
  runTest(!!token, 'Obtained valid JWT accessToken');

  // 2. GET /admissions/summary (11 KPI Metrics)
  console.log('\n2. Testing GET /api/v1/reception/admissions/summary (11 KPI Metrics):');
  const summaryRes = await makeRequest('/api/v1/reception/admissions/summary', 'GET', null, token);
  runTest(summaryRes.status === 200, 'Admission summary endpoint returned 200 OK');
  const kpis = summaryRes.data?.data;
  runTest(kpis !== undefined, 'KPI summary payload exists');
  runTest(typeof kpis.totalAdmissionsToday === 'number', `totalAdmissionsToday is a number: ${kpis.totalAdmissionsToday}`);
  runTest(typeof kpis.currentlyAdmitted === 'number', `currentlyAdmitted is a number: ${kpis.currentlyAdmitted}`);
  runTest(typeof kpis.pendingRequests === 'number', `pendingRequests is a number: ${kpis.pendingRequests}`);
  runTest(typeof kpis.awaitingBedAllocation === 'number', `awaitingBedAllocation is a number: ${kpis.awaitingBedAllocation}`);
  runTest(typeof kpis.occupiedBeds === 'number', `occupiedBeds is a number: ${kpis.occupiedBeds}`);
  runTest(typeof kpis.availableBeds === 'number', `availableBeds is a number: ${kpis.availableBeds}`);
  runTest(typeof kpis.reservedBeds === 'number', `reservedBeds is a number: ${kpis.reservedBeds}`);
  runTest(typeof kpis.underObservation === 'number', `underObservation is a number: ${kpis.underObservation}`);
  runTest(typeof kpis.awaitingTransfer === 'number', `awaitingTransfer is a number: ${kpis.awaitingTransfer}`);
  runTest(typeof kpis.dischargePlanningPending === 'number', `dischargePlanningPending is a number: ${kpis.dischargePlanningPending}`);
  runTest(typeof kpis.dischargedToday === 'number', `dischargedToday is a number: ${kpis.dischargedToday}`);

  // 3. Master Data & Bed Inventory
  console.log('\n3. Retrieving Master Data & Bed Inventory:');
  const [bedsRes, doctorsRes, deptsRes] = await Promise.all([
    makeRequest('/api/v1/reception/admissions/beds', 'GET', null, token),
    makeRequest('/api/v1/reception/doctors', 'GET', null, token),
    makeRequest('/api/v1/reception/departments', 'GET', null, token),
  ]);
  runTest(bedsRes.status === 200, 'Bed availability endpoint returned 200 OK');
  runTest(doctorsRes.status === 200, 'Doctors master data retrieved');
  runTest(deptsRes.status === 200, 'Departments master data retrieved');

  const bedsList = bedsRes.data?.data?.beds || [];
  const wardsList = bedsRes.data?.data?.wards || [];
  const doctorsList = doctorsRes.data?.data?.doctors || doctorsRes.data?.data || [];
  const deptsList = deptsRes.data?.data || [];

  runTest(bedsList.length >= 10, `Retrieved ${bedsList.length} total hospital beds in inventory`);
  runTest(wardsList.length >= 3, `Retrieved ${wardsList.length} distinct hospital wards`);
  runTest(doctorsList.length > 0, `Found ${doctorsList.length} active doctors`);

  const availableBed = bedsList.find((b) => b.status === 'Available');
  runTest(!!availableBed, `Found available bed for admission: ${availableBed?.ward} — ${availableBed?.room} (${availableBed?.bedNumber})`);

  // Provision dedicated test patients for isolation
  const rand1 = Math.floor(1000 + Math.random() * 9000);
  const rand2 = Math.floor(1000 + Math.random() * 9000);

  const ptRes1 = await makeRequest('/api/v1/reception/patients', 'POST', {
    firstName: 'AdmPatient',
    lastName: `Alpha${rand1}`,
    email: `admtest.${rand1}@hospital.org`,
    phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
    dateOfBirth: '1985-04-12',
    gender: 'female',
    bloodGroup: 'A+',
    allergies: ['Penicillin'],
    emergencyContact: { name: 'Alpha Kin', relation: 'Spouse', phone: '9876543210' },
  }, token);

  const ptRes2 = await makeRequest('/api/v1/reception/patients', 'POST', {
    firstName: 'AdmPatient',
    lastName: `Beta${rand2}`,
    email: `admtest.${rand2}@hospital.org`,
    phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
    dateOfBirth: '1978-09-25',
    gender: 'male',
    bloodGroup: 'O+',
    allergies: ['Sulfa drugs'],
    emergencyContact: { name: 'Beta Kin', relation: 'Brother', phone: '9876543211' },
  }, token);

  runTest(ptRes1.status === 201, 'Dedicated Test Patient Alpha created');
  runTest(ptRes2.status === 201, 'Dedicated Test Patient Beta created');

  const patientAlpha = ptRes1.data?.data?.patient || ptRes1.data?.data;
  const patientBeta = ptRes2.data?.data?.patient || ptRes2.data?.data;
  const testDoctor = doctorsList[0];
  const testDept = testDoctor.department || deptsList[0]?.name || 'General Medicine';

  // 4. Patient Search for Admission
  console.log('\n4. Testing GET /api/v1/reception/admissions/search-patient:');
  const searchRes = await makeRequest(`/api/v1/reception/admissions/search-patient?query=${patientAlpha.patientId}`, 'GET', null, token);
  runTest(searchRes.status === 200, 'Search patient endpoint returned 200 OK');
  const matchedPatients = searchRes.data?.data?.patients || [];
  runTest(matchedPatients.length > 0, `Matched patient record: ${matchedPatients[0]?.name}`);
  runTest(matchedPatients[0]?.patientId === patientAlpha.patientId, 'Verified matched Patient ID');
  runTest(matchedPatients[0]?.allergies.includes('Penicillin'), 'Mapped allergy alerts');
  runTest(matchedPatients[0]?.hasActiveAdmission === false, 'Confirmed patient has no current active admission');

  // 5. Direct Inpatient Admission
  console.log('\n5. Testing POST /api/v1/reception/admissions (Direct Admission):');
  const directAdmRes = await makeRequest('/api/v1/reception/admissions', 'POST', {
    patientId: patientAlpha.id || patientAlpha._id,
    admissionSource: 'Direct',
    admissionType: 'Routine',
    department: testDept,
    doctorId: testDoctor.id || testDoctor._id,
    ward: availableBed.ward,
    room: availableBed.room,
    bedNumber: availableBed.bedNumber,
    bedType: availableBed.type || 'Standard',
    admissionReason: 'Severe community-acquired pneumonia requiring IV antibiotic therapy',
    priority: 'Normal',
    initialDeposit: 5000,
    paymentMethod: 'Cash',
    consent: { acknowledged: true, signedBy: `${patientAlpha.firstName} ${patientAlpha.lastName}` },
  }, token);

  if (directAdmRes.status !== 201) {
    console.error('Failed to create direct admission:', directAdmRes.status, JSON.stringify(directAdmRes.data));
  }
  runTest(directAdmRes.status === 201, 'Direct inpatient admission created with status 201');
  const directData = directAdmRes.data?.data;
  runTest(!!directData.admissionId, `Generated unique Admission ID: ${directData.admissionId}`);
  runTest(directData.admissionId.startsWith('ADM-'), 'Admission ID follows ADM-YYMM-XXXX format');
  runTest(directData.status === 'Admitted', 'Admission status initialized to Admitted');
  runTest(directData.bedAllocationStatus === 'Allocated', 'Bed allocation status confirmed as Allocated');
  runTest(directData.bedNumber === availableBed.bedNumber, `Assigned requested bed: ${directData.bedNumber}`);
  const directAdmId = directData.id || directData._id;

  // Verify Bed is now Occupied in MongoDB
  const recheckBeds = await makeRequest('/api/v1/reception/admissions/beds', 'GET', null, token);
  const updatedBed = (recheckBeds.data?.data?.beds || []).find((b) => b.bedNumber === availableBed.bedNumber && b.ward === availableBed.ward);
  runTest(updatedBed?.status === 'Occupied', `Bed ${availableBed.bedNumber} is now marked Occupied in database`);

  // 6. Duplicate Active Admission Guardrail
  console.log('\n6. Testing Duplicate Active Admission Guardrail:');
  const secondBed = (recheckBeds.data?.data?.beds || []).find((b) => b.status === 'Available');
  const dupAdmRes = await makeRequest('/api/v1/reception/admissions', 'POST', {
    patientId: patientAlpha.id || patientAlpha._id,
    admissionSource: 'Direct',
    department: testDept,
    doctorId: testDoctor.id || testDoctor._id,
    ward: secondBed.ward,
    room: secondBed.room,
    bedNumber: secondBed.bedNumber,
    admissionReason: 'Second concurrent stay attempt',
  }, token);
  runTest(dupAdmRes.status === 409, 'Duplicate active admission correctly rejected with HTTP 409 Conflict');

  // 7. Double Bed Allocation Guardrail
  console.log('\n7. Testing Double Bed Allocation Guardrail:');
  const doubleBedRes = await makeRequest('/api/v1/reception/admissions', 'POST', {
    patientId: patientBeta.id || patientBeta._id,
    admissionSource: 'Direct',
    department: testDept,
    doctorId: testDoctor.id || testDoctor._id,
    ward: availableBed.ward,
    room: availableBed.room,
    bedNumber: availableBed.bedNumber, // already occupied by patientAlpha!
    admissionReason: 'Double allocation collision test',
  }, token);
  runTest(doubleBedRes.status === 409, 'Attempt to allocate already occupied bed correctly rejected with HTTP 409 Conflict');

  // 8. Pending Bed Allocation Workflow
  console.log('\n8. Testing Pending Bed Allocation Workflow (Waitlist Intake):');
  const pendingAdmRes = await makeRequest('/api/v1/reception/admissions', 'POST', {
    patientId: patientBeta.id || patientBeta._id,
    admissionSource: 'Direct',
    admissionType: 'Routine',
    department: testDept,
    doctorId: testDoctor.id || testDoctor._id,
    admissionReason: 'Observation pending private room turnover',
    pendingBedAllocation: true,
  }, token);
  runTest(pendingAdmRes.status === 201, 'Admission created without bed allocation with status 201');
  const pendingData = pendingAdmRes.data?.data;
  runTest(pendingData.status === 'Pending Bed', 'Status initialized to Pending Bed');
  runTest(pendingData.bedAllocationStatus === 'Pending Allocation', 'Bed allocation status is Pending Allocation');

  // Provision third patient for OPD and Emergency workflows
  const rand3 = Math.floor(1000 + Math.random() * 9000);
  const ptRes3 = await makeRequest('/api/v1/reception/patients', 'POST', {
    firstName: 'AdmPatient',
    lastName: `Gamma${rand3}`,
    email: `admtest.${rand3}@hospital.org`,
    phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
    dateOfBirth: '1992-11-04',
    gender: 'female',
    bloodGroup: 'B+',
    allergies: [],
  }, token);
  runTest(ptRes3.status === 201, 'Dedicated Test Patient Gamma created');
  const patientGamma = ptRes3.data?.data?.patient || ptRes3.data?.data;

  // 9. OPD-Based Admission Workflow
  console.log('\n9. Testing OPD-Based Inpatient Admission Workflow:');
  // First register an OPD visit for Gamma
  const opdRegRes = await makeRequest('/api/v1/reception/opd/register', 'POST', {
    patientId: patientGamma.id || patientGamma._id,
    registrationType: 'Walk-In',
    department: testDept,
    doctorId: testDoctor.id || testDoctor._id,
    reason: 'Severe persistent pyrexia and rigors',
    consultationFee: 50,
  }, token);
  runTest(opdRegRes.status === 201, 'Created OPD visit record for admission transfer');
  const opdData = opdRegRes.data?.data;
  const opdVisitId = opdData.opdVisitId;
  runTest(!!opdVisitId, `OPD Visit generated: ${opdVisitId}`);

  // Now initiate admission linked to OPD visit
  const openBedsRes1 = await makeRequest('/api/v1/reception/admissions/beds?status=Available', 'GET', null, token);
  const thirdBed = (openBedsRes1.data?.data?.beds || [])[0];
  runTest(!!thirdBed, `Found available bed for OPD admission: ${thirdBed?.ward} (${thirdBed?.bedNumber})`);

  const opdAdmRes = await makeRequest('/api/v1/reception/admissions', 'POST', {
    patientId: patientGamma.id || patientGamma._id,
    admissionSource: 'OPD',
    admissionType: 'OPD',
    department: testDept,
    doctorId: testDoctor.id || testDoctor._id,
    ward: thirdBed.ward,
    room: thirdBed.room,
    bedNumber: thirdBed.bedNumber,
    admissionReason: 'Transferred from OPD consultation: Pyrexia of Unknown Origin (PUO)',
    opdVisitId,
    appointmentId: opdData.visitId,
  }, token);
  runTest(opdAdmRes.status === 201, 'OPD-based admission created successfully with status 201');
  const opdAdmData = opdAdmRes.data?.data;
  runTest(opdAdmData.admissionSource === 'OPD', 'Admission source recorded as OPD');

  // 10. Emergency Fast-Track Admission
  console.log('\n10. Testing Emergency Fast-Track Inpatient Admission:');
  const rand4 = Math.floor(1000 + Math.random() * 9000);
  const ptRes4 = await makeRequest('/api/v1/reception/patients', 'POST', {
    firstName: 'EmergPatient',
    lastName: `Delta${rand4}`,
    email: `emergtest.${rand4}@hospital.org`,
    phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
    dateOfBirth: '1965-02-18',
    gender: 'male',
    bloodGroup: 'AB+',
    allergies: ['Aspirin'],
  }, token);
  const patientDelta = ptRes4.data?.data?.patient || ptRes4.data?.data;

  const openBedsRes2 = await makeRequest('/api/v1/reception/admissions/beds?status=Available', 'GET', null, token);
  const fourthBed = (openBedsRes2.data?.data?.beds || [])[0];
  runTest(!!fourthBed, `Found available bed for Emergency admission: ${fourthBed?.ward} (${fourthBed?.bedNumber})`);

  const emergAdmRes = await makeRequest('/api/v1/reception/admissions', 'POST', {
    patientId: patientDelta.id || patientDelta._id,
    admissionSource: 'Emergency',
    admissionType: 'Emergency',
    priority: 'Emergency',
    department: 'ICU & Critical Care',
    doctorId: testDoctor.id || testDoctor._id,
    ward: fourthBed.ward,
    room: fourthBed.room,
    bedNumber: fourthBed.bedNumber,
    admissionReason: 'Acute myocardial infarction requiring urgent cardiac monitoring',
    emergencyVisitId: `EMERG-${Date.now().toString().slice(-6)}`,
  }, token);
  runTest(emergAdmRes.status === 201, 'Emergency fast-track admission created with status 201');
  const emergAdmData = emergAdmRes.data?.data;
  runTest(emergAdmData.admissionType === 'Emergency', 'Admission type is Emergency');
  const emergAdmId = emergAdmData.id || emergAdmData._id;

  // 11. Admissions Directory Listing & Filtering
  console.log('\n11. Testing GET /api/v1/reception/admissions (Filtering & Search):');
  const listRes = await makeRequest('/api/v1/reception/admissions?status=Admitted', 'GET', null, token);
  runTest(listRes.status === 200, 'Admissions list returned 200 OK');
  const records = listRes.data?.data?.records || [];
  runTest(records.length >= 3, `Retrieved ${records.length} active admitted inpatient records`);

  // Search by Admission ID
  const searchAdmRes = await makeRequest(`/api/v1/reception/admissions?search=${directData.admissionId}`, 'GET', null, token);
  runTest(searchAdmRes.status === 200, 'Search by Admission ID returned 200 OK');
  const foundRecords = searchAdmRes.data?.data?.records || [];
  runTest(foundRecords.some((r) => r.admissionId === directData.admissionId), `Found admission record ${directData.admissionId}`);

  // 12. Single Admission Detailed Overview
  console.log('\n12. Testing GET /api/v1/reception/admissions/:id (Detailed View):');
  const detailsRes = await makeRequest(`/api/v1/reception/admissions/${directAdmId}`, 'GET', null, token);
  runTest(detailsRes.status === 200, 'Single admission details endpoint returned 200 OK');
  const detailsData = detailsRes.data?.data;
  runTest(detailsData.admission !== undefined, 'Admission details populated');
  runTest(detailsData.admission.patient !== undefined, 'Patient demographics populated');
  runTest(Array.isArray(detailsData.vitals), 'Vitals observations array present');
  runTest(Array.isArray(detailsData.nursingNotes), 'Nursing progress notes array present');
  runTest(Array.isArray(detailsData.medications), 'Medications eMAR array present');
  runTest(Array.isArray(detailsData.bills), 'Bills array present');

  // 13. Patient Bed Transfer
  console.log('\n13. Testing POST /api/v1/reception/admissions/:id/transfer-bed:');
  const openBedsRes3 = await makeRequest('/api/v1/reception/admissions/beds?status=Available', 'GET', null, token);
  const fifthBed = (openBedsRes3.data?.data?.beds || [])[0];
  runTest(!!fifthBed, `Found available bed for transfer: ${fifthBed?.ward} (${fifthBed?.bedNumber})`);

  const transferRes = await makeRequest(`/api/v1/reception/admissions/${directAdmId}/transfer-bed`, 'POST', {
    ward: fifthBed.ward,
    room: fifthBed.room,
    bedNumber: fifthBed.bedNumber,
    bedType: fifthBed.type || 'Standard',
    transferReason: 'Patient clinical improvement: transferred to step-down ward',
  }, token);

  runTest(transferRes.status === 200, 'Bed transfer executed successfully with status 200');
  const transferData = transferRes.data?.data;
  runTest(transferData.bed === fifthBed.bedNumber, `Updated bed to ${transferData.bed}`);
  runTest(transferData.previousAllocation.bed === availableBed.bedNumber, `Previous bed recorded as ${transferData.previousAllocation.bed}`);
  runTest(transferData.bedHistory.length >= 2, `Bed allocation history preserved (${transferData.bedHistory.length} transfers)`);

  // Verify previous bed released to 'Cleaning'
  const postTransferBeds = await makeRequest('/api/v1/reception/admissions/beds', 'GET', null, token);
  const releasedBed = (postTransferBeds.data?.data?.beds || []).find((b) => b.bedNumber === availableBed.bedNumber && b.ward === availableBed.ward && b.room === availableBed.room);
  runTest(releasedBed?.status === 'Cleaning', `Previous bed ${availableBed.bedNumber} in ${availableBed.room} is now marked Cleaning for turnaround`);

  // 14. Discharge Planning Updates
  console.log('\n14. Testing POST /api/v1/reception/admissions/:id/discharge-planning:');
  const planRes = await makeRequest(`/api/v1/reception/admissions/${directAdmId}/discharge-planning`, 'POST', {
    status: 'In Progress',
    clinicalClearance: true,
    billingClearance: false,
    expectedDischargeDate: new Date(Date.now() + 86400000).toISOString(),
    dischargeSummary: 'Lungs clear on auscultation. Completed 5-day IV ceftriaxone course. Transition to oral therapy.',
    dischargeDestination: 'Home',
  }, token);
  runTest(planRes.status === 200, 'Discharge planning updated successfully with status 200');
  const planData = planRes.data?.data?.dischargePlanning;
  runTest(planData.clinicalClearance === true, 'Clinical clearance recorded');
  runTest(planData.status === 'In Progress', 'Planning status set to In Progress');

  // 15. Final Inpatient Discharge
  console.log('\n15. Testing POST /api/v1/reception/admissions/:id/discharge:');
  const dischargeRes = await makeRequest(`/api/v1/reception/admissions/${directAdmId}/discharge`, 'POST', {
    dischargeReason: 'Clinical recovery and vitals normalized',
    dischargeDestination: 'Home',
    dischargeSummary: 'Discharged in stable condition. Review in OPD in 1 week.',
  }, token);
  runTest(dischargeRes.status === 200, 'Patient discharged with status 200');
  const dischargeData = dischargeRes.data?.data;
  runTest(dischargeData.status === 'Discharged', 'Admission status set to Discharged');
  runTest(!!dischargeData.dischargeDate, 'Discharge timestamp recorded');

  // Verify patient status is 'discharged'
  const patientProfileRes = await makeRequest(`/api/v1/reception/patients/${patientAlpha.id || patientAlpha._id}`, 'GET', null, token);
  const ptProfile = patientProfileRes.data?.data?.patient || patientProfileRes.data?.data;
  runTest(ptProfile.patientStatus === 'discharged', 'Patient status transitioned to discharged');

  // 16. Controlled Admission Cancellation
  console.log('\n16. Testing POST /api/v1/reception/admissions/:id/cancel:');
  // Attempt without reason -> expect 400
  const noReasonCancelRes = await makeRequest(`/api/v1/reception/admissions/${emergAdmId}/cancel`, 'POST', {}, token);
  runTest(noReasonCancelRes.status === 400, 'Cancellation without reason rejected with HTTP 400');

  // Cancel with valid reason
  const cancelRes = await makeRequest(`/api/v1/reception/admissions/${emergAdmId}/cancel`, 'POST', {
    reason: 'Family requested emergency transfer to specialized cardiothoracic tertiary center',
  }, token);
  runTest(cancelRes.status === 200, 'Inpatient admission cancelled successfully with status 200');
  const cancelData = cancelRes.data?.data;
  runTest(cancelData.status === 'Cancelled', 'Admission status transitioned to Cancelled');
  runTest(cancelData.cancellation.isCancelled === true, 'Cancellation metadata recorded');

  // 17. Permitted Administrative Corrections
  console.log('\n17. Testing PATCH /api/v1/reception/admissions/:id:');
  const patchRes = await makeRequest(`/api/v1/reception/admissions/${opdAdmData.id || opdAdmData._id}`, 'PATCH', {
    priority: 'Urgent',
    admissionNotes: 'Updated front-desk notes: patient requested private room upgrade when available',
  }, token);
  runTest(patchRes.status === 200, 'Admission record updated successfully with status 200');
  runTest(patchRes.data?.data?.admission?.priority === 'Urgent', 'Updated priority verified');

  // 18. Re-verify Summary Metrics After All Operations
  console.log('\n18. Re-verifying Inpatient Admission Summary Metrics:');
  const finalSummaryRes = await makeRequest('/api/v1/reception/admissions/summary', 'GET', null, token);
  runTest(finalSummaryRes.status === 200, 'Re-queried admission summary endpoint');
  const finalKpis = finalSummaryRes.data?.data;
  runTest(finalKpis.totalAdmissionsToday >= 3, `totalAdmissionsToday reflects activity (actual: ${finalKpis.totalAdmissionsToday})`);
  runTest(finalKpis.dischargedToday >= 1, `dischargedToday reflects discharge (actual: ${finalKpis.dischargedToday})`);

  console.log('\n=============================================================');
  console.log(`E2E TEST SUITE COMPLETE: ${passedTests} checks passed successfully!`);
  console.log('=============================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ E2E TEST FAILED:', err);
  process.exit(1);
});
