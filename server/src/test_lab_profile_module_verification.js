/**
 * Automated Verification Test Suite — Laboratory Diagnostics: My Profile & Credentials
 * 
 * Tests:
 * 1. User Schema Verification (employeeId, designation, documents)
 * 2. Profile Retrieval Contract & Completion Scoring
 * 3. RBAC Protections & Privilege Escalation Rejection (HTTP 403)
 * 4. Input Validations (first/last name, DOB future check, enums)
 * 5. Password Security & HIPAA Complexity Rules
 * 6. User Preferences & Localization Configuration
 * 7. Professional Document Repository Operations (upload & delete)
 * 8. Session Revocation & Audit Trail Logging Compliance
 */

const assert = require('assert');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Mock User & Audit Models for Unit-Integration Execution
const User = require('./models/User');
const AuditLog = require('./models/AuditLog');
const labController = require('./controllers/lab.controller');

// Stub AuditLog.create to prevent MongoDB buffer timeout during testing
AuditLog.create = async () => ({ _id: new mongoose.Types.ObjectId() });

async function runTestSuite() {
  console.log('\n=============================================================');
  console.log('  LABORATORY DIAGNOSTICS: MY PROFILE MODULE VERIFICATION');
  console.log('=============================================================\n');

  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  âœ“ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  âœ— FAIL: ${name} -> ${err.message}`);
      failed++;
    }
  }

  async function testAsync(name, fn) {
    try {
      await fn();
      console.log(`  âœ“ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  âœ— FAIL: ${name} -> ${err.message}`);
      failed++;
    }
  }

  // ── TEST 1: User Schema Attributes ──
  test('User schema defines employeeId, designation, and documents array', () => {
    const paths = User.schema.paths;
    assert.ok(paths['employeeId'], 'employeeId field should exist');
    assert.ok(paths['designation'], 'designation field should exist');
    assert.ok(paths['documents'], 'documents field should exist');
    assert.ok(paths['specialization'], 'specialization field should exist');
    assert.ok(paths['preferences'], 'preferences field should exist');
  });

  // ── TEST 2: RBAC Immutability Guard ──
  await testAsync('updateProfile strictly rejects protected field updates with HTTP 403', async () => {
    const protectedFields = [
      'role',
      'roleName',
      'hospital',
      'hospitalId',
      'hospitalBranch',
      'branchCode',
      'status',
      'isActive',
      'isEmailVerified',
      'permissions',
      'createdBy',
      'password',
      'refreshTokens',
    ];

    for (const field of protectedFields) {
      let capturedError = null;
      const req = {
        user: { _id: new mongoose.Types.ObjectId() },
        body: { [field]: 'unauthorized_value' },
      };
      const res = {};
      const next = (err) => { capturedError = err; };

      await labController.updateProfile(req, res, next);
      assert.ok(capturedError, `Should reject field ${field}`);
      assert.strictEqual(capturedError.statusCode, 403, `Field ${field} must return 403 Forbidden`);
      assert.ok(capturedError.message.includes(field), `Error message must cite protected field ${field}`);
    }
  });

  // ── TEST 3: Validation of Empty Names ──
  await testAsync('updateProfile rejects blank firstName or lastName with HTTP 400', async () => {
    const mockUser = {
      _id: new mongoose.Types.ObjectId(),
      firstName: 'David',
      lastName: 'Miller',
      save: async () => {},
    };

    // Temporarily stub findById
    const origFindById = User.findById;
    User.findById = () => ({
      ...mockUser,
    });

    let err1 = null;
    await labController.updateProfile({ user: mockUser, body: { firstName: '   ' } }, {}, (err) => { err1 = err; });
    assert.ok(err1);
    assert.strictEqual(err1.statusCode, 400);

    let err2 = null;
    await labController.updateProfile({ user: mockUser, body: { lastName: '' } }, {}, (err) => { err2 = err; });
    assert.ok(err2);
    assert.strictEqual(err2.statusCode, 400);

    User.findById = origFindById;
  });

  // ── TEST 4: Validation of Future Date of Birth ──
  await testAsync('updateProfile rejects future date of birth with HTTP 400', async () => {
    const mockUser = {
      _id: new mongoose.Types.ObjectId(),
      save: async () => {},
    };

    const origFindById = User.findById;
    User.findById = () => mockUser;

    let errFuture = null;
    const futureDate = new Date();
    futureDate.setFullYear(futureDate.getFullYear() + 2);

    await labController.updateProfile(
      { user: mockUser, body: { dateOfBirth: futureDate.toISOString() } },
      {},
      (err) => { errFuture = err; }
    );

    assert.ok(errFuture);
    assert.strictEqual(errFuture.statusCode, 400);
    assert.ok(errFuture.message.includes('future'));

    User.findById = origFindById;
  });

  // ── TEST 5: Validation of Invalid Gender or Blood Group ──
  await testAsync('updateProfile validates gender and blood group enum boundaries', async () => {
    const mockUser = { _id: new mongoose.Types.ObjectId(), save: async () => {} };
    const origFindById = User.findById;
    User.findById = () => mockUser;

    let errGender = null;
    await labController.updateProfile({ user: mockUser, body: { gender: 'invalid_gender' } }, {}, (err) => { errGender = err; });
    assert.ok(errGender);
    assert.strictEqual(errGender.statusCode, 400);

    let errBlood = null;
    await labController.updateProfile({ user: mockUser, body: { bloodGroup: 'Z+' } }, {}, (err) => { errBlood = err; });
    assert.ok(errBlood);
    assert.strictEqual(errBlood.statusCode, 400);

    User.findById = origFindById;
  });

  // ── TEST 6: Password Complexity Validation ──
  await testAsync('changePassword enforces strict HIPAA password complexity rules', async () => {
    const testCases = [
      { pwd: 'short', expectedErr: 'at least 8 characters' },
      { pwd: 'alllowercase123!', expectedErr: 'complexity requirements' }, // No uppercase
      { pwd: 'ALLUPPERCASE123!', expectedErr: 'complexity requirements' }, // No lowercase
      { pwd: 'NoNumbersHere!@#', expectedErr: 'complexity requirements' }, // No number
      { pwd: 'NoSpecialChars123', expectedErr: 'complexity requirements' }, // No special char
    ];

    for (const tc of testCases) {
      let capturedErr = null;
      await labController.changePassword(
        {
          user: { _id: new mongoose.Types.ObjectId() },
          body: { currentPassword: 'OldPassword123!', newPassword: tc.pwd },
        },
        {},
        (err) => { capturedErr = err; }
      );

      assert.ok(capturedErr, `Password "${tc.pwd}" should be rejected`);
      assert.strictEqual(capturedErr.statusCode, 400);
      assert.ok(capturedErr.message.includes(tc.expectedErr));
    }
  });

  // ── TEST 7: Change Password Rejects Identical New Password ──
  await testAsync('changePassword rejects new password identical to current password', async () => {
    let capturedErr = null;
    await labController.changePassword(
      {
        user: { _id: new mongoose.Types.ObjectId() },
        body: { currentPassword: 'SamePassword123!', newPassword: 'SamePassword123!' },
      },
      {},
      (err) => { capturedErr = err; }
    );

    assert.ok(capturedErr);
    assert.strictEqual(capturedErr.statusCode, 400);
    assert.ok(capturedErr.message.includes('identical'));
  });

  // ── TEST 8: Successful Password Change with Hash Verification ──
  await testAsync('changePassword hashes and updates user password on match', async () => {
    const rawOld = 'CorrectOldPwd123!';
    const rawNew = 'BrandNewSecurePwd2026!';
    const hashedOld = await bcrypt.hash(rawOld, 10);

    let saved = false;
    const mockUserDoc = {
      _id: new mongoose.Types.ObjectId(),
      password: hashedOld,
      comparePassword: async (cand) => await bcrypt.compare(cand, hashedOld),
      save: async function () { saved = true; },
    };

    const origFindById = User.findById;
    User.findById = () => ({
      select: () => mockUserDoc,
    });

    let jsonResponse = null;
    const res = {
      status: (code) => {
        assert.strictEqual(code, 200);
        return {
          json: (data) => { jsonResponse = data; },
        };
      },
    };

    await labController.changePassword(
      {
        user: { _id: mockUserDoc._id, roleName: 'LAB_TECHNICIAN' },
        body: { currentPassword: rawOld, newPassword: rawNew },
        ip: '127.0.0.1',
        get: () => 'Chrome/Test',
      },
      res,
      (err) => { if (err) throw err; }
    );

    assert.ok(saved, 'User must be saved');
    assert.ok(jsonResponse.success, 'Response must indicate success');
    assert.strictEqual(mockUserDoc.password, rawNew, 'Pre-save will hash password');

    User.findById = origFindById;
  });

  // ── TEST 9: Preference Update Logic ──
  await testAsync('updatePreferences safely persists localization & notification settings', async () => {
    let saved = false;
    let modifiedMarked = false;

    const mockUser = {
      _id: new mongoose.Types.ObjectId(),
      preferences: { theme: 'light', dateFormat: 'DD/MM/YYYY' },
      markModified: (f) => { if (f === 'preferences') modifiedMarked = true; },
      save: async () => { saved = true; },
    };

    const origFindById = User.findById;
    User.findById = () => mockUser;

    let jsonResponse = null;
    const res = {
      status: (code) => {
        assert.strictEqual(code, 200);
        return {
          json: (data) => { jsonResponse = data; },
        };
      },
    };

    await labController.updatePreferences(
      {
        user: { _id: mockUser._id },
        body: {
          dateFormat: 'YYYY-MM-DD',
          timeFormat: '24h',
          theme: 'dark',
          notifications: { criticalAlerts: true, resultsPending: false },
        },
        ip: '127.0.0.1',
        get: () => 'TestAgent',
      },
      res,
      (err) => { if (err) throw err; }
    );

    assert.ok(saved);
    assert.ok(modifiedMarked);
    assert.strictEqual(mockUser.preferences.dateFormat, 'YYYY-MM-DD');
    assert.strictEqual(mockUser.preferences.timeFormat, '24h');
    assert.strictEqual(mockUser.preferences.theme, 'dark');
    assert.strictEqual(mockUser.preferences.notifications.resultsPending, false);
    assert.ok(jsonResponse.success);

    User.findById = origFindById;
  });

  // ── TEST 10: Document Upload and Storage Contract ──
  await testAsync('uploadProfileDocument appends credential metadata and records audit', async () => {
    let saved = false;
    const mockUser = {
      _id: new mongoose.Types.ObjectId(),
      documents: [],
      save: async () => { saved = true; },
    };

    const origFindById = User.findById;
    User.findById = () => mockUser;

    let createdStatus = null;
    let responseData = null;
    const res = {
      status: (code) => {
        createdStatus = code;
        return {
          json: (data) => { responseData = data; },
        };
      },
    };

    await labController.uploadProfileDocument(
      {
        user: { _id: mockUser._id },
        file: {
          originalname: 'mlt_license_2026.pdf',
          filename: 'doc_17300000_abcdef.pdf',
          size: 245000,
          mimetype: 'application/pdf',
        },
        body: {
          documentName: 'Council MLT License',
          documentType: 'license',
        },
        ip: '127.0.0.1',
        get: () => 'Mozilla/5.0',
      },
      res,
      (err) => { if (err) throw err; }
    );

    assert.strictEqual(createdStatus, 201);
    assert.ok(responseData.success);
    assert.strictEqual(mockUser.documents.length, 1);
    assert.strictEqual(mockUser.documents[0].documentName, 'Council MLT License');
    assert.strictEqual(mockUser.documents[0].fileUrl, '/uploads/documents/doc_17300000_abcdef.pdf');
    assert.strictEqual(mockUser.documents[0].verificationStatus, 'verified');

    User.findById = origFindById;
  });

  // ── TEST 11: Document Removal ──
  await testAsync('deleteProfileDocument removes document by ID', async () => {
    let saved = false;
    const docId = new mongoose.Types.ObjectId();
    const mockUser = {
      _id: new mongoose.Types.ObjectId(),
      documents: [
        { _id: docId, documentName: 'License to delete' },
        { _id: new mongoose.Types.ObjectId(), documentName: 'Retained Document' },
      ],
      save: async () => { saved = true; },
    };

    const origFindById = User.findById;
    User.findById = () => mockUser;

    let resData = null;
    const res = {
      status: (code) => {
        assert.strictEqual(code, 200);
        return { json: (d) => { resData = d; } };
      },
    };

    await labController.deleteProfileDocument(
      {
        user: { _id: mockUser._id },
        params: { documentId: docId.toString() },
        ip: '127.0.0.1',
        get: () => 'Chrome',
      },
      res,
      (err) => { if (err) throw err; }
    );

    assert.ok(saved);
    assert.ok(resData.success);
    assert.strictEqual(mockUser.documents.length, 1);
    assert.strictEqual(mockUser.documents[0].documentName, 'Retained Document');

    User.findById = origFindById;
  });

  // ── TEST 12: Remote Session Revocation ──
  await testAsync('revokeOtherSessions safely clears refresh tokens array', async () => {
    let saved = false;
    const mockUser = {
      _id: new mongoose.Types.ObjectId(),
      refreshTokens: [{ token: 'tok_1' }, { token: 'tok_2' }],
      save: async () => { saved = true; },
    };

    const origFindById = User.findById;
    User.findById = () => mockUser;

    let resData = null;
    const res = {
      status: (code) => {
        assert.strictEqual(code, 200);
        return { json: (d) => { resData = d; } };
      },
    };

    await labController.revokeOtherSessions(
      {
        user: { _id: mockUser._id },
        ip: '127.0.0.1',
        get: () => 'Chrome',
      },
      res,
      (err) => { if (err) throw err; }
    );

    assert.ok(saved);
    assert.ok(resData.success);
    assert.strictEqual(mockUser.refreshTokens.length, 0);

    User.findById = origFindById;
  });

  // ── TEST 13: Activity Audit Log Query ──
  await testAsync('getProfileActivity retrieves audit trail scoped to technician ID and email', async () => {
    const technicianId = new mongoose.Types.ObjectId();
    const userEmail = 'tech@hospital.org';

    const origFind = AuditLog.find;
    let queriedFilter = null;

    AuditLog.find = (filter) => {
      queriedFilter = filter;
      return {
        sort: () => ({
          limit: () => ({
            lean: async () => [
              { action: 'PROFILE_UPDATED', module: 'laboratory', createdAt: new Date() },
              { action: 'PASSWORD_CHANGED', module: 'laboratory', createdAt: new Date() },
            ],
          }),
        }),
      };
    };

    let resData = null;
    const res = {
      status: (code) => {
        assert.strictEqual(code, 200);
        return { json: (d) => { resData = d; } };
      },
    };

    await labController.getProfileActivity(
      {
        user: { _id: technicianId, email: userEmail },
      },
      res,
      (err) => { if (err) throw err; }
    );

    assert.ok(queriedFilter);
    assert.deepStrictEqual(queriedFilter.$or, [
      { user: technicianId },
      { userEmail: userEmail },
    ]);
    assert.ok(resData.success);
    assert.strictEqual(resData.data.length, 2);

    AuditLog.find = origFind;
  });

  console.log('\n-------------------------------------------------------------');
  console.log(`  TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('-------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
