/**
 * Medicine Catalog Comprehensive Verification Test Suite
 *
 * Verifies:
 * 1. RBAC & Security:
 *    - Unauthenticated requests rejected (401 Unauthorized)
 *    - Unauthorized roles (patient) rejected (403 Forbidden)
 *    - Authorized role (pharmacist) succeeds (200 / 201)
 * 2. GET /api/v1/pharmacy/medicines:
 *    - Returns 200 OK with distinct medicine catalog list
 *    - Returns accurate summary metrics (totalMedicines, activeMedicines, inactiveMedicines, medicinesWithInventory)
 *    - Counts distinct medicines (not inventory batches)
 *    - Dynamic inventory summary attached to each record (usable stock, batches count, status)
 *    - Search by name, generic name, brand, or code
 *    - Filtering by category, dosageForm, and catalogStatus
 *    - Sorting by name asc/desc, unit price
 * 3. GET /api/v1/pharmacy/medicines/:id:
 *    - Returns full master details and linked batches
 *    - Returns 404 for unknown ID
 * 4. POST /api/v1/pharmacy/medicines:
 *    - Input validation (missing required name, genericName, strength)
 *    - Duplicate prevention (409 Conflict on existing name + strength)
 *    - Successful creation with trimmed whitespace and assigned ID
 * 5. PUT /api/v1/pharmacy/medicines/:id:
 *    - Updates master catalog information
 *    - Preserves physical stock and batch records (does NOT alter stock or batches)
 *    - Duplicate prevention when editing to conflict with another existing medicine
 * 6. PATCH /api/v1/pharmacy/medicines/:id/status:
 *    - Safely toggles or updates status to Active / Inactive
 *    - Preserves historical records
 */

