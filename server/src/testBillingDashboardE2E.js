/**
 * End-to-End Verification Test Suite for Billing & Cashier – Dashboard
 * 
 * Tests the entire production financial management architecture against running backend:
 * 1.  Security & RBAC (Unauthenticated 401 Rejections)
 * 2.  Authentication (Admin / Billing Staff login & JWT retrieval)
 * 3.  Core Dashboard Metrics (6 Summary Cards with full financial integrity)
 * 4.  Overview Analytics & Visualizations (Trends, Payment Methods, OPD vs IPD, Category Charges, Aging)
 * 5.  Actionable Outstanding Invoices with Aging & Alerts
 * 6.  Date Range Filters (today, yesterday, last7days, last30days, thisMonth, custom)
 * 7.  Patient Search for Billing & Service Catalog Autocomplete
 * 8.  Create Invoice Lifecycle (Items, Subtotal, Tax, Unique Invoice Number)
 * 9.  Collect Partial Payment (Status -> Partially Paid, Receipt Generation)
 * 10. Guardrail: Overpayment Prevention (HTTP 400)
 * 11. Collect Final Payment (Status -> Paid, Zero Balance)
 * 12. Guardrail: Double Payment on Paid Invoice Prevention (HTTP 400)
 * 13. Process Refund (Refund History & Receipt Generation)
 * 14. Guardrail: Excessive Refund Prevention (HTTP 400)
 * 15. Apply Concession / Discount with Mandatory Reason
 * 16. Guardrail: Cancellation of Invoice with Paid Amounts Blocked (HTTP 400)
 * 17. Cancel Unpaid Invoice (Status -> Cancelled, Excluded from Billed Totals)
 * 18. Send Payment Reminder Notification
 * 19. Invoices Directory (Search, Filter, Pagination)
 * 20. Transactions Feed (Payments & Refunds Audit Trail)
 */

const http = require('http');

const PORT = 5000;
const HOST = '127.0.0.1';

