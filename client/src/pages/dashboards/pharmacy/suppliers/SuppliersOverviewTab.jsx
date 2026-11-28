/**
 * Suppliers & Reports — Overview Dashboard Tab
 * 
 * Production-ready real database-connected summary dashboard:
 * - 11 real KPI cards (Active suppliers, total suppliers, period POs, pending POs,
 *   partially received POs, completed goods receipts, purchase value, sales turnover,
 *   current inventory valuation, low-stock medicines, expiring batches)
 * - Date range filters (Today, Yesterday, This Week, This Month, This Year, Custom)
 * - Visualizations: Daily Purchases vs Sales trends, tender distribution,
 *   movement audit, top-selling and frequently purchased medicines
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  ClipboardList,
  DollarSign,
  TrendingUp,
  Package,
  AlertTriangle,
  RefreshCw,
  Calendar,
  CheckCircle2,
  Clock,
  ShoppingBag,
  CreditCard,
  Plus,
  ArrowRight,
} from 'lucide-react';
import { pharmacyService } from '../../../../services/pharmacy.service';

export default function SuppliersOverviewTab({ onNavigateSubTab, onNavigateTab: _onNavigateTab }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rangePreset, setRangePreset] = useState('month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const fetchOverview = useCallback(() => {
    setLoading(true);
    setError('');

    const params = {
      range: rangePreset,
      startDate: rangePreset === 'custom' ? startDate : undefined,
      endDate: rangePreset === 'custom' ? endDate : undefined,
    };

    pharmacyService
      .getSuppliersReportsOverview(params)
      .then((res) => {
        setData(res.data?.data ? res.data.data : res.data || {});
      })
      .catch((err) => {
        console.error('Failed to load suppliers overview:', err);
        setError('Failed to fetch overview analytics. Please retry.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [rangePreset, startDate, endDate]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const summary = data?.summary || {
    totalActiveSuppliers: 0,
    totalSuppliers: 0,
    periodPurchaseOrdersCount: 0,
    pendingPurchaseOrders: 0,
    partiallyReceivedOrders: 0,
    completedGoodsReceipts: 0,
    totalPurchaseValue: 0,
    totalPharmacySales: 0,
    totalPharmacyCollections: 0,
    currentInventoryValue: 0,
    lowStockMedicines: 0,
    expiringBatches: 0,
    expiredBatches: 0,
  };

  const dailyPurchases = data?.dailyPurchasesTrend || [];
  const dailySales = data?.dailySalesTrend || [];
  const topSelling = data?.topSellingMedicines || [];
  const frequentlyPurchased = data?.frequentlyPurchasedMedicines || [];
  const paymentBreakdown = data?.paymentBreakdown || { cash: 0, card: 0, upi: 0, insurance: 0 };
  const movementSummary = data?.movementSummary || { received: 0, issued: 0, adjusted: 0, returned: 0 };

  const totalTender =
    (paymentBreakdown.cash || 0) +
    (paymentBreakdown.card || 0) +
    (paymentBreakdown.upi || 0) +
    (paymentBreakdown.insurance || 0);

  return (
    <div className="pharm-container" style={{ maxWidth: '1440px', margin: '0 auto' }}>
      {/* ── Page Header ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">PROCUREMENT & ANALYTICS INTELLIGENCE</div>
          <h1 className="pharm-header-title">Suppliers & Procurement Overview</h1>
          <p className="pharm-header-subtitle">
            Monitor vendor relationships, procurement pipeline, warehouse inventory valuation, and sales turnover.
          </p>
        </div>
        <div className="pharm-header-actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--secondary"
            onClick={fetchOverview}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? 'rec-spin' : ''} />
            <span>Recalculate</span>
          </button>
          <button
            type="button"
            className="pharm-btn pharm-btn--primary"
            onClick={() => onNavigateSubTab && onNavigateSubTab('purchases')}
          >
            <Plus size={16} />
            <span>Issue Purchase Order</span>
          </button>
        </div>
      </div>

      {/* ── Period Selector Bar ── */}
      <div
        className="pharm-filter-bar"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Calendar size={18} style={{ color: '#0891b2' }} />
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Analytics Reporting Period:
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {[
            { id: 'today', label: 'Today' },
            { id: 'yesterday', label: 'Yesterday' },
            { id: 'week', label: 'This Week' },
            { id: 'month', label: 'This Month' },
            { id: 'year', label: 'This Year' },
            { id: 'custom', label: 'Custom Range' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`pharm-btn pharm-btn--sm ${rangePreset === item.id ? 'pharm-btn--primary' : 'pharm-btn--secondary'}`}
              onClick={() => setRangePreset(item.id)}
            >
              {item.label}
            </button>
          ))}

          {rangePreset === 'custom' && (
            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', marginLeft: '0.5rem' }}>
              <input
                type="date"
                className="pharm-form-input"
                style={{ padding: '0.3rem 0.5rem', fontSize: '0.8rem' }}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>to</span>
              <input
                type="date"
                className="pharm-form-input"
                style={{ padding: '0.3rem 0.5rem', fontSize: '0.8rem' }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div
          style={{
            padding: '0.85rem 1rem',
            background: '#fee2e2',
            borderRadius: '8px',
            color: '#b91c1c',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* ── 11 Real Database-Connected KPI Cards ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        {/* Card 1 & 2: Active / Total Suppliers */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('suppliers')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Active Suppliers
            </span>
            <Building2 size={18} style={{ color: '#0891b2' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0891b2' }}>
            {summary.totalActiveSuppliers}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Out of {summary.totalSuppliers} registered vendors
          </div>
        </div>

        {/* Card 3: Purchase Orders in Period */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('purchases')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Orders Created
            </span>
            <ClipboardList size={18} style={{ color: '#6366f1' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {summary.periodPurchaseOrdersCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            In selected period
          </div>
        </div>

        {/* Card 4: Pending Purchase Orders */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('purchases')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Pending Deliveries
            </span>
            <Clock size={18} style={{ color: '#d97706' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#d97706' }}>
            {summary.pendingPurchaseOrders}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Awaiting vendor fulfillment
          </div>
        </div>

        {/* Card 5: Partially Received */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('purchases')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Partial Shipments
            </span>
            <Package size={18} style={{ color: '#0284c7' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0284c7' }}>
            {summary.partiallyReceivedOrders}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Partially received consignments
          </div>
        </div>

        {/* Card 6: Completed Goods Receipts */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('purchases')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Fulfilled Receipts
            </span>
            <CheckCircle2 size={18} style={{ color: '#059669' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#059669' }}>
            {summary.completedGoodsReceipts}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            GRNs received into stock
          </div>
        </div>

        {/* Card 7: Total Purchase Value */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('purchase-reports')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Purchase Spend
            </span>
            <DollarSign size={18} style={{ color: '#7c3aed' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#7c3aed' }}>
            ${Number(summary.totalPurchaseValue || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Procurement expenditure
          </div>
        </div>

        {/* Card 8: Total Pharmacy Sales */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('sales-reports')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Sales Turnover
            </span>
            <TrendingUp size={18} style={{ color: '#059669' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#059669' }}>
            ${Number(summary.totalPharmacySales || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Collected: ${Number(summary.totalPharmacyCollections || 0).toFixed(2)}
          </div>
        </div>

        {/* Card 9: Current Inventory Valuation */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', border: '2px solid rgba(8, 145, 178, 0.3)', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('inventory-reports')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
              Inventory Valuation
            </span>
            <DollarSign size={18} style={{ color: '#0891b2' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0891b2' }}>
            ${Number(summary.currentInventoryValue || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Non-expired warehouse stock
          </div>
        </div>

        {/* Card 10: Low-Stock Medicines */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('inventory-reports')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Low-Stock SKUs
            </span>
            <AlertTriangle size={18} style={{ color: '#dc2626' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: summary.lowStockMedicines > 0 ? '#dc2626' : '#059669' }}>
            {summary.lowStockMedicines}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            At or below reorder level
          </div>
        </div>

        {/* Card 11: Expiring Batches */}
        <div
          className="pharm-card"
          style={{ padding: '1.15rem', cursor: 'pointer' }}
          onClick={() => onNavigateSubTab && onNavigateSubTab('inventory-reports')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Expiring Soon
            </span>
            <Clock size={18} style={{ color: '#ea580c' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#ea580c' }}>
            {summary.expiringBatches}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Batches expiring ≤ 90 days
          </div>
        </div>
      </div>

      {/* ── Comparative Visualizations: Purchases vs Sales Trends ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(360px, 1fr)', gap: '1.5rem', marginBottom: '1.5rem', alignItems: 'start' }}>
        {/* Purchases & Sales 7-Day Audit Trend */}
        <div className="pharm-card">
          <div className="pharm-card-header" style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TrendingUp size={18} style={{ color: '#0891b2' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>
                Purchases vs. Sales Financial Trend (Past 7 Days)
              </h3>
            </div>
          </div>

          <div className="pharm-card-body" style={{ padding: 0 }}>
            <div className="pharm-table-wrap" style={{ border: 'none' }}>
              <table className="pharm-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th style={{ textAlign: 'right' }}>Procurement Spend</th>
                    <th style={{ textAlign: 'right' }}>Pharmacy Sales</th>
                    <th style={{ textAlign: 'right' }}>Cash Collections</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyPurchases.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                        No financial activity logged in this period.
                      </td>
                    </tr>
                  ) : (
                    dailyPurchases.map((row, idx) => {
                      const salesRow = dailySales[idx] || {};
                      return (
                        <tr key={row.date || idx}>
                          <td style={{ fontWeight: 600 }}>{row.label || row.date}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#7c3aed' }}>
                            ${Number(row.amount || 0).toFixed(2)}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#0891b2' }}>
                            ${Number(salesRow.sales || 0).toFixed(2)}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#059669' }}>
                            ${Number(salesRow.collected || 0).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Payment Tender Distribution & Inventory Movement Summary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Tender Breakdown */}
          <div className="pharm-card">
            <div className="pharm-card-header" style={{ padding: '0.85rem 1rem', borderBottom: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <CreditCard size={16} style={{ color: '#0891b2' }} />
                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0 }}>Sales Tender Distribution</h4>
              </div>
            </div>
            <div className="pharm-card-body" style={{ padding: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {[
                  { label: 'Physical Cash', amount: paymentBreakdown.cash, color: '#059669' },
                  { label: 'Credit / Debit Card (POS)', amount: paymentBreakdown.card, color: '#7c3aed' },
                  { label: 'UPI / Digital QR Code', amount: paymentBreakdown.upi, color: '#0891b2' },
                  { label: 'Insurance Settlements', amount: paymentBreakdown.insurance, color: '#d97706' },
                ].map((item, i) => {
                  const pct = totalTender > 0 ? ((item.amount || 0) / totalTender) * 100 : 0;
                  return (
                    <div key={i}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.825rem', marginBottom: '0.25rem' }}>
                        <span style={{ fontWeight: 600 }}>{item.label}</span>
                        <span>
                          <strong>${Number(item.amount || 0).toFixed(2)}</strong> ({pct.toFixed(1)}%)
                        </span>
                      </div>
                      <div style={{ width: '100%', height: '6px', background: 'var(--border-color)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: item.color, borderRadius: '3px' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Inventory Movement Audit */}
          <div className="pharm-card">
            <div className="pharm-card-header" style={{ padding: '0.85rem 1rem', borderBottom: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Package size={16} style={{ color: '#0891b2' }} />
                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0 }}>Warehouse Inventory Movements</h4>
              </div>
            </div>
            <div className="pharm-card-body" style={{ padding: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                <div style={{ background: '#ecfdf5', padding: '0.75rem', borderRadius: '8px', border: '1px solid #a7f3d0' }}>
                  <div style={{ fontSize: '0.75rem', color: '#065f46', fontWeight: 600 }}>GOODS RECEIVED</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669' }}>
                    {movementSummary.received} Receipts
                  </div>
                </div>
                <div style={{ background: '#eff6ff', padding: '0.75rem', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                  <div style={{ fontSize: '0.75rem', color: '#1e40af', fontWeight: 600 }}>DISPENSED / ISSUED</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#2563eb' }}>
                    {movementSummary.issued} Dispensations
                  </div>
                </div>
                <div style={{ background: '#fef3c7', padding: '0.75rem', borderRadius: '8px', border: '1px solid #fde68a' }}>
                  <div style={{ fontSize: '0.75rem', color: '#92400e', fontWeight: 600 }}>STOCK ADJUSTMENTS</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#d97706' }}>
                    {movementSummary.adjusted} Audited
                  </div>
                </div>
                <div style={{ background: '#fee2e2', padding: '0.75rem', borderRadius: '8px', border: '1px solid #fca5a5' }}>
                  <div style={{ fontSize: '0.75rem', color: '#991b1b', fontWeight: 600 }}>RETURNS PROCESSED</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#dc2626' }}>
                    {movementSummary.returned} RMAs
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Top Selling & Frequently Purchased Medicines ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
        {/* Top Frequently Dispensed Drugs */}
        <div className="pharm-card">
          <div className="pharm-card-header" style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShoppingBag size={18} style={{ color: '#0891b2' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>Top Selling Medications</h3>
            </div>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={() => onNavigateSubTab && onNavigateSubTab('sales-reports')}
            >
              <span>Sales Reports</span>
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="pharm-card-body" style={{ padding: 0 }}>
            <div className="pharm-table-wrap" style={{ border: 'none' }}>
              <table className="pharm-table">
                <thead>
                  <tr>
                    <th>Medication</th>
                    <th style={{ textAlign: 'center' }}>Units Sold</th>
                    <th style={{ textAlign: 'right' }}>Revenue Generated</th>
                  </tr>
                </thead>
                <tbody>
                  {topSelling.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                        No sales transactions in selected period.
                      </td>
                    </tr>
                  ) : (
                    topSelling.map((med, idx) => (
                      <tr key={idx}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{med.name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Rank #{idx + 1}</div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="pharm-badge pharm-badge--success" style={{ fontWeight: 700 }}>
                            {med.unitsSold} units
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#0891b2' }}>
                          ${Number(med.revenue || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Frequently Purchased Medicines */}
        <div className="pharm-card">
          <div className="pharm-card-header" style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ClipboardList size={18} style={{ color: '#7c3aed' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>Frequently Purchased Requisitions</h3>
            </div>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={() => onNavigateSubTab && onNavigateSubTab('purchase-reports')}
            >
              <span>Purchase Reports</span>
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="pharm-card-body" style={{ padding: 0 }}>
            <div className="pharm-table-wrap" style={{ border: 'none' }}>
              <table className="pharm-table">
                <thead>
                  <tr>
                    <th>Medication</th>
                    <th style={{ textAlign: 'center' }}>Units Requisitioned</th>
                    <th style={{ textAlign: 'right' }}>Purchase Spend</th>
                  </tr>
                </thead>
                <tbody>
                  {frequentlyPurchased.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                        No purchase orders logged in selected period.
                      </td>
                    </tr>
                  ) : (
                    frequentlyPurchased.map((med, idx) => (
                      <tr key={idx}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{med.name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            Across {med.ordersCount} purchase order(s)
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="pharm-badge pharm-badge--info" style={{ fontWeight: 700 }}>
                            {med.unitsOrdered} units
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#7c3aed' }}>
                          ${Number(med.totalSpend || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

