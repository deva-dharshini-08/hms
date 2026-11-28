/**
 * E2E Verification Test for Reception & Front Desk -> Appointments
 */

const http = require('http');

const BASE_HOST = '127.0.0.1';
const PORT = 5000;

function makeRequest(path, method = 'GET', body = null, token = null) {
  return new Promise((resolve, reject) => {
    const postData = body ? JSON.stringify(body) : '';
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const start = Date.now();
    const req = http.request(
      {
        hostname: BASE_HOST,
        port: PORT,
        path,
        method,
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          const duration = Date.now() - start;
          try {
            const parsed = JSON.parse(data);
            resolve({ status: res.statusCode, data: parsed, duration });
          } catch {
            resolve({ status: res.statusCode, raw: data, duration });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

function assert(condition, message) {
  if (!condition) {
    console.error(`  ❌ [FAIL] ${message}`);
    process.exit(1);
  }
  console.log(`  ✅ [PASS] ${message}`);
}

async function runTests() {
  console.log('====================================================');
  console.log('HMS Reception Appointments E2E Verification Suite');
  console.log('====================================================\n');

  let token = '';
  let testDoctor = null;
  let testPatient = null;
  let bookedAppointmentId = '';

  try {
    // 1. Authenticate as Receptionist
    console.log('1. Authenticating as Receptionist:');
    const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'reception@hms.com',
      password: 'Password123!',
    });
    assert(loginRes.status === 200, 'Receptionist login successful');
    token = loginRes.data.data.token || loginRes.data.data.accessToken;

    // 2. Fetch Master Data (Doctors & Patients)
    console.log('\n2. Retrieving Master Data:');
    const docsRes = await makeRequest('/api/v1/reception/doctors', 'GET', null, token);
    assert(docsRes.status === 200, 'Retrieved active doctors master data');
    const doctors = Array.isArray(docsRes.data.data) ? docsRes.data.data : (docsRes.data.data?.doctors || docsRes.data?.doctors || []);
    assert(doctors.length > 0, `Found ${doctors.length} active doctors`);
    testDoctor = doctors[0];
    console.log(`  ✅ Selected test doctor: Dr. ${testDoctor.firstName} ${testDoctor.lastName} (${testDoctor.department})`);

    const ptsRes = await makeRequest('/api/v1/reception/patients?limit=1', 'GET', null, token);
    assert(ptsRes.status === 200, 'Retrieved active patients');
    const patients = ptsRes.data.data?.patients || [];
    assert(patients.length > 0, 'Found registered patients');
    testPatient = patients[0];
    console.log(`  ✅ Selected test patient: ${testPatient.name} (${testPatient.patientId})`);

    // 3. Test Summary Endpoint (/appointments/summary)
    console.log('\n3. Testing Database-Driven Appointments Summary:');
    const summaryRes = await makeRequest('/api/v1/reception/appointments/summary', 'GET', null, token);
    assert(summaryRes.status === 200, 'Summary endpoint responded HTTP 200');
    const summary = summaryRes.data.data;
    assert(typeof summary.totalToday === 'number', 'Summary contains numeric totalToday count');
    assert(typeof summary.confirmed === 'number', 'Summary contains numeric confirmed count');
    assert(typeof summary.waitingListCount === 'number', 'Summary contains numeric waitingListCount');
    console.log(`  ✅ Today: ${summary.totalToday}, Upcoming: ${summary.upcoming}, Confirmed: ${summary.confirmed}, Waiting List: ${summary.waitingListCount}`);

    // 4. Test Doctor Availability Slots (/appointments/availability)
    console.log('\n4. Testing Doctor Slot Availability Calculation:');
    // Find next working day for the doctor
    const targetDate = new Date();
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    for (let i = 1; i <= 7; i++) {
      targetDate.setDate(targetDate.getDate() + 1);
      const dName = dayNames[targetDate.getDay()];
      if ((testDoctor.availableDays || ['Monday', 'Wednesday', 'Friday']).includes(dName)) {
        break;
      }
    }
    const dateStr = targetDate.toISOString().split('T')[0];

    const availRes = await makeRequest(
      `/api/v1/reception/appointments/availability?doctorId=${testDoctor.id || testDoctor._id}&date=${dateStr}`,
      'GET',
      null,
      token
    );
    assert(availRes.status === 200, 'Doctor availability endpoint responded HTTP 200');
    const availData = availRes.data.data;
    assert(Array.isArray(availData.slots) && availData.slots.length > 0, `Returned ${availData.slots.length} time slots for Dr. ${testDoctor.lastName}`);
    assert(availData.isWorkingDay === true, `Verified ${availData.dayName} is a scheduled working day`);
    console.log(`  ✅ Total Slots: ${availData.totalSlots}, Available Slots: ${availData.availableSlotsCount}`);

    // Select first available slot
    const availableSlot = availData.slots.find((s) => s.isAvailable);
    assert(Boolean(availableSlot), 'Found at least one available booking slot');
    const slotTime = availableSlot.time;
    console.log(`  ✅ Selected open slot: ${slotTime}`);

    // 5. Test Appointment Booking (/appointments)
    console.log('\n5. Testing Front Desk Appointment Booking:');
    const bookRes = await makeRequest(
      '/api/v1/reception/appointments',
      'POST',
      {
        patientId: testPatient.id,
        doctorId: testDoctor.id || testDoctor._id,
        department: testDoctor.department,
        appointmentDate: dateStr,
        appointmentTime: slotTime,
        appointmentType: 'Consultation',
        priority: 'Normal',
        reason: 'Routine health checkup & follow-up',
        notes: 'Front desk intake booking test',
      },
      token
    );
    assert(bookRes.status === 201, `Appointment booked with HTTP 201 (${bookRes.duration}ms)`);
    const booked = bookRes.data.data;
    bookedAppointmentId = booked.id;
    assert(booked.status === 'Confirmed', 'Status initialized to Confirmed');
    assert(booked.appointmentId.startsWith('APT-'), `Assigned human-readable ID: ${booked.appointmentId}`);

    // 6. Test Double-Booking Conflict Prevention (HTTP 409 Conflict)
    console.log('\n6. Testing Conflict Prevention Guardrail:');
    const conflictRes = await makeRequest(
      '/api/v1/reception/appointments',
      'POST',
      {
        patientId: testPatient.id,
        doctorId: testDoctor.id || testDoctor._id,
        department: testDoctor.department,
        appointmentDate: dateStr,
        appointmentTime: slotTime,
        appointmentType: 'Consultation',
        reason: 'Simultaneous duplicate booking attempt',
      },
      token
    );
    assert(conflictRes.status === 409, 'Duplicate booking rejected with HTTP 409 Conflict');

    // 7. Test Rescheduling Workflow (/appointments/:id/reschedule)
    console.log('\n7. Testing Appointment Rescheduling:');
    // Find second open slot on availability
    const secondSlot = availData.slots.find((s) => s.isAvailable && s.time !== slotTime);
    assert(Boolean(secondSlot), 'Found second slot for rescheduling');
    const reschedRes = await makeRequest(
      `/api/v1/reception/appointments/${bookedAppointmentId}/reschedule`,
      'POST',
      {
        newDate: dateStr,
        newTime: secondSlot.time,
        reason: 'Patient requested afternoon time slot adjustment',
      },
      token
    );
    assert(reschedRes.status === 200, 'Rescheduling succeeded with HTTP 200');
    assert(reschedRes.data.data.status === 'Rescheduled', 'Status updated to Rescheduled');
    assert(reschedRes.data.data.rescheduledHistory?.length > 0, 'Rescheduling history recorded');
    console.log(`  ✅ Rescheduled from ${slotTime} to ${secondSlot.time}`);

    // 8. Test Front-Desk Check-In & OPD Queue Integration (/appointments/:id/check-in)
    console.log('\n8. Testing OPD Check-In & Queue Token Integration:');
    const checkInRes = await makeRequest(
      `/api/v1/reception/appointments/${bookedAppointmentId}/check-in`,
      'POST',
      null,
      token
    );
    assert(checkInRes.status === 200, 'Check-in succeeded with HTTP 200');
    const checkedInData = checkInRes.data.data;
    assert(checkedInData.status === 'Checked In', 'Status updated to Checked In');
    assert(Boolean(checkedInData.opdToken), `Assigned live OPD Queue Token: ${checkedInData.opdToken}`);

    // 9. Test Waiting List Workflow (/appointments/waiting-list)
    console.log('\n9. Testing Waiting List Management:');
    const waitAddRes = await makeRequest(
      '/api/v1/reception/appointments/waiting-list',
      'POST',
      {
        patientId: testPatient.id,
        department: testDoctor.department,
        doctorId: testDoctor.id || testDoctor._id,
        preferredDate: dateStr,
        preferredTimeRange: 'Morning Slot (09:00 - 12:00)',
        priority: 'High',
        notes: 'Priority waiting list entry test',
      },
      token
    );
    assert(waitAddRes.status === 201, 'Patient successfully added to waiting list (HTTP 201)');
    const waitingEntryId = waitAddRes.data.data.id;

    // List waiting entries
    const waitListRes = await makeRequest('/api/v1/reception/appointments/waiting-list', 'GET', null, token);
    assert(waitListRes.status === 200, 'Waiting list retrieval succeeded');
    const waitingEntries = waitListRes.data.data.waitingList || [];
    assert(waitingEntries.some((w) => w.id === waitingEntryId), 'Created waiting entry found in waiting list');

    // Remove waiting entry
    const waitDelRes = await makeRequest(`/api/v1/reception/appointments/waiting-list/${waitingEntryId}`, 'DELETE', null, token);
    assert(waitDelRes.status === 200, 'Waiting list entry successfully deleted (HTTP 200)');

    // 10. Test Cancellation Workflow (/appointments/:id/cancel)
    console.log('\n10. Testing Cancellation Workflow & Slot Release:');
    // Without reason must fail
    const noReasonCancel = await makeRequest(`/api/v1/reception/appointments/${bookedAppointmentId}/cancel`, 'POST', { reason: '' }, token);
    assert(noReasonCancel.status === 400, 'Cancellation without reason rejected with HTTP 400');

    // Cancel with valid reason
    const cancelRes = await makeRequest(
      `/api/v1/reception/appointments/${bookedAppointmentId}/cancel`,
      'POST',
      { reason: 'Patient called to cancel due to personal travel' },
      token
    );
    assert(cancelRes.status === 200, 'Cancellation succeeded with HTTP 200');
    assert(cancelRes.data.data.status === 'Cancelled', 'Status updated to Cancelled');

    // 11. Test Analytics (/appointments/analytics)
    console.log('\n11. Testing Appointments Analytics Aggregation:');
    const analyticsRes = await makeRequest('/api/v1/reception/appointments/analytics', 'GET', null, token);
    assert(analyticsRes.status === 200, 'Analytics endpoint responded HTTP 200');
    const analytics = analyticsRes.data.data;
    assert(typeof analytics.totalAppointments === 'number', 'Contains numeric totalAppointments');
    assert(Array.isArray(analytics.statusBreakdown), 'Contains status breakdown aggregation');
    assert(Array.isArray(analytics.departmentDistribution), 'Contains department distribution');
    console.log(`  ✅ Completion Rate: ${analytics.completionRate}, Cancellation Rate: ${analytics.cancellationRate}`);

    // 12. Test RBAC Security
    console.log('\n12. Testing RBAC Security & Authentication:');
    const unauthRes = await makeRequest('/api/v1/reception/appointments', 'GET');
    assert(unauthRes.status === 401, 'Unauthenticated request blocked with HTTP 401 Unauthorized');

    console.log('\n====================================================');
    console.log('Summary: ALL 12 Reception Appointments E2E Tests Passed! 🎉');
    console.log('====================================================');
  } catch (error) {
    console.error('\n❌ E2E TEST FAILED:', error.message);
    process.exit(1);
  }
}

runTests();