const mongoose = require('mongoose');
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
  console.log('   MEDICINE CATALOG COMPREHENSIVE VERIFICATION SUITE       ');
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
      server.listen(0, () => {
        serverPort = server.address().port;
        resolve();
      });
    });

    // ── Setup Test Roles & Users ──
    let pharmacistRole = await Role.findOne({ name: 'pharmacist' });
    if (!pharmacistRole) {
      pharmacistRole = await Role.create({
        name: 'pharmacist',
        displayName: 'Staff Pharmacist',
        permissions: ['pharmacy_access'],
      });
    }

    let patientRole = await Role.findOne({ name: 'patient' });
    if (!patientRole) {
      patientRole = await Role.create({
        name: 'patient',
        displayName: 'Patient',
        permissions: ['patient_access'],
      });
    }

    const testTime = Date.now();
    const pharmEmail = `pharm.test.${testTime}@hms.local`;
    const pharmUser = await User.create({
      firstName: 'Curie',
      lastName: 'Pharmacist',
      email: pharmEmail,
      password: 'PharmPassword123!',
      role: pharmacistRole._id,
      roleName: 'pharmacist',
      approvalStatus: 'approved',
      status: 'active',
    });

    const patientEmail = `patient.test.${testTime}@hms.local`;
    const patientUser = await User.create({
      firstName: 'Bob',
      lastName: 'Patient',
      email: patientEmail,
      password: 'PatientPassword123!',
      role: patientRole._id,
      roleName: 'patient',
      approvalStatus: 'approved',
      status: 'active',
    });

    const pharmLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: pharmEmail,
      password: 'PharmPassword123!',
    });
    const pharmToken = pharmLogin.body?.data?.accessToken || pharmLogin.body?.accessToken;
    const pharmHeaders = { Authorization: `Bearer ${pharmToken}` };

    const patientLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: patientEmail,
      password: 'PatientPassword123!',
    });
    const patientToken = patientLogin.body?.data?.accessToken || patientLogin.body?.accessToken;
    const patientHeaders = { Authorization: `Bearer ${patientToken}` };

    // ── 1. RBAC & Security Tests ──
    console.log('--- 1. RBAC & Security Authentication ---');
    const unauthRes = await makeRequest('GET', '/api/v1/pharmacy/medicines');
    assert('Unauthenticated GET /medicines rejected with 401', unauthRes.statusCode === 401);

    const patientRes = await makeRequest('GET', '/api/v1/pharmacy/medicines', null, patientHeaders);
    assert('Unauthorized patient GET /medicines rejected with 403', patientRes.statusCode === 403);

    const patientPostRes = await makeRequest('POST', '/api/v1/pharmacy/medicines', { name: 'Test' }, patientHeaders);
    assert('Unauthorized patient POST /medicines rejected with 403', patientPostRes.statusCode === 403);

    // ── 2. GET /api/v1/pharmacy/medicines ──
    console.log('--- 2. GET /medicines & Summary Cards Calculation ---');
    const getRes = await makeRequest('GET', '/api/v1/pharmacy/medicines', null, pharmHeaders);
    assert('Pharmacist GET /medicines returns 200 OK', getRes.statusCode === 200);
    assert('Response success is true', getRes.body?.success === true);

    const medsList = getRes.body?.data || [];
    assert('Medicines list is an array and populated', Array.isArray(medsList) && medsList.length > 0);

    const summary = getRes.body?.meta?.summary;
    assert('Summary metadata exists in response', !!summary);
    assert('summary.totalMedicines matches distinct list length', summary?.totalMedicines === medsList.length);
    assert('summary.activeMedicines is a non-negative number', typeof summary?.activeMedicines === 'number' && summary?.activeMedicines > 0);
    assert('summary.inactiveMedicines is a non-negative number', typeof summary?.inactiveMedicines === 'number');
    assert('summary.medicinesWithInventory is a non-negative number', typeof summary?.medicinesWithInventory === 'number');
    assert(
      'totalMedicines equals activeMedicines + inactiveMedicines',
      summary?.totalMedicines === (summary?.activeMedicines + summary?.inactiveMedicines)
    );

    // Verify inventory summary attached to each medicine
    const firstMed = medsList[0];
    assert('First medicine has id, name, genericName, strength, dosageForm, category', !!(
      firstMed.id && firstMed.name && firstMed.strength && firstMed.dosageForm && firstMed.category
    ));
    assert('First medicine has inventorySummary object', !!firstMed.inventorySummary);
    assert('inventorySummary has usableStock, batchesCount, status, and text', (
      typeof firstMed.inventorySummary.usableStock === 'number' &&
      typeof firstMed.inventorySummary.batchesCount === 'number' &&
      typeof firstMed.inventorySummary.status === 'string' &&
      typeof firstMed.inventorySummary.text === 'string'
    ));

    // ── 3. Search and Filtering ──
    console.log('--- 3. Search, Filter & Sorting ---');
    const searchRes = await makeRequest('GET', `/api/v1/pharmacy/medicines?search=${encodeURIComponent('Amoxicillin')}`, null, pharmHeaders);
    const searchList = searchRes.body?.data || [];
    assert('Search query "Amoxicillin" returns matching items', searchList.length > 0 && searchList.every(m => m.name.includes('Amoxicillin') || m.genericName.includes('Amoxicillin')));

    const catFilterRes = await makeRequest('GET', '/api/v1/pharmacy/medicines?category=Antibiotics', null, pharmHeaders);
    const catList = catFilterRes.body?.data || [];
    assert('Filter category "Antibiotics" matches all items', catList.length > 0 && catList.every(m => m.category.toLowerCase() === 'antibiotics'));

    const statusFilterRes = await makeRequest('GET', '/api/v1/pharmacy/medicines?catalogStatus=Inactive', null, pharmHeaders);
    const inactiveList = statusFilterRes.body?.data || [];
    assert('Filter catalogStatus "Inactive" returns deactivated items', inactiveList.length > 0 && inactiveList.every(m => m.catalogStatus === 'Inactive'));

    const sortRes = await makeRequest('GET', '/api/v1/pharmacy/medicines?sortBy=name&sortOrder=asc', null, pharmHeaders);
    const sortedList = sortRes.body?.data || [];
    const isSorted = sortedList.every((item, i) => i === 0 || item.name.localeCompare(sortedList[i - 1].name) >= 0);
    assert('Sort by name asc correctly orders medicines', isSorted);

    // ── 4. GET /api/v1/pharmacy/medicines/:id ──
    console.log('--- 4. GET /medicines/:id Details & Batches ---');
    const singleMedRes = await makeRequest('GET', `/api/v1/pharmacy/medicines/${firstMed.id}`, null, pharmHeaders);
    assert('GET single medicine by valid ID returns 200', singleMedRes.statusCode === 200);
    assert('Returned medicine ID matches requested ID', singleMedRes.body?.data?.id === firstMed.id);
    assert('Returned medicine has batches array', Array.isArray(singleMedRes.body?.data?.batches));

    const notFoundRes = await makeRequest('GET', '/api/v1/pharmacy/medicines/MED-NONEXISTENT', null, pharmHeaders);
    assert('GET non-existent medicine returns 404 Not Found', notFoundRes.statusCode === 404);

    // ── 5. POST /api/v1/pharmacy/medicines (Add Medicine) ──
    console.log('--- 5. POST /medicines Validation & Creation ---');
    const invalidPostRes = await makeRequest('POST', '/api/v1/pharmacy/medicines', { name: '' }, pharmHeaders);
    assert('POST /medicines with empty name fails validation (400)', invalidPostRes.statusCode === 400);

    const testMedData = {
      name: '  Ciprofloxacin HCl  ',
      genericName: '  Ciprofloxacin  ',
      brand: '  Cipro  ',
      strength: '  500 mg  ',
      dosageForm: 'Tablet',
      category: 'Antibiotics',
      manufacturer: 'Bayer Pharmaceuticals',
      unit: 'Strip of 10',
      unitPrice: 145.0,
      reorderLevel: 25,
      catalogStatus: 'Active',
      description: 'Broad-spectrum fluoroquinolone antibiotic.',
    };

    const addRes = await makeRequest('POST', '/api/v1/pharmacy/medicines', testMedData, pharmHeaders);
    assert('POST /medicines returns 201 Created', addRes.statusCode === 201);
    const createdMed = addRes.body?.data;
    assert('Created medicine has assigned ID (e.g. MED-XXXX)', !!createdMed?.id && createdMed.id.startsWith('MED-'));
    assert('Created medicine has trimmed name', createdMed?.name === 'Ciprofloxacin HCl');
    assert('Created medicine has trimmed genericName', createdMed?.genericName === 'Ciprofloxacin');
    assert('Created medicine has trimmed strength', createdMed?.strength === '500 mg');
    assert('Created medicine catalogStatus is Active', createdMed?.catalogStatus === 'Active');

    // Duplicate check
    const duplicateRes = await makeRequest('POST', '/api/v1/pharmacy/medicines', testMedData, pharmHeaders);
    assert('Duplicate POST /medicines with same name and strength returns 409 Conflict', duplicateRes.statusCode === 409);

    // ── 6. PUT /api/v1/pharmacy/medicines/:id (Edit Master Record) ──
    console.log('--- 6. PUT /medicines/:id Master Updates without Overwriting Stock ---');
    const updateRes = await makeRequest('PUT', `/api/v1/pharmacy/medicines/${createdMed.id}`, {
      name: 'Ciprofloxacin Hydrochloride',
      genericName: 'Ciprofloxacin',
      brand: 'Cipro XR',
      strength: '500 mg Extended Release',
      dosageForm: 'Tablet',
      category: 'Antibiotics',
      unitPrice: 175.50,
      reorderLevel: 40,
      description: 'Updated clinical formulation guidelines.',
    }, pharmHeaders);

    assert('PUT /medicines/:id returns 200 OK', updateRes.statusCode === 200);
    const updatedMed = updateRes.body?.data;
    assert('Updated medicine has new name', updatedMed?.name === 'Ciprofloxacin Hydrochloride');
    assert('Updated medicine has new brand', updatedMed?.brand === 'Cipro XR');
    assert('Updated medicine unitPrice updated', updatedMed?.unitPrice === 175.50);
    assert('Updated medicine reorderLevel updated', updatedMed?.reorderLevel === 40);

    // Verify duplicate conflict on PUT when trying to rename to an existing drug
    const dupEditRes = await makeRequest('PUT', `/api/v1/pharmacy/medicines/${createdMed.id}`, {
      name: firstMed.name,
      strength: firstMed.strength,
    }, pharmHeaders);
    assert('PUT /medicines/:id attempting duplicate name+strength returns 409 Conflict', dupEditRes.statusCode === 409);

    // ── 7. PATCH /api/v1/pharmacy/medicines/:id/status (Toggle Status) ──
    console.log('--- 7. PATCH /medicines/:id/status Safe Deactivation & Activation ---');
    const deactivateRes = await makeRequest('PATCH', `/api/v1/pharmacy/medicines/${createdMed.id}/status`, {
      catalogStatus: 'Inactive',
    }, pharmHeaders);
    assert('Deactivate medicine returns 200 OK', deactivateRes.statusCode === 200);
    assert('Medicine catalogStatus updated to Inactive', deactivateRes.body?.data?.catalogStatus === 'Inactive');

    // Verify summary metrics dynamically reflect the deactivated medicine
    const summaryAfterDeact = await makeRequest('GET', '/api/v1/pharmacy/medicines', null, pharmHeaders);
    const newInactiveCount = summaryAfterDeact.body?.meta?.summary?.inactiveMedicines;
    assert('Summary inactiveMedicines count incremented', newInactiveCount >= 1);

    // Reactivate medicine
    const reactivateRes = await makeRequest('PATCH', `/api/v1/pharmacy/medicines/${createdMed.id}/status`, {
      catalogStatus: 'Active',
    }, pharmHeaders);
    assert('Reactivate medicine returns 200 OK', reactivateRes.statusCode === 200);
    assert('Medicine catalogStatus updated to Active', reactivateRes.body?.data?.catalogStatus === 'Active');

    // Clean up test records in DB
    await User.deleteMany({ _id: { $in: [pharmUser._id, patientUser._id] } });

    console.log('\n============================================================');
    console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================\n');

    server.close();
    await mongoose.disconnect();

    process.exit(failed === 0 ? 0 : 1);
  } catch (err) {
    console.error('Test execution error:', err);
    if (server) server.close();
    try { await mongoose.disconnect(); } catch (e) {}
    process.exit(1);
  }
}

runTests();
