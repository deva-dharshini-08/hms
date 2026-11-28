/**
 * Automated Verification Test Suite — Radiology & Imaging: My Profile & Security
 * 
 * Tests:
 * 1. User schema validation (employeeId, designation, specialization, preferences, address, emergencyContact)
 * 2. Profile Retrieval Contract & Completion Scoring (getProfile)
 * 3. Strict RBAC Immutability Guard: Rejects attempts to self-promote or modify hospital/branch/role with HTTP 403
 * 4. Input Validations: First/last name required, phone format, gender/blood group enums
 * 5. Password Security & HIPAA Complexity Rules (changePassword)
 * 6. Profile Photo Management: Upload & Delete photo (uploadProfilePhoto, deleteProfilePhoto)
 * 7. System & Notification Preferences: Mandatory locked critical findings (updatePreferences)
 * 8. Session Revocation: Remote sessions revocation (revokeOtherSessions)
 * 9. Activity Audit Log Query: Scoped audit trail retrieval (getProfileActivity)
 */

const assert = require('assert');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const User = require('./models/User');
const AuditLog = require('./models/AuditLog');
const radiologyController = require('./controllers/radiology.controller');

// Stub AuditLog.create to prevent MongoDB buffer timeout during mock tests
const originalAuditCreate = AuditLog.create;
AuditLog.create = async () => ({ _id: new mongoose.Types.ObjectId() });

