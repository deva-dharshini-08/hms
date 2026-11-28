/**
 * Automated Verification Test Suite
 * Hospital Admin: Staff Role, Department & Specialization Assignment
 * 
 * Verifies:
 * 1. Create a Doctor in Cardiology
 * 2. Create a Doctor in General Medicine
 * 3. Create a Nurse in Nursing Services
 * 4. Create a Nurse assigned to Emergency Medicine (clinical cross-assignment)
 * 5. Create a Pharmacist in Pharmacy Services
 * 6. Create a Laboratory Technician in Pathology & Laboratory
 * 7. Create Radiology Staff in Radiology & Imaging
 * 8. Role-to-department compatibility validation (rejects incompatible role-department pairing)
 * 9. Edit an existing employee and verify that the saved department is retained
 * 10. Multi-hospital tenant isolation (rejects assigning department belonging to another hospital with HTTP 403)
 * 11. Protected role restrictions (rejects provisioning SUPER_ADMIN, HOSPITAL_ADMIN, or PATIENT)
 * 12. Dynamic default department calculations (Doctor defaults to '', Nurse defaults to Nursing Services, never General Medicine)
 * 13. Contextual Specialization / Title suggestions & placeholders per role
 * 14. Standard department template definitions & Nursing Services configuration readiness
 */

const assert = require('assert');
const mongoose = require('mongoose');

// Models & Controllers
const User = require('./models/User');
const Role = require('./models/Role');
const Department = require('./models/Department');
const HospitalSetting = require('./models/HospitalSetting');
const AuditLog = require('./models/AuditLog');
const superadminController = require('./controllers/superadmin.controller');
const hospitalAdminController = require('./controllers/hospitalAdmin.controller');

const {
  CANONICAL_STAFF_ROLES,
  STANDARD_DEPARTMENT_TEMPLATES,
  normalizeRoleCode,
  isDepartmentRecommendedForRole,
  isDepartmentCompatibleWithRole,
  getDefaultDepartmentForRole,
  getSpecializationSuggestionsForRole,
  getSpecializationPlaceholder,
} = require('./utils/staffRoleDepartmentConfig');

// Stub AuditLog.create to prevent MongoDB timeout in standalone test environment
AuditLog.create = async () => ({ _id: new mongoose.Types.ObjectId() });

