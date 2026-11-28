/**
 * End-to-End Verification Test Suite:
 * Radiology & Imaging -> Reports & Verification Workstation
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hms';

const RadiologyReport = require('./models/RadiologyReport');
const User = require('./models/User');
const Role = require('./models/Role');
const AuditLog = require('./models/AuditLog');
const Notification = require('./models/Notification');
const radiologyController = require('./controllers/radiology.controller');

let testPatient = null;
let testDoctor = null;
let testRadiologist = null;
let testReviewer = null;
let createdReport = null;

const results = { passed: 0, failed: 0, tests: [] };

function assert(condition, message) {
  if (condition) {
    results.passed++;
    results.tests.push({ status: 'PASS', message });
    console.log(`  ✓ PASS: ${message}`);
  } else {
    results.failed++;
    results.tests.push({ status: 'FAIL', message });
    console.error(`  ✗ FAIL: ${message}`);
  }
}

// Mock Express response helper
function mockResponse() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

async function runTests() {
  console.log('===============================================================');
  console.log('   STARTING RADIOLOGY REPORTS & VERIFICATION E2E TEST SUITE');
  console.log('===============================================================');

  try {
    await mongoose.connect(MONGO_URI);
    console.log('✓ Connected to MongoDB:', mongoose.connection.name);

    // ── Setup Test Fixtures ───────────────────────────────────────
    testPatient = await User.findOne({ roleName: 'PATIENT' });
    if (!testPatient) {
      let patientRole = await Role.findOne({ name: 'PATIENT' });
      testPatient = await User.create({
        firstName: 'ReportTest',
        lastName: 'Patient',
        email: `report.patient.${Date.now()}@test.com`,
        password: 'password123',
        role: patientRole ? patientRole._id : new mongoose.Types.ObjectId(),
        roleName: 'PATIENT',
        patientId: `P-REP-${Math.floor(1000 + Math.random() * 9000)}`,
        phone: '555-0199',
        gender: 'female',
        dateOfBirth: new Date('1990-05-15'),
      });
    }

    testDoctor = await User.findOne({ roleName: 'DOCTOR' });
    if (!testDoctor) {
      let doctorRole = await Role.findOne({ name: 'DOCTOR' });
      testDoctor = await User.create({
        firstName: 'Marcus',
        lastName: 'Vance',
        email: `dr.vance.${Date.now()}@test.com`,
        password: 'password123',
        role: doctorRole ? doctorRole._id : new mongoose.Types.ObjectId(),
        roleName: 'DOCTOR',
        department: 'Neurology',
      });
    }

    testRadiologist = await User.findOne({
      $or: [{ roleName: 'RADIOLOGIST' }, { department: 'Radiology', roleName: 'DOCTOR' }, { roleName: 'RADIOLOGY_STAFF' }],
    });
    if (!testRadiologist) {
      let staffRole = await Role.findOne({ name: { $in: ['RADIOLOGIST', 'RADIOLOGY_STAFF', 'STAFF'] } });
      testRadiologist = await User.create({
        firstName: 'Elena',
        lastName: 'Rostova',
        email: `rad.elena.${Date.now()}@test.com`,
        password: 'password123',
        role: staffRole ? staffRole._id : new mongoose.Types.ObjectId(),
        roleName: 'RADIOLOGIST',
      });
    }

    testReviewer = await User.findOne({
      $or: [{ roleName: 'ATTENDING_RADIOLOGIST' }, { roleName: 'HOSPITAL_ADMIN' }, { roleName: 'SUPER_ADMIN' }],
    });
    if (!testReviewer) {
      testReviewer = testRadiologist;
    }

    // ── 1. Testing Summary Cards (Dynamic 10 KPI Cards Calculation) ──
    console.log('\n--- 1. Testing Summary Cards (Dynamic 10 KPI Cards Calculation) ---');
    {
      const req = { user: testRadiologist, query: {} };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.getReportsSummary(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'getReportsSummary executed without error');
      assert(res.statusCode === 200, 'getReportsSummary returned HTTP 200');
      assert(res.body && res.body.success === true, 'getReportsSummary returned success: true');

      const data = res.body.data;
      assert(typeof data.totalReports === 'number', 'Card 1: totalReports is numeric');
      assert(typeof data.pendingDraft === 'number', 'Card 2: pendingDraft is numeric');
      assert(typeof data.draftReports === 'number', 'Card 3: draftReports is numeric');
      assert(typeof data.pendingVerification === 'number', 'Card 4: pendingVerification is numeric');
      assert(typeof data.underReview === 'number', 'Card 5: underReview is numeric');
      assert(typeof data.verifiedReports === 'number', 'Card 6: verifiedReports is numeric');
      assert(typeof data.readyForRelease === 'number', 'Card 7: readyForRelease is numeric');
      assert(typeof data.releasedReports === 'number', 'Card 8: releasedReports is numeric');
      assert(typeof data.rejectedReturned === 'number', 'Card 9: rejectedReturned is numeric');
      assert(typeof data.criticalFindings === 'number', 'Card 10: criticalFindings is numeric');

      console.log('    Summary Snapshot:', data);
    }

    // ── 2. Create Initial Completed Study for Reporting ──────────
    console.log('\n--- 2. Create Completed Study Ready for Reporting ---');
    {
      createdReport = await RadiologyReport.create({
        patient: testPatient._id,
        patientId: testPatient.patientId || 'P-REP-001',
        patientName: `${testPatient.firstName} ${testPatient.lastName}`,
        doctor: testDoctor._id,
        doctorName: `Dr. ${testDoctor.firstName} ${testDoctor.lastName}`,
        department: 'Neurology',
        examinationName: 'Brain MRI Non-Contrast',
        modality: 'MRI',
        bodyPart: 'Brain / Head',
        priority: 'Urgent',
        status: 'Completed',
        studyStartedAt: new Date(Date.now() - 3600000),
        studyCompletedAt: new Date(),
        performedBy: testRadiologist._id,
        assignedRadiologist: testRadiologist._id,
        clinicalIndication: 'Persistent refractory headache and dizziness',
      });

      assert(createdReport && createdReport._id, `Created completed study: ${createdReport.requestId} (Report ID: ${createdReport.reportId})`);
    }

    // ── 3. Testing Reports Worklist Table (18 Columns & Filters) ───
    console.log('\n--- 3. Testing Reports Worklist Table (18 Columns & Filters) ---');
    {
      const req = {
        user: testRadiologist,
        query: { search: createdReport.requestId, page: 1, limit: 10 },
      };
      const res = mockResponse();

      await radiologyController.getImagingReports(req, res, () => {});

      assert(res.statusCode === 200, 'getImagingReports returned HTTP 200');
      assert(res.body && res.body.success === true, 'getImagingReports returned success');

      const items = res.body.data;
      assert(Array.isArray(items) && items.length > 0, 'Found created study in worklist');

      const item = items.find((i) => i._id.toString() === createdReport._id.toString());
      assert(!!item, 'Matching report record present in worklist array');

      // Verify all 18 Columns / Fields
      assert(!!item.reportId, 'Col 1: reportId present');
      assert(!!item.studyId, 'Col 2: studyId present');
      assert(!!item.requestId, 'Col 3: requestId present');
      assert(!!item.patientName && !!item.patientId, 'Col 4: patient info present');
      assert(item.modality === 'MRI', 'Col 5: modality matches MRI');
      assert(item.examinationName === 'Brain MRI Non-Contrast', 'Col 6: procedure present');
      assert(!!item.examinationDate || !!item.studyCompletedAt, 'Col 7: study date present');
      assert(!!item.assignedRadiologist, 'Col 8: assigned radiologist present');
      assert('reportingRadiologistName' in item, 'Col 9: reporting radiologist field present');
      assert(item.status === 'Completed', 'Col 10: status matches Completed');
      assert(item.priority === 'Urgent', 'Col 11: priority matches Urgent');
      assert('isCritical' in item, 'Col 12: critical finding indicator present');
      assert(!!item.createdAt, 'Col 13: created date present');
      assert(!!item.updatedAt, 'Col 14: last update date present');
      assert('verifiedByName' in item, 'Col 15: verified by field present');
      assert('releasedAt' in item, 'Col 16: released date field present');
      assert('version' in item, 'Col 17: version field present');
      assert(!!item._id, 'Col 18: ID available for table actions');

      assert(!!res.body.summary, 'Summary payload attached to list response');
    }

    // ── 4. Single Report Details (getReportById) ───────────────────
    console.log('\n--- 4. Single Report Details (getReportById) ---');
    {
      const req = { user: testRadiologist, params: { id: createdReport._id } };
      const res = mockResponse();

      await radiologyController.getReportById(req, res, () => {});

      assert(res.statusCode === 200, 'getReportById returned HTTP 200');
      assert(res.body.data._id.toString() === createdReport._id.toString(), 'Returned matching report ID');
      assert(!!res.body.data.patient, 'Patient details populated');
      assert(!!res.body.data.doctor, 'Ordering physician details populated');
    }

    // ── 5. Save Report Draft (submitReportEntry isDraft=true) ───────
    console.log('\n--- 5. Save Report Draft (submitReportEntry isDraft=true) ---');
    {
      const req = {
        user: testRadiologist,
        params: { id: createdReport._id },
        body: {
          technique: 'Multiplanar T1, T2, FLAIR, and DWI sequences of the brain without contrast.',
          comparison: 'None available.',
          findings: 'Draft: Normal ventricular system. No obvious acute infarction on DWI.',
          impression: 'Preliminary draft impression: Unremarkable non-contrast MRI brain.',
          recommendations: 'Complete full review.',
          isDraft: true,
        },
      };
      const res = mockResponse();

      await radiologyController.submitReportEntry(req, res, () => {});

      assert(res.statusCode === 200, 'Saving draft returned HTTP 200');
      assert(res.body.data.status === 'Report Draft', 'Status updated to "Report Draft"');
      assert(res.body.data.findings.includes('Draft: Normal'), 'Draft findings persisted in database');
      assert(res.body.data.technique.includes('Multiplanar'), 'Technique persisted');
    }

    // ── 6. Submit Report for Verification (Validation & Notification) ─
    console.log('\n--- 6. Submit Report for Verification (Validation & Notification) ---');
    {
      // Missing findings/impression validation
      const invalidReq = {
        user: testRadiologist,
        params: { id: createdReport._id },
        body: { findings: '', impression: '', isDraft: false },
      };
      const invalidRes = mockResponse();
      let rejected = false;
      await radiologyController.submitReportEntry(invalidReq, invalidRes, (err) => {
        if (err && err.statusCode === 400) rejected = true;
      });
      assert(rejected, 'Submission without findings/impression rejected with HTTP 400');

      // Valid submission with STAT Critical flag
      const validReq = {
        user: testRadiologist,
        params: { id: createdReport._id },
        body: {
          technique: 'Axial T1, T2, FLAIR, coronal T2, and diffusion-weighted imaging of the brain.',
          comparison: 'None available for comparison.',
          findings: 'Intracranial ventricles and basal cisterns are within normal limits. However, there is a small focal acute subdural hematoma along the right cerebral convexity with minimal local mass effect.',
          impression: '1. Small acute right subdural hematoma. 2. No midline shift.',
          recommendations: 'Immediate neurosurgical evaluation advised.',
          isDraft: false,
          isCritical: true,
          criticalSeverity: 'Critical',
          criticalNotes: 'Acute right subdural hematoma noted. STAT notification dispatched.',
        },
      };
      const validRes = mockResponse();
      await radiologyController.submitReportEntry(validReq, validRes, () => {});

      assert(validRes.statusCode === 200, 'Submitting report returned HTTP 200');
      assert(validRes.body.data.status === 'Report Pending Verification', 'Status updated to "Report Pending Verification"');
      assert(!!validRes.body.data.reportSubmittedAt, 'reportSubmittedAt recorded');
      assert(validRes.body.data.isCritical === true, 'isCritical flagged as true');
      assert(validRes.body.data.criticalNotified === true, 'criticalNotified recorded as true');
    }

    // ── 7. Start Review (startReportReview) ─────────────────────────
    console.log('\n--- 7. Start Review in Workstation (startReportReview) ---');
    {
      const req = { user: testReviewer, params: { id: createdReport._id } };
      const res = mockResponse();

      await radiologyController.startReportReview(req, res, () => {});

      assert(res.statusCode === 200, 'startReportReview returned HTTP 200');
      assert(res.body.data.status === 'Under Review', 'Status transitioned to "Under Review"');
    }

    // ── 8. Return Report for Correction (Mandatory Reason) ─────────
    console.log('\n--- 8. Return Report for Correction (Mandatory Reason) ---');
    {
      // Missing reason should fail
      const reqNoReason = { user: testReviewer, params: { id: createdReport._id }, body: { returnReason: '' } };
      const resNoReason = mockResponse();
      let rejected = false;
      await radiologyController.returnReport(reqNoReason, resNoReason, (err) => {
        if (err && err.statusCode === 400) rejected = true;
      });
      assert(rejected, 'Return without mandatory reason rejected with HTTP 400');

      // Valid return
      const reqValid = {
        user: testReviewer,
        params: { id: createdReport._id },
        body: { returnReason: 'Please measure exact maximum thickness of the subdural collection in millimeters.' },
      };
      const resValid = mockResponse();
      await radiologyController.returnReport(reqValid, resValid, () => {});

      assert(resValid.statusCode === 200, 'Return with reason returned HTTP 200');
      assert(resValid.body.data.status === 'Returned for Correction', 'Status set to "Returned for Correction"');
      assert(resValid.body.data.returnReason.includes('maximum thickness'), 'Return reason saved in database');
      assert(!!resValid.body.data.returnedAt, 'returnedAt timestamp recorded');

      // Correct and resubmit
      const resubmitReq = {
        user: testRadiologist,
        params: { id: createdReport._id },
        body: {
          findings: 'Intracranial ventricles and basal cisterns are within normal limits. There is an acute right hemispheric subdural hematoma measuring maximum 4.2 mm in thickness without midline shift.',
          impression: '1. Acute right subdural hematoma (4.2 mm thickness). 2. No herniation or midline shift.',
          isDraft: false,
          isCritical: true,
          criticalSeverity: 'Critical',
          criticalNotes: 'Acute subdural hematoma 4.2 mm thickness.',
        },
      };
      const resubmitRes = mockResponse();
      await radiologyController.submitReportEntry(resubmitReq, resubmitRes, () => {});
      assert(resubmitRes.body.data.status === 'Report Pending Verification', 'Corrected report resubmitted to "Report Pending Verification"');
    }

    // ── 9. Verify Report Sign-off (verifyReport) ────────────────────
    console.log('\n--- 9. Verify Report Sign-off (verifyReport) ---');
    {
      const req = {
        user: testReviewer,
        params: { id: createdReport._id },
        body: { verificationNotes: 'Electronically signed and approved by attending neuroradiologist.' },
      };
      const res = mockResponse();

      await radiologyController.verifyReport(req, res, () => {});

      assert(res.statusCode === 200, 'verifyReport returned HTTP 200');
      assert(res.body.data.status === 'Verified', 'Status set to "Verified"');
      assert(!!res.body.data.verifiedAt, 'verifiedAt timestamp saved');
      assert(res.body.data.verifiedBy.toString() === testReviewer._id.toString(), 'verifiedBy matches reviewer');
      assert(res.body.data.isReleased === false, 'Verified report is NOT automatically released');
    }

    // ── 10. Controlled Release Workflow (releaseReport) ────────────
    console.log('\n--- 10. Controlled Release Workflow (releaseReport) ---');
    {
      const req = { user: testReviewer, params: { id: createdReport._id } };
      const res = mockResponse();

      await radiologyController.releaseReport(req, res, () => {});

      assert(res.statusCode === 200, 'releaseReport returned HTTP 200');
      assert(res.body.data.status === 'Released', 'Status set to "Released"');
      assert(res.body.data.isReleased === true, 'isReleased flag set to true');
      assert(!!res.body.data.releasedAt, 'releasedAt timestamp recorded');
      assert(res.body.data.releasedBy.toString() === testReviewer._id.toString(), 'releasedBy matches user');
    }

    // ── 11. Post-Release Clinical Amendment (amendReport) ──────────
    console.log('\n--- 11. Post-Release Clinical Amendment (amendReport) ---');
    {
      // Missing amendment reason should fail
      const reqNoReason = {
        user: testRadiologist,
        params: { id: createdReport._id },
        body: { amendmentReason: '' },
      };
      const resNoReason = mockResponse();
      let rejected = false;
      await radiologyController.amendReport(reqNoReason, resNoReason, (err) => {
        if (err && err.statusCode === 400) rejected = true;
      });
      assert(rejected, 'Amendment without mandatory reason rejected with HTTP 400');

      // Valid amendment
      const reqValid = {
        user: testRadiologist,
        params: { id: createdReport._id },
        body: {
          findings: 'Intracranial ventricles and basal cisterns are within normal limits. There is an acute right hemispheric subdural hematoma measuring maximum 4.2 mm in thickness. Additional review with prior outside CT confirms this is newly developed within the last 48 hours.',
          impression: '1. New acute right subdural hematoma (4.2 mm). 2. Stable parenchymal volume.',
          amendmentReason: 'Amended with comparison data from external trauma center CT received post-release.',
        },
      };
      const resValid = mockResponse();
      await radiologyController.amendReport(reqValid, resValid, () => {});

      assert(resValid.statusCode === 200, 'amendReport returned HTTP 200');
      assert(resValid.body.data.status === 'Report Pending Verification', 'Amended report reset to "Report Pending Verification"');
      assert(resValid.body.data.isReleased === false, 'Amended report unreleased until re-verified');
      assert(resValid.body.data.version === 2, 'Document version incremented to v2');
      assert(resValid.body.data.amendments.length === 1, 'Previous version archived in amendments array');
      assert(resValid.body.data.amendments[0].amendmentReason.includes('comparison data'), 'Amendment reason archived in history');

      // Re-verify amended report
      const reVerifyReq = {
        user: testReviewer,
        params: { id: createdReport._id },
        body: { verificationNotes: 'Amended report reviewed and re-verified.' },
      };
      const reVerifyRes = mockResponse();
      await radiologyController.verifyReport(reVerifyReq, reVerifyRes, () => {});
      assert(reVerifyRes.body.data.status === 'Verified', 'Amended report successfully re-verified');
    }

    // ── 12. STAT Critical Findings & Acknowledgment ────────────────
    console.log('\n--- 12. STAT Critical Findings & Acknowledgment ---');
    {
      const req = { user: testRadiologist };
      const res = mockResponse();

      await radiologyController.getCriticalFindings(req, res, () => {});

      assert(res.statusCode === 200, 'getCriticalFindings returned HTTP 200');
      assert(Array.isArray(res.body.data), 'Critical findings returned as array');

      const finding = res.body.data.find((f) => f._id.toString() === createdReport._id.toString());
      assert(!!finding, 'Created STAT finding found in critical findings queue');

      // Acknowledge read-back
      const ackReq = {
        user: testDoctor,
        params: { id: createdReport._id },
        body: {
          acknowledgedBy: 'Dr. Marcus Vance',
          communicationChannel: 'Telephone Direct Call',
          notes: 'Findings read back and confirmed with Dr. Vance at 15:00. Patient prepped for ICU transfer.',
        },
      };
      const ackRes = mockResponse();
      await radiologyController.acknowledgeCritical(ackReq, ackRes, () => {});

      assert(ackRes.statusCode === 200, 'acknowledgeCritical returned HTTP 200');
      assert(ackRes.body.data.criticalAcknowledged === true, 'criticalAcknowledged saved as true');
      assert(!!ackRes.body.data.criticalAcknowledgedAt, 'criticalAcknowledgedAt timestamp saved');
      assert(ackRes.body.data.criticalAcknowledgedByName === 'Dr. Marcus Vance', 'criticalAcknowledgedByName saved');
    }

    // ── 13. Printable Diagnostic Sheet Data (getReportPrintData) ────
    console.log('\n--- 13. Printable Diagnostic Sheet Data (getReportPrintData) ---');
    {
      const req = { user: testRadiologist, params: { id: createdReport._id } };
      const res = mockResponse();

      await radiologyController.getReportPrintData(req, res, () => {});

      assert(res.statusCode === 200, 'getReportPrintData returned HTTP 200');
      assert(!!res.body.data.hospital, 'Hospital branding details present');
      assert(!!res.body.data.patient, 'Patient demographic details present');
      assert(!!res.body.data.report, 'Report diagnostic content present');
      assert(!!res.body.data.report.watermark, 'Watermark label present');
      assert(res.body.data.report.version === 2, 'Print sheet reflects version 2');
    }

    // ── 14. Audit Log Persistence ──────────────────────────────────
    console.log('\n--- 14. Audit Log Persistence ---');
    {
      const auditEntries = await AuditLog.find({
        module: 'radiology',
        resourceId: createdReport._id.toString(),
      });

      assert(auditEntries.length >= 3, `Found ${auditEntries.length} audit trail logs for report operations`);
      const actions = auditEntries.map((a) => a.action);
      assert(actions.includes('SUBMIT_REPORT'), 'Audit log recorded SUBMIT_REPORT');
      assert(actions.includes('VERIFY_REPORT'), 'Audit log recorded VERIFY_REPORT');
      assert(actions.includes('RELEASE_REPORT'), 'Audit log recorded RELEASE_REPORT');
      assert(actions.includes('AMEND_REPORT'), 'Audit log recorded AMEND_REPORT');
    }

    // ── Clean Up Test Fixtures ─────────────────────────────────────
    console.log('\n--- Cleaning up temporary test fixtures ---');
    await RadiologyReport.deleteMany({ _id: createdReport._id });
    await User.deleteMany({ _id: { $in: [testRadiologist._id, testReviewer._id] } });
    await AuditLog.deleteMany({ resourceId: createdReport._id.toString() });
    await Notification.deleteMany({ relatedId: createdReport._id });
    console.log('✓ Cleanup complete');

  } catch (err) {
    console.error('Test suite error:', err);
    results.failed++;
  } finally {
    await mongoose.disconnect();
    console.log('\n===============================================================');
    console.log(`   TEST RESULTS: ${results.passed} PASSED | ${results.failed} FAILED`);
    console.log('===============================================================');
    if (results.failed > 0) {
      process.exit(1);
    }
  }
}

runTests();

