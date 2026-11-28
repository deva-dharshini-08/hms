/**
 * End-to-End Verification Test Suite for Reception & Front Desk – Billing Coordination
 * 
 * Verifies all 19+ workflow checkpoints against running MongoDB & Express backend:
 * 1.  Receptionist Authentication (JWT login)
 * 2.  GET /api/v1/reception/billing/summary (11 database-driven KPI metrics)
 * 3.  GET /api/v1/reception/billing/search-patient (Multi-identifier patient search, stays, balances)
 * 4.  GET /api/v1/reception/billing/patient-services/:patientId (Billable items from OPD, IPD, Lab, Rad)
 * 5.  POST /api/v1/reception/billing/invoices (Invoice generation with INV-YYMM-XXXX, items, discounts, tax)
 * 6.  Guardrail: Duplicate OPD Invoice Prevention (HTTP 409 Conflict)
 * 7.  GET /api/v1/reception/billing/invoices (Worklist directory, filters, search, pagination)
 * 8.  GET /api/v1/reception/billing/invoices/:id (Detailed itemized breakdown and populated demographics)
 * 9.  POST /api/v1/reception/billing/invoices/:id/pay (Desk payment collection with receipt RCPT-YYMM-XXXX)
 * 10. Guardrail: Overpayment Prevention (HTTP 400 Bad Request)
 * 11. POST /api/v1/reception/billing/invoices/:id/discount (Apply concession with mandatory reason)
 * 12. Guardrail: Inordinate Discount Prevention (HTTP 400)
 * 13. Complete Final Payment & Full Status Transition to "Paid"
 * 14. POST /api/v1/reception/billing/invoices/:id/refund (Process refund with REF-YYMM-XXXX)
 * 15. Guardrail: Excessive Refund Prevention (HTTP 400)
 * 16. POST /api/v1/reception/billing/invoices/:id/reminder (Payment reminder dispatch)
 * 17. Guardrail: Cancellation on Collected Payments Blocked (HTTP 400)
 * 18. POST /api/v1/reception/billing/invoices/:id/cancel (Successful cancellation of unpaid invoice with reason)
 * 19. GET /api/v1/reception/billing/analytics (Trends, category revenue, payment methods, ageing)
 * 20. Re-verify summary metrics for real database persistence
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
function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function runTest(condition, testName) {
  assert(condition, testName);
  passedTests++;
  console.log(`  ✅ [PASS] ${testName}`);
}

async function runTestSuite() {
  console.log('\n=============================================================');
  console.log('HMS Reception & Front Desk – Billing Coordination E2E Verification');
  console.log('=============================================================\n');

  // 1. Authenticate as Receptionist
  console.log('1. Authenticating as Receptionist:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'reception@hms.com',
    password: 'Password123!',
  });
  runTest(loginRes.status === 200, `Login response status is 200 (took ${loginRes.duration}ms)`);
  const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
  runTest(!!token, 'Obtained valid JWT accessToken');

  // 2. GET /billing/summary (11 KPI Metrics)
  console.log('\n2. Testing GET /api/v1/reception/billing/summary (11 KPI Metrics):');
  const summaryRes = await makeRequest('/api/v1/reception/billing/summary', 'GET', null, token);
  runTest(summaryRes.status === 200, 'Billing summary endpoint returned 200 OK');
  const kpis = summaryRes.data?.data?.summary || summaryRes.data?.summary;
  runTest(kpis !== undefined, 'KPI summary payload exists');
  runTest(typeof kpis.totalBillsToday === 'number', `totalBillsToday is a number: ${kpis.totalBillsToday}`);
  runTest(typeof kpis.totalInvoicesGenerated === 'number', `totalInvoicesGenerated is a number: ${kpis.totalInvoicesGenerated}`);
  runTest(typeof kpis.totalAmountBilled === 'number', `totalAmountBilled is a number: ₹${kpis.totalAmountBilled}`);
  runTest(typeof kpis.totalAmountCollected === 'number', `totalAmountCollected is a number: ₹${kpis.totalAmountCollected}`);
  runTest(typeof kpis.pendingPayments === 'number', `pendingPayments is a number: ${kpis.pendingPayments}`);
  runTest(typeof kpis.outstandingBalance === 'number', `outstandingBalance is a number: ₹${kpis.outstandingBalance}`);
  runTest(typeof kpis.partiallyPaidInvoices === 'number', `partiallyPaidInvoices is a number: ${kpis.partiallyPaidInvoices}`);
  runTest(typeof kpis.fullyPaidInvoices === 'number', `fullyPaidInvoices is a number: ${kpis.fullyPaidInvoices}`);
  runTest(typeof kpis.insurancePending === 'number', `insurancePending is a number: ${kpis.insurancePending}`);
  runTest(typeof kpis.refundsPending === 'number', `refundsPending is a number: ${kpis.refundsPending}`);
  runTest(typeof kpis.cancelledInvoices === 'number', `cancelledInvoices is a number: ${kpis.cancelledInvoices}`);

  // 3. Create a dedicated patient for Billing E2E testing
  console.log('\n3. Creating Dedicated Test Patient for Billing Testing:');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const patientPayload = {
    firstName: 'FinTest',
    lastName: `Billing${randomSuffix}`,
    phone: `+9198${Math.floor(10000000 + Math.random() * 90000000)}`,
    email: `fintest.billing${randomSuffix}@testdomain.com`,
    dateOfBirth: '1988-06-14',
    gender: 'female',
    bloodGroup: 'B+',
    address: '44 Bank Street, Financial District',
    emergencyContact: {
      name: 'Robert Billing',
      relation: 'Spouse',
      phone: '+919876543210',
    },
  };

  const createPatientRes = await makeRequest('/api/v1/reception/patients', 'POST', patientPayload, token);
  runTest(createPatientRes.status === 201, 'Dedicated test patient created with status 201');
  const patient = createPatientRes.data?.data || createPatientRes.data?.patient || createPatientRes.data;
  const patientMongoId = patient._id || patient.id;
  runTest(!!patientMongoId, `Patient ID confirmed: ${patient?.patientId} (MongoDB ID: ${patientMongoId})`);
  patient._id = patientMongoId;

  // 4. Testing GET /billing/search-patient
  console.log('\n4. Testing GET /api/v1/reception/billing/search-patient:');
  const searchRes = await makeRequest(
    `/api/v1/reception/billing/search-patient?search=${encodeURIComponent(patient.patientId)}`,
    'GET',
    null,
    token
  );
  runTest(searchRes.status === 200, 'Patient billing search returned 200 OK');
  const foundPatients = searchRes.data?.data?.patients || searchRes.data?.patients || [];
  runTest(foundPatients.length >= 1, 'Found matched test patient in billing lookup');
  const matchedPat = foundPatients[0];
  runTest(matchedPat.patientId === patient.patientId, `Verified matched patient ID: ${matchedPat.patientId}`);
  runTest(typeof matchedPat.outstandingBalance === 'number', `Calculated patient outstanding balance: ₹${matchedPat.outstandingBalance}`);
  runTest(Array.isArray(matchedPat.recentInvoices), 'Patient has recentInvoices array');

  // 5. Testing GET /billing/patient-services/:patientId
  console.log('\n5. Testing GET /api/v1/reception/billing/patient-services/:patientId:');
  const servicesRes = await makeRequest(
    `/api/v1/reception/billing/patient-services/${patient._id}`,
    'GET',
    null,
    token
  );
  runTest(servicesRes.status === 200, 'Billable services endpoint returned 200 OK');
  const billableList = servicesRes.data?.data?.services || servicesRes.data?.services;
  runTest(Array.isArray(billableList), 'Billable services returned as array');

  // 6. Testing POST /billing/invoices (Create Outpatient Invoice with Discount and Tax)
  console.log('\n6. Testing POST /api/v1/reception/billing/invoices (Create OPD Invoice):');
  const opdVisitId = `OPD-TEST-${Date.now().toString().slice(-6)}`;
  const invoicePayload = {
    patientId: patient._id,
    billingType: 'OPD',
    opdVisitId,
    departmentName: 'Cardiology',
    doctorName: 'Dr. Sarah Jenkins',
    items: [
      { description: 'Cardiology Specialist Consultation Fee', category: 'Consultation', quantity: 1, unitPrice: 700, total: 700 },
      { description: 'Electrocardiogram (ECG 12-Lead)', category: 'Procedure', quantity: 1, unitPrice: 400, total: 400 },
      { description: 'Hospital Registration & Facility Fee', category: 'Registration', quantity: 1, unitPrice: 100, total: 100 },
    ],
    discount: 100,
    discountReason: 'First-Visit Concession',
    tax: 50,
    notes: 'Outpatient cardiac evaluation',
  };

  const createInvoiceRes = await makeRequest('/api/v1/reception/billing/invoices', 'POST', invoicePayload, token);
  runTest(createInvoiceRes.status === 201, 'Invoice generated with HTTP 201 Created');
  const invoice = createInvoiceRes.data?.data?.invoice || createInvoiceRes.data?.invoice || createInvoiceRes.data?.data?.bill;
  runTest(!!invoice?.invoiceNumber, `Generated Invoice Number: ${invoice?.invoiceNumber}`);
  runTest(/^INV-\d{4}-\d{4}/.test(invoice.invoiceNumber), 'Invoice number follows INV-YYMM-XXXX format');
  runTest(invoice.totalAmount === 1200, `Calculated Gross Total: ₹${invoice.totalAmount} (Expected 1200)`);
  runTest(invoice.discount === 100, `Recorded Discount: ₹${invoice.discount} (Expected 100)`);
  runTest(invoice.tax === 50, `Recorded Tax: ₹${invoice.tax} (Expected 50)`);
  runTest(invoice.netAmount === 1150, `Calculated Net Amount: ₹${invoice.netAmount} (Expected 1150)`);
  runTest(invoice.paymentStatus === 'Unpaid', 'Initialized payment status to Unpaid');
  runTest(invoice.invoiceStatus === 'Issued', 'Initialized invoice status to Issued');

  // 7. Testing Guardrail: Duplicate OPD Visit Invoice Prevention
  console.log('\n7. Testing Duplicate OPD Visit Invoice Guardrail:');
  const duplicateRes = await makeRequest('/api/v1/reception/billing/invoices', 'POST', invoicePayload, token);
  runTest(duplicateRes.status === 409, 'Duplicate active invoice for same OPD Visit correctly rejected with HTTP 409 Conflict');

  // 8. Testing GET /billing/invoices (Filtering & Search)
  console.log('\n8. Testing GET /api/v1/reception/billing/invoices (Directory Listing & Filters):');
  const listRes = await makeRequest(
    `/api/v1/reception/billing/invoices?search=${encodeURIComponent(invoice.invoiceNumber)}`,
    'GET',
    null,
    token
  );
  runTest(listRes.status === 200, 'Invoices list returned 200 OK');
  const foundList = listRes.data?.data?.bills || listRes.data?.bills || [];
  runTest(foundList.length >= 1, `Found created invoice ${invoice.invoiceNumber} in directory`);
  const foundInvoice = foundList.find((b) => b.invoiceNumber === invoice.invoiceNumber);
  runTest(foundInvoice !== undefined, 'Exact invoice record matched in worklist');
  runTest(foundInvoice.outstanding === 1150, `Outstanding balance matches net amount: ₹${foundInvoice.outstanding}`);

  // 9. Testing GET /billing/invoices/:id (Detailed Breakdown)
  console.log('\n9. Testing GET /api/v1/reception/billing/invoices/:id (Itemized Breakdown):');
  const detailRes = await makeRequest(`/api/v1/reception/billing/invoices/${invoice._id}`, 'GET', null, token);
  runTest(detailRes.status === 200, 'Invoice details endpoint returned 200 OK');
  const detailedBill = detailRes.data?.data?.bill || detailRes.data?.bill;
  runTest(detailedBill.items?.length === 3, `Itemized charges present: ${detailedBill.items?.length} items`);
  runTest(detailedBill.discounts?.length === 1, 'Applied discounts logged in concession history');
  runTest(detailedBill.discounts[0].reason === 'First-Visit Concession', 'Concession reason verified');

  // 10. Testing POST /billing/invoices/:id/pay (Partial Desk Payment Collection)
  console.log('\n10. Testing POST /api/v1/reception/billing/invoices/:id/pay (Partial Payment):');
  const partialPayRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${invoice._id}/pay`,
    'POST',
    {
      amount: 650,
      paymentMethod: 'Cash at Desk',
      reference: 'POS-CASH-001',
      notes: 'Initial partial payment at reception desk',
    },
    token
  );
  runTest(partialPayRes.status === 200, 'Partial payment collected with status 200 OK');
  const receipt = partialPayRes.data?.data?.receipt || partialPayRes.data?.receipt;
  runTest(!!receipt?.receiptNumber, `Generated Official Receipt Number: ${receipt?.receiptNumber}`);
  runTest(/^RCPT-\d{4}-\d{6}/.test(receipt.receiptNumber), 'Receipt number follows RCPT-YYMM-XXXXXX format');
  runTest(receipt.amountPaid === 650, `Recorded payment amount: ₹${receipt.amountPaid}`);
  runTest(receipt.remainingDue === 500, `Calculated remaining due: ₹${receipt.remainingDue} (1150 - 650 = 500)`);

  const updatedAfterPartial = partialPayRes.data?.data?.bill || partialPayRes.data?.bill;
  runTest(updatedAfterPartial.paymentStatus === 'Partially Paid', 'Payment status transitioned to "Partially Paid"');

  // 11. Testing Guardrail: Overpayment Prevention
  console.log('\n11. Testing Overpayment Prevention Guardrail:');
  const overpayRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${invoice._id}/pay`,
    'POST',
    {
      amount: 1000, // Remaining due is only 500
      paymentMethod: 'Cash at Desk',
    },
    token
  );
  runTest(overpayRes.status === 400, 'Payment exceeding outstanding balance correctly rejected with HTTP 400');

  // 12. Testing POST /billing/invoices/:id/discount (Apply Additional Concession)
  console.log('\n12. Testing POST /api/v1/reception/billing/invoices/:id/discount:');
  const applyDiscRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${invoice._id}/discount`,
    'POST',
    {
      discountType: 'Fixed',
      discountValue: 200, // Gross was 1200, now discount becomes 200, net becomes 1200 - 200 + 50 = 1050. Paid 650 -> Remaining due becomes 400
      reason: 'Director Approved Medical Relief',
    },
    token
  );
  runTest(applyDiscRes.status === 200, 'Additional concession applied successfully with status 200 OK');
  const discBill = applyDiscRes.data?.data?.bill || applyDiscRes.data?.bill;
  runTest(discBill.discount === 200, `Updated discount total: ₹${discBill.discount}`);
  runTest(discBill.netAmount === 1050, `Recalculated net amount: ₹${discBill.netAmount}`);

  // 13. Testing Guardrail: Excessive Discount Prevention
  console.log('\n13. Testing Excessive Discount Prevention Guardrail:');
  const excessiveDiscRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${invoice._id}/discount`,
    'POST',
    {
      discountType: 'Fixed',
      discountValue: 1500, // Exceeds gross total 1200
      reason: 'Invalid excessive discount',
    },
    token
  );
  runTest(excessiveDiscRes.status === 400, 'Excessive discount exceeding invoice gross correctly rejected with HTTP 400');

  // 14. Testing Final Payment to Complete Invoice Clearing
  console.log('\n14. Completing Final Balance Payment:');
  const finalPayRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${invoice._id}/pay`,
    'POST',
    {
      amount: 400, // Net 1050 - Paid 650 = Remaining 400
      paymentMethod: 'UPI / QR Code',
      reference: 'UPI-TXN-998811',
      notes: 'Final balance clearance via QR payment',
    },
    token
  );
  runTest(finalPayRes.status === 200, 'Final balance payment collected with status 200 OK');
  const finalReceipt = finalPayRes.data?.data?.receipt || finalPayRes.data?.receipt;
  runTest(finalReceipt.remainingDue === 0, `Invoice completely settled: Remaining due is ₹${finalReceipt.remainingDue}`);
  const finalBill = finalPayRes.data?.data?.bill || finalPayRes.data?.bill;
  runTest(finalBill.paymentStatus === 'Paid', 'Payment status transitioned to "Paid"');

  // 15. Testing POST /billing/invoices/:id/refund (Process Refund on Confirmed Payment)
  console.log('\n15. Testing POST /api/v1/reception/billing/invoices/:id/refund (Refund Processing):');
  const refundRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${invoice._id}/refund`,
    'POST',
    {
      amount: 150,
      reason: 'Patient cancelled procedure portion',
      paymentMethod: 'Cash',
    },
    token
  );
  runTest(refundRes.status === 200, 'Refund processed with status 200 OK');
  const refData = refundRes.data?.data || refundRes.data;
  runTest(!!refData?.refundId, `Generated Refund ID: ${refData?.refundId}`);
  runTest(/^REF-\d{4}-\d{4}/.test(refData.refundId), 'Refund ID follows REF-YYMM-XXXX format');
  runTest(refData.totalRefunded === 150, `Recorded total refund amount: ₹${refData.totalRefunded}`);
  runTest(refData.paymentStatus === 'Partially Refunded', 'Payment status updated to "Partially Refunded"');

  // 16. Testing Guardrail: Excessive Refund Prevention
  console.log('\n16. Testing Excessive Refund Prevention Guardrail:');
  const excessiveRefundRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${invoice._id}/refund`,
    'POST',
    {
      amount: 5000, // Paid was 1050, refunded 150 -> Max refundable is 900
      reason: 'Excessive refund test',
    },
    token
  );
  runTest(excessiveRefundRes.status === 400, 'Refund exceeding paid balance correctly rejected with HTTP 400');

  // 17. Testing POST /billing/invoices/:id/reminder (Payment Reminder)
  console.log('\n17. Testing POST /api/v1/reception/billing/invoices/:id/reminder:');
  const reminderRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${invoice._id}/reminder`,
    'POST',
    {
      channel: 'Email',
      notes: 'Follow-up regarding hospital charges',
    },
    token
  );
  runTest(reminderRes.status === 200, 'Payment reminder dispatched successfully with status 200 OK');

  // 18. Testing Guardrail: Cancellation on Invoice with Payments Blocked
  console.log('\n18. Testing Invoice Cancellation Guardrail on Paid Invoice:');
  const cancelPaidRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${invoice._id}/cancel`,
    'POST',
    { reason: 'Attempt to cancel bill with payments' },
    token
  );
  runTest(cancelPaidRes.status === 400, 'Cancellation of invoice with active collected payments blocked with HTTP 400');

  // 19. Testing Invoice Cancellation on Unpaid Bill
  console.log('\n19. Testing Cancellation Workflow on Fresh Unpaid Invoice:');
  const unpaidBillRes = await makeRequest('/api/v1/reception/billing/invoices', 'POST', {
    patientId: patient._id,
    billingType: 'General',
    items: [{ description: 'Test Hospital Service', category: 'Other', quantity: 1, unitPrice: 300, total: 300 }],
    discount: 0,
    tax: 0,
    notes: 'Unpaid test bill for cancellation',
  }, token);
  runTest(unpaidBillRes.status === 201, 'Created fresh unpaid test invoice');
  const unpaidBill = unpaidBillRes.data?.data?.invoice || unpaidBillRes.data?.invoice || unpaidBillRes.data?.data?.bill;

  const cancelSuccessRes = await makeRequest(
    `/api/v1/reception/billing/invoices/${unpaidBill._id}/cancel`,
    'POST',
    { reason: 'Patient declined optional service registration' },
    token
  );
  runTest(cancelSuccessRes.status === 200, 'Unpaid invoice cancelled successfully with status 200 OK');
  const cancelledBill = cancelSuccessRes.data?.data?.bill || cancelSuccessRes.data?.bill;
  runTest(cancelledBill.paymentStatus === 'Cancelled', 'Payment status updated to Cancelled');
  runTest(cancelledBill.invoiceStatus === 'Cancelled', 'Invoice status updated to Cancelled');

  // 20. Testing GET /billing/analytics
  console.log('\n20. Testing GET /api/v1/reception/billing/analytics:');
  const analyticsRes = await makeRequest('/api/v1/reception/billing/analytics', 'GET', null, token);
  runTest(analyticsRes.status === 200, 'Billing analytics endpoint returned 200 OK');
  const aData = analyticsRes.data?.data || analyticsRes.data;
  runTest(Array.isArray(aData.dailyTrends), 'Daily trends array returned');
  runTest(Array.isArray(aData.categoryRevenue), 'Category revenue breakdown returned');
  runTest(aData.paymentMethods !== undefined, 'Payment methods distribution returned');
  runTest(Array.isArray(aData.ageingAnalysis), 'Receivables ageing analysis returned');

  // 21. Re-verify Summary KPIs to confirm real database updates
  console.log('\n21. Re-verifying Billing Summary Metrics:');
  const finalSummaryRes = await makeRequest('/api/v1/reception/billing/summary', 'GET', null, token);
  runTest(finalSummaryRes.status === 200, 'Re-queried billing summary endpoint');
  const finalKpis = finalSummaryRes.data?.data?.summary || finalSummaryRes.data?.summary;
  runTest(finalKpis.totalInvoicesGenerated >= kpis.totalInvoicesGenerated + 2, 'Total invoices counter incremented in MongoDB');
  runTest(finalKpis.totalAmountCollected >= kpis.totalAmountCollected + 1050, 'Total collected revenue updated in MongoDB');
  runTest(finalKpis.cancelledInvoices >= kpis.cancelledInvoices + 1, 'Cancelled invoices counter incremented in MongoDB');

  console.log('\n=============================================================');
  console.log(`E2E TEST SUITE COMPLETE: ${passedTests} checks passed successfully!`);
  console.log('=============================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ E2E TEST FAILED:', err.message);
  process.exit(1);
});