async function runTestSuite() {
  console.log('\n========================================================================');
  console.log('  HOSPITAL ADMIN: STAFF ROLE & DEPARTMENT ASSIGNMENT VERIFICATION');
  console.log('========================================================================\n');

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

  const hospitalAId = new mongoose.Types.ObjectId();
  const hospitalBId = new mongoose.Types.ObjectId();

  // Mock Hospital A departments
  const hospitalADepartments = [
    { _id: new mongoose.Types.ObjectId(), name: 'Cardiology', code: 'CARD', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'General Medicine', code: 'GENM', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Nursing Services', code: 'NURS', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Emergency Medicine', code: 'EMER', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Pharmacy Services', code: 'PHAR', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Pathology & Laboratory', code: 'PATH', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Radiology & Imaging', code: 'RADI', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Front Desk & Patient Services', code: 'FRNT', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Billing & Accounts', code: 'BILL', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Human Resources', code: 'HUMR', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Operation Theatre & Anesthesiology', code: 'OTAN', hospital: hospitalAId, isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: 'Hospital Administration', code: 'ADMN', hospital: hospitalAId, isActive: true },
  ];

  // Mock Hospital B departments
  const hospitalBDepartments = [
    { _id: new mongoose.Types.ObjectId(), name: 'Cardiothoracic Surgery Wing B', code: 'CTSB', hospital: hospitalBId, isActive: true },
  ];

  // Mock Department.findOne and Department.countDocuments
  Department.findOne = (query) => {
    return {
      lean: async () => null,
      then: (resolve) => {
        let match = null;
        if (query.hospital && query.hospital.$nin) {
          // Cross-hospital check: Find in departments not belonging to target hospital
          match = hospitalBDepartments.find((d) => {
            if (query.$or) {
              return query.$or.some((c) => (c.name instanceof RegExp ? c.name.test(d.name) : c.name === d.name));
            }
            if (query.name instanceof RegExp) return query.name.test(d.name);
            return false;
          });
        } else if (query.hospital) {
          const hospIdStr = String(query.hospital);
          if (hospIdStr === String(hospitalAId)) {
            match = hospitalADepartments.find((d) => {
              if (query.$or) {
                return query.$or.some((cond) => {
                  if (cond.name && cond.name instanceof RegExp) return cond.name.test(d.name);
                  if (cond.code) return d.code === cond.code;
                  return false;
                });
              }
              if (query.name instanceof RegExp) return query.name.test(d.name);
              return false;
            });
          } else if (hospIdStr === String(hospitalBId)) {
            match = hospitalBDepartments.find((d) => {
              if (query.name instanceof RegExp) return query.name.test(d.name);
              return false;
            });
          }
        }
        resolve(match || null);
      },
    };
  };

  Department.countDocuments = async (query) => {
    if (query?.hospital && String(query.hospital) === String(hospitalAId)) {
      return hospitalADepartments.length;
    }
    return 0;
  };

  // Mock Role.findOne
  Role.findOne = async (query) => ({
    _id: new mongoose.Types.ObjectId(),
    name: query.name || 'DOCTOR',
    displayName: 'Mock Role',
  });

  // Mock User.findOne (returns null for uniqueness check)
  User.findOne = async () => null;

  // Mock HospitalSetting.findById
  HospitalSetting.findById = async () => ({
    _id: hospitalAId,
    hospitalName: 'Hospital A Health Center',
    branches: [{ code: 'MAIN-01', isMain: true }],
  });

  const mockAdminUser = {
    _id: new mongoose.Types.ObjectId(),
    roleName: 'HOSPITAL_ADMIN',
    hospital: hospitalAId,
    hospitalId: hospitalAId,
    hospitalBranch: 'MAIN-01',
    email: 'admin@hospitala.org',
    firstName: 'Admin',
    lastName: 'User',
  };

  // ── TEST 1: Doctor in Cardiology ──
  await testAsync('1. Create a Doctor assigned to Cardiology', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'John',
        lastName: 'Doe',
        email: `dr.cardio.${Date.now()}@hospitala.org`,
        phone: '+1-555-0101',
        role: 'DOCTOR',
        department: 'Cardiology',
        specialization: 'Interventional Cardiologist',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    // Mock User.prototype.save
    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'DOCTOR');
    assert.strictEqual(responseData.data.user.department, 'Cardiology');
    assert.strictEqual(responseData.data.user.specialization, 'Interventional Cardiologist');

    User.prototype.save = origSave;
  });

  // ── TEST 2: Doctor in General Medicine ──
  await testAsync('2. Create a Doctor assigned to General Medicine', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Sarah',
        lastName: 'Connor',
        email: `dr.genmed.${Date.now()}@hospitala.org`,
        role: 'DOCTOR',
        department: 'General Medicine',
        specialization: 'General Physician',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'DOCTOR');
    assert.strictEqual(responseData.data.user.department, 'General Medicine');

    User.prototype.save = origSave;
  });

  // ── TEST 3: Nurse in Nursing Services ──
  await testAsync('3. Create a Nurse assigned to Nursing Services', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Clara',
        lastName: 'Barton',
        email: `nurse.central.${Date.now()}@hospitala.org`,
        role: 'NURSE',
        department: 'Nursing Services',
        specialization: 'Staff Nurse',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'NURSE');
    assert.strictEqual(responseData.data.user.department, 'Nursing Services');

    User.prototype.save = origSave;
  });

  // ── TEST 4: Nurse in Emergency Medicine ──
  await testAsync('4. Create a Nurse assigned to Emergency Medicine (cross-clinical)', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Priya',
        lastName: 'Sharma',
        email: `nurse.er.${Date.now()}@hospitala.org`,
        role: 'NURSE',
        department: 'Emergency Medicine',
        specialization: 'Emergency & Triage Nurse',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'NURSE');
    assert.strictEqual(responseData.data.user.department, 'Emergency Medicine');

    User.prototype.save = origSave;
  });

  // ── TEST 5: Pharmacist in Pharmacy Services ──
  await testAsync('5. Create a Pharmacist in Pharmacy Services', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Alexander',
        lastName: 'Fleming',
        email: `pharm.${Date.now()}@hospitala.org`,
        role: 'PHARMACIST',
        department: 'Pharmacy Services',
        specialization: 'Clinical Pharmacist',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'PHARMACIST');
    assert.strictEqual(responseData.data.user.department, 'Pharmacy Services');

    User.prototype.save = origSave;
  });

  // ── TEST 6: Laboratory Technician in Pathology & Laboratory ──
  await testAsync('6. Create a Laboratory Technician in Pathology & Laboratory', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Marie',
        lastName: 'Curie',
        email: `lab.${Date.now()}@hospitala.org`,
        role: 'LAB_TECH',
        department: 'Pathology & Laboratory',
        specialization: 'Medical Laboratory Technician',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'LAB_TECH');
    assert.strictEqual(responseData.data.user.department, 'Pathology & Laboratory');

    User.prototype.save = origSave;
  });

  // ── TEST 7: Radiology Staff in Radiology & Imaging ──
  await testAsync('7. Create Radiology Staff in Radiology & Imaging', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Wilhelm',
        lastName: 'Roentgen',
        email: `rad.${Date.now()}@hospitala.org`,
        role: 'RADIOLOGY_STAFF',
        department: 'Radiology & Imaging',
        specialization: 'MRI Technologist',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'RADIOLOGY_STAFF');
    assert.strictEqual(responseData.data.user.department, 'Radiology & Imaging');

    User.prototype.save = origSave;
  });

  // ── TEST 8: Billing Staff in Billing & Accounts (Requirement 1) ──
  await testAsync('8. Create Billing & Cashier Staff in Billing & Accounts', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Sneha',
        lastName: 'Gupta',
        email: `billing.${Date.now()}@hospitala.org`,
        role: 'BILLING_STAFF',
        department: 'Billing & Accounts',
        specialization: 'Hospital Cashier',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'BILLING_STAFF');
    assert.strictEqual(responseData.data.user.department, 'Billing & Accounts');
    assert.strictEqual(responseData.data.user.specialization, 'Hospital Cashier');

    User.prototype.save = origSave;
  });

  // ── TEST 9: Receptionist in Front Desk & Patient Services (Requirement 5) ──
  await testAsync('9. Create Receptionist in Front Desk & Patient Services', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Anita',
        lastName: 'Deshmukh',
        email: `reception.${Date.now()}@hospitala.org`,
        role: 'RECEPTIONIST',
        department: 'Front Desk & Patient Services',
        specialization: 'Front Desk Officer',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'RECEPTIONIST');
    assert.strictEqual(responseData.data.user.department, 'Front Desk & Patient Services');

    User.prototype.save = origSave;
  });

  // ── TEST 10: HR Staff in Human Resources (Requirement 6) ──
  await testAsync('10. Create HR Staff in Human Resources', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Rajesh',
        lastName: 'Kumar',
        email: `hr.${Date.now()}@hospitala.org`,
        role: 'HR_STAFF',
        department: 'Human Resources',
        specialization: 'Staffing Coordinator',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'HR_STAFF');
    assert.strictEqual(responseData.data.user.department, 'Human Resources');

    User.prototype.save = origSave;
  });

  // ── TEST 11: OT Staff in Operation Theatre & Anesthesiology (Requirement 6) ──
  await testAsync('11. Create OT Staff in Operation Theatre & Anesthesiology', async () => {
    let responseData = null;
    let statusCode = null;

    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Vikram',
        lastName: 'Rathore',
        email: `ot.${Date.now()}@hospitala.org`,
        role: 'OT_STAFF',
        department: 'Operation Theatre & Anesthesiology',
        specialization: 'Surgical Technologist',
        password: 'Password123!',
      },
    };

    const res = {
      status: (c) => {
        statusCode = c;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    const origSave = User.prototype.save;
    User.prototype.save = async function () {
      this._id = new mongoose.Types.ObjectId();
      return this;
    };

    await superadminController.createStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(responseData.data.user.roleName, 'OT_STAFF');
    assert.strictEqual(responseData.data.user.department, 'Operation Theatre & Anesthesiology');

    User.prototype.save = origSave;
  });

  // ── TEST 12: Incompatible Role-to-Department Rejection ──
  await testAsync('12. Rejects incompatible role-to-department assignments with HTTP 400', async () => {
    // Attempt to assign Pharmacist to Cardiology (surgical/clinical department)
    let capturedErr1 = null;
    const req1 = {
      user: mockAdminUser,
      body: {
        firstName: 'Bad',
        lastName: 'Assignment',
        email: `bad.pharm.${Date.now()}@hospitala.org`,
        role: 'PHARMACIST',
        department: 'Cardiology',
        password: 'Password123!',
      },
    };
    await superadminController.createStaffUser(req1, {}, (err) => { capturedErr1 = err; });
    assert.ok(capturedErr1, 'Must reject Pharmacist in Cardiology');
    assert.strictEqual(capturedErr1.statusCode, 400);
    assert.ok(capturedErr1.message.includes('not compatible'));

    // Attempt to assign Doctor to Front Desk & Patient Services
    let capturedErr2 = null;
    const req2 = {
      user: mockAdminUser,
      body: {
        firstName: 'Bad',
        lastName: 'Doctor',
        email: `bad.doc.${Date.now()}@hospitala.org`,
        role: 'DOCTOR',
        department: 'Front Desk & Patient Services',
        password: 'Password123!',
      },
    };
    await superadminController.createStaffUser(req2, {}, (err) => { capturedErr2 = err; });
    assert.ok(capturedErr2, 'Must reject Doctor in Front Desk & Patient Services');
    assert.strictEqual(capturedErr2.statusCode, 400);
    assert.ok(capturedErr2.message.includes('not compatible'));
  });

  // ── TEST 13: Edit Existing Employee Retains Saved Department ──
  await testAsync('13. Edit existing employee retains saved department and permits updates', async () => {
    const existingStaffId = new mongoose.Types.ObjectId();
    const mockStaffUser = {
      _id: existingStaffId,
      firstName: 'Emily',
      lastName: 'Blunt',
      email: 'emily@hospitala.org',
      roleName: 'DOCTOR',
      department: 'Cardiology',
      specialization: 'Cardiologist',
      hospital: hospitalAId,
      hospitalId: hospitalAId,
      save: async () => {},
    };

    const origFindById = User.findById;
    User.findById = (id) => ({
      select: () => ({
        populate: () => ({
          populate: async () => mockStaffUser,
        }),
      }),
      then: (resolve) => resolve(mockStaffUser),
    });

    const req = {
      user: mockAdminUser,
      params: { id: existingStaffId },
      body: {
        phone: '+1-555-9988',
        specialization: 'Chief of Cardiology',
      },
    };

    let responseData = null;
    const res = {
      status: () => ({ json: (d) => { responseData = d; } }),
    };

    await superadminController.updateStaffUser(req, res, (err) => {
      if (err) throw err;
    });

    assert.ok(responseData);
    assert.strictEqual(mockStaffUser.department, 'Cardiology', 'Department must remain Cardiology');
    assert.strictEqual(mockStaffUser.specialization, 'Chief of Cardiology');

    User.findById = origFindById;
  });

  // ── TEST 14: Multi-Hospital Isolation ──
  await testAsync('14. Rejects department assignment from another hospital with HTTP 403', async () => {
    let capturedErr = null;
    const req = {
      user: mockAdminUser,
      body: {
        firstName: 'Foreign',
        lastName: 'Assignee',
        email: `foreign.dept.${Date.now()}@hospitala.org`,
        role: 'DOCTOR',
        department: 'Cardiothoracic Surgery Wing B', // Exists only in Hospital B
        password: 'Password123!',
      },
    };

    await superadminController.createStaffUser(req, {}, (err) => { capturedErr = err; });

    assert.ok(capturedErr, 'Should reject foreign hospital department');
    assert.strictEqual(capturedErr.statusCode, 403);
    assert.ok(capturedErr.message.includes('another hospital'));
  });

  // ── TEST 15: Protected Role Restrictions ──
  await testAsync('15. Enforces protected role restrictions (SUPER_ADMIN, HOSPITAL_ADMIN, PATIENT)', async () => {
    let errSuper = null;
    await superadminController.createStaffUser({
      user: mockAdminUser,
      body: { firstName: 'Hacker', lastName: 'Admin', email: 'hack@hms.com', role: 'SUPER_ADMIN', department: 'General Medicine', password: 'Password123!' },
    }, {}, (err) => { errSuper = err; });
    assert.ok(errSuper && errSuper.statusCode === 403);

    let errHospAdmin = null;
    await superadminController.createStaffUser({
      user: mockAdminUser,
      body: { firstName: 'Sub', lastName: 'Admin', email: 'subadmin@hms.com', role: 'HOSPITAL_ADMIN', department: 'Hospital Administration', password: 'Password123!' },
    }, {}, (err) => { errHospAdmin = err; });
    assert.ok(errHospAdmin && errHospAdmin.statusCode === 403);

    let errPatient = null;
    await superadminController.createStaffUser({
      user: mockAdminUser,
      body: { firstName: 'John', lastName: 'Patient', email: 'patient@hms.com', role: 'PATIENT', department: 'General Medicine', password: 'Password123!' },
    }, {}, (err) => { errPatient = err; });
    assert.ok(errPatient && errPatient.statusCode === 400);
  });

  // ── TEST 16: Dynamic Preselection Heuristics (Requirements 9, 10, 11) ──
  test('16. Single recommended department preselects; multiple recommended departments prompts administrator choice', () => {
    // Hospital with full spectrum of clinical & administrative departments
    const multiDepts = [
      { name: 'General Medicine', code: 'GENM', isActive: true },
      { name: 'Cardiology', code: 'CARD', isActive: true },
      { name: 'Nursing Services', code: 'NURS', isActive: true },
      { name: 'Emergency Medicine', code: 'EMER', isActive: true },
      { name: 'Pharmacy Services', code: 'PHAR', isActive: true },
      { name: 'Pathology & Laboratory', code: 'PATH', isActive: true },
      { name: 'Radiology & Imaging', code: 'RADI', isActive: true },
      { name: 'Front Desk & Patient Services', code: 'FRNT', isActive: true },
      { name: 'Billing & Accounts', code: 'BILL', isActive: true },
      { name: 'Human Resources', code: 'HUMR', isActive: true },
      { name: 'Operation Theatre & Anesthesiology', code: 'OTAN', isActive: true },
      { name: 'Hospital Administration', code: 'ADMN', isActive: true },
    ];

    // Requirement 10: For DOCTOR (multiple clinical departments), must return '' to force selection (never General Medicine!)
    const doctorDefault = getDefaultDepartmentForRole('DOCTOR', multiDepts);
    assert.strictEqual(doctorDefault, '', 'Doctor must return empty default when multiple clinical departments exist');

    // Requirement 10: For NURSE (multiple clinical/nursing wings), must return '' to let admin choose
    const nurseDefault = getDefaultDepartmentForRole('NURSE', multiDepts);
    assert.strictEqual(nurseDefault, '', 'Nurse must return empty default when multiple matching departments exist');

    // Requirement 9: When exactly ONE recommended department exists for a role, it MUST preselect it:
    assert.strictEqual(getDefaultDepartmentForRole('BILLING_STAFF', multiDepts), 'Billing & Accounts');
    assert.strictEqual(getDefaultDepartmentForRole('PHARMACIST', multiDepts), 'Pharmacy Services');
    assert.strictEqual(getDefaultDepartmentForRole('LAB_TECH', multiDepts), 'Pathology & Laboratory');
    assert.strictEqual(getDefaultDepartmentForRole('RADIOLOGY_STAFF', multiDepts), 'Radiology & Imaging');
    assert.strictEqual(getDefaultDepartmentForRole('RECEPTIONIST', multiDepts), 'Front Desk & Patient Services');
    assert.strictEqual(getDefaultDepartmentForRole('HR_STAFF', multiDepts), 'Human Resources');
    assert.strictEqual(getDefaultDepartmentForRole('OT_STAFF', multiDepts), 'Operation Theatre & Anesthesiology');
    assert.strictEqual(getDefaultDepartmentForRole('HOSPITAL_ADMIN', multiDepts), 'Hospital Administration');

    // Requirement 9 for Nurse: If a facility only has Nursing Services configured, preselects it
    const nursingOnlyFacility = [
      { name: 'Nursing Services', code: 'NURS', isActive: true },
      { name: 'Pharmacy Services', code: 'PHAR', isActive: true },
    ];
    assert.strictEqual(getDefaultDepartmentForRole('NURSE', nursingOnlyFacility), 'Nursing Services');

    // Requirement 11: If no recommended department exists, returns '' (never silently assign unrelated)
    const pediatricClinic = [
      { name: 'Pediatrics', code: 'PEDI', isActive: true },
    ];
    assert.strictEqual(getDefaultDepartmentForRole('BILLING_STAFF', pediatricClinic), '', 'Must be empty when Billing & Accounts not configured');
  });

  // ── TEST 17: Specialization Suggestions & Placeholders ──
  test('17. Contextual specialization suggestions and placeholders are role-specific', () => {
    const doctorSuggestions = getSpecializationSuggestionsForRole('DOCTOR');
    assert.ok(doctorSuggestions.includes('Cardiologist'));
    assert.ok(doctorSuggestions.includes('General Physician'));
    assert.strictEqual(getSpecializationPlaceholder('DOCTOR'), 'e.g. Cardiologist, Consultant Neurologist');

    const nurseSuggestions = getSpecializationSuggestionsForRole('NURSE');
    assert.ok(nurseSuggestions.includes('Staff Nurse'));
    assert.ok(nurseSuggestions.includes('Head Nurse / Nursing Supervisor'));
    assert.ok(nurseSuggestions.includes('ICU Staff Nurse'));
    assert.strictEqual(getSpecializationPlaceholder('NURSE'), 'e.g. Staff Nurse, Head Nurse / Nursing Supervisor');

    const pharmSuggestions = getSpecializationSuggestionsForRole('PHARMACIST');
    assert.ok(pharmSuggestions.includes('Clinical Pharmacist'));
    assert.ok(pharmSuggestions.includes('Dispensing Pharmacist'));

    const billingSuggestions = getSpecializationSuggestionsForRole('BILLING_STAFF');
    assert.ok(billingSuggestions.includes('Billing Specialist'));
    assert.ok(billingSuggestions.includes('Hospital Cashier'));
    assert.strictEqual(getSpecializationPlaceholder('BILLING_STAFF'), 'e.g. Billing Specialist, Hospital Cashier');
  });

  // ── TEST 18: Standard Department Templates ──
  test('18. STANDARD_DEPARTMENT_TEMPLATES contains all 19 required clinical & administrative departments', () => {
    assert.ok(Array.isArray(STANDARD_DEPARTMENT_TEMPLATES));
    assert.ok(STANDARD_DEPARTMENT_TEMPLATES.length >= 19);

    const names = STANDARD_DEPARTMENT_TEMPLATES.map((t) => t.name);
    assert.ok(names.includes('General Medicine'));
    assert.ok(names.includes('Cardiology'));
    assert.ok(names.includes('Nursing Services'));
    assert.ok(names.includes('Pharmacy Services'));
    assert.ok(names.includes('Pathology & Laboratory'));
    assert.ok(names.includes('Radiology & Imaging'));
    assert.ok(names.includes('Emergency Medicine'));
    assert.ok(names.includes('Front Desk & Patient Services'));
    assert.ok(names.includes('Billing & Accounts'));
    assert.ok(names.includes('Human Resources'));
    assert.ok(names.includes('Hospital Administration'));
    assert.ok(names.includes('Operation Theatre & Anesthesiology'));
  });

  // ── TEST 19: Role Switching Transitions ──
  test('19. Role switching transitions preserve valid departments and reset incompatible ones cleanly', () => {
    const availableDepts = [
      { name: 'Cardiology', code: 'CARD', isActive: true },
      { name: 'Emergency Medicine', code: 'EMER', isActive: true },
      { name: 'Nursing Services', code: 'NURS', isActive: true },
      { name: 'Pharmacy Services', code: 'PHAR', isActive: true },
      { name: 'Pathology & Laboratory', code: 'PATH', isActive: true },
      { name: 'Front Desk & Patient Services', code: 'FRNT', isActive: true },
      { name: 'Billing & Accounts', code: 'BILL', isActive: true },
    ];

    // Scenario A: Doctor in Cardiology -> Nurse (Cardiology is valid for Nurse, so preserved)
    let currentDept = 'Cardiology';
    let newRole = 'NURSE';
    assert.strictEqual(isDepartmentCompatibleWithRole(newRole, currentDept), true);

    // Scenario B: Nurse in Nursing Services -> Doctor (Nursing Services is NOT for Doctor, so reset to empty)
    currentDept = 'Nursing Services';
    newRole = 'DOCTOR';
    assert.strictEqual(isDepartmentCompatibleWithRole(newRole, currentDept), false);
    const doctorReset = getDefaultDepartmentForRole(newRole, availableDepts);
    assert.strictEqual(doctorReset, '', 'Must reset to empty for doctor, not General Medicine');

    // Scenario C: Doctor in Cardiology -> Pharmacist (Cardiology incompatible for Pharmacist)
    currentDept = 'Cardiology';
    newRole = 'PHARMACIST';
    assert.strictEqual(isDepartmentCompatibleWithRole(newRole, currentDept), false);
    const pharmReset = getDefaultDepartmentForRole(newRole, availableDepts);
    assert.strictEqual(pharmReset, 'Pharmacy Services', 'Must reset to Pharmacy Services');

    // Scenario D: Pharmacist in Pharmacy Services -> Lab Tech
    currentDept = 'Pharmacy Services';
    newRole = 'LAB_TECH';
    assert.strictEqual(isDepartmentCompatibleWithRole(newRole, currentDept), false);
    const labReset = getDefaultDepartmentForRole(newRole, availableDepts);
    assert.strictEqual(labReset, 'Pathology & Laboratory', 'Must reset to Pathology & Laboratory');

    // Scenario E: Doctor in Cardiology -> Billing Staff
    currentDept = 'Cardiology';
    newRole = 'BILLING_STAFF';
    assert.strictEqual(isDepartmentCompatibleWithRole(newRole, currentDept), false);
    const billingReset = getDefaultDepartmentForRole(newRole, availableDepts);
    assert.strictEqual(billingReset, 'Billing & Accounts', 'Must reset to Billing & Accounts');
  });

  console.log('\n------------------------------------------------------------------------');
  console.log(`  TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('------------------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