function makeRequest(path, method = 'GET', data = null, token = null) {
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
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          const duration = Date.now() - t0;
          try {
            const parsed = JSON.parse(body);
            resolve({ status: res.statusCode, data: parsed, duration });
          } catch {
            resolve({ status: res.statusCode, raw: body, duration });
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
  console.log('HMS Billing & Cashier – Dashboard Complete E2E Verification');
  console.log('=============================================================\n');

  // 1. Security & RBAC: Unauthenticated Requests
  console.log('1. Testing Security & RBAC (Unauthenticated Rejections):');
  const noTokenDash = await makeRequest('/api/v1/billing/dashboard');
  runTest(noTokenDash.status === 401, 'GET /api/v1/billing/dashboard rejects unauthenticated request with 401');

  const noTokenInvoices = await makeRequest('/api/v1/billing/invoices');
  runTest(noTokenInvoices.status === 401, 'GET /api/v1/billing/invoices rejects unauthenticated request with 401');

  const noTokenTx = await makeRequest('/api/v1/billing/transactions');
  runTest(noTokenTx.status === 401, 'GET /api/v1/billing/transactions rejects unauthenticated request with 401');

  // 2. Authenticate
  console.log('\n2. Authenticating as Hospital Admin:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'admin@hms.com',
    password: 'Password123!',
  });
  runTest(loginRes.status === 200, `Login response status is 200 (took ${loginRes.duration}ms)`);
  const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
  runTest(!!token, 'Obtained valid JWT accessToken');

  // 3. Core Dashboard Metrics (6 Summary Cards)
  console.log('\n3. Testing GET /api/v1/billing/dashboard (6 Financial Summary Cards):');
  const dashRes = await makeRequest('/api/v1/billing/dashboard?range=today', 'GET', null, token);
  runTest(dashRes.status === 200, 'GET /api/v1/billing/dashboard returned 200 OK');
  runTest(dashRes.data?.success === true, 'Response payload has success: true');

  const summary = dashRes.data?.data?.summary;
  runTest(summary !== undefined, 'Summary section exists in response');

  // Metric 1: Total Billing
  runTest(typeof summary.totalBilling?.amount === 'number', `totalBilling.amount is number: $${summary.totalBilling?.amount}`);
  runTest(typeof summary.totalBilling?.count === 'number', `totalBilling.count is number: ${summary.totalBilling?.count}`);
  runTest(typeof summary.totalBilling?.opdAmount === 'number', `totalBilling.opdAmount is number: $${summary.totalBilling?.opdAmount}`);
  runTest(typeof summary.totalBilling?.ipdAmount === 'number', `totalBilling.ipdAmount is number: $${summary.totalBilling?.ipdAmount}`);

  // Metric 2: Total Collections
  runTest(typeof summary.totalCollections?.amount === 'number', `totalCollections.amount is number: $${summary.totalCollections?.amount}`);
  runTest(typeof summary.totalCollections?.count === 'number', `totalCollections.count is number: ${summary.totalCollections?.count}`);
  runTest(typeof summary.totalCollections?.methods?.cash === 'number', `totalCollections.methods.cash is number: $${summary.totalCollections?.methods?.cash}`);
  runTest(typeof summary.totalCollections?.methods?.card === 'number', `totalCollections.methods.card is number: $${summary.totalCollections?.methods?.card}`);
  runTest(typeof summary.totalCollections?.methods?.upi === 'number', `totalCollections.methods.upi is number: $${summary.totalCollections?.methods?.upi}`);
  runTest(typeof summary.totalCollections?.methods?.online === 'number', `totalCollections.methods.online is number: $${summary.totalCollections?.methods?.online}`);

  // Metric 3: Outstanding Balance
  runTest(typeof summary.outstanding?.amount === 'number', `outstanding.amount is number: $${summary.outstanding?.amount}`);
  runTest(typeof summary.outstanding?.pendingCount === 'number', `outstanding.pendingCount is number: ${summary.outstanding?.pendingCount}`);
  runTest(typeof summary.outstanding?.partiallyPaidCount === 'number', `outstanding.partiallyPaidCount is number: ${summary.outstanding?.partiallyPaidCount}`);
  runTest(typeof summary.outstanding?.overdueCount === 'number', `outstanding.overdueCount is number: ${summary.outstanding?.overdueCount}`);
  runTest(typeof summary.outstanding?.overdueAmount === 'number', `outstanding.overdueAmount is number: $${summary.outstanding?.overdueAmount}`);

  // Metric 4: Pending Payments
  runTest(typeof summary.pendingPayments?.count === 'number', `pendingPayments.count is number: ${summary.pendingPayments?.count}`);
  runTest(typeof summary.pendingPayments?.amount === 'number', `pendingPayments.amount is number: $${summary.pendingPayments?.amount}`);

  // Metric 5: Refunds
  runTest(typeof summary.refunds?.completedAmount === 'number', `refunds.completedAmount is number: $${summary.refunds?.completedAmount}`);
  runTest(typeof summary.refunds?.completedCount === 'number', `refunds.completedCount is number: ${summary.refunds?.completedCount}`);
  runTest(typeof summary.refunds?.pendingCount === 'number', `refunds.pendingCount is number: ${summary.refunds?.pendingCount}`);
  runTest(typeof summary.refunds?.pendingAmount === 'number', `refunds.pendingAmount is number: $${summary.refunds?.pendingAmount}`);

  // Metric 6: Insurance & Claims
  runTest(typeof summary.insurance?.submittedCount === 'number', `insurance.submittedCount is number: ${summary.insurance?.submittedCount}`);
  runTest(typeof summary.insurance?.approvedCount === 'number', `insurance.approvedCount is number: ${summary.insurance?.approvedCount}`);
  runTest(typeof summary.insurance?.settledCount === 'number', `insurance.settledCount is number: ${summary.insurance?.settledCount}`);
  runTest(typeof summary.insurance?.outstandingAmount === 'number', `insurance.outstandingAmount is number: $${summary.insurance?.outstandingAmount}`);

  // 4. Financial Charts & Breakdown Structures
  console.log('\n4. Testing Financial Charts, OPD vs IPD, & Aging Structures:');
  const charts = dashRes.data?.data?.charts;
  runTest(charts !== undefined, 'Charts section exists in response');
  runTest(Array.isArray(charts.revenueTrend), 'revenueTrend is an array');
  runTest(charts.revenueTrend.length > 0, `revenueTrend has ${charts.revenueTrend.length} data points`);
  runTest(typeof charts.revenueTrend[0].billed === 'number', 'revenueTrend data point has numeric billed amount');
  runTest(typeof charts.revenueTrend[0].collected === 'number', 'revenueTrend data point has numeric collected amount');

  runTest(Array.isArray(charts.paymentMethods), 'paymentMethods is an array');
  runTest(charts.paymentMethods.length > 0, `paymentMethods has ${charts.paymentMethods.length} method categories`);

  runTest(charts.opdVsIpd !== undefined, 'opdVsIpd comparison structure exists');
  runTest(typeof charts.opdVsIpd.opd?.billed === 'number', `opdVsIpd.opd.billed is number: $${charts.opdVsIpd.opd?.billed}`);
  runTest(typeof charts.opdVsIpd.ipd?.billed === 'number', `opdVsIpd.ipd.billed is number: $${charts.opdVsIpd.ipd?.billed}`);

  runTest(Array.isArray(charts.categoryCharges), 'categoryCharges is an array');
  runTest(charts.categoryCharges.length > 0, `categoryCharges has ${charts.categoryCharges.length} charge categories`);

  runTest(charts.aging !== undefined, 'Aging analysis structure exists');
  runTest(typeof charts.aging['0-30']?.amount === 'number', `aging.0-30 amount is number: $${charts.aging['0-30']?.amount}`);
  runTest(typeof charts.aging['31-60']?.amount === 'number', `aging.31-60 amount is number: $${charts.aging['31-60']?.amount}`);
  runTest(typeof charts.aging['61-90']?.amount === 'number', `aging.61-90 amount is number: $${charts.aging['61-90']?.amount}`);
  runTest(typeof charts.aging['90+']?.amount === 'number', `aging.90+ amount is number: $${charts.aging['90+']?.amount}`);

  // Actionable Outstanding & Alerts
  const actionable = dashRes.data?.data?.actionableOutstanding;
  runTest(Array.isArray(actionable), `actionableOutstanding is an array (found ${actionable.length} records)`);

  const alerts = dashRes.data?.data?.alerts;
  runTest(Array.isArray(alerts), `alerts is an array (found ${alerts.length} operational alerts)`);

  // 5. Date Range Variations
  console.log('\n5. Testing Date Range Filter Variations:');
  const ranges = ['yesterday', 'last7days', 'last30days', 'thisMonth'];
  for (const r of ranges) {
    const rangeRes = await makeRequest(`/api/v1/billing/dashboard?range=${r}`, 'GET', null, token);
    runTest(rangeRes.status === 200, `Dashboard filter for range '${r}' returns 200 OK`);
  }
  const customRangeRes = await makeRequest(
    '/api/v1/billing/dashboard?range=custom&startDate=2026-01-01&endDate=2026-12-31',
    'GET',
    null,
    token
  );
  runTest(customRangeRes.status === 200, 'Dashboard filter for range "custom" with dates returns 200 OK');

  // 6. Patient Search for Billing & Service Catalog Autocomplete
  console.log('\n6. Testing Patient Search & Service Catalog Endpoints:');
  const catalogRes = await makeRequest('/api/v1/billing/services/catalog', 'GET', null, token);
  runTest(catalogRes.status === 200, 'GET /api/v1/billing/services/catalog returned 200 OK');
  runTest(Array.isArray(catalogRes.data?.data), `Service catalog returned ${catalogRes.data?.data?.length} standard services`);

  const patSearchRes = await makeRequest('/api/v1/billing/patients/search?query=HMS', 'GET', null, token);
  runTest(patSearchRes.status === 200, 'GET /api/v1/billing/patients/search returned 200 OK');
  runTest(Array.isArray(patSearchRes.data?.data), 'Patient search returned candidate array');

  // 7. Acquire Dedicated Test Patient & Run Invoice Lifecycle
  console.log('\n7. Acquiring Dedicated Patient for Billing Lifecycle:');
  let patientId = null;
  if (patSearchRes.data?.data?.length > 0) {
    patientId = patSearchRes.data.data[0]._id || patSearchRes.data.data[0].id;
    runTest(!!patientId, `Using existing patient from search: ${patientId} (${patSearchRes.data.data[0].fullName || patSearchRes.data.data[0].patientId})`);
  } else {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const patientRes = await makeRequest('/api/v1/reception/patients', 'POST', {
      firstName: 'Bill',
      lastName: `Tester${randomSuffix}`,
      dateOfBirth: '1985-07-30',
      gender: 'male',
      bloodGroup: 'O+',
      phone: `+1555${String(randomSuffix).slice(-7)}`,
      email: `bill.tester.${randomSuffix}@example.org`,
      identification: {
        type: 'Passport',
        number: `PASS-${randomSuffix}`,
      },
      address: {
        street: '100 Financial Way',
        city: 'Cashier City',
        state: 'California',
        postalCode: '90028',
        country: 'USA',
      },
      emergencyContact: {
        name: 'Sarah Tester',
        relation: 'Spouse',
        phone: '+15551234567',
      },
      consent: {
        dataAccuracyConfirmed: true,
        dataStorageConsent: true,
        communicationConsent: true,
      },
    }, token);
    patientId = patientRes.data?.data?.id || patientRes.data?.data?._id;
    runTest(!!patientId, `Registered new test patient ID: ${patientId}`);
  }

  // 8. Create OPD Test Invoice
  console.log('\n8. Testing Invoice Generation (POST /api/v1/billing/invoices):');
  const invoicePayload = {
    patientId,
    billingType: 'OPD',
    departmentName: 'General Medicine',
    doctorName: 'Dr. John Specialist',
    items: [
      {
        description: 'Specialist Outpatient Consultation',
        category: 'Consultation',
        quantity: 1,
        unitPrice: 120,
        total: 120,
      },
      {
        description: 'Complete Blood Count (CBC)',
        category: 'Laboratory',
        quantity: 1,
        unitPrice: 40,
        total: 40,
      },
    ],
    discount: 10,
    tax: 7.5,
    paymentStatus: 'Unpaid',
    notes: 'Standard OPD encounter invoice generated by E2E test suite',
  };

  const createInvRes = await makeRequest('/api/v1/billing/invoices', 'POST', invoicePayload, token);
  runTest(createInvRes.status === 201, `POST /api/v1/billing/invoices created invoice with 201 Created (status ${createInvRes.status})`);
  const createdInvoice = createInvRes.data?.data?.invoice;
  runTest(!!createdInvoice?._id, 'Invoice document has valid MongoDB _id');
  runTest(!!createdInvoice?.invoiceNumber, `Generated Invoice Number: ${createdInvoice?.invoiceNumber}`);
  // Subtotal = 160, Discount = 10, Tax = 7.5, Net = 157.50
  const subtotal = createdInvoice.subtotal !== undefined ? createdInvoice.subtotal : createdInvoice.totalAmount;
  runTest(subtotal === 160, `Subtotal calculated correctly: $${subtotal}`);
  runTest(createdInvoice.discount === 10, `Discount applied correctly: $${createdInvoice.discount}`);
  runTest(createdInvoice.tax === 7.5, `Tax calculated correctly: $${createdInvoice.tax}`);
  runTest(createdInvoice.netAmount === 157.5, `Net Amount calculated correctly: $${createdInvoice.netAmount}`);
  runTest(createdInvoice.paymentStatus === 'Unpaid', `Initial Payment Status is 'Unpaid'`);

  const invoiceId = createdInvoice._id;

  // 9. Query Created Invoice by ID
  console.log('\n9. Testing GET /api/v1/billing/invoices/:id:');
  const getInvRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}`, 'GET', null, token);
  runTest(getInvRes.status === 200, 'GET /api/v1/billing/invoices/:id returned 200 OK');
  runTest(getInvRes.data?.data?.invoiceNumber === createdInvoice.invoiceNumber, 'Retrieved invoiceNumber matches created invoice');

  // 10. Record Partial Payment (50%)
  console.log('\n10. Testing Partial Payment (POST /api/v1/billing/invoices/:id/pay):');
  const partialPayRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/pay`, 'POST', {
    amount: 57.5,
    paymentMethod: 'UPI',
    transactionId: `UPI-TXN-${Date.now()}`,
    notes: 'Partial payment collected via UPI QR code',
  }, token);

  runTest(partialPayRes.status === 200, 'Partial payment collected successfully with 200 OK');
  const partialInv = partialPayRes.data?.data?.invoice;
  runTest(partialInv.paymentStatus === 'Partially Paid', `Payment status transitioned to: '${partialInv.paymentStatus}'`);
  runTest(partialInv.paidAmount === 57.5, `Paid amount is now $${partialInv.paidAmount}`);
  const remainingBal = partialPayRes.data?.data?.balance ?? partialPayRes.data?.data?.remainingDue ?? (partialInv.netAmount - partialInv.paidAmount);
  runTest(remainingBal === 100, `Remaining balance is now $${remainingBal}`);
  runTest(!!partialPayRes.data?.data?.payment?.receiptNumber, `Receipt generated: ${partialPayRes.data?.data?.payment?.receiptNumber}`);

  // 11. Guardrail: Overpayment Prevention
  console.log('\n11. Testing Guardrail: Overpayment Prevention (HTTP 400):');
  const overPayRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/pay`, 'POST', {
    amount: 250, // Balance is only 100
    paymentMethod: 'Cash',
  }, token);
  runTest(overPayRes.status === 400, `Overpayment was rejected with HTTP 400 (status: ${overPayRes.status})`);
  runTest(overPayRes.data?.message?.includes('exceeds outstanding balance') || overPayRes.data?.message?.includes('Overpayment is not permitted'), `Proper rejection message returned: "${overPayRes.data?.message}"`);

  // 12. Record Final Payment (Full settlement)
  console.log('\n12. Testing Full Settlement Payment:');
  const fullPayRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/pay`, 'POST', {
    amount: 100,
    paymentMethod: 'Card',
    transactionId: `CARD-AUTH-${Date.now()}`,
    notes: 'Final balance settlement via POS terminal',
  }, token);

  runTest(fullPayRes.status === 200, 'Final payment recorded with 200 OK');
  const settledInv = fullPayRes.data?.data?.invoice;
  runTest(settledInv.paymentStatus === 'Paid', `Payment status is now: '${settledInv.paymentStatus}'`);
  runTest(settledInv.paidAmount === 157.5, `Total paid amount matches net amount: $${settledInv.paidAmount}`);
  const settledBal = fullPayRes.data?.data?.balance ?? fullPayRes.data?.data?.remainingDue ?? (settledInv.netAmount - settledInv.paidAmount);
  runTest(settledBal === 0, `Remaining balance is exactly $0`);

  // 13. Guardrail: Double Payment on Paid Invoice
  console.log('\n13. Testing Guardrail: Double Payment on Paid Invoice:');
  const doublePayRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/pay`, 'POST', {
    amount: 10,
    paymentMethod: 'Cash',
  }, token);
  runTest(doublePayRes.status === 400, `Payment on already paid invoice was rejected with 400 (status: ${doublePayRes.status})`);

  // 14. Guardrail: Excessive Refund Prevention
  console.log('\n14. Testing Guardrail: Excessive Refund Prevention:');
  const overRefundRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/refund`, 'POST', {
    amount: 500, // Total paid is only 157.50
    reason: 'Incorrect excessive refund test',
  }, token);
  runTest(overRefundRes.status === 400, `Excessive refund rejected with HTTP 400 (status: ${overRefundRes.status})`);

  // 15. Process Valid Refund
  console.log('\n15. Testing Valid Refund (POST /api/v1/billing/invoices/:id/refund):');
  const validRefundRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/refund`, 'POST', {
    amount: 40,
    reason: 'CBC Lab test cancelled as duplicate sample requested earlier',
    paymentMethod: 'Cash',
  }, token);

  runTest(validRefundRes.status === 200, 'Valid refund processed successfully with 200 OK');
  const refundedInv = validRefundRes.data?.data?.invoice;
  runTest(refundedInv.refundHistory?.length > 0, `Refund history has ${refundedInv.refundHistory?.length} record(s)`);
  runTest(refundedInv.refundHistory[0].amount === 40, `Refund amount recorded as $${refundedInv.refundHistory[0].amount}`);
  runTest(!!validRefundRes.data?.data?.refund?.receiptNumber, `Refund receipt generated: ${validRefundRes.data?.data?.refund?.receiptNumber}`);

  // 16. Second Test Invoice for Discount and Cancellation Tests
  console.log('\n16. Creating Second Test Invoice for Concession & Cancellation Tests:');
  const inv2Res = await makeRequest('/api/v1/billing/invoices', 'POST', {
    patientId,
    billingType: 'OPD',
    departmentName: 'Cardiology',
    doctorName: 'Dr. Jane Cardio',
    items: [
      {
        description: 'Standard ECG Recording & Interpretation',
        category: 'Procedure',
        quantity: 1,
        unitPrice: 80,
        total: 80,
      },
    ],
    discount: 0,
    tax: 0,
    paymentStatus: 'Unpaid',
  }, token);

  runTest(inv2Res.status === 201, 'Second test invoice created successfully');
  const inv2Id = inv2Res.data?.data?.invoice?._id;

  // 17. Apply Concession / Discount
  console.log('\n17. Testing Concession / Discount (POST /api/v1/billing/invoices/:id/discount):');
  const discRes = await makeRequest(`/api/v1/billing/invoices/${inv2Id}/discount`, 'POST', {
    discountAmount: 20,
    reason: 'Senior Citizen Institutional Concession',
  }, token);

  runTest(discRes.status === 200, 'Discount applied successfully with 200 OK');
  const discInv = discRes.data?.data?.invoice;
  runTest(discInv.discount === 20, `Discount updated to $${discInv.discount}`);
  runTest(discInv.netAmount === 60, `Net amount recalculated to $${discInv.netAmount}`);
  const discBal = discRes.data?.data?.balance ?? (discInv.netAmount - (discInv.paidAmount || 0));
  runTest(discBal === 60, `Remaining balance updated to $${discBal}`);

  // 18. Cancel Unpaid Invoice
  console.log('\n18. Testing Cancellation of Unpaid Invoice (POST /api/v1/billing/invoices/:id/cancel):');
  const cancelRes = await makeRequest(`/api/v1/billing/invoices/${inv2Id}/cancel`, 'POST', {
    reason: 'Patient requested procedure cancellation prior to consultation',
  }, token);

  runTest(cancelRes.status === 200, 'Unpaid invoice cancelled successfully with 200 OK');
  const cancelledInv = cancelRes.data?.data?.invoice;
  runTest(cancelledInv.paymentStatus === 'Cancelled', `Payment status is now '${cancelledInv.paymentStatus}'`);

  // Guardrail: Attempting to cancel an invoice with payments collected must fail
  console.log('\n19. Testing Guardrail: Cancelling Invoice with Collected Payments Blocked:');
  const cancelPaidRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/cancel`, 'POST', {
    reason: 'Attempting to cancel invoice with collected payments',
  }, token);
  runTest(cancelPaidRes.status === 400, `Cancelling invoice with payments was blocked with 400 (status: ${cancelPaidRes.status})`);

  // 20. Send Payment Reminder Notification
  console.log('\n20. Testing Payment Reminder (POST /api/v1/billing/invoices/:id/reminder):');
  // Create a third test invoice with balance for reminder
  const inv3Res = await makeRequest('/api/v1/billing/invoices', 'POST', {
    patientId,
    billingType: 'OPD',
    departmentName: 'Dermatology',
    doctorName: 'Dr. Skin Expert',
    items: [
      {
        description: 'Dermatology Consultation',
        category: 'Consultation',
        quantity: 1,
        unitPrice: 75,
        total: 75,
      },
    ],
    discount: 0,
    tax: 0,
    paymentStatus: 'Unpaid',
  }, token);

  const inv3Id = inv3Res.data?.data?.invoice?._id;
  const reminderRes = await makeRequest(`/api/v1/billing/invoices/${inv3Id}/reminder`, 'POST', {}, token);
  runTest(reminderRes.status === 200, 'Payment reminder sent successfully with 200 OK');
  runTest(reminderRes.data?.data?.reminderSent === true, 'Reminder confirmed sent in response payload');

  // 21. Query Invoices Directory with Pagination & Search
  console.log('\n21. Testing Invoices Directory (GET /api/v1/billing/invoices):');
  const listInvoicesRes = await makeRequest(
    `/api/v1/billing/invoices?page=1&limit=5&search=${encodeURIComponent(createdInvoice.invoiceNumber)}`,
    'GET',
    null,
    token
  );
  runTest(listInvoicesRes.status === 200, 'GET /api/v1/billing/invoices returned 200 OK');
  runTest(Array.isArray(listInvoicesRes.data?.data?.invoices), 'Invoices list is an array');
  runTest(listInvoicesRes.data?.data?.invoices.length >= 1, `Found matching invoice in search: ${listInvoicesRes.data?.data?.invoices[0]?.invoiceNumber}`);
  runTest(typeof listInvoicesRes.data?.data?.pagination?.total === 'number', `Pagination total: ${listInvoicesRes.data?.data?.pagination?.total}`);

  // 22. Query Transactions Feed with Pagination
  console.log('\n22. Testing Transactions Feed (GET /api/v1/billing/transactions):');
  const txRes = await makeRequest('/api/v1/billing/transactions?page=1&limit=10', 'GET', null, token);
  runTest(txRes.status === 200, 'GET /api/v1/billing/transactions returned 200 OK');
  runTest(Array.isArray(txRes.data?.data?.transactions), 'Transactions stream is an array');
  runTest(txRes.data?.data?.transactions.length > 0, `Transactions stream has ${txRes.data?.data?.transactions.length} records`);
  const firstTx = txRes.data?.data?.transactions[0];
  runTest(!!firstTx.type, `Transaction type: ${firstTx.type}`);
  runTest(typeof firstTx.amount === 'number', `Transaction amount: $${firstTx.amount}`);
  runTest(!!firstTx.receiptNumber, `Receipt number: ${firstTx.receiptNumber}`);

  // 23. Final Re-verification of Dashboard Metrics
  console.log('\n23. Final Re-verification of Dashboard Aggregates:');
  const finalDash = await makeRequest('/api/v1/billing/dashboard?range=today', 'GET', null, token);
  runTest(finalDash.status === 200, 'Final dashboard re-fetch succeeded with 200 OK');
  const finalSummary = finalDash.data?.data?.summary;
  runTest(finalSummary.totalBilling.amount > 0, `Total billed reflects database updates: $${finalSummary.totalBilling.amount}`);
  runTest(finalSummary.totalCollections.amount > 0, `Total collections reflect database updates: $${finalSummary.totalCollections.amount}`);
  runTest(finalSummary.refunds.completedAmount >= 40, `Refunds reflect processed refund: $${finalSummary.refunds.completedAmount}`);

  console.log('\n=============================================================');
  console.log(`🎉 ALL ${passedTests} E2E BILLING DASHBOARD TESTS PASSED WITH 100% SUCCESS!`);
  console.log('=============================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ E2E Verification failed with error:', err);
  process.exit(1);
});
