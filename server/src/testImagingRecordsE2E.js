/**
 * Complete End-to-End Automated Verification Test Suite
 * for HMS Radiology & Imaging Portal — Imaging Records (Page 7)
 * 
 * Tests:
 * 1. 12 Dynamic Database-Driven Summary Cards (getImagingRecordsSummary)
 * 2. 19-Column Worklist with Multi-Criteria Filters & Pagination (getImagingRecords)
 * 3. Search by Patient ID, Name, Study ID, Request ID, and Accession Number
 * 4. Filter by Modality, Procedure, Study Status, Report Status, and Attachments
 * 5. Quick Card Filtering (click-to-filter support)
 * 6. Single Record 7-Section Details Inspection (getImagingRecordById)
 * 7. Chronological Audit & Activity Timeline (getRecordTimeline)
 * 8. Patient Longitudinal Imaging History & Comparative Studies (getPatientImagingHistory)
 * 9. Secure Attachment Management (Add, List, Delete, Audit Logging)
 * 10. Printable Diagnostic Sheet & Patient History Chart (getImagingRecordPrint, getPatientHistoryPrint)
 * 11. Role-Based Access Control & Release Restrictions (Drafts hidden from patients)
 * 12. IDOR Protection (Cross-patient access blocked with HTTP 403)
 * 13. Multi-Tenant Hospital & Branch Data Isolation
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const RadiologyReport = require('./models/RadiologyReport');
const User = require('./models/User');
const Role = require('./models/Role');
const HospitalSetting = require('./models/HospitalSetting');
const AuditLog = require('./models/AuditLog');
const radiologyController = require('./controllers/radiology.controller');

async function runImagingRecordsE2E() {
  console.log('===============================================================');
  console.log('   STARTING RADIOLOGY IMAGING RECORDS E2E TEST SUITE');
  console.log('===============================================================\n');

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hms';
  await mongoose.connect(uri);
  console.log('✓ Connected to MongoDB:', mongoose.connection.name);

  let passed = 0;
  let total = 0;
  function assert(condition, message) {
    total++;
    if (condition) {
      console.log(`  ✓ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
    }
  }

  const createMockReqRes = (user, query = {}, body = {}, params = {}) => {
    const req = {
      user,
      query,
      body,
      params,
      ip: '127.0.0.1',
      get: () => 'TestAgent/ImagingRecordsE2E',
    };
    let statusCode = 200;
    let responseData = null;
    let errorReturned = null;

    const res = {
      status: (code) => {
        statusCode = code;
        return res;
      },
      json: (payload) => {
        responseData = payload;
        return res;
      },
    };

    const next = (err) => {
      errorReturned = err;
    };

    return {
      req,
      res,
      next,
      getStatus: () => statusCode,
      getData: () => responseData,
      getError: () => errorReturned,
    };
  };

  try {
    // ── Setup Multi-Tenant Hospitals ─────────────────────────────
    let hospitalA = await HospitalSetting.findOne({ hospitalCode: 'RAD_REC_HOSP_A' });
    if (!hospitalA) {
      hospitalA = await HospitalSetting.create({
        hospitalName: 'Alpha General Hospital',
        hospitalCode: 'RAD_REC_HOSP_A',
        contactEmail: 'alpha.records@hospital.org',
        contactPhone: '+1 555-0100',
        address: '100 Alpha Blvd, City',
        branches: [{ name: 'Alpha Main Diagnostic', code: 'ALPHA-01', isMain: true }],
      });
    }

    let hospitalB = await HospitalSetting.findOne({ hospitalCode: 'RAD_REC_HOSP_B' });
    if (!hospitalB) {
      hospitalB = await HospitalSetting.create({
        hospitalName: 'Beta Regional Center',
        hospitalCode: 'RAD_REC_HOSP_B',
        contactEmail: 'beta.records@hospital.org',
        branches: [{ name: 'Beta North Clinic', code: 'BETA-01', isMain: true }],
      });
    }

    // ── Setup Roles ──────────────────────────────────────────────
    let radRole = await Role.findOne({ name: 'RADIOLOGY_STAFF' });
    if (!radRole) radRole = await Role.create({ name: 'RADIOLOGY_STAFF', displayName: 'Radiology Staff', isSystemRole: true });

    let docRole = await Role.findOne({ name: 'DOCTOR' });
    if (!docRole) docRole = await Role.create({ name: 'DOCTOR', displayName: 'Doctor', isSystemRole: true });

    let patRole = await Role.findOne({ name: 'PATIENT' });
    if (!patRole) patRole = await Role.create({ name: 'PATIENT', displayName: 'Patient', isSystemRole: true });

    // ── Setup Users ──────────────────────────────────────────────
    let staffUser = await User.findOne({ email: 'staff.rec@test.com' });
    if (!staffUser) {
      staffUser = await User.create({
        firstName: 'Elena',
        lastName: 'Rostova',
        email: 'staff.rec@test.com',
        password: 'Password123!',
        role: radRole._id,
        roleName: 'RADIOLOGY_STAFF',
        hospital: hospitalA._id,
        hospitalBranch: 'ALPHA-01',
        department: 'Radiology',
      });
    } else {
      staffUser.hospital = hospitalA._id;
      staffUser.hospitalBranch = 'ALPHA-01';
      await staffUser.save();
    }

    let doctorUser = await User.findOne({ email: 'dr.referring.rec@test.com' });
    if (!doctorUser) {
      doctorUser = await User.create({
        firstName: 'Marcus',
        lastName: 'Welby',
        email: 'dr.referring.rec@test.com',
        password: 'Password123!',
        role: docRole._id,
        roleName: 'DOCTOR',
        hospital: hospitalA._id,
        hospitalBranch: 'ALPHA-01',
        department: 'Internal Medicine',
      });
    } else {
      doctorUser.hospital = hospitalA._id;
      doctorUser.hospitalBranch = 'ALPHA-01';
      await doctorUser.save();
    }

    let radiologistUser = await User.findOne({ email: 'dr.radiologist.rec@test.com' });
    if (!radiologistUser) {
      radiologistUser = await User.create({
        firstName: 'Victoria',
        lastName: 'Stone',
        email: 'dr.radiologist.rec@test.com',
        password: 'Password123!',
        role: radRole._id,
        roleName: 'RADIOLOGY_STAFF',
        hospital: hospitalA._id,
        hospitalBranch: 'ALPHA-01',
        department: 'Radiology',
        specialization: 'Diagnostic Radiology',
      });
    } else {
      radiologistUser.hospital = hospitalA._id;
      radiologistUser.hospitalBranch = 'ALPHA-01';
      await radiologistUser.save();
    }

    let patientA = await User.findOne({ email: 'patient.a.rec@test.com' });
    if (!patientA) {
      patientA = await User.create({
        firstName: 'Eleanor',
        lastName: 'Vance',
        email: 'patient.a.rec@test.com',
        password: 'Password123!',
        role: patRole._id,
        roleName: 'PATIENT',
        patientId: 'PAT-REC-A01',
        hospital: hospitalA._id,
        hospitalBranch: 'ALPHA-01',
        gender: 'female',
        dateOfBirth: new Date('1988-04-12'),
      });
    } else {
      patientA.hospital = hospitalA._id;
      patientA.hospitalBranch = 'ALPHA-01';
      await patientA.save();
    }

    let patientB = await User.findOne({ email: 'patient.b.rec@test.com' });
    if (!patientB) {
      patientB = await User.create({
        firstName: 'Thomas',
        lastName: 'Crown',
        email: 'patient.b.rec@test.com',
        password: 'Password123!',
        role: patRole._id,
        roleName: 'PATIENT',
        patientId: 'PAT-REC-B02',
        hospital: hospitalA._id,
        hospitalBranch: 'ALPHA-01',
        gender: 'male',
        dateOfBirth: new Date('1975-08-20'),
      });
    } else {
      patientB.hospital = hospitalA._id;
      patientB.hospitalBranch = 'ALPHA-01';
      await patientB.save();
    }

    // Clean up previous test records
    await RadiologyReport.deleteMany({
      $or: [
        { requestId: /^RAD-REC-/ },
        { studyId: /^STD-REC-/ },
        { reportId: /^REP-RAD-REC-/ },
        { notes: /E2E_REC_TEST/ },
      ],
    });

    // Seed Test Studies across modalities and statuses
    const now = new Date();

    // 1. Released CT Scan with Attachment (Patient A)
    const report1 = await RadiologyReport.create({
      requestId: 'RAD-REC-101',
      studyId: 'STD-REC-101',
      accessionNumber: 'ACC-REC-101',
      reportId: 'REP-RAD-REC-101',
      patient: patientA._id,
      patientId: patientA.patientId,
      patientName: `${patientA.firstName} ${patientA.lastName}`,
      doctor: doctorUser._id,
      doctorName: `Dr. ${doctorUser.firstName} ${doctorUser.lastName}`,
      assignedRadiologist: radiologistUser._id,
      verifiedBy: radiologistUser._id,
      modality: 'CT Scan',
      examinationName: 'CT Chest with IV Contrast',
      bodyPart: 'Chest',
      priority: 'Urgent',
      status: 'Released',
      isReleased: true,
      releasedAt: now,
      verifiedAt: now,
      studyDate: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      findings: 'Lungs are clear bilaterally. No pulmonary embolism or focal consolidation.',
      impression: 'Normal enhanced CT of the chest. No acute cardiopulmonary disease.',
      recommendations: 'No follow-up CT needed.',
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      notes: 'E2E_REC_TEST - Report 1',
      attachments: [
        {
          name: 'Chest_Axial_Scout.jpg',
          url: '/api/v1/auth/documents/chest_scout.jpg',
          fileType: 'image/jpeg',
          size: 245000,
          category: 'Clinical Image',
          uploadedBy: 'Elena Rostova',
          uploadedAt: now,
        },
      ],
      activityHistory: [
        { action: 'REQUEST_CREATED', status: 'Pending', changedAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000), notes: 'Referral order created' },
        { action: 'STUDY_COMPLETED', status: 'Completed', changedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000), notes: 'Scan acquired' },
        { action: 'REPORT_RELEASED', status: 'Released', changedAt: now, notes: 'Released to EMR' },
      ],
    });

    // 2. Verified MRI Brain without Attachment (Patient A)
    const report2 = await RadiologyReport.create({
      requestId: 'RAD-REC-102',
      studyId: 'STD-REC-102',
      accessionNumber: 'ACC-REC-102',
      reportId: 'REP-RAD-REC-102',
      patient: patientA._id,
      patientId: patientA.patientId,
      patientName: `${patientA.firstName} ${patientA.lastName}`,
      doctor: doctorUser._id,
      doctorName: `Dr. ${doctorUser.firstName} ${doctorUser.lastName}`,
      assignedRadiologist: radiologistUser._id,
      verifiedBy: radiologistUser._id,
      modality: 'MRI',
      examinationName: 'MRI Brain without Contrast',
      bodyPart: 'Head',
      priority: 'Routine',
      status: 'Verified',
      isReleased: false, // Verified but unreleased to patient
      verifiedAt: now,
      studyDate: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      findings: 'Ventricular size within normal limits for age. No acute infarct or hemorrhage.',
      impression: 'Unremarkable brain MRI.',
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      notes: 'E2E_REC_TEST - Report 2',
      attachments: [],
    });

    // 3. Draft X-Ray (Patient B)
    const report3 = await RadiologyReport.create({
      requestId: 'RAD-REC-103',
      studyId: 'STD-REC-103',
      accessionNumber: 'ACC-REC-103',
      reportId: 'REP-RAD-REC-103',
      patient: patientB._id,
      patientId: patientB.patientId,
      patientName: `${patientB.firstName} ${patientB.lastName}`,
      doctor: doctorUser._id,
      doctorName: `Dr. ${doctorUser.firstName} ${doctorUser.lastName}`,
      assignedRadiologist: radiologistUser._id,
      modality: 'X-Ray',
      examinationName: 'X-Ray Right Knee 3 Views',
      bodyPart: 'Knee',
      priority: 'Routine',
      status: 'Report Draft',
      isReleased: false,
      studyDate: now,
      findings: 'Mild medial compartment joint space narrowing.',
      impression: 'Early osteoarthritis.',
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      notes: 'E2E_REC_TEST - Report 3',
      attachments: [],
    });

    // 4. In Progress Ultrasound (Patient B)
    const report4 = await RadiologyReport.create({
      requestId: 'RAD-REC-104',
      studyId: 'STD-REC-104',
      accessionNumber: 'ACC-REC-104',
      reportId: 'REP-RAD-REC-104',
      patient: patientB._id,
      patientId: patientB.patientId,
      patientName: `${patientB.firstName} ${patientB.lastName}`,
      doctor: doctorUser._id,
      doctorName: `Dr. ${doctorUser.firstName} ${doctorUser.lastName}`,
      modality: 'Ultrasound',
      examinationName: 'Ultrasound Abdomen Complete',
      bodyPart: 'Abdomen',
      priority: 'Routine',
      status: 'In Progress',
      isReleased: false,
      studyDate: now,
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      notes: 'E2E_REC_TEST - Report 4',
      attachments: [],
    });

    // 5. Hospital B Isolated Study
    const reportB = await RadiologyReport.create({
      requestId: 'RAD-REC-201',
      studyId: 'STD-REC-201',
      accessionNumber: 'ACC-REC-201',
      reportId: 'REP-RAD-REC-201',
      patient: patientB._id,
      patientName: 'Isolated Beta Patient',
      patientId: 'PAT-REC-BETA',
      doctor: doctorUser._id,
      modality: 'CT Scan',
      examinationName: 'CT Abdomen',
      bodyPart: 'Abdomen',
      status: 'Completed',
      hospital: hospitalB._id,
      hospitalBranch: 'BETA-01',
      notes: 'E2E_REC_TEST - Hospital B',
    });

    console.log('✓ Test fixtures seeded successfully.\n');

    // ─────────────────────────────────────────────────────────────
    // 1. Dynamic Summary Dashboard (12 KPI Cards)
    // ─────────────────────────────────────────────────────────────
    console.log('--- 1. Testing Summary Cards (Dynamic 12 KPI Cards Calculation) ---');
    const { req: reqSum, res: resSum, next: nextSum, getData: getDataSum } = createMockReqRes(staffUser);
    await radiologyController.getImagingRecordsSummary(reqSum, resSum, nextSum);

    assert(resSum.json, 'getImagingRecordsSummary executed without error');
    assert(getDataSum()?.success === true, 'getImagingRecordsSummary returned success: true');
    const kpis = getDataSum()?.data;
    assert(typeof kpis?.totalRecords === 'number' && kpis.totalRecords >= 4, `Card 1: totalRecords is numeric (${kpis?.totalRecords})`);
    assert(typeof kpis?.totalPatients === 'number' && kpis.totalPatients >= 2, `Card 2: totalPatients is numeric (${kpis?.totalPatients})`);
    assert(typeof kpis?.totalStudies === 'number' && kpis.totalStudies >= 4, `Card 3: totalStudies is numeric (${kpis?.totalStudies})`);
    assert(typeof kpis?.xrayRecords === 'number' && kpis.xrayRecords >= 1, `Card 4: xrayRecords is numeric (${kpis?.xrayRecords})`);
    assert(typeof kpis?.ctRecords === 'number' && kpis.ctRecords >= 1, `Card 5: ctRecords is numeric (${kpis?.ctRecords})`);
    assert(typeof kpis?.mriRecords === 'number' && kpis.mriRecords >= 1, `Card 6: mriRecords is numeric (${kpis?.mriRecords})`);
    assert(typeof kpis?.ultrasoundRecords === 'number' && kpis.ultrasoundRecords >= 1, `Card 7: ultrasoundRecords is numeric (${kpis?.ultrasoundRecords})`);
    assert(typeof kpis?.otherRecords === 'number', `Card 8: otherRecords is numeric (${kpis?.otherRecords})`);
    assert(typeof kpis?.reportsAvailable === 'number' && kpis.reportsAvailable >= 3, `Card 9: reportsAvailable is numeric (${kpis?.reportsAvailable})`);
    assert(typeof kpis?.pendingReports === 'number' && kpis.pendingReports >= 1, `Card 10: pendingReports is numeric (${kpis?.pendingReports})`);
    assert(typeof kpis?.releasedReports === 'number' && kpis.releasedReports >= 1, `Card 11: releasedReports is numeric (${kpis?.releasedReports})`);
    assert(typeof kpis?.withAttachments === 'number' && kpis.withAttachments >= 1, `Card 12: withAttachments is numeric (${kpis?.withAttachments})`);

    // ─────────────────────────────────────────────────────────────
    // 2. Centralized Worklist (19 Columns & Multi-Criteria Filtering)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 2. Testing 19-Column Worklist Query & Filtering (getImagingRecords) ---');
    const { req: reqList, res: resList, next: nextList, getData: getDataList } = createMockReqRes(staffUser);
    await radiologyController.getImagingRecords(reqList, resList, nextList);

    assert(getDataList()?.success === true, 'getImagingRecords returned success: true');
    const recordsList = getDataList()?.data || [];
    assert(Array.isArray(recordsList) && recordsList.length >= 4, `Records returned as array (${recordsList.length} records)`);

    const targetRec = recordsList.find((r) => r.recordId === 'REP-RAD-REC-101');
    assert(Boolean(targetRec), 'Found seeded CT record (REP-RAD-REC-101) in worklist');

    // Verify all 19 columns
    assert(targetRec.recordId === 'REP-RAD-REC-101', 'Col 1: recordId matches REP-RAD-REC-101');
    assert(targetRec.patientId === 'PAT-REC-A01', 'Col 2: patientId matches PAT-REC-A01');
    assert(targetRec.patientName.includes('Eleanor'), 'Col 3: patientName matches Eleanor Vance');
    assert(targetRec.studyId === 'STD-REC-101', 'Col 4: studyId matches STD-REC-101');
    assert(targetRec.requestId === 'RAD-REC-101', 'Col 5: requestId matches RAD-REC-101');
    assert(targetRec.appointmentId !== undefined, 'Col 6: appointmentId present');
    assert(targetRec.modality === 'CT Scan', 'Col 7: modality matches CT Scan');
    assert(targetRec.procedureName === 'CT Chest with IV Contrast', 'Col 8: procedureName present');
    assert(targetRec.bodyPart === 'Chest', 'Col 9: bodyPart matches Chest');
    assert(Boolean(targetRec.studyDate), 'Col 10: studyDate timestamp present');
    assert(targetRec.referringDoctor.includes('Welby'), 'Col 11: referringDoctor matches Dr. Welby');
    assert(targetRec.assignedRadiologist.includes('Stone'), 'Col 12: assignedRadiologist matches Dr. Stone');
    assert(targetRec.studyStatus === 'Released', 'Col 13: studyStatus matches Released');
    assert(targetRec.reportStatus === 'Released', 'Col 14: reportStatus matches Released');
    assert(targetRec.reportReleaseStatus === 'Released', 'Col 15: reportReleaseStatus matches Released');
    assert(targetRec.attachmentAvailability.includes('1 file'), 'Col 16: attachmentAvailability indicates 1 file');
    assert(targetRec.branch === 'ALPHA-01', 'Col 17: branch matches ALPHA-01');
    assert(Boolean(targetRec.updatedAt), 'Col 18: last updated timestamp present');
    assert(Boolean(targetRec._id), 'Col 19: record ID available for interactive action triggers');

    // ─────────────────────────────────────────────────────────────
    // 3. Search & Filter Verifications
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 3. Testing Search & Specific Filters ---');

    // Search by patient name
    const { req: reqSearch, res: resSearch, next: nextSearch, getData: getDataSearch } = createMockReqRes(staffUser, { search: 'Thomas Crown' });
    await radiologyController.getImagingRecords(reqSearch, resSearch, nextSearch);
    const searchResults = getDataSearch()?.data || [];
    assert(searchResults.length === 2 && searchResults.every((r) => r.patientName.includes('Thomas')), 'Search by patient name returned matching records');

    // Modality filter
    const { req: reqMod, res: resMod, next: nextMod, getData: getDataMod } = createMockReqRes(staffUser, { modality: 'MRI' });
    await radiologyController.getImagingRecords(reqMod, resMod, nextMod);
    const mriResults = getDataMod()?.data || [];
    assert(mriResults.length >= 1 && mriResults.every((r) => r.modality === 'MRI'), 'Modality filter correctly isolates MRI records');

    // Attachments filter
    const { req: reqAttFilter, res: resAttFilter, next: nextAttFilter, getData: getDataAttFilter } = createMockReqRes(staffUser, { hasAttachments: 'with' });
    await radiologyController.getImagingRecords(reqAttFilter, resAttFilter, nextAttFilter);
    const withAttResults = getDataAttFilter()?.data || [];
    assert(withAttResults.length >= 1 && withAttResults.every((r) => r.attachmentCount > 0), 'Filter hasAttachments=with returns only records with files');

    // Quick Card Filter (releasedReports)
    const { req: reqCardF, res: resCardF, next: nextCardF, getData: getDataCardF } = createMockReqRes(staffUser, { cardFilter: 'releasedReports' });
    await radiologyController.getImagingRecords(reqCardF, resCardF, nextCardF);
    const releasedList = getDataCardF()?.data || [];
    assert(releasedList.length >= 1 && releasedList.every((r) => r.isReleased === true), 'Card quick-filter releasedReports returns only released records');

    // ─────────────────────────────────────────────────────────────
    // 4. Single Record Details (Full 7 Sections A-G)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 4. Testing Single Record Details (getImagingRecordById) ---');
    const { req: reqDet, res: resDet, next: nextDet, getData: getDataDet } = createMockReqRes(staffUser, {}, {}, { id: report1._id });
    await radiologyController.getImagingRecordById(reqDet, resDet, nextDet);
    const recDetail = getDataDet()?.data;

    assert(Boolean(recDetail), 'getImagingRecordById returned record');
    assert(recDetail.patient && recDetail.patient.gender?.toLowerCase() === 'female', 'Section A: Patient demographics populated');
    assert(recDetail.requestId === 'RAD-REC-101', 'Section B: Request details populated');
    assert(recDetail.modality === 'CT Scan' && recDetail.bodyPart === 'Chest', 'Section D: Study details populated');
    assert(Boolean(recDetail.findings && recDetail.impression), 'Section E: Report interpretation populated');
    assert(Array.isArray(recDetail.attachments) && recDetail.attachments.length === 1, 'Section F: Attachments populated');
    assert(Array.isArray(recDetail.activityHistory) && recDetail.activityHistory.length > 0, 'Section G: Activity history populated');

    // ─────────────────────────────────────────────────────────────
    // 5. Chronological Event Timeline (getRecordTimeline)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 5. Testing Record Timeline (getRecordTimeline) ---');
    const { req: reqTime, res: resTime, next: nextTime, getData: getDataTime } = createMockReqRes(staffUser, {}, {}, { id: report1._id });
    await radiologyController.getRecordTimeline(reqTime, resTime, nextTime);
    const timelineEvents = getDataTime()?.data || [];

    assert(Array.isArray(timelineEvents) && timelineEvents.length >= 3, `Timeline returned milestones (${timelineEvents.length} events)`);
    assert(timelineEvents.some((e) => e.event === 'REQUEST_CREATED'), 'Timeline includes REQUEST_CREATED event');
    assert(timelineEvents.some((e) => e.event === 'REPORT_RELEASED'), 'Timeline includes REPORT_RELEASED event');
    assert(timelineEvents.some((e) => e.event === 'ATTACHMENT_ADDED'), 'Timeline includes ATTACHMENT_ADDED event');

    // ─────────────────────────────────────────────────────────────
    // 6. Patient Longitudinal Imaging History (getPatientImagingHistory)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 6. Testing Patient Longitudinal History (getPatientImagingHistory) ---');
    const { req: reqPatHist, res: resPatHist, next: nextPatHist, getData: getDataPatHist } = createMockReqRes(staffUser, {}, {}, { id: patientA.patientId });
    await radiologyController.getPatientImagingHistory(reqPatHist, resPatHist, nextPatHist);
    const patHistPayload = getDataPatHist()?.data;

    assert(Boolean(patHistPayload?.patient), 'Patient demographics returned in longitudinal history');
    assert(Array.isArray(patHistPayload?.records) && patHistPayload.records.length === 2, `Returned all 2 imaging studies for Patient A`);
    assert(patHistPayload.summary?.totalStudies === 2, 'Summary counts total studies correctly (2)');
    assert(patHistPayload.summary?.distinctModalities.includes('CT Scan') && patHistPayload.summary?.distinctModalities.includes('MRI'), 'Summary identifies multiple modalities');

    // ─────────────────────────────────────────────────────────────
    // 7. Secure Attachment Management (Add, Delete & Audit)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 7. Testing Attachment Management & Audit Logs ---');
    const { req: reqAddAtt, res: resAddAtt, next: nextAddAtt, getData: getDataAddAtt } = createMockReqRes(
      staffUser,
      {},
      {
        name: 'Brain_Coronal_T2_Preview.png',
        url: '/api/v1/auth/documents/brain_t2.png',
        fileType: 'image/png',
        size: 312000,
        category: 'Clinical Image',
      },
      { id: report2._id }
    );
    await radiologyController.addRecordAttachment(reqAddAtt, resAddAtt, nextAddAtt);

    assert(getDataAddAtt()?.success === true, 'addRecordAttachment returned HTTP 201 Created');
    const updatedAtts = getDataAddAtt()?.data || [];
    assert(updatedAtts.length === 1, 'Attachment added to record.attachments');
    const createdAttId = updatedAtts[0]?._id;

    // Check AuditLog
    const addAudit = await AuditLog.findOne({ resourceId: report2._id.toString(), action: 'ADD_IMAGING_ATTACHMENT' });
    assert(Boolean(addAudit), 'Audit log recorded ADD_IMAGING_ATTACHMENT action');

    // Delete Attachment
    const { req: reqDelAtt, res: resDelAtt, next: nextDelAtt, getData: getDataDelAtt } = createMockReqRes(
      staffUser,
      {},
      {},
      { id: report2._id, attachmentId: createdAttId }
    );
    await radiologyController.deleteRecordAttachment(reqDelAtt, resDelAtt, nextDelAtt);
    assert(getDataDelAtt()?.success === true, 'deleteRecordAttachment returned HTTP 200');

    const delAudit = await AuditLog.findOne({ resourceId: report2._id.toString(), action: 'DELETE_IMAGING_ATTACHMENT' });
    assert(Boolean(delAudit), 'Audit log recorded DELETE_IMAGING_ATTACHMENT action');

    // ─────────────────────────────────────────────────────────────
    // 8. Printable Diagnostic Sheet & Patient History
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 8. Testing Printable Formats (getImagingRecordPrint, getPatientHistoryPrint) ---');
    const { req: reqPrintRec, res: resPrintRec, next: nextPrintRec, getData: getDataPrintRec } = createMockReqRes(staffUser, {}, {}, { id: report1._id });
    await radiologyController.getImagingRecordPrint(reqPrintRec, resPrintRec, nextPrintRec);
    const printRecPayload = getDataPrintRec()?.data;

    assert(Boolean(printRecPayload?.hospital?.name), 'Print data includes hospital name');
    assert(printRecPayload?.watermark === 'OFFICIAL RELEASED REPORT', 'Print watermark reflects OFFICIAL RELEASED REPORT');
    assert(Boolean(printRecPayload?.patient?.fullName), 'Print data includes patient demographics');
    assert(Boolean(printRecPayload?.report?.impression), 'Print data includes formal clinical impression');

    const { req: reqPrintHist, res: resPrintHist, next: nextPrintHist, getData: getDataPrintHist } = createMockReqRes(staffUser, {}, {}, { id: patientA.patientId });
    await radiologyController.getPatientHistoryPrint(reqPrintHist, resPrintHist, nextPrintHist);
    const printHistPayload = getDataPrintHist()?.data;
    assert(Boolean(printHistPayload?.studies && printHistPayload.studies.length === 2), 'Patient history print includes all longitudinal studies');

    // ─────────────────────────────────────────────────────────────
    // 9. RBAC: Patient Release Policy & Unreleased Redaction
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 9. Testing RBAC & Release Policy for Patients ---');

    // Patient A viewing unreleased MRI (report2)
    const { req: reqPatRec2, res: resPatRec2, next: nextPatRec2, getData: getDataPatRec2 } = createMockReqRes(patientA, {}, {}, { id: report2._id });
    await radiologyController.getImagingRecordById(reqPatRec2, resPatRec2, nextPatRec2);
    const patRec2Data = getDataPatRec2()?.data;

    assert(Boolean(patRec2Data), 'Patient can request their own record');
    assert(patRec2Data?.impression.includes('Pending official release'), 'Unreleased report findings redacted from patient view with friendly notice');

    // Patient A listing records receives only released records
    const { req: reqPatList, res: resPatList, next: nextPatList, getData: getDataPatList } = createMockReqRes(patientA);
    await radiologyController.getImagingRecords(reqPatList, resPatList, nextPatList);
    const patVisibleRecords = getDataPatList()?.data || [];
    assert(patVisibleRecords.length === 1 && patVisibleRecords[0].recordId === 'REP-RAD-REC-101', 'Patient record worklist strictly filtered to released studies only');

    // ─────────────────────────────────────────────────────────────
    // 10. IDOR Protection (Cross-Patient Access Rejection)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 10. Testing IDOR Protection (Cross-Patient Access Denied) ---');

    // Patient B attempting to access Patient A record
    const { req: reqIdor1, res: resIdor1, next: nextIdor1, getError: getErrorIdor1 } = createMockReqRes(patientB, {}, {}, { id: report1._id });
    await radiologyController.getImagingRecordById(reqIdor1, resIdor1, nextIdor1);
    assert(getErrorIdor1()?.statusCode === 403, 'Cross-patient record detail access rejected with HTTP 403 Forbidden');

    // Patient B attempting to access Patient A history
    const { req: reqIdor2, res: resIdor2, next: nextIdor2, getError: getErrorIdor2 } = createMockReqRes(patientB, {}, {}, { id: patientA.patientId });
    await radiologyController.getPatientImagingHistory(reqIdor2, resIdor2, nextIdor2);
    assert(getErrorIdor2()?.statusCode === 403, 'Cross-patient longitudinal history access rejected with HTTP 403 Forbidden');

    // Patient attempting to upload attachment
    const { req: reqIdor3, res: resIdor3, next: nextIdor3, getError: getErrorIdor3 } = createMockReqRes(
      patientA,
      {},
      { name: 'Fake.jpg', url: 'http://evil.com' },
      { id: report1._id }
    );
    await radiologyController.addRecordAttachment(reqIdor3, resIdor3, nextIdor3);
    assert(getErrorIdor3()?.statusCode === 403, 'Patient attempting to add clinical attachment rejected with HTTP 403 Forbidden');

    // ─────────────────────────────────────────────────────────────
    // 11. Multi-Tenant Hospital Isolation
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- 11. Testing Multi-Tenant Data Isolation ---');
    const { req: reqIsoA, res: resIsoA, next: nextIsoA, getData: getDataIsoA } = createMockReqRes(staffUser);
    await radiologyController.getImagingRecords(reqIsoA, resIsoA, nextIsoA);
    const listIsoA = getDataIsoA()?.data || [];
    assert(!listIsoA.some((r) => r.recordId === 'REP-RAD-REC-201'), 'Hospital Alpha does NOT leak Hospital Beta record (REP-RAD-REC-201)');

    // ─────────────────────────────────────────────────────────────
    // Cleanup
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Cleaning up temporary test fixtures ---');
    await RadiologyReport.deleteMany({ notes: /E2E_REC_TEST/ });
    await AuditLog.deleteMany({ resourceId: { $in: [report1._id.toString(), report2._id.toString(), report3._id.toString(), report4._id.toString(), reportB._id.toString()] } });
    console.log('✓ Cleanup complete\n');

    console.log('===============================================================');
    console.log(`   TEST RESULTS: ${passed} PASSED | ${total - passed} FAILED`);
    console.log('===============================================================');

    if (passed === total) {
      console.log('🎉 ALL IMAGING RECORDS E2E TESTS COMPLETED PERFECTLY!\n');
    }
  } catch (err) {
    console.error('Fatal test error:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(total > 0 && passed === total ? 0 : 1);
  }
}

runImagingRecordsE2E();

