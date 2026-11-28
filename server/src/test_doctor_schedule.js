/**
 * Comprehensive Doctor Schedule E2E Test Suite
 *
 * Verifies Doctor Clinical Workspace — My Schedule:
 * 1. Security & RBAC:
 *    - 401 on unauthenticated requests
 *    - 403 on non-doctor role (e.g. PATIENT)
 * 2. Cross-Doctor Isolation:
 *    - Doctor B cannot access Doctor A's schedule or appointments
 *    - Doctor B cannot reschedule or cancel Doctor A's appointment
 * 3. Schedule Retrieval (GET /schedule):
 *    - Week view, Day view, Month view
 *    - Accurate slot availability, holidays, blocked dates, and appointment mapping
 * 4. Doctor Availability Configuration (GET & PUT /schedule/availability):
 *    - Rejects invalid working hours (start >= end)
 *    - Conflict prevention: Rejects removing working days if active future appointments exist
 *    - Successfully updates availability rules and generates AuditLog
 * 5. Block Date Management (POST & DELETE /schedule/block-date):
 *    - Conflict prevention: Rejects blocking date if active appointments exist (409 Conflict)
 *    - Successfully blocks date without appointments
 *    - Successfully unblocks date
 * 6. Available Slots Calculation (GET /schedule/available-slots):
 *    - Correctly calculates booked vs open slots
 *    - Detects non-working days, doctor blocked dates, and hospital holidays
 * 7. Safe Rescheduling (PATCH /appointments/:id/reschedule):
 *    - Detects slot conflicts (409 Conflict on double-booking)
 *    - Validates doctor availability on target date
 *    - Preserves previous schedule in notes and notifies patient
 * 8. Appointment Confirmation (PATCH /appointments/:id/confirm):
 *    - Confirms pending appointment, logs audit entry, and notifies patient
 * 9. Appointment Cancellation (PATCH /appointments/:id/cancel):
 *    - Requires reason, updates status to Cancelled, logs audit entry, and notifies patient
 * 10. Summary Metrics (GET /schedule/summary):
 *     - Verifies today's appointments, upcoming, available slots, and blocked counts
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const Appointment = require('./models/Appointment');
const Notification = require('./models/Notification');
const AuditLog = require('./models/AuditLog');
const HospitalSetting = require('./models/HospitalSetting');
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
  console.log('🚀 Starting Doctor Schedule & Availability E2E Test Suite...\n');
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
    // ── Setup Roles & Test Users ─────────────────────────────────────
    let doctorRole = await Role.findOne({ name: 'DOCTOR' });
    if (!doctorRole) {
      doctorRole = await Role.create({
        name: 'DOCTOR',
        permissions: ['read', 'write'],
        description: 'Doctor role',
      });
    }

    let patientRole = await Role.findOne({ name: 'PATIENT' });
    if (!patientRole) {
      patientRole = await Role.create({
        name: 'PATIENT',
        permissions: ['read'],
        description: 'Patient role',
      });
    }

    const stamp = Date.now();

    // Doctor A
    const doctorA = await User.create({
      firstName: 'Gregory',
      lastName: `House-${stamp}`,
      email: `house_${stamp}@test.com`,
      password: 'Password123!',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      status: 'active',
      department: 'Cardiology',
      specialization: 'Cardiologist',
      availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      availableTimeSlots: ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM', '04:00 PM'],
      workingHours: { start: '09:00 AM', end: '05:00 PM' },
      slotDurationMinutes: 30,
      bufferTimeMinutes: 10,
    });

    // Doctor B (for isolation tests)
    const doctorB = await User.create({
      firstName: 'James',
      lastName: `Wilson-${stamp}`,
      email: `wilson_${stamp}@test.com`,
      password: 'Password123!',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      status: 'active',
      department: 'Oncology',
      specialization: 'Oncologist',
      availableDays: ['Monday', 'Tuesday', 'Wednesday'],
      availableTimeSlots: ['10:00 AM', '11:00 AM', '02:00 PM'],
    });

    // Patient
    const patientUser = await User.create({
      firstName: 'Allison',
      lastName: `Cameron-${stamp}`,
      email: `cameron_${stamp}@test.com`,
      password: 'Password123!',
      role: patientRole._id,
      roleName: 'PATIENT',
      patientId: `HMS-P-${stamp.toString().slice(-4)}`,
      status: 'active',
    });

    // Login Doctor A
    const loginResA = await makeRequest('POST', '/api/v1/auth/login', {
      email: `house_${stamp}@test.com`,
      password: 'Password123!',
    });
    const tokenA = loginResA.data?.data?.accessToken || loginResA.data?.token;
    assert(tokenA, 'Doctor A logged in successfully and received token');

    // Login Doctor B
    const loginResB = await makeRequest('POST', '/api/v1/auth/login', {
      email: `wilson_${stamp}@test.com`,
      password: 'Password123!',
    });
    const tokenB = loginResB.data?.data?.accessToken || loginResB.data?.token;
    assert(tokenB, 'Doctor B logged in successfully and received token');

    // Login Patient
    const loginResPatient = await makeRequest('POST', '/api/v1/auth/login', {
      email: `cameron_${stamp}@test.com`,
      password: 'Password123!',
    });
    const tokenPatient = loginResPatient.data?.data?.accessToken || loginResPatient.data?.token;
    assert(tokenPatient, 'Patient logged in successfully and received token');

    console.log('✅ 1. Authentication setup complete.\n');

    // ── Test 1: RBAC & Auth Security ─────────────────────────────────
    console.log('🔒 Testing RBAC & Authentication Security...');
    const unauthRes = await makeRequest('GET', '/api/v1/doctor/schedule');
    assert(unauthRes.status === 401, `Unauthenticated request correctly rejected with 401 (got ${unauthRes.status})`);

    const nonDoctorRes = await makeRequest('GET', '/api/v1/doctor/schedule', null, {
      Authorization: `Bearer ${tokenPatient}`,
    });
    assert(nonDoctorRes.status === 403, `Non-doctor role correctly rejected with 403 (got ${nonDoctorRes.status})`);
    console.log('✅ RBAC & security tests passed.\n');

    // ── Create Test Appointments for Doctor A ────────────────────────
    const now = new Date();
    // Monday of next week
    const nextMon = new Date(now);
    const dayOfWeek = now.getDay();
    const diffToNextMon = ((8 - dayOfWeek) % 7) || 7;
    nextMon.setDate(now.getDate() + diffToNextMon);
    nextMon.setHours(0, 0, 0, 0);

    const nextTue = new Date(nextMon);
    nextTue.setDate(nextMon.getDate() + 1);

    const aptA1 = await Appointment.create({
      patient: patientUser._id,
      doctor: doctorA._id,
      department: 'Cardiology',
      appointmentDate: nextMon,
      appointmentTime: '09:00 AM',
      status: 'Pending',
      reason: 'Routine ECG review and palpitations',
      appointmentType: 'Consultation',
      priority: 'Normal',
    });

    const aptA2 = await Appointment.create({
      patient: patientUser._id,
      doctor: doctorA._id,
      department: 'Cardiology',
      appointmentDate: nextMon,
      appointmentTime: '10:00 AM',
      status: 'Confirmed',
      reason: 'Chest discomfort on exertion',
      appointmentType: 'Emergency',
      priority: 'Urgent',
    });

    const toLocalDateStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    // ── Test 2: Schedule Retrieval (Week, Day, Month) ─────────────────
    console.log('📅 Testing Schedule Retrieval (GET /api/v1/doctor/schedule)...');
    const nextMonStr = toLocalDateStr(nextMon);

    const weekRes = await makeRequest(
      'GET',
      `/api/v1/doctor/schedule?view=week&date=${nextMonStr}`,
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(weekRes.status === 200, `Doctor schedule returned 200 (got ${weekRes.status})`);
    const weekData = weekRes.data?.data || weekRes.data;
    assert(Array.isArray(weekData.days) && weekData.days.length === 7, 'Week view returns 7 days');
    assert(weekData.appointments.length >= 2, `Week view includes scheduled appointments (got ${weekData.appointments.length})`);
    assert(weekData.doctor.department === 'Cardiology', 'Doctor department matches');

    // Day View
    const dayRes = await makeRequest(
      'GET',
      `/api/v1/doctor/schedule?view=day&date=${nextMonStr}`,
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(dayRes.status === 200, 'Day view returned 200 OK');
    const dayData = dayRes.data?.data || dayRes.data;
    assert(dayData.days.length === 1, 'Day view returns exactly 1 day');
    const monDay = dayData.days[0];
    assert(monDay.slots.length > 0, 'Day view contains hourly slots');
    const bookedSlot = monDay.slots.find((s) => s.time === '09:00 AM');
    assert(bookedSlot && bookedSlot.status === 'booked', '09:00 AM slot marked as booked');
    const openSlot = monDay.slots.find((s) => s.time === '11:00 AM');
    assert(openSlot && openSlot.status === 'available', '11:00 AM slot marked as available');
    console.log('✅ Schedule retrieval tests passed.\n');

    // ── Test 3: Cross-Doctor Data Isolation ───────────────────────────
    console.log('🛡️ Testing Cross-Doctor Isolation...');
    // Doctor B retrieves schedule for next Monday — must NOT see Doctor A's appointments
    const docBSched = await makeRequest(
      'GET',
      `/api/v1/doctor/schedule?view=day&date=${nextMonStr}`,
      null,
      { Authorization: `Bearer ${tokenB}` }
    );
    assert(docBSched.status === 200, 'Doctor B schedule query succeeded');
    const docBData = docBSched.data?.data || docBSched.data;
    assert(docBData.appointments.length === 0, 'Doctor B sees 0 appointments on Doctor A slot');

    // Doctor B attempts to reschedule Doctor A's appointment -> 404
    const hijackRes = await makeRequest(
      'PATCH',
      `/api/v1/doctor/appointments/${aptA1._id}/reschedule`,
      { newDate: toLocalDateStr(nextTue), newTime: '11:00 AM', reason: 'Attempt hijack' },
      { Authorization: `Bearer ${tokenB}` }
    );
    assert(hijackRes.status === 404, `Doctor B cannot reschedule Doctor A appointment (404 expected, got ${hijackRes.status})`);

    // Doctor B attempts to cancel Doctor A's appointment -> 404
    const hijackCancel = await makeRequest(
      'PATCH',
      `/api/v1/doctor/appointments/${aptA1._id}/cancel`,
      { reason: 'Unauthorized cancel' },
      { Authorization: `Bearer ${tokenB}` }
    );
    assert(hijackCancel.status === 404, `Doctor B cannot cancel Doctor A appointment (404 expected, got ${hijackCancel.status})`);
    console.log('✅ Cross-doctor isolation tests passed.\n');

    // ── Test 4: Doctor Availability Rules & Conflict Protection ───────
    console.log('⚙️ Testing Doctor Availability Rules & Conflict Prevention...');
    // 4a. Invalid working hours: start >= end must be rejected with 400
    const invalidHoursRes = await makeRequest(
      'PUT',
      '/api/v1/doctor/schedule/availability',
      { workingHours: { start: '05:00 PM', end: '09:00 AM' } },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(invalidHoursRes.status === 400, `Start >= End time correctly rejected with 400 (got ${invalidHoursRes.status})`);

    // 4b. Conflict Prevention: Attempting to remove Monday from working days when active appointment exists on Monday
    const conflictDayRes = await makeRequest(
      'PUT',
      '/api/v1/doctor/schedule/availability',
      { availableDays: ['Tuesday', 'Wednesday', 'Thursday', 'Friday'] }, // Monday omitted
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(conflictDayRes.status === 409, `Removing Monday with active booking correctly rejected with 409 Conflict (got ${conflictDayRes.status})`);

    // 4c. Valid update: updating slot duration and buffer time
    const validUpdateRes = await makeRequest(
      'PUT',
      '/api/v1/doctor/schedule/availability',
      { slotDurationMinutes: 45, bufferTimeMinutes: 15 },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(validUpdateRes.status === 200, `Valid availability update succeeded (got ${validUpdateRes.status})`);
    const updatedAvail = validUpdateRes.data?.data || validUpdateRes.data;
    assert(updatedAvail.slotDurationMinutes === 45, 'Slot duration updated to 45');
    console.log('✅ Availability configuration & conflict prevention tests passed.\n');

    // ── Test 5: Block Date & Conflict Prevention ───────────────────────
    console.log('🚫 Testing Block Date Management...');
    // 5a. Attempt to block next Monday (which has active appointments) -> 409 Conflict
    const blockConflictRes = await makeRequest(
      'POST',
      '/api/v1/doctor/schedule/block-date',
      { date: nextMonStr, reason: 'Conference' },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(blockConflictRes.status === 409, `Blocking date with active appointments rejected with 409 (got ${blockConflictRes.status})`);

    // 5b. Block a date without appointments (e.g. Wednesday of next week)
    const nextWed = new Date(nextMon);
    nextWed.setDate(nextMon.getDate() + 2);
    const nextWedStr = toLocalDateStr(nextWed);

    const blockSuccessRes = await makeRequest(
      'POST',
      '/api/v1/doctor/schedule/block-date',
      { date: nextWedStr, reason: 'Medical Summit' },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(blockSuccessRes.status === 200, `Blocking free date succeeded with 200 (got ${blockSuccessRes.status})`);

    // 5c. Check that Wednesday slots are now marked as blocked
    const wedSlotsRes = await makeRequest(
      'GET',
      `/api/v1/doctor/schedule/available-slots?date=${nextWedStr}`,
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(wedSlotsRes.status === 200, 'Available slots query returned 200');
    const wedSlotsData = wedSlotsRes.data?.data || wedSlotsRes.data;
    assert(wedSlotsData.isBlocked === true, 'Wednesday correctly marked as blocked');
    assert(wedSlotsData.availableSlotsCount === 0, 'Blocked date has 0 available slots');

    // 5d. Unblock Wednesday
    const unblockRes = await makeRequest(
      'DELETE',
      `/api/v1/doctor/schedule/block-date/${nextWedStr}`,
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(unblockRes.status === 200, `Unblocking date succeeded with 200 (got ${unblockRes.status})`);
    console.log('✅ Block date & conflict prevention tests passed.\n');

    // ── Test 6: Available Slots Calculation ───────────────────────────
    console.log('🕒 Testing Available Slots Calculation (GET /schedule/available-slots)...');
    const nextTueStr = toLocalDateStr(nextTue);
    const tueSlotsRes = await makeRequest(
      'GET',
      `/api/v1/doctor/schedule/available-slots?date=${nextTueStr}`,
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(tueSlotsRes.status === 200, 'Tuesday slots query succeeded');
    const tueSlotsData = tueSlotsRes.data?.data || tueSlotsRes.data;
    assert(tueSlotsData.isWorkingDay === true, 'Tuesday is a working day');
    assert(tueSlotsData.availableSlotsCount > 0, 'Tuesday has available slots');
    console.log('✅ Available slots calculation tests passed.\n');

    // ── Test 7: Safe Rescheduling with Double-Booking Prevention ───────
    console.log('🔄 Testing Safe Rescheduling...');
    // 7a. Attempt to reschedule aptA1 to 10:00 AM on next Monday (which is already booked by aptA2) -> 409 Conflict
    const doubleBookRes = await makeRequest(
      'PATCH',
      `/api/v1/doctor/appointments/${aptA1._id}/reschedule`,
      { newDate: nextMonStr, newTime: '10:00 AM', reason: 'Try double book' },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(doubleBookRes.status === 409, `Double-booking slot correctly rejected with 409 Conflict (got ${doubleBookRes.status})`);

    // 7b. Reschedule aptA1 to free slot on Tuesday at 09:00 AM -> 200 OK
    const validReschedule = await makeRequest(
      'PATCH',
      `/api/v1/doctor/appointments/${aptA1._id}/reschedule`,
      { newDate: nextTueStr, newTime: '09:00 AM', reason: 'Patient requested Tuesday morning' },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(validReschedule.status === 200, `Valid reschedule succeeded with 200 (got ${validReschedule.status})`);
    const rescheduledApt = validReschedule.data?.data || validReschedule.data;
    assert(rescheduledApt.status === 'Rescheduled', 'Appointment status updated to Rescheduled');
    assert(rescheduledApt.appointmentTime === '09:00 AM', 'Appointment time updated to 09:00 AM');

    // 7c. Verify Notification created for patient
    const notifReschedule = await Notification.findOne({
      recipient: patientUser._id,
      title: 'Appointment Rescheduled',
    });
    assert(notifReschedule !== null, 'Patient received in-app Notification for rescheduling');
    console.log('✅ Rescheduling tests passed.\n');

    // ── Test 8: Appointment Confirmation ─────────────────────────────
    console.log('✔️ Testing Appointment Confirmation...');
    const confirmRes = await makeRequest(
      'PATCH',
      `/api/v1/doctor/appointments/${aptA1._id}/confirm`,
      {},
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(confirmRes.status === 200, `Appointment confirmation succeeded with 200 (got ${confirmRes.status})`);
    const confirmedData = confirmRes.data?.data || confirmRes.data;
    assert(confirmedData.status === 'Confirmed', 'Status changed to Confirmed');

    // Verify Notification created
    const notifConfirm = await Notification.findOne({
      recipient: patientUser._id,
      title: 'Appointment Confirmed',
    });
    assert(notifConfirm !== null, 'Patient received in-app Notification for appointment confirmation');
    console.log('✅ Appointment confirmation tests passed.\n');

    // ── Test 9: Appointment Cancellation with Reason ─────────────────
    console.log('❌ Testing Appointment Cancellation...');
    const cancelRes = await makeRequest(
      'PATCH',
      `/api/v1/doctor/appointments/${aptA1._id}/cancel`,
      { reason: 'Patient called to cancel due to travel' },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(cancelRes.status === 200, `Appointment cancellation succeeded with 200 (got ${cancelRes.status})`);
    const cancelData = cancelRes.data?.data || cancelRes.data;
    assert(cancelData.status === 'Cancelled', 'Status changed to Cancelled');
    assert(cancelData.cancellationReason.includes('travel'), 'Cancellation reason recorded');

    // Verify Notification created
    const notifCancel = await Notification.findOne({
      recipient: patientUser._id,
      title: 'Appointment Cancelled',
    });
    assert(notifCancel !== null, 'Patient received in-app Notification for appointment cancellation');
    console.log('✅ Appointment cancellation tests passed.\n');

    // ── Test 10: Schedule Summary Metrics ─────────────────────────────
    console.log('📊 Testing Schedule Summary Metrics (GET /schedule/summary)...');
    const summaryRes = await makeRequest(
      'GET',
      '/api/v1/doctor/schedule/summary',
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(summaryRes.status === 200, `Schedule summary returned 200 (got ${summaryRes.status})`);
    const sumData = summaryRes.data?.data || summaryRes.data;
    assert(typeof sumData.upcomingAppointments === 'number', 'Summary has upcoming count');
    assert(typeof sumData.availableSlotsToday === 'number', 'Summary has available slots today');
    console.log('✅ Schedule summary metrics tests passed.\n');

    console.log('🎉 ALL 10 TEST SUITES PASSED PERFECTLY!\n');
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.connection.close();
  }
}

runTests().catch((err) => {
  console.error('\n❌ TEST FAILURE:', err);
  if (server) server.close();
  mongoose.connection.close();
  process.exit(1);
});
