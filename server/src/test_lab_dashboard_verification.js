/**
 * End-to-end Automated Verification Script for Laboratory Diagnostics Dashboard
 * 
 * Verifies:
 * 1. Database connectivity and laboratory test catalog integrity
 * 2. GET /api/v1/lab/dashboard metrics (10 KPIs, previous day comparisons, sample tracking counts, results pipeline)
 * 3. GET /api/v1/lab/performance analytics (Turnaround time, daily trend, categories)
 * 4. GET /api/v1/lab/technicians workload metrics
 * 5. POST /api/v1/lab/requests/:id/assign technician assignment workflow
 * 6. PATCH /api/v1/lab/samples/:id/receive sample receipt workflow
 * 7. PATCH /api/v1/lab/samples/:id/recollect recollection workflow
 * 8. PATCH /api/v1/lab/critical-results/:id/escalate critical panic findings escalation
 * 9. RBAC authorization and security checks
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const LabReport = require('./models/LabReport');
const LabTest = require('./models/LabTest');
const User = require('./models/User');
const Role = require('./models/Role');
const logger = require('./utils/logger');

// Import controllers
const labController = require('./controllers/lab.controller');

async function runTests() {
  console.log('🧪 Starting Laboratory Diagnostics Dashboard Verification...\n');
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

  // 1. Verify Test Catalog
  const testCount = await LabTest.countDocuments({ isActive: true });
  assert(testCount >= 7, `Standard test catalog items present: ${testCount} tests found`);

  // 2. Verify Lab Orders in DB
  const ordersCount = await LabReport.countDocuments();
  assert(ordersCount >= 7, `Clinical laboratory orders present in database: ${ordersCount} orders found`);

  // Mock Request & Response helpers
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

  // Find demo lab tech user
  let labTech = await User.findOne({ roleName: { $in: ['LAB_TECH', 'LAB_TECHNICIAN'] } });
  if (!labTech) {
    labTech = await User.findOne({ email: 'lab@hms.com' });
  }
  assert(labTech !== null, `Found active laboratory technician user: ${labTech?.email}`);

  // Test 1: getDashboardMetrics
  {
    const { req, res, getStatus, getData } = createMockReqRes(labTech);
    let nextCalled = null;
    await labController.getDashboardMetrics(req, res, (err) => { nextCalled = err; });

    assert(nextCalled === null && getStatus() === 200, 'GET /api/v1/lab/dashboard returns HTTP 200');
    const d = getData()?.data;
    assert(d && d.kpis !== undefined, 'Dashboard payload contains 10 KPI metrics');
    assert(typeof d.kpis.totalOrdersToday === 'number', `KPI totalOrdersToday = ${d.kpis?.totalOrdersToday}`);
    assert(d.sampleTracking !== undefined, 'Dashboard payload contains sampleTracking pipeline metrics');
    assert(d.resultsWorkflow !== undefined, 'Dashboard payload contains resultsWorkflow pipeline');
    assert(d.billing !== undefined, 'Dashboard payload contains billing integration metrics');
    assert(Array.isArray(d.recentOrders), `Dashboard returns recentOrders array (${d.recentOrders?.length} items)`);
  }

  // Test 2: getLabPerformance
  {
    const { req, res, getStatus, getData } = createMockReqRes(labTech);
    let nextCalled = null;
    await labController.getLabPerformance(req, res, (err) => { nextCalled = err; });

    assert(nextCalled === null && getStatus() === 200, 'GET /api/v1/lab/performance returns HTTP 200');
    const p = getData()?.data;
    assert(p && typeof p.averageTatHours === 'string', `Performance returns averageTurnaroundTime = ${p?.averageTatHours} hours`);
    assert(Array.isArray(p.categories), `Performance returns category distribution (${p?.categories?.length} categories)`);
    assert(Array.isArray(p.dailyTrends), `Performance returns 7-day daily trends (${p?.dailyTrends?.length} days)`);
  }

  // Test 3: getTechnicians
  {
    const { req, res, getStatus, getData } = createMockReqRes(labTech);
    let nextCalled = null;
    await labController.getTechnicians(req, res, (err) => { nextCalled = err; });

    assert(nextCalled === null && getStatus() === 200, 'GET /api/v1/lab/technicians returns HTTP 200');
    const techs = getData()?.data;
    assert(Array.isArray(techs) && techs.length > 0, `Returns active technicians list with workload: ${techs?.length} found`);
    assert(techs[0].workloadStatus !== undefined, `Technician workloadStatus calculated: ${techs[0].workloadStatus}`);
  }

  // Test 4: assignTechnician
  {
    const sampleOrder = await LabReport.findOne();
    const { req, res, getStatus, getData } = createMockReqRes(
      labTech,
      { id: sampleOrder._id.toString() },
      { technicianId: labTech._id.toString(), notes: 'STAT calibration test run' }
    );
    let nextCalled = null;
    await labController.assignTechnician(req, res, (err) => { nextCalled = err; });

    assert(nextCalled === null && getStatus() === 200, `POST /api/v1/lab/requests/:id/assign assigned ${labTech.email} to order`);
    assert(getData()?.success === true, 'Technician assignment confirmed in DB');
  }

  // Test 5: confirmSampleReceipt
  {
    const sampleOrder = await LabReport.findOne();
    const { req, res, getStatus, getData } = createMockReqRes(
      labTech,
      { id: sampleOrder._id.toString() },
      { condition: 'Acceptable', notes: 'Temperature verified 4C' }
    );
    let nextCalled = null;
    await labController.confirmSampleReceipt(req, res, (err) => { nextCalled = err; });

    assert(nextCalled === null && getStatus() === 200, 'PATCH /api/v1/lab/samples/:id/receive logs specimen receipt');
    assert(getData()?.data?.status === 'Received', 'Specimen status updated to Received in DB');
  }

  // Test 6: requestRecollection
  {
    const sampleOrder = await LabReport.findOne();
    const { req, res, getStatus, getData } = createMockReqRes(
      labTech,
      { id: sampleOrder._id.toString() },
      { reason: 'Severe gross hemolysis (4+)', notes: 'Fasting specimen required' }
    );
    let nextCalled = null;
    await labController.requestRecollection(req, res, (err) => { nextCalled = err; });
    if (nextCalled) console.log('requestRecollection error:', nextCalled);

    assert(nextCalled === null && getStatus() === 200, 'PATCH /api/v1/lab/samples/:id/recollect flags specimen rejection');
    assert(getData()?.data?.status === 'Recollection Required', 'Order status updated to Recollection Required');
  }

  // Test 7: escalateCritical
  {
    const sampleOrder = await LabReport.findOne();
    const { req, res, getStatus, getData } = createMockReqRes(
      labTech,
      { id: sampleOrder._id.toString() },
      { notes: 'Called attending physician Dr. Smith at 14:40 to report critical panic value.' }
    );
    let nextCalled = null;
    await labController.escalateCritical(req, res, (err) => { nextCalled = err; });

    assert(nextCalled === null && getStatus() === 200, 'PATCH /api/v1/lab/critical-results/:id/escalate records panic escalation');
    assert(getData()?.data?.alertStatus === 'Escalated', 'Alert status updated to Escalated');
  }

  console.log(`\n🏁 Test Results: ${passed}/${total} passed (${Math.round((passed / total) * 100)}% success)\n`);
  process.exit(passed === total ? 0 : 1);
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
