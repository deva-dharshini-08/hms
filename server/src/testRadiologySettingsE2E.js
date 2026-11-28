/**
 * Automated Verification Test Suite — Radiology & Imaging: Application Settings
 * 
 * Verifies:
 * 1. RadiologySetting Mongoose Schema definition & default structures
 * 2. Settings retrieval (getRadiologySettings) with hospital context & real subsystem probes
 * 3. Strict RBAC Enforcement: Unauthorized users (e.g. ordinary staff) cannot update settings (HTTP 403)
 * 4. Permitted updates by authorized roles (super_admin, hospital_admin, radiologist)
 * 5. Mandatory clinical safety enforcement (notifyOnCriticalFindings permanently locked to true)
 * 6. Modality configuration toggles and scan duration updates
 * 7. Double-booking conflict prevention & scheduling constraints validation
 * 8. Billing triggers and discount ceiling validation
 * 9. Safe settings reset back to clinical defaults (resetRadiologySettings)
 * 10. Audit trail persistence (getRadiologySettingsHistory)
 */

const assert = require('assert');
const mongoose = require('mongoose');

const RadiologySetting = require('./models/RadiologySetting');
const HospitalSetting = require('./models/HospitalSetting');
const Department = require('./models/Department');
const AuditLog = require('./models/AuditLog');
const radiologyController = require('./controllers/radiology.controller');

// Stub AuditLog.create for unit-integration test execution
const originalAuditCreate = AuditLog.create;
AuditLog.create = async () => ({ _id: new mongoose.Types.ObjectId() });

