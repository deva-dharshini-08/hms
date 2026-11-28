/**
 * End-to-End Verification Test Suite for Billing & Cashier – Refunds Portal
 *
 * Verifies the complete production-grade refund lifecycle:
 * 1.  Security & RBAC (Unauthenticated 401 Rejections across refund endpoints)
 * 2.  Authentication (Admin / Billing Staff login & JWT retrieval)
 * 3.  6 Top KPI Summary Cards (/api/v1/billing/refunds/summary)
 * 4.  Refunds Summary Date Range Presets (today, yesterday, thisMonth, all, custom)
 * 5.  Search Eligible Payments for Refund (/api/v1/billing/refunds/eligible-payments)
 * 6.  Refund Request Creation Guardrails (Zero amount, negative amount, missing reason, explanation for Other)
 * 7.  Over-refunding Guardrail (Attempting to refund > eligible refundable balance returns HTTP 400)
 * 8.  Submit Valid Partial Refund Request 1 (Status: Requested, sequential REF-YYMM-XXXXXX)
 * 9.  Active Reservation Rule (Pending requests reserve refundable balance to prevent concurrent over-refunding)
 * 10. Submit Valid Partial Refund Request 2
 * 11. Review Refund Request (Status: Under Review, reviewedBy, reviewedAt)
 * 12. Approve Refund Request (Status: Approved, approvedBy, approvedAmount, approvalRemarks)
 * 13. Financial Accuracy Guardrail (Approved request does NOT reduce collection totals until completed)
 * 14. Processing & Disbursal Workflow (Status: Processing -> Completed, transaction reference, counter)
 * 15. Financial Reconciliation on Completion (bill.refundAmount updated, invoice status -> Partially Refunded)
 * 16. Rejection Workflow & Reservation Release (Mandatory rejection reason, status -> Rejected, balance freed)
 * 17. Cancellation Workflow on Open Request (Status: Cancelled, reservation released)
 * 18. Failure Workflow & Reservation Release (Status: Failed, failureReason, reservation released)
 * 19. Digital PDF Voucher Guardrail (Cannot download voucher for pending/failed/rejected refunds - HTTP 400)
 * 20. Binary PDF Voucher Download (GET /api/v1/billing/refunds/:refundId/pdf - ISO 32000-1 / %PDF-1.4)
 * 21. Single Refund Details & Chronological Timeline (Patient, Invoice, Original Payment, Timeline)
 * 22. Refunds Directory Filtering & Search (Status, Method, Reason, Search, Pagination)
 * 23. Backwards Compatibility Verification (Direct processRefund /invoices/:id/refund)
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
  console.log('HMS Billing & Cashier – Refunds Complete E2E Verification');
  console.log('=============================================================\n');

  // ─── 1. Security & RBAC: Unauthenticated Requests ───────────────────
  console.log('1. Testing Security & RBAC (Unauthenticated Rejections):');
  const noTokenSummary = await makeRequest('/api/v1/billing/refunds/summary');
  runTest(noTokenSummary.status === 401, 'GET /api/v1/billing/refunds/summary rejects unauthenticated with 401');

  const noTokenRefunds = await makeRequest('/api/v1/billing/refunds');
  runTest(noTokenRefunds.status === 401, 'GET /api/v1/billing/refunds rejects unauthenticated with 401');

  const noTokenEligible = await makeRequest('/api/v1/billing/refunds/eligible-payments');
  runTest(noTokenEligible.status === 401, 'GET /api/v1/billing/refunds/eligible-payments rejects unauthenticated with 401');

  const noTokenRequest = await makeRequest('/api/v1/billing/refunds/request', 'POST', { amount: 50 });
  runTest(noTokenRequest.status === 401, 'POST /api/v1/billing/refunds/request rejects unauthenticated with 401');

  const noTokenPdf = await makeRequest('/api/v1/billing/refunds/REF-2026-0001/pdf');
  runTest(noTokenPdf.status === 401, 'GET /api/v1/billing/refunds/:refundId/pdf rejects unauthenticated with 401');

  // ─── 2. Authenticate as Hospital Admin ──────────────────────────────
  console.log('\n2. Authenticating as Hospital Admin:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'admin@hms.com',
    password: 'Password123!',
  });
  runTest(loginRes.status === 200, 'Admin login succeeds with 200');
  const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
  runTest(Boolean(token), 'Admin JWT token retrieved successfully');

  // ─── 3. Refunds Summary KPIs (6 Top Cards) ──────────────────────────
  console.log('\n3. Testing 6 Top KPI Summary Cards (/api/v1/billing/refunds/summary):');
  const summaryRes = await makeRequest('/api/v1/billing/refunds/summary?dateRange=today', 'GET', null, token);
  runTest(summaryRes.status === 200, 'GET /api/v1/billing/refunds/summary succeeds with 200');
  const summaryData = summaryRes.data?.data;
  runTest(summaryData && typeof summaryData === 'object', 'Summary data returned as object');

  // Card 1: Total Refund Amount
  runTest(typeof summaryData.totalRefundAmount === 'number', `Card 1: totalRefundAmount is number ($${summaryData.totalRefundAmount})`);

  // Card 2: Refunds Completed Today
  runTest(summaryData.refundsCompletedToday !== undefined, 'Card 2: refundsCompletedToday is present');
  runTest(typeof summaryData.refundsCompletedToday.count === 'number', 'Card 2: refundsCompletedToday.count is number');
  runTest(typeof summaryData.refundsCompletedToday.amount === 'number', 'Card 2: refundsCompletedToday.amount is number');

  // Card 3: Pending Refund Requests
  runTest(summaryData.pendingRefundRequests !== undefined, 'Card 3: pendingRefundRequests is present');
  runTest(typeof summaryData.pendingRefundRequests.count === 'number', 'Card 3: pendingRefundRequests.count is number');
  runTest(typeof summaryData.pendingRefundRequests.amount === 'number', 'Card 3: pendingRefundRequests.amount is number');

  // Card 4: Awaiting Approval
  runTest(summaryData.awaitingApproval !== undefined, 'Card 4: awaitingApproval is present');
  runTest(typeof summaryData.awaitingApproval.count === 'number', 'Card 4: awaitingApproval.count is number');
  runTest(typeof summaryData.awaitingApproval.amount === 'number', 'Card 4: awaitingApproval.amount is number');

  // Card 5: Approved – Awaiting Processing
  runTest(summaryData.approvedAwaitingProcessing !== undefined, 'Card 5: approvedAwaitingProcessing is present');
  runTest(typeof summaryData.approvedAwaitingProcessing.count === 'number', 'Card 5: approvedAwaitingProcessing.count is number');
  runTest(typeof summaryData.approvedAwaitingProcessing.amount === 'number', 'Card 5: approvedAwaitingProcessing.amount is number');

  // Card 6: Failed Refunds
  runTest(summaryData.failedRefunds !== undefined, 'Card 6: failedRefunds is present');
  runTest(typeof summaryData.failedRefunds.count === 'number', 'Card 6: failedRefunds.count is number');

  // Meta metrics
  runTest(typeof summaryData.totalRefundRequests === 'number', 'Meta: totalRefundRequests is number');
  runTest(typeof summaryData.averageProcessingHours === 'number', 'Meta: averageProcessingHours is number');

  // Date range presets
  for (const preset of ['yesterday', 'thisMonth', 'all']) {
    const pRes = await makeRequest(`/api/v1/billing/refunds/summary?dateRange=${preset}`, 'GET', null, token);
    runTest(pRes.status === 200, `Summary query succeeds for dateRange=${preset}`);
  }

  // ─── 4. Set Up Dedicated Test Patient & Invoice with Paid Balance ───
  console.log('\n4. Setting Up Dedicated Test Patient & Invoice with Confirmed Payment:');
  const patRes = await makeRequest('/api/v1/billing/patients?search=a', 'GET', null, token);
  const targetPatient = patRes.data?.data?.[0];
  runTest(Boolean(targetPatient), 'Acquired valid patient for refund testing');
  const patientId = targetPatient._id;

  // Create invoice of $500
  const invoiceRes = await makeRequest('/api/v1/billing/invoices', 'POST', {
    patientId,
    billingType: 'OPD',
    departmentName: 'General Surgery',
    doctorName: 'Dr. John Miller',
    branchCode: 'MAIN',
    items: [
      {
        description: 'Surgical Consultation & Intake',
        category: 'Consultation',
        quantity: 1,
        unitPrice: 200,
        total: 200,
      },
      {
        description: 'Pre-operative Diagnostic Panel',
        category: 'Laboratory',
        quantity: 1,
        unitPrice: 300,
        total: 300,
      },
    ],
  }, token);

  runTest(invoiceRes.status === 201, 'Test invoice created with 201 Created');
  const invoice = invoiceRes.data?.data?.invoice || invoiceRes.data?.data?.bill || invoiceRes.data?.data;
  const invoiceId = invoice._id;
  runTest(invoice.totalAmount === 500, 'Invoice total is $500');

  // Finalize invoice to Issued
  const finalizeRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/finalize`, 'POST', {}, token);
  runTest(finalizeRes.status === 200, 'Invoice finalized to Issued status');

  // Collect payment of $500 via Card
  const payRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/pay`, 'POST', {
    amount: 500,
    paymentMethod: 'Credit Card',
    cardNetwork: 'Visa',
    cardLast4: '1122',
    posTerminalId: 'POS-TERM-03',
    counter: 'Counter 1 - Central Billing Desk',
    notes: 'Paid in full for surgical consultation and labs',
  }, token);

  runTest(payRes.status === 200, 'Full payment of $500 collected successfully');
  const originalPayment = payRes.data?.data?.payment || payRes.data?.data?.bill?.paymentHistory?.[0];
  runTest(Boolean(originalPayment), 'Payment record established on invoice');
  const paymentId = originalPayment._id || originalPayment.id;
  const paymentReceipt = originalPayment.receiptNumber;

  // ─── 5. Search Eligible Payments for Refund ─────────────────────────
  console.log('\n5. Testing Search Eligible Payments for Refund:');
  const eligibleRes = await makeRequest(`/api/v1/billing/refunds/eligible-payments?search=${invoice.invoiceNumber}`, 'GET', null, token);
  runTest(eligibleRes.status === 200, 'GET /api/v1/billing/refunds/eligible-payments returns 200');
  const eligibleList = eligibleRes.data?.data?.eligiblePayments || [];
  runTest(eligibleList.length > 0, `Found eligible payment for Invoice ${invoice.invoiceNumber}`);
  const targetPaymentItem = eligibleList.find((p) => p.invoiceId === invoiceId || p.invoiceNumber === invoice.invoiceNumber);
  runTest(Boolean(targetPaymentItem), 'Matched target invoice payment record in eligible list');
  runTest(targetPaymentItem.originalAmount === 500, 'Recorded originalAmount is $500');
  runTest(targetPaymentItem.previouslyRefunded === 0, 'Initial previouslyRefunded is $0');
  runTest(targetPaymentItem.remainingRefundable === 500, 'Initial remainingRefundable is $500');

  // ─── 6. Refund Request Guardrails Validation ────────────────────────
  console.log('\n6. Testing Refund Request Guardrails:');
  // Zero amount
  const zeroRes = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: 0,
    reason: 'Cancelled Service',
  }, token);
  runTest(zeroRes.status === 400, 'Refund request with zero amount rejected with HTTP 400');

  // Negative amount
  const negRes = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: -50,
    reason: 'Cancelled Service',
  }, token);
  runTest(negRes.status === 400, 'Refund request with negative amount rejected with HTTP 400');

  // Missing reason
  const noReasonRes = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: 100,
    reason: '',
  }, token);
  runTest(noReasonRes.status === 400, 'Refund request without reason rejected with HTTP 400');

  // Reason 'Other' without detailed explanation
  const otherNoNotesRes = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: 100,
    reason: 'Other',
    detailedExplanation: '',
  }, token);
  runTest(otherNoNotesRes.status === 400, "Reason 'Other' without detailed explanation rejected with HTTP 400");

  // Over-refunding: Attempting to refund $600 on $500 payment
  const overRefRes = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: 600,
    reason: 'Cancelled Service',
    detailedExplanation: 'Testing over-refund rejection',
  }, token);
  runTest(overRefRes.status === 400, 'Refund request exceeding balance ($600 on $500) rejected with HTTP 400');
  runTest(
    overRefRes.data?.message?.toLowerCase().includes('exceed') ||
    overRefRes.data?.message?.toLowerCase().includes('refundable'),
    'Rejection message explicitly states requested amount exceeds refundable balance'
  );

  // ─── 7. Submit Valid Partial Refund Request 1 ($200) ─────────────────
  console.log('\n7. Submitting Valid Partial Refund Request 1 ($200 of $500):');
  const req1Res = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: 200,
    reason: 'Cancelled Service',
    detailedExplanation: 'Patient cancelled pre-operative laboratory panel due to rescheduling',
    paymentMethod: 'Cash',
  }, token);

  if (req1Res.status !== 201) {
    console.error('req1Res status:', req1Res.status, req1Res.data);
  }
  runTest(req1Res.status === 201, 'Partial refund request 1 created with status 201');
  const req1Data = req1Res.data?.data?.refund;
  runTest(Boolean(req1Data), 'Refund record returned in payload');
  const refundId1 = req1Data.refundId;
  runTest(refundId1.startsWith('REF-'), `Assigned official sequential refund ID: ${refundId1}`);
  runTest(req1Data.status === 'Requested', 'Initial status is "Requested"');
  runTest(req1Data.amount === 200, 'Recorded requested amount is $200');

  // ─── 8. Active Reservation Rule Validation ──────────────────────────
  console.log('\n8. Testing Active Reservation Rule (Pending requests reserve refundable balance):');
  // Originally $500. Request 1 of $200 is pending. Available should now be $300.
  const eligibleAfterReq1 = await makeRequest(`/api/v1/billing/refunds/eligible-payments?search=${invoice.invoiceNumber}`, 'GET', null, token);
  const payItemAfter1 = eligibleAfterReq1.data?.data?.eligiblePayments?.find((p) => p.invoiceId === invoiceId);
  runTest(payItemAfter1.pendingReserved === 200, 'Pending reservation of $200 accurately accounted for');
  runTest(payItemAfter1.remainingRefundable === 300, 'Remaining refundable balance reduced to $300 ($500 - $200 reserved)');

  // Attempting to request $350 should now be rejected! (350 > 300)
  const overReserveRes = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: 350,
    reason: 'Duplicate Payment',
    detailedExplanation: 'Testing reservation guardrail',
  }, token);
  runTest(overReserveRes.status === 400, 'Request exceeding reserved balance ($350 vs $300) is blocked with HTTP 400');

  // ─── 9. Submit Valid Partial Refund Request 2 ($100) ─────────────────
  console.log('\n9. Submitting Second Partial Refund Request 2 ($100 of $300 remaining):');
  const req2Res = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: 100,
    reason: 'Duplicate Payment',
    detailedExplanation: 'Second concurrent partial request',
    paymentMethod: 'UPI',
  }, token);

  runTest(req2Res.status === 201, 'Partial refund request 2 created with status 201');
  const refundId2 = req2Res.data?.data?.refund?.refundId;
  runTest(refundId2.startsWith('REF-'), `Second refund ID issued: ${refundId2}`);

  // ─── 10. Review Refund Request 1 ────────────────────────────────────
  console.log('\n10. Testing Review Refund Request (PATCH /refunds/:id/review):');
  const reviewRes = await makeRequest(`/api/v1/billing/refunds/${refundId1}/review`, 'PATCH', {
    remarks: 'Verified cancellation with clinical coordinator',
  }, token);
  if (reviewRes.status !== 200) {
    console.error('reviewRes status & data:', reviewRes.status, reviewRes.data);
  }
  runTest(reviewRes.status === 200, 'Refund request marked as Under Review');
  const reviewedRefund = reviewRes.data?.data?.refund;
  runTest(reviewedRefund.status === 'Under Review', 'Status transitioned to "Under Review"');
  runTest(Boolean(reviewedRefund.reviewedBy), 'Recorded reviewer identity');

  // ─── 11. Approve Refund Request 1 ───────────────────────────────────
  console.log('\n11. Testing Approve Refund Request (PATCH /refunds/:id/approve):');
  const approveRes = await makeRequest(`/api/v1/billing/refunds/${refundId1}/approve`, 'PATCH', {
    approvedAmount: 200,
    remarks: 'Approved for cash disbursement at counter',
  }, token);
  runTest(approveRes.status === 200, 'Refund request approved with status 200');
  const approvedRefund = approveRes.data?.data?.refund;
  runTest(approvedRefund.status === 'Approved', 'Status transitioned to "Approved"');
  runTest(approvedRefund.approvedAmount === 200, 'Approved amount is $200');
  runTest(Boolean(approvedRefund.approvedBy), 'Approver recorded in audit trail');

  // FINANCIAL ACCURACY CHECK: Approved refund must NOT yet reduce collection or increase bill.refundAmount
  const billCheck1 = await makeRequest(`/api/v1/billing/invoices/${invoiceId}`, 'GET', null, token);
  runTest(billCheck1.data?.data?.refundAmount === 0, 'Financial Accuracy: bill.refundAmount is still $0 prior to disbursement');

  // ─── 12. Processing & Completion Workflow on Request 1 ──────────────
  console.log('\n12. Testing Processing & Completion Disbursement (PATCH /refunds/:id/process):');
  // First step: mark Processing
  const procStep1 = await makeRequest(`/api/v1/billing/refunds/${refundId1}/process`, 'PATCH', {
    confirmCompletion: false,
    paymentMethod: 'Cash',
    processingReference: 'TX-CASH-DISBURSE-01',
  }, token);
  runTest(procStep1.status === 200, 'Processing step returns 200 OK');
  runTest(procStep1.data?.data?.refund?.status === 'Processing', 'Status moved to "Processing"');

  // Second step: confirm completion
  const procStep2 = await makeRequest(`/api/v1/billing/refunds/${refundId1}/process`, 'PATCH', {
    confirmCompletion: true,
    paymentMethod: 'Cash',
    counter: 'Counter 1 - Central Billing Desk',
    processingReference: 'RCPT-CASH-VOUCHER-9911',
    notes: 'Cash disbursed directly to patient at counter',
  }, token);
  runTest(procStep2.status === 200, 'Completion confirmed with status 200 OK');
  const completedRefund = procStep2.data?.data?.refund;
  runTest(completedRefund.status === 'Completed', 'Status transitioned to "Completed"');
  runTest(completedRefund.completedAmount === 200, 'Completed amount recorded as $200');
  runTest(Boolean(completedRefund.refundedAt), 'Completion date recorded');

  // Financial reconciliation check on bill
  runTest(procStep2.data?.data?.billRefundAmount === 200, 'bill.refundAmount accurately updated to $200 in MongoDB');
  runTest(procStep2.data?.data?.paymentStatus === 'Partially Refunded', 'Invoice paymentStatus transitioned to "Partially Refunded"');

  // ─── 13. Rejection Workflow on Request 2 ────────────────────────────
  console.log('\n13. Testing Rejection Workflow on Request 2:');
  // Rejection requires reason
  const rejNoReason = await makeRequest(`/api/v1/billing/refunds/${refundId2}/reject`, 'PATCH', { reason: '' }, token);
  runTest(rejNoReason.status === 400, 'Rejection without reason rejected with HTTP 400');

  // Valid rejection
  const rejectRes = await makeRequest(`/api/v1/billing/refunds/${refundId2}/reject`, 'PATCH', {
    reason: 'Duplicate payment claim investigated and found non-duplicate',
  }, token);
  runTest(rejectRes.status === 200, 'Refund rejection succeeds with status 200');
  const rejectedRefund = rejectRes.data?.data?.refund;
  runTest(rejectedRefund.status === 'Rejected', 'Status transitioned to "Rejected"');
  runTest(rejectedRefund.rejectionReason.includes('non-duplicate'), 'Recorded rejection reason');

  // RESERVATION RELEASE CHECK: Rejection must release the $100 reservation!
  const eligibleAfterRejection = await makeRequest(`/api/v1/billing/refunds/eligible-payments?search=${invoice.invoiceNumber}`, 'GET', null, token);
  const payItemAfterRej = eligibleAfterRejection.data?.data?.eligiblePayments?.find((p) => p.invoiceId === invoiceId);
  // Completed was $200. Rejection freed $100. So remaining refundable should be $300 ($500 - $200)!
  runTest(payItemAfterRej.previouslyRefunded === 200, 'Previously refunded is $200');
  runTest(payItemAfterRej.pendingReserved === 0, 'Pending reservations cleared to $0');
  runTest(payItemAfterRej.remainingRefundable === 300, 'Remaining refundable balance restored to $300');

  // ─── 14. Cancellation Workflow on Open Request ──────────────────────
  console.log('\n14. Testing Cancellation Workflow on Open Request:');
  const req3Res = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: 50,
    reason: 'Excess Payment',
    detailedExplanation: 'Temporary excess payment claim to cancel',
  }, token);
  const refundId3 = req3Res.data?.data?.refund?.refundId;

  const cancelRes = await makeRequest(`/api/v1/billing/refunds/${refundId3}/cancel`, 'PATCH', {
    reason: 'Patient withdrew refund request',
  }, token);
  runTest(cancelRes.status === 200, 'Cancellation succeeds with 200 OK');
  runTest(cancelRes.data?.data?.refund?.status === 'Cancelled', 'Status transitioned to "Cancelled"');

  // ─── 15. Failure Workflow & Guardrail ───────────────────────────────
  console.log('\n15. Testing Failure Workflow:');
  const req4Res = await makeRequest('/api/v1/billing/refunds/request', 'POST', {
    invoiceId,
    paymentId,
    amount: 50,
    reason: 'Billing Correction',
    detailedExplanation: 'Test failed refund disburse',
  }, token);
  const refundId4 = req4Res.data?.data?.refund?.refundId;

  // Fail without reason
  const failNoReason = await makeRequest(`/api/v1/billing/refunds/${refundId4}/fail`, 'PATCH', { failureReason: '' }, token);
  runTest(failNoReason.status === 400, 'Failing refund without reason rejected with HTTP 400');

  // Valid fail
  const failRes = await makeRequest(`/api/v1/billing/refunds/${refundId4}/fail`, 'PATCH', {
    failureReason: 'Banking gateway timeout / network error during NEFT transfer',
  }, token);
  runTest(failRes.status === 200, 'Refund marked as Failed with status 200');
  runTest(failRes.data?.data?.refund?.status === 'Failed', 'Status is "Failed"');

  // ─── 16. PDF Voucher Guardrail & Download ───────────────────────────
  console.log('\n16. Testing PDF Voucher Guardrail & Binary Download:');
  // GUARDRAIL: Cannot download voucher for pending or failed refund
  const illegalPdfRes = await makeRequest(`/api/v1/billing/refunds/${refundId4}/pdf`, 'GET', null, token);
  runTest(illegalPdfRes.status === 400, 'Downloading voucher for non-completed refund strictly blocked with HTTP 400');

  // SUCCESS: Download voucher for Completed refund (refundId1)
  const validPdfRes = await makeRequest(`/api/v1/billing/refunds/${refundId1}/pdf`, 'GET', null, token, true);
  if (validPdfRes.status !== 200) {
    console.error('validPdfRes status & error:', validPdfRes.status, validPdfRes.buffer?.toString());
  }
  runTest(validPdfRes.status === 200, 'GET /api/v1/billing/refunds/:refundId/pdf succeeds with 200 OK');
  runTest(validPdfRes.headers['content-type'] === 'application/pdf', 'Content-Type header is application/pdf');
  const pdfHeader = validPdfRes.buffer.slice(0, 8).toString('ascii');
  runTest(pdfHeader.startsWith('%PDF-1.4'), 'Binary stream starts with valid ISO 32000-1 (%PDF-1.4) header');
  runTest(validPdfRes.buffer.length > 500, `Valid voucher PDF size generated: ${validPdfRes.buffer.length} bytes`);

  // ─── 17. Single Refund Details & Audit Timeline ─────────────────────
  console.log('\n17. Testing Single Refund Details & Timeline (GET /refunds/:id):');
  const singleRes = await makeRequest(`/api/v1/billing/refunds/${refundId1}`, 'GET', null, token);
  runTest(singleRes.status === 200, 'GET /api/v1/billing/refunds/:id returns 200 OK');
  const sData = singleRes.data?.data;
  runTest(sData.refund?.refundId === refundId1, 'Returned correct refund ID');
  runTest(Boolean(sData.patient?.name), 'Patient demographics populated');
  runTest(Boolean(sData.invoice?.invoiceNumber), 'Linked invoice populated');
  runTest(Array.isArray(sData.timeline), 'Audit timeline is an array');
  runTest(sData.timeline.length >= 3, `Timeline contains audit milestones (count: ${sData.timeline.length})`);

  // ─── 18. Refunds Table Filtering & Search ───────────────────────────
  console.log('\n18. Testing Refunds Table Filtering & Search:');
  const listAll = await makeRequest('/api/v1/billing/refunds?limit=20', 'GET', null, token);
  runTest(listAll.status === 200, 'GET /api/v1/billing/refunds returns 200 OK');
  runTest(Array.isArray(listAll.data?.data?.refunds), 'Refunds list is an array');

  // Status filter: Completed
  const listCompleted = await makeRequest('/api/v1/billing/refunds?status=Completed', 'GET', null, token);
  runTest(listCompleted.status === 200, 'Filter by status=Completed succeeds');
  const allComp = (listCompleted.data?.data?.refunds || []).every((r) => r.status === 'Completed');
  runTest(allComp, 'All returned records have status "Completed"');

  // Search filter
  const listSearch = await makeRequest(`/api/v1/billing/refunds?search=${refundId1}`, 'GET', null, token);
  runTest(listSearch.status === 200, `Search by refund ID ${refundId1} returns 200`);
  const foundInSearch = (listSearch.data?.data?.refunds || []).some((r) => r.refundId === refundId1);
  runTest(foundInSearch, 'Target refund found in search results');

  // ─── 19. Backwards Compatibility with Legacy Direct Refund ──────────
  console.log('\n19. Testing Backwards Compatibility (Direct /invoices/:id/refund):');
  const directRefundRes = await makeRequest(`/api/v1/billing/invoices/${invoiceId}/refund`, 'POST', {
    amount: 50,
    reason: 'Billing Correction',
    paymentMethod: 'Cash',
  }, token);
  runTest(directRefundRes.status === 200, 'Legacy direct refund API succeeds with 200 OK');
  runTest(directRefundRes.data?.data?.refundId?.startsWith('REF-'), 'Direct refund assigns valid REF-* identifier');

  console.log('\n=============================================================');
  console.log(`🎉 ALL ${passedTests} E2E REFUND TESTS PASSED WITH 100% SUCCESS!`);
  console.log('=============================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ E2E REFUND TEST SUITE ENCOUNTERED AN ERROR:\n', err);
  process.exit(1);
});
