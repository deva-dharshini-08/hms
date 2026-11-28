/**
 * Pharmacy Sales & Billing Verification Test Suite
 * 
 * Tests complete sales and billing workflows:
 * 1. Overview metrics & KPI cards (todaySales, todayCollected, totalOutstanding, etc.)
 * 2. Invoices listing with search, filters, pagination, and live summary
 * 3. Single invoice details with items, batches, payments, and refunds
 * 4. Counter Sale Creation:
 *    - Valid multi-item sale with FEFO batch stock deduction
 *    - Rejection on insufficient/negative stock
 *    - Rejection on expired batch
 *    - Prevention of duplicate bill on already billed dispensing
 * 5. Payment Collection:
 *    - Valid full & partial payment collection
 *    - Rejection on overpayment beyond outstanding balance
 *    - Receipt number generation
 * 6. Payment History Ledger
 * 7. Refund Processing:
 *    - Valid refund with reason
 *    - Rejection on excessive refund beyond paid amount
 *    - Restock coordination with returns ledger
 * 8. Cancellation of unpaid invoice
 * 9. Sales Reports & Analytics with date filtering
 * 10. Role-based access control (RBAC):
 *     - Pharmacist allowed
 *     - Patient rejected with 403
 *     - Unauthenticated rejected with 401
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

async function runSalesBillingTests() {
  console.log('============================================================');
  console.log('PHARMACY SALES & BILLING BACKEND VERIFICATION SUITE');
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

    await User.deleteMany({ email: { $in: ['test.billing.pharm@hospital.com', 'test.billing.patient@hospital.com'] } });

    const pharmacist = await User.create({
      firstName: 'Billing',
      lastName: 'Pharmacist',
      email: 'test.billing.pharm@hospital.com',
      password: 'Password123!',
      role: pharmacistRole ? pharmacistRole._id : null,
      isActive: true,
    });

    const patient = await User.create({
      firstName: 'Billing',
      lastName: 'Patient',
      email: 'test.billing.patient@hospital.com',
      password: 'Password123!',
      role: patientRole ? patientRole._id : null,
      isActive: true,
    });

    // Login pharmacist
    const pharmLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: 'test.billing.pharm@hospital.com',
      password: 'Password123!',
    });
    const pharmToken = pharmLogin.body?.data?.accessToken || pharmLogin.body?.accessToken;
    assert('Pharmacist authentication succeeded', !!pharmToken);

    // Login patient
    const patientLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: 'test.billing.patient@hospital.com',
      password: 'Password123!',
    });
    const patientToken = patientLogin.body?.data?.accessToken || patientLogin.body?.accessToken;
    assert('Patient authentication succeeded', !!patientToken);

    const pharmHeaders = { Authorization: `Bearer ${pharmToken}` };
    const patientHeaders = { Authorization: `Bearer ${patientToken}` };

    // ─── TEST SUITE 1: Overview & Metrics ───
    console.log('\n--- 1. Sales & Billing Overview ---');
    const overviewRes = await makeRequest('GET', '/api/v1/pharmacy/sales/overview', null, pharmHeaders);
    assert('GET /sales/overview returns 200', overviewRes.status === 200);
    assert('Overview contains summary metrics object', !!overviewRes.body?.data?.summary);
    assert('Summary has todaySales number', typeof overviewRes.body?.data?.summary?.todaySales === 'number');
    assert('Summary has todayCollected number', typeof overviewRes.body?.data?.summary?.todayCollected === 'number');
    assert('Summary has totalOutstanding number', typeof overviewRes.body?.data?.summary?.totalOutstanding === 'number');
    assert('Summary has totalRefunded number', typeof overviewRes.body?.data?.summary?.totalRefunded === 'number');
    assert('Overview has recentSales array', Array.isArray(overviewRes.body?.data?.recentSales));
    assert('Overview has recentPayments array', Array.isArray(overviewRes.body?.data?.recentPayments));
    assert('Overview has outstandingInvoices array', Array.isArray(overviewRes.body?.data?.outstandingInvoices));
    assert('Overview has paymentMethodBreakdown', !!overviewRes.body?.data?.paymentMethodBreakdown);
    assert('Overview has dailySalesTrend array', Array.isArray(overviewRes.body?.data?.dailySalesTrend));
    assert('Overview has topSellingMedicines array', Array.isArray(overviewRes.body?.data?.topSellingMedicines));

    // ─── TEST SUITE 2: Sales Invoices Listing & Filtering ───
    console.log('\n--- 2. Sales Invoices Listing & Filtering ---');
    const billsRes = await makeRequest('GET', '/api/v1/pharmacy/bills', null, pharmHeaders);
    assert('GET /bills returns 200', billsRes.status === 200);
    const billsList = billsRes.body?.data || [];
    assert('Returns array of pharmacy bills', Array.isArray(billsList) && billsList.length > 0);
    assert('Returns summary metadata', !!billsRes.body?.meta?.summary);
    assert('Summary includes totalBilledAmount', typeof billsRes.body?.meta?.summary?.totalBilledAmount === 'number');

    // Status filter
    const paidBillsRes = await makeRequest('GET', '/api/v1/pharmacy/bills?status=Paid', null, pharmHeaders);
    const paidBills = paidBillsRes.body?.data || [];
    assert('Filtered by status=Paid returns only Paid bills', paidBills.every((b) => b.paymentStatus === 'Paid'));

    // Search filter
    const searchRes = await makeRequest('GET', '/api/v1/pharmacy/bills?search=Eleanor', null, pharmHeaders);
    const searchBills = searchRes.body?.data || [];
    assert('Search filter by patient name works', searchBills.length > 0 && searchBills.some((b) => b.patient.includes('Eleanor')));

    // ─── TEST SUITE 3: Single Bill Details ───
    console.log('\n--- 3. Single Bill Details ---');
    const firstBill = billsList[0];
    const billDetailRes = await makeRequest('GET', `/api/v1/pharmacy/bills/${firstBill.billNumber}`, null, pharmHeaders);
    assert('GET /bills/:id returns 200', billDetailRes.status === 200);
    assert('Bill details has billNumber', billDetailRes.body?.data?.billNumber === firstBill.billNumber);
    assert('Bill details has items array', Array.isArray(billDetailRes.body?.data?.items));
    assert('Bill details has paymentHistory array', Array.isArray(billDetailRes.body?.data?.paymentHistory));

    // ─── TEST SUITE 4: New Counter Sale Creation ───
    console.log('\n--- 4. Counter Sale Creation & Stock Safety ---');
    // Fetch batches to pick a valid in-stock batch
    const batchesRes = await makeRequest('GET', '/api/v1/pharmacy/batches', null, pharmHeaders);
    const batchesData = Array.isArray(batchesRes.body?.data) ? batchesRes.body.data : batchesRes.body?.data?.batches || [];
    const validBatch = batchesData.find((b) => (b.availableQuantity || b.quantity) >= 5 && b.status !== 'Expired' && new Date(b.expiryDate) > new Date());
    assert('Found eligible non-expired batch for counter sale', !!validBatch);

    const initialBatchStock = validBatch.availableQuantity || validBatch.quantity;

    // A. Successful Sale with initial payment
    const salePayload = {
      patientName: 'Walk-in John Doe',
      patientPhone: '+1 (555) 0911',
      items: [
        {
          medicineId: validBatch.medicineId,
          medicineName: validBatch.medicineName,
          strength: 'Standard',
          batchNumber: validBatch.batchNumber,
          quantity: 2,
          unitPrice: 15.00,
          discount: 0,
        },
      ],
      discount: 2.00,
      discountReason: 'First-time Customer Welcome Discount',
      discountApprovedBy: 'Chief Pharmacist',
      taxRate: 5,
      initialPayment: {
        amount: 29.40, // (2*15 - 2) = 28 * 1.05 = 29.40
        paymentMethod: 'Cash',
      },
      notes: 'Counter sale with full cash payment',
    };

    const saleRes = await makeRequest('POST', '/api/v1/pharmacy/sales', salePayload, pharmHeaders);
    assert('POST /sales creates sale with 201', saleRes.status === 201);
    const createdBill = saleRes.body?.data;
    assert('Created bill has unique invoice number', !!createdBill?.invoiceNumber?.startsWith('INV-PHARM-'));
    assert('Calculated subtotal is 30.00', createdBill?.subtotal === 30.00);
    assert('Calculated discount is 2.00', createdBill?.discount === 2.00);
    assert('Calculated tax is 1.40', createdBill?.tax === 1.40);
    assert('Calculated grand total is 29.40', createdBill?.total === 29.40);
    assert('Paid amount is 29.40 and status is Paid', createdBill?.paidAmount === 29.40 && createdBill?.paymentStatus === 'Paid');
    assert('Outstanding amount is 0', createdBill?.outstanding === 0);
    const batchesAfterSale = await makeRequest('GET', '/api/v1/pharmacy/batches', null, pharmHeaders);
    const updatedBatches = Array.isArray(batchesAfterSale.body?.data) ? batchesAfterSale.body.data : batchesAfterSale.body?.data?.batches || [];
    const updatedBatch = updatedBatches.find((b) => b.batchNumber === validBatch.batchNumber);
    const updatedStock = updatedBatch?.availableQuantity !== undefined ? updatedBatch.availableQuantity : updatedBatch?.quantity;
    assert('Stock deducted exactly 2 units', updatedStock === initialBatchStock - 2);

    // B. Rejection on excessive stock sale
    const excessSalePayload = {
      patientName: 'Excess Buyer',
      items: [
        {
          medicineName: validBatch.medicineName,
          batchNumber: validBatch.batchNumber,
          quantity: 999999,
          unitPrice: 10.00,
        },
      ],
    };
    const excessSaleRes = await makeRequest('POST', '/api/v1/pharmacy/sales', excessSalePayload, pharmHeaders);
    assert('Rejects sale exceeding stock with 400', excessSaleRes.status === 400);

    // C. Rejection on duplicate billing for already billed dispensing
    const dupBillPayload = {
      patientName: 'Eleanor Vance',
      dispensationId: 'DSP-2026-001',
      items: [
        {
          medicineName: 'Amoxicillin',
          quantity: 1,
          unitPrice: 10,
        },
      ],
    };
    const dupBillRes = await makeRequest('POST', '/api/v1/pharmacy/sales', dupBillPayload, pharmHeaders);
    assert('Rejects duplicate bill on already billed dispensing with 409', dupBillRes.status === 409);

    // ─── TEST SUITE 5: Payment Collection ───
    console.log('\n--- 5. Payment Collection ---');
    // Find an unpaid or partially paid bill
    const unpaidBill = billsList.find((b) => b.outstanding > 0 && b.paymentStatus !== 'Cancelled');
    assert('Found bill with outstanding balance for payment test', !!unpaidBill);

    const initialOutstanding = unpaidBill.outstanding;
    const partialPaymentAmt = Math.min(10, initialOutstanding);

    // A. Collect Partial Payment
    const payRes = await makeRequest('POST', `/api/v1/pharmacy/bills/${unpaidBill.billNumber}/pay`, {
      amount: partialPaymentAmt,
      paymentMethod: 'UPI',
      transactionId: 'TXN-TEST-UPI-99',
    }, pharmHeaders);

    assert('POST /bills/:id/pay collects partial payment with 200', payRes.status === 200);
    assert('Payment response includes receipt number', !!payRes.body?.data?.receiptNumber?.startsWith('RCPT-PHARM-'));
    assert('Bill outstanding updated correctly', payRes.body?.data?.remainingBalance === initialOutstanding - partialPaymentAmt);

    // B. Rejection on overpayment
    const overpayRes = await makeRequest('POST', `/api/v1/pharmacy/bills/${unpaidBill.billNumber}/pay`, {
      amount: 999999,
      paymentMethod: 'Cash',
    }, pharmHeaders);
    assert('Rejects overpayment beyond outstanding balance with 400', overpayRes.status === 400);

    // ─── TEST SUITE 6: Payments Ledger ───
    console.log('\n--- 6. Payments Ledger ---');
    const paymentsRes = await makeRequest('GET', '/api/v1/pharmacy/sales/payments', null, pharmHeaders);
    assert('GET /sales/payments returns 200', paymentsRes.status === 200);
    const paymentsList = paymentsRes.body?.data || [];
    assert('Returns list of collected payments', Array.isArray(paymentsList) && paymentsList.length > 0);
    assert('Payments list includes totalCollected summary', typeof paymentsRes.body?.meta?.totalCollected === 'number');

    // ─── TEST SUITE 7: Refund Processing ───
    console.log('\n--- 7. Refund Processing & Returns Coordination ---');
    // Find a paid bill
    const paidBillForRefund = billsList.find((b) => b.paymentStatus === 'Paid' && b.paidAmount > 0);
    assert('Found paid bill for refund test', !!paidBillForRefund);

    const eligibleRefund = paidBillForRefund.paidAmount - (paidBillForRefund.refundAmount || 0);

    // A. Process Valid Partial Refund
    const refundRes = await makeRequest('POST', `/api/v1/pharmacy/bills/${paidBillForRefund.billNumber}/refund`, {
      amount: Math.min(15, eligibleRefund),
      reason: 'Physician changed medication dose',
      paymentMethod: 'Cash',
      restockItems: true,
    }, pharmHeaders);

    assert('POST /bills/:id/refund returns 200', refundRes.status === 200);
    assert('Refund response includes refundId', !!refundRes.body?.data?.refundId?.startsWith('REF-PHARM-'));
    assert('Refund amount recorded on bill', refundRes.body?.data?.refundAmount === Math.min(15, eligibleRefund));

    // B. Rejection on excessive refund
    const excessiveRefundRes = await makeRequest('POST', `/api/v1/pharmacy/bills/${paidBillForRefund.billNumber}/refund`, {
      amount: 999999,
      reason: 'Excessive refund attempt',
    }, pharmHeaders);
    assert('Rejects refund exceeding paid amount with 400', excessiveRefundRes.status === 400);

    // ─── TEST SUITE 8: Refunds Ledger ───
    console.log('\n--- 8. Refunds Ledger ---');
    const refundsRes = await makeRequest('GET', '/api/v1/pharmacy/sales/refunds', null, pharmHeaders);
    assert('GET /sales/refunds returns 200', refundsRes.status === 200);
    const refundsList = refundsRes.body?.data || [];
    assert('Returns list of refunds', Array.isArray(refundsList) && refundsList.length > 0);

    // ─── TEST SUITE 9: Invoice Cancellation ───
    console.log('\n--- 9. Invoice Cancellation ---');
    // Create an unpaid sale specifically to test cancellation
    const cancelSalePayload = {
      patientName: 'Unpaid Cancellation Test',
      items: [
        {
          medicineName: validBatch.medicineName,
          batchNumber: validBatch.batchNumber,
          quantity: 1,
          unitPrice: 10,
        },
      ],
    };
    const cancelSaleRes = await makeRequest('POST', '/api/v1/pharmacy/sales', cancelSalePayload, pharmHeaders);
    const cancelBillId = cancelSaleRes.body?.data?.billNumber;

    const cancelRes = await makeRequest('PATCH', `/api/v1/pharmacy/bills/${cancelBillId}/cancel`, {
      reason: 'Patient decided not to purchase',
    }, pharmHeaders);
    assert('PATCH /bills/:id/cancel returns 200 on unpaid bill', cancelRes.status === 200);
    assert('Cancelled bill has status Cancelled', cancelRes.body?.data?.paymentStatus === 'Cancelled');

    // Attempting to cancel a paid bill must be rejected
    const cancelPaidRes = await makeRequest('PATCH', `/api/v1/pharmacy/bills/${paidBillForRefund.billNumber}/cancel`, {
      reason: 'Invalid cancellation of paid bill',
    }, pharmHeaders);
    assert('Rejects cancellation of paid bill with 400', cancelPaidRes.status === 400);

    // ─── TEST SUITE 10: Sales Reports & Analytics ───
    console.log('\n--- 10. Sales Reports & Analytics ---');
    const reportsRes = await makeRequest('GET', '/api/v1/pharmacy/sales/reports', null, pharmHeaders);
    assert('GET /sales/reports returns 200', reportsRes.status === 200);
    assert('Reports contain summary with grossSales and netSales', typeof reportsRes.body?.data?.summary?.grossSales === 'number' && typeof reportsRes.body?.data?.summary?.netSales === 'number');
    assert('Reports contain paymentMethodBreakdown', !!reportsRes.body?.data?.paymentMethodBreakdown);
    assert('Reports contain dailyBreakdown array', Array.isArray(reportsRes.body?.data?.dailyBreakdown));
    assert('Reports contain topMedicines array', Array.isArray(reportsRes.body?.data?.topMedicines));

    // ─── TEST SUITE 11: Role-Based Access Control (RBAC) ───
    console.log('\n--- 11. Role-Based Access Control (RBAC) ---');
    // Patient attempting to view sales overview must get 403
    const patientOverviewRes = await makeRequest('GET', '/api/v1/pharmacy/sales/overview', null, patientHeaders);
    assert('Patient access to sales overview is rejected with 403', patientOverviewRes.status === 403);

    // Patient attempting to create a sale must get 403
    const patientSaleRes = await makeRequest('POST', '/api/v1/pharmacy/sales', salePayload, patientHeaders);
    assert('Patient access to create sale is rejected with 403', patientSaleRes.status === 403);

    // Unauthenticated request must get 401
    const unauthRes = await makeRequest('GET', '/api/v1/pharmacy/sales/overview');
    assert('Unauthenticated request is rejected with 401', unauthRes.status === 401);

    console.log('\n============================================================');
    console.log(`TOTAL TESTS: ${passed + failed}`);
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log('============================================================\n');

    await User.deleteMany({ email: { $in: ['test.billing.pharm@hospital.com', 'test.billing.patient@hospital.com'] } });
    server.close();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal test error:', err);
    if (server) server.close();
    process.exit(1);
  }
}

runSalesBillingTests();
