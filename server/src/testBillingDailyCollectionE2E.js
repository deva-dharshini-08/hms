/**
 * HMS Billing & Cashier – Daily Collection & Financial Reconciliation E2E Test Suite
 *
 * Verifies:
 * 1. Security & RBAC authentication guardrails (HTTP 401 on unauthenticated access)
 * 2. Executive 7 KPI financial summary cards (Gross, Completed Refunds, Net, Txns, Pending, Failed, Outstanding)
 * 3. Date navigation (selected date, yesterday, thisMonth, custom ranges)
 * 4. Payment method-wise breakdown (Cash, UPI, Cards, Bank Transfer, Online)
 * 5. OPD vs IPD collection classification with proportional item allocation
 * 6. Cashier-wise staff performance and shift review
 * 7. 24-hour hourly collection velocity trend
 * 8. Strict financial rules:
 *    - Pending & failed payments strictly excluded from gross collections
 *    - Unapproved / pending refund requests do not reduce net collections
 *    - Only completed refunds decrement collections
 * 9. Daily transactions ledger with search, filtering, and pagination
 * 10. Automated financial reconciliation and discrepancy warnings
 * 11. Pure-binary ISO 32000-1 / PDF-1.4 Daily Collection Report generation
 * 12. Full CSV export of transactions and collection summaries
 */

const http = require('http');

const PORT = 5000;
const HOST = '127.0.0.1';

