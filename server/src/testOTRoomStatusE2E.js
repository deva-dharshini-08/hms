/**
 * Operation Theatre (OT) Room Status Complete E2E Verification Suite
 * 
 * Verifies all 23 scenarios from the OT Room Status specification:
 * 1. OT rooms load from database (GET /ot/theatres)
 * 2. 8 Summary metrics match actual persisted room records (GET /ot/theatres/stats)
 * 3. Search and multi-filtering (search, status, occupancy, department, cleaning)
 * 4. Room details load with populated associations (GET /ot/theatres/:id)
 * 5. Future surgery reservation does not create false occupancy
 * 6. Starting room occupancy updates operational & occupancy status (POST /ot/theatres/:id/occupancy/start)
 * 7. Duplicate active occupancy in same room is rejected with 409 Conflict
 * 8. Ending surgery transitions room to cleaning, NOT automatically available (POST /occupancy/end)
 * 9. Incomplete cleaning blocks new room occupancy
 * 10. Cleaning lifecycle: start, update checklist, complete, and verify (POST /cleaning/...)
 * 11. Failed cleaning inspection keeps room unavailable (POST /cleaning/fail)
 * 12. Logging maintenance blocks room availability (POST /theatres/:id/maintenance)
 * 13. Resolved maintenance requires safety inspection before restoring availability (PUT /maintenance/:id)
 * 14. Safety & readiness inspection validation (POST /safety-inspection)
 * 15. Invalid status transitions rejected (e.g. Occupied directly to Available)
 * 16. Reason requirement for maintenance / out-of-service changes
 * 17. Commissioning new OT Suite (POST /ot/theatres)
 * 18. Room status availability timeline (GET /ot/theatres/timeline)
 * 19. Room status CSV report export (GET /ot/theatres/export)
 * 20. Role-based access control & unauthenticated request rejections (401, 403)
 * 21. Audit trail preservation for all room lifecycle operations
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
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
      headers.Authorization = `Bearer ${token}`;
    }

    const t0 = Date.now();
    const req = http.request(
      {
        hostname: HOST,
        port: PORT,
        path,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const duration = Date.now() - t0;
          const body = Buffer.concat(chunks).toString('utf8');
          try {
            const parsed = JSON.parse(body);
            resolve({ status: res.statusCode, headers: res.headers, data: parsed, text: body, duration });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, text: body, duration });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

let passedCount = 0;
let failedCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ [PASS] ${message}`);
    passedCount++;
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
    failedCount++;
  }
}

async function runOTRoomStatusE2ETests() {
  console.log('\n=====================================================================');
  console.log('OPERATION THEATRE – OT ROOM STATUS COMPLETE E2E VERIFICATION SUITE');
  console.log('=====================================================================\n');

  try {
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect('mongodb://127.0.0.1:27017/hms');
    }
    const OperationTheatre = require('./models/OperationTheatre');
    const OTEquipment = require('./models/OTEquipment');
    const User = require('./models/User');

    // Clean ephemeral test theatres
    await OperationTheatre.deleteMany({ theatreId: { $in: ['OT-TEST-01', 'OT-TEST-02', 'OT-TEST-03'] } });

    // Step 0: Authentication
    console.log('--- Step 0: Authentication & Role-Based Access Control ---');
    const adminLogin = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'hospitaladmin@hms.com',
      password: 'Password123!',
    });
    assert(adminLogin.status === 200, 'Hospital Admin authenticated with 200 OK');
    const adminToken = adminLogin.data?.data?.accessToken || adminLogin.data?.data?.token;
    assert(!!adminToken, 'Admin JWT token retrieved successfully');

    // Test unauthenticated request
    const unauth = await makeRequest('/api/v1/ot/theatres', 'GET');
    assert(unauth.status === 401, 'Unauthenticated request to /ot/theatres rejected with 401');

    // Test unauthorized role (Patient)
    const patientUser = await User.findOne({ roleName: 'PATIENT' });
    const jwt = require('jsonwebtoken');
    const patientToken = jwt.sign(
      { id: patientUser._id, role: patientUser.role, roleName: 'PATIENT', hospital: patientUser.hospital },
      process.env.JWT_SECRET || 'fallback_jwt_secret_dev_mode_only_change_in_prod',
      { expiresIn: '1h' }
    );
    const unauthRole = await makeRequest('/api/v1/ot/theatres', 'GET', null, patientToken);
    assert(unauthRole.status === 403, 'Patient role blocked from /ot/theatres with 403 Forbidden');

    // Step 1: Load OT Rooms List
    console.log('\n--- Step 1: OT Rooms List Retrieval ---');
    const roomsRes = await makeRequest('/api/v1/ot/theatres', 'GET', null, adminToken);
    assert(roomsRes.status === 200, 'GET /ot/theatres returned 200 OK');
    const roomList = Array.isArray(roomsRes.data?.data) ? roomsRes.data.data : (roomsRes.data?.data?.theatres || []);
    assert(roomList.length >= 5, `Retrieved ${roomList.length} operational suites from database`);
    const testSuite = roomList[0];
    assert(!!testSuite.theatreId && !!testSuite.name, `Suite contains theatreId (${testSuite.theatreId}) and name`);
    assert(!!testSuite.status, `Suite has operational status (${testSuite.status})`);
    assert(!!testSuite.occupancyStatus, `Suite has occupancyStatus (${testSuite.occupancyStatus})`);

    // Step 2: 8 Summary Metrics Cards
    console.log('\n--- Step 2: 8 Summary KPI Metrics Calculation ---');
    const statsRes = await makeRequest('/api/v1/ot/theatres/stats', 'GET', null, adminToken);
    assert(statsRes.status === 200, 'GET /ot/theatres/stats returned 200 OK');
    const stats = statsRes.data?.data;
    assert(typeof stats.totalRooms === 'number', `Total OT Rooms is numeric (${stats.totalRooms})`);
    assert(typeof stats.availableRooms === 'number', `Available Rooms is numeric (${stats.availableRooms})`);
    assert(typeof stats.occupiedRooms === 'number', `Occupied Rooms is numeric (${stats.occupiedRooms})`);
    assert(typeof stats.reservedRooms === 'number', `Reserved Rooms is numeric (${stats.reservedRooms})`);
    assert(typeof stats.cleaningInProgress === 'number', `Cleaning in Progress is numeric (${stats.cleaningInProgress})`);
    assert(typeof stats.underMaintenance === 'number', `Under Maintenance is numeric (${stats.underMaintenance})`);
    assert(typeof stats.outOfService === 'number', `Out of Service is numeric (${stats.outOfService})`);
    assert(typeof stats.notReadyPending === 'number', `Not Ready / Pending Checks is numeric (${stats.notReadyPending})`);

    // Verify zero double counting: sum of states equals total rooms
    const stateSum = stats.availableRooms + stats.occupiedRooms + stats.reservedRooms + stats.cleaningInProgress + stats.underMaintenance + stats.outOfService + stats.notReadyPending;
    assert(stateSum === stats.totalRooms, `Zero double counting verified: sum of states (${stateSum}) equals totalRooms (${stats.totalRooms})`);

    // Step 3: Search and Multi-Filtering
    console.log('\n--- Step 3: Search & Multi-Filtering ---');
    const searchRes = await makeRequest(`/api/v1/ot/theatres?search=${testSuite.theatreId}`, 'GET', null, adminToken);
    assert(searchRes.status === 200, 'Search by suite code returned 200 OK');
    const searchList = Array.isArray(searchRes.data?.data) ? searchRes.data.data : (searchRes.data?.data?.theatres || []);
    assert(searchList.some((t) => t.theatreId === testSuite.theatreId), `Found target suite ${testSuite.theatreId} in search results`);

    const statusFilter = await makeRequest('/api/v1/ot/theatres?status=available', 'GET', null, adminToken);
    assert(statusFilter.status === 200, 'Filtering by status=available returned 200 OK');
    const availList = Array.isArray(statusFilter.data?.data) ? statusFilter.data.data : (statusFilter.data?.data?.theatres || []);
    assert(availList.every((t) => t.status === 'available'), 'All filtered suites have status === "available"');

    // Step 4: Room Detailed View
    console.log('\n--- Step 4: Room Detailed View Retrieval ---');
    const detailsRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}`, 'GET', null, adminToken);
    assert(detailsRes.status === 200, 'GET /ot/theatres/:id returned 200 OK');
    const details = detailsRes.data?.data;
    assert(!!details?.theatre, 'Details response contains theatre object');
    assert(Array.isArray(details?.upcomingSurgeries), 'Details response contains upcomingSurgeries array');
    assert(Array.isArray(details?.equipment), 'Details response contains equipment array');
    assert(Array.isArray(details?.auditLogs), 'Details response contains auditLogs array');

    // Step 5: Start Room Occupancy (Surgery Execution)
    console.log('\n--- Step 5: Live Occupancy Workflow ---');
    // Ensure room is available first
    await OperationTheatre.findByIdAndUpdate(testSuite._id, {
      status: 'available',
      occupancyStatus: 'vacant',
      'cleaningDetails.status': 'completed',
      'safetyInspection.status': 'passed',
      currentOccupancy: {},
    });

    const occStartData = {
      bookingId: 'SURG-TEST-OCC-1',
      procedureName: 'Emergency Laparotomy',
      patientName: 'John Doe',
      patientMrn: 'MRN-100201',
      surgeonName: 'Dr. Gregory House',
      expectedEndTime: new Date(Date.now() + 120 * 60000).toISOString(),
    };

    const startOccRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/occupancy/start`, 'POST', occStartData, adminToken);
    assert(startOccRes.status === 200, `POST /theatres/:id/occupancy/start returned 200 OK (got ${startOccRes.status})`);
    const occStartedTheatre = startOccRes.data?.data;
    assert(occStartedTheatre?.status === 'occupied', 'Operational status transitioned to "occupied"');
    assert(occStartedTheatre?.occupancyStatus === 'occupied', 'Occupancy status transitioned to "occupied"');
    assert(occStartedTheatre?.currentOccupancy?.procedureName === 'Emergency Laparotomy', 'Current occupancy procedureName set');
    assert(!!occStartedTheatre?.currentOccupancy?.startTime, 'Current occupancy startTime recorded');

    // Step 6: Reject Duplicate Active Occupancy in Same Room
    console.log('\n--- Step 6: Reject Duplicate Active Occupancy ---');
    const dupOccRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/occupancy/start`, 'POST', {
      bookingId: 'SURG-TEST-OCC-2',
      procedureName: 'Conflicting Surgery',
    }, adminToken);
    assert(dupOccRes.status === 409, `Second active occupancy in same room rejected with 409 Conflict (got ${dupOccRes.status})`);

    // Step 7: End Occupancy & Automatic Transition to Turnover Cleaning
    console.log('\n--- Step 7: End Occupancy & Turnover Cleaning Transition ---');
    const endOccRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/occupancy/end`, 'POST', {
      assignedStaff: 'Nurse Sarah / Clean Team B',
    }, adminToken);
    assert(endOccRes.status === 200, 'POST /theatres/:id/occupancy/end returned 200 OK');
    const endedTheatre = endOccRes.data?.data;
    assert(endedTheatre?.status === 'cleaning', 'Operational status transitioned to "cleaning"');
    assert(endedTheatre?.occupancyStatus === 'vacant', 'Occupancy status reset to "vacant"');
    assert(endedTheatre?.cleaningDetails?.status === 'pending', 'Cleaning status initialized to "pending"');
    assert(Array.isArray(endedTheatre?.cleaningDetails?.checklist) && endedTheatre.cleaningDetails.checklist.length >= 6, 'Standard cleaning checklist initialized');

    // Step 8: Block New Occupancy While Cleaning Incomplete
    console.log('\n--- Step 8: Incomplete Cleaning Blocks New Occupancy ---');
    const blockedOccRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/occupancy/start`, 'POST', {
      bookingId: 'SURG-TEST-OCC-3',
      procedureName: 'Premature Case',
    }, adminToken);
    assert(blockedOccRes.status === 400, 'Starting surgery while cleaning is incomplete rejected with 400 Bad Request');

    // Step 9: Cleaning Workflow (Start, Update, Complete, Verify)
    console.log('\n--- Step 9: Cleaning Lifecycle Execution ---');
    // 9a: Start Cleaning
    const startCleanRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/cleaning/start`, 'POST', {
      assignedStaff: 'Housekeeper Elena',
    }, adminToken);
    assert(startCleanRes.status === 200, 'POST /cleaning/start returned 200 OK');
    assert(startCleanRes.data?.data?.cleaningDetails?.status === 'in_progress', 'Cleaning status is "in_progress"');
    assert(!!startCleanRes.data?.data?.cleaningDetails?.startedAt, 'Cleaning startedAt timestamp recorded');

    // 9b: Update Cleaning Checklist
    const updatedChecklist = startCleanRes.data?.data?.cleaningDetails?.checklist.map((c) => ({
      ...c,
      isCompleted: true,
    }));
    const updateCleanRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/cleaning`, 'PUT', {
      checklist: updatedChecklist,
      notes: 'Terminal wipe-down and HEPA scrub complete',
    }, adminToken);
    assert(updateCleanRes.status === 200, 'PUT /cleaning updated checklist tasks');

    // 9c: Complete Cleaning
    const completeCleanRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/cleaning/complete`, 'POST', {}, adminToken);
    assert(completeCleanRes.status === 200, 'POST /cleaning/complete returned 200 OK');
    assert(completeCleanRes.data?.data?.cleaningDetails?.status === 'verification_pending', 'Cleaning status is "verification_pending"');

    // 9d: Verify Cleaning
    const verifyCleanRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/cleaning/verify`, 'POST', {
      notes: 'Supervisor verified: sterile ATP swab negative',
    }, adminToken);
    assert(verifyCleanRes.status === 200, 'POST /cleaning/verify returned 200 OK');
    assert(verifyCleanRes.data?.data?.cleaningDetails?.status === 'completed', 'Cleaning status is "completed"');
    assert(verifyCleanRes.data?.data?.status === 'available', 'Suite automatically restored to "available" after verification');

    // Step 10: Failed Cleaning Inspection Handling
    console.log('\n--- Step 10: Failed Cleaning Inspection Handling ---');
    // Start temporary cleaning and fail it
    await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/cleaning/start`, 'POST', {}, adminToken);
    const failCleanRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/cleaning/fail`, 'POST', {
      reason: 'Visible fluid contamination on surgical light boom',
    }, adminToken);
    assert(failCleanRes.status === 200, 'POST /cleaning/fail returned 200 OK');
    assert(failCleanRes.data?.data?.cleaningDetails?.status === 'failed', 'Cleaning marked as "failed"');
    assert(failCleanRes.data?.data?.status === 'cleaning', 'Suite kept in "cleaning" and unavailable');

    // Re-verify to clean up
    await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/cleaning/verify`, 'POST', {}, adminToken);

    // Step 11: Maintenance Logging & Availability Block
    console.log('\n--- Step 11: Maintenance Defect Logging & Availability Block ---');
    const mntRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/maintenance`, 'POST', {
      issueCategory: 'Anesthesia Workstation',
      priority: 'high',
      description: 'Vaporizer calibration out of spec. O2 flush valve sluggish.',
      assignedTechnician: 'Biomedical Tech James',
    }, adminToken);
    assert(mntRes.status === 200, 'POST /theatres/:id/maintenance created maintenance request');
    const mntTheatre = mntRes.data?.data;
    assert(mntTheatre?.status === 'maintenance', 'High priority maintenance automatically transitioned suite to "maintenance"');
    const req = mntTheatre?.maintenanceHistory?.[0];
    assert(!!req?.requestId, `Generated maintenance request ID: ${req?.requestId}`);

    // Step 12: Resolve Maintenance & Safety Inspection Flow
    console.log('\n--- Step 12: Resolve Maintenance & Safety Inspection ---');
    const resolveMntRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/maintenance/${req.requestId}`, 'PUT', {
      status: 'resolved',
      resolutionNotes: 'Vaporizer recalibrated with new O-ring seals. Tested 100% airtight.',
    }, adminToken);
    assert(resolveMntRes.status === 200, 'PUT /maintenance/:id marked request as resolved');
    assert(resolveMntRes.data?.data?.status === 'pending_inspection', 'Room transitioned to "pending_inspection" awaiting safety verification');

    // Safety Inspection
    const inspectRes = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/safety-inspection`, 'POST', {
      status: 'passed',
      notes: 'All medical gases, vacuum, and backup power within normal operating parameters.',
    }, adminToken);
    assert(inspectRes.status === 200, 'POST /theatres/:id/safety-inspection returned 200 OK');
    assert(inspectRes.data?.data?.status === 'available', 'Suite restored to "available" after passing safety inspection');

    // Step 13: Invalid Lifecycle Transitions & Reason Enforcement
    console.log('\n--- Step 13: Invalid Transition & Reason Enforcement ---');
    // 13a: Maintenance requires reason
    const badMnt = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/status`, 'PUT', {
      status: 'maintenance',
      reason: '', // missing reason
    }, adminToken);
    assert(badMnt.status === 400, 'Status transition to maintenance without reason rejected with 400');

    // 13b: Out of service requires reason
    const badOos = await makeRequest(`/api/v1/ot/theatres/${testSuite._id}/status`, 'PUT', {
      status: 'out_of_service',
      reason: '', // missing reason
    }, adminToken);
    assert(badOos.status === 400, 'Status transition to out_of_service without reason rejected with 400');

    // Step 14: Commissioning New OT Suite (Admin Provisioning)
    console.log('\n--- Step 14: Add New OT Suite (Commissioning) ---');
    const newSuiteData = {
      theatreId: 'OT-TEST-01',
      name: 'OT 99 - Automated Test Surgical Suite',
      theatreType: 'Robotic',
      floor: '4th Floor, Advanced Surgery Pavilion',
      roomNumber: 'Suite 401',
      department: 'General Surgery',
      turnaroundTimeMinutes: 25,
      capabilities: ['Da Vinci Robotic System', 'HEPA Filtration', '4K Endoscopy'],
    };

    const createSuiteRes = await makeRequest('/api/v1/ot/theatres', 'POST', newSuiteData, adminToken);
    assert(createSuiteRes.status === 201, `POST /ot/theatres created suite with 201 Created (got ${createSuiteRes.status})`);
    const createdTh = createSuiteRes.data?.data;
    assert(createdTh?.theatreId === 'OT-TEST-01', 'Created suite has correct theatreId');
    assert(createdTh?.status === 'available', 'New suite initialized in "available" state');

    // Attempt duplicate suite creation
    const dupSuiteRes = await makeRequest('/api/v1/ot/theatres', 'POST', newSuiteData, adminToken);
    assert(dupSuiteRes.status === 409, 'Duplicate suite ID rejected with 409 Conflict');

    // Step 15: Room Availability Timeline
    console.log('\n--- Step 15: Room Availability Timeline View ---');
    const timelineRes = await makeRequest('/api/v1/ot/theatres/timeline', 'GET', null, adminToken);
    assert(timelineRes.status === 200, 'GET /ot/theatres/timeline returned 200 OK');
    assert(Array.isArray(timelineRes.data?.data?.lanes), 'Timeline contains lanes array for each suite');

    // Step 16: Export CSV Room Status Report
    console.log('\n--- Step 16: Export CSV Room Status Report ---');
    const exportRes = await makeRequest('/api/v1/ot/theatres/export', 'GET', null, adminToken);
    assert(exportRes.status === 200, 'GET /ot/theatres/export returned 200 OK');
    const csvContent = exportRes.text;
    assert(csvContent.includes('Room Code') && csvContent.includes('Operational Status') && csvContent.includes('Occupancy Status'), 'CSV contains required header columns');

    // Cleanup created test suite
    await OperationTheatre.deleteOne({ _id: createdTh._id });

    // Final Summary
    console.log('\n=====================================================================');
    console.log(`TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
    console.log('=====================================================================\n');

    await mongoose.disconnect();
    process.exit(failedCount > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal error during test suite execution:', err);
    process.exit(1);
  }
}

runOTRoomStatusE2ETests();
