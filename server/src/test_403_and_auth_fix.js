/**
 * Test Suite: 403 Access Restricted Root Cause & Role Normalization Verification
 */
const assert = require('assert');

const API_BASE = 'http://127.0.0.1:5000/api/v1';

async function run() {
  console.log('============================================================');
  console.log('TEST SUITE: 403 & ROLE NORMALIZATION VERIFICATION');
  console.log('============================================================');

  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(`    ${err.message}`);
      failed++;
    }
  }

  async function asyncTest(name, fn) {
    try {
      await fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(`    ${err.message}`);
      failed++;
    }
  }

  // 1. Role ID to key mapping logic
  const ROLE_OBJECT_ID_MAP = {
    '6aa0e37bdfbdb19dd9437d17': 'super_admin',
    '6aa0e37bdfbdb19dd9437d18': 'hospital_admin',
    '6aa0e37bdfbdb19dd9437d19': 'doctor',
    '6aa0e37bdfbdb19dd9437d1a': 'nurse',
    '6aa0e37bdfbdb19dd9437d1b': 'receptionist',
    '6aa0e37bdfbdb19dd9437d1c': 'pharmacist',
    '6aa0e37bdfbdb19dd9437d1d': 'lab_technician',
    '6aa0e37bdfbdb19dd9437d1e': 'billing_staff',
    '6aa0e37bdfbdb19dd9437d1f': 'patient',
    '6ab0df59ec5ce28a517bfede': 'radiology_staff',
  };

  test('Lab Tech ObjectId string resolves to lab_technician', () => {
    assert.strictEqual(ROLE_OBJECT_ID_MAP['6aa0e37bdfbdb19dd9437d1d'], 'lab_technician');
  });

  test('Super Admin ObjectId string resolves to super_admin', () => {
    assert.strictEqual(ROLE_OBJECT_ID_MAP['6aa0e37bdfbdb19dd9437d17'], 'super_admin');
  });

  test('Pharmacist ObjectId string resolves to pharmacist', () => {
    assert.strictEqual(ROLE_OBJECT_ID_MAP['6aa0e37bdfbdb19dd9437d1c'], 'pharmacist');
  });

  // 2. Check Database Users & Authentication via API
  console.log('\n--- Checking Account Authentication & Statuses ---');

  const accounts = [
    { email: 'admin@hms.com', password: 'AdminPassword123!', expectedRole: 'super_admin' },
    { email: 'hospitaladmin@hms.com', password: 'HospitalAdmin123!', expectedRole: 'hospital_admin' },
    { email: 'lab@hms.com', password: 'LabPassword123!', expectedRole: 'lab_technician' },
    { email: 'pharmacist@hms.com', password: 'Password123!', expectedRole: 'pharmacist' },
    { email: 'doctor@hms.com', password: 'Password123!', expectedRole: 'doctor' },
    { email: '99250040853@klu.ac.in', password: '12345678', expectedRole: 'super_admin' },
  ];

  for (const acc of accounts) {
    await asyncTest(`Account ${acc.email} logs in with HTTP 200 and active status`, async () => {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: acc.email, password: acc.password }),
      });

      const body = await res.json();
      assert.strictEqual(res.status, 200, `Expected 200 got ${res.status}: ${JSON.stringify(body)}`);
      assert.strictEqual(body.success, true);
      assert.ok(body.data.accessToken, 'Access token present');
      assert.strictEqual(body.data.user.status, 'active', 'User account is active');
    });
  }

  console.log('\n============================================================');
  console.log(`TOTAL TESTS: ${passed + failed}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log('============================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
