/**
 * Mocked Authorization & Isolation Tests for Nursing Care Station Endpoints
 *
 * Verifies hospitalBranch and assignedNurse authorization across:
 * - getVitals, recordVitals
 * - getMedications, administerMedication, holdMedication, omitMedication, unholdMedication
 * - getCareTasks, createCareTask, toggleCareTask
 * - getNotes, createNote
 * - getAlerts, getAlertById, acknowledgeAlert, startAlertResponse, escalateAlert, resolveAlert
 *
 * Uses mocked Mongoose models in memory (zero database writes).
 */

const assert = require('assert');
const nurseController = require('./controllers/nurse.controller');
const InpatientAdmission = require('./models/InpatientAdmission');
const NurseVital = require('./models/NurseVital');
const NurseMedication = require('./models/NurseMedication');
const NurseCareTask = require('./models/NurseCareTask');
const NurseNote = require('./models/NurseNote');
const EmergencyAlert = require('./models/EmergencyAlert');
const DoctorInstruction = require('./models/DoctorInstruction');
const ShiftHandover = require('./models/ShiftHandover');
const AuditLog = require('./models/AuditLog');

const nurseUser = {
  _id: 'nurse-1',
  firstName: 'Asha',
  lastName: 'Nair',
  email: 'asha@hms.org',
  roleName: 'NURSE',
  hospitalBranch: 'BRANCH-A',
};

const ADMISSIONS = [
  { patientId: 'P-OWN', patientName: 'Own Patient', hospitalBranch: 'BRANCH-A', assignedNurse: 'nurse-1', status: 'Admitted', room: '101', bed: 'A' },
  { patientId: 'P-UNASSIGNED', patientName: 'Unassigned Patient', hospitalBranch: 'BRANCH-A', assignedNurse: null, status: 'Admitted', room: '102', bed: 'A' },
  { patientId: 'P-OTHER-NURSE', patientName: 'Other Nurse Patient', hospitalBranch: 'BRANCH-A', assignedNurse: 'nurse-2', status: 'Admitted', room: '103', bed: 'A' },
  { patientId: 'P-OTHER-BRANCH', patientName: 'Other Branch Patient', hospitalBranch: 'BRANCH-B', assignedNurse: 'nurse-1', status: 'Admitted', room: '201', bed: 'A' },
];

function matchesQuery(doc, query = {}) {
  if (query.status && doc.status !== query.status) return false;
  if (query.patientId && doc.patientId !== query.patientId) return false;
  if (query.hospitalBranch && doc.hospitalBranch !== query.hospitalBranch) return false;
  if (query.$and) {
    for (const cond of query.$and) {
      if (cond.$or) {
        const ok = cond.$or.some((opt) =>
          Object.entries(opt).every(([k, v]) => doc[k] === v)
        );
        if (!ok) return false;
      }
    }
  }
  return true;
}

function mockRes() {
  const out = { status: null, body: null };
  return {
    out,
    res: {
      status(code) {
        out.status = code;
        return { json(payload) { out.body = payload; } };
      },
    },
  };
}

async function expectForbidden(fn) {
  let caught = null;
  await fn((err) => { caught = err; });
  assert.ok(caught, 'Expected 403 error to be passed to next()');
  assert.strictEqual(caught.statusCode, 403, `Expected 403, got ${caught.statusCode}: ${caught.message}`);
}

