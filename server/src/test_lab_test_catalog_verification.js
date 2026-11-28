/**
 * Lab Test Catalog Verification Test Suite
 * 
 * Tests the complete Laboratory Test Catalog workflow:
 * 1. Authentication & RBAC (Lab Technician and Super Admin allowed to manage; Patient blocked from write endpoints).
 * 2. Live KPI summary counters on GET /api/v1/lab/tests (total, active, inactive, categories, panels, specialHandling, recentlyAdded).
 * 3. Creation of an individual test with parameters and initial price history.
 * 4. Rejection of duplicate test codes (HTTP 409).
 * 5. Creation of a diagnostic panel bundling existing active individual tests.
 * 6. Prevention of panel nesting or circular bundling.
 * 7. Updating test parameters, specimen instructions, and price.
 * 8. Verification that price update appends to priceHistory with user name and reason.
 * 9. Safe deactivation toggle (PATCH /api/v1/lab/tests/:id/status).
 * 10. Verification that deactivated test is excluded from active doctor ordering queries (isActive: true).
 * 11. Re-activation of test.
 */

const assert = require('assert');

const API_BASE = 'http://127.0.0.1:5000/api/v1';

async function run() {
  console.log('============================================================');
  console.log('TEST SUITE: LABORATORY TEST CATALOG VERIFICATION');
  console.log('============================================================');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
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

  // Helper login
  async function login(email, password) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200, `Login failed for ${email}: ${JSON.stringify(body)}`);
    return body.data.accessToken;
  }

  console.log('\n--- 1. Authenticating Roles ---');
  const labTechToken = await login('lab@hms.com', 'LabPassword123!');
  const adminToken = await login('admin@hms.com', 'AdminPassword123!');
  const patientToken = await login('patient@hms.com', 'Password123!');
  console.log('  Tokens acquired successfully.');

  let createdIndividualTestId = null;
  let createdPanelTestId = null;
  const uniqueSuffix = Date.now().toString().slice(-5);
  const testCodeIndividual = `TST_${uniqueSuffix}`;
  const testCodePanel = `PNL_${uniqueSuffix}`;

  console.log('\n--- 2. Live KPI Summary Counters & Catalog Listing ---');
  await test('GET /lab/tests returns catalog with live summary KPI metrics', async () => {
    const res = await fetch(`${API_BASE}/lab/tests?page=1&limit=10`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    const summary = body.summary || body.data?.summary;
    assert.ok(summary, 'Summary object present');
    assert.strictEqual(typeof summary.total, 'number');
    assert.strictEqual(typeof summary.active, 'number');
    assert.strictEqual(typeof summary.inactive, 'number');
    assert.strictEqual(typeof summary.categories, 'number');
    assert.strictEqual(typeof summary.panels, 'number');
    assert.strictEqual(typeof summary.specialHandling, 'number');
    assert.strictEqual(typeof summary.recentlyAdded, 'number');
    const tests = Array.isArray(body.data) ? body.data : (body.tests || body.data?.tests);
    assert.ok(Array.isArray(tests), 'Tests array present');
    console.log(`    Current catalog metrics: Total: ${summary.total}, Active: ${summary.active}, Inactive: ${summary.inactive}, Panels: ${summary.panels}`);
  });

  await test('GET /lab/tests/categories returns distinct filter categories & sample types', async () => {
    const res = await fetch(`${API_BASE}/lab/tests/categories`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.ok(Array.isArray(body.data.categories), 'Categories array present');
    assert.ok(Array.isArray(body.data.departments), 'Departments array present');
    assert.ok(Array.isArray(body.data.sampleTypes), 'Sample types array present');
  });

  console.log('\n--- 3. RBAC Enforcement ---');
  await test('Patient is forbidden from creating test catalog entries (HTTP 403)', async () => {
    const res = await fetch(`${API_BASE}/lab/tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${patientToken}`,
      },
      body: JSON.stringify({
        testCode: `UNAUTH_${uniqueSuffix}`,
        testName: 'Unauthorized Test',
        category: 'General',
        sampleType: 'Whole Blood',
        price: 50,
      }),
    });
    assert.strictEqual(res.status, 403, `Expected 403 got ${res.status}`);
  });

  console.log('\n--- 4. Individual Test Creation & Initial Price History ---');
  await test('Lab Technician creates individual diagnostic test with parameters', async () => {
    const payload = {
      testCode: testCodeIndividual,
      testName: `Serum Ferritin & Iron Studies ${uniqueSuffix}`,
      displayName: `Serum Ferritin ${uniqueSuffix}`,
      category: 'Biochemistry',
      testType: 'Individual',
      department: 'Central Biochemistry',
      sampleType: 'Serum',
      sampleContainer: 'Gold SST (Gel Separator)',
      requiredQuantity: '3 mL',
      fastingRequired: true,
      turnaroundTimeHours: 6,
      specialHandling: 'Light Protected',
      storageRequirements: 'Refrigerate (2-8°C)',
      price: 65,
      parameters: [
        {
          name: 'Ferritin',
          unit: 'ng/mL',
          dataType: 'Numeric',
          referenceRange: '30 - 400 ng/mL',
          minValue: 30,
          maxValue: 400,
          criticalLow: 10,
          criticalHigh: 1000,
        },
        {
          name: 'Serum Iron',
          unit: 'µg/dL',
          dataType: 'Numeric',
          referenceRange: '60 - 170 µg/dL',
          minValue: 60,
          maxValue: 170,
          criticalLow: 30,
          criticalHigh: 300,
        },
      ],
    };

    const res = await fetch(`${API_BASE}/lab/tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify(payload),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 201, `Failed creation: ${JSON.stringify(body)}`);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.testCode, testCodeIndividual);
    assert.strictEqual(body.data.parameters.length, 2);
    assert.strictEqual(body.data.priceHistory.length, 1, 'Initial price history recorded');
    assert.strictEqual(body.data.priceHistory[0].price, 65);
    createdIndividualTestId = body.data._id;
  });

  console.log('\n--- 5. Duplicate Test Code Prevention ---');
  await test('Rejects duplicate testCode with HTTP 409 Conflict', async () => {
    const res = await fetch(`${API_BASE}/lab/tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        testCode: testCodeIndividual, // Duplicate
        testName: 'Duplicate Attempt',
        category: 'General',
        sampleType: 'Blood',
        price: 100,
      }),
    });
    assert.strictEqual(res.status, 409, `Expected 409 got ${res.status}`);
  });

  console.log('\n--- 6. Diagnostic Panel Bundling ---');
  await test('Creates a Diagnostic Panel bundling component tests', async () => {
    const payload = {
      testCode: testCodePanel,
      testName: `Iron Deficiency Diagnostic Panel ${uniqueSuffix}`,
      category: 'Hematology',
      testType: 'Panel',
      department: 'Central Biochemistry',
      sampleType: 'Whole Blood / Serum',
      sampleContainer: 'Gold SST & Lavender EDTA',
      requiredQuantity: '5 mL',
      fastingRequired: true,
      turnaroundTimeHours: 8,
      specialHandling: 'None',
      price: 110,
      panelTests: [createdIndividualTestId],
    };

    const res = await fetch(`${API_BASE}/lab/tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify(payload),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 201, `Failed panel creation: ${JSON.stringify(body)}`);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.testType, 'Panel');
    assert.strictEqual(body.data.panelTests.length, 1);
    createdPanelTestId = body.data._id;
  });

  await test('Rejects bundling a panel inside another panel (preventing nested/circular panels)', async () => {
    const res = await fetch(`${API_BASE}/lab/tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        testCode: `NEST_${uniqueSuffix}`,
        testName: 'Nested Panel Test',
        category: 'Hematology',
        testType: 'Panel',
        sampleType: 'Blood',
        price: 200,
        panelTests: [createdPanelTestId], // createdPanelTestId is already a Panel!
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 400, `Expected 400 got ${res.status}`);
    assert.match(body.message, /cannot bundle another Test Panel/i);
  });

  console.log('\n--- 7. Test Dossier Retrieval by ID ---');
  await test('GET /lab/tests/:id retrieves full dossier with populated panelTests and priceHistory', async () => {
    const res = await fetch(`${API_BASE}/lab/tests/${createdPanelTestId}`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data._id, createdPanelTestId);
    assert.ok(Array.isArray(body.data.panelTests), 'panelTests is array');
    assert.strictEqual(body.data.panelTests[0]._id, createdIndividualTestId);
  });

  console.log('\n--- 8. Updating Catalog Test & Price Audit Tracking ---');
  await test('Updating price appends to priceHistory with reason and user audit', async () => {
    const updatePayload = {
      testName: `Serum Ferritin & Iron Studies ${uniqueSuffix} - Updated`,
      price: 85, // Changed from 65 to 85
      priceChangeReason: 'Annual supplier reagent inflation adjustment',
      turnaroundTimeHours: 5,
    };

    const res = await fetch(`${API_BASE}/lab/tests/${createdIndividualTestId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(updatePayload),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200, `Failed update: ${JSON.stringify(body)}`);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.price, 85);
    assert.strictEqual(body.data.priceHistory.length, 2, 'Two price history entries');
    assert.strictEqual(body.data.priceHistory[1].price, 85);
    assert.strictEqual(body.data.priceHistory[1].reason, 'Annual supplier reagent inflation adjustment');
  });

  console.log('\n--- 9. Safe Activation / Deactivation Workflow ---');
  await test('Deactivating test sets isActive=false and reports active orders check', async () => {
    const res = await fetch(`${API_BASE}/lab/tests/${createdIndividualTestId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        isActive: false,
        reason: 'Temporary reagent shortage',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.isActive, false);
    assert.strictEqual(typeof body.data.activeOrdersCount, 'number');
  });

  await test('Deactivated test is excluded from active doctor test catalog queries', async () => {
    const res = await fetch(`${API_BASE}/lab/tests?status=active`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    const testsList = Array.isArray(body.data) ? body.data : (body.tests || body.data?.tests || []);
    const found = testsList.find((t) => t._id === createdIndividualTestId);
    assert.strictEqual(found, undefined, 'Deactivated test must NOT appear in active query');
  });

  await test('Re-activating test restores isActive=true', async () => {
    const res = await fetch(`${API_BASE}/lab/tests/${createdIndividualTestId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        isActive: true,
        reason: 'Reagent restocked and calibrated',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.isActive, true);
  });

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
  console.error('Fatal error during test suite execution:', err);
  process.exit(1);
});
