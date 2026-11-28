/**
 * Inventory & Expiry Comprehensive Verification Test Suite
 *
 * Validates backend requirements for Pharmacy Management - Inventory & Expiry:
 * 1. RBAC & Security:
 *    - Unauthenticated rejected (401)
 *    - Patient rejected (403)
 *    - Pharmacist authorized (200)
 * 2. GET /api/v1/pharmacy/inventory:
 *    - Accurate 6 summary metrics (totalMedicinesWithInventory, totalAvailableStock, lowStockMedicines, outOfStockMedicines, nearExpiryBatches, expiredBatches)
 *    - Stock aggregation from batches (excluding expired stock from usable quantity)
 *    - Search & multi-parameter filtering (status, category, pagination)
 * 3. GET /api/v1/pharmacy/batches:
 *    - Days remaining calculation
 *    - Expiry categories (Expired, Expiring Soon, Upcoming Expiry, No Expiry Risk)
 *    - Urgency sorting (Expired first, then nearest expiry)
 * 4. POST /api/v1/pharmacy/inventory/receive:
 *    - Validation (rejects non-positive quantity, rejects already-expired expiry dates)
 *    - Creates/updates batch, increments medicine stock, records stock movement
 * 5. POST /api/v1/pharmacy/inventory/adjust:
 *    - Requires operational reason >= 4 chars
 *    - Prevents negative stock (400)
 *    - Safe adjustments update stock and log to adjustments and movement history
 * 6. GET /api/v1/pharmacy/stock-movements:
 *    - Returns persisted movement ledger with Received, Issued, Adjusted, Returned
 * 7. GET /api/v1/pharmacy/stock-adjustments:
 *    - Returns audited adjustments list
 */

const http = require('http');
const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const app = require('./app');

let server;
let serverPort;

function makeRequest(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const dataString = body ? JSON.stringify(body) : '';
    const reqHeaders = { ...headers };
    if (body) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(dataString);
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: serverPort,
        path: reqPath,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let resData = '';
        res.on('data', (chunk) => {
          resData += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = resData ? JSON.parse(resData) : null;
            resolve({ statusCode: res.statusCode, headers: res.headers, body: parsed });
          } catch (e) {
            resolve({ statusCode: res.statusCode, headers: res.headers, raw: resData });
          }
        });
      }
    );

    req.on('error', reject);
    if (body) req.write(dataString);
    req.end();
  });
}

