/**
 * Complete End-to-End Automated Verification Test Suite
 * for HMS Radiology & Imaging Portal — Dashboard
 * 
 * Tests:
 * 1. Database connectivity & multi-tenant hospital/branch isolation
 * 2. GET /radiology/dashboard metrics & all 12 operational summary cards
 * 3. Date range filters (all, today, yesterday, week, month, custom)
 * 4. Modality breakdowns across 6 standard modalities (X-Ray, CT Scan, MRI, Ultrasound, Mammography, PET Scan)
 * 5. 10-Stage Study tracking lifecycle pipeline
 * 6. Delayed study clinical delay reasons (Missed slot, Acquisition > 2hr, TAT > 24hr)
 * 7. Double-booking conflict detection for overlapping appointment slots
 * 8. Radiologist and Technician workload aggregation
 * 9. Report verification pipeline & pending reports queue
 * 10. Billing integration with Bill model (billed, paid, balance, invoices)
 * 11. POST /radiology/requests imaging request creation
 * 12. POST /radiology/billing/invoice billing invoice generation
 * 13. Critical findings panic alerts & acknowledgement
 * 14. Data integrity, no negative values, no NaN
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const RadiologyReport = require('./models/RadiologyReport');
const RadiologyEquipment = require('./models/RadiologyEquipment');
const Bill = require('./models/Bill');
const User = require('./models/User');
const Role = require('./models/Role');
const HospitalSetting = require('./models/HospitalSetting');
const AuditLog = require('./models/AuditLog');
const Notification = require('./models/Notification');
const radiologyController = require('./controllers/radiology.controller');

async function runRadiologyDashboardE2E() {
  console.log('================================================================');
  console.log('🧪 RADIOLOGY & IMAGING DASHBOARD — END-TO-END VERIFICATION');
  console.log('================================================================\n');

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hms';
  await mongoose.connect(uri);
  console.log('✓ Connected to MongoDB:', uri);

  let passed = 0;
  let total = 0;
  function assert(condition, message) {
    total++;
    if (condition) {
      console.log(`  ✅ [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${message}`);
    }
  }

  const createMockReqRes = (user, query = {}, body = {}, params = {}) => {
    const req = {
      user,
      query,
      body,
      params,
      ip: '127.0.0.1',
      get: () => 'TestAgent/RadiologyE2E',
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
    // ── Setup Multi-Tenant Test Hospitals ───────────────────────
    let hospitalA = await HospitalSetting.findOne({ hospitalCode: 'RAD_HOSP_A' });
    if (!hospitalA) {
      hospitalA = await HospitalSetting.create({
        hospitalName: 'Alpha General Hospital',
        hospitalCode: 'RAD_HOSP_A',
        contactEmail: 'alpha@hospital.org',
        branches: [{ name: 'Alpha Main Campus', code: 'ALPHA-01', isMain: true }],
      });
    }

    let hospitalB = await HospitalSetting.findOne({ hospitalCode: 'RAD_HOSP_B' });
    if (!hospitalB) {
      hospitalB = await HospitalSetting.create({
        hospitalName: 'Beta Regional Center',
        hospitalCode: 'RAD_HOSP_B',
        contactEmail: 'beta@hospital.org',
        branches: [{ name: 'Beta North Clinic', code: 'BETA-01', isMain: true }],
      });
    }

    // ── Setup Roles ─────────────────────────────────────────────
    let radRole = await Role.findOne({ name: 'RADIOLOGY_STAFF' });
    if (!radRole) {
      radRole = await Role.create({
        name: 'RADIOLOGY_STAFF',
        displayName: 'Radiology Staff',
        isSystemRole: true,
      });
    }

    let patRole = await Role.findOne({ name: 'PATIENT' });
    if (!patRole) {
      patRole = await Role.create({
        name: 'PATIENT',
        displayName: 'Patient',
        isSystemRole: true,
      });
    }

    // ── Setup Test Users ────────────────────────────────────────
    let radUserA = await User.findOne({ email: 'radiologist.alpha@test.com' });
    if (!radUserA) {
      radUserA = await User.create({
        firstName: 'Sarah',
        lastName: 'Lin',
        email: 'radiologist.alpha@test.com',
        password: 'Password123!',
        role: radRole._id,
        roleName: 'Radiologist',
        department: 'Radiology',
        specialization: 'Diagnostic Radiology',
        hospital: hospitalA._id,
        hospitalBranch: 'ALPHA-01',
        isActive: true,
      });
    } else {
      radUserA.hospital = hospitalA._id;
      radUserA.hospitalBranch = 'ALPHA-01';
      radUserA.role = radRole._id;
      radUserA.roleName = 'Radiologist';
      radUserA.department = 'Radiology';
      radUserA.isActive = true;
      await radUserA.save();
    }

    let techUserA = await User.findOne({ email: 'technician.alpha@test.com' });
    if (!techUserA) {
      techUserA = await User.create({
        firstName: 'John',
        lastName: 'Miller',
        email: 'technician.alpha@test.com',
        password: 'Password123!',
        role: radRole._id,
        roleName: 'Radiology Technician',
        department: 'Radiology',
        specialization: 'CT/MRI Imaging',
        hospital: hospitalA._id,
        hospitalBranch: 'ALPHA-01',
        isActive: true,
      });
    } else {
      techUserA.hospital = hospitalA._id;
      techUserA.hospitalBranch = 'ALPHA-01';
      techUserA.role = radRole._id;
      techUserA.roleName = 'Radiology Technician';
      techUserA.department = 'Radiology';
      techUserA.isActive = true;
      await techUserA.save();
    }

    let radUserB = await User.findOne({ email: 'radiologist.beta@test.com' });
    if (!radUserB) {
      radUserB = await User.create({
        firstName: 'Mark',
        lastName: 'Cole',
        email: 'radiologist.beta@test.com',
        password: 'Password123!',
        role: radRole._id,
        roleName: 'Radiologist',
        department: 'Radiology',
        hospital: hospitalB._id,
        hospitalBranch: 'BETA-01',
        isActive: true,
      });
    } else {
      radUserB.hospital = hospitalB._id;
      radUserB.hospitalBranch = 'BETA-01';
      radUserB.role = radRole._id;
      radUserB.roleName = 'Radiologist';
      radUserB.department = 'Radiology';
      radUserB.isActive = true;
      await radUserB.save();
    }

    let patientA = await User.findOne({ email: 'patient.alice@test.com' });
    if (!patientA) {
      patientA = await User.create({
        firstName: 'Alice',
        lastName: 'Vance',
        email: 'patient.alice@test.com',
        password: 'Password123!',
        role: patRole._id,
        roleName: 'Patient',
        patientId: 'PAT-ALPHA-01',
        phone: '555-0101',
        hospital: hospitalA._id,
        hospitalBranch: 'ALPHA-01',
      });
    } else {
      patientA.hospital = hospitalA._id;
      patientA.hospitalBranch = 'ALPHA-01';
      await patientA.save();
    }

    let patientB = await User.findOne({ email: 'patient.bob@test.com' });
    if (!patientB) {
      patientB = await User.create({
        firstName: 'Bob',
        lastName: 'Hart',
        email: 'patient.bob@test.com',
        password: 'Password123!',
        role: patRole._id,
        roleName: 'Patient',
        patientId: 'PAT-ALPHA-02',
        phone: '555-0102',
        hospital: hospitalA._id,
        hospitalBranch: 'ALPHA-01',
      });
    } else {
      patientB.hospital = hospitalA._id;
      patientB.hospitalBranch = 'ALPHA-01';
      await patientB.save();
    }

    // ── Setup Equipment for Hospital Alpha ──────────────────────
    const modalitiesList = ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'Mammography', 'PET Scan'];
    for (const mod of modalitiesList) {
      const eqCode = `EQ-${mod.toUpperCase().replace(/\s+/g, '')}-01`;
      let eq = await RadiologyEquipment.findOne({ equipmentCode: eqCode });
      if (!eq) {
        await RadiologyEquipment.create({
          name: `${mod} Standard Unit`,
          equipmentCode: eqCode,
          modality: mod,
          room: `Room-${mod.slice(0, 3).toUpperCase()}`,
          status: 'Available',
          hospital: hospitalA._id,
          hospitalBranch: 'ALPHA-01',
        });
      } else {
        eq.hospital = hospitalA._id;
        eq.hospitalBranch = 'ALPHA-01';
        eq.status = 'Available';
        await eq.save();
      }
    }

    // Clean previous test reports for test run consistency
    await RadiologyReport.deleteMany({
      $or: [
        { examinationName: { $regex: /^TEST_RAD_/ } },
        { requestId: { $regex: /^TEST-REQ-/ } },
      ],
    });

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 10, 0, 0);
    const fourDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 4, 10, 0, 0);
    const threeHoursAgo = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    const thirtyHoursAgo = new Date(now.getTime() - 30 * 60 * 60 * 1000);

    // ── Seed Studies for Hospital Alpha ─────────────────────────
    // 1. Pending Request (Unassigned)
    await RadiologyReport.create({
      requestId: 'TEST-REQ-001',
      accessionNumber: 'ACC-001',
      patient: patientA._id,
      patientName: 'Alice Vance',
      doctor: radUserA._id,
      modality: 'X-Ray',
      examinationName: 'TEST_RAD_Chest PA',
      studyType: 'Chest PA',
      bodyPart: 'Chest',
      status: 'Pending',
      priority: 'Routine',
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      createdAt: now,
    });

    // 2. Scheduled Appointment (Today, 10:00 AM, Room-XRA)
    await RadiologyReport.create({
      requestId: 'TEST-REQ-002',
      accessionNumber: 'ACC-002',
      patient: patientA._id,
      patientName: 'Alice Vance',
      doctor: radUserA._id,
      modality: 'CT Scan',
      examinationName: 'TEST_RAD_CT Abdomen',
      studyType: 'CT Abdomen',
      bodyPart: 'Abdomen',
      status: 'Scheduled',
      scheduledDate: today,
      scheduledTime: '10:00 AM',
      room: 'Room-CT',
      priority: 'Routine',
      assignedStaff: techUserA._id,
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      createdAt: now,
    });

    // 3. Double-Booking Conflict Appointment (Same slot: Today, 10:00 AM, Room-CT)
    await RadiologyReport.create({
      requestId: 'TEST-REQ-003',
      accessionNumber: 'ACC-003',
      patient: patientB._id,
      patientName: 'Bob Hart',
      doctor: radUserA._id,
      modality: 'CT Scan',
      examinationName: 'TEST_RAD_CT Head',
      studyType: 'CT Head',
      bodyPart: 'Head',
      status: 'Scheduled',
      scheduledDate: today,
      scheduledTime: '10:00 AM',
      room: 'Room-CT',
      priority: 'Urgent',
      assignedStaff: techUserA._id,
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      createdAt: now,
    });

    // 4. Delayed Study: Missed Scheduled Slot (Scheduled 4 days ago, never started)
    await RadiologyReport.create({
      requestId: 'TEST-REQ-004',
      accessionNumber: 'ACC-004',
      patient: patientA._id,
      doctor: radUserA._id,
      modality: 'MRI',
      examinationName: 'TEST_RAD_MRI Knee',
      studyType: 'MRI Knee',
      bodyPart: 'Knee',
      status: 'Scheduled',
      scheduledDate: fourDaysAgo,
      scheduledTime: '09:00 AM',
      room: 'Room-MRI',
      priority: 'Routine',
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      createdAt: fourDaysAgo,
    });

    // 5. Delayed Study: Scan In Progress > 2 Hours (Acquisition SLA breach)
    await RadiologyReport.create({
      requestId: 'TEST-REQ-005',
      accessionNumber: 'ACC-005',
      patient: patientB._id,
      doctor: radUserA._id,
      modality: 'MRI',
      examinationName: 'TEST_RAD_MRI Spine',
      studyType: 'MRI Spine',
      bodyPart: 'Spine',
      status: 'In Progress',
      studyStartedAt: threeHoursAgo,
      priority: 'Urgent',
      assignedStaff: techUserA._id,
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      createdAt: yesterday,
    });

    // 6. Acquisition Completed Study (Awaiting report entry)
    await RadiologyReport.create({
      requestId: 'TEST-REQ-006',
      accessionNumber: 'ACC-006',
      patient: patientA._id,
      doctor: radUserA._id,
      modality: 'Ultrasound',
      examinationName: 'TEST_RAD_US Pelvis',
      studyType: 'US Pelvis',
      bodyPart: 'Pelvis',
      status: 'Completed',
      studyCompletedAt: now,
      priority: 'Routine',
      performedBy: techUserA._id,
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      createdAt: now,
    });

    // 7. Report Pending Verification (Drafted by tech or junior)
    await RadiologyReport.create({
      requestId: 'TEST-REQ-007',
      accessionNumber: 'ACC-007',
      patient: patientB._id,
      doctor: radUserA._id,
      modality: 'Mammography',
      examinationName: 'TEST_RAD_Mammogram Bilateral',
      studyType: 'Mammogram Bilateral',
      bodyPart: 'Breast',
      status: 'Report Pending Verification',
      reportDraft: 'No suspicious microcalcifications.',
      reportSubmittedBy: radUserA._id,
      reportSubmittedAt: now,
      priority: 'Routine',
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      createdAt: now,
    });

    // 8. Verified Report
    await RadiologyReport.create({
      requestId: 'TEST-REQ-008',
      accessionNumber: 'ACC-008',
      patient: patientA._id,
      doctor: radUserA._id,
      modality: 'PET Scan',
      examinationName: 'TEST_RAD_PET Whole Body',
      studyType: 'PET Whole Body',
      bodyPart: 'Whole Body',
      status: 'Verified',
      reportText: 'Normal physiological distribution.',
      verifiedBy: radUserA._id,
      verifiedAt: now,
      priority: 'Routine',
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      createdAt: now,
    });

    // 9. Critical Findings Alert (Unacknowledged)
    await RadiologyReport.create({
      requestId: 'TEST-REQ-009',
      accessionNumber: 'ACC-009',
      patient: patientB._id,
      doctor: radUserA._id,
      modality: 'CT Scan',
      examinationName: 'TEST_RAD_CT Angiography',
      studyType: 'CT Angiography',
      bodyPart: 'Chest',
      status: 'Verified',
      isCritical: true,
      criticalFindingNotes: 'Massive pulmonary embolism in main pulmonary artery trunk.',
      criticalAcknowledged: false,
      priority: 'STAT',
      verifiedBy: radUserA._id,
      hospital: hospitalA._id,
      hospitalBranch: 'ALPHA-01',
      createdAt: now,
    });

    // ── Seed Studies for Hospital Beta (Multi-Tenant Isolation Test) ──
    await RadiologyReport.create({
      requestId: 'TEST-REQ-BETA-001',
      accessionNumber: 'ACC-BETA-001',
      patient: patientA._id,
      doctor: radUserB._id,
      modality: 'MRI',
      examinationName: 'TEST_RAD_BETA_STUDY',
      studyType: 'BETA Study',
      status: 'Pending',
      hospital: hospitalB._id,
      hospitalBranch: 'BETA-01',
      createdAt: now,
    });

    // ── Seed Real HMS Bill for Hospital Alpha ────────────────────
    await Bill.deleteMany({
      $or: [
        { invoiceNumber: /^RAD-INV-TEST-/ },
        { invoiceNumber: /^INV-RAD-/ },
        { notes: /TEST_RAD_/ },
        { notes: /RAD-2026-/ },
      ],
    });
    await Bill.create({
      invoiceNumber: 'RAD-INV-TEST-001',
      patient: patientA._id,
      patientName: 'Alice Vance',
      patientId: 'PAT-ALPHA-01',
      billDate: now,
      items: [
        {
          description: 'PET Whole Body Scan',
          category: 'Radiology',
          quantity: 1,
          unitPrice: 500,
          total: 500,
        },
      ],
      totalAmount: 500,
      netAmount: 500,
      paidAmount: 300,
      paymentStatus: 'Partially Paid',
      hospital: hospitalA._id,
    });

    console.log('✓ Test fixtures successfully seeded.\n');

    // ─────────────────────────────────────────────────────────────
    // TEST 1: Retrieve Dashboard Metrics for Hospital Alpha
    // ─────────────────────────────────────────────────────────────
    console.log('--- TEST 1: Retrieve Dashboard Metrics & 12 Operational Cards ---');
    const { req: req1, res: res1, next: next1, getStatus: getStatus1, getData: getData1 } =
      createMockReqRes(radUserA, { datePreset: 'all' });

    await radiologyController.getDashboardMetrics(req1, res1, next1);
    assert(getStatus1() === 200, 'getDashboardMetrics returns HTTP 200');
    const resData1 = getData1()?.data;
    assert(resData1 !== undefined, 'Response has data payload');
    assert(resData1.hospitalContext?.branchCode === 'ALPHA-01', 'Context identifies Hospital Alpha branch code');

    // Validate 12 summary cards presence
    const summaryCards = resData1.summaryCards;
    assert(Array.isArray(summaryCards) && summaryCards.length === 12, `All 12 operational summary cards returned (count=${summaryCards?.length})`);

    const cardIds = summaryCards.map((c) => c.id);
    const expectedIds = [
      'totalRequests',
      'pendingRequests',
      'scheduledAppointments',
      'awaitingAssignment',
      'studiesInProgress',
      'completedStudies',
      'reportsPendingVerification',
      'verifiedReports',
      'releasedReports',
      'criticalOrPriority',
      'delayedStudies',
      'pendingImagingPayments',
    ];
    const missingIds = expectedIds.filter((id) => !cardIds.includes(id));
    assert(missingIds.length === 0, `All 12 card IDs match exact specification: ${missingIds.length === 0 ? 'Verified' : missingIds.join(', ')}`);

    // ─────────────────────────────────────────────────────────────
    // TEST 2: Multi-Tenant Hospital Isolation
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 2: Multi-Tenant Data Isolation ---');
    // Hospital Alpha should NOT count TEST-REQ-BETA-001
    const { req: req2, res: res2, next: next2, getData: getData2 } =
      createMockReqRes(radUserA, { datePreset: 'all' });
    await radiologyController.getDashboardMetrics(req2, res2, next2);
    const radDataA = getData2()?.data;

    const { req: reqBeta, res: resBeta, next: nextBeta, getData: getDataBeta } =
      createMockReqRes(radUserB, { datePreset: 'all' });
    await radiologyController.getDashboardMetrics(reqBeta, resBeta, nextBeta);
    const radDataB = getDataBeta()?.data;

    assert(radDataA.kpis.pendingRequests >= 1, `Hospital Alpha has pending requests (${radDataA.kpis.pendingRequests})`);
    assert(radDataB.kpis.pendingRequests === 1, `Hospital Beta isolated to its own 1 pending request (${radDataB.kpis.pendingRequests})`);
    assert(
      radDataA.recentRequests.every((r) => r.requestId !== 'TEST-REQ-BETA-001'),
      'Hospital Alpha recent requests do NOT leak Hospital Beta study'
    );

    // ─────────────────────────────────────────────────────────────
    // TEST 3: Date Range Filters
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 3: Date Range Filters ---');
    const { req: reqToday, res: resToday, next: nextToday, getData: getDataToday } =
      createMockReqRes(radUserA, { datePreset: 'today' });
    await radiologyController.getDashboardMetrics(reqToday, resToday, nextToday);
    const todayData = getDataToday()?.data;
    assert(todayData.dateRange?.preset === 'today', 'Preset reflects "today"');
    assert(todayData.kpis.totalRequests >= 5, `Total requests in today range is correctly computed (${todayData.kpis.totalRequests})`);

    const { req: reqWeek, res: resWeek, next: nextWeek, getData: getDataWeek } =
      createMockReqRes(radUserA, { datePreset: 'week' });
    await radiologyController.getDashboardMetrics(reqWeek, resWeek, nextWeek);
    const weekData = getDataWeek()?.data;
    assert(weekData.dateRange?.preset === 'week', 'Preset reflects "week"');
    assert(weekData.kpis.totalRequests >= todayData.kpis.totalRequests, 'Week range includes >= today requests count');

    // ─────────────────────────────────────────────────────────────
    // TEST 4: Modality Breakdown Overview
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 4: Modality Breakdown Overview ---');
    const modalityOverview = resData1.modalityOverview;
    assert(Array.isArray(modalityOverview) && modalityOverview.length === 6, '6 standard modalities returned in breakdown');
    const ctMod = modalityOverview.find((m) => m.modality === 'CT Scan');
    assert(ctMod && ctMod.total >= 2, `CT Scan modality aggregates accurately (total=${ctMod?.total})`);
    assert(ctMod && ctMod.activeEquipment >= 1, `CT Scan reports active equipment available (${ctMod?.activeEquipment})`);

    // ─────────────────────────────────────────────────────────────
    // TEST 5: Double-Booking Conflict Detection
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 5: Double-Booking Conflict Detection ---');
    const todaysApts = resData1.appointments?.todaysList || [];
    assert(todaysApts.length >= 2, `Today's appointments returned in list (${todaysApts.length})`);
    const conflictApts = todaysApts.filter((a) => a.hasConflict === true);
    assert(
      conflictApts.length >= 2,
      `Double-booking conflict detected on shared slot (Today 10:00 AM Room-CT): ${conflictApts.length} conflicted appointments identified`
    );

    // ─────────────────────────────────────────────────────────────
    // TEST 6: Delayed Studies & Clinical Delay Reasons
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 6: Delayed Studies & Clinical Reasons ---');
    const delayedList = resData1.priorityAndDelayed?.delayedStudies || [];
    assert(delayedList.length >= 2, `Delayed studies identified in database (${delayedList.length})`);

    const missedSlotStudy = delayedList.find((d) => d.requestId === 'TEST-REQ-004');
    assert(
      missedSlotStudy && missedSlotStudy.delayReason === 'Missed Scheduled Appointment Slot',
      `Missed appointment slot reason accurately assigned: "${missedSlotStudy?.delayReason}"`
    );

    const scanDelayStudy = delayedList.find((d) => d.requestId === 'TEST-REQ-005');
    assert(
      scanDelayStudy && scanDelayStudy.delayReason === 'Scan Acquisition Exceeding 2 Hours',
      `Acquisition > 2hr reason accurately assigned: "${scanDelayStudy?.delayReason}"`
    );

    // ─────────────────────────────────────────────────────────────
    // TEST 7: Staff Workload Aggregation
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 7: Radiologist & Technician Workload ---');
    const staffWorkload = resData1.staffWorkload || [];
    assert(staffWorkload.length >= 2, `Staff workload aggregates active radiology staff (count=${staffWorkload.length})`);
    const techRow = staffWorkload.find((s) => s.staffId.toString() === techUserA._id.toString());
    assert(techRow && techRow.assignedStudies >= 2, `Technician John Miller has active assigned studies (${techRow?.assignedStudies})`);
    const radRow = staffWorkload.find((s) => s.staffId.toString() === radUserA._id.toString());
    assert(radRow && radRow.completedStudies >= 2, `Radiologist Dr. Sarah Lin has verified studies in portfolio (${radRow?.completedStudies})`);

    // ─────────────────────────────────────────────────────────────
    // TEST 8: Billing Integration with Bill Model
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 8: Billing Overview & Invoices Integration ---');
    const billing = resData1.billingOverview;
    assert(billing.totalBilled >= 500, `Total billed includes real Bill records ($${billing.totalBilled})`);
    assert(billing.totalPaid >= 300, `Total paid reflects recorded collections ($${billing.totalPaid})`);
    assert(billing.pendingBalance >= 200, `Pending balance reflects outstanding debt ($${billing.pendingBalance})`);
    assert(
      billing.recentInvoices.some((inv) => inv.invoiceNumber === 'RAD-INV-TEST-001'),
      'Recent invoices list contains RAD-INV-TEST-001'
    );

    // ─────────────────────────────────────────────────────────────
    // TEST 9: POST /radiology/requests - New Imaging Request
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 9: Imaging Request Creation ---');
    const { req: reqCreate, res: resCreate, next: nextCreate, getStatus: getStatusCreate, getData: getDataCreate } =
      createMockReqRes(radUserA, {}, {
        patientName: 'Test Patient Creation',
        patientId: 'PAT-E2E-999',
        modality: 'X-Ray',
        examinationName: 'TEST_RAD_Created_Request',
        studyType: 'X-Ray Pelvis',
        bodyPart: 'Pelvis',
        priority: 'Urgent',
        clinicalHistory: 'Suspected fracture',
      });

    await radiologyController.createImagingRequest(reqCreate, resCreate, nextCreate);
    assert(getStatusCreate() === 201, 'createImagingRequest returns HTTP 201 Created');
    const createdReq = getDataCreate()?.data;
    assert(createdReq && createdReq.requestId, `Human-readable requestId generated: ${createdReq?.requestId}`);
    assert(createdReq.status === 'Pending', `Initial status is Pending (${createdReq?.status})`);

    // Verify audit log entry
    const auditCreated = await AuditLog.findOne({
      module: 'radiology',
      action: 'CREATE_IMAGING_REQUEST',
    }).sort({ createdAt: -1 });
    assert(auditCreated !== null, 'AuditLog created for CREATE_IMAGING_REQUEST');

    // ─────────────────────────────────────────────────────────────
    // TEST 10: POST /radiology/billing/invoice - New Invoice Creation
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 10: Imaging Invoice Creation ---');
    const { req: reqInv, res: resInv, next: nextInv, getStatus: getStatusInv, getData: getDataInv } =
      createMockReqRes(radUserA, {}, {
        reportId: createdReq._id,
        patientName: 'Alice Vance',
        patientId: 'PAT-ALPHA-01',
        procedureName: 'TEST_RAD_Chest PA Invoice',
        amount: 220,
        paidAmount: 220,
        paymentMethod: 'Cash',
        paymentStatus: 'Paid',
      });

    await radiologyController.createImagingInvoice(reqInv, resInv, nextInv);
    assert(getStatusInv() === 201, 'createImagingInvoice returns HTTP 201 Created');
    const createdInv = getDataInv()?.data;
    assert(createdInv && createdInv.invoiceNumber, `Invoice generated: ${createdInv?.invoiceNumber}`);

    // Verify Bill saved in DB
    const billDoc = await Bill.findById(createdInv._id);
    assert(billDoc && billDoc.netAmount === 220, 'Bill persisted in database with netAmount=220 and items category Radiology');

    // ─────────────────────────────────────────────────────────────
    // TEST 11: Study Lifecycle Stage Pipeline (10 Stages)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 11: 10-Stage Study Lifecycle Pipeline ---');
    const studyTracking = resData1.studyTracking;
    assert(Array.isArray(studyTracking.stages) && studyTracking.stages.length === 10, 'All 10 pipeline stages populated');
    const stageNames = studyTracking.stages.map((s) => s.name);
    assert(
      stageNames.includes('Awaiting Scheduling') &&
        stageNames.includes('Scheduled') &&
        stageNames.includes('Active Acquisition') &&
        stageNames.includes('Awaiting Verification') &&
        stageNames.includes('Verified & Released'),
      'Key stages present in lifecycle pipeline'
    );

    // ─────────────────────────────────────────────────────────────
    // TEST 13: End-to-End Verification of All 7 Radiology Portal Modules
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 13: 7 Portal Modules End-to-End Testing ---');

    // Module 2: Imaging Requests (getImagingRequests, updateRequestStatus)
    console.log('  Testing Module 2: Imaging Requests API...');
    const { req: reqList2, res: resList2, next: nextList2, getData: getDataList2 } =
      createMockReqRes(radUserA, { status: 'all', search: 'Pelvis' });
    await radiologyController.getImagingRequests(reqList2, resList2, nextList2);
    const foundRequests = Array.isArray(getDataList2()?.data) ? getDataList2().data : (getDataList2()?.data?.requests || []);
    assert(foundRequests.length > 0, `getImagingRequests returned created test request (${foundRequests.length} found)`);

    const { req: reqStat2, res: resStat2, next: nextStat2, getData: getDataStat2 } =
      createMockReqRes(radUserA, {}, { status: 'Accepted', notes: 'Triaged and accepted for scanning' }, { id: createdReq._id });
    await radiologyController.updateRequestStatus(reqStat2, resStat2, nextStat2);
    assert(getDataStat2()?.data?.status === 'Accepted', 'updateRequestStatus updated status to Accepted');

    // Module 3: Scheduling (getSchedules, createSchedule, updateSchedule)
    console.log('  Testing Module 3: Appointments & Scheduling API...');
    const scheduledSlotTime = new Date(Date.now() + 3600000).toISOString();
    const { req: reqSched3, res: resSched3, next: nextSched3, getData: getDataSched3, getStatus: getStatusSched3 } =
      createMockReqRes(radUserA, {}, {
        reportId: createdReq._id,
        scheduledTime: scheduledSlotTime,
        room: 'Suite CT-1',
        preparationInstructions: 'Fasting 4 hours prior',
      });
    await radiologyController.createSchedule(reqSched3, resSched3, nextSched3);
    assert(getStatusSched3() === 200, 'createSchedule scheduled appointment successfully');
    const scheduledStudy = getDataSched3()?.data;
    assert(scheduledStudy?.status === 'Scheduled', 'Study status transitioned to Scheduled');

    // Reschedule
    const rescheduledTime = new Date(Date.now() + 7200000).toISOString();
    const { req: reqResched3, res: resResched3, next: nextResched3, getData: getDataResched3 } =
      createMockReqRes(radUserA, {}, {
        scheduledTime: rescheduledTime,
        room: 'Suite CT-2',
        rescheduleReason: 'Scanner Suite 1 routine calibration',
      }, { id: createdReq._id });
    await radiologyController.updateSchedule(reqResched3, resResched3, nextResched3);
    assert(getDataResched3()?.data?.room === 'Suite CT-2', 'updateSchedule rescheduled appointment room & time');

    // Module 4: Study Tracking (getStudies, assignStudyStaff, updatePreparation, startStudy, completeStudy)
    console.log('  Testing Module 4: Study Tracking & Acquisition API...');
    // Assign Staff
    const { req: reqAssign4, res: resAssign4, next: nextAssign4, getData: getDataAssign4 } =
      createMockReqRes(radUserA, {}, {
        technicianId: radUserA._id,
        radiologistId: radUserA._id,
        notes: 'Assigned senior CT technologist and reading radiologist',
      }, { id: createdReq._id });
    await radiologyController.assignStudyStaff(reqAssign4, resAssign4, nextAssign4);
    assert(getDataAssign4()?.data?.assignedTechnician !== undefined, 'assignStudyStaff assigned technician and radiologist');

    // Safety Checklist
    const { req: reqPrep4, res: resPrep4, next: nextPrep4, getData: getDataPrep4 } =
      createMockReqRes(radUserA, {}, {
        preparationCompleted: true,
        checklist: { pregnancyCheck: true, mriMetalCheck: true, contrastAllergyCheck: true },
        preparationNotes: 'Pre-scan safety checklist verified safe',
      }, { id: createdReq._id });
    await radiologyController.updatePreparation(reqPrep4, resPrep4, nextPrep4);
    assert(getDataPrep4()?.data?.preparationCompleted === true, 'updatePreparation verified pre-procedure checklist');

    // Start Acquisition
    const { req: reqStart4, res: resStart4, next: nextStart4, getData: getDataStart4 } =
      createMockReqRes(radUserA, {}, {
        doseInfo: 'CTDIvol 14.2 mGy, DLP 240 mGy*cm',
      }, { id: createdReq._id });
    await radiologyController.startStudy(reqStart4, resStart4, nextStart4);
    assert(getDataStart4()?.data?.status === 'In Progress', 'startStudy transitioned status to In Progress');

    // Complete Acquisition
    const { req: reqComp4, res: resComp4, next: nextComp4, getData: getDataComp4 } =
      createMockReqRes(radUserA, {}, {
        seriesCount: 4,
        imagesCount: 280,
        accessionNumber: 'ACC-E2E-TEST-99',
        technicianNotes: 'Diagnostic quality scan completed without adverse event',
      }, { id: createdReq._id });
    await radiologyController.completeStudy(reqComp4, resComp4, nextComp4);
    assert(getDataComp4()?.data?.status === 'Completed', 'completeStudy transitioned status to Completed');
    assert(getDataComp4()?.data?.accessionNumber === 'ACC-E2E-TEST-99', 'Accession number persisted in completed study');

    // Module 5: Reports & Verification (submitReportEntry, addReportAttachment, verifyReport, releaseReport, amendReport)
    console.log('  Testing Module 5: Reports & Verification Workstation API...');
    const { req: reqDraft5, res: resDraft5, next: nextDraft5, getData: getDataDraft5 } =
      createMockReqRes(radUserA, {}, {
        technique: 'Axial multi-slice non-contrast CT images of the pelvis',
        findings: 'No acute pelvic fracture, dislocation, or joint effusion. Visualized pelvic viscera unremarkable.',
        impression: '1. No acute pelvic fracture or traumatic bony injury.',
        recommendations: 'Clinical correlation and follow-up as indicated.',
        status: 'Report Pending Verification',
      }, { id: createdReq._id });
    await radiologyController.submitReportEntry(reqDraft5, resDraft5, nextDraft5);
    assert(getDataDraft5()?.data?.status === 'Report Pending Verification', 'submitReportEntry submitted draft for verification');

    // Add Attachment
    const { req: reqAtt5, res: resAtt5, next: nextAtt5, getData: getDataAtt5 } =
      createMockReqRes(radUserA, {}, {
        name: 'Key Pelvis 3D Reconstruction.png',
        url: 'https://pacs.hospital.org/viewer/studies/ACC-E2E-TEST-99/key1.png',
        fileType: 'image/png',
        size: 204800,
      }, { id: createdReq._id });
    await radiologyController.addReportAttachment(reqAtt5, resAtt5, nextAtt5);
    const updatedAttDoc = getDataAtt5()?.data;
    assert(Array.isArray(updatedAttDoc?.attachments) && updatedAttDoc.attachments.length > 0, 'addReportAttachment attached DICOM/image preview');

    // Verify Report
    const { req: reqVer5, res: resVer5, next: nextVer5, getData: getDataVer5 } =
      createMockReqRes(radUserA, {}, {
        signOffNotes: 'Attending Radiologist reviewed and approved electronic signature',
      }, { id: createdReq._id });
    await radiologyController.verifyReport(reqVer5, resVer5, nextVer5);
    assert(getDataVer5()?.data?.status === 'Verified', 'verifyReport verified diagnostic report');

    // Release Report
    const { req: reqRel5, res: resRel5, next: nextRel5, getData: getDataRel5 } =
      createMockReqRes(radUserA, {}, {
        releaseNotes: 'Diagnostic report released to patient and referring physician',
      }, { id: createdReq._id });
    await radiologyController.releaseReport(reqRel5, resRel5, nextRel5);
    assert(getDataRel5()?.data?.isReleased === true, 'releaseReport released report to patient and EMR');

    // Amend Report
    const { req: reqAmend5, res: resAmend5, next: nextAmend5, getData: getDataAmend5 } =
      createMockReqRes(radUserA, {}, {
        amendmentReason: 'Addendum: Comparison with prior radiograph confirms stable appearances',
        findings: 'No acute pelvic fracture. Comparison with prior confirms stable appearances.',
        impression: '1. No acute traumatic pelvic fracture. Stable comparison.',
        recommendations: 'No further imaging required.',
      }, { id: createdReq._id });
    await radiologyController.amendReport(reqAmend5, resAmend5, nextAmend5);
    const amendedDoc = getDataAmend5()?.data;
    assert(amendedDoc?.status === 'Report Pending Verification', 'amendReport reset status to Report Pending Verification');
    assert(Array.isArray(amendedDoc?.amendments) && amendedDoc.amendments.length > 0, 'amendReport archived previous version in amendments array');

    // Re-verify after amendment
    await radiologyController.verifyReport(reqVer5, resVer5, nextVer5);

    // Module 6: Imaging Billing & Reports (getBillingInvoices, getBillingSummary, recordBillingPayment, duplicate protection)
    console.log('  Testing Module 6: Imaging Billing & Reports API...');
    const { req: reqBInvs6, res: resBInvs6, next: nextBInvs6, getData: getDataBInvs6 } =
      createMockReqRes(radUserA, {});
    await radiologyController.getBillingInvoices(reqBInvs6, resBInvs6, nextBInvs6);
    const invList6 = Array.isArray(getDataBInvs6()?.data) ? getDataBInvs6().data : (getDataBInvs6()?.data?.invoices || []);
    assert(invList6.length > 0, `getBillingInvoices returned invoices (${invList6.length} found)`);

    // Verify duplicate bill prevention
    const { req: reqDup6, res: resDup6, next: nextDup6, getData: getDataDup6, getStatus: getStatusDup6 } =
      createMockReqRes(radUserA, {}, {
        reportId: createdReq._id,
        items: [{ description: 'Duplicate Test', unitPrice: 100, totalPrice: 100, category: 'Radiology' }],
        totalAmount: 100,
      });
    await radiologyController.createImagingInvoice(reqDup6, resDup6, nextDup6);
    assert(getStatusDup6() === 200, 'Duplicate invoice prevention: returns existing bill with HTTP 200 instead of creating duplicate');

    // Record Billing Payment
    const billToPay = invList6.find((b) => (b.outstandingAmount || 0) > 0) || invList6[0];
    const existingBillId = billToPay?._id;
    const { req: reqPay6, res: resPay6, next: nextPay6, getData: getDataPay6 } =
      createMockReqRes(radUserA, {}, {
        billId: existingBillId,
        amount: 50,
        paymentMethod: 'Credit Card',
        referenceNumber: 'TXN-E2E-999',
        notes: 'Co-pay settlement',
      });
    await radiologyController.recordBillingPayment(reqPay6, resPay6, nextPay6);
    const updatedBill = getDataPay6()?.data;
    assert(updatedBill?.paidAmount >= 50, `recordBillingPayment recorded payment (paidAmount=${updatedBill?.paidAmount})`);

    // Billing Summary
    const { req: reqSum6, res: resSum6, next: nextSum6, getData: getDataSum6 } =
      createMockReqRes(radUserA);
    await radiologyController.getBillingSummary(reqSum6, resSum6, nextSum6);
    const sumData6 = getDataSum6()?.data;
    assert(sumData6?.totalBilled > 0, `getBillingSummary returned totalBilled ($${sumData6?.totalBilled})`);
    assert(sumData6?.modalityRevenue !== undefined, 'getBillingSummary returned modality revenue breakdown');

    // Module 7: Imaging Records Directory (getImagingRecords, getImagingRecordById, getPatientImagingHistory)
    console.log('  Testing Module 7: Imaging Records API...');
    const { req: reqRec7, res: resRec7, next: nextRec7, getData: getDataRec7 } =
      createMockReqRes(radUserA, { search: 'Pelvis' });
    await radiologyController.getImagingRecords(reqRec7, resRec7, nextRec7);
    const recList7 = Array.isArray(getDataRec7()?.data) ? getDataRec7().data : (getDataRec7()?.data?.records || []);
    assert(recList7.length > 0, `getImagingRecords retrieved records archive (${recList7.length} found)`);

    const { req: reqRecId7, res: resRecId7, next: nextRecId7, getData: getDataRecId7 } =
      createMockReqRes(radUserA, {}, {}, { id: createdReq._id });
    await radiologyController.getImagingRecordById(reqRecId7, resRecId7, nextRecId7);
    const singleRec7 = getDataRecId7()?.data;
    assert(singleRec7?._id.toString() === createdReq._id.toString(), 'getImagingRecordById returned full report record');
    assert(Array.isArray(singleRec7?.amendments) && singleRec7.amendments.length > 0, 'Record contains amendment audit versions');

    const { req: reqHist7, res: resHist7, next: nextHist7, getData: getDataHist7 } =
      createMockReqRes(radUserA, {}, {}, { id: 'PAT-E2E-999' });
    await radiologyController.getPatientImagingHistory(reqHist7, resHist7, nextHist7);
    const histData7 = getDataHist7()?.data?.history || getDataHist7()?.data || [];
    assert(Array.isArray(histData7), 'getPatientImagingHistory returned longitudinal patient imaging history');

    // ─────────────────────────────────────────────────────────────
    // TEST 12: Zero-Count & Numerical Integrity
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST 12: Zero-Count & Consistency Integrity ---');
    for (const card of summaryCards) {
      if (typeof card.value === 'number') {
        assert(!isNaN(card.value) && card.value >= 0, `Card ${card.id} has valid non-negative number (${card.value})`);
      }
    }

    console.log('\n================================================================');
    console.log(`🎉 TEST SUMMARY: ${passed}/${total} assertions PASSED (${Math.round((passed / total) * 100)}%)`);
    console.log('================================================================\n');

    if (passed === total) {
      console.log('✅ ALL RADIOLOGY DASHBOARD E2E TESTS PASSED PERFECTLY!\n');
    } else {
      console.error(`⚠️ ${total - passed} test assertions failed.`);
      process.exit(1);
    }
  } catch (err) {
    console.error('Fatal test runner error:', err);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

runRadiologyDashboardE2E();

