/**
 * Pharmacy API Service
 * 
 * Centralized API client for all Pharmacy Management modules.
 * Connects to backend /api/v1/pharmacy endpoints with JWT authorization.
 */

import api from './api';

export const pharmacyService = {
  // 1. Dashboard Overview & KPIs
  getDashboard: () => api.get('/pharmacy/dashboard'),

  // 2. Prescriptions
  getPrescriptions: (params) => api.get('/pharmacy/prescriptions', { params }),
  getPrescriptionById: (id) => api.get(`/pharmacy/prescriptions/${id}`),
  requestPrescriptionClarification: (id, data) => api.patch(`/pharmacy/prescriptions/${id}/clarification`, data),
  updatePrescriptionStatus: (id, data) => api.patch(`/pharmacy/prescriptions/${id}/status`, data),

  // 3. Dispensing
  dispense: (data) => api.post('/pharmacy/dispense', data),
  getDispensations: (params) => api.get('/pharmacy/dispensations', { params }),
  getDispensationById: (id) => api.get(`/pharmacy/dispensations/${id}`),

  // 4. Medicines Catalog
  getMedicines: (params) => api.get('/pharmacy/medicines', { params }),
  getMedicineById: (id) => api.get(`/pharmacy/medicines/${id}`),
  addMedicine: (data) => api.post('/pharmacy/medicines', data),
  updateMedicine: (id, data) => api.put(`/pharmacy/medicines/${id}`, data),
  toggleMedicineStatus: (id, data) => api.patch(`/pharmacy/medicines/${id}/status`, data),

  // 5. Inventory, Stock Receiving & Movements
  getInventory: (params) => api.get('/pharmacy/inventory', { params }),
  adjustStock: (data) => api.post('/pharmacy/inventory/adjust', data),
  receiveStock: (data) => api.post('/pharmacy/inventory/receive', data),
  getStockMovements: (params) => api.get('/pharmacy/stock-movements', { params }),
  getStockAdjustments: (params) => api.get('/pharmacy/stock-adjustments', { params }),

  // 6. Batches & Expiry
  getBatches: (params) => api.get('/pharmacy/batches', { params }),

  // 7. Purchase Orders & Procurement
  getPurchaseOrders: (params) => api.get('/pharmacy/purchase-orders', { params }),
  getPurchaseOrderById: (id) => api.get(`/pharmacy/purchase-orders/${id}`),
  createPurchaseOrder: (data) => api.post('/pharmacy/purchase-orders', data),
  receiveGoods: (id, data) => api.post(`/pharmacy/purchase-orders/${id}/receive`, data),
  cancelPurchaseOrder: (id, data) => api.patch(`/pharmacy/purchase-orders/${id}/cancel`, data),

  // 8. Suppliers Directory
  getSuppliers: (params) => api.get('/pharmacy/suppliers', { params }),
  getSupplierById: (id) => api.get(`/pharmacy/suppliers/${id}`),
  addSupplier: (data) => api.post('/pharmacy/suppliers', data),
  updateSupplier: (id, data) => api.put(`/pharmacy/suppliers/${id}`, data),
  toggleSupplierStatus: (id, data) => api.patch(`/pharmacy/suppliers/${id}/status`, data),

  // 8b. Suppliers & Reports Consolidated Analytics
  getSuppliersReportsOverview: (params) => api.get('/pharmacy/suppliers-reports/overview', { params }),
  getPurchaseReports: (params) => api.get('/pharmacy/suppliers-reports/purchase-reports', { params }),
  getInventoryReports: (params) => api.get('/pharmacy/suppliers-reports/inventory-reports', { params }),
  getSupplierMedicines: (params) => api.get('/pharmacy/suppliers-reports/supplier-medicines', { params }),

  // 9. Sales & Billing Coordination
  getSalesOverview: (params) => api.get('/pharmacy/sales/overview', { params }),
  getBills: (params) => api.get('/pharmacy/bills', { params }),
  getBillById: (id) => api.get(`/pharmacy/bills/${id}`),
  createSale: (data) => api.post('/pharmacy/sales', data),
  collectPayment: (id, data) => api.post(`/pharmacy/bills/${id}/pay`, data),
  getPayments: (params) => api.get('/pharmacy/sales/payments', { params }),
  processRefund: (id, data) => api.post(`/pharmacy/bills/${id}/refund`, data),
  getRefunds: (params) => api.get('/pharmacy/sales/refunds', { params }),
  cancelBill: (id, data) => api.patch(`/pharmacy/bills/${id}/cancel`, data),
  getSalesReports: (params) => api.get('/pharmacy/sales/reports', { params }),

  // 10. Returns Processing
  getReturns: (params) => api.get('/pharmacy/returns', { params }),
  createPatientReturn: (data) => api.post('/pharmacy/returns/patient', data),

  // 11. Reports & Analytics
  getReports: (params) => api.get('/pharmacy/reports', { params }),

  // 12. Notifications
  getNotifications: () => api.get('/pharmacy/notifications'),
  markNotificationRead: (id) => api.patch(`/pharmacy/notifications/${id}/read`),
  markAllNotificationsRead: () => api.patch('/pharmacy/notifications/mark-all-read'),

  // 13. Profile & Security
  updateProfile: (data) => api.put('/pharmacy/profile', data),
  changePassword: (data) => api.put('/pharmacy/change-password', data),
};
