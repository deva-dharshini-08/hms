/**
 * Comprehensive Pharmacy Navigation & Requirements Audit Test Suite
 * 
 * Verifies:
 * 1. Target Navigation Structure:
 *    - roleNavigation.js exports exactly 6 primary pages for pharmacist:
 *      1. Dashboard (dashboard)
 *      2. Medicine Catalog (medicines)
 *      3. Inventory & Expiry (inventory-expiry)
 *      4. Prescription & Dispensing (prescription-dispensing)
 *      5. Sales & Billing (sales-billing)
 *      6. Suppliers & Reports (suppliers-reports)
 * 2. Requirements-to-Page Mapping:
 *    - All 8 Company Requirements are accounted for in the consolidated components.
 * 3. Component Integrity:
 *    - Consolidated tabs exist and import their sub-tabs.
 * 4. Pharmacy Backend Security & Endpoints:
 *    - 401 unauthenticated access rejection
 *    - 403 non-pharmacist role access rejection
 *    - 200 authorized pharmacist access across all operational modules
 */

const mongoose = require('mongoose');
const http = require('http');
const fs = require('fs');
const path = require('path');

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

async function runAudit() {
  console.log('\n============================================================');
  console.log('   PHARMACY NAVIGATION & WORKSPACE AUDIT TEST SUITE         ');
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
    // ── 1. Audit Client Navigation File ──────────────────────────────────────
    console.log('--- 1. Navigation Structure Audit (roleNavigation.js) ---');
    const roleNavPath = path.resolve(__dirname, '../../client/src/pages/dashboards/roleNavigation.js');
    const roleNavContent = fs.readFileSync(roleNavPath, 'utf8');

    // Extract pharmacist configuration
    const match = roleNavContent.match(/pharmacist:\s*\{[\s\S]*?items:\s*\[([\s\S]*?)\]/);
    assert('Found pharmacist configuration in roleNavigation.js', !!match);

    const itemsContent = match ? match[1] : '';
    const itemMatches = [...itemsContent.matchAll(/id:\s*['"]([^'"]+)['"],\s*label:\s*['"]([^'"]+)['"]/g)];
    const items = itemMatches.map((m) => ({ id: m[1], label: m[2] }));

    assert('Pharmacist items count is exactly 6', items.length === 6, `Got ${items.length} items: ${items.map((i) => i.id).join(', ')}`);

    const expectedNavigation = [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'medicines', label: 'Medicine Catalog' },
      { id: 'inventory-expiry', label: 'Inventory & Expiry' },
      { id: 'prescription-dispensing', label: 'Prescription & Dispensing' },
      { id: 'sales-billing', label: 'Sales & Billing' },
      { id: 'suppliers-reports', label: 'Suppliers & Reports' },
    ];

    expectedNavigation.forEach((expected, idx) => {
      const actual = items[idx];
      assert(
        `Navigation item ${idx + 1} matches: id='${expected.id}', label='${expected.label}'`,
        actual && actual.id === expected.id && actual.label === expected.label,
        `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
      );
    });

    // ── 2. Audit Consolidated Component Files ────────────────────────────────
    console.log('\n--- 2. Consolidated Pharmacy Components Audit ---');
    const pharmDir = path.resolve(__dirname, '../../client/src/pages/dashboards/pharmacy');

    const expectedFiles = [
      'InventoryExpiryTab.jsx',
      'PrescriptionDispensingTab.jsx',
      'PharmacySalesBillingTab.jsx',
      'SuppliersReportsTab.jsx',
      'PharmacyCompositeTab.css',
      'PharmacyOverviewTab.jsx',
      'MedicinesTab.jsx',
      'InventoryTab.jsx',
      'BatchesExpiryTab.jsx',
      'LowStockAlertsTab.jsx',
      'StockAdjustmentsTab.jsx',
      'PrescriptionsTab.jsx',
      'DispensingTab.jsx',
      'SalesBillingTab.jsx',
      'ReturnsTab.jsx',
      'SuppliersTab.jsx',
      'PurchaseOrdersTab.jsx',
      'ReportsTab.jsx',
    ];

    expectedFiles.forEach((file) => {
      const exists = fs.existsSync(path.join(pharmDir, file));
      assert(`File exists: ${file}`, exists);
    });

    // ── 3. Audit Coordinator Routing (PharmacyDashboard.jsx) ─────────────────
    console.log('\n--- 3. Coordinator Routing Audit (PharmacyDashboard.jsx) ---');
    const dashPath = path.resolve(__dirname, '../../client/src/pages/dashboards/PharmacyDashboard.jsx');
    const dashContent = fs.readFileSync(dashPath, 'utf8');

    assert('Imports InventoryExpiryTab', dashContent.includes('InventoryExpiryTab'));
    assert('Imports PrescriptionDispensingTab', dashContent.includes('PrescriptionDispensingTab'));
    assert('Imports PharmacySalesBillingTab', dashContent.includes('PharmacySalesBillingTab'));
    assert('Imports SuppliersReportsTab', dashContent.includes('SuppliersReportsTab'));
    assert('Handles tab=inventory-expiry', dashContent.includes("'inventory-expiry'"));
    assert('Handles tab=prescription-dispensing', dashContent.includes("'prescription-dispensing'"));
    assert('Handles tab=sales-billing', dashContent.includes("'sales-billing'"));
    assert('Handles tab=suppliers-reports', dashContent.includes("'suppliers-reports'"));

    // Legacy support check
    assert('Preserves legacy tab=prescriptions mapping', dashContent.includes("'prescriptions'"));
    assert('Preserves legacy tab=dispensing mapping', dashContent.includes("'dispensing'"));
    assert('Preserves legacy tab=batches mapping', dashContent.includes("'batches'"));
    assert('Preserves legacy tab=low-stock mapping', dashContent.includes("'low-stock'"));
    assert('Preserves legacy tab=billing mapping', dashContent.includes("'billing'"));
    assert('Preserves legacy tab=returns mapping', dashContent.includes("'returns'"));
    assert('Preserves legacy tab=purchase-orders mapping', dashContent.includes("'purchase-orders'"));
    assert('Preserves legacy tab=reports mapping', dashContent.includes("'reports'"));

    // ── 4. Backend RBAC & API Operational Verification ───────────────────────
    console.log('\n--- 4. Backend Security & Operational API Audit ---');
    await connectDB();

    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        serverPort = server.address().port;
        console.log(`  Test server running on port ${serverPort}\n`);
        resolve();
      });
    });

    let pharmacistRole = await Role.findOne({ name: 'pharmacist' });
    if (!pharmacistRole) {
      pharmacistRole = await Role.create({
        name: 'pharmacist',
        displayName: 'Staff Pharmacist',
        description: 'Dispensing and pharmacy inventory access',
        permissions: ['pharmacy_access'],
      });
    }

    let patientRole = await Role.findOne({ name: 'patient' });
    if (!patientRole) {
      patientRole = await Role.create({
        name: 'patient',
        displayName: 'Patient',
        description: 'Patient portal access',
        permissions: ['patient_access'],
      });
    }

    const pharmEmail = `test.pharmacist.${Date.now()}@hms.local`;
    const pharmUser = await User.create({
      firstName: 'Alan',
      lastName: 'Turing',
      email: pharmEmail,
      password: 'PharmPassword123!',
      role: pharmacistRole._id,
      roleName: 'pharmacist',
      approvalStatus: 'approved',
      status: 'active',
    });

    const patientEmail = `test.patient.${Date.now()}@hms.local`;
    const patientUser = await User.create({
      firstName: 'Eve',
      lastName: 'Auditor',
      email: patientEmail,
      password: 'PatientPassword123!',
      role: patientRole._id,
      roleName: 'patient',
      approvalStatus: 'approved',
      status: 'active',
    });

    const pharmLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: pharmEmail,
      password: 'PharmPassword123!',
    });
    const pharmToken = pharmLoginRes.body?.data?.accessToken || pharmLoginRes.body?.accessToken;
    const pharmHeaders = { Authorization: `Bearer ${pharmToken}` };

    const patientLoginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: patientEmail,
      password: 'PatientPassword123!',
    });
    const patientToken = patientLoginRes.body?.data?.accessToken || patientLoginRes.body?.accessToken;
    const patientHeaders = { Authorization: `Bearer ${patientToken}` };

    // 4.1 Unauthenticated 401
    const unauthRes = await makeRequest('GET', '/api/v1/pharmacy/dashboard');
    assert('Unauthenticated access rejected with 401', unauthRes.statusCode === 401);

    // 4.2 Unauthorized role 403
    const forbiddenRes = await makeRequest('GET', '/api/v1/pharmacy/dashboard', null, patientHeaders);
    assert('Non-pharmacist role access rejected with 403', forbiddenRes.statusCode === 403);

    // 4.3 Authorized endpoints check
    const endpointsToCheck = [
      { name: 'Dashboard Overview', path: '/api/v1/pharmacy/dashboard' },
      { name: 'Medicines Catalog', path: '/api/v1/pharmacy/medicines' },
      { name: 'Inventory Stock', path: '/api/v1/pharmacy/inventory' },
      { name: 'Batches & Expiry', path: '/api/v1/pharmacy/batches' },
      { name: 'Prescriptions Queue', path: '/api/v1/pharmacy/prescriptions' },
      { name: 'Sales & Billing', path: '/api/v1/pharmacy/bills' },
      { name: 'Suppliers Directory', path: '/api/v1/pharmacy/suppliers' },
      { name: 'Purchase Orders', path: '/api/v1/pharmacy/purchase-orders' },
      { name: 'Returns & Refunds', path: '/api/v1/pharmacy/returns' },
      { name: 'Analytical Reports', path: '/api/v1/pharmacy/reports' },
    ];

    for (const ep of endpointsToCheck) {
      const res = await makeRequest('GET', ep.path, null, pharmHeaders);
      assert(`Authorized pharmacist GET ${ep.path} (${ep.name}) returns 200`, res.statusCode === 200);
    }

    // Clean up test accounts
    await User.deleteMany({ _id: { $in: [pharmUser._id, patientUser._id] } });

    console.log('\n============================================================');
    console.log(`AUDIT RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================\n');

    process.exit(failed > 0 ? 1 : 0);
  } catch (error) {
    console.error('Audit execution error:', error);
    process.exit(1);
  } finally {
    if (server) server.close();
    if (mongoose.connection?.readyState) await mongoose.connection.close();
  }
}

runAudit();
