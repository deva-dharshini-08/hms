/**
 * Inventory Reports & Stock Valuation Analytics Tab
 * 
 * Deep warehouse audit & inventory intelligence:
 * - Total warehouse valuation, active SKUs, and aggregate stock units
 * - Four comprehensive views:
 *   1. Stock by Medicine (SKU, Category, Stock, Reorder Level, Valuation, Status)
 *   2. Stock by Batch & Expiry (Batch #, Supplier, Expiry Date, Days Left, Usable Qty, Batch Value)
 *   3. Supplier Warehouse Holdings (Supplier Name, Batches Count, Units Held, Inventory Value)
 *   4. Stock Movement Audit Summary (Inward, Dispensed, Adjusted, Returned)
 * - Low-stock & Expiry status filtering
 * - Multi-section CSV export and Print report support
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Boxes,
  RefreshCw,
  Download,
  Printer,
  AlertTriangle,
  Clock,
  Building2,
  DollarSign,
  Package,
  Layers,
  Search,
  ArrowDownRight,
  ArrowUpRight,
} from 'lucide-react';
import { pharmacyService } from '../../../../services/pharmacy.service';

export default function InventoryReportsTab({ onNavigateSubTab: _onNavigateSubTab, onNavigateTab: _onNavigateTab }) {
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Active view section
  const [activeSection, setActiveSection] = useState('medicines'); // 'medicines' | 'batches' | 'suppliers' | 'movements'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'low-stock' | 'expiring' | 'expired'
  const [searchTerm, setSearchTerm] = useState('');

  // Fetch inventory reports
  const fetchInventoryData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await pharmacyService.getInventoryReports({
        filter: statusFilter !== 'all' ? statusFilter : undefined,
      });
      setReportData(res.data?.data || res.data || null);
    } catch (err) {
      console.error('Failed to load inventory reports:', err);
      setError('Unable to load pharmacy inventory reports.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchInventoryData();
  }, [fetchInventoryData]);

  // Currency Formatter
  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(val || 0);
  };

  // Date Formatter
  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  // KPI Summary
  const summary = reportData?.summary || {
    totalValuation: 0,
    totalSKUs: 0,
    totalUnits: 0,
    lowStockCount: 0,
    expiringSoonCount: 0,
    expiredCount: 0,
  };

  const medicineStock = useMemo(() => reportData?.medicineStock || [], [reportData]);
  const batchStock = useMemo(() => reportData?.batchStock || [], [reportData]);
  const supplierHoldings = useMemo(() => reportData?.supplierHoldings || [], [reportData]);
  const movementsSummary = reportData?.movementsSummary || {
    totalReceived: 0,
    totalDispensed: 0,
    totalAdjusted: 0,
    totalReturned: 0,
  };

  // Status Badge for Medicine Stock
  const getMedicineStatusBadge = (med) => {
    const stock = med.currentStock || med.stock || 0;
    const reorder = med.reorderLevel || 20;

    if (stock === 0) {
      return (
        <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#fee2e2', color: '#b91c1c' }}>
          Out of Stock
        </span>
      );
    }
    if (stock <= reorder) {
      return (
        <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#fef3c7', color: '#b45309' }}>
          Low Stock ({stock})
        </span>
      );
    }
    return (
      <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#dcfce7', color: '#15803d' }}>
        Adequate ({stock})
      </span>
    );
  };

  // Status Badge for Batch
  const getBatchStatusBadge = (batch) => {
    const days = batch.daysRemaining;
    if (days !== undefined && days <= 0) {
      return (
        <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#fee2e2', color: '#b91c1c' }}>
          Expired
        </span>
      );
    }
    if (days !== undefined && days <= 90) {
      return (
        <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#fef3c7', color: '#b45309' }}>
          Expiring ({days}d)
        </span>
      );
    }
    return (
      <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#dcfce7', color: '#15803d' }}>
        Active ({days}d)
      </span>
    );
  };

  // Filtered views
  const filteredMedicines = useMemo(() => {
    return medicineStock.filter((m) => {
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (!m.name?.toLowerCase().includes(q) && !m.category?.toLowerCase().includes(q)) return false;
      }
      if (statusFilter === 'low-stock') {
        const stock = m.currentStock || m.stock || 0;
        const reorder = m.reorderLevel || 20;
        if (stock > reorder) return false;
      }
      return true;
    });
  }, [medicineStock, searchTerm, statusFilter]);

  const filteredBatches = useMemo(() => {
    return batchStock.filter((b) => {
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !b.batchNumber?.toLowerCase().includes(q) &&
          !b.medicineName?.toLowerCase().includes(q) &&
          !b.supplierName?.toLowerCase().includes(q)
        )
          return false;
      }
      if (statusFilter === 'expiring') {
        if (b.daysRemaining === undefined || b.daysRemaining > 90 || b.daysRemaining <= 0) return false;
      } else if (statusFilter === 'expired') {
        if (b.daysRemaining === undefined || b.daysRemaining > 0) return false;
      }
      return true;
    });
  }, [batchStock, searchTerm, statusFilter]);

  const filteredSuppliers = useMemo(() => {
    if (!searchTerm.trim()) return supplierHoldings;
    const q = searchTerm.toLowerCase();
    return supplierHoldings.filter((s) => s.supplierName?.toLowerCase().includes(q));
  }, [supplierHoldings, searchTerm]);

  // -------------------------------------------------------------
  // CSV EXPORT HANDLER
  // -------------------------------------------------------------
  const handleExportCSV = () => {
    let headers;
    let rows;
    let fileName;

    if (activeSection === 'medicines') {
      headers = ['Medicine Name', 'Category', 'Current Stock', 'Reorder Level', 'Unit Price (INR)', 'Stock Valuation (INR)', 'Status'];
      rows = filteredMedicines.map((m) => [
        `"${m.name || ''}"`,
        `"${m.category || 'General'}"`,
        m.currentStock || m.stock || 0,
        m.reorderLevel || 20,
        m.purchasePrice || m.price || 0,
        m.stockValuation || 0,
        (m.currentStock || m.stock || 0) <= (m.reorderLevel || 20) ? 'Low Stock' : 'Adequate',
      ]);
      fileName = `Medicine_Stock_${new Date().toISOString().split('T')[0]}.csv`;
    } else if (activeSection === 'batches') {
      headers = ['Batch Number', 'Medicine Name', 'Supplier', 'Mfg Date', 'Expiry Date', 'Days Left', 'Quantity', 'Unit Cost (INR)', 'Batch Value (INR)', 'Status'];
      rows = filteredBatches.map((b) => [
        `"${b.batchNumber || ''}"`,
        `"${b.medicineName || ''}"`,
        `"${b.supplierName || ''}"`,
        b.manufacturingDate ? new Date(b.manufacturingDate).toISOString().split('T')[0] : '',
        b.expiryDate ? new Date(b.expiryDate).toISOString().split('T')[0] : '',
        b.daysRemaining || 0,
        b.quantity || 0,
        b.unitPrice || 0,
        b.batchValuation || 0,
        b.daysRemaining <= 0 ? 'Expired' : b.daysRemaining <= 90 ? 'Expiring Soon' : 'Active',
      ]);
      fileName = `Batch_Expiry_Report_${new Date().toISOString().split('T')[0]}.csv`;
    } else if (activeSection === 'suppliers') {
      headers = ['Supplier Name', 'Active Batches Count', 'Total Stock Units', 'Inventory Valuation (INR)'];
      rows = filteredSuppliers.map((s) => [
        `"${s.supplierName || ''}"`,
        s.batchesCount || 0,
        s.totalUnits || 0,
        s.valuation || 0,
      ]);
      fileName = `Supplier_Warehouse_Holdings_${new Date().toISOString().split('T')[0]}.csv`;
    } else {
      headers = ['Movement Metric', 'Quantity Units'];
      rows = [
        ['Total Inward / Received', movementsSummary.totalReceived || 0],
        ['Total Outward / Dispensed', movementsSummary.totalDispensed || 0],
        ['Total Inventory Adjustments', movementsSummary.totalAdjusted || 0],
        ['Total Returns Handled', movementsSummary.totalReturned || 0],
      ];
      fileName = `Stock_Movements_Audit_${new Date().toISOString().split('T')[0]}.csv`;
    }

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── Error Banner ── */}
      {error && (
        <div style={{ padding: '0.85rem 1.25rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#991b1b', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <AlertTriangle size={18} color="#dc2626" />
          <span>{error}</span>
        </div>
      )}

      {/* ── Inventory & Valuation Summary KPIs ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Warehouse Valuation</span>
            <div style={{ width: 30, height: 30, borderRadius: '8px', background: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7' }}>
              <DollarSign size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#0891b2' }}>{formatCurrency(summary.totalValuation)}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Usable inventory holding cost</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Active Catalog SKUs</span>
            <div style={{ width: 30, height: 30, borderRadius: '8px', background: '#e0e7ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4f46e5' }}>
              <Package size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#0f172a' }}>{summary.totalSKUs}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Distinct medicinal lines</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Physical Units</span>
            <div style={{ width: 30, height: 30, borderRadius: '8px', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
              <Boxes size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#15803d' }}>{summary.totalUnits.toLocaleString()}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Total count across all batches</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Low-Stock Alerts</span>
            <div style={{ width: 30, height: 30, borderRadius: '8px', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706' }}>
              <AlertTriangle size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#b45309' }}>{summary.lowStockCount}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Below configured reorder point</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Expiring &lt;90 Days</span>
            <div style={{ width: 30, height: 30, borderRadius: '8px', background: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
              <Clock size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#dc2626' }}>{summary.expiringSoonCount}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Immediate attention required</div>
        </div>
      </div>

      {/* ── Filters & Section Controls ── */}
      <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid var(--border-color, #e2e8f0)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* Section Switcher Tabs */}
          <div style={{ display: 'flex', background: '#f1f5f9', padding: '3px', borderRadius: '8px', gap: '3px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setActiveSection('medicines')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: activeSection === 'medicines' ? '#ffffff' : 'transparent',
                color: activeSection === 'medicines' ? '#0891b2' : '#64748b',
                fontWeight: activeSection === 'medicines' ? 700 : 500,
                fontSize: '0.82rem',
                cursor: 'pointer',
                boxShadow: activeSection === 'medicines' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Stock by Medicine ({medicineStock.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('batches')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: activeSection === 'batches' ? '#ffffff' : 'transparent',
                color: activeSection === 'batches' ? '#0891b2' : '#64748b',
                fontWeight: activeSection === 'batches' ? 700 : 500,
                fontSize: '0.82rem',
                cursor: 'pointer',
                boxShadow: activeSection === 'batches' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Stock by Batch & Expiry ({batchStock.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('suppliers')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: activeSection === 'suppliers' ? '#ffffff' : 'transparent',
                color: activeSection === 'suppliers' ? '#0891b2' : '#64748b',
                fontWeight: activeSection === 'suppliers' ? 700 : 500,
                fontSize: '0.82rem',
                cursor: 'pointer',
                boxShadow: activeSection === 'suppliers' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Supplier Holdings ({supplierHoldings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('movements')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: activeSection === 'movements' ? '#ffffff' : 'transparent',
                color: activeSection === 'movements' ? '#0891b2' : '#64748b',
                fontWeight: activeSection === 'movements' ? 700 : 500,
                fontSize: '0.82rem',
                cursor: 'pointer',
                boxShadow: activeSection === 'movements' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Movement Audit Summary
            </button>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary"
              onClick={() => window.print()}
              title="Print Current Inventory"
            >
              <Printer size={14} />
              <span>Print</span>
            </button>
            </div>
        </div>

        {/* Filter Controls Row */}
        {activeSection !== 'movements' && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Filter:</span>
              {[
                { id: 'all', label: 'All Items' },
                { id: 'low-stock', label: 'Low Stock Only' },
                { id: 'expiring', label: 'Expiring Soon (<90d)' },
                { id: 'expired', label: 'Expired' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  style={{
                    padding: '3px 9px',
                    borderRadius: '12px',
                    border: statusFilter === f.id ? '1px solid #0891b2' : '1px solid #e2e8f0',
                    background: statusFilter === f.id ? '#e0f2fe' : '#ffffff',
                    color: statusFilter === f.id ? '#0369a1' : '#475569',
                    fontSize: '0.75rem',
                    fontWeight: statusFilter === f.id ? 600 : 500,
                    cursor: 'pointer',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div style={{ position: 'relative', width: '220px' }}>
              <Search size={14} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search inventory..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: '100%',
                  padding: '4px 8px 4px 1.8rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.78rem',
                  outline: 'none',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ── Table Container ── */}
      <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid var(--border-color, #e2e8f0)', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        {/* VIEW 1: STOCK BY MEDICINE */}
        {activeSection === 'medicines' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Medicine Name</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Category</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Current Stock</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Reorder Level</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Unit Price (₹)</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Stock Valuation (₹)</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Stock Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                      Auditing pharmacy medicine inventory...
                    </td>
                  </tr>
                ) : filteredMedicines.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <Package size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#94a3b8' }} />
                      No medicines found matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredMedicines.map((med, idx) => (
                    <tr
                      key={idx}
                      style={{ borderBottom: '1px solid #f1f5f9' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#f8fafc')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                        {med.name}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {med.category || 'General'}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', fontWeight: 700, color: '#0f172a' }}>
                        {med.currentStock || med.stock || 0}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#64748b' }}>
                        {med.reorderLevel || 20}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', color: '#475569' }}>
                        {formatCurrency(med.purchasePrice || med.price || 0)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 600, color: '#0891b2' }}>
                        {formatCurrency(med.stockValuation)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                        {getMedicineStatusBadge(med)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* VIEW 2: STOCK BY BATCH & EXPIRY */}
        {activeSection === 'batches' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Batch Number</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Medicine Name</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Supplier</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Mfg Date</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Expiry Date</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Units in Batch</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Batch Value (₹)</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Expiry Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                      Auditing batch records and expiration dates...
                    </td>
                  </tr>
                ) : filteredBatches.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <Layers size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#94a3b8' }} />
                      No batch inventory records found.
                    </td>
                  </tr>
                ) : (
                  filteredBatches.map((b, idx) => (
                    <tr
                      key={idx}
                      style={{ borderBottom: '1px solid #f1f5f9' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#f8fafc')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                        {b.batchNumber}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#334155' }}>
                        {b.medicineName}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {b.supplierName || '—'}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {formatDate(b.manufacturingDate)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 500 }}>
                        {formatDate(b.expiryDate)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', fontWeight: 600, color: '#0f172a' }}>
                        {b.quantity || 0}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 600, color: '#0891b2' }}>
                        {formatCurrency(b.batchValuation)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                        {getBatchStatusBadge(b)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* VIEW 3: SUPPLIER WAREHOUSE HOLDINGS */}
        {activeSection === 'suppliers' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Supplier Name</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Active Batches Count</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Total Stock Units Held</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Inventory Holding Value (₹)</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="4" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                      Calculating supplier inventory allocations...
                    </td>
                  </tr>
                ) : filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan="4" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <Building2 size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#94a3b8' }} />
                      No supplier inventory holdings identified.
                    </td>
                  </tr>
                ) : (
                  filteredSuppliers.map((s, idx) => (
                    <tr
                      key={idx}
                      style={{ borderBottom: '1px solid #f1f5f9' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#f8fafc')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                        {s.supplierName}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#334155' }}>
                        {s.batchesCount || 0} batches
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', fontWeight: 600, color: '#0f172a' }}>
                        {s.totalUnits?.toLocaleString() || 0} units
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: '#0891b2' }}>
                        {formatCurrency(s.valuation)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* VIEW 4: STOCK MOVEMENTS AUDIT SUMMARY */}
        {activeSection === 'movements' && (
          <div style={{ padding: '1.5rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
            <div style={{ background: '#f8fafc', borderRadius: '8px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#16a34a' }}>
                <ArrowDownRight size={20} />
                <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>Total Inward Goods (GRN)</span>
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#15803d' }}>
                {movementsSummary.totalReceived?.toLocaleString() || 0} units
              </div>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                Total units physically accepted through supplier shipments and Goods Receiving Notes.
              </p>
            </div>

            <div style={{ background: '#f8fafc', borderRadius: '8px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#0891b2' }}>
                <ArrowUpRight size={20} />
                <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>Total Dispensed & Sold</span>
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#0891b2' }}>
                {movementsSummary.totalDispensed?.toLocaleString() || 0} units
              </div>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                Total medicines issued via doctor prescriptions and direct counter sales invoices.
              </p>
            </div>

            <div style={{ background: '#f8fafc', borderRadius: '8px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#b45309' }}>
                <AlertTriangle size={20} />
                <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>Stock Adjustments</span>
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#b45309' }}>
                {movementsSummary.totalAdjusted?.toLocaleString() || 0} units
              </div>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                Warehouse write-offs, physical count reconciliation, and broken vial reconciliations.
              </p>
            </div>

            <div style={{ background: '#f8fafc', borderRadius: '8px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#4f46e5' }}>
                <Boxes size={20} />
                <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>Returns Handled</span>
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#4338ca' }}>
                {movementsSummary.totalReturned?.toLocaleString() || 0} units
              </div>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                Patient medication returns and restocked unexpired packaged medicines.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