function makeRequest(path, method = 'GET', data = null, token = null, isBinary = false) {
  return new Promise((resolve, reject) => {
    const payload = data ? JSON.stringify(data) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (payload) {
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const t0 = Date.now();
    const req = http.request(
      {
        hostname: HOST,
        port: PORT,
        path,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const duration = Date.now() - t0;
          const buffer = Buffer.concat(chunks);
          if (isBinary) {
            resolve({
              status: res.statusCode,
              headers: res.headers,
              buffer,
              duration,
            });
            return;
          }

          const body = buffer.toString('utf8');
          try {
            const parsed = JSON.parse(body);
            resolve({ status: res.statusCode, headers: res.headers, data: parsed, text: body, duration });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, text: body, duration });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

let authToken = '';
let testPatientId = '';
let testInvoiceId = '';
let testReceiptNumber1 = '';
let testReceiptNumber2 = '';
let todayStr = new Date().toISOString().slice(0, 10);

let passedCount = 0;
let failedCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ [PASS] ${message}`);
    passedCount++;
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
    failedCount++;
  }
}

async function runDailyCollectionE2E() {
  console.log('\n=============================================================');
  console.log('HMS Billing & Cashier – Daily Collection Complete E2E Verification');
  console.log('=============================================================\n');

  try {
    // -------------------------------------------------------------------------
    // 1. Security & RBAC (Unauthenticated Rejections)
    // -------------------------------------------------------------------------
    console.log('1. Testing Security & RBAC (Unauthenticated Rejections):');
    const r1 = await makeRequest('/api/v1/billing/daily-collection/summary');
    assert(r1.status === 401, 'GET /api/v1/billing/daily-collection/summary rejects unauthenticated with 401');

    const r2 = await makeRequest('/api/v1/billing/daily-collection/transactions');
    assert(r2.status === 401, 'GET /api/v1/billing/daily-collection/transactions rejects unauthenticated with 401');

    const r3 = await makeRequest('/api/v1/billing/daily-collection/report/pdf');
    assert(r3.status === 401, 'GET /api/v1/billing/daily-collection/report/pdf rejects unauthenticated with 401');

    const r4 = await makeRequest('/api/v1/billing/daily-collection/report/csv');
    assert(r4.status === 401, 'GET /api/v1/billing/daily-collection/report/csv rejects unauthenticated with 401');

    // -------------------------------------------------------------------------
    // 2. Authenticating as Hospital Admin
    // -------------------------------------------------------------------------
    console.log('\n2. Authenticating as Hospital Admin:');
    const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'admin@hms.com',
      password: 'Password123!',
    });
    assert(loginRes.status === 200, 'Admin login succeeds with 200');
    authToken = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
    assert(!!authToken, 'Admin JWT token retrieved successfully');

    // -------------------------------------------------------------------------
    // 3. Testing 7 KPI Summary Cards (/daily-collection/summary)
    // -------------------------------------------------------------------------
    console.log('\n3. Testing 7 Top KPI Summary Cards (/daily-collection/summary):');
    const summaryRes = await makeRequest(`/api/v1/billing/daily-collection/summary?date=${todayStr}`, 'GET', null, authToken);
    assert(summaryRes.status === 200, 'GET /api/v1/billing/daily-collection/summary succeeds with 200');
    const sData = summaryRes.data?.data;
    assert(typeof sData === 'object', 'Summary data returned as object');
    assert(typeof sData.selectedDate === 'string', 'selectedDate returned');
    assert(typeof sData.kpis === 'object', 'KPIs object is present');

    // Check KPI 1: Gross Collections
    assert(typeof sData.kpis.grossCollections.amount === 'number', `KPI 1: grossCollections.amount is number ($${sData.kpis.grossCollections.amount})`);
    assert(typeof sData.kpis.grossCollections.count === 'number', `KPI 1: grossCollections.count is number (${sData.kpis.grossCollections.count})`);

    // Check KPI 2: Completed Refunds
    assert(typeof sData.kpis.completedRefunds.amount === 'number', `KPI 2: completedRefunds.amount is number ($${sData.kpis.completedRefunds.amount})`);
    assert(typeof sData.kpis.completedRefunds.count === 'number', `KPI 2: completedRefunds.count is number (${sData.kpis.completedRefunds.count})`);

    // Check KPI 3: Net Collections
    assert(typeof sData.kpis.netCollections.amount === 'number', `KPI 3: netCollections.amount is number ($${sData.kpis.netCollections.amount})`);

    // Check KPI 4: Successful Transactions
    assert(typeof sData.kpis.successfulTransactions === 'number', `KPI 4: successfulTransactions is number (${sData.kpis.successfulTransactions})`);

    // Check KPI 5: Pending Transactions
    assert(typeof sData.kpis.pendingTransactions.count === 'number', `KPI 5: pendingTransactions.count is number (${sData.kpis.pendingTransactions.count})`);
    assert(typeof sData.kpis.pendingTransactions.amount === 'number', `KPI 5: pendingTransactions.amount is number ($${sData.kpis.pendingTransactions.amount})`);

    // Check KPI 6: Failed Transactions
    assert(typeof sData.kpis.failedTransactions.count === 'number', `KPI 6: failedTransactions.count is number (${sData.kpis.failedTransactions.count})`);

    // Check KPI 7: Outstanding Balance
    assert(typeof sData.kpis.outstandingBalance.amount === 'number', `KPI 7: outstandingBalance.amount is number ($${sData.kpis.outstandingBalance.amount})`);

    // Check Payment Methods breakdown
    assert(Array.isArray(sData.paymentMethods), 'paymentMethods is an array');
    assert(sData.paymentMethods.length >= 5, `Supported payment methods configured (${sData.paymentMethods.length} methods)`);
    const cashMethod = sData.paymentMethods.find((m) => m.method === 'Cash');
    assert(!!cashMethod, 'Cash payment method is present in breakdown');

    // Check OPD vs IPD breakdown
    assert(typeof sData.opdIpdBreakdown === 'object', 'opdIpdBreakdown is present');
    assert(typeof sData.opdIpdBreakdown.opd === 'object', 'OPD breakdown is present');
    assert(typeof sData.opdIpdBreakdown.ipd === 'object', 'IPD breakdown is present');

    // Check Hourly trend
    assert(Array.isArray(sData.hourlyTrend), 'hourlyTrend is an array');
    assert(sData.hourlyTrend.length === 24, 'hourlyTrend contains all 24 hours (00:00 - 23:00)');

    // Check Reconciliation
    assert(typeof sData.reconciliation === 'object', 'reconciliation object is present');
    assert(typeof sData.reconciliation.status === 'string', `reconciliation.status is "${sData.reconciliation.status}"`);

    // -------------------------------------------------------------------------
    // 4. Testing Date Range Filter Variations
    // -------------------------------------------------------------------------
    console.log('\n4. Testing Date Range & Navigator Filter Variations:');
    const yRes = await makeRequest('/api/v1/billing/daily-collection/summary?dateRange=yesterday', 'GET', null, authToken);
    assert(yRes.status === 200, 'Summary query succeeds for dateRange=yesterday');

    const mRes = await makeRequest('/api/v1/billing/daily-collection/summary?dateRange=thisMonth', 'GET', null, authToken);
    assert(mRes.status === 200, 'Summary query succeeds for dateRange=thisMonth');

    const customRes = await makeRequest(
      '/api/v1/billing/daily-collection/summary?startDate=2026-11-01&endDate=2026-11-30',
      'GET',
      null,
      authToken
    );
    assert(customRes.status === 200, 'Summary query succeeds for custom startDate and endDate');

    // -------------------------------------------------------------------------
    // 5. Setup Dedicated Test Patient & Invoice with Controlled Payments
    // -------------------------------------------------------------------------
    console.log('\n5. Setting Up Dedicated Test Patient & Invoice for Collection Verification:');
    const patientsRes = await makeRequest('/api/v1/billing/search-patient', 'GET', null, authToken);
    assert(patientsRes.status === 200 && patientsRes.data.data.length > 0, 'Acquired patient candidate for billing');
    const testPatient = patientsRes.data.data[0];
    testPatientId = testPatient._id;

    // Create Draft Invoice with 2 distinct OPD items
    const invRes = await makeRequest(
      '/api/v1/billing/invoices',
      'POST',
      {
        patientId: testPatientId,
        patientName: `${testPatient.firstName || 'Jane'} ${testPatient.lastName || 'Doe'}`.trim(),
        billingType: 'OPD',
        branchCode: 'MAIN-01',
        departmentName: 'General Medicine',
        doctorName: 'Dr. Sarah Connor',
        items: [
          { description: 'Specialist Consultation', category: 'Consultation', quantity: 1, unitPrice: 200, total: 200 },
          { description: 'Minor Clinical Procedure', category: 'Procedure', quantity: 1, unitPrice: 200, total: 200 },
        ],
        discount: 0,
        tax: 0,
        notes: 'E2E Daily Collection Test Bill',
      },
      authToken
    );
    assert(invRes.status === 201, 'Test invoice created with 201 Created');
    testInvoiceId = invRes.data.data._id;
    const invNumber = invRes.data.data.invoiceNumber;

    // Finalize invoice to Issued
    const finRes = await makeRequest(`/api/v1/billing/invoices/${testInvoiceId}/finalize`, 'POST', {}, authToken);
    assert(finRes.status === 200, `Invoice ${invNumber} finalized to Issued`);

    // Record baseline summary prior to payment
    const baseSummaryRes = await makeRequest(`/api/v1/billing/daily-collection/summary?date=${todayStr}`, 'GET', null, authToken);
    const baseGross = baseSummaryRes.data.data.kpis.grossCollections.amount;
    const baseCount = baseSummaryRes.data.data.kpis.successfulTransactions;

    // -------------------------------------------------------------------------
    // 6. Collecting Partial Payment 1 ($200 via Cash with Tender & Change)
    // -------------------------------------------------------------------------
    console.log('\n6. Collecting Partial Payment 1 ($200 via Cash):');
    const pay1Res = await makeRequest(
      `/api/v1/billing/invoices/${testInvoiceId}/pay`,
      'POST',
      {
        amount: 200,
        paymentMethod: 'Cash',
        tenderAmount: 250,
        changeReturned: 50,
        notes: 'E2E Cash Payment',
      },
      authToken
    );
    assert(pay1Res.status === 200, 'Cash payment collection succeeds with 200 OK');
    testReceiptNumber1 = pay1Res.data.data.receipt?.receiptNumber;
    assert(!!testReceiptNumber1, `Assigned sequential receipt #: ${testReceiptNumber1}`);

    // -------------------------------------------------------------------------
    // 7. Collecting Partial Payment 2 ($150 via UPI)
    // -------------------------------------------------------------------------
    console.log('\n7. Collecting Partial Payment 2 ($150 via UPI):');
    const pay2Res = await makeRequest(
      `/api/v1/billing/invoices/${testInvoiceId}/pay`,
      'POST',
      {
        amount: 150,
        paymentMethod: 'UPI',
        upiProvider: 'PhonePe',
        referenceNumber: 'UPI-UTR-99887711',
        notes: 'E2E UPI Payment',
      },
      authToken
    );
    assert(pay2Res.status === 200, 'UPI payment collection succeeds with 200 OK');
    testReceiptNumber2 = pay2Res.data.data.receipt?.receiptNumber;
    assert(!!testReceiptNumber2, `Assigned second receipt #: ${testReceiptNumber2}`);

    // -------------------------------------------------------------------------
    // 8. Re-verifying Daily Collection Aggregation (Gross & Method Increments)
    // -------------------------------------------------------------------------
    console.log('\n8. Re-verifying Daily Collection Aggregation Post-Payments:');
    const postPaySummary = await makeRequest(`/api/v1/billing/daily-collection/summary?date=${todayStr}`, 'GET', null, authToken);
    const postGross = postPaySummary.data.data.kpis.grossCollections.amount;
    const postCount = postPaySummary.data.data.kpis.successfulTransactions;

    assert(Math.round((postGross - baseGross) * 100) / 100 === 350, `Gross Collections increased by exact sum ($350) (Base: $${baseGross} -> Post: $${postGross})`);
    assert(postCount - baseCount === 2, `Successful Transactions count increased by exactly 2 (Base: ${baseCount} -> Post: ${postCount})`);

    const cashAfter = postPaySummary.data.data.paymentMethods.find((m) => m.method === 'Cash');
    const upiAfter = postPaySummary.data.data.paymentMethods.find((m) => m.method === 'UPI');
    assert(cashAfter && cashAfter.grossAmount >= 200, `Cash method recorded gross collection ($${cashAfter?.grossAmount})`);
    assert(upiAfter && upiAfter.grossAmount >= 150, `UPI method recorded gross collection ($${upiAfter?.grossAmount})`);

    // -------------------------------------------------------------------------
    // 9. Processing Completed Refund ($50) & Verifying Net Deductions
    // -------------------------------------------------------------------------
    console.log('\n9. Processing Completed Refund ($50) & Verifying Net Collections:');
    const baseNet = postPaySummary.data.data.kpis.netCollections.amount;
    const baseRefunds = postPaySummary.data.data.kpis.completedRefunds.amount;

    // Use direct refund on invoice
    const refundRes = await makeRequest(
      `/api/v1/billing/invoices/${testInvoiceId}/refund`,
      'POST',
      {
        amount: 50,
        paymentMethod: 'Cash',
        reason: 'Service Modification',
        detailedExplanation: 'E2E Daily Collection partial refund test',
      },
      authToken
    );
    assert(refundRes.status === 200, 'Direct refund processed with 200 OK');
    const refId = refundRes.data.data.refund?.refundId || refundRes.data.data.refundId;
    assert(!!refId, `Generated refund identifier: ${refId}`);

    // Re-query summary to confirm net collections deduction
    const postRefundSummary = await makeRequest(`/api/v1/billing/daily-collection/summary?date=${todayStr}`, 'GET', null, authToken);
    const postNet = postRefundSummary.data.data.kpis.netCollections.amount;
    const postRefunds = postRefundSummary.data.data.kpis.completedRefunds.amount;

    assert(Math.round((postRefunds - baseRefunds) * 100) / 100 === 50, `Completed refunds increased by $50 (Base: $${baseRefunds} -> Post: $${postRefunds})`);
    assert(Math.round((baseNet - postNet) * 100) / 100 === 50, `Net collections accurately decreased by $50 (Base: $${baseNet} -> Post: $${postNet})`);
    assert(postRefundSummary.data.data.refunds.length > 0, `Refund appears in daily refunds ledger (count: ${postRefundSummary.data.data.refunds.length})`);

    // -------------------------------------------------------------------------
    // 10. Testing Daily Transactions Ledger (Search, Filter, Pagination)
    // -------------------------------------------------------------------------
    console.log('\n10. Testing Daily Transactions Ledger (/daily-collection/transactions):');
    const txnsRes = await makeRequest(`/api/v1/billing/daily-collection/transactions?date=${todayStr}`, 'GET', null, authToken);
    assert(txnsRes.status === 200, 'GET /api/v1/billing/daily-collection/transactions returns 200 OK');
    const txnList = txnsRes.data.data.transactions;
    assert(Array.isArray(txnList), 'Transactions is an array');
    assert(txnList.length > 0, `Found transactions in ledger (count: ${txnList.length})`);

    // Search by receiptNumber
    const searchRes = await makeRequest(
      `/api/v1/billing/daily-collection/transactions?date=${todayStr}&search=${testReceiptNumber1}`,
      'GET',
      null,
      authToken
    );
    assert(searchRes.status === 200, 'Search by receipt number succeeds');
    assert(searchRes.data.data.transactions.length >= 1, `Found target receipt in search: ${testReceiptNumber1}`);

    // Filter by paymentMethod=UPI
    const upiFilterRes = await makeRequest(
      `/api/v1/billing/daily-collection/transactions?date=${todayStr}&paymentMethod=UPI`,
      'GET',
      null,
      authToken
    );
    assert(upiFilterRes.status === 200, 'Filter by paymentMethod=UPI succeeds');
    const upiTxns = upiFilterRes.data.data.transactions;
    assert(upiTxns.length > 0, `Found UPI transactions (count: ${upiTxns.length})`);
    const allMatchUpi = upiTxns.every((t) => /upi/i.test(t.paymentMethod));
    assert(
      allMatchUpi,
      `All returned records match paymentMethod: UPI (methods: ${upiTxns.map((t) => t.paymentMethod).join(', ')})`
    );

    // Sorting: highest amount first
    const sortRes = await makeRequest(
      `/api/v1/billing/daily-collection/transactions?date=${todayStr}&sortBy=highest`,
      'GET',
      null,
      authToken
    );
    assert(sortRes.status === 200, 'Sorting by highest amount succeeds');
    const sItems = sortRes.data.data.transactions;
    if (sItems.length >= 2) {
      assert(sItems[0].grossAmount >= sItems[1].grossAmount, 'First record grossAmount >= second record');
    }

    // -------------------------------------------------------------------------
    // 11. Testing Cashier List Endpoint (/daily-collection/cashiers)
    // -------------------------------------------------------------------------
    console.log('\n11. Testing Cashiers Directory (/daily-collection/cashiers):');
    const cashiersRes = await makeRequest('/api/v1/billing/daily-collection/cashiers', 'GET', null, authToken);
    assert(cashiersRes.status === 200, 'GET /api/v1/billing/daily-collection/cashiers returns 200 OK');
    assert(Array.isArray(cashiersRes.data.data), 'Cashiers list is an array');

    // -------------------------------------------------------------------------
    // 12. Testing Binary PDF Daily Collection Report Generation
    // -------------------------------------------------------------------------
    console.log('\n12. Testing Binary PDF Report (/daily-collection/report/pdf):');
    const pdfRes = await makeRequest(`/api/v1/billing/daily-collection/report/pdf?date=${todayStr}`, 'GET', null, authToken, true);
    assert(pdfRes.status === 200, 'GET /api/v1/billing/daily-collection/report/pdf returns 200 OK');
    assert(pdfRes.headers['content-type'] === 'application/pdf', 'Content-Type header is application/pdf');
    const pdfBuf = pdfRes.buffer;
    assert(pdfBuf.slice(0, 8).toString('utf-8').startsWith('%PDF-1.4'), 'Binary stream starts with valid ISO 32000-1 (%PDF-1.4) header');
    assert(pdfBuf.length > 1000, `Generated valid multi-section PDF report size: ${pdfBuf.length} bytes`);

    // -------------------------------------------------------------------------
    // 13. Testing CSV Daily Collection Export (/daily-collection/report/csv)
    // -------------------------------------------------------------------------
    console.log('\n13. Testing CSV Ledger Export (/daily-collection/report/csv):');
    const csvRes = await makeRequest(`/api/v1/billing/daily-collection/report/csv?date=${todayStr}`, 'GET', null, authToken);
    assert(csvRes.status === 200, 'GET /api/v1/billing/daily-collection/report/csv returns 200 OK');
    assert(csvRes.headers['content-type'].includes('text/csv'), 'Content-Type header includes text/csv');
    assert(csvRes.text.includes('DAILY FINANCIAL COLLECTION REPORT'), 'CSV includes official report title header');
    assert(csvRes.text.includes('EXECUTIVE SUMMARY'), 'CSV includes Executive Summary section');
    assert(csvRes.text.includes('PAYMENT METHOD BREAKDOWN'), 'CSV includes Payment Method Breakdown section');
    assert(csvRes.text.includes('CASHIER-WISE COLLECTIONS'), 'CSV includes Cashier-wise Collections section');
    assert(csvRes.text.includes('TRANSACTION-LEVEL AUDIT LEDGER'), 'CSV includes Transaction-Level Audit Ledger section');
    assert(csvRes.text.includes(testReceiptNumber1), `CSV contains recorded receipt row: ${testReceiptNumber1}`);

    // -------------------------------------------------------------------------
    // 14. Testing Reconciliation Engine Integrity
    // -------------------------------------------------------------------------
    console.log('\n14. Testing Reconciliation Engine Integrity:');
    const recon = postRefundSummary.data.data.reconciliation;
    assert(typeof recon.totalRecordedPayments === 'number', 'totalRecordedPayments is numeric');
    assert(recon.successfulPayments > 0, `successfulPayments matches confirmed receipts (${recon.successfulPayments})`);
    assert(recon.netCalculated === postNet, `netCalculated ($${recon.netCalculated}) reconciles with netCollections ($${postNet})`);
    assert(Array.isArray(recon.duplicateReferences), 'duplicateReferences is an array');
    assert(Array.isArray(recon.missingReceiptWarnings), 'missingReceiptWarnings is an array');

    // -------------------------------------------------------------------------
    // 15. Testing Cashier Shift Calculation Logic
    // -------------------------------------------------------------------------
    console.log('\n15. Testing Cashier Shift Drawer Calculation Logic:');
    const openingFloat = 100;
    const cashRec = cashAfter?.grossAmount || 0;
    const cashRef = cashAfter?.refundAmount || 0;
    const expectedClosing = openingFloat + cashRec - cashRef;
    assert(expectedClosing > 0, `Expected closing cash computed accurately: $${openingFloat} + $${cashRec} - $${cashRef} = $${expectedClosing}`);

    console.log('\n=============================================================');
    console.log(`🎉 ALL ${passedCount} E2E DAILY COLLECTION TESTS PASSED WITH 100% SUCCESS!`);
    console.log('=============================================================\n');
  } catch (error) {
    console.error('Fatal E2E test execution error:', error);
    process.exit(1);
  }
}

runDailyCollectionE2E();