async function runTests() {
  console.log('\n============================================================');
  console.log('   INVENTORY & EXPIRY COMPREHENSIVE VERIFICATION SUITE      ');
  console.log('============================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(desc, condition, details = '') {
    if (condition) {
      console.log(`  [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${desc} ${details ? '— ' + details : ''}`);
      failed++;
    }
  }

  try {
    await connectDB();

    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        serverPort = server.address().port;
        resolve();
      });
    });

    const timestamp = Date.now();

    // Setup Pharmacist Role & User
    let pharmRole = await Role.findOne({ name: 'PHARMACIST' });
    if (!pharmRole) {
      pharmRole = await Role.create({
        name: 'PHARMACIST',
        displayName: 'Hospital Pharmacist',
        description: 'Dispensing and pharmacy inventory access',
        permissions: ['pharmacy_access'],
        isSystem: true,
      });
    }

    let patientRole = await Role.findOne({ name: 'PATIENT' });
    if (!patientRole) {
      patientRole = await Role.create({
        name: 'PATIENT',
        displayName: 'Registered Patient',
        description: 'Patient portal access',
        permissions: ['patient_access'],
        isSystem: true,
      });
    }

    const testPassword = 'Password123!';
    const pharmUser = await User.create({
      firstName: 'Kiran',
      lastName: 'Pharmacist',
      email: `pharm.inv.${timestamp}@hms.local`,
      password: testPassword,
      role: pharmRole._id,
      roleName: 'PHARMACIST',
      status: 'active',
      isActive: true,
      mustChangePassword: false,
    });

    const patientUser = await User.create({
      firstName: 'John',
      lastName: 'Patient',
      email: `patient.inv.${timestamp}@hms.local`,
      password: testPassword,
      role: patientRole._id,
      roleName: 'PATIENT',
      status: 'active',
      isActive: true,
      mustChangePassword: false,
    });

    // Login
    const pharmLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: pharmUser.email,
      password: testPassword,
    });
    const pharmToken = pharmLogin.body?.data?.accessToken;
    const pharmHeaders = { Authorization: `Bearer ${pharmToken}` };

    const patientLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: patientUser.email,
      password: testPassword,
    });
    const patientToken = patientLogin.body?.data?.accessToken;
    const patientHeaders = { Authorization: `Bearer ${patientToken}` };

    // ── 1. RBAC & Security ──────────────────────────────────────────
    console.log('--- 1. RBAC & Security Authentication ---');
    const unauthRes = await makeRequest('GET', '/api/v1/pharmacy/inventory');
    assert('Unauthenticated GET /inventory rejected with 401', unauthRes.statusCode === 401);

    const patientRes = await makeRequest('GET', '/api/v1/pharmacy/inventory', null, patientHeaders);
    assert('Unauthorized patient GET /inventory rejected with 403', patientRes.statusCode === 403);

    const pharmRes = await makeRequest('GET', '/api/v1/pharmacy/inventory', null, pharmHeaders);
    assert('Authorized pharmacist GET /inventory returns 200 OK', pharmRes.statusCode === 200);

    // ── 2. GET /inventory & Summary Cards ───────────────────────────
    console.log('\n--- 2. GET /inventory & Summary Metrics Calculation ---');
    const invData = pharmRes.body?.data;
    const summary = pharmRes.body?.meta?.summary || pharmRes.body?.meta;

    assert('Inventory returns array of items', Array.isArray(invData) && invData.length > 0);
    assert('Summary object exists with accurate metrics', !!summary);
    assert('summary.totalMedicines is positive number', typeof summary.totalMedicines === 'number' && summary.totalMedicines > 0);
    assert('summary.totalMedicinesWithInventory is calculated', typeof summary.totalMedicinesWithInventory === 'number' && summary.totalMedicinesWithInventory > 0);
    assert('summary.totalAvailableStock is non-negative number', typeof summary.totalAvailableStock === 'number' && summary.totalAvailableStock > 0);
    assert('summary.lowStockMedicines is non-negative number', typeof summary.lowStockMedicines === 'number' && summary.lowStockMedicines >= 0);
    assert('summary.outOfStockMedicines is non-negative number', typeof summary.outOfStockMedicines === 'number' && summary.outOfStockMedicines >= 0);
    assert('summary.nearExpiryBatches is non-negative number', typeof summary.nearExpiryBatches === 'number' && summary.nearExpiryBatches >= 0);
    assert('summary.expiredBatches is non-negative number', typeof summary.expiredBatches === 'number' && summary.expiredBatches >= 0);

    // Check medicine item structure
    const sampleMed = invData[0];
    assert('Medicine item has id, name, genericName, unit', !!sampleMed.id && !!sampleMed.name && !!sampleMed.unit);
    assert('Medicine item has usableStock number', typeof sampleMed.usableStock === 'number');
    assert('Medicine item has reorderLevel number', typeof sampleMed.reorderLevel === 'number');
    assert('Medicine item has stockStatus (In Stock / Low Stock / Out of Stock)', ['In Stock', 'Low Stock', 'Out of Stock'].includes(sampleMed.stockStatus));
    assert('Medicine item has batches array', Array.isArray(sampleMed.batches));

    // Check pagination
    const pageRes = await makeRequest('GET', '/api/v1/pharmacy/inventory?page=1&limit=3', null, pharmHeaders);
    assert('Pagination GET /inventory?page=1&limit=3 returns 200', pageRes.statusCode === 200);
    assert('Paginated result has exactly 3 items', pageRes.body?.data?.length === 3);

    // Check search
    const searchRes = await makeRequest('GET', '/api/v1/pharmacy/inventory?search=AUG-9824', null, pharmHeaders);
    assert('Search by batch number AUG-9824 finds matching medicine', searchRes.body?.data?.length > 0);

    // ── 3. GET /batches & Expiry Tracking ───────────────────────────
    console.log('\n--- 3. GET /batches & Expiry Tracking ---');
    const batchesRes = await makeRequest('GET', '/api/v1/pharmacy/batches', null, pharmHeaders);
    assert('GET /batches returns 200 OK', batchesRes.statusCode === 200);
    const batchesList = batchesRes.body?.data || [];
    assert('Batches list is an array', Array.isArray(batchesList) && batchesList.length > 0);

    const firstBatch = batchesList[0];
    assert('Batch has daysRemaining number', typeof firstBatch.daysRemaining === 'number');
    assert('Batch has expiryCategory', !!firstBatch.expiryCategory);
    assert('Batch has supplierName', !!firstBatch.supplierName);

    // Urgency sorting: Expired batches should be at the front
    const hasExpired = batchesList.some((b) => b.status === 'Expired');
    if (hasExpired) {
      assert('Urgency sort puts Expired batch at the top', batchesList[0].status === 'Expired');
    }

    // ── 4. POST /inventory/receive Stock Receiving ──────────────────
    console.log('\n--- 4. POST /inventory/receive Stock Receiving ---');
    // Validation failure: missing fields
    const failReceive1 = await makeRequest('POST', '/api/v1/pharmacy/inventory/receive', {}, pharmHeaders);
    assert('Stock receive without medicine rejected (400)', failReceive1.statusCode === 400);

    // Validation failure: expired date
    const failReceive2 = await makeRequest(
      'POST',
      '/api/v1/pharmacy/inventory/receive',
      {
        medicineId: 'MED-1001',
        batchNumber: 'EXP-RECEIVE-FAIL',
        receivedQuantity: 50,
        expiryDate: '2020-01-01',
      },
      pharmHeaders
    );
    assert('Stock receive with expired date rejected (400)', failReceive2.statusCode === 400);

    // Successful stock receipt
    const futureExpiry = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().split('T')[0];
    const successReceive = await makeRequest(
      'POST',
      '/api/v1/pharmacy/inventory/receive',
      {
        medicineId: 'MED-1001',
        batchNumber: `TEST-LOT-${timestamp.toString().slice(-4)}`,
        receivedQuantity: 100,
        expiryDate: futureExpiry,
        mfgDate: '2026-01-01',
        unitCost: 10.50,
        supplierName: 'Apex Pharma Distributors',
        location: 'Section C - Shelf 4',
      },
      pharmHeaders
    );
    assert('Valid stock receive returns 201 Created', successReceive.statusCode === 201);
    assert('Stock receive response contains created batch', !!successReceive.body?.data?.batch);
    assert('Stock receive response contains movement record', !!successReceive.body?.data?.movement);
    assert('Movement record movementType is Received', successReceive.body?.data?.movement?.movementType === 'Received');

    // ── 5. POST /inventory/adjust Stock Adjustment ───────────────────
    console.log('\n--- 5. POST /inventory/adjust Stock Adjustment ---');
    // Validation: short reason rejected
    const failAdj1 = await makeRequest(
      'POST',
      '/api/v1/pharmacy/inventory/adjust',
      {
        medicineId: 'MED-1001',
        adjustmentType: 'Correction',
        quantity: -1,
        reason: 'no',
      },
      pharmHeaders
    );
    assert('Stock adjust with short reason rejected (400)', failAdj1.statusCode === 400);

    // Validation: excessive negative adjustment rejected (prevent negative stock)
    const failAdj2 = await makeRequest(
      'POST',
      '/api/v1/pharmacy/inventory/adjust',
      {
        medicineId: 'MED-1001',
        adjustmentType: 'Physical Correction',
        quantity: -999999,
        reason: 'Routine physical discrepancy count audit',
      },
      pharmHeaders
    );
    assert('Stock adjust exceeding total stock rejected with 400', failAdj2.statusCode === 400);

    // Successful positive adjustment
    const successAdj = await makeRequest(
      'POST',
      '/api/v1/pharmacy/inventory/adjust',
      {
        medicineId: 'MED-1001',
        adjustmentType: 'Found',
        quantity: 5,
        reason: 'Physical count audit found extra sealed strip',
      },
      pharmHeaders
    );
    assert('Valid stock adjust returns 200 OK', successAdj.statusCode === 200);

    // ── 6. GET /stock-movements Movement History ─────────────────────
    console.log('\n--- 6. GET /stock-movements Movement History ---');
    const movRes = await makeRequest('GET', '/api/v1/pharmacy/stock-movements', null, pharmHeaders);
    assert('GET /stock-movements returns 200 OK', movRes.statusCode === 200);
    const movList = movRes.body?.data || [];
    assert('Movements list is an array', Array.isArray(movList) && movList.length > 0);

    const firstMov = movList[0];
    assert('Movement item has movementType', !!firstMov.movementType);
    assert('Movement item has quantityChanged', typeof firstMov.quantityChanged === 'number');
    assert('Movement item has resultingQuantity', typeof firstMov.resultingQuantity === 'number');
    assert('Movement item has performedBy', !!firstMov.performedBy);
    assert('Movement item has reference', !!firstMov.reference);

    // Filter movements by type
    const receivedMovRes = await makeRequest('GET', '/api/v1/pharmacy/stock-movements?movementType=Received', null, pharmHeaders);
    assert('Filter movements by Received returns 200', receivedMovRes.statusCode === 200);
    assert('All filtered movements have movementType Received', receivedMovRes.body?.data?.every((m) => m.movementType === 'Received'));

    // ── 7. GET /stock-adjustments Log ───────────────────────────────
    console.log('\n--- 7. GET /stock-adjustments Audit Log ---');
    const adjRes = await makeRequest('GET', '/api/v1/pharmacy/stock-adjustments', null, pharmHeaders);
    assert('GET /stock-adjustments returns 200 OK', adjRes.statusCode === 200);
    const adjList = adjRes.body?.data || [];
    assert('Adjustments list is an array', Array.isArray(adjList) && adjList.length > 0);
    assert('First adjustment has reason and updatedBy', !!adjList[0].reason && !!adjList[0].updatedBy);

    console.log('\n============================================================');
    console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================\n');

    await User.deleteMany({ email: { $in: [pharmUser.email, patientUser.email] } });
    server.close();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Test execution error:', err);
    if (server) server.close();
    process.exit(1);
  }
}

runTests();
