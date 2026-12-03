/**
 * Hospital-Wide Face Recognition Attendance & Multi-Role Payroll Test Suite
 *
 * Runs isolated using mocked Mongoose models (zero Atlas/production writes).
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-hms-jwt-secret-key-32-chars-min';
process.env.BIOMETRIC_ENCRYPTION_KEY = process.env.BIOMETRIC_ENCRYPTION_KEY || 'test-hms-biometric-key-32-chars-min';

const User = require('./models/User');
const HospitalSetting = require('./models/HospitalSetting');
const FaceTemplate = require('./models/FaceTemplate');
const FaceChallenge = require('./models/FaceChallenge');
const Attendance = require('./models/Attendance');
const Leave = require('./models/Leave');
const Shift = require('./models/Shift');
const HRSetting = require('./models/HRSetting');
const AuditLog = require('./models/AuditLog');

const hrController = require('./controllers/hr.controller');
const {
  isAttendanceEligibleUser,
  isPayrollEligibleUser,
} = require('./utils/attendanceEligibility');
const {
  CURRENT_FACE_MODEL_VERSION,
  encryptFaceDescriptor,
  decryptFaceDescriptor,
  verifyFaceMatch,
  validateLivenessPayload,
  assertCompatibleModelVersion,
} = require('./utils/faceRecognitionHelper');
const { calculateEmployeePayrollBreakdown } = require('./utils/payrollHelpers');

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(p) { this.body = p; return this; },
  };
}

function chainQuery(result) {
  const q = {
    populate() { return q; },
    sort() { return q; },
    skip() { return q; },
    limit() { return q; },
    select() { return q; },
    lean() { return Promise.resolve(result); },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return q;
}

function makeDescriptor(seed = 1, dim = 128) {
  const arr = [];
  for (let i = 0; i < dim; i++) {
    arr.push(Math.sin(seed * (i + 1) * 0.35) + 0.5);
  }
  return arr;
}

describe('Centralized Attendance & Payroll Eligibility Policy', () => {
  const hospA = new mongoose.Types.ObjectId();

  it('allows all eligible hospital staff roles and rejects PATIENT', () => {
    const roles = [
      'DOCTOR', 'NURSE', 'RECEPTIONIST', 'HOSPITAL_ADMIN', 'PHARMACIST',
      'LAB_TECHNICIAN', 'RADIOLOGIST', 'OT_STAFF', 'BILLING_STAFF', 'HR_STAFF',
    ];
    for (const r of roles) {
      assert.equal(isAttendanceEligibleUser({ roleName: r, isActive: true, status: 'active', hospital: hospA }), true, r);
      assert.equal(isPayrollEligibleUser({ roleName: r, isActive: true, status: 'active', hospital: hospA }), true, r);
    }

    assert.equal(isAttendanceEligibleUser({ roleName: 'PATIENT', isActive: true, status: 'active' }), false);
    assert.equal(isPayrollEligibleUser({ roleName: 'PATIENT', isActive: true, status: 'active' }), false);
    assert.equal(isAttendanceEligibleUser({ roleName: 'SUPER_ADMIN', isActive: true, status: 'active' }), false);
    assert.equal(isAttendanceEligibleUser({ roleName: 'SUPER_ADMIN', isActive: true, status: 'active', hospital: hospA }), true);
    assert.equal(isAttendanceEligibleUser({ roleName: 'NURSE', isActive: false, status: 'inactive', hospital: hospA }), false);
  });
});

describe('Face Template Encryption, Liveness & Verification Security', () => {
  it('encrypts and decrypts 128-D face embeddings with AES-256-GCM and matches same person while rejecting different person', () => {
    const vecA = makeDescriptor(1, 128);
    const vecB = makeDescriptor(7.3, 128);
    const enc = encryptFaceDescriptor(vecA);

    assert.ok(enc.encryptedDescriptor && enc.iv && enc.authTag);
    const dec = decryptFaceDescriptor(enc);
    assert.equal(dec.length, 128);

    const sameMatch = verifyFaceMatch(vecA, enc);
    assert.equal(sameMatch.matched, true);
    assert.ok(sameMatch.distance <= 0.01);

    const diffMatch = verifyFaceMatch(vecB, enc);
    assert.equal(diffMatch.matched, false);
    assert.ok(diffMatch.distance > 0.52);

    // Reject legacy 64-dim, zero-magnitude, and NaN descriptors
    assert.throws(() => encryptFaceDescriptor(makeDescriptor(1, 64)), /128-dimensional/i);
    assert.throws(() => encryptFaceDescriptor(new Array(128).fill(0)), /zero magnitude/i);
    const nanVec = makeDescriptor(1, 128);
    nanVec[0] = 'invalid';
    assert.throws(() => encryptFaceDescriptor(nanVec), /invalid numeric/i);
  });

  it('rejects static-frame spoofing, multiple faces, stale captures, and incompatible model versions', () => {
    assert.throws(() => validateLivenessPayload({ passed: false, faceCount: 1, sampleCount: 3, landmarkDelta: 0.1 }), /liveness/i);
    assert.throws(() => validateLivenessPayload({ passed: true, faceCount: 2, sampleCount: 3, landmarkDelta: 0.1 }), /exactly one face/i);
    assert.throws(() => validateLivenessPayload({ passed: true, faceCount: 1, sampleCount: 3, landmarkDelta: 0.001, earDelta: 0.001 }), /movement/i);
    assert.throws(() => validateLivenessPayload({
      passed: true,
      faceCount: 1,
      sampleCount: 3,
      landmarkDelta: 0.08,
      capturedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    }), /expired/i);

    assert.throws(() => assertCompatibleModelVersion('legacy-v0'), /unsupported face recognition model/i);
    assert.throws(() => assertCompatibleModelVersion(CURRENT_FACE_MODEL_VERSION, 'hms-face-v1'), /re-enroll/i);
  });

  it('fails closed in production when BIOMETRIC_ENCRYPTION_KEY is missing or equal to JWT_SECRET', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevBio = process.env.BIOMETRIC_ENCRYPTION_KEY;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.BIOMETRIC_ENCRYPTION_KEY;
      assert.throws(() => encryptFaceDescriptor(makeDescriptor(1, 128)), /BIOMETRIC_ENCRYPTION_KEY/i);

      process.env.BIOMETRIC_ENCRYPTION_KEY = process.env.JWT_SECRET;
      assert.throws(() => encryptFaceDescriptor(makeDescriptor(1, 128)), /distinct from JWT_SECRET/i);
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.BIOMETRIC_ENCRYPTION_KEY = prevBio;
    }
  });
});

describe('Face Enrollment, Check-In/Out, Exceptions & Multi-Role Integration', () => {
  const hospA = new mongoose.Types.ObjectId();
  const hospB = new mongoose.Types.ObjectId();
  const nurseId = new mongoose.Types.ObjectId();
  const pharmId = new mongoose.Types.ObjectId();

  it('requires explicit biometric consent during enrollment', async () => {
    const req = {
      user: { _id: nurseId, roleName: 'NURSE', hospital: hospA, isActive: true, status: 'active' },
      body: { descriptor: makeDescriptor(2), liveness: { passed: true, sampleCount: 2, frameDelta: 0.05 }, consentGiven: false },
    };
    let err = null;
    await hrController.enrollFaceTemplate(req, makeRes(), (e) => { err = e; });
    assert.ok(err);
    assert.equal(err.statusCode, 400);
    assert.match(err.message, /consent/i);
  });

  it('allows NURSE face check-in, rejects mismatched face, and blocks cross-hospital attendance', async () => {
    const orig = {
      userFindById: User.findById,
      faceFindOne: FaceTemplate.findOne,
      challengeFindOneAndUpdate: FaceChallenge.findOneAndUpdate,
      hospFindById: HospitalSetting.findById,
      leaveFindOne: Leave.findOne,
      shiftFindOne: Shift.findOne,
      attFindOne: Attendance.findOne,
      attFindOneAndUpdate: Attendance.findOneAndUpdate,
      hrSettingFindOne: HRSetting.findOne,
      auditCreate: AuditLog.create,
    };

    try {
      const vecNurse = makeDescriptor(3);
      const encNurse = encryptFaceDescriptor(vecNurse);
      let tplSaveCalled = false;
      const storedTpl = {
        _id: new mongoose.Types.ObjectId(),
        employee: nurseId,
        hospital: hospA,
        ...encNurse,
        templateVersion: CURRENT_FACE_MODEL_VERSION,
        consentGiven: true,
        status: 'active',
        nonBiometricException: { status: 'none' },
        async save() { tplSaveCalled = true; },
      };

      User.findById = () => chainQuery({
        _id: nurseId,
        employeeId: 'NUR-201',
        firstName: 'Asha',
        lastName: 'R',
        department: 'Nursing',
        hospital: hospA,
        hospitalBranch: 'MAIN-01',
        isActive: true,
        status: 'active',
        roleName: 'NURSE',
      });
      FaceTemplate.findOne = () => chainQuery(storedTpl);
      const usedNonces = new Set();
      FaceChallenge.findOneAndUpdate = async (query) => {
        if (!query?.nonce || usedNonces.has(query.nonce)) return null;
        usedNonces.add(query.nonce);
        return { nonce: query.nonce, usedAt: new Date() };
      };
      HospitalSetting.findById = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
      Leave.findOne = () => chainQuery(null);
      Shift.findOne = () => chainQuery(null);
      HRSetting.findOne = () => chainQuery({ gracePeriodMinutes: 15 });
      Attendance.findOne = () => chainQuery(null);
      Attendance.findOneAndUpdate = () => chainQuery({
        _id: new mongoose.Types.ObjectId(),
        employee: nurseId,
        hospital: hospA,
        status: 'present',
        checkIn: new Date(),
        checkInSource: 'face_recognition',
      });
      AuditLog.create = async () => ({});

      // 0. Missing or replayed challengeNonce -> 400 / 409
      let errNoChallenge = null;
      await hrController.faceCheckInOut(
        {
          user: { _id: nurseId, roleName: 'NURSE', hospital: hospA, isActive: true, status: 'active' },
          body: {
            descriptor: vecNurse,
            modelVersion: CURRENT_FACE_MODEL_VERSION,
            liveness: { passed: true, faceCount: 1, sampleCount: 3, landmarkDelta: 0.06 },
          },
          ip: '127.0.0.1',
          headers: {},
        },
        makeRes(),
        (e) => { errNoChallenge = e; },
        'check_in'
      );
      assert.equal(errNoChallenge.statusCode, 400);

      // 1. Wrong face descriptor -> 401
      let errMismatch = null;
      await hrController.faceCheckInOut(
        {
          user: { _id: nurseId, roleName: 'NURSE', hospital: hospA, isActive: true, status: 'active' },
          body: {
            descriptor: makeDescriptor(9.7),
            modelVersion: CURRENT_FACE_MODEL_VERSION,
            challengeNonce: 'nonce-mismatch-1',
            liveness: { passed: true, faceCount: 1, sampleCount: 3, landmarkDelta: 0.06 },
          },
          ip: '127.0.0.1',
          headers: {},
        },
        makeRes(),
        (e) => { errMismatch = e; },
        'check_in'
      );
      assert.equal(errMismatch.statusCode, 401);

      // 1b. Replaying the same challengeNonce -> 409
      let errReplay = null;
      await hrController.faceCheckInOut(
        {
          user: { _id: nurseId, roleName: 'NURSE', hospital: hospA, isActive: true, status: 'active' },
          body: {
            descriptor: vecNurse,
            modelVersion: CURRENT_FACE_MODEL_VERSION,
            challengeNonce: 'nonce-mismatch-1',
            liveness: { passed: true, faceCount: 1, sampleCount: 3, landmarkDelta: 0.06 },
          },
          ip: '127.0.0.1',
          headers: {},
        },
        makeRes(),
        (e) => { errReplay = e; },
        'check_in'
      );
      assert.equal(errReplay.statusCode, 409);

      // 2. Valid face + liveness + fresh challenge -> 200
      const resOk = makeRes();
      let errOk = null;
      await hrController.faceCheckInOut(
        {
          user: { _id: nurseId, roleName: 'NURSE', hospital: hospA, isActive: true, status: 'active' },
          body: {
            descriptor: vecNurse,
            modelVersion: CURRENT_FACE_MODEL_VERSION,
            challengeNonce: 'nonce-valid-2',
            liveness: { passed: true, faceCount: 1, sampleCount: 3, landmarkDelta: 0.06 },
          },
          ip: '127.0.0.1',
          headers: {},
        },
        resOk,
        (e) => { errOk = e; },
        'check_in'
      );
      assert.equal(errOk, null);
      assert.equal(tplSaveCalled, true);
      assert.equal(resOk.statusCode, 200);

      // 2b. getFaceAttendanceStatus never exposes encrypted fields or embeddings
      const statusRes = makeRes();
      await hrController.getFaceAttendanceStatus(
        { user: { _id: nurseId, roleName: 'NURSE', hospital: hospA, isActive: true, status: 'active' } },
        statusRes,
        () => {}
      );
      assert.equal(statusRes.body.data.encryptedDescriptor, undefined);
      assert.equal(statusRes.body.data.iv, undefined);
      assert.equal(statusRes.body.data.authTag, undefined);

      // 3. Cross-hospital template mismatch -> 403
      storedTpl.hospital = hospB;
      let errCross = null;
      await hrController.faceCheckInOut(
        {
          user: { _id: nurseId, roleName: 'NURSE', hospital: hospA, isActive: true, status: 'active' },
          body: {
            descriptor: vecNurse,
            modelVersion: CURRENT_FACE_MODEL_VERSION,
            challengeNonce: 'nonce-cross-3',
            liveness: { passed: true, faceCount: 1, sampleCount: 3, landmarkDelta: 0.06 },
          },
          ip: '127.0.0.1',
          headers: {},
        },
        makeRes(),
        (e) => { errCross = e; },
        'check_in'
      );
      assert.equal(errCross.statusCode, 403);

      // 4. Deleted/revoked template cannot verify -> 400
      storedTpl.hospital = hospA;
      storedTpl.status = 'revoked';
      storedTpl.encryptedDescriptor = '';
      let errDeleted = null;
      await hrController.faceCheckInOut(
        {
          user: { _id: nurseId, roleName: 'NURSE', hospital: hospA, isActive: true, status: 'active' },
          body: {
            descriptor: vecNurse,
            modelVersion: CURRENT_FACE_MODEL_VERSION,
            challengeNonce: 'nonce-revoked-4',
            liveness: { passed: true, faceCount: 1, sampleCount: 3, landmarkDelta: 0.06 },
          },
          ip: '127.0.0.1',
          headers: {},
        },
        makeRes(),
        (e) => { errDeleted = e; },
        'check_in'
      );
      assert.equal(errDeleted.statusCode, 400);
    } finally {
      User.findById = orig.userFindById;
      FaceTemplate.findOne = orig.faceFindOne;
      FaceChallenge.findOneAndUpdate = orig.challengeFindOneAndUpdate;
      HospitalSetting.findById = orig.hospFindById;
      Leave.findOne = orig.leaveFindOne;
      Shift.findOne = orig.shiftFindOne;
      Attendance.findOne = orig.attFindOne;
      Attendance.findOneAndUpdate = orig.attFindOneAndUpdate;
      HRSetting.findOne = orig.hrSettingFindOne;
      AuditLog.create = orig.auditCreate;
    }
  });

  it('prevents HR self-approval on non-biometric exception review', async () => {
    const origFindById = HospitalSetting.findById;
    const origFindOne = HospitalSetting.findOne;
    HospitalSetting.findById = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
    HospitalSetting.findOne = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
    try {
      let err = null;
      await hrController.reviewNonBiometricException(
        {
          user: { _id: pharmId, roleName: 'HR_STAFF', hospital: hospA },
          params: { employeeId: String(pharmId) },
          body: { decision: 'approved', remarks: 'Self approve attempt' },
        },
        makeRes(),
        (e) => { err = e; }
      );
      assert.equal(err.statusCode, 403);
    } finally {
      HospitalSetting.findById = origFindById;
      HospitalSetting.findOne = origFindOne;
    }
  });

  it('calculates payroll accurately for non-doctor roles (PHARMACIST) without double deduction', () => {
    const calc = calculateEmployeePayrollBreakdown({
      employee: { _id: pharmId, roleName: 'PHARMACIST', joiningDate: new Date('2025-01-01') },
      salaryStructure: {
        baseSalary: 6000,
        allowances: [{ name: 'HRA', amount: 1500, type: 'fixed' }],
        deductions: [{ name: 'PF', amount: 600, type: 'fixed' }],
      },
      attendanceRecords: [
        { status: 'present', workingHours: 8, overtimeHours: 0 },
        { status: 'absent', workingHours: 0, overtimeHours: 0 },
      ],
      approvedLeaves: [
        { status: 'Approved', leaveType: 'Unpaid Leave', isPaid: false, daysCount: 1 },
      ],
      totalWorkingDays: 20,
      startDate: new Date('2026-11-01T00:00:00.000Z'),
      endDate: new Date('2026-11-30T23:59:59.000Z'),
      hrSetting: { overtimeEnabled: true },
    });

    // Only 1 unpaid leave day deducted (6000/20 = 300), NOT absent + unpaid leave
    assert.equal(calc.grossSalary, 7500);
    assert.equal(calc.attendanceSummary.unpaidLeaveDeduction, 300);
    assert.equal(calc.totalDeductions, 900);
    assert.equal(calc.netSalary, 6600);
  });
});