async function run() {
  const orig = {
    admFind: InpatientAdmission.find,
    admFindOne: InpatientAdmission.findOne,
    vitalFind: NurseVital.find,
    medFind: NurseMedication.find,
    medFindById: NurseMedication.findById,
    taskFind: NurseCareTask.find,
    taskFindById: NurseCareTask.findById,
    noteFind: NurseNote.find,
    alertFind: EmergencyAlert.find,
    alertFindById: EmergencyAlert.findById,
    alertCountDocuments: EmergencyAlert.countDocuments,
    instFind: DoctorInstruction.find,
    instFindById: DoctorInstruction.findById,
    hoFind: ShiftHandover.find,
    hoFindOne: ShiftHandover.findOne,
    hoFindById: ShiftHandover.findById,
    auditCreate: AuditLog.create,
  };

  try {
    InpatientAdmission.find = (q) => {
      const rows = ADMISSIONS.filter((a) => matchesQuery(a, q));
      return Object.assign(Promise.resolve(rows), {
        sort: async () => rows,
      });
    };
    InpatientAdmission.findOne = async (q) => ADMISSIONS.find((a) => matchesQuery(a, q)) || null;
    AuditLog.create = async () => ({});

    // 1. getVitals: list scopes to P-OWN & P-UNASSIGNED; specific cross-nurse/cross-branch returns 403
    let capturedVitalQuery = null;
    NurseVital.find = (q) => {
      capturedVitalQuery = q;
      return { sort: () => ({ limit: async () => [] }) };
    };
    const vList = mockRes();
    await nurseController.getVitals({ query: {}, user: nurseUser }, vList.res, (e) => { throw e; });
    assert.strictEqual(vList.out.status, 200);
    assert.deepStrictEqual(capturedVitalQuery.patientId.$in, ['P-OWN', 'P-UNASSIGNED']);

    await expectForbidden((next) => nurseController.getVitals({ query: { patientId: 'P-OTHER-NURSE' }, user: nurseUser }, vList.res, next));
    await expectForbidden((next) => nurseController.getVitals({ query: { patientId: 'P-OTHER-BRANCH' }, user: nurseUser }, vList.res, next));
    await expectForbidden((next) => nurseController.recordVitals({ body: { patientId: 'P-OTHER-NURSE', bp: '120/80', hr: 72, spo2: 98, temp: '98.6' }, user: nurseUser }, vList.res, next));

    // 2. getMedications & medication write actions
    let capturedMedQuery = null;
    NurseMedication.find = (q) => {
      capturedMedQuery = q;
      return { sort: async () => [] };
    };
    const mList = mockRes();
    await nurseController.getMedications({ query: {}, user: nurseUser }, mList.res, (e) => { throw e; });
    assert.strictEqual(mList.out.status, 200);
    assert.deepStrictEqual(capturedMedQuery.patientId.$in, ['P-OWN', 'P-UNASSIGNED']);

    await expectForbidden((next) => nurseController.getMedications({ query: { patientId: 'P-OTHER-BRANCH' }, user: nurseUser }, mList.res, next));

    NurseMedication.findById = async () => ({ _id: 'med-1', patientId: 'P-OTHER-NURSE', status: 'Due' });
    await expectForbidden((next) => nurseController.administerMedication({ params: { id: 'med-1' }, body: {}, user: nurseUser }, mList.res, next));
    await expectForbidden((next) => nurseController.holdMedication({ params: { id: 'med-1' }, body: { reason: 'BP low' }, user: nurseUser }, mList.res, next));
    await expectForbidden((next) => nurseController.omitMedication({ params: { id: 'med-1' }, body: { reason: 'Refused' }, user: nurseUser }, mList.res, next));
    NurseMedication.findById = async () => ({ _id: 'med-2', patientId: 'P-OTHER-BRANCH', status: 'Held' });
    await expectForbidden((next) => nurseController.unholdMedication({ params: { id: 'med-2' }, user: nurseUser }, mList.res, next));

    // 3. getCareTasks, createCareTask, toggleCareTask
    let capturedTaskQuery = null;
    NurseCareTask.find = (q) => {
      capturedTaskQuery = q;
      return { sort: async () => [] };
    };
    const tList = mockRes();
    await nurseController.getCareTasks({ query: {}, user: nurseUser }, tList.res, (e) => { throw e; });
    assert.strictEqual(tList.out.status, 200);
    assert.deepStrictEqual(capturedTaskQuery.patientId.$in, ['P-OWN', 'P-UNASSIGNED']);

    await expectForbidden((next) => nurseController.getCareTasks({ query: { patientId: 'P-OTHER-NURSE' }, user: nurseUser }, tList.res, next));
    await expectForbidden((next) => nurseController.createCareTask({ body: { patientId: 'P-OTHER-BRANCH', task: 'Check dressing' }, user: nurseUser }, tList.res, next));
    NurseCareTask.findById = async () => ({ _id: 'task-1', patientId: 'P-OTHER-NURSE', completed: false });
    await expectForbidden((next) => nurseController.toggleCareTask({ params: { id: 'task-1' }, user: nurseUser }, tList.res, next));

    // 4. getNotes, createNote
    let capturedNoteQuery = null;
    NurseNote.find = (q) => {
      capturedNoteQuery = q;
      return { sort: () => ({ limit: async () => [] }) };
    };
    const nList = mockRes();
    await nurseController.getNotes({ query: {}, user: nurseUser }, nList.res, (e) => { throw e; });
    assert.strictEqual(nList.out.status, 200);
    assert.deepStrictEqual(capturedNoteQuery.patientId.$in, ['P-OWN', 'P-UNASSIGNED']);

    await expectForbidden((next) => nurseController.getNotes({ query: { patientId: 'P-OTHER-NURSE' }, user: nurseUser }, nList.res, next));
    await expectForbidden((next) => nurseController.createNote({ body: { patientId: 'P-OTHER-BRANCH', s: 's', o: 'o', a: 'a', p: 'p' }, user: nurseUser }, nList.res, next));

    // 5. getAlerts & alert actions
    let capturedAlertQuery = null;
    EmergencyAlert.find = (q) => {
      capturedAlertQuery = q;
      return { populate: () => ({ sort: async () => [] }) };
    };
    const aList = mockRes();
    await nurseController.getAlerts({ query: {}, user: nurseUser }, aList.res, (e) => { throw e; });
    assert.strictEqual(aList.out.status, 200);
    assert.deepStrictEqual(capturedAlertQuery.patientId.$in, ['P-OWN', 'P-UNASSIGNED']);

    await expectForbidden((next) => nurseController.getAlerts({ query: { patientId: 'P-OTHER-BRANCH' }, user: nurseUser }, aList.res, next));
    EmergencyAlert.findById = (id) => {
      const doc = { _id: id, patientId: 'P-OTHER-NURSE', status: 'Active' };
      doc.populate = async () => doc;
      return doc;
    };
    await expectForbidden((next) => nurseController.getAlertById({ params: { id: 'alert-1' }, user: nurseUser }, aList.res, next));
    await expectForbidden((next) => nurseController.acknowledgeAlert({ params: { id: 'alert-1' }, body: {}, user: nurseUser }, aList.res, next));
    await expectForbidden((next) => nurseController.startAlertResponse({ params: { id: 'alert-1' }, body: {}, user: nurseUser }, aList.res, next));
    await expectForbidden((next) => nurseController.escalateAlert({ params: { id: 'alert-1' }, body: { escalatedTo: 'Dr', escalationReason: 'Urgent' }, user: nurseUser }, aList.res, next));
    await expectForbidden((next) => nurseController.resolveAlert({ params: { id: 'alert-1' }, body: {}, user: nurseUser }, aList.res, next));

    // 6. getAlertKPIs: scoped to authorized patient IDs
    const kpiQueries = [];
    EmergencyAlert.countDocuments = async (q) => {
      kpiQueries.push(q);
      return 0;
    };
    const kpiRes = mockRes();
    await nurseController.getAlertKPIs({ user: nurseUser }, kpiRes.res, (e) => { throw e; });
    assert.strictEqual(kpiRes.out.status, 200);
    assert.ok(kpiQueries.length >= 5);
    for (const kq of kpiQueries) {
      assert.deepStrictEqual(kq.patientId.$in, ['P-OWN', 'P-UNASSIGNED']);
    }

    // 7. getDoctorInstructions & instruction write endpoints
    let capturedInstQuery = null;
    DoctorInstruction.find = (q) => {
      capturedInstQuery = q;
      return { sort: async () => [] };
    };
    const iList = mockRes();
    await nurseController.getDoctorInstructions({ query: {}, user: nurseUser }, iList.res, (e) => { throw e; });
    assert.strictEqual(iList.out.status, 200);
    assert.deepStrictEqual(capturedInstQuery.patientId.$in, ['P-OWN', 'P-UNASSIGNED']);

    await expectForbidden((next) => nurseController.getDoctorInstructions({ query: { patientId: 'P-OTHER-NURSE' }, user: nurseUser }, iList.res, next));
    await expectForbidden((next) => nurseController.createDoctorInstruction({ body: { patientId: 'P-OTHER-BRANCH', instruction: 'Check BP' }, user: nurseUser }, iList.res, next));

    DoctorInstruction.findById = async () => ({ _id: 'inst-1', patientId: 'P-OTHER-NURSE', status: 'Active' });
    await expectForbidden((next) => nurseController.acknowledgeInstruction({ params: { id: 'inst-1' }, body: {}, user: nurseUser }, iList.res, next));
    await expectForbidden((next) => nurseController.startInstruction({ params: { id: 'inst-1' }, body: {}, user: nurseUser }, iList.res, next));
    await expectForbidden((next) => nurseController.completeInstruction({ params: { id: 'inst-1' }, body: {}, user: nurseUser }, iList.res, next));
    await expectForbidden((next) => nurseController.cancelInstruction({ params: { id: 'inst-1' }, body: { reason: 'Duplicate' }, user: nurseUser }, iList.res, next));
    await expectForbidden((next) => nurseController.createCareTaskFromInstruction({ params: { id: 'inst-1' }, body: {}, user: nurseUser }, iList.res, next));

    // 8. getHandover (empty returns null without auto-seeding), getHandoverById, getLiveHandoverSummary, and handover mutations
    ShiftHandover.findOne = () => ({ sort: async () => null });
    const hoRes = mockRes();
    await nurseController.getHandover({ query: {}, user: nurseUser }, hoRes.res, (e) => { throw e; });
    assert.strictEqual(hoRes.out.status, 200);
    assert.strictEqual(hoRes.out.body.data, null, 'Expected null when no handover exists (no fake auto-creation)');

    NurseVital.find = () => ({ sort: async () => [] });
    NurseMedication.find = async () => [];
    NurseCareTask.find = async () => [];
    DoctorInstruction.find = async () => [];
    EmergencyAlert.find = async () => [];
    NurseNote.find = () => ({ sort: () => ({ limit: async () => [] }) });
    const liveHoRes = mockRes();
    await nurseController.getLiveHandoverSummary({ query: {}, user: nurseUser }, liveHoRes.res, (e) => { throw e; });
    assert.strictEqual(liveHoRes.out.status, 200);
    assert.deepStrictEqual(
      liveHoRes.out.body.data.patients.map((p) => p.patientId),
      ['P-OWN', 'P-UNASSIGNED']
    );

    ShiftHandover.findById = async () => ({
      _id: 'ho-other',
      nurse: 'nurse-2',
      status: 'Draft',
      patients: [{ patientId: 'P-OTHER-NURSE' }],
    });
    await expectForbidden((next) => nurseController.getHandoverById({ params: { id: 'ho-other' }, user: nurseUser }, hoRes.res, next));
    await expectForbidden((next) => nurseController.updateHandoverDraft({ params: { id: 'ho-other' }, body: {}, user: nurseUser }, hoRes.res, next));
    await expectForbidden((next) => nurseController.amendHandover({ params: { id: 'ho-other' }, body: { note: 'Addendum' }, user: nurseUser }, hoRes.res, next));
    await expectForbidden((next) => nurseController.cancelHandover({ params: { id: 'ho-other' }, body: { reason: 'Error' }, user: nurseUser }, hoRes.res, next));

    ShiftHandover.findById = async () => ({
      _id: 'ho-other-sub',
      nurse: 'nurse-2',
      status: 'Submitted',
      patients: [{ patientId: 'P-OTHER-BRANCH' }],
    });
    await expectForbidden((next) => nurseController.acknowledgeHandover({ params: { id: 'ho-other-sub' }, body: {}, user: nurseUser }, hoRes.res, next));

    console.log('✅ All mocked Nursing Care Station authorization tests passed!');
  } finally {
    InpatientAdmission.find = orig.admFind;
    InpatientAdmission.findOne = orig.admFindOne;
    NurseVital.find = orig.vitalFind;
    NurseMedication.find = orig.medFind;
    NurseMedication.findById = orig.medFindById;
    NurseCareTask.find = orig.taskFind;
    NurseCareTask.findById = orig.taskFindById;
    NurseNote.find = orig.noteFind;
    EmergencyAlert.find = orig.alertFind;
    EmergencyAlert.findById = orig.alertFindById;
    EmergencyAlert.countDocuments = orig.alertCountDocuments;
    DoctorInstruction.find = orig.instFind;
    DoctorInstruction.findById = orig.instFindById;
    ShiftHandover.find = orig.hoFind;
    ShiftHandover.findOne = orig.hoFindOne;
    ShiftHandover.findById = orig.hoFindById;
    AuditLog.create = orig.auditCreate;
  }
}

run().catch((err) => {
  console.error('❌ Authorization test failed:', err);
  process.exit(1);
});
