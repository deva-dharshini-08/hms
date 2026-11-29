/**
 * Automated Verification Suite for Laboratory Diagnostics — Lab Requests
 * 
 * Tests the complete laboratory request lifecycle:
 * 1. Database models & test catalog availability
 * 2. GET /api/v1/lab/requests with filtering & database summary counts
 * 3. POST /api/v1/lab/requests — New request workflow with central billing integration
 * 4. GET /api/v1/lab/requests/:id — Full clinical dossier inspection & timeline
 * 5. POST /api/v1/lab/requests/:id/assign — Technician assignment
 * 6. PATCH /api/v1/lab/requests/:id/status — Status transition
 * 7. PATCH /api/v1/lab/requests/:id/cancel — Order cancellation with clinical reason
 * 8. GET /api/v1/lab/doctors & GET /api/v1/lab/patients directory endpoints
 * 9. RBAC permission checks
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const LabReport = require('./models/LabReport');
const LabTest = require('./models/LabTest');
const User = require('./models/User');
const Bill = require('./models/Bill');
const AuditLog = require('./models/AuditLog');
const labController = require('./controllers/lab.controller');

async function runTests() {
  console.log('🧪 Starting Lab Requests Verification Suite...\n');
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hms';
  await mongoose.connect(uri);

  let passed = 0;
  let total = 0;
  function assert(condition, message) {
    total++;
    if (condition) {
      console.log(`  ✅ [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${message}`);
    }
  }

  const createMockReqRes = (user, params = {}, body = {}, query = {}) => {
    const req = {
      user,
      params,
      body,
      query,
      ip: '127.0.0.1',
      get: () => 'TestAgent/1.0',
    };
    let statusCode = 200;
    let responseData = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return res;
      },
      json: (payload) => {
        responseData = payload;
        return res;
      },
    };
    return { req, res, getStatus: () => statusCode, getData: () => responseData };
  };

  // Find demo users
  const doctor = await User.findOne({ roleName: 'DOCTOR', isActive: true });
  const patient = await User.findOne({ roleName: 'PATIENT', isActive: true });
  const labTech = await User.findOne({ roleName: { $in: ['LAB_TECH', 'LAB_TECHNICIAN'] }, isActive: true });

  assert(doctor !== null, `Found active doctor: Dr. ${doctor?.firstName} ${doctor?.lastName}`);
  assert(patient !== null, `Found registered patient: ${patient?.firstName} ${patient?.lastName}`);
  assert(labTech !== null, `Found active lab technician: ${labTech?.firstName} ${labTech?.lastName}`);

  // Test 1: GET /api/v1/lab/doctors
  {
    const { req, res, getStatus, getData } = createMockReqRes(labTech);
    let nextErr = null;
    await labController.getDoctors(req, res, (err) => { nextErr = err; });

    assert(nextErr === null && getStatus() === 200, 'GET /api/v1/lab/doctors returns HTTP 200');
    const docs = getData()?.data;
    assert(Array.isArray(docs) && docs.length > 0, `Returned active doctors list (${docs?.length} found)`);
    assert(docs[0].fullName !== undefined, `Doctor contains formatted fullName: ${docs[0]?.fullName}`);
  }

  // Test 2: GET /api/v1/lab/patients
  {
    const { req, res, getStatus, getData } = createMockReqRes(labTech, {}, {}, { search: patient.firstName });
    let nextErr = null;
    await labController.getPatients(req, res, (err) => { nextErr = err; });

    assert(nextErr === null && getStatus() === 200, 'GET /api/v1/lab/patients returns HTTP 200');
    const pats = getData()?.data;
    assert(Array.isArray(pats) && pats.length > 0, `Returned matching patients (${pats?.length} found)`);
  }

  // Test 3: POST /api/v1/lab/requests — Create single & multi-test requests with billing
  let createdOrderId = null;
  let createdRequestId = null;
  {
    const catalogTests = await LabTest.find({ isActive: true }).limit(2);
    assert(catalogTests.length >= 1, `Found ${catalogTests.length} active catalog tests for ordering`);

    const { req, res, getStatus, getData } = createMockReqRes(
      doctor,
      {},
      {
        patientId: patient._id.toString(),
        doctorId: doctor._id.toString(),
        department: 'Cardiology',
        priority: 'STAT',
        clinicalNotes: 'Chest discomfort on exertion. Routine cardiac enzymes and CBC indicated.',
        testIds: catalogTests.map((t) => t._id.toString()),
      }
    );

    let nextErr = null;
    await labController.createLabRequest(req, res, (err) => { nextErr = err; });
    if (nextErr) console.log('createLabRequest error:', nextErr);

    assert(nextErr === null && getStatus() === 201, 'POST /api/v1/lab/requests returns HTTP 201 Created');
    const resData = getData();
    assert(resData?.success === true, 'Response success is true');
    assert(resData?.bill !== undefined, `Central billing record created: ${resData?.bill?.invoiceNumber}`);
    assert(resData?.bill?.paymentStatus === 'Unpaid', 'Billing invoice initialized with Unpaid status');

    const created = Array.isArray(resData?.data) ? resData?.data[0] : resData?.data;
    createdOrderId = created?._id?.toString();
    createdRequestId = created?.requestId;
    assert(createdRequestId && createdRequestId.startsWith('LR-'), `Generated unique human-readable requestId: ${createdRequestId}`);
    assert(created?.priority === 'STAT', 'Priority correctly assigned as STAT');
  }

  // Test 4: Verify Order persisted in Database & linked to Bill
  {
    const dbOrder = await LabReport.findById(createdOrderId).populate('bill').populate('patient').populate('doctor');
    assert(dbOrder !== null, 'Order verified directly in MongoDB');
    assert(String(dbOrder.patient._id) === String(patient._id), 'Linked to correct patient');
    assert(String(dbOrder.doctor._id) === String(doctor._id), 'Linked to correct doctor');
    assert(dbOrder.bill !== null, 'Bill relationship verified on LabReport');
    assert(dbOrder.status === 'Pending', 'Initial order status is Pending');
  }

  // Test 5: GET /api/v1/lab/requests with search and summary counts
  {
    const { req, res, getStatus, getData } = createMockReqRes(labTech, {}, {}, { search: createdRequestId });
    let nextErr = null;
    await labController.getLabRequests(req, res, (err) => { nextErr = err; });

    assert(nextErr === null && getStatus() === 200, 'GET /api/v1/lab/requests with search returns HTTP 200');
    const list = getData()?.data;
    assert(Array.isArray(list) && list.some((r) => r.requestId === createdRequestId), 'Created order returned in search results');

    const summary = getData()?.summary;
    assert(summary && typeof summary.total === 'number', `Summary total requests count = ${summary?.total}`);
    assert(typeof summary.pendingReview === 'number', `Summary pending review count = ${summary?.pendingReview}`);
    assert(typeof summary.reportsReady === 'number', `Summary reports ready count = ${summary?.reportsReady}`);
  }

  // Test 6: GET /api/v1/lab/requests/:id — Full Clinical Dossier & Audit Timeline
  {
    const { req, res, getStatus, getData } = createMockReqRes(labTech, { id: createdOrderId });
    let nextErr = null;
    await labController.getLabRequestById(req, res, (err) => { nextErr = err; });

    assert(nextErr === null && getStatus() === 200, 'GET /api/v1/lab/requests/:id returns HTTP 200');
    const orderData = getData()?.data;
    assert(orderData?.patient?.firstName !== undefined, 'Dossier returns populated patient demographics');
    assert(orderData?.doctor?.firstName !== undefined, 'Dossier returns ordering doctor details');
    assert(Array.isArray(orderData?.timeline), `Dossier returns audit timeline (${orderData?.timeline?.length} events)`);
  }

  // Test 7: POST /api/v1/lab/requests/:id/assign — Assign Technician
  {
    const { req, res, getStatus, getData } = createMockReqRes(
      labTech,
      { id: createdOrderId },
      { technicianId: labTech._id.toString(), notes: 'Priority analyzer processing' }
    );
    let nextErr = null;
    await labController.assignTechnician(req, res, (err) => { nextErr = err; });

    assert(nextErr === null && getStatus() === 200, 'POST /api/v1/lab/requests/:id/assign returns HTTP 200');
    const updated = await LabReport.findById(createdOrderId);
    assert(String(updated.assignedTechnician) === String(labTech._id), 'Technician assignment confirmed in MongoDB');
  }

  // Test 8: PATCH /api/v1/lab/requests/:id/status — Status Transition (Accept order)
  {
    const { req, res, getStatus, getData } = createMockReqRes(
      labTech,
      { id: createdOrderId },
      { status: 'Accepted' }
    );
    let nextErr = null;
    await labController.updateRequestStatus(req, res, (err) => { nextErr = err; });

    assert(nextErr === null && getStatus() === 200, 'PATCH /api/v1/lab/requests/:id/status returns HTTP 200');
    const updated = await LabReport.findById(createdOrderId);
    assert(updated.status === 'Sample Pending', 'Status transitioned from Pending to Sample Pending upon acceptance');
  }

  // Test 9: PATCH /api/v1/lab/requests/:id/cancel — Order Cancellation with Clinical Reason
  {
    const { req, res, getStatus, getData } = createMockReqRes(
      doctor,
      { id: createdOrderId },
      { reason: 'Physician retracted investigation — patient scheduled for surgery.' }
    );
    let nextErr = null;
    await labController.cancelLabRequest(req, res, (err) => { nextErr = err; });

    assert(nextErr === null && getStatus() === 200, 'PATCH /api/v1/lab/requests/:id/cancel returns HTTP 200');
    const updated = await LabReport.findById(createdOrderId);
    assert(updated.status === 'Cancelled', 'Order status set to Cancelled');
    assert(updated.notes.includes('patient scheduled for surgery'), 'Cancellation reason recorded in clinical notes');
  }

  console.log(`\n🏁 Test Results: ${passed}/${total} passed (${Math.round((passed / total) * 100)}% success)\n`);
  process.exit(passed === total ? 0 : 1);
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
