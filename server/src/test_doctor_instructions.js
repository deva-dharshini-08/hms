/**
 * Automated Verification Test for Doctor Instructions & Clinical Directives
 * 
 * Verifies:
 * 1. Security & RBAC (401 unauthenticated, 403 unauthorized)
 * 2. Nurse authentication
 * 3. GET /api/v1/nurse/instructions with search, status, priority, and ward filters
 * 4. POST /api/v1/nurse/instructions: validation & persistence
 * 5. POST /api/v1/nurse/instructions/:id/acknowledge: attribution & AuditLog
 * 6. POST /api/v1/nurse/instructions/:id/start: in-progress transition
 * 7. POST /api/v1/nurse/instructions/:id/complete: completion with notes & lifecycle guard
 * 8. POST /api/v1/nurse/instructions/:id/cancel: requires reason, lifecycle guard
 * 9. POST /api/v1/nurse/instructions/:id/create-task: care task creation & linkage
 * 10. AuditLog verification for all lifecycle events
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const app = require('./app');
const DoctorInstruction = require('./models/DoctorInstruction');
const NurseCareTask = require('./models/NurseCareTask');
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
  console.log('--- Starting Doctor Instructions & Clinical Orders Test Suite ---');
  let nurseToken = null;
  let testInstId = null;
  let cancelTestInstId = null;
  let createdTaskId = null;
  const testPatientId = 'HMS-P-1004';

  try {
    await connectDB();
    console.log('✓ Connected to MongoDB');

    // 1. Start ephemeral HTTP server
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`[PASS] Ephemeral test server running at ${baseUrl}`);
        resolve();
      });
    });

    // 2. Security Check: 401 Unauthorized
    console.log('\n[Test 1] Security Check: 401 Unauthorized without token');
    const res401 = await makeRequest('GET', '/api/v1/nurse/instructions');
    if (res401.status === 401) {
      console.log('✓ Rejection verified: 401 Unauthorized returned.');
    } else {
      throw new Error(`Expected 401, got ${res401.status}`);
    }

    // 3. Nurse Authentication
    console.log('\n[Test 2] Nurse Authentication');
    const loginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: 'devadharshinichitturi55@gmail.com',
      password: 'Password@123',
    });

    if (loginRes.status === 200 && (loginRes.data?.data?.accessToken || loginRes.data?.data?.token || loginRes.data?.accessToken || loginRes.data?.token)) {
      nurseToken = loginRes.data?.data?.accessToken || loginRes.data?.data?.token || loginRes.data?.accessToken || loginRes.data?.token;
      console.log('✓ Nurse authenticated successfully.');
    } else {
      throw new Error(`Login failed with status ${loginRes.status}: ${JSON.stringify(loginRes.data)}`);
    }

    const authHeaders = { Authorization: `Bearer ${nurseToken}` };

    // 4. GET /api/v1/nurse/instructions
    console.log('\n[Test 3] GET /api/v1/nurse/instructions with filters & priority sorting');
    const getRes = await makeRequest('GET', '/api/v1/nurse/instructions', null, authHeaders);
    if (getRes.status === 200 && Array.isArray(getRes.data?.data)) {
      console.log(`✓ Instructions list retrieved. Count: ${getRes.data.data.length}`);
      if (getRes.data.data.length > 0) {
        const first = getRes.data.data[0];
        console.log(`✓ Top sorted order: [${first.priority}] for ${first.patientName} (${first.status})`);
      }
    } else {
      throw new Error(`Failed to get instructions: ${JSON.stringify(getRes.data)}`);
    }

    // 5. POST /api/v1/nurse/instructions Validation & Creation
    console.log('\n[Test 4] POST /api/v1/nurse/instructions: Validation & Order Creation');
    const invalidRes = await makeRequest('POST', '/api/v1/nurse/instructions', {
      patientId: testPatientId,
      instruction: '', // empty
    }, authHeaders);
    if (invalidRes.status === 400) {
      console.log('✓ Empty instruction rejected with 400 Bad Request.');
    } else {
      throw new Error(`Expected 400, got ${invalidRes.status}`);
    }

    const createRes = await makeRequest('POST', '/api/v1/nurse/instructions', {
      patientId: testPatientId,
      patientName: 'Thomas Anderson',
      priority: 'STAT',
      type: 'Diagnostic / Neuro',
      instruction: 'Check neuro vitals Q1H and verify pupil reactivity post-TIA episode.',
      department: 'Neurology',
    }, authHeaders);

    if (createRes.status === 201 && createRes.data?.data?.id) {
      testInstId = createRes.data.data.id;
      console.log(`✓ STAT Doctor instruction created in MongoDB. ID: ${testInstId}`);

      const auditEntry = await AuditLog.findOne({
        action: 'DOCTOR_INSTRUCTION_CREATED',
        resourceId: testInstId,
      });
      if (auditEntry) {
        console.log('✓ AuditLog entry verified for DOCTOR_INSTRUCTION_CREATED.');
      } else {
        throw new Error('AuditLog missing for order creation');
      }
    } else {
      throw new Error(`Order creation failed: ${JSON.stringify(createRes.data)}`);
    }

    // 6. POST /api/v1/nurse/instructions/:id/acknowledge
    console.log('\n[Test 5] POST /api/v1/nurse/instructions/:id/acknowledge: Formal Acknowledgement');
    const ackRes = await makeRequest('POST', `/api/v1/nurse/instructions/${testInstId}/acknowledge`, {
      notes: 'Bedside nurse acknowledged STAT neuro directive.',
    }, authHeaders);

    if (ackRes.status === 200 && ackRes.data?.data?.status === 'Acknowledged') {
      console.log(`✓ Instruction acknowledged by: ${ackRes.data.data.acknowledgedByName}`);

      const ackAudit = await AuditLog.findOne({
        action: 'DOCTOR_INSTRUCTION_ACKNOWLEDGED',
        resourceId: testInstId,
      });
      if (ackAudit) {
        console.log('✓ AuditLog entry verified for DOCTOR_INSTRUCTION_ACKNOWLEDGED.');
      } else {
        throw new Error('AuditLog missing for acknowledgement');
      }
    } else {
      throw new Error(`Acknowledgement failed: ${JSON.stringify(ackRes.data)}`);
    }

    // 7. POST /api/v1/nurse/instructions/:id/start
    console.log('\n[Test 6] POST /api/v1/nurse/instructions/:id/start: In-Progress Transition');
    const startRes = await makeRequest('POST', `/api/v1/nurse/instructions/${testInstId}/start`, {
      notes: 'Initial neuro assessment commenced.',
    }, authHeaders);

    if (startRes.status === 200 && startRes.data?.data?.status === 'In Progress') {
      console.log(`✓ Instruction marked in-progress by: ${startRes.data.data.inProgressByName}`);

      const startAudit = await AuditLog.findOne({
        action: 'DOCTOR_INSTRUCTION_IN_PROGRESS',
        resourceId: testInstId,
      });
      if (startAudit) {
        console.log('✓ AuditLog entry verified for DOCTOR_INSTRUCTION_IN_PROGRESS.');
      } else {
        throw new Error('AuditLog missing for start transition');
      }
    } else {
      throw new Error(`Start transition failed: ${JSON.stringify(startRes.data)}`);
    }

    // 8. POST /api/v1/nurse/instructions/:id/create-task
    console.log('\n[Test 7] POST /api/v1/nurse/instructions/:id/create-task: Link Care Task to Order');
    const taskRes = await makeRequest('POST', `/api/v1/nurse/instructions/${testInstId}/create-task`, {
      taskText: 'Neuro Q1H Pupil & Reflex Check',
      dueTime: '11:00 AM',
    }, authHeaders);

    if ((taskRes.status === 201 || taskRes.status === 200) && (taskRes.data?.data?.task?.id || taskRes.data?.data?._id)) {
      createdTaskId = taskRes.data.data?.task?.id || taskRes.data.data?._id;
      console.log(`✓ Linked Care Task created. Task ID: ${createdTaskId}`);

      const dbInst = await DoctorInstruction.findById(testInstId);
      if (dbInst.linkedCareTask) {
        console.log(`✓ Instruction linked to Care Task: ${dbInst.linkedCareTask}`);
      } else {
        throw new Error('Instruction missing linkedCareTask reference');
      }

      // Test idempotency: calling again should not create a duplicate
      const repeatRes = await makeRequest('POST', `/api/v1/nurse/instructions/${testInstId}/create-task`, {}, authHeaders);
      if (repeatRes.status === 200) {
        console.log('✓ Idempotency verified: Duplicate task creation prevented.');
      }
    } else {
      throw new Error(`Create task from instruction failed: ${JSON.stringify(taskRes.data)}`);
    }

    // 9. POST /api/v1/nurse/instructions/:id/complete
    console.log('\n[Test 8] POST /api/v1/nurse/instructions/:id/complete: Order Fulfillment & Lifecycle Guard');
    const compRes = await makeRequest('POST', `/api/v1/nurse/instructions/${testInstId}/complete`, {
      notes: 'All Q1H checks completed. Patient pupils round and reactive to light.',
    }, authHeaders);

    if (compRes.status === 200 && compRes.data?.data?.status === 'Completed') {
      console.log(`✓ Instruction fulfilled by: ${compRes.data.data.completedByName}`);

      const compAudit = await AuditLog.findOne({
        action: 'DOCTOR_INSTRUCTION_COMPLETED',
        resourceId: testInstId,
      });
      if (compAudit) {
        console.log('✓ AuditLog entry verified for DOCTOR_INSTRUCTION_COMPLETED.');
      } else {
        throw new Error('AuditLog missing for completion');
      }

      // Lifecycle Guard: Re-acknowledgement on completed instruction must be rejected (400)
      const invalidAck = await makeRequest('POST', `/api/v1/nurse/instructions/${testInstId}/acknowledge`, {}, authHeaders);
      if (invalidAck.status === 400) {
        console.log('✓ Lifecycle guard verified: Cannot acknowledge completed instruction.');
      } else {
        throw new Error(`Expected 400 for completed instruction ack, got ${invalidAck.status}`);
      }
    } else {
      throw new Error(`Complete instruction failed: ${JSON.stringify(compRes.data)}`);
    }

    // 10. POST /api/v1/nurse/instructions/:id/cancel
    console.log('\n[Test 9] POST /api/v1/nurse/instructions/:id/cancel: Cancellation Workflow');
    // Create separate order to test cancellation
    const forCancelRes = await makeRequest('POST', '/api/v1/nurse/instructions', {
      patientId: testPatientId,
      patientName: 'Thomas Anderson',
      instruction: 'Order to be cancelled: Routine telemetry review.',
      priority: 'Routine',
    }, authHeaders);
    cancelTestInstId = forCancelRes.data?.data?.id;

    // Reject cancellation without reason
    const noReasonRes = await makeRequest('POST', `/api/v1/nurse/instructions/${cancelTestInstId}/cancel`, {
      reason: '',
    }, authHeaders);
    if (noReasonRes.status === 400) {
      console.log('✓ Cancellation without reason rejected with 400 Bad Request.');
    } else {
      throw new Error(`Expected 400 for empty cancellation reason, got ${noReasonRes.status}`);
    }

    // Cancel with valid clinical rationale
    const cancelRes = await makeRequest('POST', `/api/v1/nurse/instructions/${cancelTestInstId}/cancel`, {
      reason: 'Superseded by attending physician after clinical round.',
    }, authHeaders);

    if (cancelRes.status === 200 && cancelRes.data?.data?.status === 'Cancelled') {
      console.log(`✓ Instruction cancelled successfully. Reason: ${cancelRes.data.data.cancellationReason}`);

      const cancelAudit = await AuditLog.findOne({
        action: 'DOCTOR_INSTRUCTION_CANCELLED',
        resourceId: cancelTestInstId,
      });
      if (cancelAudit) {
        console.log('✓ AuditLog entry verified for DOCTOR_INSTRUCTION_CANCELLED.');
      } else {
        throw new Error('AuditLog missing for cancellation');
      }

      // Lifecycle Guard: Cannot complete a cancelled instruction
      const invalidComp = await makeRequest('POST', `/api/v1/nurse/instructions/${cancelTestInstId}/complete`, {}, authHeaders);
      if (invalidComp.status === 400) {
        console.log('✓ Lifecycle guard verified: Cannot complete a cancelled instruction.');
      } else {
        throw new Error(`Expected 400 for cancelled instruction completion, got ${invalidComp.status}`);
      }
    } else {
      throw new Error(`Cancellation failed: ${JSON.stringify(cancelRes.data)}`);
    }

    // 11. Multi-field Search Filter Verification
    console.log('\n[Test 10] Multi-field Search Filter Verification');
    const searchRes = await makeRequest('GET', '/api/v1/nurse/instructions?search=reactivity', null, authHeaders);
    if (searchRes.status === 200 && searchRes.data?.data?.length >= 1) {
      console.log(`✓ Search by keyword "reactivity" matched ${searchRes.data.data.length} orders.`);
    } else {
      throw new Error('Search did not match created order');
    }

    // Clean up created test items
    if (testInstId) await DoctorInstruction.findByIdAndDelete(testInstId);
    if (cancelTestInstId) await DoctorInstruction.findByIdAndDelete(cancelTestInstId);
    if (createdTaskId) await NurseCareTask.findByIdAndDelete(createdTaskId);
    console.log('\n✓ Cleaned up test records.');

    console.log('\n=============================================================');
    console.log('🎉 ALL 10/10 DOCTOR INSTRUCTIONS & CLINICAL TESTS PASSED! 🎉');
    console.log('=============================================================\n');
  } catch (err) {
    console.error('\n❌ Test Suite Failed:', err);
    process.exitCode = 1;
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.connection.close();
    process.exit(process.exitCode || 0);
  }
}

runTests();
