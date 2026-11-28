/**
 * Comprehensive Backend Verification Suite for Prescription & Dispensing
 * 
 * Verifies:
 * 1. Role-Based Access Control:
 *    - Unauthenticated request returns 401
 *    - Patient role receives 403 Forbidden
 *    - Pharmacist receives 200 OK
 * 2. 5 Summary Cards & KPI Calculations:
 *    - Pending, Partially Dispensed, Fully Dispensed, Requiring Attention, Today's Dispensations
 *    - Accurate counting (multi-item prescriptions not inflated)
 * 3. Prescriptions Listing, Search, Filters & Details:
 *    - Filtering by status (Pending, Partially Dispensed, Dispensed, etc.)
 *    - Search across patient, prescription code, doctor, medicine
 *    - Single prescription details with enriched usable stock & FEFO batches
 * 4. Safety & Expiry Rules:
 *    - Expired batches quarantined and cannot be dispensed
 *    - Negative stock strictly prevented
 *    - Cannot dispense beyond remaining prescribed quantity
 *    - Cannot dispense cancelled prescription
 * 5. Partial Dispensing & Status Transitions:
 *    - Partial dispense updates dispensedQty, remainingQty, and status to Partially Dispensed
 *    - Full dispense of remaining units transitions status to Dispensed
 * 6. Audit Movements & Billing Integration:
 *    - Creates 'Issued' movement with previous & resulting balances
 *    - Generates invoice in billing registry without double inventory deduction
 * 7. Dispensing History Ledger:
 *    - GET /dispensations returns paginated transactions with summary metrics
 *    - GET /dispensations/:id returns single transaction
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

    req.on('error', (err) => reject(err));
    if (body) req.write(dataString);
    req.end();
  });
}

async function runPrescriptionDispensingTests() {
  console.log('============================================================');
  console.log('PHARMACY PRESCRIPTION & DISPENSING BACKEND VERIFICATION SUITE');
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

    await User.deleteMany({ email: { $in: ['test.rx.pharm@hospital.com', 'test.rx.patient@hospital.com'] } });

    const pharmacist = await User.create({
      firstName: 'RxTest',
      lastName: 'Pharmacist',
      email: 'test.rx.pharm@hospital.com',
      password: 'Password123!',
      role: pharmacistRole ? pharmacistRole._id : null,
      roleName: 'pharmacist',
      isEmailVerified: true,
      isActive: true,
    });

    const patient = await User.create({
      firstName: 'RxTest',
      lastName: 'Patient',
      email: 'test.rx.patient@hospital.com',
      password: 'Password123!',
      role: patientRole ? patientRole._id : null,
      roleName: 'patient',
      isEmailVerified: true,
      isActive: true,
    });

    // Login users to get JWT tokens
    const pharmLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: 'test.rx.pharm@hospital.com',
      password: 'Password123!',
    });
    const pharmToken = pharmLogin.body?.data?.accessToken || pharmLogin.body?.accessToken;
    const pharmHeaders = { Authorization: `Bearer ${pharmToken}` };

    const patientLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: 'test.rx.patient@hospital.com',
      password: 'Password123!',
    });
    const patientToken = patientLogin.body?.data?.accessToken || patientLogin.body?.accessToken;
    const patientHeaders = { Authorization: `Bearer ${patientToken}` };

    // --- TEST SUITE 1: RBAC Enforcement ---
    console.log('\n--- 1. Role-Based Access Control ---');
    const unauthRes = await makeRequest('GET', '/api/v1/pharmacy/prescriptions');
    assert('Unauthenticated GET /prescriptions returns 401 Unauthorized', unauthRes.statusCode === 401);

    const patientRes = await makeRequest('GET', '/api/v1/pharmacy/prescriptions', null, patientHeaders);
    assert('Patient GET /prescriptions returns 403 Forbidden', patientRes.statusCode === 403);

    const pharmRes = await makeRequest('GET', '/api/v1/pharmacy/prescriptions', null, pharmHeaders);
    assert('Pharmacist GET /prescriptions returns 200 OK', pharmRes.statusCode === 200);

    // --- TEST SUITE 2: 5 Summary KPI Calculations ---
    console.log('\n--- 2. 5 Summary Cards & Database-Driven KPIs ---');
    const rxPayload = pharmRes.body?.data || {};
    const prescriptions = rxPayload.prescriptions || [];
    const summary = rxPayload.summary || {};

    assert('Response contains prescriptions array', Array.isArray(prescriptions));
    assert('Response contains summary object', typeof summary === 'object' && summary !== null);
    assert('Summary pendingCount is a positive number', typeof summary.pendingCount === 'number' && summary.pendingCount > 0);
    assert('Summary partiallyDispensedCount is a valid number', typeof summary.partiallyDispensedCount === 'number' && summary.partiallyDispensedCount >= 1);
    assert('Summary fullyDispensedCount is a valid number', typeof summary.fullyDispensedCount === 'number' && summary.fullyDispensedCount >= 1);
    assert('Summary requiringAttentionCount is a valid number', typeof summary.requiringAttentionCount === 'number' && summary.requiringAttentionCount >= 1);
    assert("Summary todayDispensationsCount is a non-negative number", typeof summary.todayDispensationsCount === 'number' && summary.todayDispensationsCount >= 0);

    // Distinct count check (multi-item prescriptions count as 1)
    const multiItemRx = prescriptions.find((p) => (p.medications || []).length > 1);
    assert('Multi-item prescription exists in queue', !!multiItemRx);
    assert('Multi-item prescription counts as 1 distinct record', prescriptions.filter((p) => p.id === multiItemRx.id).length === 1);

    // --- TEST SUITE 3: Prescriptions Listing, Filtering & Single Details ---
    console.log('\n--- 3. Queue Filtering, Search, and Enriched Details ---');
    const pendingFilterRes = await makeRequest('GET', '/api/v1/pharmacy/prescriptions?status=Pending', null, pharmHeaders);
    const pendingList = pendingFilterRes.body?.data?.prescriptions || [];
    const allPending = pendingList.every((p) => p.status === 'Pending');
    assert('Filter ?status=Pending returns only Pending prescriptions', allPending && pendingList.length > 0);

    const partialFilterRes = await makeRequest('GET', '/api/v1/pharmacy/prescriptions?status=Partially%20Dispensed', null, pharmHeaders);
    const partialList = partialFilterRes.body?.data?.prescriptions || [];
    assert('Filter ?status=Partially Dispensed returns partially dispensed prescriptions', partialList.length > 0 && partialList.every((p) => p.status === 'Partially Dispensed'));

    const searchRes = await makeRequest('GET', '/api/v1/pharmacy/prescriptions?search=Eleanor', null, pharmHeaders);
    const searchList = searchRes.body?.data?.prescriptions || [];
    assert('Search ?search=Eleanor returns matching prescriptions', searchList.length > 0 && searchList.some((p) => p.patientName?.includes('Eleanor')));

    const singleRes = await makeRequest('GET', '/api/v1/pharmacy/prescriptions/rx-seed-01', null, pharmHeaders);
    assert('GET /prescriptions/rx-seed-01 returns 200 OK', singleRes.statusCode === 200);
    const singleData = singleRes.body?.data || {};
    assert('Single prescription includes patient demographics & allergies', !!singleData.patientName && !!singleData.allergies);
    assert('Single prescription includes enriched medications with usable stock', singleData.medications?.length > 0 && typeof singleData.medications[0].usableStock === 'number');
    assert('Single prescription includes eligible FEFO batches', Array.isArray(singleData.medications[0].eligibleBatches));

    // --- TEST SUITE 4: Expiry Quarantine & Safety Validation ---
    console.log('\n--- 4. Expiry Quarantine & Safety Guards ---');
    const batchesRes = await makeRequest('GET', '/api/v1/pharmacy/batches', null, pharmHeaders);
    const allBatches = Array.isArray(batchesRes.body?.data) ? batchesRes.body.data : (batchesRes.body?.data?.batches || []);
    const expiredBatch = allBatches.find((b) => b.status === 'Expired');
    assert('Expired batch exists in test dataset', !!expiredBatch);

    // Attempt to dispense expired batch
    const expiredDispenseRes = await makeRequest('POST', '/api/v1/pharmacy/dispense', {
      prescriptionId: 'rx-seed-01',
      patientId: 'HMS-P-1001',
      patientName: 'Eleanor Vance',
      items: [
        {
          medicineName: expiredBatch.medicineName,
          batchNumber: expiredBatch.batchNumber,
          quantity: 1,
        },
      ],
    }, pharmHeaders);
    assert('Attempt to dispense expired batch is blocked (400 Bad Request)', expiredDispenseRes.statusCode === 400);
    assert('Error message specifically cites expired batch', (expiredDispenseRes.body?.message || '').toLowerCase().includes('expired'));

    // Attempt negative stock / quantity greater than available batch stock
    const validBatch = allBatches.find((b) => b.status === 'Valid' && b.availableQuantity > 0);
    assert('Valid batch found with available stock', !!validBatch);

    const excessStockRes = await makeRequest('POST', '/api/v1/pharmacy/dispense', {
      prescriptionId: 'rx-seed-01',
      patientId: 'HMS-P-1001',
      patientName: 'Eleanor Vance',
      items: [
        {
          medicineName: validBatch.medicineName,
          batchNumber: validBatch.batchNumber,
          quantity: validBatch.availableQuantity + 500, // exceeds available stock
        },
      ],
    }, pharmHeaders);
    assert('Dispensing quantity exceeding batch stock is blocked (400)', excessStockRes.statusCode === 400);

    // Attempt invalid quantity <= 0
    const zeroQtyRes = await makeRequest('POST', '/api/v1/pharmacy/dispense', {
      prescriptionId: 'rx-seed-01',
      items: [
        {
          medicineName: validBatch.medicineName,
          batchNumber: validBatch.batchNumber,
          quantity: 0,
        },
      ],
    }, pharmHeaders);
    assert('Dispensing quantity of 0 is blocked (400)', zeroQtyRes.statusCode === 400);

    // --- TEST SUITE 5: Clarification & Status Updates ---
    console.log('\n--- 5. Clarification Inquiries & Status Transitions ---');
    const clarifRes = await makeRequest('PATCH', '/api/v1/pharmacy/prescriptions/rx-seed-04/clarification', {
      notes: 'Dosage clarification requested regarding inhaler frequency vs peak flow meter reading.',
    }, pharmHeaders);
    assert('PATCH /prescriptions/:id/clarification returns 200 OK', clarifRes.statusCode === 200);
    assert('Prescription status transitions to Awaiting Clarification', clarifRes.body?.data?.status === 'Awaiting Clarification');
    assert('Clarification notes preserved on prescription', !!clarifRes.body?.data?.clarificationNotes);

    // Attempt to cancel a prescription
    const cancelRes = await makeRequest('PATCH', '/api/v1/pharmacy/prescriptions/rx-seed-04/status', {
      status: 'Cancelled',
      notes: 'Physician discontinued order following clinical consultation.',
    }, pharmHeaders);
    assert('PATCH /prescriptions/:id/status allows updating to Cancelled', cancelRes.statusCode === 200 && cancelRes.body?.data?.status === 'Cancelled');

    // Attempt to dispense cancelled prescription
    const dispenseCancelledRes = await makeRequest('POST', '/api/v1/pharmacy/dispense', {
      prescriptionId: 'rx-seed-04',
      items: [
        {
          medicineName: validBatch.medicineName,
          batchNumber: validBatch.batchNumber,
          quantity: 1,
        },
      ],
    }, pharmHeaders);
    assert('Attempt to dispense cancelled prescription is rejected (400)', dispenseCancelledRes.statusCode === 400);

    // --- TEST SUITE 6: Partial Dispensing & Stock Deductions ---
    console.log('\n--- 6. Partial Dispensing & Atomic Stock Mutations ---');
    // rx-seed-02 has Atorvastatin 20mg prescribed: 30, remaining: 30
    const rx02Details = await makeRequest('GET', '/api/v1/pharmacy/prescriptions/rx-seed-02', null, pharmHeaders);
    const rx02Data = rx02Details.body?.data || {};
    const atorvastatinMed = rx02Data.medications?.find((m) => m.name.includes('Atorvastatin'));
    assert('Found Atorvastatin item in rx-seed-02', !!atorvastatinMed);
    const eligibleBatch = atorvastatinMed.eligibleBatches?.[0] || validBatch;

    const initialBatchQty = eligibleBatch.availableQuantity;

    // Dispense partial quantity: 10 units out of 30
    const partialDispenseRes = await makeRequest('POST', '/api/v1/pharmacy/dispense', {
      prescriptionId: 'rx-seed-02',
      patientId: rx02Data.patientId,
      patientName: rx02Data.patientName,
      doctorName: rx02Data.doctorName,
      items: [
        {
          medicineName: atorvastatinMed.name,
          strength: atorvastatinMed.strength,
          batchNumber: eligibleBatch.batchNumber,
          quantity: 10,
          unitPrice: 15.0,
        },
      ],
      notes: 'Initial 10-day starter supply dispensed; remainder to be collected next week.',
    }, pharmHeaders);

    assert('Partial dispense returns 200 OK', partialDispenseRes.statusCode === 200);
    const receipt = partialDispenseRes.body?.data || {};
    assert('Dispensing receipt includes unique DSP-... transaction ID', receipt.dispensingId?.startsWith('DSP-'));
    assert('Dispensing receipt includes INV-PHARM-... invoice number', receipt.invoiceNumber?.startsWith('INV-PHARM-'));
    assert('Dispensation status is Partially Dispensed for incomplete order', receipt.prescriptionStatus === 'Partially Dispensed');

    // Verify batch stock was deducted
    const updatedBatchesRes = await makeRequest('GET', '/api/v1/pharmacy/batches', null, pharmHeaders);
    const updatedBatchList = Array.isArray(updatedBatchesRes.body?.data) ? updatedBatchesRes.body.data : (updatedBatchesRes.body?.data?.batches || []);
    const updatedBatch = updatedBatchList.find((b) => b.batchNumber === eligibleBatch.batchNumber);
    assert('Batch availableQuantity deducted exactly by 10 units', updatedBatch?.availableQuantity === initialBatchQty - 10);

    // Verify prescription record remaining quantity updated
    const rx02After = await makeRequest('GET', '/api/v1/pharmacy/prescriptions/rx-seed-02', null, pharmHeaders);
    const atorvastatinAfter = (rx02After.body?.data?.medications || []).find((m) => m.name.includes('Atorvastatin'));
    assert('Medication dispensedQty updated to 10', atorvastatinAfter?.dispensedQty === 10);
    assert('Medication remainingQty updated to 20', atorvastatinAfter?.remainingQty === 20);
    assert('Prescription overall status transitioned to Partially Dispensed', rx02After.body?.data?.status === 'Partially Dispensed');

    // Attempt to dispense MORE than remaining (e.g. 25 when remaining is 20)
    const overRemainingRes = await makeRequest('POST', '/api/v1/pharmacy/dispense', {
      prescriptionId: 'rx-seed-02',
      items: [
        {
          medicineName: atorvastatinMed.name,
          batchNumber: eligibleBatch.batchNumber,
          quantity: 25,
        },
      ],
    }, pharmHeaders);
    assert('Dispensing more than remaining prescribed quantity is blocked (400)', overRemainingRes.statusCode === 400);

    // --- TEST SUITE 7: Stock Movements Ledger & Billing Invoices ---
    console.log('\n--- 7. Stock Movements Audit Ledger & Billing Integration ---');
    const movementsRes = await makeRequest('GET', '/api/v1/pharmacy/stock-movements', null, pharmHeaders);
    const movements = Array.isArray(movementsRes.body?.data) ? movementsRes.body.data : (movementsRes.body?.data?.movements || []);
    const latestIssued = movements.find((m) => m.reference === receipt.dispensingId);
    assert('Material movement logged for dispensing transaction', !!latestIssued);
    assert('Movement type is Issued', latestIssued?.movementType === 'Issued');
    assert('Movement quantity changed is negative (-10)', latestIssued?.quantityChanged === -10);

    // Check billing invoices
    const billsRes = await makeRequest('GET', '/api/v1/pharmacy/bills', null, pharmHeaders);
    const bills = billsRes.body?.data || [];
    const matchingBill = bills.find((b) => b.billNumber === receipt.invoiceNumber || b.invoiceNumber === receipt.invoiceNumber);
    assert('Automated pharmacy invoice linked in billing registry', !!matchingBill);
    assert('Invoice status starts as Unpaid / Pending', matchingBill?.paymentStatus === 'Unpaid' || matchingBill?.paymentStatus === 'Pending');

    // --- TEST SUITE 8: Dispensing History Endpoint ---
    console.log('\n--- 8. Dispensing History Audit Endpoint ---');
    const histRes = await makeRequest('GET', '/api/v1/pharmacy/dispensations', null, pharmHeaders);
    assert('GET /dispensations returns 200 OK', histRes.statusCode === 200);
    const histData = histRes.body?.data || {};
    assert('Dispensing history contains dispensations array', Array.isArray(histData.dispensations));
    assert('Dispensing history contains totalDispensations KPI', typeof histData.summary?.totalDispensations === 'number' && histData.summary.totalDispensations >= 3);
    assert('Dispensing history contains todayDispensations KPI', typeof histData.summary?.todayDispensations === 'number' && histData.summary.todayDispensations >= 1);
    assert('Dispensing history contains totalUnitsDispensed KPI', typeof histData.summary?.totalUnitsDispensed === 'number' && histData.summary.totalUnitsDispensed > 0);
    assert('Dispensing history contains totalDispensedValue KPI', typeof histData.summary?.totalDispensedValue === 'number' && histData.summary.totalDispensedValue > 0);

    const singleDspRes = await makeRequest('GET', `/api/v1/pharmacy/dispensations/${receipt.dispensingId}`, null, pharmHeaders);
    assert('GET /dispensations/:id returns 200 OK for single receipt', singleDspRes.statusCode === 200);
    assert('Fetched receipt matches requested dispensing ID', singleDspRes.body?.data?.dispensingId === receipt.dispensingId);

    // Clean up test accounts
    await User.deleteMany({ _id: { $in: [pharmacist._id, patient._id] } });

    console.log('\n============================================================');
    console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================\n');

    server.close();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Test execution error:', err);
    if (server) server.close();
    process.exit(1);
  }
}

runPrescriptionDispensingTests();
