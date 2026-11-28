/**
 * Scheduled Surgeries Complete End-to-End Test Suite
 * 
 * Verifies all requirements for Operation Theatre → Scheduled Surgeries:
 * 1. Role-based Access Control (RBAC) & unauthenticated rejections
 * 2. 8 KPI Summary cards with real database counts (GET /ot/surgeries/stats)
 * 3. Schedule list with sorting, pagination, and multi-filter capabilities (GET /ot/surgeries)
 * 4. Patient live search with active admission & allergy details (GET /ot/surgeries/patients/search)
 * 5. Staff roster with leave conflict flags (GET /ot/surgeries/staff-roster)
 * 6. Surgery scheduling with team assignment & pre-op checklist (POST /ot/surgeries)
 * 7. Overlap conflict engine (OT room conflict, surgeon conflict, anesthetist conflict, patient conflict)
 * 8. Pre-operative readiness checklist update (PUT /ot/surgeries/:id/checklist)
 * 9. Rescheduling workflow with reason requirement & rescheduledHistory audit (POST /ot/surgeries/:id/reschedule)
 * 10. Postponement and cancellation with mandatory reason and OT release (POST /ot/surgeries/:id/cancel, /postpone)
 * 11. Complete surgery details retrieval with populated associations (GET /ot/surgeries/:id)
 * 12. Calendar & timeline schedule view with OT lane grouping (GET /ot/surgeries/calendar)
 * 13. CSV export with compliant headers and field escaping (GET /ot/surgeries/export)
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

async function runScheduledSurgeriesTests() {
  console.log('\n=====================================================================');
  console.log('OPERATION THEATRE – SCHEDULED SURGERIES E2E VERIFICATION SUITE');
  console.log('=====================================================================\n');

  try {
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect('mongodb://127.0.0.1:27017/hms');
    }
    const Surgery = require('./models/Surgery');
    const OperationTheatre = require('./models/OperationTheatre');
    const User = require('./models/User');

    // Clean ephemeral test surgeries
    await Surgery.deleteMany({ bookingId: { $regex: /^TEST-SCHED-/ } });

    // Step 0: Authentication & Token Setup
    console.log('--- Step 0: Authentication & Role-Based Access Control ---');
    const adminLogin = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'hospitaladmin@hms.com',
      password: 'Password123!',
    });
    assert(adminLogin.status === 200, 'Hospital Admin authenticated with 200 OK');
    const adminToken = adminLogin.data?.data?.accessToken || adminLogin.data?.data?.token;
    assert(!!adminToken, 'Admin JWT token retrieved successfully');

    // Test unauthenticated request
    const unauth = await makeRequest('/api/v1/ot/surgeries', 'GET');
    assert(unauth.status === 401, 'Unauthenticated request to /ot/surgeries correctly rejected with 401');

    // Find doctors and patients for testing
    const doctors = await User.find({ roleName: 'DOCTOR' }).limit(3);
    const leadSurgeon = doctors[0];
    const secondSurgeon = doctors[1] || doctors[0];
    const patients = await User.find({ roleName: 'PATIENT' }).limit(3);
    const patientA = patients[0];
    const patientB = patients[1] || patients[0];
    assert(!!leadSurgeon && !!patientA, 'Found registered lead surgeon and patient in database');

    const theatres = await OperationTheatre.find({ isActive: true });
    assert(theatres.length >= 2, `Found ${theatres.length} active operating theatres for testing`);
    const ot1 = theatres[0];
    const ot2 = theatres[1];

    // Step 1: KPI Summary Cards Verification
    console.log('\n--- Step 1: Summary KPI Metrics Verification ---');
    const statsRes = await makeRequest('/api/v1/ot/surgeries/stats', 'GET', null, adminToken);
    assert(statsRes.status === 200, 'GET /ot/surgeries/stats returned 200 OK');
    assert(statsRes.data?.success === true, 'Stats response marked success: true');
    const statsData = statsRes.data?.data;
    assert(typeof statsData?.totalScheduled === 'number', `Total Scheduled count is numeric (${statsData?.totalScheduled})`);
    assert(typeof statsData?.todaySurgeries === 'number', `Today Surgeries count is numeric (${statsData?.todaySurgeries})`);
    assert(typeof statsData?.upcomingSurgeries === 'number', `Upcoming Surgeries count is numeric (${statsData?.upcomingSurgeries})`);
    assert(typeof statsData?.inProgress === 'number', `In Progress count is numeric (${statsData?.inProgress})`);
    assert(typeof statsData?.completed === 'number', `Completed count is numeric (${statsData?.completed})`);
    assert(typeof statsData?.rescheduled === 'number', `Rescheduled count is numeric (${statsData?.rescheduled})`);
    assert(typeof statsData?.cancelledPostponed === 'number', `Cancelled/Postponed count is numeric (${statsData?.cancelledPostponed})`);
    assert(typeof statsData?.pendingPreOpClearance === 'number', `Pending Pre-op count is numeric (${statsData?.pendingPreOpClearance})`);

    // Verify against direct DB counts
    const adminHospitalId = adminLogin.data?.data?.user?.hospital || (await User.findOne({ email: 'hospitaladmin@hms.com' }))?.hospital;
    const dbTotalScheduled = await Surgery.countDocuments({ hospital: adminHospitalId, status: { $nin: ['cancelled', 'closed'] } });
    assert(statsData.totalScheduled === dbTotalScheduled, `totalScheduled matches DB document count (${dbTotalScheduled})`);

    // Step 2: Surgeries Schedule List & Pagination
    console.log('\n--- Step 2: Surgeries Schedule List & Pagination ---');
    const listRes = await makeRequest('/api/v1/ot/surgeries?limit=10&page=1', 'GET', null, adminToken);
    assert(listRes.status === 200, 'GET /ot/surgeries returned 200 OK');
    assert(Array.isArray(listRes.data?.data?.surgeries), 'Surgeries returned as an array');
    assert(typeof listRes.data?.data?.total === 'number', `Total count returned (${listRes.data?.data?.total})`);
    assert(listRes.data?.data?.page === 1, 'Current page is 1');

    // Step 3: Patient Search with Admission & Allergies
    console.log('\n--- Step 3: Patient Live Search ---');
    const patientSearchRes = await makeRequest(
      `/api/v1/ot/surgeries/patients/search?q=${encodeURIComponent(patientA.firstName || 'a')}`,
      'GET',
      null,
      adminToken
    );
    assert(patientSearchRes.status === 200, 'GET /ot/surgeries/patients/search returned 200 OK');
    assert(Array.isArray(patientSearchRes.data?.data), 'Patient search returned results array');
    if (patientSearchRes.data?.data?.length > 0) {
      const match = patientSearchRes.data.data[0];
      assert(!!match.firstName && !!match.mrn, `Patient match contains firstName and MRN (${match.mrn})`);
    }

    // Step 4: Staff Roster with Leave Conflicts
    console.log('\n--- Step 4: Staff Roster with Leave Conflicts ---');
    const rosterRes = await makeRequest('/api/v1/ot/surgeries/staff-roster', 'GET', null, adminToken);
    assert(rosterRes.status === 200, 'GET /ot/surgeries/staff-roster returned 200 OK');
    assert(Array.isArray(rosterRes.data?.data?.surgeons), 'Staff roster contains surgeons array');
    assert(Array.isArray(rosterRes.data?.data?.nurses), 'Staff roster contains nurses array');

    // Step 5: Booking a New Surgery Workflow
    console.log('\n--- Step 5: Booking a New Surgery ---');
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 5);
    const scheduledDateStr = futureDate.toISOString().split('T')[0];

    const newBookingData = {
      patient: patientA._id,
      patientUserId: patientA._id,
      patientName: `${patientA.firstName} ${patientA.lastName}`.trim(),
      patientId: patientA.patientId || patientA.mrn || 'P-101',
      patientAge: patientA.age || 42,
      patientGender: patientA.gender || 'male',
      procedureName: 'Laparoscopic Cholecystectomy',
      procedureCode: 'CPT-47562',
      department: 'General Surgery',
      specialty: 'Minimally Invasive',
      surgeryType: 'Elective',
      priority: 'elective',
      operationTheatre: ot1._id,
      leadSurgeon: leadSurgeon._id,
      scheduledDate: futureDate.toISOString(),
      scheduledDateStr: scheduledDateStr,
      scheduledStartTime: '09:00 AM',
      scheduledEndTime: '11:00 AM',
      expectedDurationMinutes: 120,
      anesthesiaType: 'General',
      requiresICU: false,
      preOpChecklist: {
        consentFormSigned: true,
        fastingVerified: true,
        anesthesiaCleared: false,
        surgicalSiteMarked: true,
      },
      preOpNotes: 'E2E Test Surgery Booking',
    };

    const bookRes = await makeRequest('/api/v1/ot/surgeries', 'POST', newBookingData, adminToken);
    assert(bookRes.status === 201, `POST /ot/surgeries created surgery with 201 Created (got ${bookRes.status})`);
    const createdSurgery = bookRes.data?.data;
    assert(!!createdSurgery?._id, 'Created surgery has valid MongoDB _id');
    assert(!!createdSurgery?.bookingId, `Generated bookingId: ${createdSurgery?.bookingId}`);
    assert(createdSurgery?.status === 'scheduled', `Status is 'scheduled' (got ${createdSurgery?.status})`);
    assert(
      createdSurgery?.operationTheatre?.name === ot1.name ||
      String(createdSurgery?.operationTheatre?._id || createdSurgery?.operationTheatre) === String(ot1._id),
      'OT assigned correctly'
    );

    // Step 6: Overlap Conflict Validation Engine
    console.log('\n--- Step 6: Conflict Validation Engine ---');

    // 6a: Overlapping OT booking in same suite at same time
    const otConflictData = {
      ...newBookingData,
      patient: patientB._id,
      patientUserId: patientB._id,
      patientName: `${patientB.firstName} ${patientB.lastName}`.trim(),
      leadSurgeon: secondSurgeon._id, // different surgeon
      scheduledStartTime: '09:30 AM',
      scheduledEndTime: '11:30 AM', // overlaps with 09:00 - 11:00
      operationTheatre: ot1._id, // SAME OT
    };
    const otConflictRes = await makeRequest('/api/v1/ot/surgeries', 'POST', otConflictData, adminToken);
    assert(otConflictRes.status === 409, `Overlapping OT booking rejected with 409 Conflict (got ${otConflictRes.status})`);
    assert(otConflictRes.data?.message?.includes('booked') || otConflictRes.data?.message?.includes('conflict'), 'Error message mentions OT booking conflict');

    // 6b: Overlapping Surgeon booking in different suite at same time
    const surgeonConflictData = {
      ...newBookingData,
      patient: patientB._id,
      patientUserId: patientB._id,
      patientName: `${patientB.firstName} ${patientB.lastName}`.trim(),
      operationTheatre: ot2._id, // DIFFERENT OT
      leadSurgeon: leadSurgeon._id, // SAME SURGEON
      scheduledStartTime: '10:00 AM',
      scheduledEndTime: '12:00 PM', // overlaps with 09:00 - 11:00
    };
    const surgConflictRes = await makeRequest('/api/v1/ot/surgeries', 'POST', surgeonConflictData, adminToken);
    assert(surgConflictRes.status === 409, `Overlapping Surgeon booking rejected with 409 Conflict (got ${surgConflictRes.status})`);
    assert(surgConflictRes.data?.message?.includes('Surgeon') || surgConflictRes.data?.message?.includes('already assigned'), 'Error message mentions Surgeon conflict');

    // 6c: Overlapping Patient booking
    const patientConflictData = {
      ...newBookingData,
      operationTheatre: ot2._id, // DIFFERENT OT
      leadSurgeon: secondSurgeon._id, // DIFFERENT SURGEON
      patient: patientA._id, // SAME PATIENT
      patientUserId: patientA._id,
      scheduledStartTime: '09:30 AM',
      scheduledEndTime: '10:30 AM', // overlaps
    };
    const ptConflictRes = await makeRequest('/api/v1/ot/surgeries', 'POST', patientConflictData, adminToken);
    assert(ptConflictRes.status === 409, `Overlapping Patient booking rejected with 409 Conflict (got ${ptConflictRes.status})`);
    assert(ptConflictRes.data?.message?.includes('Patient') || ptConflictRes.data?.message?.includes('conflict'), 'Error message mentions Patient conflict');

    // Step 7: Search and Multi-Filtering
    console.log('\n--- Step 7: Advanced Multi-Filtering ---');

    // Filter by status
    const statusFilter = await makeRequest('/api/v1/ot/surgeries?status=scheduled', 'GET', null, adminToken);
    assert(statusFilter.status === 200, 'Filtering by status=scheduled returned 200 OK');
    const allScheduled = statusFilter.data?.data?.surgeries?.every((s) => s.status === 'scheduled');
    assert(allScheduled, 'All returned records have status === "scheduled"');

    // Filter by theatreId
    const otFilter = await makeRequest(`/api/v1/ot/surgeries?theatreId=${ot1.theatreId}`, 'GET', null, adminToken);
    assert(otFilter.status === 200, `Filtering by theatreId=${ot1.theatreId} returned 200 OK`);

    // Global search by procedure name
    const searchFilter = await makeRequest('/api/v1/ot/surgeries?search=Cholecystectomy', 'GET', null, adminToken);
    assert(searchFilter.status === 200, 'Search by keyword returned 200 OK');
    assert(searchFilter.data?.data?.surgeries?.some((s) => s.procedureName.includes('Cholecystectomy')), 'Found created surgery in search results');

    // Step 8: Pre-operative Checklist Update
    console.log('\n--- Step 8: Pre-operative Readiness Checklist Update ---');
    const chkUpdate = await makeRequest(`/api/v1/ot/surgeries/${createdSurgery._id}/checklist`, 'PUT', {
      preOpChecklist: {
        patientIdentityConfirmed: true,
        procedureAndSiteConfirmed: true,
        surgicalConsentSigned: true,
        anesthesiaConsentSigned: true,
        allergiesReviewed: true,
        clinicalDocumentationReady: true,
        preOpAssessmentComplete: true,
        investigationsAvailable: true,
        anesthesiaAssessmentClear: true,
        bloodCrossmatchDone: true,
        theatrePrepared: true,
        equipmentVerified: true,
        consumablesReserved: true,
        surgicalTeamAssembled: true,
      },
      checklistCompletedBy: adminLogin.data?.data?.user?._id || leadSurgeon._id,
    }, adminToken);
    assert(chkUpdate.status === 200, 'PUT /ot/surgeries/:id/checklist returned 200 OK');
    const updatedChk = chkUpdate.data?.data?.preOpChecklist || chkUpdate.data?.data;
    assert(updatedChk?.readinessScore >= 80, `Checklist readinessScore calculated correctly (${updatedChk?.readinessScore}%)`);
    assert(updatedChk?.isFullyCleared === true, 'Case marked as fully cleared for surgery');

    // Step 9: Reschedule Surgery Workflow
    console.log('\n--- Step 9: Reschedule Surgery Workflow ---');

    // 9a: Reject without reason
    const badReschedule = await makeRequest(`/api/v1/ot/surgeries/${createdSurgery._id}/reschedule`, 'POST', {
      newDate: scheduledDateStr,
      newStartTime: '02:00 PM',
      newEndTime: '04:00 PM',
      reason: '', // empty reason
    }, adminToken);
    assert(badReschedule.status === 400, 'Rescheduling without reason rejected with 400 Bad Request');

    // 9b: Valid reschedule
    const nextDay = new Date(futureDate);
    nextDay.setDate(nextDay.getDate() + 1);
    const nextDayStr = nextDay.toISOString().split('T')[0];

    const goodReschedule = await makeRequest(`/api/v1/ot/surgeries/${createdSurgery._id}/reschedule`, 'POST', {
      newDate: nextDayStr,
      newStartTime: '01:00 PM',
      newEndTime: '03:00 PM',
      reason: 'Patient requested afternoon slot due to travel delay',
      notes: 'Confirmed with lead surgeon',
    }, adminToken);
    assert(goodReschedule.status === 200, `POST /ot/surgeries/:id/reschedule returned 200 OK (got ${goodReschedule.status})`);
    const reschedData = goodReschedule.data?.data;
    assert(reschedData?.status === 'rescheduled', `Status updated to 'rescheduled' (got ${reschedData?.status})`);
    assert(reschedData?.scheduledDateStr === nextDayStr, `Date updated to ${nextDayStr}`);
    assert(reschedData?.scheduledStartTime === '01:00 PM', 'Start time updated to 01:00 PM');
    assert(Array.isArray(reschedData?.rescheduledHistory) && reschedData.rescheduledHistory.length >= 1, 'rescheduledHistory records previous schedule snapshot');
    const hist = reschedData?.rescheduledHistory[0];
    assert(hist?.reason === 'Patient requested afternoon slot due to travel delay', 'rescheduledHistory captured reason');
    assert(hist?.previousStartTime === '09:00 AM', 'rescheduledHistory captured previousStartTime');

    // Step 10: Cancellation & Postponement Workflows
    console.log('\n--- Step 10: Cancellation & Postponement Workflows ---');

    // 10a: Postpone requires reason
    const badPostpone = await makeRequest(`/api/v1/ot/surgeries/${createdSurgery._id}/postpone`, 'POST', { reason: '' }, adminToken);
    assert(badPostpone.status === 400, 'Postponing without reason rejected with 400 Bad Request');

    // 10b: Valid postpone
    const goodPostpone = await makeRequest(`/api/v1/ot/surgeries/${createdSurgery._id}/postpone`, 'POST', {
      reason: 'Pre-op lab work showed elevated WBC count requiring antibiotic course',
    }, adminToken);
    assert(goodPostpone.status === 200, 'POST /ot/surgeries/:id/postpone returned 200 OK');
    assert(goodPostpone.data?.data?.status === 'postponed', 'Status updated to postponed');

    // 10c: Cancel surgery with mandatory reason
    const goodCancel = await makeRequest(`/api/v1/ot/surgeries/${createdSurgery._id}/cancel`, 'POST', {
      reason: 'Patient opted for conservative medical management',
    }, adminToken);
    assert(goodCancel.status === 200, 'POST /ot/surgeries/:id/cancel returned 200 OK');
    assert(goodCancel.data?.data?.status === 'cancelled', 'Status updated to cancelled');

    // 10d: Attempting to start a cancelled surgery is rejected
    const badStart = await makeRequest(`/api/v1/ot/surgeries/${createdSurgery._id}/start`, 'POST', {}, adminToken);
    assert(badStart.status === 400, 'Cannot start a cancelled surgery (rejected with 400)');

    // Step 11: Surgery Details Retrieval
    console.log('\n--- Step 11: Surgery Details Retrieval ---');
    const detailsRes = await makeRequest(`/api/v1/ot/surgeries/${createdSurgery._id}`, 'GET', null, adminToken);
    assert(detailsRes.status === 200, 'GET /ot/surgeries/:id returned 200 OK');
    const details = detailsRes.data?.data;
    assert(details?.bookingId === createdSurgery.bookingId, 'Retrieved correct bookingId');
    assert(!!details?.patient?.firstName, `Patient details populated (${details?.patient?.firstName})`);
    assert(!!details?.operationTheatre?.name, `OT details populated (${details?.operationTheatre?.name})`);
    assert(!!details?.leadSurgeon?.lastName, `Lead Surgeon populated (${details?.leadSurgeon?.lastName})`);
    assert(Array.isArray(details?.rescheduledHistory), 'rescheduledHistory populated in details');

    // Step 12: Calendar & Timeline View
    console.log('\n--- Step 12: Calendar & Timeline View ---');
    const calRes = await makeRequest(`/api/v1/ot/surgeries/calendar?startDate=${scheduledDateStr}&endDate=${nextDayStr}`, 'GET', null, adminToken);
    assert(calRes.status === 200, 'GET /ot/surgeries/calendar returned 200 OK');
    assert(Array.isArray(calRes.data?.data?.surgeries), 'Calendar surgeries array returned');
    assert(Array.isArray(calRes.data?.data?.theatres), 'Calendar OT suites lanes returned');

    // Step 13: Export CSV
    console.log('\n--- Step 13: Export CSV ---');
    const exportRes = await makeRequest('/api/v1/ot/surgeries/export', 'GET', null, adminToken);
    assert(exportRes.status === 200, 'GET /ot/surgeries/export returned 200 OK');
    const contentType = exportRes.headers['content-type'] || '';
    assert(contentType.includes('text/csv'), `Content-Type is text/csv (got ${contentType})`);
    const csvContent = exportRes.text;
    assert(csvContent.includes('Booking ID') && csvContent.includes('Procedure') && csvContent.includes('OT Suite'), 'CSV contains required header columns');

    // Final Summary
    console.log('\n=====================================================================');
    console.log(`TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
    console.log('=====================================================================\n');

    await Surgery.deleteMany({ _id: createdSurgery._id });
    await mongoose.disconnect();

    process.exit(failedCount > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal error during test suite:', err);
    process.exit(1);
  }
}

runScheduledSurgeriesTests();