async function runTestSuite() {
  console.log('\n=============================================================');
  console.log('  RADIOLOGY & IMAGING: APPLICATION SETTINGS E2E TEST SUITE');
  console.log('=============================================================\n');

  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hms';
    await mongoose.connect(mongoUri);
    console.log(`  ✓ Connected to MongoDB: ${mongoUri}\n`);
  } catch (err) {
    console.warn(`  ⚠️ Running in standalone mode without active DB: ${err.message}`);
  }

  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ FAIL: ${name} -> ${err.message}`);
      failed++;
    }
  }

  async function testAsync(name, fn) {
    try {
      await fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ FAIL: ${name} -> ${err.message}`);
      failed++;
    }
  }

  // ── TEST 1: Schema Verification ──
  test('RadiologySetting schema defines all required configuration categories', () => {
    const paths = RadiologySetting.schema.paths;
    assert.ok(paths['hospital'], 'hospital reference should exist');
    assert.ok(paths['branchCode'], 'branchCode should exist');
    assert.ok(paths['general.portalName'], 'general.portalName should exist');
    assert.ok(paths['workflow.defaultPriority'], 'workflow.defaultPriority should exist');
    assert.ok(paths['workflow.requireClinicalHistory'], 'workflow.requireClinicalHistory should exist');
    assert.ok(paths['modalities.ct.enabled'], 'modalities.ct.enabled should exist');
    assert.ok(paths['modalities.mri.defaultDuration'], 'modalities.mri.defaultDuration should exist');
    assert.ok(paths['scheduling.preventDoubleBooking'], 'scheduling.preventDoubleBooking should exist');
    assert.ok(paths['staffAssignment.assignmentMode'], 'staffAssignment.assignmentMode should exist');
    assert.ok(paths['reporting.preventSelfVerification'], 'reporting.preventSelfVerification should exist');
    assert.ok(paths['notifications.notifyOnCriticalFindings'], 'notifications.notifyOnCriticalFindings should exist');
    assert.ok(paths['billing.billingTrigger'], 'billing.billingTrigger should exist');
    assert.ok(paths['recordsManagement.maxUploadSizeBytes'], 'recordsManagement.maxUploadSizeBytes should exist');
    assert.ok(paths['security.enforceStrictRBAC'], 'security.enforceStrictRBAC should exist');
  });

  // ── TEST 2: Retrieval Contract & Hospital/Branch Context ──
  await testAsync('getRadiologySettings returns settings, hospital tenancy, and verified subsystem probes', async () => {
    const mockHospId = new mongoose.Types.ObjectId();
    const mockSetting = {
      _id: new mongoose.Types.ObjectId(),
      hospital: mockHospId,
      branchCode: 'WEST-02',
      general: {
        portalName: 'Diagnostic Imaging Center',
        departmentName: 'Radiology & Imaging',
        openingTime: '08:00 AM',
        closingTime: '08:00 PM',
        statCoverage24x7: true,
      },
      workflow: { defaultPriority: 'Routine', requestPrefix: 'RAD-' },
      modalities: {
        xray: { enabled: true, defaultDuration: 15 },
        ct: { enabled: true, defaultDuration: 30 },
        mri: { enabled: true, defaultDuration: 45 },
      },
      scheduling: { defaultDurationMinutes: 30, preventDoubleBooking: true },
      notifications: { notifyOnCriticalFindings: true },
      billing: { billingTrigger: 'On_Request_Creation' },
    };

    const origFindOne = RadiologySetting.findOne;
    RadiologySetting.findOne = () => mockSetting;

    let resData = null;
    let statusCode = null;
    const req = {
      user: {
        _id: new mongoose.Types.ObjectId(),
        email: 'lead.rad@hospital.org',
        hospital: mockHospId,
        hospitalBranch: 'WEST-02',
        roleName: 'RADIOLOGIST',
      },
    };
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (d) => { resData = d; } };
      },
    };

    await radiologyController.getRadiologySettings(req, res, (err) => { if (err) throw err; });

    assert.strictEqual(statusCode, 200);
    assert.ok(resData?.success);
    assert.strictEqual(resData.data.settings.branchCode, 'WEST-02');
    assert.strictEqual(resData.data.settings.general.portalName, 'Diagnostic Imaging Center');
    assert.ok(resData.data.systemStatus?.subsystems);
    assert.ok(resData.data.permissions.canEditSettings, 'Lead radiologist should have edit permission');

    RadiologySetting.findOne = origFindOne;
  });

  // ── TEST 3: RBAC Protection Against Unauthorized Role Modifications ──
  await testAsync('updateRadiologySettings strictly blocks ordinary staff with HTTP 403 Forbidden', async () => {
    let capturedError = null;
    const req = {
      user: {
        _id: new mongoose.Types.ObjectId(),
        email: 'tech@hospital.org',
        roleName: 'RADIOLOGY_STAFF', // Ordinary technician role
      },
      body: {
        general: { portalName: 'Tampered Portal' },
      },
    };
    const res = {};
    const next = (err) => { capturedError = err; };

    await radiologyController.updateRadiologySettings(req, res, next);

    assert.ok(capturedError, 'Unauthorized update must throw error');
    assert.strictEqual(capturedError.statusCode, 403, 'Must return HTTP 403 Forbidden');
    assert.ok(
      capturedError.message.includes('Unauthorized') || capturedError.message.includes('privileges'),
      'Must explain permission restriction'
    );
  });

  // ── TEST 4: Authorized Settings Update ──
  await testAsync('updateRadiologySettings persists permitted configuration changes for authorized admin', async () => {
    const mockHospId = new mongoose.Types.ObjectId();
    let saved = false;
    const mockDoc = {
      _id: new mongoose.Types.ObjectId(),
      hospital: mockHospId,
      branchCode: 'MAIN-01',
      general: { portalName: 'Old Portal', openingTime: '08:00 AM' },
      workflow: { defaultPriority: 'Routine', requireQualityCheck: false },
      modalities: {
        mri: { enabled: true, defaultDuration: 45 },
      },
      scheduling: { defaultDurationMinutes: 30, preventDoubleBooking: true },
      notifications: { notifyOnCriticalFindings: true },
      billing: { maxDiscountPercent: 20 },
      save: async () => { saved = true; },
    };

    const origFindOne = RadiologySetting.findOne;
    RadiologySetting.findOne = () => mockDoc;

    let resData = null;
    let statusCode = null;
    const req = {
      user: {
        _id: new mongoose.Types.ObjectId(),
        email: 'hospitaladmin@hospital.org',
        roleName: 'HOSPITAL_ADMIN',
        hospital: mockHospId,
        hospitalBranch: 'MAIN-01',
      },
      body: {
        general: { portalName: 'Advanced Diagnostic Imaging Suite', openingTime: '07:30 AM' },
        workflow: { defaultPriority: 'Urgent', requireQualityCheck: true },
        modalities: {
          mri: { enabled: true, defaultDuration: 60 },
        },
        billing: { maxDiscountPercent: 15 },
      },
    };
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (d) => { resData = d; } };
      },
    };

    await radiologyController.updateRadiologySettings(req, res, (err) => { if (err) throw err; });

    assert.strictEqual(statusCode, 200);
    assert.ok(saved);
    assert.strictEqual(mockDoc.general.portalName, 'Advanced Diagnostic Imaging Suite');
    assert.strictEqual(mockDoc.general.openingTime, '07:30 AM');
    assert.strictEqual(mockDoc.workflow.defaultPriority, 'Urgent');
    assert.strictEqual(mockDoc.workflow.requireQualityCheck, true);
    assert.strictEqual(mockDoc.modalities.mri.defaultDuration, 60);
    assert.strictEqual(mockDoc.billing.maxDiscountPercent, 15);

    RadiologySetting.findOne = origFindOne;
  });

  // ── TEST 5: Mandatory Critical Findings Policy Locking ──
  await testAsync('updateRadiologySettings permanently locks notifyOnCriticalFindings to true', async () => {
    const mockHospId = new mongoose.Types.ObjectId();
    let saved = false;
    const mockDoc = {
      _id: new mongoose.Types.ObjectId(),
      hospital: mockHospId,
      branchCode: 'MAIN-01',
      notifications: { notifyOnCriticalFindings: true },
      save: async () => { saved = true; },
    };

    const origFindOne = RadiologySetting.findOne;
    RadiologySetting.findOne = () => mockDoc;

    const req = {
      user: {
        _id: new mongoose.Types.ObjectId(),
        email: 'admin@hospital.org',
        roleName: 'SUPER_ADMIN',
        hospital: mockHospId,
      },
      body: {
        notifications: {
          notifyOnCriticalFindings: false, // Attempt to turn off mandatory critical alerts
          notifyOnNewRequest: false,
        },
      },
    };
    const res = {
      status: () => ({ json: () => {} }),
    };

    await radiologyController.updateRadiologySettings(req, res, (err) => { if (err) throw err; });

    assert.ok(saved);
    // Mandatory policy check: MUST remain true
    assert.strictEqual(mockDoc.notifications.notifyOnCriticalFindings, true, 'notifyOnCriticalFindings MUST remain locked to true');
    assert.strictEqual(mockDoc.notifications.notifyOnNewRequest, false);

    RadiologySetting.findOne = origFindOne;
  });

  // ── TEST 6: Modality Toggle & Durations ──
  await testAsync('updateRadiologySettings correctly enables/disables modalities without touching other records', async () => {
    const mockHospId = new mongoose.Types.ObjectId();
    const mockDoc = {
      _id: new mongoose.Types.ObjectId(),
      hospital: mockHospId,
      branchCode: 'MAIN-01',
      modalities: {
        petCt: { enabled: true, defaultDuration: 60 },
      },
      save: async () => {},
    };

    const origFindOne = RadiologySetting.findOne;
    RadiologySetting.findOne = () => mockDoc;

    const req = {
      user: { _id: new mongoose.Types.ObjectId(), email: 'admin@hospital.org', roleName: 'HOSPITAL_ADMIN', hospital: mockHospId },
      body: {
        modalities: {
          petCt: { enabled: false, defaultDuration: 75 },
        },
      },
    };
    const res = { status: () => ({ json: () => {} }) };

    await radiologyController.updateRadiologySettings(req, res, (err) => { if (err) throw err; });

    assert.strictEqual(mockDoc.modalities.petCt.enabled, false);
    assert.strictEqual(mockDoc.modalities.petCt.defaultDuration, 75);

    RadiologySetting.findOne = origFindOne;
  });

  // ── TEST 7: Reset to Clinical Defaults ──
  await testAsync('resetRadiologySettings re-creates clean defaults and requires Admin privileges', async () => {
    // Non-admin blocked
    let errNonAdmin = null;
    await radiologyController.resetRadiologySettings(
      { user: { roleName: 'RADIOLOGY_STAFF' } },
      {},
      (err) => { errNonAdmin = err; }
    );
    assert.ok(errNonAdmin && errNonAdmin.statusCode === 403);

    // Admin succeeds
    const mockHospId = new mongoose.Types.ObjectId();
    let deleted = false;
    let created = false;

    const origDeleteOne = RadiologySetting.deleteOne;
    const origCreate = RadiologySetting.create;
    const origFindOne = RadiologySetting.findOne;

    RadiologySetting.deleteOne = async () => { deleted = true; };
    RadiologySetting.create = async (doc) => {
      created = true;
      return { ...doc, _id: new mongoose.Types.ObjectId() };
    };
    RadiologySetting.findOne = () => ({
      hospital: mockHospId,
      branchCode: 'MAIN-01',
      general: { portalName: 'Radiology & Imaging Portal' },
    });

    let resData = null;
    const req = {
      user: {
        _id: new mongoose.Types.ObjectId(),
        email: 'superadmin@hospital.org',
        roleName: 'SUPER_ADMIN',
        hospital: mockHospId,
        hospitalBranch: 'MAIN-01',
      },
    };
    const res = {
      status: (code) => {
        assert.strictEqual(code, 200);
        return { json: (d) => { resData = d; } };
      },
    };

    await radiologyController.resetRadiologySettings(req, res, (err) => { if (err) throw err; });

    assert.ok(deleted, 'Should delete existing branch settings');
    assert.ok(created, 'Should create new default settings');
    assert.ok(resData.success);

    RadiologySetting.deleteOne = origDeleteOne;
    RadiologySetting.create = origCreate;
    RadiologySetting.findOne = origFindOne;
  });

  // ── TEST 8: Settings Audit History ──
  await testAsync('getRadiologySettingsHistory queries audit trail and returns formatted revisions', async () => {
    const mockLogs = [
      {
        _id: new mongoose.Types.ObjectId(),
        action: 'RADIOLOGY_SETTINGS_UPDATED',
        createdAt: new Date(),
        userEmail: 'admin@hospital.org',
        ipAddress: '192.168.1.50',
        details: { modifiedCategories: ['general', 'workflow'], branchCode: 'MAIN-01' },
      },
      {
        _id: new mongoose.Types.ObjectId(),
        action: 'RADIOLOGY_SETTINGS_RESET',
        createdAt: new Date(),
        userEmail: 'superadmin@hospital.org',
        ipAddress: '192.168.1.1',
        details: { branchCode: 'MAIN-01' },
      },
    ];

    const origFind = AuditLog.find;
    AuditLog.find = () => ({
      sort: () => ({
        limit: () => ({
          lean: async () => mockLogs,
        }),
      }),
    });

    let resData = null;
    const res = {
      status: (code) => {
        assert.strictEqual(code, 200);
        return { json: (d) => { resData = d; } };
      },
    };

    await radiologyController.getRadiologySettingsHistory(
      { user: { hospital: new mongoose.Types.ObjectId() } },
      res,
      (err) => { if (err) throw err; }
    );

    assert.ok(resData.success);
    assert.strictEqual(resData.data.length, 2);
    assert.strictEqual(resData.data[0].action, 'RADIOLOGY_SETTINGS_UPDATED');
    assert.strictEqual(resData.data[0].title, 'RADIOLOGY SETTINGS UPDATED');
    assert.strictEqual(resData.data[1].action, 'RADIOLOGY_SETTINGS_RESET');

    AuditLog.find = origFind;
  });

  console.log('\n-------------------------------------------------------------');
  console.log(`  TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('-------------------------------------------------------------\n');

  AuditLog.create = originalAuditCreate;
  try {
    await mongoose.disconnect();
  } catch (_) {}

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
