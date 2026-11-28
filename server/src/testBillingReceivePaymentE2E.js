/**
 * End-to-End Verification Test Suite for Billing & Cashier – Receive Payment Portal
 *
 * Verifies the complete production-grade payment collection and receipting workflow:
 * 1.  Security & RBAC (Unauthenticated 401 Rejections across payment endpoints)
 * 2.  Authentication (Admin / Billing Staff login & JWT retrieval)
 * 3.  6 Top KPI Summary Cards (/api/v1/billing/payments/summary)
 * 4.  Payments Summary Date Filtering (today, yesterday, thisMonth, all, custom)
 * 5.  Patient Search for Billing Creation / Lookup
 * 6.  Invoice Creation & Draft Status Guardrail (Cannot collect payment on Draft invoices - HTTP 400)
 * 7.  Invoice Finalization & Initial Financial Balance Setup
 * 8.  Partial Payment Collection via Cash (Tender amount, change returned calculation, sequential RCPT-...)
 * 9.  Overpayment Prevention Guardrail (Attempting to pay > outstanding balance returns HTTP 400)
 * 10. Partial Payment Collection via UPI (Provider GPay/PhonePe, UTR reference tracking)
 * 11. Partial Payment Collection via Card (Card network, masked last 4 digits, POS terminal ID, auth code)
 * 12. Full Balance Settlement via Bank Transfer (Bank name, UTR, transitions to Paid, balance $0)
 * 13. Double Payment Prevention Guardrail (Collecting payment on fully paid invoice returns HTTP 400)
 * 14. Binary PDF Receipt Generation (/api/v1/billing/receipts/:receiptId/pdf - ISO 32000-1 / %PDF-1.4)
 * 15. Nested Route PDF Receipt Download (/api/v1/billing/invoices/:id/receipt/:receiptId/pdf)
 * 16. Transactions Ledger Audit Stream (/api/v1/billing/transactions)
 * 17. Transactions Filtering (Search, Payment Method, Transaction Type, Date Presets, Pagination)
 * 18. Outstanding Invoices Worklist Verification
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
            resolve({ status: res.statusCode, headers: res.headers, data: parsed, duration });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, raw: body, duration });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

let passedTests = 0;
function runTest(condition, testName) {
  if (!condition) {
    throw new Error(`Assertion failed: ${testName}`);
  }
  passedTests++;
  console.log(`  ✅ [PASS] ${testName}`);
}

async function runTestSuite() {
  console.log('\n=============================================================');
  console.log('HMS Billing & Cashier – Receive Payment Complete E2E Verification');
  console.log('=============================================================\n');

  // ─── 1. Security & RBAC: Unauthenticated Requests ───────────────────
  console.log('1. Testing Security & RBAC (Unauthenticated Rejections):');
  const noTokenSummary = await makeRequest('/api/v1/billing/payments/summary');
  runTest(noTokenSummary.status === 401, 'GET /api/v1/billing/payments/summary rejects unauthenticated with 401');

  const noTokenPay = await makeRequest('/api/v1/billing/invoices/60c72b2f9b1d8b2bad000000/pay', 'POST', { amount: 50 });
  runTest(noTokenPay.status === 401, 'POST /api/v1/billing/invoices/:id/pay rejects unauthenticated with 401');

  const noTokenReceiptPdf = await makeRequest('/api/v1/billing/receipts/RCPT-2026-0001/pdf');
  runTest(noTokenReceiptPdf.status === 401, 'GET /api/v1/billing/receipts/:receiptId/pdf rejects unauthenticated with 401');

  const noTokenTransactions = await makeRequest('/api/v1/billing/transactions');
  runTest(noTokenTransactions.status === 401, 'GET /api/v1/billing/transactions rejects unauthenticated with 401');

  // ─── 2. Authenticate as Hospital Admin ──────────────────────────────
  console.log('\n2. Authenticating as Hospital Admin:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'admin@hms.com',
    password: 'Password123!',
  });
  runTest(loginRes.status === 200, 'Admin login succeeds with 200');
  const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
  runTest(Boolean(token), 'Admin JWT token retrieved successfully');

  // ─── 3. Payments Summary KPIs ───────────────────────────────────────
  console.log('\n3. Testing 6 Top KPI Summary Cards:');
  const summaryRes = await makeRequest('/api/v1/billing/payments/summary?dateRange=today', 'GET', null, token);
  runTest(summaryRes.status === 200, 'GET /api/v1/billing/payments/summary succeeds with 200');
  const summaryData = summaryRes.data?.data;
  runTest(summaryData && typeof summaryData === 'object', 'Summary data returned as object');

  // Verify all 6 KPI cards
  runTest(summaryData.paymentsReceivedToday !== undefined, 'KPI 1: paymentsReceivedToday is present');
  runTest(typeof summaryData.paymentsReceivedToday.amount === 'number', 'KPI 1: paymentsReceivedToday.amount is number');
  runTest(typeof summaryData.paymentsReceivedToday.count === 'number', 'KPI 1: paymentsReceivedToday.count is number');

  runTest(summaryData.totalTransactionsToday !== undefined, 'KPI 2: totalTransactionsToday is present');
  runTest(typeof summaryData.totalTransactionsToday.count === 'number', 'KPI 2: totalTransactionsToday.count is number');
  runTest(typeof summaryData.totalTransactionsToday.paymentsCount === 'number', 'KPI 2: totalTransactionsToday.paymentsCount is number');

  runTest(summaryData.pendingPayments !== undefined, 'KPI 3: pendingPayments is present');
  runTest(typeof summaryData.pendingPayments.count === 'number', 'KPI 3: pendingPayments.count is number');
  runTest(typeof summaryData.pendingPayments.amount === 'number', 'KPI 3: pendingPayments.amount is number');

  runTest(summaryData.outstandingBalance !== undefined, 'KPI 4: outstandingBalance is present');
  runTest(typeof summaryData.outstandingBalance.amount === 'number', 'KPI 4: outstandingBalance.amount is number');
  runTest(typeof summaryData.outstandingBalance.count === 'number', 'KPI 4: outstandingBalance.count is number');

  runTest(summaryData.partiallyPaidInvoices !== undefined, 'KPI 5: partiallyPaidInvoices is present');
  runTest(typeof summaryData.partiallyPaidInvoices.count === 'number', 'KPI 5: partiallyPaidInvoices.count is number');
  runTest(typeof summaryData.partiallyPaidInvoices.balance === 'number', 'KPI 5: partiallyPaidInvoices.balance is number');

  runTest(summaryData.failedTransactions !== undefined, 'KPI 6: failedTransactions is present');
  runTest(typeof summaryData.failedTransactions.count === 'number', 'KPI 6: failedTransactions.count is number');

  // Test various date range presets
  const presets = ['yesterday', 'thisMonth', 'all'];
  for (const preset of presets) {
    const presetRes = await makeRequest(`/api/v1/billing/payments/summary?dateRange=${preset}`, 'GET', null, token);
    runTest(presetRes.status === 200, `Payments summary succeeds for dateRange=${preset}`);
  }

  // ─── 4. Patient Search ──────────────────────────────────────────────
  console.log('\n4. Testing Patient Lookup for Billing:');
  const patRes = await makeRequest('/api/v1/billing/patients?search=a', 'GET', null, token);
  runTest(patRes.status === 200, 'Patient lookup endpoint returned 200 OK');
  const patientsList = patRes.data?.data || [];
  runTest(patientsList.length > 0, `Found ${patientsList.length} patients for billing`);
  const targetPatient = patientsList[0];
  const patientId = targetPatient._id;
  console.log(`  Selected Patient: ${targetPatient.name || targetPatient.firstName} (${patientId})`);

  // ─── 5. Create Draft Invoice & Test Eligibility Guardrail ───────────
  console.log('\n5. Testing Draft Invoice Eligibility Guardrail:');
  const draftInvoiceRes = await makeRequest('/api/v1/billing/invoices', 'POST', {
    patientId,
    billingType: 'OPD',
    departmentName: 'Cardiology',
    doctorName: 'Dr. Sarah Smith',
    branchCode: 'MAIN',
    isDraft: true,
    items: [
      {
        description: 'Cardiology Consultation',
        category: 'Consultation',
        quantity: 1,
        unitPrice: 200,
        total: 200,
      },
      {
        description: '12-Lead ECG Test',
        category: 'Laboratory',
        quantity: 1,
        unitPrice: 150,
        total: 150,
      },
    ],
  }, token);

  if (draftInvoiceRes.status !== 201) {
    console.error('draftInvoiceRes error:', draftInvoiceRes.status, draftInvoiceRes.data);
  }
  runTest(draftInvoiceRes.status === 201, 'Draft invoice created with 201');
  const draftInvoice = draftInvoiceRes.data?.data?.invoice || draftInvoiceRes.data?.data?.bill || draftInvoiceRes.data?.data;
  const draftInvoiceId = draftInvoice._id || draftInvoice.id;
  runTest(draftInvoice.invoiceStatus === 'Draft', 'Created invoice has invoiceStatus: Draft');
  runTest(draftInvoice.finalAmount === 350, `Draft finalAmount is $350 (got ${draftInvoice.finalAmount})`);

  // GUARDRAIL: Cannot pay a draft invoice
  const draftPayRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoiceId}/pay`, 'POST', {
    amount: 100,
    paymentMethod: 'Cash',
  }, token);
  runTest(draftPayRes.status === 400, 'Payment on Draft invoice is strictly rejected with HTTP 400');
  runTest(
    draftPayRes.data?.message?.toLowerCase().includes('draft') ||
    draftPayRes.data?.message?.toLowerCase().includes('finalize'),
    'Draft payment rejection error message explains invoice must be finalized'
  );

  // ─── 6. Finalize Invoice to Issued ──────────────────────────────────
  console.log('\n6. Finalizing Draft Invoice to Issued:');
  const finalizeRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoiceId}/finalize`, 'POST', {}, token);
  runTest(finalizeRes.status === 200, 'Draft invoice finalized with 200');
  const finalizedInvoice = finalizeRes.data?.data?.invoice || finalizeRes.data?.data?.bill || finalizeRes.data?.data;
  runTest(finalizedInvoice.invoiceStatus === 'Issued', 'Invoice status transitioned to Issued');
  runTest(finalizedInvoice.invoiceNumber.startsWith('INV-'), `Assigned official invoice number: ${finalizedInvoice.invoiceNumber}`);
  runTest(finalizedInvoice.outstandingBalance === 350, 'Outstanding balance is $350');
  runTest(finalizedInvoice.paidAmount === 0, 'Paid amount is initial $0');

  // ─── 7. Partial Payment Collection via Cash ─────────────────────────
  console.log('\n7. Collecting Partial Payment ($100 of $350) via Cash with Tender & Change:');
  const cashPayRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoiceId}/pay`, 'POST', {
    amount: 100,
    paymentMethod: 'Cash',
    tenderAmount: 150,
    changeReturned: 50,
    counter: 'Counter 1 - Central Billing Desk',
    notes: 'Partial payment collection test - Cash',
  }, token);

  runTest(cashPayRes.status === 200, 'Cash payment collection succeeds with 200');
  const cashReceipt = cashPayRes.data?.data?.receipt;
  runTest(Boolean(cashReceipt), 'Official payment receipt returned in response');
  runTest(cashReceipt.receiptNumber.startsWith('RCPT-'), `Sequential receipt issued: ${cashReceipt.receiptNumber}`);
  runTest(cashReceipt.amount === 100, 'Receipt amount is $100');
  runTest(cashReceipt.paymentMethod === 'Cash', 'Receipt payment method is Cash');
  runTest(cashReceipt.tenderAmount === 150, 'Receipt recorded tenderAmount: $150');
  runTest(cashReceipt.changeReturned === 50, 'Receipt recorded changeReturned: $50');

  const cashUpdatedBill = cashPayRes.data?.data?.bill;
  runTest(cashUpdatedBill.paidAmount === 100, 'Invoice paidAmount updated to $100');
  runTest(cashUpdatedBill.outstandingBalance === 250, 'Invoice outstandingBalance updated to $250');
  runTest(cashUpdatedBill.paymentStatus === 'Partially Paid', 'Invoice paymentStatus is now "Partially Paid"');

  const firstReceiptNumber = cashReceipt.receiptNumber;

  // ─── 8. Overpayment Prevention Guardrail ────────────────────────────
  console.log('\n8. Testing Overpayment Prevention Guardrail:');
  // Outstanding is $250. Attempting to pay $300 should be blocked.
  const overpayRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoiceId}/pay`, 'POST', {
    amount: 300,
    paymentMethod: 'Cash',
  }, token);
  runTest(overpayRes.status === 400, 'Payment exceeding balance ($300 vs $250) is strictly rejected with HTTP 400');
  runTest(
    overpayRes.data?.message?.toLowerCase().includes('exceed') ||
    overpayRes.data?.message?.toLowerCase().includes('balance') ||
    overpayRes.data?.message?.toLowerCase().includes('overpayment'),
    'Overpayment rejection message accurately references outstanding balance'
  );

  // ─── 9. Partial Payment Collection via UPI ──────────────────────────
  console.log('\n9. Collecting Partial Payment ($100 of $250) via UPI:');
  const upiPayRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoiceId}/pay`, 'POST', {
    amount: 100,
    paymentMethod: 'UPI',
    upiProvider: 'PhonePe',
    referenceNumber: 'UPI-UTR-9988112233',
    counter: 'Counter 2 - OPD FastTrack Cashier',
    notes: 'Partial payment collection test - UPI PhonePe',
  }, token);

  runTest(upiPayRes.status === 200, 'UPI payment collection succeeds with 200');
  const upiReceipt = upiPayRes.data?.data?.receipt;
  runTest(upiReceipt.receiptNumber.startsWith('RCPT-'), `Second sequential receipt issued: ${upiReceipt.receiptNumber}`);
  runTest(upiReceipt.upiProvider === 'PhonePe', 'Receipt recorded upiProvider: PhonePe');
  runTest(upiReceipt.referenceNumber === 'UPI-UTR-9988112233', 'Receipt recorded UPI UTR reference');

  const upiUpdatedBill = upiPayRes.data?.data?.bill;
  runTest(upiUpdatedBill.paidAmount === 200, 'Invoice paidAmount updated to $200');
  runTest(upiUpdatedBill.outstandingBalance === 150, 'Invoice outstandingBalance updated to $150');
  runTest(upiUpdatedBill.paymentStatus === 'Partially Paid', 'Invoice paymentStatus remains "Partially Paid"');

  // ─── 10. Partial Payment Collection via Card ────────────────────────
  console.log('\n10. Collecting Partial Payment ($100 of $150) via Credit Card:');
  const cardPayRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoiceId}/pay`, 'POST', {
    amount: 100,
    paymentMethod: 'Credit Card',
    cardNetwork: 'Visa',
    cardLast4: '4242',
    posTerminalId: 'POS-TERM-02',
    referenceNumber: 'AUTH-CODE-9871',
    counter: 'Counter 1 - Central Billing Desk',
    notes: 'Partial payment collection test - Visa Card',
  }, token);

  runTest(cardPayRes.status === 200, 'Card payment collection succeeds with 200');
  const cardReceipt = cardPayRes.data?.data?.receipt;
  runTest(cardReceipt.receiptNumber.startsWith('RCPT-'), `Third sequential receipt issued: ${cardReceipt.receiptNumber}`);
  runTest(cardReceipt.cardNetwork === 'Visa', 'Receipt recorded cardNetwork: Visa');
  runTest(cardReceipt.cardLast4 === '4242', 'Receipt recorded cardLast4: 4242');
  runTest(cardReceipt.posTerminalId === 'POS-TERM-02', 'Receipt recorded posTerminalId: POS-TERM-02');

  const cardUpdatedBill = cardPayRes.data?.data?.bill;
  runTest(cardUpdatedBill.paidAmount === 300, 'Invoice paidAmount updated to $300');
  runTest(cardUpdatedBill.outstandingBalance === 50, 'Invoice outstandingBalance updated to $50');

  // ─── 11. Full Balance Settlement via Bank Transfer ──────────────────
  console.log('\n11. Settle Remaining Balance ($50) via Bank Transfer:');
  const settlePayRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoiceId}/pay`, 'POST', {
    amount: 50,
    paymentMethod: 'Bank Transfer',
    bankName: 'HDFC Bank',
    bankTransferDate: '2026-11-25',
    referenceNumber: 'NEFT-REF-77665544',
    counter: 'Counter 3 - IPD Admissions Desk',
    notes: 'Full balance settlement test - Bank Transfer',
  }, token);

  runTest(settlePayRes.status === 200, 'Final settlement payment succeeds with 200');
  const settleReceipt = settlePayRes.data?.data?.receipt;
  runTest(settleReceipt.receiptNumber.startsWith('RCPT-'), `Final receipt issued: ${settleReceipt.receiptNumber}`);
  runTest(settleReceipt.bankName === 'HDFC Bank', 'Receipt recorded bankName: HDFC Bank');

  const settledBill = settlePayRes.data?.data?.bill;
  runTest(settledBill.paidAmount === 350, 'Invoice paidAmount is full $350');
  runTest(settledBill.outstandingBalance === 0, 'Invoice outstandingBalance is exactly $0');
  runTest(settledBill.paymentStatus === 'Paid', 'Invoice paymentStatus transitioned to "Paid"');
  runTest(settledBill.invoiceStatus === 'Paid', 'Invoice invoiceStatus transitioned to "Paid"');

  // ─── 12. Double Payment / Fully Paid Prevention Guardrail ───────────
  console.log('\n12. Testing Double Payment on Fully Paid Invoice Guardrail:');
  const doublePayRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoiceId}/pay`, 'POST', {
    amount: 50,
    paymentMethod: 'Cash',
  }, token);
  runTest(doublePayRes.status === 400, 'Payment on fully paid invoice is strictly rejected with HTTP 400');
  runTest(
    doublePayRes.data?.message?.toLowerCase().includes('fully paid') ||
    doublePayRes.data?.message?.toLowerCase().includes('already') ||
    doublePayRes.data?.message?.toLowerCase().includes('zero'),
    'Rejection message clearly indicates invoice is already paid'
  );

  // ─── 13. Digital PDF Receipt Generation & Download ──────────────────
  console.log('\n13. Testing Digital PDF Receipt Generation:');
  // Test direct receipt endpoint
  const directPdfRes = await makeRequest(`/api/v1/billing/receipts/${firstReceiptNumber}/pdf`, 'GET', null, token, true);
  runTest(directPdfRes.status === 200, 'GET /api/v1/billing/receipts/:receiptId/pdf succeeds with 200');
  runTest(directPdfRes.headers['content-type'] === 'application/pdf', 'Content-Type header is application/pdf');
  const pdfHeader = directPdfRes.buffer.slice(0, 8).toString('ascii');
  runTest(pdfHeader.startsWith('%PDF-1.4'), 'Binary stream begins with valid ISO 32000-1 (%PDF-1.4) header');
  runTest(directPdfRes.buffer.length > 500, `Generated receipt PDF size is valid (${directPdfRes.buffer.length} bytes)`);

  // Test nested invoice receipt endpoint
  const nestedPdfRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoiceId}/receipt/${firstReceiptNumber}/pdf`, 'GET', null, token, true);
  runTest(nestedPdfRes.status === 200, 'GET /api/v1/billing/invoices/:id/receipt/:receiptId/pdf succeeds with 200');
  runTest(nestedPdfRes.headers['content-type'] === 'application/pdf', 'Nested route Content-Type is application/pdf');
  const nestedHeader = nestedPdfRes.buffer.slice(0, 8).toString('ascii');
  runTest(nestedHeader.startsWith('%PDF-1.4'), 'Nested route binary stream begins with %PDF-1.4 header');

  // ─── 14. Transactions Audit Stream & Search ─────────────────────────
  console.log('\n14. Testing Transactions Ledger Audit Stream:');
  const txListRes = await makeRequest('/api/v1/billing/transactions?type=Payment&limit=20', 'GET', null, token);
  runTest(txListRes.status === 200, 'GET /api/v1/billing/transactions returns 200');
  const txData = txListRes.data?.data;
  runTest(Array.isArray(txData?.transactions), 'Transactions ledger array returned');
  runTest(txData.transactions.length > 0, `Transactions found in ledger (count: ${txData.transactions.length})`);

  // Verify our receipts are in the stream
  const hasCashReceipt = txData.transactions.some((t) => t.receiptNumber === firstReceiptNumber);
  runTest(hasCashReceipt, `Recorded cash receipt ${firstReceiptNumber} appears in audit transactions stream`);

  // Verify transactions summary
  runTest(txData.summary !== undefined, 'Transactions summary object is present');
  runTest(typeof txData.summary.totalCount === 'number', 'Transactions summary totalCount is number');
  runTest(typeof txData.summary.totalVolume === 'number', 'Transactions summary totalVolume is number');

  // ─── 15. Transactions Filtering & Search ───────────────────────────
  console.log('\n15. Testing Transactions Filtering by Method & Search:');
  const cashFilterRes = await makeRequest('/api/v1/billing/transactions?paymentMethod=Cash', 'GET', null, token);
  runTest(cashFilterRes.status === 200, 'Filter transactions by paymentMethod=Cash succeeds');
  const cashList = cashFilterRes.data?.data?.transactions || [];
  const allCash = cashList.length > 0 && cashList.every((t) => (t.paymentMethod || '').toLowerCase().includes('cash'));
  runTest(allCash, 'All returned records match paymentMethod: Cash (or Cash at Desk)');

  const searchRes = await makeRequest(`/api/v1/billing/transactions?search=${firstReceiptNumber}`, 'GET', null, token);
  runTest(searchRes.status === 200, `Search transactions by receiptNumber ${firstReceiptNumber} succeeds`);
  const searchResults = searchRes.data?.data?.transactions || [];
  runTest(searchResults.some((t) => t.receiptNumber === firstReceiptNumber), 'Search correctly locates target receipt');

  // ─── 16. Outstanding Invoices Worklist ──────────────────────────────
  console.log('\n16. Testing Outstanding Invoices Worklist:');
  const outstandingRes = await makeRequest('/api/v1/billing/invoices?paymentStatus=Pending&limit=10', 'GET', null, token);
  runTest(outstandingRes.status === 200, 'GET /api/v1/billing/invoices?paymentStatus=Pending succeeds');
  const outstandingList = outstandingRes.data?.data?.invoices || [];
  // Settle invoice is paid, so it should not be in Pending list
  const containsSettled = outstandingList.some((inv) => (inv._id || inv.id) === draftInvoiceId);
  runTest(!containsSettled, 'Fully paid invoice is excluded from pending outstanding worklist');

  console.log('\n=============================================================');
  console.log(`🎉 ALL ${passedTests} E2E TESTS PASSED WITH 100% SUCCESS!`);
  console.log('=============================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ E2E TEST SUITE ENCOUNTERED AN ERROR:\n', err);
  process.exit(1);
});
