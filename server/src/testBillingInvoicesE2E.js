/**
 * End-to-End Verification Test Suite for Billing & Cashier – Invoices
 *
 * Verifies the complete production-grade Invoices management system:
 * 1.  Security & RBAC (Unauthenticated 401 Rejections across all invoice endpoints)
 * 2.  Authentication (Admin / Billing Staff login & JWT retrieval)
 * 3.  Invoices Summary KPIs (All 7 Cards: Total, Paid, Unpaid, Partially Paid, Overdue, Drafts, Cancelled)
 * 4.  Invoices Summary Date & Branch Filters (today, yesterday, last7days, last30days, thisMonth, all, custom)
 * 5.  Invoices Directory (Pagination, Summary attachment, Multi-field search, Column fields)
 * 6.  Invoices Filtering & Sorting (billingType, invoiceStatus, paymentStatus, sort)
 * 7.  Patient Search for Billing Creation
 * 8.  Create Draft Invoice Lifecycle (DFT-YYMM-XXXX, invoiceStatus: Draft, paymentStatus: Pending)
 * 9.  Update Draft Invoice (Editing items, quantities, prices, discounts, tax recalculation)
 * 10. Finalize Draft Invoice (Transitions to Issued, assigns sequential INV-YYMM-XXXX)
 * 11. Guardrail: Modification of Finalized/Issued Invoice Blocked (HTTP 400)
 * 12. Create Direct Issued Invoice (INV-YYMM-XXXX, immediate Issued status)
 * 13. Collect Partial Payment (Status -> Partially Paid, Receipt RCPT-..., Balance reduction)
 * 14. Guardrail: Overpayment Prevention (HTTP 400)
 * 15. Apply Authorized Concession / Discount (Adjusts balance, audit trail)
 * 16. Guardrail: Cancellation of Invoice with Collected Payments Blocked (HTTP 400)
 * 17. Collect Full Remaining Balance (Status -> Paid, Zero Balance)
 * 18. Process Refund (REF-..., updates refundHistory, net payment tracking)
 * 19. Guardrail: Excessive Refund Prevention (HTTP 400)
 * 20. Cancel Unpaid Invoice (Status -> Cancelled, excluded from active balance)
 * 21. Binary PDF Generation & Download (application/pdf, %PDF-1.4 header, correct filename)
 * 22. Get Single Invoice Details (Complete nested populated document)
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
  console.log('HMS Billing & Cashier – Invoices Complete E2E Verification');
  console.log('=============================================================\n');

  // 1. Security & RBAC: Unauthenticated Requests
  console.log('1. Testing Security & RBAC (Unauthenticated Rejections):');
  const noTokenSummary = await makeRequest('/api/v1/billing/invoices/summary');
  runTest(noTokenSummary.status === 401, 'GET /api/v1/billing/invoices/summary rejects unauthenticated with 401');

  const noTokenInvoices = await makeRequest('/api/v1/billing/invoices');
  runTest(noTokenInvoices.status === 401, 'GET /api/v1/billing/invoices rejects unauthenticated with 401');

  const noTokenCreate = await makeRequest('/api/v1/billing/invoices', 'POST', { billingType: 'OPD' });
  runTest(noTokenCreate.status === 401, 'POST /api/v1/billing/invoices rejects unauthenticated with 401');

  const noTokenPdf = await makeRequest('/api/v1/billing/invoices/60c72b2f9b1d8b2bad000000/pdf');
  runTest(noTokenPdf.status === 401, 'GET /api/v1/billing/invoices/:id/pdf rejects unauthenticated with 401');

  // 2. Authenticate as Hospital Admin / Billing Staff
  console.log('\n2. Authenticating as Hospital Admin:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'admin@hms.com',
    password: 'Password123!',
  });
  runTest(loginRes.status === 200, `Login response status is 200 (took ${loginRes.duration}ms)`);
  const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
  runTest(!!token, 'Obtained valid JWT accessToken');

  // 3. Invoices Summary KPIs (All 7 Cards)
  console.log('\n3. Testing GET /api/v1/billing/invoices/summary (7 KPI Cards):');
  const summaryRes = await makeRequest('/api/v1/billing/invoices/summary?dateRange=thisMonth', 'GET', null, token);
  if (summaryRes.status !== 200) {
    console.error('summaryRes failed:', summaryRes.status, summaryRes.data || summaryRes.raw);
  }
  runTest(summaryRes.status === 200, 'GET /api/v1/billing/invoices/summary returned 200 OK');
  runTest(summaryRes.data?.success === true, 'Response payload has success: true');

  const summary = summaryRes.data?.data?.summary;
  runTest(summary !== undefined, 'Summary object present in data payload');

  // Card 1: Total Invoices
  runTest(typeof summary.totalInvoices?.count === 'number', `totalInvoices.count is number: ${summary.totalInvoices?.count}`);
  runTest(typeof summary.totalInvoices?.amount === 'number', `totalInvoices.amount is number: $${summary.totalInvoices?.amount}`);
  runTest(typeof summary.totalInvoices?.periodCount === 'number', `totalInvoices.periodCount is number: ${summary.totalInvoices?.periodCount}`);

  // Card 2: Paid Invoices
  runTest(typeof summary.paidInvoices?.count === 'number', `paidInvoices.count is number: ${summary.paidInvoices?.count}`);
  runTest(typeof summary.paidInvoices?.amount === 'number', `paidInvoices.amount is number: $${summary.paidInvoices?.amount}`);

  // Card 3: Unpaid Invoices
  runTest(typeof summary.unpaidInvoices?.count === 'number', `unpaidInvoices.count is number: ${summary.unpaidInvoices?.count}`);
  runTest(typeof summary.unpaidInvoices?.amount === 'number', `unpaidInvoices.amount is number: $${summary.unpaidInvoices?.amount}`);

  // Card 4: Partially Paid Invoices
  runTest(typeof summary.partiallyPaidInvoices?.count === 'number', `partiallyPaidInvoices.count is number: ${summary.partiallyPaidInvoices?.count}`);
  runTest(typeof summary.partiallyPaidInvoices?.amount === 'number', `partiallyPaidInvoices.amount is number: $${summary.partiallyPaidInvoices?.amount}`);

  // Card 5: Overdue Invoices
  runTest(typeof summary.overdueInvoices?.count === 'number', `overdueInvoices.count is number: ${summary.overdueInvoices?.count}`);
  runTest(typeof summary.overdueInvoices?.amount === 'number', `overdueInvoices.amount is number: $${summary.overdueInvoices?.amount}`);

  // Card 6: Draft Invoices
  runTest(typeof summary.draftInvoices?.count === 'number', `draftInvoices.count is number: ${summary.draftInvoices?.count}`);
  runTest(typeof summary.draftInvoices?.amount === 'number', `draftInvoices.amount is number: $${summary.draftInvoices?.amount}`);

  // Card 7: Cancelled Invoices
  runTest(typeof summary.cancelledInvoices?.count === 'number', `cancelledInvoices.count is number: ${summary.cancelledInvoices?.count}`);
  runTest(typeof summary.cancelledInvoices?.amount === 'number', `cancelledInvoices.amount is number: $${summary.cancelledInvoices?.amount}`);

  // 4. Invoices Summary with Date & Branch Filters
  console.log('\n4. Testing Date & Branch Filters on Invoices Summary:');
  const ranges = ['today', 'yesterday', 'last7days', 'last30days', 'thisMonth', 'all'];
  for (const r of ranges) {
    const rRes = await makeRequest(`/api/v1/billing/invoices/summary?dateRange=${r}&branch=all`, 'GET', null, token);
    runTest(rRes.status === 200, `Summary query for dateRange=${r} returned 200 OK`);
  }

  // 5. Invoices Directory (Pagination, Summary attachment, Multi-field search, Columns)
  console.log('\n5. Testing Invoices Directory & Schema Validation:');
  const dirRes = await makeRequest('/api/v1/billing/invoices?page=1&limit=10', 'GET', null, token);
  if (dirRes.status !== 200) {
    console.error('dirRes failed:', dirRes.status, dirRes.data || dirRes.raw);
  }
  runTest(dirRes.status === 200, 'GET /api/v1/billing/invoices returned 200 OK');
  runTest(Array.isArray(dirRes.data?.data?.invoices), 'Invoices list is an array');
  runTest(typeof dirRes.data?.data?.pagination?.total === 'number', `Pagination total is number: ${dirRes.data?.data?.pagination?.total}`);
  runTest(dirRes.data?.data?.summary !== undefined, 'Embedded summary attached in invoices response');

  if (dirRes.data?.data?.invoices?.length > 0) {
    const inv = dirRes.data.data.invoices[0];
    runTest(!!inv.invoiceNumber, `Invoice # present: ${inv.invoiceNumber}`);
    runTest(inv.finalAmount !== undefined, `finalAmount present: ${inv.finalAmount}`);
    runTest(inv.paidAmount !== undefined, `paidAmount present: ${inv.paidAmount}`);
    runTest(inv.balance !== undefined || inv.outstandingBalance !== undefined, 'Balance / outstandingBalance present');
    runTest(inv.paymentStatus !== undefined, `paymentStatus present: ${inv.paymentStatus}`);
    runTest(inv.invoiceStatus !== undefined, `invoiceStatus present: ${inv.invoiceStatus}`);
  }

  // 6. Search & Filters on Directory
  console.log('\n6. Testing Invoices Search, Filter and Sorting:');
  const searchRes = await makeRequest('/api/v1/billing/invoices?search=INV&limit=5', 'GET', null, token);
  runTest(searchRes.status === 200, 'Search by keyword "INV" returned 200 OK');

  const opdRes = await makeRequest('/api/v1/billing/invoices?billingType=OPD&limit=5', 'GET', null, token);
  runTest(opdRes.status === 200, 'Filter by billingType=OPD returned 200 OK');

  const unpaidRes = await makeRequest('/api/v1/billing/invoices?paymentStatus=Unpaid&limit=5', 'GET', null, token);
  runTest(unpaidRes.status === 200, 'Filter by paymentStatus=Unpaid returned 200 OK');

  const sortedRes = await makeRequest('/api/v1/billing/invoices?sort=finalAmount:desc&limit=5', 'GET', null, token);
  runTest(sortedRes.status === 200, 'Sorting by finalAmount:desc returned 200 OK');

  // 7. Patient Search for Billing
  console.log('\n7. Testing Patient Lookup for Invoice Creation:');
  const patRes = await makeRequest('/api/v1/billing/patients?search=a', 'GET', null, token);
  runTest(patRes.status === 200, 'Patient lookup endpoint returned 200 OK');
  const patients = patRes.data?.data || [];
  runTest(patients.length > 0, `Found ${patients.length} patients for invoice billing`);
  const targetPatient = patients[0];
  const patientId = targetPatient._id;
  console.log(`  Selected Patient: ${targetPatient.name || targetPatient.firstName} (${patientId})`);

  // 8. Create Draft Invoice Lifecycle
  console.log('\n8. Testing Draft Invoice Creation (Save as Draft):');
  const draftPayload = {
    patientId,
    billingType: 'OPD',
    departmentName: 'General Medicine',
    doctorName: 'Dr. Jane Smith',
    branchCode: 'MAIN',
    isDraft: true,
    items: [
      {
        description: 'Specialist Consultation',
        category: 'Consultation',
        quantity: 1,
        unitPrice: 120,
        total: 120,
      },
      {
        description: 'Blood Pressure Monitoring',
        category: 'Procedure',
        quantity: 1,
        unitPrice: 30,
        total: 30,
      },
    ],
    tax: 15,
    discount: 10,
    discountReason: 'First visit introductory rebate',
    notes: 'Draft bill created during preliminary intake',
  };

  const draftCreateRes = await makeRequest('/api/v1/billing/invoices', 'POST', draftPayload, token);
  runTest(draftCreateRes.status === 201, `Draft invoice created successfully with 201 Created (took ${draftCreateRes.duration}ms)`);
  const draftInvoice = draftCreateRes.data?.data?.invoice || draftCreateRes.data?.data?.bill || draftCreateRes.data?.data;
  runTest(draftInvoice !== undefined, 'Draft invoice payload received');
  runTest(draftInvoice.invoiceNumber.startsWith('DFT-'), `Draft invoice # starts with DFT-: ${draftInvoice.invoiceNumber}`);
  runTest(draftInvoice.invoiceStatus === 'Draft', `invoiceStatus is 'Draft': ${draftInvoice.invoiceStatus}`);
  runTest(draftInvoice.paymentStatus === 'Pending', `paymentStatus is 'Pending': ${draftInvoice.paymentStatus}`);
  runTest(draftInvoice.subtotal === 150, `Subtotal accurately computed: 150 (got ${draftInvoice.subtotal})`);
  runTest(draftInvoice.finalAmount === 155, `Final amount accurately computed: 150 - 10 + 15 = 155 (got ${draftInvoice.finalAmount})`);

  // 9. Update Draft Invoice (Edit line items)
  console.log('\n9. Testing Update Draft Invoice (PUT /api/v1/billing/invoices/:id):');
  const draftUpdatePayload = {
    items: [
      {
        description: 'Specialist Consultation',
        category: 'Consultation',
        quantity: 1,
        unitPrice: 120,
        total: 120,
      },
      {
        description: 'Complete Blood Count (CBC)',
        category: 'Laboratory',
        quantity: 1,
        unitPrice: 50,
        total: 50,
      },
      {
        description: 'Diagnostic Urinalysis',
        category: 'Laboratory',
        quantity: 1,
        unitPrice: 30,
        total: 30,
      },
    ],
    discount: 20,
    discountReason: 'Loyalty discount applied',
    tax: 20,
    notes: 'Updated draft with laboratory additions',
  };

  const draftUpdateRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoice._id}`, 'PUT', draftUpdatePayload, token);
  runTest(draftUpdateRes.status === 200, 'Draft update returned 200 OK');
  const updatedDraft = draftUpdateRes.data?.data?.invoice || draftUpdateRes.data?.data?.bill || draftUpdateRes.data?.data;
  runTest(updatedDraft.subtotal === 200, `Updated subtotal computed correctly: 200 (got ${updatedDraft.subtotal})`);
  runTest(updatedDraft.finalAmount === 200, `Updated final amount computed correctly: 200 - 20 + 20 = 200 (got ${updatedDraft.finalAmount})`);
  runTest(updatedDraft.items.length === 3, `Draft items count updated to 3 (got ${updatedDraft.items.length})`);

  // 10. Finalize Draft Invoice
  console.log('\n10. Testing Finalize Draft Invoice (POST /api/v1/billing/invoices/:id/finalize):');
  const finalizeRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoice._id}/finalize`, 'POST', {}, token);
  runTest(finalizeRes.status === 200, 'Finalize draft invoice returned 200 OK');
  const finalizedInv = finalizeRes.data?.data?.invoice || finalizeRes.data?.data?.bill || finalizeRes.data?.data;
  runTest(finalizedInv.invoiceStatus === 'Issued', `invoiceStatus transitioned to 'Issued': ${finalizedInv.invoiceStatus}`);
  runTest(finalizedInv.invoiceNumber.startsWith('INV-'), `Invoice # transitioned to sequential INV-*: ${finalizedInv.invoiceNumber}`);
  runTest(finalizedInv.paymentStatus === 'Unpaid', `paymentStatus is 'Unpaid': ${finalizedInv.paymentStatus}`);
  runTest(finalizedInv.outstandingBalance === 200, `outstandingBalance matches finalAmount: ${finalizedInv.outstandingBalance}`);

  // 11. Guardrail: Modification of Finalized Invoice Blocked
  console.log('\n11. Testing Guardrail: Block Editing Items on Finalized Invoice (HTTP 400):');
  const illegalEditRes = await makeRequest(`/api/v1/billing/invoices/${draftInvoice._id}`, 'PUT', {
    items: [{ description: 'Illegal Modification', unitPrice: 999, quantity: 1 }],
  }, token);
  runTest(illegalEditRes.status === 400, `Editing finalized invoice rejected with 400 Bad Request (got ${illegalEditRes.status})`);
  runTest(
    illegalEditRes.data?.message?.includes('Only Draft invoices can have charge items or pricing modified') ||
    illegalEditRes.data?.message?.includes('Draft'),
    'Error message cites immutable issued invoice'
  );

  // 12. Create Direct Finalized Invoice for Payment/Refund Workflows
  console.log('\n12. Testing Create Direct Finalized Invoice (INV-YYMM-XXXX):');
  const directInvPayload = {
    patientId,
    billingType: 'OPD',
    departmentName: 'Cardiology',
    doctorName: 'Dr. Robert Chen',
    branchCode: 'MAIN',
    items: [
      { description: 'Cardiology Comprehensive Consult', category: 'Consultation', quantity: 1, unitPrice: 150, total: 150 },
      { description: 'Resting 12-Lead ECG', category: 'Radiology', quantity: 1, unitPrice: 50, total: 50 },
    ],
    tax: 0,
    discount: 0,
    notes: 'Direct issued invoice for payment cycle testing',
  };

  const directCreateRes = await makeRequest('/api/v1/billing/invoices', 'POST', directInvPayload, token);
  runTest(directCreateRes.status === 201, 'Direct invoice created with 201 Created');
  const testInv = directCreateRes.data?.data?.invoice || directCreateRes.data?.data?.bill || directCreateRes.data?.data;
  runTest(testInv.invoiceNumber.startsWith('INV-'), `Invoice # starts with INV-: ${testInv.invoiceNumber}`);
  runTest(testInv.invoiceStatus === 'Issued', `invoiceStatus is 'Issued': ${testInv.invoiceStatus}`);
  runTest(testInv.finalAmount === 200, `finalAmount is 200: ${testInv.finalAmount}`);
  runTest(testInv.balance === 200 || testInv.outstandingBalance === 200, 'Full balance outstanding: 200');

  // 13. Collect Partial Payment
  console.log('\n13. Testing Partial Payment Collection ($80 of $200):');
  const partPayRes = await makeRequest(`/api/v1/billing/invoices/${testInv._id}/pay`, 'POST', {
    amount: 80,
    paymentMethod: 'Credit Card',
    transactionReference: 'TXN-CC-882190',
    notes: 'Partial payment by Visa card',
  }, token);
  runTest(partPayRes.status === 200, 'Partial payment accepted with 200 OK');
  const partPaidInv = partPayRes.data?.data?.invoice || partPayRes.data?.data?.bill || partPayRes.data?.data;
  runTest(partPaidInv.paidAmount === 80, `paidAmount updated to 80 (got ${partPaidInv.paidAmount})`);
  runTest(partPaidInv.balance === 120, `Remaining balance updated to 120 (got ${partPaidInv.balance})`);
  runTest(partPaidInv.paymentStatus === 'Partially Paid', `paymentStatus is 'Partially Paid': ${partPaidInv.paymentStatus}`);
  runTest(partPaidInv.paymentHistory.length === 1, 'Payment history logged 1 transaction');
  runTest(partPaidInv.paymentHistory[0].receiptNumber.startsWith('RCPT-'), `Receipt number generated: ${partPaidInv.paymentHistory[0].receiptNumber}`);

  // 14. Guardrail: Overpayment Prevention
  console.log('\n14. Testing Guardrail: Overpayment Prevention (HTTP 400):');
  const overPayRes = await makeRequest(`/api/v1/billing/invoices/${testInv._id}/pay`, 'POST', {
    amount: 250, // exceeds balance of 120
    paymentMethod: 'Cash',
  }, token);
  runTest(overPayRes.status === 400, `Overpayment rejected with 400 Bad Request (got ${overPayRes.status})`);
  runTest(overPayRes.data?.message?.includes('exceeds outstanding balance'), 'Error message cites balance limit');

  // 15. Apply Concession / Discount
  console.log('\n15. Testing Concession / Discount on Active Invoice:');
  const discountRes = await makeRequest(`/api/v1/billing/invoices/${testInv._id}/discount`, 'POST', {
    discountType: 'Fixed',
    value: 20,
    reason: 'Senior Citizen Institutional Concession',
  }, token);
  runTest(discountRes.status === 200, 'Concession applied with 200 OK');
  const discInv = discountRes.data?.data?.invoice || discountRes.data?.data?.bill || discountRes.data?.data;
  runTest(discInv.discount === 20, `Discount value updated to 20: ${discInv.discount}`);
  runTest(discInv.finalAmount === 180, `finalAmount recalculated to 180: ${discInv.finalAmount}`);
  runTest(discInv.balance === 100, `balance updated to 100 (180 net - 80 paid): ${discInv.balance}`);

  // 16. Guardrail: Cancellation of Invoice with Payments Blocked
  console.log('\n16. Testing Guardrail: Cancellation Blocked When Active Payments Exist:');
  const badCancelRes = await makeRequest(`/api/v1/billing/invoices/${testInv._id}/cancel`, 'POST', {
    reason: 'Patient requested cancellation',
  }, token);
  runTest(badCancelRes.status === 400, `Cancellation rejected with 400 Bad Request (got ${badCancelRes.status})`);
  runTest(
    badCancelRes.data?.message?.includes('Cannot cancel invoice with active collected payments') ||
    badCancelRes.data?.message?.includes('Cannot cancel'),
    'Cites active payments protection rule'
  );

  // 17. Collect Full Remaining Balance ($100)
  console.log('\n17. Testing Settle Full Remaining Balance ($100):');
  const fullPayRes = await makeRequest(`/api/v1/billing/invoices/${testInv._id}/pay`, 'POST', {
    amount: 100,
    paymentMethod: 'UPI',
    transactionReference: 'UPI-REF-992384',
    notes: 'Cleared remainder via UPI',
  }, token);
  runTest(fullPayRes.status === 200, 'Full payment accepted with 200 OK');
  const settledInv = fullPayRes.data?.data?.invoice || fullPayRes.data?.data?.bill || fullPayRes.data?.data;
  runTest(settledInv.paidAmount === 180, `Total paidAmount is 180 (got ${settledInv.paidAmount})`);
  runTest(settledInv.balance === 0, `Outstanding balance is zero (got ${settledInv.balance})`);
  runTest(settledInv.paymentStatus === 'Paid', `paymentStatus transitioned to 'Paid': ${settledInv.paymentStatus}`);

  // 18. Process Refund ($30)
  console.log('\n18. Testing Process Refund ($30):');
  const refundRes = await makeRequest(`/api/v1/billing/invoices/${testInv._id}/refund`, 'POST', {
    amount: 30,
    reason: 'Physician waived procedure charge post-consultation',
    refundMethod: 'Cash',
  }, token);
  runTest(refundRes.status === 200, 'Refund processed with 200 OK');
  const refundedInv = refundRes.data?.data?.invoice || refundRes.data?.data?.bill || refundRes.data?.data;
  runTest(refundedInv.refundAmount === 30, `refundAmount updated to 30: ${refundedInv.refundAmount}`);
  runTest(refundedInv.refundHistory.length === 1, 'refundHistory logged 1 entry');
  const refNum = refundedInv.refundHistory[0].refundReceiptNumber || refundedInv.refundHistory[0].refundId;
  runTest(refNum && refNum.startsWith('REF-'), `Refund receipt generated: ${refNum}`);

  // 19. Guardrail: Excessive Refund Prevention
  console.log('\n19. Testing Guardrail: Excessive Refund Prevention (HTTP 400):');
  const excessRefundRes = await makeRequest(`/api/v1/billing/invoices/${testInv._id}/refund`, 'POST', {
    amount: 500, // exceeds net paid of 150
    reason: 'Exorbitant refund request',
  }, token);
  runTest(excessRefundRes.status === 400, `Excessive refund rejected with 400 Bad Request (got ${excessRefundRes.status})`);
  runTest(
    excessRefundRes.data?.message?.includes('exceeds maximum refundable balance') ||
    excessRefundRes.data?.message?.includes('refundable'),
    'Error message cites net refundable limit'
  );

  // 20. Cancel Unpaid Invoice
  console.log('\n20. Testing Cancel Unpaid Invoice:');
  const cancelTestPayload = {
    patientId,
    billingType: 'OPD',
    departmentName: 'Dermatology',
    doctorName: 'Dr. Sarah Connor',
    branchCode: 'MAIN',
    items: [{ description: 'Skin Biopsy Analysis', category: 'Procedure', quantity: 1, unitPrice: 75, total: 75 }],
  };
  const toCancelRes = await makeRequest('/api/v1/billing/invoices', 'POST', cancelTestPayload, token);
  const toCancelInv = toCancelRes.data?.data?.invoice || toCancelRes.data?.data?.bill || toCancelRes.data?.data;

  const cancelRes = await makeRequest(`/api/v1/billing/invoices/${toCancelInv._id}/cancel`, 'POST', {
    reason: 'Patient cancelled consultation prior to clinical intake',
  }, token);
  runTest(cancelRes.status === 200, 'Unpaid invoice cancelled with 200 OK');
  const cancelledInv = cancelRes.data?.data?.invoice || cancelRes.data?.data?.bill || cancelRes.data?.data;
  runTest(cancelledInv.invoiceStatus === 'Cancelled', `invoiceStatus is 'Cancelled': ${cancelledInv.invoiceStatus}`);
  runTest(cancelledInv.paymentStatus === 'Cancelled', `paymentStatus is 'Cancelled': ${cancelledInv.paymentStatus}`);

  // 21. Binary PDF Generation & Download
  console.log('\n21. Testing Binary PDF Generation (GET /api/v1/billing/invoices/:id/pdf):');
  const pdfRes = await makeRequest(`/api/v1/billing/invoices/${testInv._id}/pdf`, 'GET', null, token, true);
  runTest(pdfRes.status === 200, `PDF endpoint returned 200 OK (took ${pdfRes.duration}ms)`);
  runTest(pdfRes.headers['content-type']?.includes('application/pdf'), `Content-Type is application/pdf: ${pdfRes.headers['content-type']}`);
  runTest(pdfRes.headers['content-disposition']?.includes('attachment; filename='), `Content-Disposition has attachment filename: ${pdfRes.headers['content-disposition']}`);
  runTest(pdfRes.buffer.length > 500, `PDF binary buffer received (${pdfRes.buffer.length} bytes)`);

  const pdfHeader = pdfRes.buffer.slice(0, 8).toString('utf8');
  runTest(pdfHeader.startsWith('%PDF-1.4'), `PDF header conforms to standard %PDF-1.4 (got "${pdfHeader}")`);

  // 22. Get Single Invoice Details
  console.log('\n22. Testing Get Single Invoice Details (GET /api/v1/billing/invoices/:id):');
  const detailRes = await makeRequest(`/api/v1/billing/invoices/${testInv._id}`, 'GET', null, token);
  runTest(detailRes.status === 200, 'GET /api/v1/billing/invoices/:id returned 200 OK');
  const singleInv = detailRes.data?.data;
  runTest(singleInv._id === testInv._id, 'Invoice ID matches requested ID');
  runTest(singleInv.items?.length === 2, `Items populated correctly (${singleInv.items?.length})`);
  runTest(singleInv.paymentHistory?.length >= 2, `Payment history populated (${singleInv.paymentHistory?.length} records)`);
  runTest(singleInv.refundHistory?.length >= 1, `Refund history populated (${singleInv.refundHistory?.length} records)`);

  console.log('\n=============================================================');
  console.log(`🎉 ALL ${passedTests} BILLING & CASHIER INVOICES E2E TESTS PASSED SUCCESSFULLY!`);
  console.log('=============================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ TEST SUITE FAILED WITH ERROR:');
  console.error(err);
  process.exit(1);
});
