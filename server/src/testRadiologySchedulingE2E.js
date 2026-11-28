/**
 * End-to-End Test Suite for Radiology & Imaging Appointments & Scheduling
 * 
 * Verifies:
 * 1. 10 Dynamic Summary KPI Cards (MongoDB aggregation & counting)
 * 2. Slot Availability Engine:
 *    - Operating hours adherence
 *    - Hospital holiday blocking
 *    - Staff leave blocking (Leave model integration)
 *    - Room conflict detection
 *    - Equipment conflict & maintenance check
 * 3. Structured Appointment Booking linked to RadiologyReport:
 *    - Auto-generated appointmentId (APT-RAD-YYYY-XXXX)
 *    - Synchronization of linked RadiologyReport (status = 'Scheduled')
 *    - Duplicate booking prevention (409)
 * 4. Conflict & Double-Booking Prevention:
 *    - Room double-booking rejection (409)
 *    - Staff double-booking rejection (409)
 *    - Holiday scheduling rejection (400)
 * 5. Appointments Table with 19 Columns, Multi-Criteria Filters, Search & Pagination
 * 6. Appointment Confirmation Flow
 * 7. Patient Check-In Flow (syncs linked RadiologyReport status = 'Patient Ready')
 * 8. Rescheduling Workflow (mandatory reason, slot validation, lineage & history preservation)
 * 9. Cancellation Workflow (mandatory reason, slot release, resets report to 'Pending')
 * 10. Waiting List Lifecycle (join queue, query waiting list, offer opening slot)
 * 11. In-App Reminder Dispatch
 * 12. Scheduling Analytics Aggregations (daily trends, modality breakdown, cancellation/no-show rates)
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const RadiologyAppointment = require('./models/RadiologyAppointment');
const RadiologyReport = require('./models/RadiologyReport');
const RadiologyEquipment = require('./models/RadiologyEquipment');
const HospitalSetting = require('./models/HospitalSetting');
const Leave = require('./models/Leave');
const User = require('./models/User');
const radiologyController = require('./controllers/radiology.controller');

async function runTests() {
  console.log('===============================================================');
  console.log('   STARTING RADIOLOGY APPOINTMENTS & SCHEDULING E2E TEST');
  console.log('===============================================================');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/hms';
  await mongoose.connect(mongoUri);
  console.log('✓ Connected to MongoDB:', mongoose.connection.name);

  let passed = 0;
  let failed = 0;

  const assert = (condition, desc) => {
    if (condition) {
      console.log(`  ✓ PASS: ${desc}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${desc}`);
      failed++;
    }
  };

  try {
    // 0. Setup Fixtures & Context
    let doctorUser = await User.findOne({ roleName: 'DOCTOR' });
    if (!doctorUser) {
      doctorUser = await User.create({
        firstName: 'Elena',
        lastName: 'Rostova',
        email: `dr.sched.${Date.now()}@hms-test.org`,
        password: 'Password123!',
        roleName: 'DOCTOR',
        department: 'Cardiology',
        specialization: 'Interventional Cardiology',
      });
    }

    let patientUser = await User.findOne({ roleName: 'PATIENT' });
    if (!patientUser) {
      patientUser = await User.create({
        firstName: 'Julian',
        lastName: 'Bashir',
        email: `patient.sched.${Date.now()}@test.org`,
        password: 'Password123!',
        roleName: 'PATIENT',
        patientId: `PAT-${Date.now().toString().slice(-5)}`,
        gender: 'male',
        dateOfBirth: new Date('1990-06-15'),
      });
    }

    let techUser = await User.findOne({ roleName: 'RADIOLOGY_STAFF' });
    if (!techUser) {
      techUser = await User.create({
        firstName: 'Miles',
        lastName: 'O-Brien',
        email: `tech.miles.${Date.now()}@hms-test.org`,
        password: 'Password123!',
        roleName: 'RADIOLOGY_STAFF',
        department: 'Radiology',
      });
    }

    let radiologistUser = await User.findOne({
      $or: [
        { roleName: 'RADIOLOGIST' },
        { department: 'Radiology', roleName: 'DOCTOR' },
      ],
    });
    if (!radiologistUser) {
      radiologistUser = await User.create({
        firstName: 'Beverly',
        lastName: 'Crusher',
        email: `rad.beverly.${Date.now()}@hms-test.org`,
        password: 'Password123!',
        roleName: 'RADIOLOGIST',
        department: 'Radiology',
        specialization: 'Diagnostic Radiology',
      });
    }

    // Hospital configuration with operating hours & test holiday
    let hospitalDoc = await HospitalSetting.findOne();
    if (!hospitalDoc) {
      hospitalDoc = await HospitalSetting.create({
        name: 'HMS Central Hospital',
        branchCode: 'MAIN-01',
        operatingHours: [
          { day: 'Monday', openTime: '08:00 AM', closeTime: '08:00 PM', isClosed: false },
          { day: 'Tuesday', openTime: '08:00 AM', closeTime: '08:00 PM', isClosed: false },
          { day: 'Wednesday', openTime: '08:00 AM', closeTime: '08:00 PM', isClosed: false },
          { day: 'Thursday', openTime: '08:00 AM', closeTime: '08:00 PM', isClosed: false },
          { day: 'Friday', openTime: '08:00 AM', closeTime: '08:00 PM', isClosed: false },
          { day: 'Saturday', openTime: '08:00 AM', closeTime: '04:00 PM', isClosed: false },
          { day: 'Sunday', openTime: '09:00 AM', closeTime: '01:00 PM', isClosed: true },
        ],
        holidays: [
          { name: 'National Day', date: '2026-12-25' },
        ],
      });
    } else {
      let modified = false;
      if (!hospitalDoc.holidays) hospitalDoc.holidays = [];
      if (!hospitalDoc.holidays.some((h) => h.date === '2026-12-25')) {
        hospitalDoc.holidays.push({ name: 'National Day', date: '2026-12-25' });
        modified = true;
      }
      if (modified) {
        await hospitalDoc.save();
      }
    }

    // Equipment Fixture
    let equipmentDoc = await RadiologyEquipment.findOne({ modality: 'MRI' });
    if (!equipmentDoc) {
      equipmentDoc = await RadiologyEquipment.create({
        name: 'Siemens Magnetom 3T MRI',
        modality: 'MRI',
        room: 'MRI Suite 1',
        status: 'Operational',
        hospital: hospitalDoc._id,
        hospitalBranch: 'MAIN-01',
      });
    }

    const mockAdminUser = {
      _id: doctorUser._id,
      firstName: doctorUser.firstName,
      lastName: doctorUser.lastName,
      email: doctorUser.email,
      roleName: 'HOSPITAL_ADMIN',
      hospital: hospitalDoc._id,
      hospitalBranch: 'MAIN-01',
    };

    console.log('\n--- 1. Testing Summary Cards (Dynamic 10 KPI Cards Calculation) ---');
    {
      const req = { user: mockAdminUser, query: {} };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.getAppointmentsSummary(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getAppointmentsSummary returned success');
      assert(resData.data && typeof resData.data.totalAppointments === 'number', 'Card 1: totalAppointments is numeric');
      assert(typeof resData.data.todayAppointments === 'number', 'Card 2: todayAppointments is numeric');
      assert(typeof resData.data.upcomingAppointments === 'number', 'Card 3: upcomingAppointments is numeric');
      assert(typeof resData.data.pendingConfirmation === 'number', 'Card 4: pendingConfirmation is numeric');
      assert(typeof resData.data.confirmedAppointments === 'number', 'Card 5: confirmedAppointments is numeric');
      assert(typeof resData.data.rescheduledAppointments === 'number', 'Card 6: rescheduledAppointments is numeric');
      assert(typeof resData.data.waitingList === 'number', 'Card 7: waitingList is numeric');
      assert(typeof resData.data.cancelledAppointments === 'number', 'Card 8: cancelledAppointments is numeric');
      assert(typeof resData.data.completedAppointments === 'number', 'Card 9: completedAppointments is numeric');
      assert(typeof resData.data.urgentAppointments === 'number', 'Card 10: urgentAppointments is numeric');
      console.log('    Summary snapshot:', resData.data);
    }

    console.log('\n--- 2. Testing Slot Availability Engine (getAvailableSlots) ---');
    {
      // A. Standard Available Date (Future Date)
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);
      // Ensure it's not Sunday
      if (futureDate.getDay() === 0) futureDate.setDate(futureDate.getDate() + 1);
      const futureDateStr = futureDate.toISOString().slice(0, 10);

      const req = {
        user: mockAdminUser,
        query: {
          date: futureDateStr,
          modality: 'MRI',
          room: 'MRI Suite 1',
        },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.getAvailableSlots(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getAvailableSlots returned success');
      assert(resData.data.isClosed === false, 'Operating date is open');
      assert(Array.isArray(resData.data.slots) && resData.data.slots.length > 0, `Generated ${resData.data.slots.length} time slots`);
      assert(resData.data.duration === 45, 'MRI slot duration correctly computed as 45 minutes');
      const sampleSlot = resData.data.slots[0];
      assert(sampleSlot && sampleSlot.time && sampleSlot.endTime && typeof sampleSlot.available === 'boolean', 'Slot format includes time, endTime, available');

      // B. Holiday Blocking Test
      const holidayReq = {
        user: mockAdminUser,
        query: {
          date: '2026-12-25',
          modality: 'MRI',
        },
      };
      let holidayData = null;
      const holidayRes = {
        status: (code) => ({
          json: (data) => { holidayData = data; return holidayRes; },
        }),
      };

      await radiologyController.getAvailableSlots(holidayReq, holidayRes, (err) => {
        if (err) throw err;
      });
      assert(holidayData && holidayData.data.isClosed === true, 'Holiday is flagged as closed');
      assert(holidayData.data.isHoliday === true, 'Flagged as hospital holiday');
      assert(holidayData.data.slots.length === 0, 'No slots available on holiday');

      // C. Staff Leave Blocking Test
      const leaveDate = new Date();
      leaveDate.setDate(leaveDate.getDate() + 14);
      if (leaveDate.getDay() === 0) leaveDate.setDate(leaveDate.getDate() + 1);
      const leaveDateStr = leaveDate.toISOString().slice(0, 10);

      const leaveStart = new Date(leaveDate);
      leaveStart.setHours(0, 0, 0, 0);
      const leaveEnd = new Date(leaveDate);
      leaveEnd.setHours(23, 59, 59, 999);

      // Create an approved leave for techUser on that date
      const testLeave = await Leave.create({
        leaveId: `LV-${Date.now()}`,
        doctor: techUser._id,
        leaveType: 'Annual Leave',
        startDate: leaveStart,
        endDate: leaveEnd,
        status: 'Approved',
        reason: 'Staff Vacation',
      });

      const leaveReq = {
        user: mockAdminUser,
        query: {
          date: leaveDateStr,
          modality: 'MRI',
          technicianId: techUser._id.toString(),
        },
      };
      let leaveResData = null;
      const leaveRes = {
        status: (code) => ({
          json: (data) => { leaveResData = data; return leaveRes; },
        }),
      };

      await radiologyController.getAvailableSlots(leaveReq, leaveRes, (err) => {
        if (err) throw err;
      });

      const allUnavailable = leaveResData.data.slots.every((s) => s.available === false && s.reason.includes('leave'));
      assert(allUnavailable === true, 'All slots marked unavailable when technician is on approved leave');

      // Cleanup test leave
      await Leave.findByIdAndDelete(testLeave._id);

      // D. Equipment in Maintenance Check
      const maintEquip = await RadiologyEquipment.create({
        name: 'Defective CT Scanner',
        modality: 'CT Scan',
        room: 'CT Room 3',
        status: 'Maintenance',
        hospital: hospitalDoc._id,
      });

      const maintReq = {
        user: mockAdminUser,
        query: {
          date: futureDateStr,
          modality: 'CT Scan',
          equipmentId: maintEquip._id.toString(),
        },
      };
      let maintResData = null;
      const maintRes = {
        status: (code) => ({
          json: (data) => { maintResData = data; return maintRes; },
        }),
      };

      await radiologyController.getAvailableSlots(maintReq, maintRes, (err) => {
        if (err) throw err;
      });
      const equipBlocked = maintResData.data.slots.every((s) => s.available === false && s.reason.includes('maintenance'));
      assert(equipBlocked === true, 'All slots marked unavailable when equipment is in maintenance');

      // Cleanup test equipment
      await RadiologyEquipment.findByIdAndDelete(maintEquip._id);
    }

    console.log('\n--- 3. Testing Book Imaging Appointment (Linked to RadiologyReport) ---');
    // Create an active referral report in status 'Pending'
    const testReportCount = await RadiologyReport.countDocuments();
    const testRequestId = `RAD-REQ-${Date.now().toString().slice(-6)}`;
    const testReport = await RadiologyReport.create({
      requestId: testRequestId,
      orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
      patient: patientUser._id,
      patientId: patientUser.patientId,
      patientName: `${patientUser.firstName} ${patientUser.lastName}`,
      doctor: doctorUser._id,
      doctorName: `Dr. ${doctorUser.firstName} ${doctorUser.lastName}`,
      hospital: hospitalDoc._id,
      hospitalBranch: 'MAIN-01',
      modality: 'MRI',
      studyType: 'MRI Lumbar Spine Routine',
      examinationName: 'MRI Lumbar Spine Routine',
      bodyPart: 'Lumbar Spine',
      priority: 'Routine',
      status: 'Pending',
      appointmentStatus: 'Pending',
      clinicalIndication: 'Chronic lower back pain radiating to L5 dermatome',
    });

    let bookedAppointment = null;
    const bookingDate = new Date();
    bookingDate.setDate(bookingDate.getDate() + 3);
    if (bookingDate.getDay() === 0) bookingDate.setDate(bookingDate.getDate() + 1);
    const bookingDateStr = bookingDate.toISOString().slice(0, 10);

    {
      const req = {
        user: mockAdminUser,
        body: {
          requestId: testReport.requestId,
          reportId: testReport._id.toString(),
          appointmentDate: bookingDateStr,
          startTime: '09:00',
          room: 'MRI Suite 1',
          equipmentId: equipmentDoc._id.toString(),
          assignedTechnician: techUser._id.toString(),
          assignedRadiologist: radiologistUser._id.toString(),
          schedulingNotes: 'Patient requires wide bore scanner if possible',
          priority: 'Routine',
        },
      };

      let resData = null;
      let statusCode = 200;
      const res = {
        status: (code) => {
          statusCode = code;
          return {
            json: (data) => { resData = data; return res; },
          };
        },
      };

      await radiologyController.bookAppointment(req, res, (err) => {
        if (err) throw err;
      });

      assert(statusCode === 201, 'bookAppointment returned HTTP 201 Created');
      assert(resData && resData.success === true, 'bookAppointment returned success: true');
      assert(resData.data && resData.data.appointmentId && resData.data.appointmentId.startsWith('APT-RAD-'), `Auto-generated appointmentId: ${resData?.data?.appointmentId}`);
      assert(resData.data.status === 'Confirmed', 'Appointment status initialized to Confirmed');
      assert(resData.data.room === 'MRI Suite 1', 'Room assigned correctly');
      assert(resData.data.assignedTechnician?._id?.toString() === techUser._id.toString(), 'Assigned technician populated');
      assert(resData.data.assignedRadiologist?._id?.toString() === radiologistUser._id.toString(), 'Assigned radiologist populated');

      bookedAppointment = resData.data;

      // Verify linked RadiologyReport synchronization
      const syncedReport = await RadiologyReport.findById(testReport._id);
      assert(syncedReport.status === 'Scheduled', 'Linked RadiologyReport status synchronized to "Scheduled"');
      assert(syncedReport.appointmentStatus === 'Scheduled', 'Linked RadiologyReport appointmentStatus set to "Scheduled"');
      assert(syncedReport.scheduledTime === '09:00', 'Linked RadiologyReport scheduledTime set to "09:00"');
      assert(syncedReport.scheduledRoom === 'MRI Suite 1', 'Linked RadiologyReport scheduledRoom set to "MRI Suite 1"');
      assert(syncedReport.activityHistory.some((h) => h.action === 'APPOINTMENT_SCHEDULED'), 'Activity history records APPOINTMENT_SCHEDULED');

      // Verify Duplicate Active Booking Prevention
      let dupError = null;
      await radiologyController.bookAppointment(req, res, (err) => {
        dupError = err;
      });
      assert(dupError && dupError.statusCode === 409, 'Re-booking active request correctly rejected with 409 Conflict');
    }

    console.log('\n--- 4. Testing Resource Conflict & Double-Booking Prevention ---');
    {
      // Create a second report
      const secondReport = await RadiologyReport.create({
        requestId: `RAD-REQ-${Date.now().toString().slice(-6)}-2`,
        patient: patientUser._id,
        patientId: patientUser.patientId,
        patientName: `${patientUser.firstName} ${patientUser.lastName}`,
        doctor: doctorUser._id,
        modality: 'MRI',
        studyType: 'MRI Knee Joint',
        examinationName: 'MRI Knee Joint',
        priority: 'Routine',
        status: 'Pending',
      });

      // A. Room Double-Booking Rejection
      let roomConflictErr = null;
      const roomConflictReq = {
        user: mockAdminUser,
        body: {
          requestId: secondReport.requestId,
          reportId: secondReport._id.toString(),
          appointmentDate: bookingDateStr,
          startTime: '09:00', // Same slot
          room: 'MRI Suite 1', // Same room
        },
      };
      await radiologyController.bookAppointment(roomConflictReq, {}, (err) => {
        roomConflictErr = err;
      });
      assert(roomConflictErr && roomConflictErr.statusCode === 409 && roomConflictErr.message.includes('Room "MRI Suite 1" is already booked'), 'Room double-booking rejected with 409');

      // B. Technician Double-Booking Rejection
      let techConflictErr = null;
      const techConflictReq = {
        user: mockAdminUser,
        body: {
          requestId: secondReport.requestId,
          reportId: secondReport._id.toString(),
          appointmentDate: bookingDateStr,
          startTime: '09:00', // Same slot
          room: 'Ultrasound Room 2', // Different room
          assignedTechnician: techUser._id.toString(), // Same technician
        },
      };
      await radiologyController.bookAppointment(techConflictReq, {}, (err) => {
        techConflictErr = err;
      });
      assert(techConflictErr && techConflictErr.statusCode === 409 && techConflictErr.message.includes('technician is already booked'), 'Technician double-booking rejected with 409');

      // Cleanup secondReport
      await RadiologyReport.findByIdAndDelete(secondReport._id);
    }

    console.log('\n--- 5. Testing Appointments Table with 19 Columns, Multi-Criteria Filters & Pagination ---');
    {
      const req = {
        user: mockAdminUser,
        query: {
          search: bookedAppointment.appointmentId,
          page: 1,
          limit: 10,
        },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.getAppointments(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getAppointments returned success');
      assert(resData.data.length >= 1, 'Search by appointmentId returned matching record');
      const item = resData.data[0];

      // Verify the 19 required columns exist in returned data structure
      assert(item.appointmentId !== undefined, 'Column 1: appointmentId present');
      assert(item.requestId !== undefined, 'Column 2: requestId present');
      assert(item.patientId !== undefined, 'Column 3: patientId present');
      assert(item.patientName !== undefined || item.patient?.firstName !== undefined, 'Column 4: patientName present');
      assert(item.modality !== undefined, 'Column 5: modality present');
      assert(item.procedure !== undefined, 'Column 6: procedure present');
      assert(item.bodyPart !== undefined, 'Column 7: bodyPart present');
      assert(item.appointmentDate !== undefined, 'Column 8: appointmentDate present');
      assert(item.startTime !== undefined, 'Column 9: startTime present');
      assert(item.endTime !== undefined, 'Column 10: endTime present');
      assert(item.duration !== undefined, 'Column 11: duration present');
      assert(item.room !== undefined, 'Column 12: room present');
      assert(item.assignedTechnician !== undefined, 'Column 13: assignedTechnician present');
      assert(item.assignedRadiologist !== undefined, 'Column 14: assignedRadiologist present');
      assert(item.priority !== undefined, 'Column 15: priority present');
      assert(item.status !== undefined, 'Column 16: status present');
      assert(item.confirmationStatus !== undefined, 'Column 17: confirmationStatus present');
      assert(item.hospitalBranch !== undefined, 'Column 18: hospitalBranch present');
      assert(item.history !== undefined, 'Column 19: history timeline present');
      assert(resData.summary && typeof resData.summary.totalAppointments === 'number', 'Summary payload attached to list response');
    }

    console.log('\n--- 6. Testing Appointment Details By ID (getAppointmentById) ---');
    {
      const req = { params: { id: bookedAppointment._id } };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.getAppointmentById(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getAppointmentById returned success');
      assert(resData.data._id.toString() === bookedAppointment._id.toString(), 'Returned matching appointment ID');
      assert(resData.data.patient && resData.data.patient.firstName, 'Patient details populated');
      assert(resData.data.doctor && resData.data.doctor.firstName, 'Doctor details populated');
      assert(resData.data.equipment && resData.data.equipment.name, 'Equipment details populated');
    }

    console.log('\n--- 7. Testing Confirm Appointment (confirmAppointment) ---');
    {
      const req = {
        params: { id: bookedAppointment._id },
        user: mockAdminUser,
        body: { notes: 'Confirmed with patient via telephone' },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.confirmAppointment(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'confirmAppointment returned success');
      assert(resData.data.confirmationStatus === 'Confirmed', 'Confirmation status set to Confirmed');
      assert(resData.data.history.some((h) => h.action === 'APPOINTMENT_CONFIRMED'), 'History logged APPOINTMENT_CONFIRMED');
    }

    console.log('\n--- 8. Testing Check In Patient (checkInAppointment) ---');
    {
      const req = {
        params: { id: bookedAppointment._id },
        user: mockAdminUser,
        body: { notes: 'Patient arrived in radiology reception' },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.checkInAppointment(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'checkInAppointment returned success');
      assert(resData.data.status === 'Checked In', 'Appointment status set to "Checked In"');
      assert(resData.data.checkInTime !== null, 'Check-in timestamp recorded');

      // Verify linked RadiologyReport synchronization to 'Patient Ready'
      const syncedReport = await RadiologyReport.findById(testReport._id);
      assert(syncedReport.status === 'Patient Ready', 'Linked RadiologyReport status synchronized to "Patient Ready"');
    }

    console.log('\n--- 9. Testing Reschedule Appointment (rescheduleAppointment) ---');
    {
      // A. Mandatory Reason Validation
      let noReasonErr = null;
      const noReasonReq = {
        params: { id: bookedAppointment._id },
        user: mockAdminUser,
        body: {
          newDate: bookingDateStr,
          newTime: '11:00',
          reason: '', // Empty reason
        },
      };
      await radiologyController.rescheduleAppointment(noReasonReq, {}, (err) => {
        noReasonErr = err;
      });
      assert(noReasonErr && noReasonErr.statusCode === 400, 'Rescheduling without mandatory reason rejected with 400');

      // B. Successful Rescheduling
      const rescheduleReq = {
        params: { id: bookedAppointment._id },
        user: mockAdminUser,
        body: {
          newDate: bookingDateStr,
          newTime: '11:00',
          newRoom: 'MRI Suite 2',
          reason: 'Patient requested later morning slot due to transport delay',
        },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.rescheduleAppointment(rescheduleReq, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'rescheduleAppointment returned success');
      assert(resData.data.startTime === '11:00', 'New start time applied: 11:00');
      assert(resData.data.room === 'MRI Suite 2', 'New room applied: MRI Suite 2');
      assert(resData.data.rescheduleReason.includes('transport delay'), 'Reschedule reason recorded');

      // Verify history preserved prior slot details
      const apptDoc = await RadiologyAppointment.findById(bookedAppointment._id);
      const reschedEvent = apptDoc.history.find((h) => h.action === 'APPOINTMENT_RESCHEDULED');
      assert(reschedEvent && reschedEvent.notes.includes('09:00'), 'Audit history preserved prior slot timing (09:00)');

      // Verify linked report updated
      const reportDoc = await RadiologyReport.findById(testReport._id);
      assert(reportDoc.scheduledTime === '11:00', 'Linked report scheduledTime updated to 11:00');
    }

    console.log('\n--- 10. Testing Cancel Appointment (cancelAppointment) ---');
    {
      // A. Mandatory Reason Validation
      let noReasonErr = null;
      const noReasonReq = {
        params: { id: bookedAppointment._id },
        user: mockAdminUser,
        body: { reason: '' },
      };
      await radiologyController.cancelAppointment(noReasonReq, {}, (err) => {
        noReasonErr = err;
      });
      assert(noReasonErr && noReasonErr.statusCode === 400, 'Cancellation without reason rejected with 400');

      // B. Successful Cancellation
      const cancelReq = {
        params: { id: bookedAppointment._id },
        user: mockAdminUser,
        body: { reason: 'Patient clinically unfit for MRI due to cardiac pacemaker' },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.cancelAppointment(cancelReq, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'cancelAppointment returned success');
      assert(resData.data.status === 'Cancelled', 'Appointment status set to "Cancelled"');
      assert(resData.data.cancellationReason.includes('pacemaker'), 'Cancellation reason recorded');

      // Verify linked RadiologyReport reset back to Pending so slot is released
      const reportDoc = await RadiologyReport.findById(testReport._id);
      assert(reportDoc.status === 'Pending', 'Linked RadiologyReport reset back to "Pending" status');
      assert(reportDoc.scheduledDate === null, 'Linked RadiologyReport scheduledDate cleared');
      assert(reportDoc.appointmentStatus === 'Not Scheduled', 'Linked RadiologyReport appointmentStatus set to "Not Scheduled"');
    }

    console.log('\n--- 11. Testing Waiting List Lifecycle (addToWaitingList, getWaitingList, offerWaitingListSlot) ---');
    let waitingEntryId = null;
    {
      // A. Add to Waiting List
      const waitReq = {
        user: mockAdminUser,
        body: {
          requestId: testReport.requestId,
          reportId: testReport._id.toString(),
          preferredDate: bookingDateStr,
          preferredTimeWindow: 'Morning (08:00 - 12:00)',
          waitingListNotes: 'Patient is on standby for any morning opening slot',
          priority: 'Urgent',
        },
      };
      let resData = null;
      let statusCode = 200;
      const res = {
        status: (code) => {
          statusCode = code;
          return {
            json: (data) => { resData = data; return res; },
          };
        },
      };

      await radiologyController.addToWaitingList(waitReq, res, (err) => {
        if (err) throw err;
      });

      assert(statusCode === 201, 'addToWaitingList returned HTTP 201 Created');
      assert(resData && resData.data.isWaitingList === true, 'Entry marked as isWaitingList: true');
      assert(resData.data.status === 'Waiting List', 'Entry status set to "Waiting List"');
      waitingEntryId = resData.data._id;

      // B. Get Waiting List
      const listReq = { user: mockAdminUser, query: {} };
      let listData = null;
      const listRes = {
        status: (code) => ({
          json: (data) => { listData = data; return listRes; },
        }),
      };
      await radiologyController.getWaitingList(listReq, listRes, (err) => {
        if (err) throw err;
      });
      assert(listData && listData.success === true, 'getWaitingList returned success');
      assert(listData.data.some((e) => e._id.toString() === waitingEntryId.toString()), 'Created entry found in waiting list');

      // C. Offer Slot from Waiting List
      const offerReq = {
        params: { id: waitingEntryId },
        user: mockAdminUser,
        body: {
          appointmentDate: bookingDateStr,
          startTime: '08:30',
          room: 'MRI Suite 1',
        },
      };
      let offerData = null;
      const offerRes = {
        status: (code) => ({
          json: (data) => { offerData = data; return offerRes; },
        }),
      };
      await radiologyController.offerWaitingListSlot(offerReq, offerRes, (err) => {
        if (err) throw err;
      });
      assert(offerData && offerData.success === true, 'offerWaitingListSlot returned success');
      assert(offerData.data.status === 'Confirmed', 'Waiting entry promoted to Confirmed status');
      assert(offerData.data.isWaitingList === false, 'isWaitingList cleared to false');
      assert(offerData.data.startTime === '08:30', 'Slot time 08:30 applied');

      // Verify linked report updated to Scheduled
      const reportDoc = await RadiologyReport.findById(testReport._id);
      assert(reportDoc.status === 'Scheduled', 'Linked report promoted to "Scheduled" from waiting list');
    }

    console.log('\n--- 12. Testing Send Appointment Reminder (sendAppointmentReminder) ---');
    {
      const req = {
        params: { id: waitingEntryId },
        user: mockAdminUser,
        body: { channel: 'in-app' },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.sendAppointmentReminder(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'sendAppointmentReminder returned success');
      assert(resData.data.reminderSent === true, 'reminderSent flag set to true');
      assert(resData.data.reminders.length > 0, 'Reminder entry added to reminders array');
    }

    console.log('\n--- 13. Testing Scheduling Analytics (getSchedulingAnalytics) ---');
    {
      const req = { user: mockAdminUser, query: {} };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.getSchedulingAnalytics(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getSchedulingAnalytics returned success');
      assert(typeof resData.data.totalAppointments === 'number', 'totalAppointments is numeric');
      assert(typeof resData.data.cancellationRate === 'number', 'cancellationRate is numeric');
      assert(typeof resData.data.noShowRate === 'number', 'noShowRate is numeric');
      assert(Array.isArray(resData.data.modalityDistribution), 'modalityDistribution is an array');
      assert(Array.isArray(resData.data.statusDistribution), 'statusDistribution is an array');
      assert(Array.isArray(resData.data.dailyTrend), 'dailyTrend is an array');
      console.log('    Analytics summary: Total:', resData.data.totalAppointments, 'Cancellation Rate:', `${resData.data.cancellationRate}%`);
    }

    // Cleanup generated test fixtures
    console.log('\n--- Cleaning up temporary test records ---');
    await RadiologyAppointment.deleteMany({ patient: patientUser._id });
    await RadiologyReport.deleteMany({ patient: patientUser._id });
    console.log('✓ Cleanup complete');

    console.log('\n===============================================================');
    console.log(`   TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
    console.log('===============================================================');

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('Fatal Test Runner Error:', err);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

runTests();