async function runTestSuite() {
  console.log('\n=============================================================');
  console.log('  RADIOLOGY & IMAGING: MY PROFILE MODULE E2E TEST SUITE');
  console.log('=============================================================\n');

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
  test('User schema defines required profile and preferences attributes', () => {
    const paths = User.schema.paths;
    assert.ok(paths['firstName'], 'firstName should exist');
    assert.ok(paths['lastName'], 'lastName should exist');
    assert.ok(paths['email'], 'email should exist');
    assert.ok(paths['phone'], 'phone should exist');
    assert.ok(paths['gender'], 'gender should exist');
    assert.ok(paths['bloodGroup'], 'bloodGroup should exist');
    assert.ok(paths['profileImage'], 'profileImage should exist');
    assert.ok(paths['employeeId'], 'employeeId should exist');
    assert.ok(paths['designation'], 'designation should exist');
    assert.ok(paths['specialization'], 'specialization should exist');
    assert.ok(paths['department'], 'department should exist');
    assert.ok(paths['preferences'], 'preferences should exist');
  });

  // ── TEST 2: Profile Retrieval Contract ──
  await testAsync('getProfile returns structured data with hero, personal, professional, hospital assignment & security', async () => {
    const mockUserId = new mongoose.Types.ObjectId();
    const mockUser = {
      _id: mockUserId,
      firstName: 'Alan',
      lastName: 'Turing',
      email: 'alan.turing@hospital.org',
      phone: '+1-555-0199',
      dateOfBirth: new Date('1988-06-23'),
      gender: 'male',
      bloodGroup: 'O+',
      employeeId: 'RAD-0199',
      roleName: 'RADIOLOGY_STAFF',
      department: 'Radiology & Imaging',
      specialization: 'MRI & CT Scan Specialist',
      qualification: 'MD Radiodiagnosis',
      hospital: {
        _id: new mongoose.Types.ObjectId(),
        hospitalName: 'St. Jude Diagnostic Hospital',
        hospitalCode: 'SJDH',
      },
      hospitalBranch: 'BRANCH-EAST',
      address: { street: '123 Turing Way', city: 'London', state: 'Greater London', postalCode: 'W1A 1AA' },
      emergencyContact: { name: 'Sarah Turing', relation: 'Sister', phone: '+1-555-9999' },
      isActive: true,
      preferences: {
        theme: 'dark',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '24h',
        notifications: { criticalFindings: true, studyAssignments: true },
      },
    };

    const origFindById = User.findById;
    User.findById = () => ({
      select: () => ({
        populate: () => ({
          populate: () => ({
            lean: async () => mockUser,
          }),
        }),
      }),
    });

    let resData = null;
    let statusCode = null;
    const req = {
      user: { _id: mockUserId },
      ip: '192.168.1.100',
      get: (header) => (header === 'user-agent' ? 'Chrome/120.0' : ''),
      connection: { remoteAddress: '192.168.1.100' },
    };
    const res = {
      status: (code) => {
        statusCode = code;
        return {
          json: (data) => { resData = data; },
        };
      },
    };

    await radiologyController.getProfile(req, res, (err) => { if (err) throw err; });

    assert.strictEqual(statusCode, 200);
    assert.ok(resData?.success);
    assert.strictEqual(resData.data.personal.firstName, 'Alan');
    assert.strictEqual(resData.data.personal.lastName, 'Turing');
    assert.strictEqual(resData.data.personal.fullName, 'Alan Turing');
    assert.strictEqual(resData.data.personal.email, 'alan.turing@hospital.org');
    assert.strictEqual(resData.data.professional.employeeId, 'RAD-0199');
    assert.strictEqual(resData.data.professional.role, 'RADIOLOGY_STAFF');
    assert.strictEqual(resData.data.hospitalAssignment.hospitalName, 'St. Jude Diagnostic Hospital');
    assert.strictEqual(resData.data.hospitalAssignment.hospitalBranch, 'BRANCH-EAST');
    assert.ok(resData.data.completionScore > 80, 'Score should reflect complete fields');
    assert.strictEqual(resData.data.preferences.notifications.criticalFindings, true);

    User.findById = origFindById;
  });

  // ── TEST 3: RBAC Immutability Guard ──
  await testAsync('updateProfile strictly rejects protected field updates with HTTP 403', async () => {
    const mockUserId = new mongoose.Types.ObjectId();
    const existingUser = {
      _id: mockUserId,
      role: 'role_staff_id',
      roleName: 'RADIOLOGY_STAFF',
      hospital: 'hospital_1',
      department: 'Radiology & Imaging',
      employeeId: 'RAD-001',
    };

    const origFindById = User.findById;
    User.findById = async () => ({ ...existingUser });

    const protectedAttempts = [
      { role: 'super_admin_role_id', field: 'role' },
      { roleName: 'SUPER_ADMIN', field: 'roleName' },
      { hospital: 'other_hospital_id', field: 'hospital' },
      { department: 'Cardiology', field: 'department' },
      { employeeId: 'RAD-999', field: 'employeeId' },
      { status: 'suspended', field: 'status' },
      { isActive: false, field: 'isActive' },
    ];

    for (const attempt of protectedAttempts) {
      let capturedError = null;
      const req = {
        user: { _id: mockUserId },
        body: attempt,
      };
      const res = {};
      const next = (err) => { capturedError = err; };

      await radiologyController.updateProfile(req, res, next);
      assert.ok(capturedError, `Modifying ${attempt.field} should throw an error`);
      assert.strictEqual(capturedError.statusCode, 403, `Modifying ${attempt.field} must return 403 Forbidden`);
      assert.ok(
        capturedError.message.includes('Unauthorized field modification') ||
        capturedError.message.includes('Administrators'),
        `Error message must explain RBAC restriction for ${attempt.field}`
      );
    }

    User.findById = origFindById;
  });

  // ── TEST 4: Personal Info Validation ──
  await testAsync('updateProfile rejects empty names or invalid phone / gender / blood group', async () => {
    const mockUserId = new mongoose.Types.ObjectId();
    const origFindById = User.findById;
    User.findById = async () => ({
      _id: mockUserId,
      firstName: 'John',
      lastName: 'Doe',
      phone: '+1234567890',
      save: async () => {},
    });

    // Test empty firstName
    let error1 = null;
    await radiologyController.updateProfile(
      { user: { _id: mockUserId }, body: { firstName: '   ' } },
      {},
      (err) => { error1 = err; }
    );
    assert.ok(error1 && error1.statusCode === 400, 'Empty first name must return 400');

    // Test invalid phone format
    let error2 = null;
    await radiologyController.updateProfile(
      { user: { _id: mockUserId }, body: { phone: 'invalid-phone-abc' } },
      {},
      (err) => { error2 = err; }
    );
    assert.ok(error2 && error2.statusCode === 400, 'Invalid phone number format must return 400');

    // Test invalid gender
    let error3 = null;
    await radiologyController.updateProfile(
      { user: { _id: mockUserId }, body: { gender: 'invalid_gender_value' } },
      {},
      (err) => { error3 = err; }
    );
    assert.ok(error3 && error3.statusCode === 400, 'Invalid gender must return 400');

    // Test invalid blood group
    let error4 = null;
    await radiologyController.updateProfile(
      { user: { _id: mockUserId }, body: { bloodGroup: 'Z-Positive' } },
      {},
      (err) => { error4 = err; }
    );
    assert.ok(error4 && error4.statusCode === 400, 'Invalid blood group must return 400');

    User.findById = origFindById;
  });

  // ── TEST 5: Successful Personal Profile Update ──
  await testAsync('updateProfile successfully updates valid permitted personal fields', async () => {
    const mockUserId = new mongoose.Types.ObjectId();
    let saved = false;
    const mockUserDoc = {
      _id: mockUserId,
      firstName: 'Marie',
      lastName: 'Curie',
      phone: '+1555123456',
      alternatePhone: '',
      dateOfBirth: null,
      gender: 'prefer_not_to_say',
      bloodGroup: 'Unknown',
      address: {},
      emergencyContact: {},
      save: async () => { saved = true; },
    };

    const origFindById = User.findById;
    User.findById = async () => mockUserDoc;

    let resData = null;
    let statusCode = null;
    const req = {
      user: { _id: mockUserId },
      body: {
        firstName: 'Marie',
        lastName: 'Skłodowska-Curie',
        phone: '+1-555-987-6543',
        gender: 'female',
        bloodGroup: 'AB+',
        address: { street: '16 Rue Pierre Curie', city: 'Paris', country: 'France' },
        emergencyContact: { name: 'Pierre Curie', relation: 'Spouse', phone: '+1-555-888-7777' },
      },
    };
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (data) => { resData = data; } };
      },
    };

    await radiologyController.updateProfile(req, res, (err) => { if (err) throw err; });

    assert.strictEqual(statusCode, 200);
    assert.ok(saved);
    assert.strictEqual(mockUserDoc.lastName, 'Skłodowska-Curie');
    assert.strictEqual(mockUserDoc.gender, 'female');
    assert.strictEqual(mockUserDoc.bloodGroup, 'AB+');
    assert.strictEqual(mockUserDoc.address.city, 'Paris');
    assert.strictEqual(mockUserDoc.emergencyContact.name, 'Pierre Curie');

    User.findById = origFindById;
  });

  // ── TEST 6: Password Management & Security Validations ──
  await testAsync('changePassword rejects missing fields, mismatched confirmation, or short password', async () => {
    // Missing fields
    let err1 = null;
    await radiologyController.changePassword(
      { user: { _id: 'u1' }, body: { currentPassword: '' } },
      {},
      (err) => { err1 = err; }
    );
    assert.ok(err1 && err1.statusCode === 400);

    // Mismatched confirmPassword
    let err2 = null;
    await radiologyController.changePassword(
      { user: { _id: 'u1' }, body: { currentPassword: 'OldPassword1!', newPassword: 'NewPassword1!', confirmPassword: 'DifferentPassword2!' } },
      {},
      (err) => { err2 = err; }
    );
    assert.ok(err2 && err2.statusCode === 400);

    // Short password (< 8 chars)
    let err3 = null;
    await radiologyController.changePassword(
      { user: { _id: 'u1' }, body: { currentPassword: 'OldPassword1!', newPassword: 'short', confirmPassword: 'short' } },
      {},
      (err) => { err3 = err; }
    );
    assert.ok(err3 && err3.statusCode === 400);
  });

  await testAsync('changePassword verifies current password against hash and rejects same password', async () => {
    const mockUserId = new mongoose.Types.ObjectId();
    const mockUserDoc = {
      _id: mockUserId,
      password: 'HashedPasswordValue',
      comparePassword: async (candidate) => candidate === 'CurrentSecretPass1!',
      save: async () => {},
    };

    const origFindById = User.findById;
    User.findById = () => ({
      select: () => mockUserDoc,
    });

    // Incorrect current password
    let err1 = null;
    await radiologyController.changePassword(
      {
        user: { _id: mockUserId },
        body: { currentPassword: 'WrongPassword123!', newPassword: 'BrandNewPassword1!', confirmPassword: 'BrandNewPassword1!' },
      },
      {},
      (err) => { err1 = err; }
    );
    assert.ok(err1 && err1.statusCode === 401, 'Wrong password must return 401 Unauthorized');

    // New password same as current
    let err2 = null;
    await radiologyController.changePassword(
      {
        user: { _id: mockUserId },
        body: { currentPassword: 'CurrentSecretPass1!', newPassword: 'CurrentSecretPass1!', confirmPassword: 'CurrentSecretPass1!' },
      },
      {},
      (err) => { err2 = err; }
    );
    assert.ok(err2 && err2.statusCode === 400, 'Same password must return 400');

    // Successful password change
    let resData = null;
    let statusCode = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (data) => { resData = data; } };
      },
    };

    await radiologyController.changePassword(
      {
        user: { _id: mockUserId },
        body: { currentPassword: 'CurrentSecretPass1!', newPassword: 'BrandNewPassword1!', confirmPassword: 'BrandNewPassword1!' },
      },
      res,
      (err) => { if (err) throw err; }
    );

    assert.strictEqual(statusCode, 200);
    assert.ok(resData.success);
    assert.strictEqual(mockUserDoc.password, 'BrandNewPassword1!');

    User.findById = origFindById;
  });

  // ── TEST 7: Profile Photo Upload & Delete ──
  await testAsync('uploadProfilePhoto updates image URL and deleteProfilePhoto restores default avatar', async () => {
    const mockUserId = new mongoose.Types.ObjectId();
    let saved = false;
    const mockUserDoc = {
      _id: mockUserId,
      profileImage: '',
      save: async () => { saved = true; },
    };

    const origFindById = User.findById;
    User.findById = async () => mockUserDoc;

    // Test Upload
    let uploadRes = null;
    await radiologyController.uploadProfilePhoto(
      {
        user: { _id: mockUserId },
        file: { filename: 'photo_staff_123.jpg', size: 102400 },
      },
      {
        status: (code) => {
          assert.strictEqual(code, 200);
          return { json: (d) => { uploadRes = d; } };
        },
      },
      (err) => { if (err) throw err; }
    );

    assert.ok(uploadRes.success);
    assert.strictEqual(mockUserDoc.profileImage, '/api/v1/auth/documents/photo_staff_123.jpg');

    // Test Delete
    let deleteRes = null;
    await radiologyController.deleteProfilePhoto(
      { user: { _id: mockUserId } },
      {
        status: (code) => {
          assert.strictEqual(code, 200);
          return { json: (d) => { deleteRes = d; } };
        },
      },
      (err) => { if (err) throw err; }
    );

    assert.ok(deleteRes.success);
    assert.strictEqual(mockUserDoc.profileImage, '');

    User.findById = origFindById;
  });

  // ── TEST 8: System Preferences & Mandatory Critical Findings Policy ──
  await testAsync('updatePreferences saves settings and strictly enforces criticalFindings = true', async () => {
    const mockUserId = new mongoose.Types.ObjectId();
    let saved = false;
    const mockUserDoc = {
      _id: mockUserId,
      preferences: {},
      markModified: () => {},
      save: async () => { saved = true; },
    };

    const origFindById = User.findById;
    User.findById = async () => mockUserDoc;

    let resData = null;
    await radiologyController.updatePreferences(
      {
        user: { _id: mockUserId },
        body: {
          theme: 'dark',
          dateFormat: 'DD/MM/YYYY',
          timeFormat: '24h',
          notifications: {
            criticalFindings: false, // Attempt to turn off mandatory safety alerts
            studyAssignments: true,
            emailAlerts: false,
            smsAlerts: true,
          },
        },
      },
      {
        status: (code) => {
          assert.strictEqual(code, 200);
          return { json: (d) => { resData = d; } };
        },
      },
      (err) => { if (err) throw err; }
    );

    assert.ok(saved);
    assert.strictEqual(mockUserDoc.preferences.theme, 'dark');
    assert.strictEqual(mockUserDoc.preferences.dateFormat, 'DD/MM/YYYY');
    // Critical findings policy MUST remain locked to true
    assert.strictEqual(mockUserDoc.preferences.notifications.criticalFindings, true);
    assert.strictEqual(mockUserDoc.preferences.notifications.studyAssignments, true);
    assert.strictEqual(mockUserDoc.preferences.notifications.emailAlerts, false);
    assert.strictEqual(mockUserDoc.preferences.notifications.smsAlerts, true);

    User.findById = origFindById;
  });

  // ── TEST 9: Remote Sessions Revocation ──
  await testAsync('revokeOtherSessions clears refresh tokens while keeping current user valid', async () => {
    const mockUserId = new mongoose.Types.ObjectId();
    let saved = false;
    const mockUserDoc = {
      _id: mockUserId,
      refreshTokens: ['token_session_1', 'token_session_2'],
      save: async () => { saved = true; },
    };

    const origFindById = User.findById;
    User.findById = async () => mockUserDoc;

    let resData = null;
    await radiologyController.revokeOtherSessions(
      { user: { _id: mockUserId } },
      {
        status: (code) => {
          assert.strictEqual(code, 200);
          return { json: (d) => { resData = d; } };
        },
      },
      (err) => { if (err) throw err; }
    );

    assert.ok(saved);
    assert.ok(resData.success);
    assert.strictEqual(mockUserDoc.refreshTokens.length, 0);

    User.findById = origFindById;
  });

  // ── TEST 10: Security & Activity Audit Log Query ──
  await testAsync('getProfileActivity queries AuditLog scoped to user ID and returns formatted activity', async () => {
    const mockUserId = new mongoose.Types.ObjectId();
    const mockLogs = [
      {
        _id: new mongoose.Types.ObjectId(),
        action: 'UPDATE_PROFILE',
        createdAt: new Date(),
        details: { updatedFields: ['phone', 'address'] },
        status: 'SUCCESS',
        ipAddress: '10.0.0.5',
      },
      {
        _id: new mongoose.Types.ObjectId(),
        action: 'CHANGE_PASSWORD',
        createdAt: new Date(),
        details: { action: 'PASSWORD_RESET_SELF' },
        status: 'SUCCESS',
        ipAddress: '10.0.0.5',
      },
    ];

    const origFind = AuditLog.find;
    let filterUsed = null;
    AuditLog.find = (filter) => {
      filterUsed = filter;
      return {
        sort: () => ({
          limit: () => ({
            lean: async () => mockLogs,
          }),
        }),
      };
    };

    let resData = null;
    await radiologyController.getProfileActivity(
      { user: { _id: mockUserId } },
      {
        status: (code) => {
          assert.strictEqual(code, 200);
          return { json: (d) => { resData = d; } };
        },
      },
      (err) => { if (err) throw err; }
    );

    assert.ok(resData.success);
    assert.strictEqual(resData.data.length, 2);
    assert.strictEqual(resData.data[0].action, 'UPDATE_PROFILE');
    assert.strictEqual(resData.data[0].title, 'UPDATE PROFILE');
    assert.strictEqual(resData.data[1].action, 'CHANGE_PASSWORD');
    assert.deepStrictEqual(filterUsed, {
      $or: [{ user: mockUserId }, { resourceId: mockUserId.toString() }],
    });

    AuditLog.find = origFind;
  });

  console.log('\n-------------------------------------------------------------');
  console.log(`  TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('-------------------------------------------------------------\n');

  AuditLog.create = originalAuditCreate;

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});

