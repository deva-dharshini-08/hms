/**
 * Purchase Reports & Procurement Analytics Tab
 * 
 * Deep financial & operational intelligence for pharmacy purchasing:
 * - Aggregated procurement metrics (Total Ordered, Received Value, Pending Value)
 * - Supplier-wise fulfillment rates and spend concentration
 * - Medicine-wise requisition frequency & average purchase price benchmarking
 * - Damaged / rejected consignments audit trail with recorded reasons
 * - Date range presets (Today, Week, Month, Quarter, Year) + custom date ranges
 * - Multi-dataset CSV export & print report support
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  Download,
  Printer,
  AlertTriangle,
  Building2,
  Package,
  TrendingUp,
  DollarSign,
  Truck,
  CheckCircle2,
  Search,
} from 'lucide-react';
import { pharmacyService } from '../../../../services/pharmacy.service';

export default function PurchaseReportsTab({ onNavigateSubTab: _onNavigateSubTab, onNavigateTab: _onNavigateTab }) {
  const [reportData, setReportData] = useState(null);
  const [suppliersList, setSuppliersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [dateRange, setDateRange] = useState('month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState('all');
  const [tableSearch, setTableSearch] = useState('');

  // Active sub-table view
  const [activeReportSection, setActiveReportSection] = useState('suppliers'); // 'suppliers' | 'medicines' | 'damages'

  // Fetch report data from backend
  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        range: dateRange,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        supplierId: selectedSupplier !== 'all' ? selectedSupplier : undefined,
      };

      const [repRes, supRes] = await Promise.all([
        pharmacyService.getPurchaseReports(params),
        pharmacyService.getSuppliers({ limit: 100 }),
      ]);

      setReportData(repRes.data?.data || repRes.data || null);
      const sData = supRes.data?.data || supRes.data || [];
      setSuppliersList(Array.isArray(sData) ? sData : []);
    } catch (err) {
      console.error('Failed to load purchase reports:', err);
      setError('Unable to load purchase reports and supplier breakdown.');
    } finally {
      setLoading(false);
    }
  }, [dateRange, startDate, endDate, selectedSupplier]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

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

  // Financial summary numbers
  const summary = reportData?.summary || {
    totalPurchaseOrders: 0,
    totalOrderedValue: 0,
    totalReceivedValue: 0,
    pendingDeliveryValue: 0,
    totalDamagedUnits: 0,
  };

  const supplierBreakdown = useMemo(() => reportData?.supplierBreakdown || [], [reportData]);
  const medicineBreakdown = useMemo(() => reportData?.medicineBreakdown || [], [reportData]);
  const damageLogs = useMemo(() => reportData?.damageLogs || [], [reportData]);

  // Filtered supplier breakdown
  const filteredSuppliers = useMemo(() => {
    if (!tableSearch.trim()) return supplierBreakdown;
    const q = tableSearch.toLowerCase();
    return supplierBreakdown.filter(
      (s) =>
        s.supplierName?.toLowerCase().includes(q) ||
        s.contactPerson?.toLowerCase().includes(q)
    );
  }, [supplierBreakdown, tableSearch]);

  // Filtered medicine breakdown
  const filteredMedicines = useMemo(() => {
    if (!tableSearch.trim()) return medicineBreakdown;
    const q = tableSearch.toLowerCase();
    return medicineBreakdown.filter((m) =>
      m.medicineName?.toLowerCase().includes(q)
    );
  }, [medicineBreakdown, tableSearch]);

  // Filtered damage logs
  const filteredDamages = useMemo(() => {
    if (!tableSearch.trim()) return damageLogs;
    const q = tableSearch.toLowerCase();
    return damageLogs.filter(
      (d) =>
        d.medicineName?.toLowerCase().includes(q) ||
        d.poNumber?.toLowerCase().includes(q) ||
        d.reason?.toLowerCase().includes(q) ||
        d.batchNumber?.toLowerCase().includes(q)
    );
  }, [damageLogs, tableSearch]);

  // -------------------------------------------------------------
  // CSV EXPORT LOGIC
  // -------------------------------------------------------------
  const handleExportCSV = () => {
    let headers;
    let rows;
    let fileName;

    if (activeReportSection === 'suppliers') {
      headers = ['Supplier Name', 'Contact Person', 'Total POs', 'Received POs', 'Pending POs', 'Total Spend (INR)', 'Fulfillment Rate (%)'];
      rows = filteredSuppliers.map((s) => [
        `"${s.supplierName || ''}"`,
        `"${s.contactPerson || ''}"`,
        s.totalOrders || 0,
        s.receivedOrders || 0,
        s.pendingOrders || 0,
        s.totalSpend || 0,
        `${s.fulfillmentRate || 0}%`,
      ]);
      fileName = `Supplier_Purchases_${new Date().toISOString().split('T')[0]}.csv`;
    } else if (activeReportSection === 'medicines') {
      headers = ['Medicine Name', 'Total Ordered Qty', 'Total Received Qty', 'Pending Qty', 'Total Spend (INR)', 'Avg Unit Price (INR)'];
      rows = filteredMedicines.map((m) => [
        `"${m.medicineName || ''}"`,
        m.totalOrderedQty || 0,
        m.totalReceivedQty || 0,
        m.pendingQty || 0,
        m.totalSpend || 0,
        (m.avgUnitPrice || 0).toFixed(2),
      ]);
      fileName = `Medicine_Purchases_${new Date().toISOString().split('T')[0]}.csv`;
    } else {
      headers = ['PO Number', 'Receipt Date', 'Medicine Name', 'Batch Number', 'Damaged Qty', 'Damage Reason', 'Received By'];
      rows = filteredDamages.map((d) => [
        `"${d.poNumber || ''}"`,
        `"${d.receivedDate ? new Date(d.receivedDate).toISOString().split('T')[0] : ''}"`,
        `"${d.medicineName || ''}"`,
        `"${d.batchNumber || ''}"`,
        d.damagedQuantity || 0,
        `"${d.reason || ''}"`,
        `"${d.receivedBy || ''}"`,
      ]);
      fileName = `Damaged_Rejections_${new Date().toISOString().split('T')[0]}.csv`;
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

      {/* ── Procurement Financial Summary KPIs ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1.1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Total Requisitions</span>
            <div style={{ width: 32, height: 32, borderRadius: '8px', background: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7' }}>
              <Package size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#0f172a' }}>{summary.totalPurchaseOrders}</div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>Purchase orders logged in period</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1.1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Total Ordered Value</span>
            <div style={{ width: 32, height: 32, borderRadius: '8px', background: '#e0e7ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4f46e5' }}>
              <TrendingUp size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#4338ca' }}>{formatCurrency(summary.totalOrderedValue)}</div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>Total procurement commitment</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1.1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Fulfilled Intake Value</span>
            <div style={{ width: 32, height: 32, borderRadius: '8px', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
              <Truck size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#15803d' }}>{formatCurrency(summary.totalReceivedValue)}</div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>Accepted stock value in warehouse</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1.1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Pending Pipeline Value</span>
            <div style={{ width: 32, height: 32, borderRadius: '8px', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706' }}>
              <DollarSign size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#b45309' }}>{formatCurrency(summary.pendingDeliveryValue)}</div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>In-transit / supplier pending</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1.1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Damaged / Rejections</span>
            <div style={{ width: 32, height: 32, borderRadius: '8px', background: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
              <AlertTriangle size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#b91c1c' }}>{summary.totalDamagedUnits} units</div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>Rejected during goods intake</div>
        </div>
      </div>

      {/* ── Filters & Controls Toolbar ── */}
      <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid var(--border-color, #e2e8f0)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* Section Switcher Tabs */}
          <div style={{ display: 'flex', background: '#f1f5f9', padding: '3px', borderRadius: '8px', gap: '3px' }}>
            <button
              type="button"
              onClick={() => setActiveReportSection('suppliers')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: activeReportSection === 'suppliers' ? '#ffffff' : 'transparent',
                color: activeReportSection === 'suppliers' ? '#0891b2' : '#64748b',
                fontWeight: activeReportSection === 'suppliers' ? 700 : 500,
                fontSize: '0.82rem',
                cursor: 'pointer',
                boxShadow: activeReportSection === 'suppliers' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Supplier-Wise Breakdown
            </button>
            <button
              type="button"
              onClick={() => setActiveReportSection('medicines')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: activeReportSection === 'medicines' ? '#ffffff' : 'transparent',
                color: activeReportSection === 'medicines' ? '#0891b2' : '#64748b',
                fontWeight: activeReportSection === 'medicines' ? 700 : 500,
                fontSize: '0.82rem',
                cursor: 'pointer',
                boxShadow: activeReportSection === 'medicines' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Medicine Purchase Summary
            </button>
            <button
              type="button"
              onClick={() => setActiveReportSection('damages')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: activeReportSection === 'damages' ? '#ffffff' : 'transparent',
                color: activeReportSection === 'damages' ? '#dc2626' : '#64748b',
                fontWeight: activeReportSection === 'damages' ? 700 : 500,
                fontSize: '0.82rem',
                cursor: 'pointer',
                boxShadow: activeReportSection === 'damages' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Damaged / Rejections Log ({damageLogs.length})
            </button>
          </div>

          {/* Action Buttons: Export & Print */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary"
              onClick={() => window.print()}
              title="Print Current Report"
            >
              <Printer size={14} />
              <span>Print</span>
            </button>
            </div>
        </div>

        {/* Filter Controls Row */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9' }}>
          {/* Quick Date Range Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Period:</span>
            {['today', 'week', 'month', 'quarter', 'year', 'all'].map((rng) => (
              <button
                key={rng}
                type="button"
                onClick={() => {
                  setDateRange(rng);
                  setStartDate('');
                  setEndDate('');
                }}
                style={{
                  padding: '3px 8px',
                  borderRadius: '12px',
                  border: dateRange === rng ? '1px solid #0891b2' : '1px solid #e2e8f0',
                  background: dateRange === rng ? '#e0f2fe' : '#ffffff',
                  color: dateRange === rng ? '#0369a1' : '#475569',
                  fontSize: '0.75rem',
                  fontWeight: dateRange === rng ? 600 : 500,
                  cursor: 'pointer',
                  textTransform: 'capitalize',
                }}
              >
                {rng}
              </button>
            ))}
          </div>

          {/* Supplier Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Supplier:</span>
            <select
              value={selectedSupplier}
              onChange={(e) => setSelectedSupplier(e.target.value)}
              style={{
                padding: '4px 8px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.78rem',
                outline: 'none',
                maxWidth: '180px',
              }}
            >
              <option value="all">All Suppliers</option>
              {suppliersList.map((sup) => (
                <option key={sup._id || sup.supplierId} value={sup._id || sup.supplierId}>
                  {sup.companyName}
                </option>
              ))}
            </select>
          </div>

          {/* Search Table */}
          <div style={{ marginLeft: 'auto', position: 'relative', minWidth: '180px' }}>
            <Search size={14} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search table..."
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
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
      </div>

      {/* ── Table Container ── */}
      <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid var(--border-color, #e2e8f0)', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        {/* TABLE 1: SUPPLIER-WISE BREAKDOWN */}
        {activeReportSection === 'suppliers' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Supplier Name</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Contact Representative</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Total POs</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Completed</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Pending</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Total Spend (₹)</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center', width: '140px' }}>Fulfillment Rate</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                      Aggregating supplier procurement spend...
                    </td>
                  </tr>
                ) : filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <Building2 size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#94a3b8' }} />
                      No supplier purchasing data found for this selection.
                    </td>
                  </tr>
                ) : (
                  filteredSuppliers.map((sup, idx) => (
                    <tr
                      key={idx}
                      style={{ borderBottom: '1px solid #f1f5f9' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#f8fafc')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                        {sup.supplierName}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {sup.contactPerson || '—'}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#334155' }}>
                        {sup.totalOrders || 0}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#16a34a', fontWeight: 600 }}>
                        {sup.receivedOrders || 0}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: (sup.pendingOrders || 0) > 0 ? '#b45309' : '#64748b', fontWeight: 600 }}>
                        {sup.pendingOrders || 0}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                        {formatCurrency(sup.totalSpend)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: sup.fulfillmentRate >= 80 ? '#16a34a' : '#b45309' }}>
                            {sup.fulfillmentRate || 0}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TABLE 2: MEDICINE PURCHASE SUMMARY */}
        {activeReportSection === 'medicines' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Medicine Name</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Ordered Units</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Received Units</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Pending Units</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Total Spend (₹)</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Avg Unit Price (₹)</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                      Aggregating medicine requisition statistics...
                    </td>
                  </tr>
                ) : filteredMedicines.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <Package size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#94a3b8' }} />
                      No medicine purchasing records found.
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
                        {med.medicineName}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#334155' }}>
                        {med.totalOrderedQty || 0}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#16a34a', fontWeight: 600 }}>
                        {med.totalReceivedQty || 0}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: (med.pendingQty || 0) > 0 ? '#b45309' : '#64748b', fontWeight: 600 }}>
                        {med.pendingQty || 0}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                        {formatCurrency(med.totalSpend)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', color: '#0891b2', fontWeight: 600 }}>
                        {formatCurrency(med.avgUnitPrice)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TABLE 3: DAMAGED / REJECTIONS AUDIT LOG */}
        {activeReportSection === 'damages' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                  <th style={{ padding: '0.75rem 1rem' }}>PO Number</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Receipt Date</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Medicine Name</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Batch Number</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#dc2626' }}>Damaged Qty</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Recorded Reason</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Logged By</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                      Loading damaged consignments audit log...
                    </td>
                  </tr>
                ) : filteredDamages.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                      <CheckCircle2 size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#16a34a' }} />
                      No damaged or rejected goods recorded. 100% intake quality maintained.
                    </td>
                  </tr>
                ) : (
                  filteredDamages.map((dmg, idx) => (
                    <tr
                      key={idx}
                      style={{ borderBottom: '1px solid #f1f5f9' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#fef2f2')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                        {dmg.poNumber}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {formatDate(dmg.receivedDate)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                        {dmg.medicineName}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#475569' }}>
                        {dmg.batchNumber || '—'}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', fontWeight: 700, color: '#dc2626' }}>
                        {dmg.damagedQuantity} units
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#991b1b', fontStyle: 'italic' }}>
                        {dmg.reason || 'Unspecified defect'}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {dmg.receivedBy || 'Staff'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

