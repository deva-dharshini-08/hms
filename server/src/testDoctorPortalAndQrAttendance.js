/**
 * Regression & Security Test Suite:
 * Doctor Portal Data Integration, Leave Management & Hospital Dynamic QR Attendance
 *
 * Runs completely isolated using mocked Mongoose models (zero Atlas/production writes).
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-hms-jwt-secret-key-32-chars-min';
process.env.QR_SIGNING_SECRET = process.env.QR_SIGNING_SECRET || 'test-hms-qr-signing-secret-32-chars';

const User = require('./models/User');
const HospitalSetting = require('./models/HospitalSetting');
const Appointment = require('./models/Appointment');
const MedicalRecord = require('./models/MedicalRecord');
const Prescription = require('./models/Prescription');
const LabReport = require('./models/LabReport');
const RadiologyReport = require('./models/RadiologyReport');
const Notification = require('./models/Notification');
const AuditLog = require('./models/AuditLog');
const Leave = require('./models/Leave');
const Attendance = require('./models/Attendance');
const AttendanceQrToken = require('./models/AttendanceQrToken');
const Shift = require('./models/Shift');
const HRSetting = require('./models/HRSetting');

const doctorController = require('./controllers/doctor.controller');
const hrController = require('./controllers/hr.controller');
const {
  createSignedAttendanceQr,
  verifySignedAttendanceQr,
} = require('./utils/attendanceQrToken');
const {
  getDateStrInTimezone,
  zonedWallClockToDate,
} = require('./utils/attendanceHelpers');

function makeRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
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

describe('Hospital Dynamic QR Attendance Token & Security', () => {
  const hospA = new mongoose.Types.ObjectId();
  const hospB = new mongoose.Types.ObjectId();

  it('creates and verifies a valid signed QR token within TTL', () => {
    const now = Date.now();
    const qr = createSignedAttendanceQr({
      hospitalId: hospA,
      nonce: 'nonce123abc',
      ttlSeconds: 45,
      nowMs: now,
    });
    const decoded = verifySignedAttendanceQr(qr.token, now + 10_000);
    assert.equal(decoded.hospitalId, String(hospA));
    assert.equal(decoded.nonce, 'nonce123abc');
  });

  it('rejects expired QR tokens', () => {
    const now = Date.now();
    const qr = createSignedAttendanceQr({
      hospitalId: hospA,
      nonce: 'expirednonce',
      ttlSeconds: 30,
      nowMs: now - 60_000,
    });
    assert.throws(() => verifySignedAttendanceQr(qr.token, now), /expired/i);
  });

  it('rejects tampered QR signatures', () => {
    const qr = createSignedAttendanceQr({
      hospitalId: hospA,
      nonce: 'tampernonce',
      ttlSeconds: 45,
    });
    const [payloadB64, sigB64] = qr.token.split('.');
    const flipped = sigB64.slice(0, -1) + (sigB64.endsWith('A') ? 'B' : 'A');
    assert.throws(() => verifySignedAttendanceQr(`${payloadB64}.${flipped}`), /signature/i);
  });

  it('prevents non-HR roles (e.g., DOCTOR) from generating hospital QR codes', async () => {
    const origFindById = HospitalSetting.findById;
    const origFindOne = HospitalSetting.findOne;
    HospitalSetting.findById = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
    HospitalSetting.findOne = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
    try {
      const req = {
        user: { _id: new mongoose.Types.ObjectId(), roleName: 'DOCTOR', hospital: hospA },
        body: {},
      };
      const res = makeRes();
      let capturedErr = null;
      await hrController.generateAttendanceQr(req, res, (err) => { capturedErr = err; });
      assert.ok(capturedErr);
      assert.equal(capturedErr.statusCode, 403);
    } finally {
      HospitalSetting.findById = origFindById;
      HospitalSetting.findOne = origFindOne;
    }
  });

  it('rejects PATIENT role from scanning attendance QR', async () => {
    const req = {
      user: { _id: new mongoose.Types.ObjectId(), roleName: 'PATIENT', hospital: hospA },
      body: { qrToken: 'abc.def', action: 'check_in' },
    };
    const res = makeRes();
    let capturedErr = null;
    await hrController.scanAttendanceQr(req, res, (err) => { capturedErr = err; });
    assert.ok(capturedErr);
    assert.equal(capturedErr.statusCode, 403);
  });

  it('rejects cross-hospital QR scan and QR replay attacks', async () => {
    const docId = new mongoose.Types.ObjectId();
    const origFindById = User.findById;
    const origFindOneAndUpdate = AttendanceQrToken.findOneAndUpdate;

    User.findById = () => chainQuery({
      _id: docId,
      isActive: true,
      status: 'active',
      roleName: 'DOCTOR',
      hospital: hospB,
    });

    try {
      const qrForHospA = createSignedAttendanceQr({ hospitalId: hospA, nonce: 'crosshosp', ttlSeconds: 45 });
      const res1 = makeRes();
      let err1 = null;
      await hrController.scanAttendanceQr(
        { user: { _id: docId, roleName: 'DOCTOR', hospital: hospB }, body: { qrToken: qrForHospA.token, action: 'check_in' } },
        res1,
        (err) => { err1 = err; }
      );
      assert.ok(err1);
      assert.equal(err1.statusCode, 403);
      assert.match(err1.message, /cross-hospital/i);

      // Same hospital but already used / replayed nonce -> null from atomic findOneAndUpdate
      User.findById = () => chainQuery({
        _id: docId,
        isActive: true,
        status: 'active',
        roleName: 'DOCTOR',
        hospital: hospA,
      });
      AttendanceQrToken.findOneAndUpdate = async () => null;

      const res2 = makeRes();
      let err2 = null;
      await hrController.scanAttendanceQr(
        { user: { _id: docId, roleName: 'DOCTOR', hospital: hospA }, body: { qrToken: qrForHospA.token, action: 'check_in' } },
        res2,
        (err) => { err2 = err; }
      );
      assert.ok(err2);
      assert.equal(err2.statusCode, 409);
      assert.match(err2.message, /already been used|expired/i);
    } finally {
      User.findById = origFindById;
      AttendanceQrToken.findOneAndUpdate = origFindOneAndUpdate;
    }
  });
});

describe('Doctor QR Check-In, Check-Out, Duplicate Prevention & Asia/Kolkata Boundaries', () => {
  const hospA = new mongoose.Types.ObjectId();
  const docId = new mongoose.Types.ObjectId();

  it('computes Asia/Kolkata date boundaries accurately around midnight IST', () => {
    // 2026-12-03 00:15 IST == 2026-12-02 18:45 UTC
    const utcDate = new Date('2026-12-02T18:45:00.000Z');
    const istDateStr = getDateStrInTimezone(utcDate, 'Asia/Kolkata');
    assert.equal(istDateStr, '2026-12-03');
    const startIst = zonedWallClockToDate('2026-12-03', 0, 'Asia/Kolkata');
    assert.equal(startIst.toISOString(), '2026-12-02T18:30:00.000Z');
  });

  it('completes valid QR check-in and rejects duplicate check-in', async () => {
    const orig = {
      userFindById: User.findById,
      hospFindById: HospitalSetting.findById,
      leaveFindOne: Leave.findOne,
      shiftFindOne: Shift.findOne,
      attFindOne: Attendance.findOne,
      attFindOneAndUpdate: Attendance.findOneAndUpdate,
      hrSettingFindOne: HRSetting.findOne,
      qrFindOneAndUpdate: AttendanceQrToken.findOneAndUpdate,
      auditCreate: AuditLog.create,
    };

    try {
      const empObj = {
        _id: docId,
        employeeId: 'DOC-101',
        firstName: 'John',
        lastName: 'S',
        email: 'doctor@metrohospital.org',
        department: 'Dermatology',
        hospital: hospA,
        hospitalBranch: 'MAIN-01',
        isActive: true,
        status: 'active',
        roleName: 'DOCTOR',
      };
      User.findById = () => chainQuery(empObj);
      HospitalSetting.findById = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
      Leave.findOne = () => chainQuery(null);
      Shift.findOne = () => chainQuery(null);
      HRSetting.findOne = () => chainQuery({ gracePeriodMinutes: 15 });
      AuditLog.create = async () => ({});

      // First scan: not checked in yet
      AttendanceQrToken.findOneAndUpdate = async () => ({ nonce: 'n1', usedAt: new Date() });
      Attendance.findOne = () => chainQuery(null);
      const savedRecord = {
        _id: new mongoose.Types.ObjectId(),
        employee: docId,
        hospital: hospA,
        dateStr: getDateStrInTimezone(new Date(), 'Asia/Kolkata'),
        checkIn: new Date(),
        checkOut: null,
        status: 'present',
      };
      Attendance.findOneAndUpdate = () => chainQuery(savedRecord);

      const qr1 = createSignedAttendanceQr({ hospitalId: hospA, nonce: 'n1', ttlSeconds: 45 });
      const res1 = makeRes();
      let err1 = null;
      await hrController.scanAttendanceQr(
        { user: { _id: docId, roleName: 'DOCTOR', hospital: hospA }, body: { qrToken: qr1.token, action: 'check_in' }, ip: '127.0.0.1', headers: {} },
        res1,
        (err) => { err1 = err; }
      );
      assert.equal(err1, null);
      assert.equal(res1.statusCode, 200);
      assert.equal(res1.body?.success, true);

      // Second scan for check_in when already checked in -> duplicate check-in error
      Attendance.findOne = () => chainQuery(savedRecord);
      AttendanceQrToken.findOneAndUpdate = async () => ({ nonce: 'n2', usedAt: new Date() });
      const qr2 = createSignedAttendanceQr({ hospitalId: hospA, nonce: 'n2', ttlSeconds: 45 });
      const res2 = makeRes();
      let err2 = null;
      await hrController.scanAttendanceQr(
        { user: { _id: docId, roleName: 'DOCTOR', hospital: hospA }, body: { qrToken: qr2.token, action: 'check_in' }, ip: '127.0.0.1', headers: {} },
        res2,
        (err) => { err2 = err; }
      );
      assert.ok(err2);
      assert.equal(err2.statusCode, 400);
      assert.match(err2.message, /duplicate check-in/i);
    } finally {
      User.findById = orig.userFindById;
      HospitalSetting.findById = orig.hospFindById;
      Leave.findOne = orig.leaveFindOne;
      Shift.findOne = orig.shiftFindOne;
      Attendance.findOne = orig.attFindOne;
      Attendance.findOneAndUpdate = orig.attFindOneAndUpdate;
      HRSetting.findOne = orig.hrSettingFindOne;
      AttendanceQrToken.findOneAndUpdate = orig.qrFindOneAndUpdate;
      AuditLog.create = orig.auditCreate;
    }
  });

  it('rejects duplicate check-out when already checked out', async () => {
    const orig = {
      userFindById: User.findById,
      hospFindById: HospitalSetting.findById,
      attFindOne: Attendance.findOne,
      qrFindOneAndUpdate: AttendanceQrToken.findOneAndUpdate,
    };
    try {
      User.findById = () => chainQuery({ _id: docId, isActive: true, status: 'active', roleName: 'DOCTOR', hospital: hospA });
      HospitalSetting.findById = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
      AttendanceQrToken.findOneAndUpdate = async () => ({ nonce: 'n3', usedAt: new Date() });
      Attendance.findOne = () => chainQuery(null);

      const qr = createSignedAttendanceQr({ hospitalId: hospA, nonce: 'n3', ttlSeconds: 45 });
      const res = makeRes();
      let err = null;
      await hrController.scanAttendanceQr(
        { user: { _id: docId, roleName: 'DOCTOR', hospital: hospA }, body: { qrToken: qr.token, action: 'check_out' }, ip: '127.0.0.1', headers: {} },
        res,
        (e) => { err = e; }
      );
      assert.ok(err);
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /no active check-in/i);
    } finally {
      User.findById = orig.userFindById;
      HospitalSetting.findById = orig.hospFindById;
      Attendance.findOne = orig.attFindOne;
      AttendanceQrToken.findOneAndUpdate = orig.qrFindOneAndUpdate;
    }
  });
});

describe('Doctor Dashboard, Queue & Leave Management', () => {
  const hospA = new mongoose.Types.ObjectId();
  const docId = new mongoose.Types.ObjectId();

  it('returns accurate dashboard KPIs and hospital-isolated counts', async () => {
    const orig = {
      hospFindById: HospitalSetting.findById,
      aptFind: Appointment.find,
      aptCount: Appointment.countDocuments,
      labFind: LabReport.find,
      radFind: RadiologyReport.find,
      medFind: MedicalRecord.find,
      rxFind: Prescription.find,
      notifCount: Notification.countDocuments,
    };

    let capturedAptFilter = null;
    try {
      HospitalSetting.findById = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
      Appointment.find = (filter) => {
        capturedAptFilter = filter;
        return chainQuery([
          { _id: new mongoose.Types.ObjectId(), status: 'Waiting', appointmentTime: '09:30 AM', patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Janu', lastName: 'S' } },
          { _id: new mongoose.Types.ObjectId(), status: 'In-Progress', appointmentTime: '10:00 AM', patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Ravi', lastName: 'K' } },
          { _id: new mongoose.Types.ObjectId(), status: 'Completed', appointmentTime: '09:00 AM', patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Meera', lastName: 'P' } },
        ]);
      };
      Appointment.countDocuments = async () => 1;
      LabReport.find = () => chainQuery([{ _id: new mongoose.Types.ObjectId(), testName: 'CBC', patient: { firstName: 'Janu' } }]);
      RadiologyReport.find = () => chainQuery([]);
      MedicalRecord.find = () => chainQuery([]);
      Prescription.find = () => chainQuery([{ _id: new mongoose.Types.ObjectId(), medications: [{ name: 'Paracetamol' }], patient: { firstName: 'Janu', lastName: 'S', patientId: 'HMS-P-1001' } }]);
      Notification.countDocuments = async () => 2;

      const req = {
        user: { _id: docId, hospital: hospA, firstName: 'John', lastName: 'S', email: 'doctor@metrohospital.org' },
      };
      const res = makeRes();
      let err = null;
      await doctorController.getDashboardOverview(req, res, (e) => { err = e; });
      assert.equal(err, null);
      assert.equal(String(capturedAptFilter.hospital), String(hospA));
      assert.equal(String(capturedAptFilter.doctor), String(docId));
      assert.equal(res.body.data.kpi.todayAppointments, 3);
      assert.equal(res.body.data.kpi.waitingPatients, 1);
      assert.equal(res.body.data.kpi.inProgressConsultations, 1);
      assert.equal(res.body.data.kpi.completedConsultations, 1);
      assert.equal(res.body.data.kpi.pendingTasks, 1);
      assert.match(res.body.data.recentActivity[0].summary, /1 medication prescribed/i);
    } finally {
      HospitalSetting.findById = orig.hospFindById;
      Appointment.find = orig.aptFind;
      Appointment.countDocuments = orig.aptCount;
      LabReport.find = orig.labFind;
      RadiologyReport.find = orig.radFind;
      MedicalRecord.find = orig.medFind;
      Prescription.find = orig.rxFind;
      Notification.countDocuments = orig.notifCount;
    }
  });

  it('matches doctor leaves via either doctor or employee field in summary & list', async () => {
    const orig = {
      hospFindById: HospitalSetting.findById,
      userFindById: User.findById,
      leaveFind: Leave.find,
    };
    let capturedLeaveFilter = null;
    try {
      HospitalSetting.findById = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
      User.findById = () => chainQuery({ _id: docId, firstName: 'John', lastName: 'S', leaveEntitlements: { casualLeave: 12 } });
      Leave.find = (filter) => {
        if (!capturedLeaveFilter) capturedLeaveFilter = filter;
        return chainQuery([
          { _id: new mongoose.Types.ObjectId(), leaveId: 'LV-1', doctor: docId, employee: docId, leaveType: 'Casual Leave', daysCount: 1, status: 'Pending', startDate: new Date(), endDate: new Date() },
          { _id: new mongoose.Types.ObjectId(), leaveId: 'LV-2', employee: docId, leaveType: 'Sick Leave', daysCount: 2, status: 'Approved', startDate: new Date(), endDate: new Date(Date.now() + 86400000) },
        ]);
      };

      const req = { user: { _id: docId, hospital: hospA } };
      const res = makeRes();
      let err = null;
      await doctorController.getDoctorLeaveSummary(req, res, (e) => { err = e; });
      assert.equal(err, null);
      assert.ok(Array.isArray(capturedLeaveFilter.$or));
      assert.equal(res.body.data.summary.pendingRequests, 1);
      assert.equal(res.body.data.summary.approvedLeave, 1);
    } finally {
      HospitalSetting.findById = orig.hospFindById;
      User.findById = orig.userFindById;
      Leave.find = orig.leaveFind;
    }
  });

  it('sorts queue by clinical priority and deduplicates appointment entries', async () => {
    const orig = {
      hospFindById: HospitalSetting.findById,
      aptFind: Appointment.find,
    };
    try {
      HospitalSetting.findById = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
      const dupId = new mongoose.Types.ObjectId();
      const urgentId = new mongoose.Types.ObjectId();
      const inProgId = new mongoose.Types.ObjectId();
      Appointment.find = () => chainQuery([
        { _id: dupId, status: 'Waiting', appointmentTime: '09:00 AM', reason: 'Routine check', patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Normal', lastName: 'P' } },
        { _id: dupId, status: 'Waiting', appointmentTime: '09:00 AM', reason: 'Routine check', patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Normal', lastName: 'P' } },
        { _id: urgentId, status: 'Waiting', appointmentTime: '09:30 AM', reason: 'Urgent chest pain', patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Urgent', lastName: 'P' } },
        { _id: inProgId, status: 'In-Progress', appointmentTime: '10:00 AM', reason: 'Consult', patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Active', lastName: 'P' } },
      ]);

      const req = { user: { _id: docId, hospital: hospA }, query: {} };
      const res = makeRes();
      let err = null;
      await doctorController.getQueue(req, res, (e) => { err = e; });
      assert.equal(err, null);
      assert.equal(res.body.data.queue.length, 3);
      assert.equal(String(res.body.data.queue[0].id), String(inProgId));
      assert.equal(String(res.body.data.queue[1].id), String(urgentId));
      assert.equal(String(res.body.data.queue[2].id), String(dupId));
    } finally {
      HospitalSetting.findById = orig.hospFindById;
      Appointment.find = orig.aptFind;
    }
  });

  it('excludes completed MedicalRecord appointments from activeVisits in getConsultations', async () => {
    const orig = {
      hospFindById: HospitalSetting.findById,
      medFind: MedicalRecord.find,
      aptFind: Appointment.find,
    };
    try {
      HospitalSetting.findById = () => chainQuery({ _id: hospA, timezone: 'Asia/Kolkata' });
      const completedAptId = new mongoose.Types.ObjectId();
      const activeAptId = new mongoose.Types.ObjectId();
      MedicalRecord.find = () => chainQuery([
        { _id: new mongoose.Types.ObjectId(), appointment: { _id: completedAptId }, patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Done', lastName: 'P' }, diagnosis: 'Flu', consultationDate: new Date() },
      ]);
      Appointment.find = () => chainQuery([
        { _id: completedAptId, status: 'In-Progress', appointmentTime: '09:00 AM', patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Done', lastName: 'P' } },
        { _id: activeAptId, status: 'In-Progress', appointmentTime: '09:30 AM', patient: { _id: new mongoose.Types.ObjectId(), firstName: 'Active', lastName: 'P' } },
      ]);

      const req = { user: { _id: docId, hospital: hospA }, query: { status: 'all' } };
      const res = makeRes();
      let err = null;
      await doctorController.getConsultations(req, res, (e) => { err = e; });
      assert.equal(err, null);
      const list = res.body.data.consultations || [];
      const activeItems = list.filter((c) => c.status === 'In-Progress');
      assert.equal(activeItems.length, 1);
      assert.equal(String(activeItems[0].appointmentId), String(activeAptId));
    } finally {
      HospitalSetting.findById = orig.hospFindById;
      MedicalRecord.find = orig.medFind;
      Appointment.find = orig.aptFind;
    }
  });
});
