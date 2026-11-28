/**
 * Billing & Cashier Service
 * 
 * Interacts with backend /api/v1/billing endpoints using authenticated Axios client.
 */

import api from './api';

export const billingService = {
  // 1. Dashboard & Analytics
  getDashboard: (params) => api.get('/billing/dashboard', { params }),
  getSummary: (params) => api.get('/billing/summary', { params }),
  getAnalytics: (params) => api.get('/billing/analytics', { params }),

  // 2. Invoices
  getInvoices: (params) => api.get('/billing/invoices', { params }),
  getInvoicesSummary: (params) => api.get('/billing/invoices/summary', { params }),
  getInvoiceById: (id) => api.get(`/billing/invoices/${id}`),
  createInvoice: (data) => api.post('/billing/invoices', data),
  updateInvoice: (id, data) => api.put(`/billing/invoices/${id}`, data),
  finalizeInvoice: (id, data) => api.post(`/billing/invoices/${id}/finalize`, data),
  downloadInvoicePdf: (id) => api.get(`/billing/invoices/${id}/pdf`, { responseType: 'blob' }),
  collectPayment: (id, data) => api.post(`/billing/invoices/${id}/pay`, data),
  processRefund: (id, data) => api.post(`/billing/invoices/${id}/refund`, data),
  applyDiscount: (id, data) => api.post(`/billing/invoices/${id}/discount`, data),
  cancelInvoice: (id, data) => api.post(`/billing/invoices/${id}/cancel`, data),
  sendPaymentReminder: (id, data) => api.post(`/billing/invoices/${id}/reminder`, data),

  // 3. Transactions & Payments
  getTransactions: (params) => api.get('/billing/transactions', { params }),
  getPaymentsSummary: (params) => api.get('/billing/payments/summary', { params }),
  downloadReceiptPdf: (invoiceId, receiptId) =>
    api.get(invoiceId ? `/billing/invoices/${invoiceId}/receipt/${receiptId}/pdf` : `/billing/receipts/${receiptId}/pdf`, {
      responseType: 'blob',
    }),
  downloadReceiptPdfDirect: (receiptId) =>
    api.get(`/billing/receipts/${receiptId}/pdf`, { responseType: 'blob' }),

  // 4. Refunds Management
  getRefundsSummary: (params) => api.get('/billing/refunds/summary', { params }),
  getRefunds: (params) => api.get('/billing/refunds', { params }),
  getEligiblePaymentsForRefund: (params) => api.get('/billing/refunds/eligible-payments', { params }),
  getRefundById: (refundId) => api.get(`/billing/refunds/${refundId}`),
  requestRefund: (data) => api.post('/billing/refunds/request', data),
  reviewRefund: (refundId, data) => api.patch(`/billing/refunds/${refundId}/review`, data),
  approveRefund: (refundId, data) => api.patch(`/billing/refunds/${refundId}/approve`, data),
  rejectRefund: (refundId, data) => api.patch(`/billing/refunds/${refundId}/reject`, data),
  processRefundAction: (refundId, data) => api.patch(`/billing/refunds/${refundId}/process`, data),
  failRefund: (refundId, data) => api.patch(`/billing/refunds/${refundId}/fail`, data),
  cancelRefundRequest: (refundId, data) => api.patch(`/billing/refunds/${refundId}/cancel`, data),
  downloadRefundPdf: (refundId) => api.get(`/billing/refunds/${refundId}/pdf`, { responseType: 'blob' }),

  // 5. Daily Collection & Reconciliation
  getDailyCollectionSummary: (params) => api.get('/billing/daily-collection/summary', { params }),
  getDailyCollectionTransactions: (params) => api.get('/billing/daily-collection/transactions', { params }),
  getDailyCollectionCashiers: () => api.get('/billing/daily-collection/cashiers'),
  downloadDailyCollectionPdf: (params) =>
    api.get('/billing/daily-collection/report/pdf', { params, responseType: 'blob' }),
  exportDailyCollectionCsv: (params) =>
    api.get('/billing/daily-collection/report/csv', { params, responseType: 'blob' }),

  // 6. Lookups & Services
  getServiceCatalog: () => api.get('/billing/services/catalog'),
  searchPatientForBilling: (params) => api.get('/billing/search-patient', { params }),
  getPatientBillableServices: (patientId, params) => api.get(`/billing/patient-services/${patientId}`, { params }),

  // 7. Billing Application Settings
  getBillingSettings: () => api.get('/billing/settings'),
  updateBillingSettings: (data) => api.put('/billing/settings', data),
  resetBillingSettings: () => api.post('/billing/settings/reset'),
  changeBillingPassword: (data) => api.post('/billing/settings/password', data),
};

export default billingService;

