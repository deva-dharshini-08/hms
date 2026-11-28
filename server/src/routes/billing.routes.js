/**
 * Billing & Cashier Routes
 * 
 * Production-ready router for Hospital Billing & Cashier operations.
 * Mounted at /api/v1/billing
 */

const express = require('express');
const router = express.Router();
const billingController = require('../controllers/billing.controller');
const { protect, restrictTo } = require('../middleware/auth');

// All billing endpoints require authentication
router.use(protect);

// Role guard for billing operations
router.use(restrictTo('billing_staff', 'cashier', 'hospital_admin', 'super_admin', 'receptionist'));

// 1. Dashboard & Analytics
router.get('/dashboard', (req, res, next) => billingController.getDashboard(req, res, next));
router.get('/summary', (req, res, next) => billingController.getDashboard(req, res, next));
router.get('/analytics', (req, res, next) => billingController.getDashboard(req, res, next));

// 2. Daily Collection & Financial Reconciliation
router.get('/daily-collection/summary', (req, res, next) => billingController.getDailyCollectionSummary(req, res, next));
router.get('/daily-collection/transactions', (req, res, next) => billingController.getDailyCollectionTransactions(req, res, next));
router.get('/daily-collection/cashiers', (req, res, next) => billingController.getDailyCollectionCashiers(req, res, next));
router.get('/daily-collection/report/pdf', (req, res, next) => billingController.exportDailyCollectionReportPdf(req, res, next));
router.get('/daily-collection/report/csv', (req, res, next) => billingController.exportDailyCollectionReportCsv(req, res, next));

// 3. Invoices, Payments & Refunds Directory & Operations
router.get('/invoices/summary', (req, res, next) => billingController.getInvoicesSummary(req, res, next));
router.get('/payments/summary', (req, res, next) => billingController.getPaymentsSummary(req, res, next));
router.get('/refunds/summary', (req, res, next) => billingController.getRefundsSummary(req, res, next));
router.get('/refunds/eligible-payments', (req, res, next) => billingController.getEligiblePaymentsForRefund(req, res, next));
router.get('/refunds', (req, res, next) => billingController.getRefunds(req, res, next));
router.post('/refunds/request', (req, res, next) => billingController.requestRefund(req, res, next));
router.get('/refunds/:refundId/pdf', (req, res, next) => billingController.downloadRefundPdf(req, res, next));
router.get('/refunds/:refundId', (req, res, next) => billingController.getRefundById(req, res, next));
router.patch('/refunds/:refundId/review', (req, res, next) => billingController.reviewRefund(req, res, next));
router.patch('/refunds/:refundId/approve', (req, res, next) => billingController.approveRefund(req, res, next));
router.patch('/refunds/:refundId/reject', (req, res, next) => billingController.rejectRefund(req, res, next));
router.patch('/refunds/:refundId/process', (req, res, next) => billingController.processRefundAction(req, res, next));
router.patch('/refunds/:refundId/fail', (req, res, next) => billingController.failRefund(req, res, next));
router.patch('/refunds/:refundId/cancel', (req, res, next) => billingController.cancelRefundRequest(req, res, next));
router.get('/receipts/:receiptId/pdf', (req, res, next) => billingController.downloadReceiptPdf(req, res, next));
router.get('/invoices/:id/receipt/:receiptId/pdf', (req, res, next) => billingController.downloadReceiptPdf(req, res, next));
router.get('/invoices', (req, res, next) => billingController.getInvoices(req, res, next));
router.get('/invoices/:id/pdf', (req, res, next) => billingController.downloadInvoicePdf(req, res, next));
router.get('/invoices/:id', (req, res, next) => billingController.getInvoiceById(req, res, next));
router.post('/invoices', (req, res, next) => billingController.createInvoice(req, res, next));
router.put('/invoices/:id', (req, res, next) => billingController.updateInvoice(req, res, next));
router.post('/invoices/:id/finalize', (req, res, next) => billingController.finalizeInvoice(req, res, next));
router.post('/invoices/:id/pay', (req, res, next) => billingController.collectPayment(req, res, next));
router.post('/invoices/:id/refund', (req, res, next) => billingController.processRefund(req, res, next));
router.post('/invoices/:id/discount', (req, res, next) => billingController.applyDiscount(req, res, next));
router.post('/invoices/:id/cancel', (req, res, next) => billingController.cancelInvoice(req, res, next));
router.post('/invoices/:id/reminder', (req, res, next) => billingController.sendPaymentReminder(req, res, next));

// 3. Transactions Stream
router.get('/transactions', (req, res, next) => billingController.getTransactions(req, res, next));

// 4. Patient Lookups & Billable Services
router.get('/services/catalog', (req, res, next) => billingController.getServiceCatalog(req, res, next));
router.get('/patients', (req, res, next) => billingController.searchPatientForBilling(req, res, next));
router.get('/patients/search', (req, res, next) => billingController.searchPatientForBilling(req, res, next));
router.get('/search-patient', (req, res, next) => billingController.searchPatientForBilling(req, res, next));
router.get('/patient-services/:patientId', (req, res, next) => billingController.getPatientBillableServices(req, res, next));

// 5. Billing Application Settings
router.get('/settings', (req, res, next) => billingController.getBillingSettings(req, res, next));
router.put('/settings', (req, res, next) => billingController.updateBillingSettings(req, res, next));
router.post('/settings/reset', (req, res, next) => billingController.resetBillingSettings(req, res, next));
router.post('/settings/password', (req, res, next) => billingController.changeBillingPassword(req, res, next));

module.exports = router;
