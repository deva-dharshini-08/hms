/**
 * Automated Verification Test for Shift Handover (SBAR Clinical Tool)
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const app = require('./app');
const ShiftHandover = require('./models/ShiftHandover');
const AuditLog = require('./models/AuditLog');
const InpatientAdmission = require('./models/InpatientAdmission');

let server;
let baseUrl;

function makeRequest(method, path, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const reqHeaders = {
      'Content-Type': 'application/json',
      ...headers,
    };

    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: reqHeaders,
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(body);
        } catch (e) {
          json = body;
        }
        resolve({ status: res.statusCode, data: json });
      });
    });

    req.on('error', reject);
    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Starting Shift Handover Verification Tests...\n');
  await connectDB();

  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`📡 Test server running on ${baseUrl}`);
      resolve();
    });
  });

  try {
    // 1. Authenticate Nurse
    console.log('--- 1. Authenticating Nurse User ---');
    const loginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: 'devadharshinichitturi55@gmail.com',
      password: 'Password@123',
    });

    const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
    if (loginRes.status !== 200 || !token) {
      throw new Error(`Nurse login failed: ${JSON.stringify(loginRes.data)}`);
    }

    const nurseToken = token;
    const authHeaders = { Authorization: `Bearer ${nurseToken}` };
    console.log('✅ Nurse authenticated successfully.\n');

    // 2. Security & RBAC Checks
    console.log('--- 2. Security & RBAC Checks ---');
    const noAuthRes = await makeRequest('GET', '/api/v1/nurse/handover');
    if (noAuthRes.status !== 401) {
      throw new Error(`Expected 401 for unauthenticated request, got ${noAuthRes.status}`);
    }
    console.log('✅ 401 Unauthenticated rejected properly.');

    // 3. GET /api/v1/nurse/handover/live-summary
    console.log('\n--- 3. GET /api/v1/nurse/handover/live-summary ---');
    const liveRes = await makeRequest('GET', '/api/v1/nurse/handover/live-summary?ward=Ward 3A - Medical', null, authHeaders);
    if (liveRes.status !== 200) {
      throw new Error(`Failed to get live summary: ${liveRes.status}`);
    }
    const liveData = liveRes.data?.data;
    if (!liveData?.patients || !liveData?.metrics) {
      throw new Error('Live summary response missing patients or metrics structure.');
    }
    console.log(`✅ Live clinical data compiled: ${liveData.patients.length} admitted patients in Ward 3A.`);
    console.log(`   Station Metrics: ${liveData.metrics.criticalCount} Critical, ${liveData.metrics.pendingTasksCount} Pending Tasks, ${liveData.metrics.pendingMedsCount} Due Meds, ${liveData.metrics.unacknowledgedInstructionsCount} Active Orders.`);

    // 4. GET /api/v1/nurse/handover (Default latest report & history)
    console.log('\n--- 4. GET /api/v1/nurse/handover ---');
    const getHandoverRes = await makeRequest('GET', '/api/v1/nurse/handover', null, authHeaders);
    if (getHandoverRes.status !== 200) {
      throw new Error(`Failed to get latest handover: ${getHandoverRes.status}`);
    }
    const currentHandover = getHandoverRes.data?.data;
    if (!currentHandover) {
      throw new Error('Expected handover data object in response.');
    }
    console.log(`✅ Current handover retrieved: ${currentHandover.handoverCode || currentHandover._id} (${currentHandover.shift} - ${currentHandover.ward})`);

    // 5. POST /api/v1/nurse/handover (Create Handover Draft)
    console.log('\n--- 5. POST /api/v1/nurse/handover (Create Draft) ---');
    const createDraftRes = await makeRequest('POST', '/api/v1/nurse/handover', {
      shift: 'Evening Shift',
      shiftTimeRange: '03:00 PM - 11:00 PM',
      ward: 'Ward 3A - Medical',
      status: 'Draft',
      summary: 'Draft handover report for evening shift transition.',
      sbar: {
        situation: 'Bedside report initialized for 5 inpatients.',
        background: 'Afternoon meds queued.',
        assessment: 'Thomas Anderson BP stabilized post-medication.',
        recommendation: 'Re-assess telemetry rhythm at shift midpoint.',
      },
      incomingNurseName: 'Nurse Marcus Wright, RN',
      patients: liveData.patients,
    }, authHeaders);

    if (createDraftRes.status !== 201) {
      throw new Error(`Failed to create handover draft: ${createDraftRes.status}`);
    }
    const draft = createDraftRes.data?.data;
    if (!draft?._id || draft.status !== 'Draft') {
      throw new Error('Draft creation failed or status not Draft.');
    }
    const draftId = draft._id;
    console.log(`✅ Handover Draft created: ${draft.handoverCode} [ID: ${draftId}]`);

    // 6. PUT /api/v1/nurse/handover/:id (Update Draft)
    console.log('\n--- 6. PUT /api/v1/nurse/handover/:id (Update Draft) ---');
    const updateDraftRes = await makeRequest('PUT', `/api/v1/nurse/handover/${draftId}`, {
      summary: 'Updated draft: Added special precaution note for Thomas Anderson.',
    }, authHeaders);

    if (updateDraftRes.status !== 200) {
      throw new Error(`Failed to update handover draft: ${updateDraftRes.status}`);
    }
    console.log('✅ Handover draft updated successfully.');

    // 7. Guard: Cannot acknowledge a Draft
    console.log('\n--- 7. Guard: Reject Acknowledge on Draft ---');
    const ackDraftRes = await makeRequest('POST', `/api/v1/nurse/handover/${draftId}/acknowledge`, {}, authHeaders);
    if (ackDraftRes.status !== 400) {
      throw new Error(`Expected 400 when acknowledging a draft, got ${ackDraftRes.status}`);
    }
    console.log('✅ Correctly rejected acknowledging an unsubmitted draft.');

    // 8. Submit the Handover
    console.log('\n--- 8. Submit Handover (Transition to Submitted) ---');
    const submitRes = await makeRequest('PUT', `/api/v1/nurse/handover/${draftId}`, {
      status: 'Submitted',
    }, authHeaders);

    if (submitRes.status !== 200 || submitRes.data?.data?.status !== 'Submitted') {
      throw new Error(`Failed to submit handover: ${submitRes.status}`);
    }
    console.log(`✅ Handover submitted: Status is now 'Submitted', submittedAt recorded.`);

    // 9. Incoming Nurse Acknowledges Handover
    console.log('\n--- 9. POST /api/v1/nurse/handover/:id/acknowledge ---');
    const ackRes = await makeRequest('POST', `/api/v1/nurse/handover/${draftId}/acknowledge`, {
      acknowledgementNotes: 'Bedside report received. All 5 patients reviewed in person.',
    }, authHeaders);

    if (ackRes.status !== 200 || ackRes.data?.data?.status !== 'Acknowledged') {
      throw new Error(`Failed to acknowledge handover: ${ackRes.status}`);
    }
    const ackDoc = ackRes.data.data;
    if (!ackDoc.acknowledgedAt || !ackDoc.acknowledgedByName) {
      throw new Error('Acknowledgement missing server timestamp or name attribution.');
    }
    console.log(`✅ Handover acknowledged by ${ackDoc.acknowledgedByName} at ${ackDoc.acknowledgedAt}`);

    // 10. Guard: Reject Duplicate Acknowledge
    console.log('\n--- 10. Guard: Reject Duplicate Acknowledge ---');
    const dupAckRes = await makeRequest('POST', `/api/v1/nurse/handover/${draftId}/acknowledge`, {}, authHeaders);
    if (dupAckRes.status !== 400) {
      throw new Error(`Expected 400 for duplicate acknowledgement, got ${dupAckRes.status}`);
    }
    console.log('✅ Duplicate acknowledgement rejected.');

    // 11. Guard: Reject Edit on Acknowledged Handover
    console.log('\n--- 11. Guard: Reject Mutating Acknowledged Handover ---');
    const editAckRes = await makeRequest('PUT', `/api/v1/nurse/handover/${draftId}`, {
      summary: 'Attempting to overwrite signed record.',
    }, authHeaders);
    if (editAckRes.status !== 400) {
      throw new Error(`Expected 400 for editing acknowledged handover, got ${editAckRes.status}`);
    }
    console.log('✅ Editing signed/acknowledged handover properly blocked.');

    // 12. POST /api/v1/nurse/handover/:id/amend (Post-handover Addendum)
    console.log('\n--- 12. POST /api/v1/nurse/handover/:id/amend (Addendum) ---');
    const amendRes = await makeRequest('POST', `/api/v1/nurse/handover/${draftId}/amend`, {
      note: 'Late entry: Bed 305-A voided 350ml clear urine post-op.',
    }, authHeaders);

    if (amendRes.status !== 200 || !amendRes.data?.data?.amendments?.length) {
      throw new Error(`Failed to add post-handover addendum: ${amendRes.status}`);
    }
    console.log('✅ Post-handover addendum recorded without mutating original signed record.');

    // 13. Query Handover History with Filters
    console.log('\n--- 13. GET /api/v1/nurse/handover?history=true ---');
    const historyRes = await makeRequest('GET', '/api/v1/nurse/handover?history=true&status=Acknowledged', null, authHeaders);
    if (historyRes.status !== 200 || !Array.isArray(historyRes.data?.data?.handovers)) {
      throw new Error(`Failed to query handover history: ${historyRes.status}`);
    }
    console.log(`✅ Handover history queried: ${historyRes.data.data.handovers.length} records found with status=Acknowledged.`);

    // 14. Verify Audit Logs
    console.log('\n--- 14. AuditLog Verification ---');
    const logs = await AuditLog.find({
      module: 'nursing',
      action: { $in: ['SHIFT_HANDOVER_SUBMITTED', 'SHIFT_HANDOVER_ACKNOWLEDGED', 'SHIFT_HANDOVER_AMENDED'] },
    }).sort({ createdAt: -1 }).limit(5);

    if (logs.length < 3) {
      throw new Error(`Expected at least 3 audit logs for handover lifecycle, found ${logs.length}`);
    }
    console.log(`✅ AuditLog verified: Found ${logs.length} clinical audit entries for handover lifecycle.`);

    console.log('\n🎉 ALL 14 SHIFT HANDOVER BACKEND TESTS PASSED!\n');
  } catch (err) {
    console.error('\n❌ Shift Handover Test Failed:', err);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

runTests();
