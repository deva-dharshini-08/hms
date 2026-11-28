/**
 * Pharmacy Suppliers & Reports Comprehensive Verification Suite
 * 
 * Verifies:
 * 1. RBAC & Security (401 for unauthenticated, 403 for unauthorized, 200 for pharmacist)
 * 2. Overview Dashboard (11 database KPI metrics, trends, comparison, top drugs)
 * 3. Supplier Directory (Search, filters, validation, duplicate prevention, details, editing, safe deactivation)
 * 4. Purchase Orders (Creation without stock increase, item calculations, inactive supplier protection)
 * 5. Goods Receiving (Partial receiving, stock mutation for accepted goods only, damaged/rejected tracking, over-receiving protection)
 * 6. Purchase Order Cancellation (Safe cancellation of pending PO, rejection on received PO)
 * 7. Purchase Reports (Supplier breakdown, medicine breakdown, damaged/rejected log)
 * 8. Inventory Reports (Stock by medicine, stock by batch, stock by supplier, movements summary, valuation)
 * 9. Supplier-Medicine Relationships (Matrix, purchase price tracking)
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const http = require('http');
const mongoose = require('mongoose');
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
            resolve({ status: res.statusCode, body: parsed });
          } catch (e) {
            resolve({ status: res.statusCode, raw: resData });
          }
        });
      }
    );

    req.on('error', reject);
    if (body) {
      req.write(dataString);
    }
    req.end();
  });
}

async function runSuppliersReportsTests() {
  console.log('============================================================');
  console.log('PHARMACY SUPPLIERS & REPORTS BACKEND VERIFICATION SUITE');
  console.log('============================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(desc, condition, details = '') {
    if (condition) {
      console.log(`  ✓ PASS: ${desc}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${desc} ${details ? `(${details})` : ''}`);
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

    // 1. Setup Test Users
    const pharmacistRole = await Role.findOne({ name: { $in: ['PHARMACIST', 'pharmacist'] } });
    const patientRole = await Role.findOne({ name: { $in: ['PATIENT', 'patient'] } });

    await User.deleteMany({ email: { $in: ['test.sup.pharm@hospital.com', 'test.sup.patient@hospital.com'] } });

    await User.create({
      firstName: 'Suppliers',
      lastName: 'Pharmacist',
      email: 'test.sup.pharm@hospital.com',
      password: 'Password123!',
      role: pharmacistRole ? pharmacistRole._id : null,
      isActive: true,
    });

    await User.create({
      firstName: 'Suppliers',
      lastName: 'Patient',
      email: 'test.sup.patient@hospital.com',
      password: 'Password123!',
      role: patientRole ? patientRole._id : null,
      isActive: true,
    });

    // Login pharmacist
    const pharmLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: 'test.sup.pharm@hospital.com',
      password: 'Password123!',
    });
    const pharmToken = pharmLogin.body?.data?.accessToken || pharmLogin.body?.accessToken;
    assert('Pharmacist authentication succeeded', !!pharmToken);

    // Login patient
    const patientLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: 'test.sup.patient@hospital.com',
      password: 'Password123!',
    });
    const patientToken = patientLogin.body?.data?.accessToken || patientLogin.body?.accessToken;
    assert('Patient authentication succeeded', !!patientToken);

    const authHeaders = { Authorization: `Bearer ${pharmToken}` };
    const patientHeaders = { Authorization: `Bearer ${patientToken}` };

    console.log('\n--- 1. RBAC & Security Authentication ---');
    const unauthRes = await makeRequest('GET', '/api/v1/pharmacy/suppliers');
    assert('Unauthenticated request is rejected with 401', unauthRes.status === 401);

    const patientRes = await makeRequest('GET', '/api/v1/pharmacy/suppliers', null, patientHeaders);
    assert('Patient role access to suppliers is rejected with 403', patientRes.status === 403);

    const authRes = await makeRequest('GET', '/api/v1/pharmacy/suppliers', null, authHeaders);
    assert('Pharmacist access to suppliers succeeds with 200', authRes.status === 200);

    console.log('\n--- 2. Suppliers Directory & Search ---');
    assert('Suppliers endpoint returns array of suppliers', Array.isArray(authRes.body?.data));
    assert('Suppliers store contains initial seed data', authRes.body?.data?.length > 0);

    const firstSup = authRes.body.data[0];
    assert('Supplier has companyName and id', !!(firstSup.companyName && firstSup.id));
    assert('Supplier has computed linkedPurchaseOrders count', firstSup.linkedPurchaseOrders !== undefined);
    assert('Supplier has computed totalPurchaseValue', firstSup.totalPurchaseValue !== undefined);

    // Search
    const searchRes = await makeRequest('GET', '/api/v1/pharmacy/suppliers?search=Apex', null, authHeaders);
    assert('Search suppliers by keyword returns 200', searchRes.status === 200);
    assert('Search returns matching suppliers', searchRes.body?.data?.every((s) => s.companyName.toLowerCase().includes('apex') || s.contactPerson?.toLowerCase().includes('apex')));

    // Filter by status
    const statusFilterRes = await makeRequest('GET', '/api/v1/pharmacy/suppliers?status=Active', null, authHeaders);
    assert('Status filter returns only Active suppliers', statusFilterRes.body?.data?.every((s) => s.status === 'Active'));

    console.log('\n--- 3. Add Supplier & Validation Guardrails ---');
    // Missing required fields
    const missingNameRes = await makeRequest('POST', '/api/v1/pharmacy/suppliers', {
      phone: '+1 555 987 6543',
      email: 'test@vendor.com',
    }, authHeaders);
    assert('Rejects supplier creation without companyName with 400', missingNameRes.status === 400);

    // Invalid email format
    const invalidEmailRes = await makeRequest('POST', '/api/v1/pharmacy/suppliers', {
      companyName: 'Nova Med Supplies',
      phone: '+1 555 987 6543',
      email: 'not-an-email',
    }, authHeaders);
    assert('Rejects supplier creation with invalid email format with 400', invalidEmailRes.status === 400);

    // Successful supplier creation
    const uniqueName = `Global Med Logistics ${Date.now()}`;
    const uniqueEmail = `orders@globalmed${Date.now()}.com`;
    const createSupRes = await makeRequest('POST', '/api/v1/pharmacy/suppliers', {
      companyName: uniqueName,
      contactPerson: 'Sarah Connor',
      phone: '+1 (555) 321-7654',
      email: uniqueEmail,
      address: '700 Health Ave, Boston, MA',
      city: 'Boston',
      state: 'MA',
      postalCode: '02115',
      taxId: `US-TAX-${Date.now().toString().slice(-6)}`,
      paymentTerms: 'Net 30',
      status: 'Active',
      notes: 'Preferred surgical & critical care supplier',
    }, authHeaders);
    assert('Creates valid supplier with 201 Created', createSupRes.status === 201);
    assert('Generated supplier has SUP- formatted ID', createSupRes.body?.data?.id?.startsWith('SUP-'));
    const newSupId = createSupRes.body?.data?.id;

    // Duplicate supplier prevention
    const dupRes = await makeRequest('POST', '/api/v1/pharmacy/suppliers', {
      companyName: uniqueName,
      phone: '+1 (555) 321-7654',
      email: uniqueEmail,
    }, authHeaders);
    assert('Prevents duplicate supplier creation with 400', dupRes.status === 400);

    console.log('\n--- 4. Supplier Details, Edit & Safe Deactivation ---');
    const supDetailRes = await makeRequest('GET', `/api/v1/pharmacy/suppliers/${newSupId}`, null, authHeaders);
    assert('GET /suppliers/:id returns 200', supDetailRes.status === 200);
    assert('Supplier detail matches created name', supDetailRes.body?.data?.companyName === uniqueName);
    assert('Supplier detail has purchaseOrders array', Array.isArray(supDetailRes.body?.data?.purchaseOrders));
    assert('Supplier detail has suppliedMedicines array', Array.isArray(supDetailRes.body?.data?.suppliedMedicines));

    // Update supplier
    const updateRes = await makeRequest('PUT', `/api/v1/pharmacy/suppliers/${newSupId}`, {
      contactPerson: 'Sarah J. Connor',
      paymentTerms: 'Net 45',
    }, authHeaders);
    assert('PUT /suppliers/:id updates supplier with 200', updateRes.status === 200);
    assert('Updated contact person matches', updateRes.body?.data?.contactPerson === 'Sarah J. Connor');

    // Deactivate supplier
    const deactRes = await makeRequest('PATCH', `/api/v1/pharmacy/suppliers/${newSupId}/status`, {
      status: 'Inactive',
    }, authHeaders);
    assert('PATCH /suppliers/:id/status toggles status to Inactive', deactRes.status === 200);
    assert('Supplier status is now Inactive', deactRes.body?.data?.status === 'Inactive');

    console.log('\n--- 5. Purchase Order Creation & Stock Isolation ---');
    // Attempting to create PO with Inactive supplier must be rejected
    const inactivePoRes = await makeRequest('POST', '/api/v1/pharmacy/purchase-orders', {
      supplierId: newSupId,
      supplierName: uniqueName,
      items: [
        { medicineId: 'MED-1001', medicineName: 'Amoxicillin & Clavulanate', quantity: 100, unitPrice: 10.0 },
      ],
    }, authHeaders);
    assert('Rejects PO creation with Inactive supplier with 400', inactivePoRes.status === 400);

    // Re-activate supplier
    await makeRequest('PATCH', `/api/v1/pharmacy/suppliers/${newSupId}/status`, { status: 'Active' }, authHeaders);

    // Check inventory BEFORE creating PO
    const invBefore = await makeRequest('GET', '/api/v1/pharmacy/inventory', null, authHeaders);
    const medBefore = invBefore.body?.data?.find((m) => m.id === 'MED-1001');
    const stockBefore = medBefore?.usableStock || medBefore?.totalStock || 0;

    // Create valid PO
    const createPoRes = await makeRequest('POST', '/api/v1/pharmacy/purchase-orders', {
      supplierId: newSupId,
      supplierName: uniqueName,
      expectedDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
      items: [
        { medicineId: 'MED-1001', medicineName: 'Amoxicillin & Clavulanate', quantity: 100, unitPrice: 12.0 },
        { medicineId: 'MED-1004', medicineName: 'Paracetamol 650mg', quantity: 200, unitPrice: 2.5 },
      ],
      discount: 50.0,
      notes: 'Monthly ward replenishment order',
    }, authHeaders);

    assert('Creates valid Purchase Order with 201 Created', createPoRes.status === 201);
    assert('Created PO has PO- formatted number', createPoRes.body?.data?.poNumber?.startsWith('PO-'));
    assert('Grand total is calculated on backend', createPoRes.body?.data?.grandTotal > 0);
    const createdPo = createPoRes.body?.data;

    // CRITICAL: Stock MUST NOT increase upon PO creation!
    const invAfterPo = await makeRequest('GET', '/api/v1/pharmacy/inventory', null, authHeaders);
    const medAfterPo = invAfterPo.body?.data?.find((m) => m.id === 'MED-1001');
    const stockAfterPo = medAfterPo?.usableStock || medAfterPo?.totalStock || 0;
    assert('Stock quantity is UNCHANGED after PO creation (no premature stock increase)', stockAfterPo === stockBefore);

    console.log('\n--- 6. Goods Receiving & Partial Delivery Integration ---');
    // Attempt receiving expired batch must be rejected
    const expiredReceiveRes = await makeRequest('POST', `/api/v1/pharmacy/purchase-orders/${createdPo.id}/receive`, {
      items: [
        {
          medicineId: 'MED-1001',
          medicineName: 'Amoxicillin & Clavulanate',
          batchNumber: 'AUG-EXP-TEST',
          expiryDate: '2024-01-01', // Expired!
          acceptedQuantity: 50,
          damagedQuantity: 0,
        },
      ],
    }, authHeaders);
    assert('Rejects receiving expired batch with 400', expiredReceiveRes.status === 400);

    // Partial Goods Receiving: 50 accepted units + 10 damaged units
    const testBatchNumber = `BAT-REC-${Date.now().toString().slice(-4)}`;
    const partialReceiveRes = await makeRequest('POST', `/api/v1/pharmacy/purchase-orders/${createdPo.id}/receive`, {
      receivedDate: new Date().toISOString().split('T')[0],
      invoiceNumber: 'INV-SUP-9901',
      items: [
        {
          medicineId: 'MED-1001',
          medicineName: 'Amoxicillin & Clavulanate',
          batchNumber: testBatchNumber,
          mfgDate: new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0],
          expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
          acceptedQuantity: 50,
          damagedQuantity: 10,
          damageReason: 'Water damage during transit',
          unitCost: 12.0,
        },
      ],
      notes: 'First consignment delivery arrived',
    }, authHeaders);

    assert('POST /purchase-orders/:id/receive returns 200', partialReceiveRes.status === 200);
    assert('PO status updated to Partially Received', partialReceiveRes.body?.data?.purchaseOrder?.status === 'Partially Received');

    // Verify Stock Mutation: ONLY accepted goods (50) increase inventory, NOT damaged (10)!
    const invAfterReceive = await makeRequest('GET', '/api/v1/pharmacy/inventory', null, authHeaders);
    const medAfterReceive = invAfterReceive.body?.data?.find((m) => m.id === 'MED-1001');
    const stockAfterReceive = medAfterReceive?.usableStock || medAfterReceive?.totalStock || 0;
    assert('Usable stock increased exactly by accepted quantity (+50) and excludes damaged items', stockAfterReceive === stockBefore + 50);

    // Over-receiving beyond pending quantity must be rejected
    const overReceiveRes = await makeRequest('POST', `/api/v1/pharmacy/purchase-orders/${createdPo.id}/receive`, {
      items: [
        {
          medicineId: 'MED-1001',
          medicineName: 'Amoxicillin & Clavulanate',
          batchNumber: testBatchNumber,
          expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
          acceptedQuantity: 9999, // Exceeds remaining pending quantity!
          damagedQuantity: 0,
        },
      ],
    }, authHeaders);
    assert('Rejects over-receiving beyond pending quantity with 400', overReceiveRes.status === 400);

    // Complete remaining delivery
    const completeReceiveRes = await makeRequest('POST', `/api/v1/pharmacy/purchase-orders/${createdPo.id}/receive`, {
      items: [
        {
          medicineId: 'MED-1001',
          medicineName: 'Amoxicillin & Clavulanate',
          batchNumber: testBatchNumber,
          expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
          acceptedQuantity: 40, // Fulfills remaining 40 units
          damagedQuantity: 0,
        },
        {
          medicineId: 'MED-1004',
          medicineName: 'Paracetamol 650mg',
          batchNumber: `PARA-${Date.now().toString().slice(-4)}`,
          expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
          acceptedQuantity: 200, // Fulfills all 200 units
          damagedQuantity: 0,
        },
      ],
    }, authHeaders);
    assert('Completes remaining order delivery with 200', completeReceiveRes.status === 200);
    assert('PO status transitions to Received upon full fulfillment', completeReceiveRes.body?.data?.purchaseOrder?.status === 'Received');

    // Attempting to cancel a received PO must be rejected
    const cancelReceivedPoRes = await makeRequest('PATCH', `/api/v1/pharmacy/purchase-orders/${createdPo.id}/cancel`, {
      reason: 'Attempt cancel received order',
    }, authHeaders);
    assert('Rejects cancellation of received PO with 400', cancelReceivedPoRes.status === 400);

    console.log('\n--- 7. Purchase Order Cancellation (Pending Orders) ---');
    const draftPoRes = await makeRequest('POST', '/api/v1/pharmacy/purchase-orders', {
      supplierId: newSupId,
      supplierName: uniqueName,
      items: [
        { medicineId: 'MED-1004', medicineName: 'Paracetamol 650mg', quantity: 20, unitPrice: 2.0 },
      ],
    }, authHeaders);
    const draftPo = draftPoRes.body?.data;
    const cancelRes = await makeRequest('PATCH', `/api/v1/pharmacy/purchase-orders/${draftPo.id}/cancel`, {
      reason: 'Duplicate order entered in error',
    }, authHeaders);
    assert('Cancels unfulfilled PO with 200', cancelRes.status === 200);
    assert('PO status updated to Cancelled', cancelRes.body?.data?.status === 'Cancelled');

    console.log('\n--- 8. Overview Dashboard Analytics ---');
    const overviewRes = await makeRequest('GET', '/api/v1/pharmacy/suppliers-reports/overview?range=month', null, authHeaders);
    assert('GET /suppliers-reports/overview returns 200', overviewRes.status === 200);
    const ov = overviewRes.body?.data;
    assert('Overview contains totalActiveSuppliers', ov.summary?.totalActiveSuppliers > 0);
    assert('Overview contains totalSuppliers', ov.summary?.totalSuppliers > 0);
    assert('Overview contains totalPurchaseValue', ov.summary?.totalPurchaseValue >= 0);
    assert('Overview contains totalPharmacySales', ov.summary?.totalPharmacySales >= 0);
    assert('Overview contains currentInventoryValue', ov.summary?.currentInventoryValue > 0);
    assert('Overview contains lowStockMedicines', ov.summary?.lowStockMedicines >= 0);
    assert('Overview contains expiringBatches', ov.summary?.expiringBatches >= 0);
    assert('Overview has dailyPurchasesTrend array', Array.isArray(ov.dailyPurchasesTrend));
    assert('Overview has dailySalesTrend array', Array.isArray(ov.dailySalesTrend));
    assert('Overview has topSellingMedicines array', Array.isArray(ov.topSellingMedicines));
    assert('Overview has frequentlyPurchasedMedicines array', Array.isArray(ov.frequentlyPurchasedMedicines));
    assert('Overview has paymentBreakdown', ov.paymentBreakdown?.cash !== undefined);
    assert('Overview has movementSummary', ov.movementSummary?.received >= 0);

    console.log('\n--- 9. Purchase Reports Intelligence ---');
    const poReportRes = await makeRequest('GET', '/api/v1/pharmacy/suppliers-reports/purchase-reports', null, authHeaders);
    assert('GET /suppliers-reports/purchase-reports returns 200', poReportRes.status === 200);
    const poRep = poReportRes.body?.data;
    assert('Purchase reports has totalOrderedValue', poRep.summary?.totalOrderedValue > 0);
    assert('Purchase reports has totalReceivedValue', poRep.summary?.totalReceivedValue > 0);
    assert('Purchase reports has supplierBreakdown array', Array.isArray(poRep.supplierBreakdown));
    assert('Purchase reports has medicineBreakdown array', Array.isArray(poRep.medicineBreakdown));
    assert('Purchase reports has damagedRejectedLog array', Array.isArray(poRep.damagedRejectedLog));
    assert('Damaged items logged with reason', poRep.damagedRejectedLog.some((d) => d.damageReason.includes('Water damage')));

    console.log('\n--- 10. Inventory Reports Intelligence ---');
    const invReportRes = await makeRequest('GET', '/api/v1/pharmacy/suppliers-reports/inventory-reports', null, authHeaders);
    assert('GET /suppliers-reports/inventory-reports returns 200', invReportRes.status === 200);
    const invRep = invReportRes.body?.data;
    assert('Inventory reports has totalAvailableStock', invRep.summary?.totalAvailableStock > 0);
    assert('Inventory reports has totalInventoryValue', invRep.summary?.totalInventoryValue > 0);
    assert('Inventory reports has medicineStock table', Array.isArray(invRep.medicineStock));
    assert('Inventory reports has batchStock table', Array.isArray(invRep.batchStock));
    assert('Inventory reports has supplierHoldings table', Array.isArray(invRep.supplierHoldings));
    assert('Inventory reports has movementsSummary', invRep.movementsSummary?.receivedMovements > 0);

    console.log('\n--- 11. Supplier-Medicine Relationships ---');
    const supMedRes = await makeRequest('GET', '/api/v1/pharmacy/suppliers-reports/supplier-medicines', null, authHeaders);
    assert('GET /suppliers-reports/supplier-medicines returns 200', supMedRes.status === 200);
    assert('Returns supplier-medicine matrix', Array.isArray(supMedRes.body?.data));
    const matrixEntry = supMedRes.body?.data?.find((s) => s.supplierId === 'SUP-01');
    assert('Supplier matrix maps supplied drugs with purchase history', !!(matrixEntry && matrixEntry.medicines.length > 0));

    console.log('\n============================================================');
    console.log(`TOTAL TESTS: ${passed + failed}`);
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log('============================================================');

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution exception:', err);
    process.exit(1);
  } finally {
    if (server) server.close();
    await mongoose.disconnect();
  }
}

runSuppliersReportsTests();
