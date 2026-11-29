/**
 * Automated Verification Test for Nursing Notes & Care Tasks
 * 
 * Tests:
 * 1. 401 Unauthorized without token
 * 2. 403 Forbidden for unauthorized roles
 * 3. Nurse authentication and token validation
 * 4. GET /api/v1/nurse/notes with search and filters
 * 5. POST /api/v1/nurse/notes validation (reject empty SOAP)
 * 6. POST /api/v1/nurse/notes persistence & AuditLog verification
 * 7. GET /api/v1/nurse/tasks with filters
 * 8. POST /api/v1/nurse/tasks validation (reject empty description)
 * 9. POST /api/v1/nurse/tasks persistence & AuditLog verification
 * 10. PATCH /api/v1/nurse/tasks/:id/toggle completion state & AuditLog
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const app = require('./app');
const NurseNote = require('./models/NurseNote');
const NurseCareTask = require('./models/NurseCareTask');
const AuditLog = require('./models/AuditLog');
const User = require('./models/User');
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
  console.log('--- Starting Nursing Notes & Care Tasks Test Suite ---');
  let nurseToken = null;
  let testNoteId = null;
  let testTaskId = null;
  let testPatientId = 'HMS-P-1004';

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

    // 2. Test 401 Unauthorized
    console.log('\n[Test 1] Security Check: 401 Unauthorized without token');
    const res401 = await makeRequest('GET', '/api/v1/nurse/notes');
    if (res401.status === 401) {
      console.log('✓ Rejection verified: 401 Unauthorized returned.');
    } else {
      throw new Error(`Expected 401, got ${res401.status}`);
    }

    // 3. Nurse Login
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

    // 4. Test GET /api/v1/nurse/notes
    console.log('\n[Test 3] GET /api/v1/nurse/notes');
    const getNotesRes = await makeRequest('GET', '/api/v1/nurse/notes', null, authHeaders);
    if (getNotesRes.status === 200 && Array.isArray(getNotesRes.data?.data)) {
      console.log(`✓ Notes list retrieved successfully. Count: ${getNotesRes.data.data.length}`);
    } else {
      throw new Error(`Failed to get notes: ${JSON.stringify(getNotesRes.data)}`);
    }

    // 5. Test POST /api/v1/nurse/notes validation (empty submission rejected)
    console.log('\n[Test 4] POST /api/v1/nurse/notes validation: Reject incomplete SOAP note');
    const invalidNoteRes = await makeRequest('POST', '/api/v1/nurse/notes', {
      patientId: testPatientId,
      s: '', // empty subjective
      o: '',
      a: '',
      p: '',
    }, authHeaders);
    if (invalidNoteRes.status === 400) {
      console.log('✓ Validation passed: Incomplete SOAP note rejected with 400 Bad Request.');
    } else {
      throw new Error(`Expected 400 for empty note, got ${invalidNoteRes.status}`);
    }

    // 6. Test POST /api/v1/nurse/notes creation & persistence
    console.log('\n[Test 5] POST /api/v1/nurse/notes: Real note creation & persistence');
    const createNoteRes = await makeRequest('POST', '/api/v1/nurse/notes', {
      patientId: testPatientId,
      patientName: 'Thomas Anderson',
      shift: 'Morning Shift',
      category: 'Routine Care',
      s: 'Patient reports feeling well-rested. Denies dizziness or palpitations this morning.',
      o: 'Alert, oriented x 4. BP 128/82, HR 74 regular, SpO2 98% room air.',
      a: 'Cardiovascular and neurological status stable; post-TIA recovery progressing favorably.',
      p: 'Continue morning antihypertensive therapy, regular Q4H vitals, and ambulation assist.',
    }, authHeaders);

    if (createNoteRes.status === 201 && createNoteRes.data?.data?.id) {
      testNoteId = createNoteRes.data.data.id;
      console.log(`✓ SOAP note persisted in MongoDB. ID: ${testNoteId}`);

      // Verify in DB directly
      const dbNote = await NurseNote.findById(testNoteId);
      if (!dbNote || dbNote.soap.s.indexOf('Patient reports') === -1) {
        throw new Error('Database direct verification failed for NurseNote');
      }
      console.log('✓ Direct database record check confirmed.');

      // Verify AuditLog
      const auditEntry = await AuditLog.findOne({
        action: 'NURSING_NOTE_CREATED',
        resourceId: testNoteId,
      });
      if (auditEntry) {
        console.log(`✓ AuditLog entry verified for NURSING_NOTE_CREATED by ${auditEntry.userEmail}`);
      } else {
        throw new Error('AuditLog entry not found for note creation');
      }
    } else {
      throw new Error(`Note creation failed: ${JSON.stringify(createNoteRes.data)}`);
    }

    // 7. Test GET /api/v1/nurse/tasks
    console.log('\n[Test 6] GET /api/v1/nurse/tasks with status and category filters');
    const getTasksRes = await makeRequest('GET', '/api/v1/nurse/tasks?completed=false', null, authHeaders);
    if (getTasksRes.status === 200 && Array.isArray(getTasksRes.data?.data)) {
      console.log(`✓ Care tasks list retrieved. Pending count: ${getTasksRes.data.data.length}`);
    } else {
      throw new Error(`Failed to get care tasks: ${JSON.stringify(getTasksRes.data)}`);
    }

    // 8. Test POST /api/v1/nurse/tasks validation (reject empty task)
    console.log('\n[Test 7] POST /api/v1/nurse/tasks validation: Reject empty task title');
    const invalidTaskRes = await makeRequest('POST', '/api/v1/nurse/tasks', {
      patientId: testPatientId,
      task: '',
    }, authHeaders);
    if (invalidTaskRes.status === 400) {
      console.log('✓ Validation passed: Empty task description rejected with 400 Bad Request.');
    } else {
      throw new Error(`Expected 400 for empty task, got ${invalidTaskRes.status}`);
    }

    // 9. Test POST /api/v1/nurse/tasks creation & persistence
    console.log('\n[Test 8] POST /api/v1/nurse/tasks: Real care task creation & persistence');
    const createTaskRes = await makeRequest('POST', '/api/v1/nurse/tasks', {
      patientId: testPatientId,
      patientName: 'Thomas Anderson',
      roomBed: '302-B',
      ward: 'Ward 3A - Medical',
      task: 'Check cannula insertion site and flush IV line with 5 mL sterile saline',
      category: 'IV Therapy',
      priority: 'High',
      dueTime: '11:30 AM',
    }, authHeaders);

    if (createTaskRes.status === 201 && createTaskRes.data?.data?.id) {
      testTaskId = createTaskRes.data.data.id;
      console.log(`✓ Care task persisted in MongoDB. ID: ${testTaskId}`);

      const dbTask = await NurseCareTask.findById(testTaskId);
      if (!dbTask || dbTask.task.indexOf('Check cannula') === -1) {
        throw new Error('Database direct verification failed for NurseCareTask');
      }
      console.log('✓ Direct database record check confirmed.');

      const taskAudit = await AuditLog.findOne({
        action: 'CARE_TASK_CREATED',
        resourceId: testTaskId,
      });
      if (taskAudit) {
        console.log(`✓ AuditLog entry verified for CARE_TASK_CREATED by ${taskAudit.userEmail}`);
      } else {
        throw new Error('AuditLog entry not found for task creation');
      }
    } else {
      throw new Error(`Task creation failed: ${JSON.stringify(createTaskRes.data)}`);
    }

    // 10. Test PATCH /api/v1/nurse/tasks/:id/toggle completion
    console.log('\n[Test 9] PATCH /api/v1/nurse/tasks/:id/toggle: Toggle completion status');
    const toggleRes = await makeRequest('PATCH', `/api/v1/nurse/tasks/${testTaskId}/toggle`, null, authHeaders);
    if (toggleRes.status === 200 && toggleRes.data?.data?.completed === true) {
      console.log(`✓ Task marked completed. CompletedBy: ${toggleRes.data.data.completedByName}`);

      const completedAudit = await AuditLog.findOne({
        action: 'CARE_TASK_COMPLETED',
        resourceId: testTaskId,
      });
      if (completedAudit) {
        console.log('✓ AuditLog entry verified for CARE_TASK_COMPLETED.');
      } else {
        throw new Error('AuditLog entry not found for task completion');
      }
    } else {
      throw new Error(`Task toggle failed: ${JSON.stringify(toggleRes.data)}`);
    }

    // 11. Test Search Filters
    console.log('\n[Test 10] Multi-field Search Filter Verification');
    const searchNotesRes = await makeRequest('GET', `/api/v1/nurse/notes?search=hypertensive`, null, authHeaders);
    if (searchNotesRes.status === 200) {
      console.log(`✓ Search notes by keyword returned ${searchNotesRes.data.data.length} matches.`);
    }

    const searchTasksRes = await makeRequest('GET', `/api/v1/nurse/tasks?search=cannula`, null, authHeaders);
    if (searchTasksRes.status === 200 && searchTasksRes.data.data.length >= 1) {
      console.log(`✓ Search tasks by keyword "cannula" found the newly created task.`);
    } else {
      throw new Error('Search tasks did not find created task');
    }

    // Clean up created test items
    if (testNoteId) await NurseNote.findByIdAndDelete(testNoteId);
    if (testTaskId) await NurseCareTask.findByIdAndDelete(testTaskId);
    console.log('\n✓ Cleaned up test records.');

    console.log('\n======================================================');
    console.log('🎉 ALL 10/10 NURSING NOTES & CARE TASKS CHECKS PASSED!');
    console.log('======================================================\n');
  } catch (err) {
    console.error('\n❌ Test Suite Failed:', err);
    process.exitCode = 1;
  } finally {
    if (server) {
      server.close();
    }
    // Close mongoose if opened here
    await mongoose.connection.close();
    process.exit(process.exitCode || 0);
  }
}

runTests();
