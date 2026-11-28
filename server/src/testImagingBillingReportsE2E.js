/**
 * End-to-End Test Suite for Radiology & Imaging – Imaging Billing & Reports Module
 * 
 * Verifies:
 * 1. Imaging Service Charges from Configuration (HospitalSetting.services & charges)
 * 2. 11 Dynamic Summary KPI Cards (database-driven calculations without mock data)
 * 3. Invoice Generation with Itemized Breakdown, Discounts & Taxes (createImagingInvoice)
 * 4. Duplicate Billing Prevention (returns existing bill with HTTP 200)
 * 5. Comprehensive 19+ Column Worklist Table with Multi-Criteria & Quick Card Filtering (getBillingInvoices)
 * 6. Detailed Invoice Inspection by ID with Populated Demographics & Audit History (getBillingInvoiceById)
 * 7. Payment Recording with Non-Overpayment Validation & Receipt Generation (recordBillingPayment)
 * 8. Partial Payment Installments & Automatic Status Transition to "Paid"
 * 9. Printable Official Invoice Sheet & Payment Receipt Data (getBillingInvoicePrint, getBillingReceiptPrint)
 * 10. Authorized Discount Application with Mandatory Reason (applyBillingDiscount)
 * 11. Strict Refund Management with Eligible Paid Boundary Enforcement (processBillingRefund)
 * 12. Invoice Cancellation Workflow with Unrefunded Collections Protection (cancelBillingInvoice)
 * 13. Payment Reminder Notification Dispatch (sendPaymentReminder)
 * 14. Financial Reports & Analytics (daily trends, modality breakdown, ageing analysis, payment methods)
 * 15. Patient Portal Access Isolation & IDOR Protection
 * 16. Audit Log Persistence for All Sensitive Financial Operations
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hms';

const Bill = require('./models/Bill');
const RadiologyReport = require('./models/RadiologyReport');
const HospitalSetting = require('./models/HospitalSetting');
const User = require('./models/User');
const Role = require('./models/Role');
const Notification = require('./models/Notification');
const AuditLog = require('./models/AuditLog');
const radiologyController = require('./controllers/radiology.controller');

let testPatient = null;
let otherPatient = null;
let testDoctor = null;
let billingStaff = null;
let createdStudy = null;
let createdInvoice = null;

const results = { passed: 0, failed: 0, tests: [] };

function assert(condition, message) {
  if (condition) {
    results.passed++;
    results.tests.push({ status: 'PASS', message });
    console.log(`  ✓ PASS: ${message}`);
  } else {
    results.failed++;
    results.tests.push({ status: 'FAIL', message });
    console.error(`  ✗ FAIL: ${message}`);
  }
}

function mockResponse() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

async function runTests() {
  console.log('===============================================================');
  console.log('   STARTING IMAGING BILLING & REPORTS E2E TEST SUITE');
  console.log('===============================================================');

  try {
    await mongoose.connect(MONGO_URI);
    console.log('✓ Connected to MongoDB:', mongoose.connection.name);

    // ── 0. Setup Fixtures ──────────────────────────────────────────
    testPatient = await User.findOne({ roleName: 'PATIENT' });
    if (!testPatient) {
      let patientRole = await Role.findOne({ name: 'PATIENT' });
      testPatient = await User.create({
        firstName: 'Arthur',
        lastName: 'Billington',
        email: `arthur.bill.${Date.now()}@test.org`,
        password: 'Password123!',
        role: patientRole ? patientRole._id : new mongoose.Types.ObjectId(),
        roleName: 'PATIENT',
        patientId: `PAT-${Date.now().toString().slice(-5)}`,
        phone: '555-0188',
        gender: 'male',
      });
    }

    otherPatient = await User.create({
      firstName: 'Elena',
      lastName: 'Strangerson',
      email: `elena.stranger.${Date.now()}@test.org`,
      password: 'Password123!',
      role: testPatient.role,
      roleName: 'PATIENT',
      patientId: `PAT-STRANGER-${Date.now().toString().slice(-4)}`,
      phone: '555-0999',
    });

    testDoctor = await User.findOne({ roleName: 'DOCTOR' });
    if (!testDoctor) {
      let doctorRole = await Role.findOne({ name: 'DOCTOR' });
      testDoctor = await User.create({
        firstName: 'Sarah',
        lastName: 'Conner',
        email: `dr.conner.${Date.now()}@test.org`,
        password: 'Password123!',
        role: doctorRole ? doctorRole._id : new mongoose.Types.ObjectId(),
        roleName: 'DOCTOR',
        department: 'Radiology',
      });
    }

    billingStaff = await User.findOne({
      $or: [{ roleName: 'HOSPITAL_ADMIN' }, { roleName: 'SUPER_ADMIN' }, { roleName: 'RADIOLOGY_STAFF' }],
    });
    if (!billingStaff) {
      billingStaff = testDoctor;
    }

    let hospital = await HospitalSetting.findOne();
    if (!hospital) {
      hospital = await HospitalSetting.create({
        hospitalName: 'HMS Medical Center',
        currency: 'USD',
        currencySymbol: '$',
      });
    }

    // ── 1. Testing Configured Imaging Services & Charges ──────────
    console.log('\n--- 1. Testing Imaging Service & Charge Configuration (getConfiguredServices) ---');
    {
      const req = { user: billingStaff, query: {} };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.getConfiguredServices(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'getConfiguredServices executed without error');
      assert(res.statusCode === 200, 'getConfiguredServices returned HTTP 200');
      assert(res.body && res.body.success === true, 'Response body success is true');
      assert(Array.isArray(res.body.data), 'Configured services returned as array');
      assert(res.body.data.length >= 4, 'Standard radiology services catalog populated');

      const chestXray = res.body.data.find((s) => s.code?.includes('XRAY') || s.name?.includes('X-Ray'));
      assert(Boolean(chestXray), 'Found configured Chest X-Ray service charge');
      assert(typeof chestXray.charge === 'number' && chestXray.charge > 0, 'Configured price is numeric and non-zero');
      console.log(`    Configured Service: ${chestXray.name} (${chestXray.code}) = $${chestXray.charge}`);
    }

    // ── 2. Testing 11 Dynamic Summary KPI Cards ────────────────────
    console.log('\n--- 2. Testing 11 Dynamic Summary KPI Cards (getBillingSummary) ---');
    {
      const req = { user: billingStaff, query: {} };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.getBillingSummary(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'getBillingSummary executed without error');
      assert(res.statusCode === 200, 'getBillingSummary returned HTTP 200');
      assert(res.body && res.body.success === true, 'getBillingSummary returned success: true');

      const kpi = res.body.data;
      assert(typeof kpi.totalRevenue === 'number', 'Card 1: totalRevenue is numeric');
      assert(typeof kpi.todayRevenue === 'number', 'Card 2: todayRevenue is numeric');
      assert(typeof kpi.thisMonthRevenue === 'number', 'Card 3: thisMonthRevenue is numeric');
      assert(typeof kpi.totalInvoices === 'number', 'Card 4: totalInvoices is numeric');
      assert(typeof kpi.paidInvoices === 'number', 'Card 5: paidInvoices is numeric');
      assert(typeof kpi.partiallyPaidInvoices === 'number', 'Card 6: partiallyPaidInvoices is numeric');
      assert(typeof kpi.unpaidInvoices === 'number', 'Card 7: unpaidInvoices is numeric');
      assert(typeof kpi.overdueInvoices === 'number', 'Card 8: overdueInvoices is numeric');
      assert(typeof kpi.pendingPayments === 'number', 'Card 9: pendingPayments is numeric');
      assert(typeof kpi.refundsCount === 'number', 'Card 10: refundsCount is numeric');
      assert(typeof kpi.outstandingAmount === 'number', 'Card 11: outstandingAmount is numeric');
      assert(typeof kpi.collectionRate === 'number', 'Efficiency metric collectionRate is numeric');
      assert(typeof kpi.modalityRevenue === 'object', 'Modality revenue breakdown dictionary present');

      console.log('    Summary Snapshot:', {
        totalRevenue: kpi.totalRevenue,
        totalInvoices: kpi.totalInvoices,
        paidInvoices: kpi.paidInvoices,
        outstandingAmount: kpi.outstandingAmount,
      });
    }

    // ── 3. Create Completed Study & Generate Invoice ───────────────
    console.log('\n--- 3. Testing Invoice Generation (createImagingInvoice) ---');
    {
      createdStudy = await RadiologyReport.create({
        patient: testPatient._id,
        patientId: testPatient.patientId,
        patientName: `${testPatient.firstName} ${testPatient.lastName}`,
        doctor: testDoctor._id,
        doctorName: `Dr. ${testDoctor.firstName} ${testDoctor.lastName}`,
        department: 'Radiology',
        examinationName: 'Brain MRI With / Without Contrast',
        modality: 'MRI',
        studyType: 'Brain MRI',
        priority: 'Urgent',
        status: 'Completed',
        studyCompletedAt: new Date(),
        hospitalBranch: 'MAIN-01',
      });

      const req = {
        user: billingStaff,
        body: {
          reportId: createdStudy._id.toString(),
          items: [
            { description: 'Brain MRI Multiplanar Acquisition', category: 'Radiology', unitPrice: 400, quantity: 1, totalPrice: 400 },
            { description: 'IV Gadolinium Contrast Media & Admin', category: 'Radiology', unitPrice: 80, quantity: 1, totalPrice: 80 },
            { description: 'Senior Radiologist Professional Interpretation', category: 'Radiology', unitPrice: 70, quantity: 1, totalPrice: 70 },
          ],
          discount: 50,
          discountReason: 'Clinical study discount voucher',
          tax: 15,
          paymentStatus: 'Pending',
          notes: 'Emergency diagnostic protocol with IV contrast',
        },
      };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.createImagingInvoice(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'createImagingInvoice executed without error');
      assert(res.statusCode === 201, 'createImagingInvoice returned HTTP 201 Created');
      assert(res.body && res.body.success === true, 'Response body success is true');

      createdInvoice = res.body.data;
      assert(Boolean(createdInvoice.invoiceNumber), `Generated unique invoice number: ${createdInvoice.invoiceNumber}`);
      assert(createdInvoice.totalAmount === 550, 'Subtotal correctly sums itemized line items (400 + 80 + 70 = 550)');
      assert(createdInvoice.discount === 50, 'Applied discount of $50');
      assert(createdInvoice.tax === 15, 'Applied tax of $15');
      assert(createdInvoice.netAmount === 515, 'Net amount accurately computed (550 - 50 + 15 = 515)');
      assert(createdInvoice.paidAmount === 0, 'Initial paid amount is 0');
      assert(createdInvoice.paymentStatus === 'Pending', 'Initial paymentStatus is Pending');
      assert(createdInvoice.modality === 'MRI', 'Preserved modality reference');
      assert(createdInvoice.branchCode === 'MAIN-01', 'Preserved branch reference');

      // Verify study status synchronization
      const updatedStudy = await RadiologyReport.findById(createdStudy._id);
      assert(updatedStudy.bill?.toString() === createdInvoice._id.toString(), 'Linked RadiologyReport.bill matches invoice ID');
      assert(updatedStudy.billingStatus === 'Billed', 'Linked RadiologyReport.billingStatus updated to "Billed"');
      assert(updatedStudy.invoiceReference === createdInvoice.invoiceNumber, 'Linked RadiologyReport.invoiceReference saved');
    }

    // ── 4. Duplicate Billing Prevention ────────────────────────────
    console.log('\n--- 4. Testing Duplicate Billing Prevention ---');
    {
      const req = {
        user: billingStaff,
        body: {
          reportId: createdStudy._id.toString(),
          amount: 550,
        },
      };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.createImagingInvoice(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'Duplicate invoice check executed without error');
      assert(res.statusCode === 200, 'Duplicate request returned HTTP 200 (Existing invoice)');
      assert(res.body.alreadyBilled === true, 'alreadyBilled flag is true');
      assert(res.body.data.invoiceNumber === createdInvoice.invoiceNumber, 'Returned existing invoice instead of creating duplicate');
    }

    // ── 5. Testing 19-Column Worklist Query & Filtering ────────────
    console.log('\n--- 5. Testing 19-Column Worklist & Multi-Criteria Filtering (getBillingInvoices) ---');
    {
      const req = {
        user: billingStaff,
        query: {
          search: createdInvoice.invoiceNumber,
          page: 1,
          limit: 10,
        },
      };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.getBillingInvoices(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'getBillingInvoices executed without error');
      assert(res.statusCode === 200, 'getBillingInvoices returned HTTP 200');
      assert(res.body.success === true, 'Response body success is true');
      assert(Array.isArray(res.body.data), 'Invoices returned as array');
      assert(res.body.data.length >= 1, 'Search by invoice number returned matching invoice');

      const inv = res.body.data.find((b) => b.invoiceNumber === createdInvoice.invoiceNumber);
      assert(Boolean(inv), 'Created invoice present in returned worklist');
      assert(Boolean(inv.invoiceId), 'Col 1: invoiceId present');
      assert(Boolean(inv.patientId), 'Col 2: patientId present');
      assert(Boolean(inv.patientName), 'Col 3: patientName present');
      assert(Boolean(inv.requestId), 'Col 4: requestId present');
      assert(Boolean(inv.studyId !== undefined), 'Col 5: studyId present');
      assert(Boolean(inv.appointmentId !== undefined), 'Col 6: appointmentId present');
      assert(inv.modality === 'MRI', 'Col 7: modality matches MRI');
      assert(Boolean(inv.procedureName), 'Col 8: procedureName present');
      assert(inv.branch === 'MAIN-01', 'Col 9: branch matches MAIN-01');
      assert(Boolean(inv.invoiceDate), 'Col 10: invoiceDate present');
      assert(Boolean(inv.dueDate), 'Col 11: dueDate present');
      assert(inv.totalAmount === 550, 'Col 12: totalAmount matches 550');
      assert(inv.discount === 50, 'Col 13: discount matches 50');
      assert(inv.tax === 15, 'Col 14: tax matches 15');
      assert(inv.netAmount === 515, 'Col 15: netAmount matches 515');
      assert(inv.paidAmount === 0, 'Col 16: paidAmount matches 0');
      assert(inv.outstandingAmount === 515, 'Col 17: outstandingAmount matches 515');
      assert(inv.paymentStatus === 'Pending', 'Col 18: paymentStatus matches Pending');
      assert(inv.invoiceStatus === 'Issued', 'Col 19: invoiceStatus matches Issued');
      assert(Boolean(res.body.summary), 'Summary payload attached to list response');
    }

    // ── 6. Single Invoice Details (getBillingInvoiceById) ───────────
    console.log('\n--- 6. Testing Single Invoice Inspection (getBillingInvoiceById) ---');
    {
      const req = { user: billingStaff, params: { id: createdInvoice._id.toString() } };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.getBillingInvoiceById(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'getBillingInvoiceById executed without error');
      assert(res.statusCode === 200, 'getBillingInvoiceById returned HTTP 200');
      assert(res.body.data._id.toString() === createdInvoice._id.toString(), 'Returned matching invoice document');
      assert(Boolean(res.body.data.patient), 'Patient demographics populated');
      assert(Array.isArray(res.body.data.items), 'Line items populated');
      assert(Array.isArray(res.body.data.auditLogs), 'Audit logs history attached');
    }

    // ── 7. Overpayment Protection ──────────────────────────────────
    console.log('\n--- 7. Testing Overpayment Protection ---');
    {
      const req = {
        user: billingStaff,
        body: {
          invoiceId: createdInvoice._id.toString(),
          amount: 600, // Net amount is 515 -> should reject
          paymentMethod: 'Cash',
        },
      };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.recordBillingPayment(req, res, (err) => { nextErr = err; });

      assert(Boolean(nextErr), 'Overpayment was rejected by error middleware');
      assert(nextErr.statusCode === 400, 'Rejected with HTTP 400 Bad Request');
      assert(nextErr.message.includes('exceeds'), 'Rejection error states payment exceeds outstanding balance');
    }

    // ── 8. Partial Payment Installment (recordBillingPayment) ──────
    console.log('\n--- 8. Testing Partial Payment Installment ---');
    {
      const req = {
        user: billingStaff,
        body: {
          invoiceId: createdInvoice._id.toString(),
          amount: 200,
          paymentMethod: 'Credit Card',
          transactionId: 'TXN-CARD-PARTIAL-001',
          notes: 'First installment by credit card',
        },
      };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.recordBillingPayment(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'recordBillingPayment executed without error');
      assert(res.statusCode === 200, 'recordBillingPayment returned HTTP 200');
      assert(res.body.data.paidAmount === 200, 'Paid amount updated to 200');
      assert(res.body.data.paymentStatus === 'Partially Paid', 'Status updated to "Partially Paid"');
      assert(Boolean(res.body.receipt), 'Payment receipt object returned');
      assert(Boolean(res.body.receipt.receiptNumber), `Generated receipt number: ${res.body.receipt.receiptNumber}`);

      // Verify study status synchronization
      const updatedStudy = await RadiologyReport.findById(createdStudy._id);
      assert(updatedStudy.billingStatus === 'Partially Paid', 'RadiologyReport.billingStatus synced to "Partially Paid"');
    }

    // ── 9. Final Payment Installment to Full Settlement ────────────
    console.log('\n--- 9. Testing Final Payment Installment to Full Settlement ---');
    {
      const remainingDue = 515 - 200; // 315
      const req = {
        user: billingStaff,
        body: {
          invoiceId: createdInvoice._id.toString(),
          amount: remainingDue,
          paymentMethod: 'UPI',
          transactionId: 'TXN-UPI-FINAL-002',
          notes: 'Full balance settlement via UPI',
        },
      };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.recordBillingPayment(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'Final payment recorded without error');
      assert(res.statusCode === 200, 'Returned HTTP 200');
      assert(res.body.data.paidAmount === 515, 'Total paid matches net amount 515');
      assert(res.body.data.paymentStatus === 'Paid', 'Status updated to "Paid" in full');
      assert(res.body.data.invoiceStatus === 'Paid', 'Invoice status updated to "Paid"');

      // Verify study status synchronization
      const updatedStudy = await RadiologyReport.findById(createdStudy._id);
      assert(updatedStudy.billingStatus === 'Paid', 'RadiologyReport.billingStatus synced to "Paid"');
    }

    // ── 10. Printable Official Diagnostic Invoice & Receipt Data ───
    console.log('\n--- 10. Testing Printable Invoice & Receipt Data ---');
    {
      // Invoice Print
      const reqPrint = { user: billingStaff, params: { id: createdInvoice._id.toString() } };
      const resPrint = mockResponse();
      let nextErrPrint = null;

      await radiologyController.getBillingInvoicePrint(reqPrint, resPrint, (err) => { nextErrPrint = err; });

      assert(!nextErrPrint, 'getBillingInvoicePrint executed without error');
      assert(resPrint.statusCode === 200, 'getBillingInvoicePrint returned HTTP 200');
      assert(Boolean(resPrint.body.data.hospital?.name), 'Hospital branding details present');
      assert(Boolean(resPrint.body.data.patient?.name), 'Patient demographic details present');
      assert(resPrint.body.data.invoice?.watermark === 'PAID IN FULL', 'Watermark correctly reflects "PAID IN FULL"');
      assert(resPrint.body.data.invoice?.balanceDue === 0, 'Print sheet reflects zero balance due');

      // Receipt Print
      const receiptId = resPrint.body.data.receipts[0]?.receiptNumber;
      const reqReceipt = { user: billingStaff, params: { id: createdInvoice._id.toString(), receiptId } };
      const resReceipt = mockResponse();
      let nextErrReceipt = null;

      await radiologyController.getBillingReceiptPrint(reqReceipt, resReceipt, (err) => { nextErrReceipt = err; });

      assert(!nextErrReceipt, 'getBillingReceiptPrint executed without error');
      assert(resReceipt.statusCode === 200, 'getBillingReceiptPrint returned HTTP 200');
      assert(resReceipt.body.data.receipt?.receiptNumber === receiptId, 'Receipt details returned for matching receipt number');
      assert(Boolean(resReceipt.body.data.receipt?.amount), 'Receipt amount present');
    }

    // ── 11. Strict Refund Management (processBillingRefund) ────────
    console.log('\n--- 11. Testing Refund Workflow & Validation ---');
    {
      // 1. Mandatory reason check
      {
        const req = {
          user: billingStaff,
          params: { id: createdInvoice._id.toString() },
          body: { amount: 100, reason: '' },
        };
        const res = mockResponse();
        let nextErr = null;
        await radiologyController.processBillingRefund(req, res, (err) => { nextErr = err; });
        assert(Boolean(nextErr) && nextErr.statusCode === 400, 'Refund without reason rejected with HTTP 400');
      }

      // 2. Excess refund check (paid is 515, refunding 600 should reject)
      {
        const req = {
          user: billingStaff,
          params: { id: createdInvoice._id.toString() },
          body: { amount: 600, reason: 'Patient cancelled request' },
        };
        const res = mockResponse();
        let nextErr = null;
        await radiologyController.processBillingRefund(req, res, (err) => { nextErr = err; });
        assert(Boolean(nextErr) && nextErr.statusCode === 400, 'Excess refund rejected with HTTP 400');
      }

      // 3. Valid partial refund
      {
        const req = {
          user: billingStaff,
          params: { id: createdInvoice._id.toString() },
          body: { amount: 100, reason: 'Contrast media not tolerated by patient', paymentMethod: 'Cash' },
        };
        const res = mockResponse();
        let nextErr = null;
        await radiologyController.processBillingRefund(req, res, (err) => { nextErr = err; });
        if (nextErr) console.error('    Refund error detail:', nextErr);
        assert(!nextErr, 'processBillingRefund executed without error');
        assert(res.statusCode === 200, 'processBillingRefund returned HTTP 200');
        assert(res.body.data.refundAmount === 100, 'Refund amount recorded as 100');
        assert(res.body.data.paymentStatus === 'Partially Refunded', 'Status updated to "Partially Refunded"');
        assert(Boolean(res.body.refund?.refundId), `Generated refund ID: ${res.body.refund.refundId}`);

        // Verify study status synchronization
        const updatedStudy = await RadiologyReport.findById(createdStudy._id);
        assert(updatedStudy.billingStatus === 'Partially Refunded', 'RadiologyReport.billingStatus synced to "Partially Refunded"');
      }
    }

    // ── 12. Testing Payment Reminder Notification ──────────────────
    console.log('\n--- 12. Testing Payment Reminder Dispatch ---');
    {
      // Create an unpaid invoice to test reminder
      const unpaidBill = await Bill.create({
        patient: testPatient._id,
        patientName: 'Arthur Billington',
        patientId: testPatient.patientId,
        invoiceNumber: `INV-RAD-REM-${Date.now().toString().slice(-5)}`,
        items: [{ description: 'Pelvic X-Ray', category: 'Radiology', unitPrice: 75, total: 75 }],
        totalAmount: 75,
        netAmount: 75,
        paidAmount: 0,
        paymentStatus: 'Unpaid',
      });

      const req = {
        user: billingStaff,
        params: { id: unpaidBill._id.toString() },
        body: { channel: 'Email', notes: 'Automated 7-day payment reminder' },
      };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.sendPaymentReminder(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'sendPaymentReminder executed without error');
      assert(res.statusCode === 200, 'sendPaymentReminder returned HTTP 200');
      assert(Boolean(res.body.data.sentAt), 'Reminder timestamp recorded');

      const notif = await Notification.findOne({ recipient: testPatient._id, type: 'billing' });
      assert(Boolean(notif), 'In-app notification created for patient');

      await Bill.findByIdAndDelete(unpaidBill._id);
      if (notif) await Notification.findByIdAndDelete(notif._id);
    }

    // ── 13. Testing Financial Analytics (getBillingAnalytics) ──────
    console.log('\n--- 13. Testing Financial Analytics & Aggregations ---');
    {
      const req = { user: billingStaff, query: {} };
      const res = mockResponse();
      let nextErr = null;

      await radiologyController.getBillingAnalytics(req, res, (err) => { nextErr = err; });

      assert(!nextErr, 'getBillingAnalytics executed without error');
      assert(res.statusCode === 200, 'getBillingAnalytics returned HTTP 200');
      assert(Boolean(res.body.data.kpis), 'Analytics includes summary KPIs');
      assert(Array.isArray(res.body.data.dailyTrends), 'Daily revenue trends returned as array');
      assert(Array.isArray(res.body.data.procedureBreakdown), 'Procedure revenue breakdown returned as array');
      assert(Boolean(res.body.data.paymentMethods), 'Payment methods distribution present');
      assert(Array.isArray(res.body.data.ageingAnalysis), 'Ageing analysis intervals returned as array');
      assert(Array.isArray(res.body.data.branchComparison), 'Branch comparison breakdown returned as array');
    }

    // ── 14. Patient Portal Access Isolation (IDOR Protection) ─────
    console.log('\n--- 14. Testing Patient Access Isolation (IDOR Prevention) ---');
    {
      // 1. Patient viewing their own bill -> ALLOWED
      {
        const req = { user: testPatient, params: { id: createdInvoice._id.toString() } };
        const res = mockResponse();
        let nextErr = null;
        await radiologyController.getBillingInvoiceById(req, res, (err) => { nextErr = err; });
        assert(!nextErr && res.statusCode === 200, 'Patient can view their own billing invoice');
      }

      // 2. Stranger patient attempting to view testPatient's bill -> FORBIDDEN (HTTP 403)
      {
        const req = { user: otherPatient, params: { id: createdInvoice._id.toString() } };
        const res = mockResponse();
        let nextErr = null;
        await radiologyController.getBillingInvoiceById(req, res, (err) => { nextErr = err; });
        assert(Boolean(nextErr), 'Cross-patient invoice access correctly intercepted');
        assert(nextErr.statusCode === 403, 'Cross-patient access rejected with HTTP 403 Forbidden');
      }
    }

    // ── 15. Audit Log Persistence ──────────────────────────────────
    console.log('\n--- 15. Testing Audit Log Persistence ---');
    {
      const logs = await AuditLog.find({ resourceId: createdInvoice._id.toString() });
      assert(logs.length >= 2, `Recorded ${logs.length} audit trail entries for financial invoice`);
      const actions = logs.map((l) => l.action);
      assert(actions.includes('CREATE_IMAGING_INVOICE'), 'Audit log recorded CREATE_IMAGING_INVOICE');
      assert(actions.includes('RECORD_IMAGING_PAYMENT'), 'Audit log recorded RECORD_IMAGING_PAYMENT');
      assert(actions.includes('PROCESS_IMAGING_REFUND'), 'Audit log recorded PROCESS_IMAGING_REFUND');
    }

    // ── 16. Invoice Cancellation Workflow (cancelBillingInvoice) ───
    console.log('\n--- 16. Testing Invoice Cancellation Workflow ---');
    {
      // 1. Trying to cancel with unrefunded collections (paid 515, refunded 100 -> unrefunded 415)
      {
        const req = {
          user: billingStaff,
          params: { id: createdInvoice._id.toString() },
          body: { cancellationReason: 'Cancelled examination' },
        };
        const res = mockResponse();
        let nextErr = null;
        await radiologyController.cancelBillingInvoice(req, res, (err) => { nextErr = err; });
        assert(Boolean(nextErr) && nextErr.statusCode === 400, 'Cancelling invoice with unrefunded collections rejected with HTTP 400');
      }

      // 2. Refund remaining 415 to make eligible for clean cancellation
      {
        const req = {
          user: billingStaff,
          params: { id: createdInvoice._id.toString() },
          body: { amount: 415, reason: 'Full study cancellation and complete refund', paymentMethod: 'Cash' },
        };
        const res = mockResponse();
        await radiologyController.processBillingRefund(req, res, () => {});
      }

      // 3. Now cancel invoice with mandatory reason
      {
        const req = {
          user: billingStaff,
          params: { id: createdInvoice._id.toString() },
          body: { cancellationReason: 'Patient contraindicated, procedure aborted, full refund issued' },
        };
        const res = mockResponse();
        let nextErr = null;
        await radiologyController.cancelBillingInvoice(req, res, (err) => { nextErr = err; });
        assert(!nextErr, 'cancelBillingInvoice executed without error');
        assert(res.statusCode === 200, 'cancelBillingInvoice returned HTTP 200');
        assert(res.body.data.paymentStatus === 'Cancelled', 'Invoice status updated to "Cancelled"');

        // Verify study reset to Unbilled
        const updatedStudy = await RadiologyReport.findById(createdStudy._id);
        assert(updatedStudy.billingStatus === 'Unbilled', 'RadiologyReport.billingStatus reset to "Unbilled"');
      }
    }

    // ── Cleanup Test Fixtures ──────────────────────────────────────
    console.log('\n--- Cleaning up temporary test fixtures ---');
    if (createdInvoice) await Bill.findByIdAndDelete(createdInvoice._id);
    if (createdStudy) await RadiologyReport.findByIdAndDelete(createdStudy._id);
    if (otherPatient) await User.findByIdAndDelete(otherPatient._id);
    await AuditLog.deleteMany({ resourceId: createdInvoice?._id?.toString() });
    console.log('✓ Cleanup complete');

  } catch (err) {
    console.error('Test suite error:', err);
    results.failed++;
  } finally {
    console.log('\n===============================================================');
    console.log(`   TEST RESULTS: ${results.passed} PASSED | ${results.failed} FAILED`);
    console.log('===============================================================');
    await mongoose.disconnect();
    process.exit(results.failed > 0 ? 1 : 0);
  }
}

runTests();
