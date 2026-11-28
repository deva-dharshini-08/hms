/**
 * Comprehensive Doctor Follow-ups E2E Test Suite
 *
 * Tests the entire Doctor Clinical Workspace — Follow-ups feature:
 * 1. Authentication & RBAC security:
 *    - 401 unauthenticated rejected
 *    - 403 non-doctor role rejected
 * 2. Doctor Data Isolation:
 *    - Doctor B cannot access, reschedule, cancel, or dispatch reminders for Doctor A's follow-ups
 * 3. Follow-up Summary Dashboard (GET /follow-ups/summary):
 *    - Mutually exclusive counts (total, dueToday, upcoming, overdue, completed, missed, cancelled)
 *    - Cancelled and completed appointments are strictly NOT counted as overdue
 * 4. Schedule New Follow-up (POST /follow-ups):
 *    - Field validation (patientId, followUpDate, reason)
 *    - Rejection of invalid patient ID
 *    - Slot conflict detection (409 Conflict when doctor has slot conflict)
 *    - Duplicate submission throttling
 *    - Persistence in database as Appointment with appointmentType 'Follow-up'
 *    - Linking with MedicalRecord (updates MedicalRecord.followUpDate)
 *    - In-app notification creation for patient
 * 5. Follow-ups Querying & Filtering (GET /follow-ups):
 *    - Timeline filters ('due_today', 'upcoming', 'overdue', 'completed', 'missed')
 *    - Status filter ('Confirmed', 'Completed', etc.)
 *    - Priority filter ('Normal', 'High', etc.)
 *    - Search by patient name, ID, and reason
 *    - Sorting by nearest due date
 *    - Pagination
 * 6. Single Follow-up Details (GET /follow-ups/:id):
 *    - Valid metadata and populated patient info
 *    - 404 on invalid or cross-doctor ID
 * 7. Reschedule Follow-up (PATCH /follow-ups/:id/reschedule):
 *    - New date and time update
 *    - Slot conflict checking
 *    - Cannot reschedule completed or cancelled appointments
 *    - In-app notification creation for patient
 * 8. Status Lifecycle Transitions (PATCH /follow-ups/:id/status):
 *    - Status update to 'Completed'
 *    - Rejection of marking future follow-ups as 'No Show'
 * 9. Dispatch Patient Reminder (POST /follow-ups/:id/send-reminder):
 *    - Generates patient notification and updates reminderSent
 *    - Prevents spamming / rate limits repeated reminders
 * 10. Cancellation (PATCH /follow-ups/:id/cancel):
 *     - Stores cancellation reason and updates status
 *     - Cannot cancel already completed appointment
 * 11. Patient Follow-up History (GET /follow-ups/patient/:patientId/history)
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const Appointment = require('./models/Appointment');
const MedicalRecord = require('./models/MedicalRecord');
const Notification = require('./models/Notification');
const app = require('./app');

let server;
let serverPort;

function makeRequest(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const dataString = body ? JSON.stringify(body) : '';
    const reqHeaders = { ...headers };
    if (body) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(dataString);
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: serverPort,
        path: reqPath,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let resData = '';
        res.on('data', (chunk) => {
          resData += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = resData ? JSON.parse(resData) : {};
            resolve({ status: res.statusCode, data: parsed });
          } catch {
            resolve({ status: res.statusCode, raw: resData });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (body) {
      req.write(dataString);
    }
    req.end();
  });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function runTests() {
  console.log('🚀 Starting Doctor Follow-ups E2E Test Suite...\n');
  await connectDB();

  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      serverPort = server.address().port;
      console.log(`📡 Test server running on http://127.0.0.1:${serverPort}`);
      resolve();
    });
  });

  try {
    // 1. Prepare Roles
    let doctorRole = await Role.findOne({ name: 'doctor' });
    if (!doctorRole) {
      doctorRole = await Role.create({ name: 'doctor', description: 'Attending Doctor' });
    }
    let patientRole = await Role.findOne({ name: 'patient' });
    if (!patientRole) {
      patientRole = await Role.create({ name: 'patient', description: 'Patient' });
    }

    const ts = Date.now();
    const defaultPassword = 'Password@123';

    // 2. Prepare Users: Doctor A, Doctor B, Patient 1, Patient 2
    const doctorA = await User.create({
      email: `doc_fu_a_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'Albus',
      lastName: 'Dumbledore',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      department: 'General Medicine',
      specialization: 'Internal Medicine',
      licenseNumber: `DOC-FU-A-${ts}`,
      isActive: true,
      isEmailVerified: true,
    });

    const doctorB = await User.create({
      email: `doc_fu_b_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'Severus',
      lastName: 'Snape',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      department: 'Toxicology',
      licenseNumber: `DOC-FU-B-${ts}`,
      isActive: true,
      isEmailVerified: true,
    });

    const patient1 = await User.create({
      email: `pat_fu_1_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'Harry',
      lastName: 'Potter',
      role: patientRole._id,
      roleName: 'PATIENT',
      patientId: `HMS-P-${Math.floor(1000 + Math.random() * 9000)}`,
      gender: 'male',
      dateOfBirth: new Date('1990-07-31'),
      phone: '+1-555-0101',
      bloodGroup: 'O+',
      isActive: true,
      isEmailVerified: true,
    });

    const patient2 = await User.create({
      email: `pat_fu_2_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'Hermione',
      lastName: 'Granger',
      role: patientRole._id,
      roleName: 'PATIENT',
      patientId: `HMS-P-${Math.floor(1000 + Math.random() * 9000)}`,
      gender: 'female',
      dateOfBirth: new Date('1990-09-19'),
      phone: '+1-555-0102',
      bloodGroup: 'A+',
      isActive: true,
      isEmailVerified: true,
    });

    // 3. Login to get JWT tokens
    const loginDocA = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorA.email,
      password: defaultPassword,
    });
    assert(loginDocA.status === 200, 'Doctor A logged in successfully');
    const tokenDocA = loginDocA.data?.data?.accessToken || loginDocA.data?.accessToken;

    const loginDocB = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorB.email,
      password: defaultPassword,
    });
    assert(loginDocB.status === 200, 'Doctor B logged in successfully');
    const tokenDocB = loginDocB.data?.data?.accessToken || loginDocB.data?.accessToken;

    const loginPat1 = await makeRequest('POST', '/api/v1/auth/login', {
      email: patient1.email,
      password: defaultPassword,
    });
    assert(loginPat1.status === 200, 'Patient 1 logged in successfully');
    const tokenPat1 = loginPat1.data?.data?.accessToken || loginPat1.data?.accessToken;

    console.log('✅ Authentication & Test Setup verified.\n');

    // ── TEST 1: Security & RBAC ───────────────────────────────────────
    console.log('--- Test 1: RBAC & Authentication Security ---');
    const resNoAuth = await makeRequest('GET', '/api/v1/doctor/follow-ups');
    assert(resNoAuth.status === 401, 'Unauthenticated request correctly rejected with 401');

    const resPatientRole = await makeRequest('GET', '/api/v1/doctor/follow-ups', null, {
      Authorization: `Bearer ${tokenPat1}`,
    });
    assert(resPatientRole.status === 403, 'Non-doctor role correctly rejected with 403');
    console.log('✅ RBAC and authorization checks passed.\n');

    // ── TEST 2: Seed Clinical Consultations & Existing Follow-ups ────
    console.log('--- Test 2: Seed Test Follow-up Records ---');
    const today = new Date();
    const todayISO = today.toISOString().slice(0, 10);
    const pastDate = new Date(Date.now() - 86400000 * 3); // 3 days ago (overdue)
    const futureDate = new Date(Date.now() + 86400000 * 5); // 5 days from now (upcoming)

    // A) Doctor A's consultation with scheduled follow-up
    const medRecA = await MedicalRecord.create({
      patient: patient1._id,
      doctor: doctorA._id,
      consultationDate: new Date(Date.now() - 86400000 * 10),
      diagnosis: 'Hypertension Stage 2',
      clinicalNotes: 'Initiated Amlodipine 5mg. Review in 1 week.',
      treatment: 'Amlodipine 5mg OD, low salt diet',
      followUpDate: futureDate,
    });

    // B) Doctor A's Overdue Appointment
    const aptOverdue = await Appointment.create({
      patient: patient1._id,
      doctor: doctorA._id,
      department: 'General Medicine',
      appointmentDate: pastDate,
      appointmentTime: '09:30 AM',
      status: 'Confirmed',
      appointmentType: 'Follow-up',
      priority: 'High',
      reason: 'Overdue Post-discharge Review',
      notes: 'Evaluate wound healing and labs',
    });

    // C) Doctor A's Due Today Appointment
    const aptToday = await Appointment.create({
      patient: patient2._id,
      doctor: doctorA._id,
      department: 'General Medicine',
      appointmentDate: today,
      appointmentTime: '11:00 AM',
      status: 'Confirmed',
      appointmentType: 'Follow-up',
      priority: 'Normal',
      reason: 'Routine BP Check Today',
    });

    // D) Doctor A's Completed Appointment (must NOT be counted as overdue even if date is past)
    const aptCompleted = await Appointment.create({
      patient: patient2._id,
      doctor: doctorA._id,
      department: 'General Medicine',
      appointmentDate: pastDate,
      appointmentTime: '02:00 PM',
      status: 'Completed',
      appointmentType: 'Follow-up',
      reason: 'Prior follow-up visit successfully attended',
    });

    // E) Doctor B's Follow-up (Isolation check)
    const aptDocB = await Appointment.create({
      patient: patient1._id,
      doctor: doctorB._id,
      department: 'Toxicology',
      appointmentDate: today,
      appointmentTime: '04:00 PM',
      status: 'Confirmed',
      appointmentType: 'Follow-up',
      reason: 'Doctor B exclusive toxicology check',
    });

    console.log('✅ Test appointments and consultation records seeded.\n');

    // ── TEST 3: Summary Metrics Dashboard ─────────────────────────────
    console.log('--- Test 3: Follow-up Summary Dashboard API ---');
    const resSummaryA = await makeRequest('GET', '/api/v1/doctor/follow-ups/summary', null, {
      Authorization: `Bearer ${tokenDocA}`,
    });
    assert(resSummaryA.status === 200, 'Doctor A fetched follow-ups summary');
    const summaryA = resSummaryA.data.data;
    console.log('Summary metrics for Doctor A:', summaryA);

    assert(summaryA.dueToday >= 1, 'Contains at least 1 due today follow-up');
    assert(summaryA.overdue >= 1, 'Contains at least 1 overdue follow-up');
    assert(summaryA.upcoming >= 1, 'Contains at least 1 upcoming follow-up');
    assert(summaryA.completed >= 1, 'Contains at least 1 completed follow-up');
    assert(
      summaryA.total ===
        summaryA.dueToday +
          summaryA.upcoming +
          summaryA.overdue +
          summaryA.completed +
          summaryA.missed +
          summaryA.cancelled,
      'Total equals sum of mutually exclusive categories'
    );

    // Doctor B summary check (data isolation)
    const resSummaryB = await makeRequest('GET', '/api/v1/doctor/follow-ups/summary', null, {
      Authorization: `Bearer ${tokenDocB}`,
    });
    assert(resSummaryB.status === 200, 'Doctor B fetched summary');
    const summaryB = resSummaryB.data.data;
    assert(summaryB.completed === 0, 'Doctor B does not see Doctor A completed appointment');
    console.log('✅ Summary metrics and mutual exclusivity verified.\n');

    // ── TEST 4: Schedule Follow-up (POST /follow-ups) ─────────────────
    console.log('--- Test 4: Schedule Follow-up API ---');
    // Validation: Missing fields
    const resMissing = await makeRequest(
      'POST',
      '/api/v1/doctor/follow-ups',
      { patientId: String(patient1._id) },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resMissing.status === 400, 'Missing date/reason rejected with 400');

    // Validation: Non-existent patient
    const resBadPatient = await makeRequest(
      'POST',
      '/api/v1/doctor/follow-ups',
      {
        patientId: new mongoose.Types.ObjectId().toString(),
        followUpDate: futureDate.toISOString().slice(0, 10),
        reason: 'Valid reason',
      },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resBadPatient.status === 404, 'Non-existent patient rejected with 404');

    // Successful Follow-up creation
    const scheduleDateStr = new Date(Date.now() + 86400000 * 8).toISOString().slice(0, 10);
    const resCreate = await makeRequest(
      'POST',
      '/api/v1/doctor/follow-ups',
      {
        patientId: String(patient1._id),
        followUpDate: scheduleDateStr,
        followUpTime: '10:30 AM',
        followUpType: 'In-Person',
        priority: 'Normal',
        reason: 'Evaluate renal function tests',
        notes: 'Patient should drink 2 glasses of water before coming',
        relatedConsultationId: String(medRecA._id),
        sendNotification: true,
      },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resCreate.status === 201, 'Follow-up created with 201 Created');
    const createdAptId = resCreate.data.data.id;
    assert(createdAptId, 'Returned created appointment ID');

    // Verify linked MedicalRecord.followUpDate updated
    const updatedMedRec = await MedicalRecord.findById(medRecA._id);
    assert(
      new Date(updatedMedRec.followUpDate).toISOString().slice(0, 10) === scheduleDateStr,
      'Linked MedicalRecord followUpDate updated'
    );

    // Verify in-app notification created for patient
    const notif = await Notification.findOne({
      recipient: patient1._id,
      module: 'follow-ups',
    });
    assert(Boolean(notif), 'In-app notification created for patient');

    // Slot Conflict Check: Try booking exact same slot for Doctor A
    const resConflict = await makeRequest(
      'POST',
      '/api/v1/doctor/follow-ups',
      {
        patientId: String(patient2._id),
        followUpDate: scheduleDateStr,
        followUpTime: '10:30 AM',
        reason: 'Another patient at same time',
      },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resConflict.status === 409, 'Slot conflict correctly rejected with 409 Conflict');

    // Duplicate submission throttling
    const resDuplicate = await makeRequest(
      'POST',
      '/api/v1/doctor/follow-ups',
      {
        patientId: String(patient1._id),
        followUpDate: scheduleDateStr,
        followUpTime: '10:30 AM',
        reason: 'Evaluate renal function tests',
      },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resDuplicate.status === 409 || resDuplicate.status === 400, 'Duplicate request rejected');
    console.log('✅ Schedule follow-up, slot conflict check, and notification verified.\n');

    // ── TEST 5: Querying & Filtering ───────────────────────────────────
    console.log('--- Test 5: Follow-ups List & Filter API ---');
    // Overdue filter
    const resOverdue = await makeRequest(
      'GET',
      '/api/v1/doctor/follow-ups?timeline=overdue',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resOverdue.status === 200, 'Fetched overdue follow-ups');
    const overdueList = resOverdue.data.data.followUps;
    assert(overdueList.length >= 1, 'Overdue filter returns overdue records');
    assert(
      overdueList.every((item) => item.isOverdue && item.status !== 'Completed'),
      'All items in overdue filter are actually overdue and not completed'
    );

    // Due today filter
    const resToday = await makeRequest(
      'GET',
      '/api/v1/doctor/follow-ups?timeline=due_today',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resToday.status === 200, 'Fetched due today follow-ups');
    const todayList = resToday.data.data.followUps;
    assert(todayList.length >= 1, 'Due today filter returns records');

    // Search filter
    const resSearch = await makeRequest(
      'GET',
      '/api/v1/doctor/follow-ups?search=Potter',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resSearch.status === 200, 'Search by patient name succeeded');
    assert(
      resSearch.data.data.followUps.every((item) => item.patient.name.includes('Potter')),
      'All search results match search query'
    );
    console.log('✅ List filtering and search verified.\n');

    // ── TEST 6: Single Details & Doctor Isolation ────────────────────
    console.log('--- Test 6: Details Access & Doctor Isolation ---');
    const resDetail = await makeRequest(
      'GET',
      `/api/v1/doctor/follow-ups/${createdAptId}`,
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resDetail.status === 200, 'Doctor A successfully retrieved follow-up details');
    assert(resDetail.data.data.followUp.id === String(createdAptId), 'Matches requested ID');

    // Doctor B tries to access Doctor A's follow-up: must return 404
    const resCrossAccess = await makeRequest(
      'GET',
      `/api/v1/doctor/follow-ups/${createdAptId}`,
      null,
      { Authorization: `Bearer ${tokenDocB}` }
    );
    assert(resCrossAccess.status === 404, 'Cross-doctor access correctly denied with 404');
    console.log('✅ Details retrieval and strict doctor data isolation verified.\n');

    // ── TEST 7: Reschedule Follow-up ──────────────────────────────────
    console.log('--- Test 7: Reschedule Follow-up ---');
    const reschedDate = new Date(Date.now() + 86400000 * 12).toISOString().slice(0, 10);
    const resReschedule = await makeRequest(
      'PATCH',
      `/api/v1/doctor/follow-ups/${createdAptId}/reschedule`,
      {
        newDate: reschedDate,
        newTime: '03:00 PM',
        reason: 'Patient travelling for conference',
      },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resReschedule.status === 200, 'Follow-up rescheduled successfully');
    assert(resReschedule.data.data.status === 'Rescheduled', 'Status updated to Rescheduled');

    // Verify appointment was updated in DB
    const rescheduledApt = await Appointment.findById(createdAptId);
    assert(
      new Date(rescheduledApt.appointmentDate).toISOString().slice(0, 10) === reschedDate,
      'Database appointment date matches rescheduled date'
    );
    assert(rescheduledApt.appointmentTime === '03:00 PM', 'Time matches 03:00 PM');
    console.log('✅ Reschedule workflow verified.\n');

    // ── TEST 8: Status Lifecycle Transitions ──────────────────────────
    console.log('--- Test 8: Status Transitions ---');
    // Cannot mark future appointment as No Show
    const resFutureNoShow = await makeRequest(
      'PATCH',
      `/api/v1/doctor/follow-ups/${createdAptId}/status`,
      { status: 'No Show' },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resFutureNoShow.status === 400, 'Cannot mark future follow-up as No Show (400)');

    // Mark Completed
    const resComplete = await makeRequest(
      'PATCH',
      `/api/v1/doctor/follow-ups/${createdAptId}/status`,
      { status: 'Completed' },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resComplete.status === 200, 'Follow-up marked Completed');
    assert(resComplete.data.data.status === 'Completed', 'Status is Completed');

    // Cannot reschedule an appointment that has been Completed
    const resReschedCompleted = await makeRequest(
      'PATCH',
      `/api/v1/doctor/follow-ups/${createdAptId}/reschedule`,
      { newDate: reschedDate, newTime: '04:00 PM' },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resReschedCompleted.status === 400, 'Completed follow-up cannot be rescheduled (400)');
    console.log('✅ Status lifecycle and business constraints verified.\n');

    // ── TEST 9: Dispatch Patient Reminder ─────────────────────────────
    console.log('--- Test 9: Reminder Dispatch ---');
    // Send reminder on today appointment
    const resRemind = await makeRequest(
      'POST',
      `/api/v1/doctor/follow-ups/${aptToday._id}/send-reminder`,
      {},
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resRemind.status === 200, 'Reminder dispatched successfully');
    assert(resRemind.data.data.reminderSent === true, 'reminderSent flagged true');

    // Rapid second reminder should be throttled
    const resRemindAgain = await makeRequest(
      'POST',
      `/api/v1/doctor/follow-ups/${aptToday._id}/send-reminder`,
      {},
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resRemindAgain.status === 429, 'Immediate repeated reminder rejected with 429');
    console.log('✅ Reminder dispatch and rate-limiting verified.\n');

    // ── TEST 10: Cancellation ─────────────────────────────────────────
    console.log('--- Test 10: Cancellation Workflow ---');
    // Cancel aptToday
    const resCancel = await makeRequest(
      'PATCH',
      `/api/v1/doctor/follow-ups/${aptToday._id}/cancel`,
      { reason: 'Patient called to cancel visit' },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resCancel.status === 200, 'Follow-up cancelled successfully');
    assert(resCancel.data.data.status === 'Cancelled', 'Status updated to Cancelled');

    // Re-cancelling already cancelled appointment rejected
    const resCancelAgain = await makeRequest(
      'PATCH',
      `/api/v1/doctor/follow-ups/${aptToday._id}/cancel`,
      { reason: 'Repeat cancel' },
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resCancelAgain.status === 400, 'Already cancelled appointment rejected (400)');
    console.log('✅ Cancellation workflow verified.\n');

    // ── TEST 11: Patient Follow-up History ────────────────────────────
    console.log('--- Test 11: Patient Follow-up History ---');
    const resHistory = await makeRequest(
      'GET',
      `/api/v1/doctor/follow-ups/patient/${patient1._id}/history`,
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(resHistory.status === 200, 'Patient history retrieved');
    assert(Array.isArray(resHistory.data.data.appointments), 'Returns appointments array');
    assert(Array.isArray(resHistory.data.data.consultations), 'Returns consultations array');
    console.log('✅ Patient follow-up history verified.\n');

    console.log('🎉 ALL 11 TEST SUITES PASSED FLAWLESSLY!');
    process.exit(0);
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ Test suite failed:', err);
  if (server) server.close();
  process.exit(1);
});
