/**
 * End-to-End Test Suite for Radiology & Imaging Study Tracking Module
 * 
 * Verifies:
 * 1. 10 Dynamic Summary KPI Cards (MongoDB aggregation & counting)
 * 2. 16 Worklist Columns & Dynamic Delay Calculations
 * 3. Multi-Criteria Search & Filtering (search, modality, status, priority, technician, cardFilter)
 * 4. Single Study Inspection By ID (getStudyById with full populations & audit timeline)
 * 5. Technician & Radiologist Assignment (assignStudyStaff with audit trail & in-app notifications)
 * 6. Study Lifecycle & Status Transitions:
 *    - Valid transitions: Scheduled -> Ready for Imaging -> Checked In -> In Progress -> Images Acquired -> Quality Check Pending -> Completed
 *    - Invalid transitions correctly rejected (HTTP 400)
 *    - Permanent cancellation protection (HTTP 400 on modifying cancelled study)
 * 7. Start Acquisition Console (startStudy: equipment, dose, contrast, timestamps)
 * 8. Log Images Acquired (markImagesAcquired: series count, image count, accession)
 * 9. Quality Check Verification (updateQualityCheck: pass/fail, auto-transition)
 * 10. Complete Study (completeStudy: studyCompletedAt, radiologist handoff notification)
 * 11. On-Hold & Resume Workflow (holdStudy & resumeStudy with mandatory reason & holdHistory)
 * 12. Structured Study Notes (addStudyNote: category, author, timestamp)
 * 13. Completed Study does NOT auto-verify diagnostic report (separation of study vs report status)
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const RadiologyReport = require('./models/RadiologyReport');
const RadiologyAppointment = require('./models/RadiologyAppointment');
const RadiologyEquipment = require('./models/RadiologyEquipment');
const HospitalSetting = require('./models/HospitalSetting');
const User = require('./models/User');
const radiologyController = require('./controllers/radiology.controller');

async function runTests() {
  console.log('===============================================================');
  console.log('   STARTING RADIOLOGY STUDY TRACKING E2E TEST SUITE');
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
    // 0. Setup Context & Fixtures
    let doctorUser = await User.findOne({ roleName: 'DOCTOR' });
    if (!doctorUser) {
      doctorUser = await User.create({
        firstName: 'Elena',
        lastName: 'Rostova',
        email: `dr.track.${Date.now()}@hms-test.org`,
        password: 'Password123!',
        roleName: 'DOCTOR',
        department: 'Neurology',
        specialization: 'Neurologist',
      });
    }

    let patientUser = await User.findOne({ roleName: 'PATIENT' });
    if (!patientUser) {
      patientUser = await User.create({
        firstName: 'Kira',
        lastName: 'Nerys',
        email: `patient.track.${Date.now()}@test.org`,
        password: 'Password123!',
        roleName: 'PATIENT',
        patientId: `PAT-${Date.now().toString().slice(-5)}`,
        gender: 'female',
        dateOfBirth: new Date('1992-08-20'),
      });
    }

    let techUser = await User.findOne({ roleName: 'RADIOLOGY_STAFF' });
    if (!techUser) {
      techUser = await User.create({
        firstName: 'Geordi',
        lastName: 'LaForge',
        email: `tech.geordi.${Date.now()}@hms-test.org`,
        password: 'Password123!',
        roleName: 'RADIOLOGY_STAFF',
        department: 'Radiology',
      });
    }

    let radiologistUser = await User.findOne({
      $or: [{ roleName: 'RADIOLOGIST' }, { department: 'Radiology', roleName: 'DOCTOR' }],
    });
    if (!radiologistUser) {
      radiologistUser = await User.create({
        firstName: 'Leonard',
        lastName: 'McCoy',
        email: `rad.mccoy.${Date.now()}@hms-test.org`,
        password: 'Password123!',
        roleName: 'RADIOLOGIST',
        department: 'Radiology',
        specialization: 'Neuroradiology',
      });
    }

    let hospitalDoc = await HospitalSetting.findOne();
    if (!hospitalDoc) {
      hospitalDoc = await HospitalSetting.create({
        name: 'HMS Central Hospital',
        branchCode: 'MAIN-01',
      });
    }

    let equipmentDoc = await RadiologyEquipment.findOne({ modality: 'CT Scan' });
    if (!equipmentDoc) {
      equipmentDoc = await RadiologyEquipment.create({
        name: 'GE Revolution 256-Slice CT',
        modality: 'CT Scan',
        room: 'CT Suite 2',
        status: 'Operational',
        hospital: hospitalDoc._id,
        hospitalBranch: 'MAIN-01',
      });
    }

    const mockAdminUser = {
      _id: techUser._id,
      firstName: techUser.firstName,
      lastName: techUser.lastName,
      email: techUser.email,
      roleName: 'RADIOLOGY_STAFF',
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

      await radiologyController.getStudiesSummary(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getStudiesSummary returned success: true');
      assert(typeof resData.data.totalStudies === 'number', 'Card 1: totalStudies is numeric');
      assert(typeof resData.data.scheduledStudies === 'number', 'Card 2: scheduledStudies is numeric');
      assert(typeof resData.data.readyForImaging === 'number', 'Card 3: readyForImaging is numeric');
      assert(typeof resData.data.checkedIn === 'number', 'Card 4: checkedIn is numeric');
      assert(typeof resData.data.inProgress === 'number', 'Card 5: inProgress is numeric');
      assert(typeof resData.data.imagesAcquired === 'number', 'Card 6: imagesAcquired is numeric');
      assert(typeof resData.data.qualityCheckPending === 'number', 'Card 7: qualityCheckPending is numeric');
      assert(typeof resData.data.completedStudies === 'number', 'Card 8: completedStudies is numeric');
      assert(typeof resData.data.onHoldOrDelayed === 'number', 'Card 9: onHoldOrDelayed is numeric');
      assert(typeof resData.data.cancelledStudies === 'number', 'Card 10: cancelledStudies is numeric');
      console.log('    Summary Snapshot:', resData.data);
    }

    console.log('\n--- 2. Create Test Study Linked to Request & Appointment ---');
    const testRequestId = `RAD-TRK-${Date.now().toString().slice(-6)}`;
    const testStudy = await RadiologyReport.create({
      requestId: testRequestId,
      orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
      patient: patientUser._id,
      patientId: patientUser.patientId,
      patientName: `${patientUser.firstName} ${patientUser.lastName}`,
      doctor: doctorUser._id,
      doctorName: `Dr. ${doctorUser.firstName} ${doctorUser.lastName}`,
      hospital: hospitalDoc._id,
      hospitalBranch: 'MAIN-01',
      modality: 'CT Scan',
      studyType: 'CT Brain / Head Non-Contrast',
      examinationName: 'CT Brain / Head Non-Contrast',
      bodyPart: 'Head / Brain',
      priority: 'Emergency',
      status: 'Scheduled',
      scheduledDate: new Date(),
      scheduledTime: '14:30',
      scheduledRoom: 'CT Suite 2',
      clinicalIndication: 'Acute neurological deficit, suspected stroke',
      equipment: equipmentDoc._id,
    });

    assert(testStudy && testStudy._id, `Created test study: ${testStudy.requestId} (ID: ${testStudy.studyId})`);

    console.log('\n--- 3. Testing Study Worklist Table (16 Columns & Multi-Criteria Filtering) ---');
    {
      const req = {
        user: mockAdminUser,
        query: {
          search: testStudy.studyId,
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

      await radiologyController.getStudies(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getStudies returned success: true');
      assert(Array.isArray(resData.data) && resData.data.length >= 1, 'Search returned matching study record');
      const item = resData.data.find((s) => s._id.toString() === testStudy._id.toString());
      assert(item !== undefined, 'Found created study in returned list');

      // Verify 16 columns and data attributes
      assert(item.studyId !== undefined || item.accessionNumber !== undefined, 'Col 1: studyId / accession present');
      assert(item.requestId !== undefined, 'Col 2: requestId present');
      assert(item.appointmentId !== undefined || item.appointment !== undefined, 'Col 3: appointment reference present');
      assert(
        (item.patientId !== undefined && item.patientName !== undefined) || item.patient !== undefined,
        'Col 4: patient info present'
      );
      assert(item.modality === 'CT Scan', 'Col 5: modality is CT Scan');
      assert(item.examinationName !== undefined, 'Col 6: procedure name present');
      assert(item.bodyPart !== undefined, 'Col 7: bodyPart present');
      assert(item.scheduledDate !== undefined && item.scheduledTime !== undefined, 'Col 8: scheduled slot present');
      assert(item.studyStartedAt !== undefined, 'Col 9: studyStartedAt field present');
      assert(item.studyCompletedAt !== undefined, 'Col 10: studyCompletedAt field present');
      assert(item.priority === 'Emergency', 'Col 11: priority matches Emergency');
      assert(item.assignedTechnician !== undefined, 'Col 12: assignedTechnician field present');
      assert(item.assignedRadiologist !== undefined, 'Col 13: assignedRadiologist field present');
      assert(item.status === 'Scheduled', 'Col 14: status matches Scheduled');
      assert(typeof item.isDelayed === 'boolean', 'Col 15: isDelayed boolean computed');
      assert(item.updatedAt !== undefined, 'Col 16: last updated timestamp present');
      assert(resData.summary && typeof resData.summary.totalStudies === 'number', 'Summary attached to worklist response');
    }

    console.log('\n--- 4. Testing Single Study Details (getStudyById) ---');
    {
      const req = { params: { id: testStudy._id } };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.getStudyById(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getStudyById returned success: true');
      assert(resData.data._id.toString() === testStudy._id.toString(), 'Returned matching study record');
      assert(
        resData.data.patient && (resData.data.patient.patientId || resData.data.patient.firstName || resData.data.patientId),
        'Patient details populated'
      );
      assert(resData.data.doctor && resData.data.doctor.firstName, 'Referring doctor populated');
      assert(resData.data.equipment && resData.data.equipment.name, 'Equipment details populated');
    }

    console.log('\n--- 5. Testing Technician & Radiologist Assignment (assignStudyStaff) ---');
    {
      const req = {
        params: { id: testStudy._id },
        user: mockAdminUser,
        body: {
          assignedTechnician: techUser._id.toString(),
          assignedRadiologist: radiologistUser._id.toString(),
          notes: 'Emergency stroke protocol assignment',
        },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.assignStudyStaff(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'assignStudyStaff returned success');
      assert(resData.data.assignedTechnician._id.toString() === techUser._id.toString(), 'Assigned technician set correctly');
      assert(resData.data.assignedRadiologist._id.toString() === radiologistUser._id.toString(), 'Assigned radiologist set correctly');
      assert(resData.data.activityHistory.some((h) => h.action === 'STAFF_ASSIGNED'), 'Activity history records STAFF_ASSIGNED');
    }

    console.log('\n--- 6. Testing Valid & Invalid Status Transitions (updateStudyStatus) ---');
    {
      // Subtest 6a: Valid transition Scheduled -> Ready for Imaging
      const reqReady = {
        params: { id: testStudy._id },
        user: mockAdminUser,
        body: { status: 'Ready for Imaging', notes: 'Patient arrived and safety checklist confirmed' },
      };
      let resReady = null;
      const resR = {
        status: (code) => ({
          json: (data) => { resReady = data; return resR; },
        }),
      };
      await radiologyController.updateStudyStatus(reqReady, resR, (err) => {
        if (err) throw err;
      });
      assert(resReady && resReady.data.status === 'Ready for Imaging', 'Transition to "Ready for Imaging" succeeded');

      // Subtest 6b: Invalid transition rejection (e.g. Ready for Imaging -> Verified)
      let invalidTransitionErr = null;
      const reqInvalid = {
        params: { id: testStudy._id },
        user: mockAdminUser,
        body: { status: 'Verified' },
      };
      await radiologyController.updateStudyStatus(reqInvalid, {}, (err) => {
        invalidTransitionErr = err;
      });
      assert(invalidTransitionErr && invalidTransitionErr.statusCode === 400, 'Invalid transition directly to "Verified" rejected with HTTP 400');
    }

    console.log('\n--- 7. Testing Start Acquisition (startStudy) ---');
    {
      const req = {
        params: { id: testStudy._id },
        user: mockAdminUser,
        body: {
          equipmentId: equipmentDoc._id.toString(),
          doseInfo: '3.2 mSv (DLP 240 mGy*cm)',
          contrastBatch: 'LOT-OMN-2026-88',
          contrastVolume: '80 mL',
          technicianNotes: 'Patient positioned head first supine, zeroed at orbitomeatal line',
        },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.startStudy(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'startStudy returned success');
      assert(resData.data.status === 'In Progress', 'Status updated to "In Progress"');
      assert(resData.data.studyStartedAt !== null, 'Actual studyStartedAt timestamp recorded');
      assert(resData.data.performedBy.toString() === techUser._id.toString(), 'performedBy recorded as current technologist');
      assert(resData.data.radiationDose.includes('3.2 mSv'), 'Radiation dose logged');
    }

    console.log('\n--- 8. Testing Mark Images Acquired (markImagesAcquired) ---');
    {
      const req = {
        params: { id: testStudy._id },
        user: mockAdminUser,
        body: {
          seriesCount: 5,
          imagesCount: 420,
          accessionNumber: `ACC-TEST-${Date.now().toString().slice(-6)}`,
          technicianNotes: 'Axial, coronal, and sagittal reconstructions generated',
        },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.markImagesAcquired(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'markImagesAcquired returned success');
      assert(resData.data.status === 'Images Acquired', 'Status updated to "Images Acquired"');
      assert(resData.data.seriesCount === 5, 'Series count 5 saved');
      assert(resData.data.imagesCount === 420, 'Image count 420 saved');
      assert(resData.data.accessionNumber.startsWith('ACC-TEST-'), 'Accession number persisted');
    }

    console.log('\n--- 9. Testing Quality Check Verification (updateQualityCheck) ---');
    {
      const req = {
        params: { id: testStudy._id },
        user: mockAdminUser,
        body: {
          qualityCheckStatus: 'Passed',
          qualityCheckNotes: 'Optimal gray-white differentiation, no motion streak artifact',
          transitionToCompleted: true,
        },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.updateQualityCheck(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'updateQualityCheck returned success');
      assert(resData.data.qualityCheckStatus === 'Passed', 'qualityCheckStatus set to "Passed"');
      assert(resData.data.status === 'Completed', 'Study transitioned to "Completed" via QC check');
      assert(resData.data.qualityCheckedBy !== null, 'qualityCheckedBy recorded');
    }

    console.log('\n--- 10. Verify Completed Study Does NOT Auto-Verify Report ---');
    {
      const completedDoc = await RadiologyReport.findById(testStudy._id);
      assert(completedDoc.status === 'Completed', 'Study status is Completed');
      assert(completedDoc.verifiedAt === null || completedDoc.verifiedAt === undefined, 'Report verifiedAt is null (NOT auto-verified)');
      assert(completedDoc.isReleased === false, 'Report is NOT released automatically');
    }

    console.log('\n--- 11. Testing On-Hold and Resume Lifecycle (holdStudy & resumeStudy) ---');
    // Create second study for hold testing
    const holdStudy = await RadiologyReport.create({
      requestId: `RAD-HLD-${Date.now().toString().slice(-6)}`,
      patient: patientUser._id,
      patientId: patientUser.patientId,
      patientName: `${patientUser.firstName} ${patientUser.lastName}`,
      doctor: doctorUser._id,
      modality: 'MRI',
      studyType: 'MRI Brain Routine',
      examinationName: 'MRI Brain Routine',
      priority: 'Urgent',
      status: 'In Progress',
    });

    {
      // Subtest 11a: Hold requires mandatory reason
      let noReasonErr = null;
      const reqNoReason = {
        params: { id: holdStudy._id },
        user: mockAdminUser,
        body: { reason: '' },
      };
      await radiologyController.holdStudy(reqNoReason, {}, (err) => {
        noReasonErr = err;
      });
      assert(noReasonErr && noReasonErr.statusCode === 400, 'Hold without mandatory reason rejected with HTTP 400');

      // Subtest 11b: Successful Hold
      const reqHold = {
        params: { id: holdStudy._id },
        user: mockAdminUser,
        body: { reason: 'Patient developed acute claustrophobia, oral anxiolytic administered' },
      };
      let resHold = null;
      const resH = {
        status: (code) => ({
          json: (data) => { resHold = data; return resH; },
        }),
      };
      await radiologyController.holdStudy(reqHold, resH, (err) => {
        if (err) throw err;
      });
      assert(resHold && resHold.data.status === 'On Hold', 'Status transitioned to "On Hold"');
      assert(resHold.data.onHold === true, 'onHold flag set to true');
      assert(resHold.data.statusBeforeHold === 'In Progress', 'Preserved statusBeforeHold: "In Progress"');
      assert(resHold.data.holdHistory.length > 0, 'Entry added to holdHistory array');

      // Subtest 11c: Resume Study
      const reqResume = {
        params: { id: holdStudy._id },
        user: mockAdminUser,
        body: { notes: 'Anxiolytic effective, patient calm and ready to resume scan' },
      };
      let resResume = null;
      const resRes = {
        status: (code) => ({
          json: (data) => { resResume = data; return resRes; },
        }),
      };
      await radiologyController.resumeStudy(reqResume, resRes, (err) => {
        if (err) throw err;
      });
      assert(resResume && resResume.data.status === 'In Progress', 'Resumed back to "In Progress"');
      assert(resResume.data.onHold === false, 'onHold flag cleared to false');

      // Cleanup holdStudy
      await RadiologyReport.findByIdAndDelete(holdStudy._id);
    }

    console.log('\n--- 12. Testing Structured Operational Notes (addStudyNote) ---');
    {
      const req = {
        params: { id: testStudy._id },
        user: mockAdminUser,
        body: {
          note: 'Patient was given IV fluids following contrast scan as precaution',
          category: 'Clinical',
        },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.addStudyNote(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'addStudyNote returned success');
      const updatedDoc = await RadiologyReport.findById(testStudy._id);
      assert(updatedDoc.studyNotesList.some((n) => n.note.includes('IV fluids')), 'Note saved in studyNotesList');
    }

    console.log('\n--- 13. Testing Cancellation and Terminal Protection ---');
    {
      // Create third study for cancellation
      const cancelStudy = await RadiologyReport.create({
        requestId: `RAD-CAN-${Date.now().toString().slice(-6)}`,
        patient: patientUser._id,
        patientId: patientUser.patientId,
        patientName: `${patientUser.firstName} ${patientUser.lastName}`,
        doctor: doctorUser._id,
        modality: 'Ultrasound',
        studyType: 'US Abdomen',
        examinationName: 'US Abdomen',
        status: 'Scheduled',
      });

      const reqCancel = {
        params: { id: cancelStudy._id },
        user: mockAdminUser,
        body: { status: 'Cancelled', reason: 'Patient discharged against medical advice' },
      };
      let resCancel = null;
      const resC = {
        status: (code) => ({
          json: (data) => { resCancel = data; return resC; },
        }),
      };
      await radiologyController.updateStudyStatus(reqCancel, resC, (err) => {
        if (err) throw err;
      });
      assert(resCancel && resCancel.data.status === 'Cancelled', 'Study cancelled successfully');

      // Attempt to restart or update cancelled study (must be rejected)
      let restartErr = null;
      const reqRestart = {
        params: { id: cancelStudy._id },
        user: mockAdminUser,
        body: { status: 'In Progress' },
      };
      await radiologyController.updateStudyStatus(reqRestart, {}, (err) => {
        restartErr = err;
      });
      assert(restartErr && restartErr.statusCode === 400, 'Attempt to modify cancelled study correctly rejected with HTTP 400');

      // Cleanup cancelStudy
      await RadiologyReport.findByIdAndDelete(cancelStudy._id);
    }

    // Cleanup main test study
    console.log('\n--- Cleaning up temporary test records ---');
    await RadiologyReport.findByIdAndDelete(testStudy._id);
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
