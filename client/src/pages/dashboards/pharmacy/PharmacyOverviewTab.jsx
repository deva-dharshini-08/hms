/**
 * Pharmacy Overview & Command Center Tab
 * 
 * Professional, reliable, real-data dashboard for Hospital Pharmacy operations:
 * - Clean standard header with breadcrumbs, current date, and refresh trigger
 * - 5 Quick action shortcuts to the 5 primary pharmacy modules
 * - 6 Key Performance Indicator cards (Medicines, Low Stock, Near-Expiry, Expired, Sales, Dispensing)
 * - Inventory Health summary (In-Stock, Low-Stock, Out-of-Stock, Near-Expiry, Expired, Usable Units)
 * - Low-Stock early warning alerts table with replenishment action triggers
 * - Batch Expiry risk alerts list with days-remaining countdowns and quarantine actions
 * - Sales and procurement financial summary (role-permission guarded)
 * - Recent pharmacy activity & operational audit feed
 * - Pending prescriptions review queue with clinical modal and direct dispensing fulfillment
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Layers,
  Package,
  Pill,
  CreditCard,
  Clock,
  AlertTriangle,
  Calendar,
  RefreshCw,
  CheckCircle2,
  Eye,
  ArrowRight,
  TrendingUp,
  X,
  ChevronRight,
  AlertCircle,
  BarChart3,
  SlidersHorizontal,
  ClipboardList,
  ShieldAlert,
  ShoppingCart,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';
import './PharmacyOverviewTab.css';

export default function PharmacyOverviewTab({ user, onNavigateTab, onSelectPrescription }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedRx, setSelectedRx] = useState(null);

  const fetchOverview = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const res = await pharmacyService.getDashboard();
      setData(res.data);
    } catch (err) {
      console.error('Failed to load pharmacy dashboard metrics:', err);
      setError(
        err.response?.data?.message ||
        err.message ||
        'Unable to retrieve real-time pharmacy operational metrics. Check server connection.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Formatted date using standard application conventions (e.g. "Friday, 30 Oct 2026")
  const currentDateFormatted = useMemo(() => {
    const d = new Date();
    return d.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, []);

  // Check role authorization for financial cards & sections
  const roleName = (user?.roleName || user?.role?.name || user?.role || '').toLowerCase();
  const userCanViewFinancials = data?.canViewFinancials ?? ['pharmacist', 'super_admin', 'hospital_admin', 'billing_staff'].includes(roleName);

  // Safe destructuring of real backend response data (no fabricated dummy fallbacks)
  const kpis = data?.kpis || null;
  const inventoryHealth = data?.inventoryHealth || null;
  const financialSummary = data?.financialSummary || null;
  const lowStockAlerts = data?.lowStockAlerts || [];
  const expiryAlerts = data?.expiryAlerts || [];
  const recentActivity = data?.recentActivity || [];
  const pendingPrescriptions = data?.pendingPrescriptions || [];

  return (
    <div className="pharm-overview-container" role="region" aria-label="Pharmacy Dashboard">
      {/* ── 1. Standard Dashboard Header ── */}
      <div className="pharm-dash-header">
        <div className="pharm-dash-header__left">
          <div className="pharm-dash-header__breadcrumbs">
            <span>Pharmacy Management</span>
            <ChevronRight size={13} aria-hidden="true" />
            <span>Dashboard</span>
          </div>
          <h1 className="pharm-dash-header__title">Pharmacy Dashboard</h1>
          <p className="pharm-dash-header__desc">
            Monitor medicine inventory, expiry risks, dispensing, and pharmacy sales.
          </p>
        </div>

        <div className="pharm-dash-header__right">
          <div className="pharm-dash-header__date-badge" title="Current Hospital Operating Date">
            <Calendar size={14} style={{ color: '#0891b2' }} aria-hidden="true" />
            <span>{currentDateFormatted}</span>
          </div>

          </div>
      </div>

      {/* ── Error Notification with Retry Trigger ── */}
      {error && (
        <div
          style={{
            padding: '0.85rem 1.25rem',
            background: '#fee2e2',
            borderRadius: '10px',
            color: '#b91c1c',
            border: '1px solid #fecaca',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
          role="alert"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <AlertCircle size={18} aria-hidden="true" />
            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{error}</span>
          </div>
          <button
            type="button"
            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
            onClick={() => fetchOverview(false)}
            aria-label="Retry loading dashboard"
          >
            Retry Request
          </button>
        </div>
      )}

      {/* ── 2. Quick Actions Bar ── */}
      <div className="pharm-quick-actions-bar" role="toolbar" aria-label="Pharmacy Quick Navigation">
        <button
          type="button"
          className="pharm-quick-action-btn"
          onClick={() => onNavigateTab('medicines')}
          title="Open Formulary Medicine Catalog"
        >
          <Layers size={15} style={{ color: '#0891b2' }} aria-hidden="true" />
          <span>Medicine Catalog</span>
        </button>

        <button
          type="button"
          className="pharm-quick-action-btn"
          onClick={() => onNavigateTab('inventory-expiry')}
          title="Open Inventory & Expiry Workstation"
        >
          <Package size={15} style={{ color: '#0891b2' }} aria-hidden="true" />
          <span>Inventory & Expiry</span>
        </button>

        <button
          type="button"
          className="pharm-quick-action-btn"
          onClick={() => onNavigateTab('prescription-dispensing')}
          title="Open Prescription Queue & Dispensing Workstation"
        >
          <Pill size={15} style={{ color: '#0891b2' }} aria-hidden="true" />
          <span>Prescription & Dispensing</span>
        </button>

        <button
          type="button"
          className="pharm-quick-action-btn"
          onClick={() => onNavigateTab('sales-billing')}
          title="Open Sales & Billing Workstation"
        >
          <CreditCard size={15} style={{ color: '#0891b2' }} aria-hidden="true" />
          <span>Sales & Billing</span>
        </button>

        <button
          type="button"
          className="pharm-quick-action-btn"
          onClick={() => onNavigateTab('suppliers-reports')}
          title="Open Suppliers Directory & Analytical Reports"
        >
          <BarChart3 size={15} style={{ color: '#0891b2' }} aria-hidden="true" />
          <span>Suppliers & Reports</span>
        </button>
      </div>

      {/* ── 3. Six Important KPI Cards ── */}
      <div className="pharm-kpi-grid-six" role="region" aria-label="Key Performance Indicators">
        {/* Card 1: Total Medicines */}
        <div
          className="pharm-kpi-card-v2"
          onClick={() => onNavigateTab('medicines')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onNavigateTab('medicines')}
          title="View Medicine Catalog formulary entries"
        >
          <div className="pharm-kpi-card-v2__top">
            <div className="pharm-kpi-card-v2__icon-wrap" style={{ background: 'rgba(8, 145, 178, 0.1)', color: '#0891b2' }}>
              <Layers size={19} aria-hidden="true" />
            </div>
            <span className="pharm-badge pharm-badge--info">Catalog</span>
          </div>
          <div className="pharm-kpi-card-v2__label">Total Medicines</div>
          <div className="pharm-kpi-card-v2__value">
            {loading && !kpis ? (
              <span className="pharm-skeleton-text" style={{ width: '60px' }}>&nbsp;</span>
            ) : (
              kpis?.totalMedicines ?? 0
            )}
          </div>
          <div className="pharm-kpi-card-v2__subtext">
            <span>Distinct formulary drugs</span>
            <ChevronRight size={13} style={{ marginLeft: 'auto' }} aria-hidden="true" />
          </div>
        </div>

        {/* Card 2: Low-Stock Medicines */}
        <div
          className="pharm-kpi-card-v2"
          onClick={() => onNavigateTab('inventory-expiry', { subtab: 'low-stock' })}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onNavigateTab('inventory-expiry', { subtab: 'low-stock' })}
          title="View medicines at or below reorder threshold"
        >
          <div className="pharm-kpi-card-v2__top">
            <div className="pharm-kpi-card-v2__icon-wrap" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
              <AlertTriangle size={19} aria-hidden="true" />
            </div>
            <span className="pharm-badge pharm-badge--danger">Stock Alert</span>
          </div>
          <div className="pharm-kpi-card-v2__label">Low-Stock Medicines</div>
          <div className="pharm-kpi-card-v2__value" style={{ color: '#dc2626' }}>
            {loading && !kpis ? (
              <span className="pharm-skeleton-text" style={{ width: '50px' }}>&nbsp;</span>
            ) : (
              kpis?.lowStockMedicines ?? 0
            )}
          </div>
          <div className="pharm-kpi-card-v2__subtext">
            <span>At or below reorder level</span>
            <ChevronRight size={13} style={{ marginLeft: 'auto' }} aria-hidden="true" />
          </div>
        </div>

        {/* Card 3: Near-Expiry Batches */}
        <div
          className="pharm-kpi-card-v2"
          onClick={() => onNavigateTab('inventory-expiry', { subtab: 'batches' })}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onNavigateTab('inventory-expiry', { subtab: 'batches' })}
          title={`View batches expiring within the configured ${kpis?.expiryWindowDays || 30}-day alert window`}
        >
          <div className="pharm-kpi-card-v2__top">
            <div className="pharm-kpi-card-v2__icon-wrap" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
              <Clock size={19} aria-hidden="true" />
            </div>
            <span className="pharm-badge pharm-badge--warning">
              &lt; {kpis?.expiryWindowDays || 30} Days
            </span>
          </div>
          <div className="pharm-kpi-card-v2__label">Near-Expiry Batches</div>
          <div className="pharm-kpi-card-v2__value" style={{ color: '#d97706' }}>
            {loading && !kpis ? (
              <span className="pharm-skeleton-text" style={{ width: '50px' }}>&nbsp;</span>
            ) : (
              kpis?.nearExpiryBatches ?? 0
            )}
          </div>
          <div className="pharm-kpi-card-v2__subtext">
            <span>Expiring within {kpis?.expiryWindowDays || 30} days</span>
            <ChevronRight size={13} style={{ marginLeft: 'auto' }} aria-hidden="true" />
          </div>
        </div>

        {/* Card 4: Expired Batches */}
        <div
          className="pharm-kpi-card-v2"
          onClick={() => onNavigateTab('inventory-expiry', { subtab: 'batches' })}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onNavigateTab('inventory-expiry', { subtab: 'batches' })}
          title="View expired batches quarantined from clinical dispensing"
        >
          <div className="pharm-kpi-card-v2__top">
            <div className="pharm-kpi-card-v2__icon-wrap" style={{ background: 'rgba(185, 28, 28, 0.1)', color: '#b91c1c' }}>
              <ShieldAlert size={19} aria-hidden="true" />
            </div>
            <span className="pharm-badge pharm-badge--danger">Quarantine</span>
          </div>
          <div className="pharm-kpi-card-v2__label">Expired Batches</div>
          <div className="pharm-kpi-card-v2__value" style={{ color: '#b91c1c' }}>
            {loading && !kpis ? (
              <span className="pharm-skeleton-text" style={{ width: '50px' }}>&nbsp;</span>
            ) : (
              kpis?.expiredBatches ?? 0
            )}
          </div>
          <div className="pharm-kpi-card-v2__subtext">
            <span>Blocked from dispensing</span>
            <ChevronRight size={13} style={{ marginLeft: 'auto' }} aria-hidden="true" />
          </div>
        </div>

        {/* Card 5: Today's Pharmacy Sales (Role Guarded) */}
        {userCanViewFinancials && (
          <div
            className="pharm-kpi-card-v2"
            onClick={() => onNavigateTab('sales-billing', { subtab: 'invoices' })}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onNavigateTab('sales-billing', { subtab: 'invoices' })}
            title="View today's collected sales and billing records"
          >
            <div className="pharm-kpi-card-v2__top">
              <div className="pharm-kpi-card-v2__icon-wrap" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                <CreditCard size={19} aria-hidden="true" />
              </div>
              <span className="pharm-badge pharm-badge--success">Today</span>
            </div>
            <div className="pharm-kpi-card-v2__label">Today's Sales</div>
            <div className="pharm-kpi-card-v2__value" style={{ color: '#059669' }}>
              {loading && !kpis ? (
                <span className="pharm-skeleton-text" style={{ width: '90px' }}>&nbsp;</span>
              ) : (
                `₹ ${Number(kpis?.todaySales || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              )}
            </div>
            <div className="pharm-kpi-card-v2__subtext">
              <span>Paid & collected sales</span>
              <ChevronRight size={13} style={{ marginLeft: 'auto' }} aria-hidden="true" />
            </div>
          </div>
        )}

        {/* Card 6: Today's Dispensing Activity */}
        <div
          className="pharm-kpi-card-v2"
          onClick={() => onNavigateTab('prescription-dispensing', { subtab: 'dispensing' })}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onNavigateTab('prescription-dispensing', { subtab: 'dispensing' })}
          title="View today's completed dispensations workstation"
        >
          <div className="pharm-kpi-card-v2__top">
            <div className="pharm-kpi-card-v2__icon-wrap" style={{ background: 'rgba(8, 145, 178, 0.1)', color: '#0891b2' }}>
              <CheckCircle2 size={19} aria-hidden="true" />
            </div>
            <span className="pharm-badge pharm-badge--info">Fulfillment</span>
          </div>
          <div className="pharm-kpi-card-v2__label">Today's Dispensing</div>
          <div className="pharm-kpi-card-v2__value" style={{ color: '#0891b2' }}>
            {loading && !kpis ? (
              <span className="pharm-skeleton-text" style={{ width: '50px' }}>&nbsp;</span>
            ) : (
              kpis?.todayDispensations ?? 0
            )}
          </div>
          <div className="pharm-kpi-card-v2__subtext">
            <span>Completed orders fulfilled</span>
            <ChevronRight size={13} style={{ marginLeft: 'auto' }} aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* ── 4. Inventory Health Summary Strip ── */}
      <div className="pharm-inventory-health-card" role="region" aria-label="Inventory Health Summary">
        <div className="pharm-inventory-health-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Package size={18} style={{ color: '#0891b2' }} aria-hidden="true" />
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              Inventory Health Summary
            </h2>
          </div>
          <button
            type="button"
            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
            onClick={() => onNavigateTab('inventory-expiry')}
            title="Open central Inventory & Expiry workspace"
          >
            <span>Manage Inventory & Expiry</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="pharm-inventory-health-grid">
          <div className="pharm-health-stat">
            <span className="pharm-health-stat__label">In-Stock</span>
            <span className="pharm-health-stat__value" style={{ color: '#16a34a' }}>
              {loading && !inventoryHealth ? '—' : inventoryHealth?.inStock ?? 0}
            </span>
            <span className="pharm-health-stat__sub">Healthy stock levels</span>
          </div>

          <div className="pharm-health-stat">
            <span className="pharm-health-stat__label">Low-Stock</span>
            <span className="pharm-health-stat__value" style={{ color: '#d97706' }}>
              {loading && !inventoryHealth ? '—' : inventoryHealth?.lowStock ?? 0}
            </span>
            <span className="pharm-health-stat__sub">Reorder required</span>
          </div>

          <div className="pharm-health-stat">
            <span className="pharm-health-stat__label">Out-of-Stock</span>
            <span className="pharm-health-stat__value" style={{ color: '#dc2626' }}>
              {loading && !inventoryHealth ? '—' : inventoryHealth?.outOfStock ?? 0}
            </span>
            <span className="pharm-health-stat__sub">Stock exhausted (0 units)</span>
          </div>

          <div className="pharm-health-stat">
            <span className="pharm-health-stat__label">Near-Expiry</span>
            <span className="pharm-health-stat__value" style={{ color: '#f59e0b' }}>
              {loading && !inventoryHealth ? '—' : inventoryHealth?.nearExpiry ?? 0}
            </span>
            <span className="pharm-health-stat__sub">&lt; {kpis?.expiryWindowDays || 30} days window</span>
          </div>

          <div className="pharm-health-stat">
            <span className="pharm-health-stat__label">Expired</span>
            <span className="pharm-health-stat__value" style={{ color: '#b91c1c' }}>
              {loading && !inventoryHealth ? '—' : inventoryHealth?.expired ?? 0}
            </span>
            <span className="pharm-health-stat__sub">Quarantined batches</span>
          </div>

          <div className="pharm-health-stat">
            <span className="pharm-health-stat__label">Total Usable Warehouse Stock</span>
            <span className="pharm-health-stat__value" style={{ color: '#0891b2' }}>
              {loading && !inventoryHealth
                ? '—'
                : Number(inventoryHealth?.totalWarehouseStock || 0).toLocaleString('en-IN')}
            </span>
            <span className="pharm-health-stat__sub">Across {inventoryHealth?.totalMedicines ?? 0} formulary drugs</span>
          </div>
        </div>
      </div>

      {/* ── 5. Dual Split Grid: Low-Stock Alerts & Expiry Alerts ── */}
      <div className="pharm-dash-grid-two">
        {/* Left: Low-Stock Early Warnings */}
        <div className="pharm-card" role="region" aria-label="Low-Stock Alerts">
          <div className="pharm-card-header">
            <h2 className="pharm-card-title">
              <AlertTriangle size={18} style={{ color: '#dc2626' }} aria-hidden="true" />
              <span>Low-Stock Early Warning Alerts</span>
            </h2>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={() => onNavigateTab('inventory-expiry', { subtab: 'low-stock' })}
              title="View complete low stock alerts list"
            >
              <span>View All</span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
          <div className="pharm-card-body" style={{ padding: 0 }}>
            <div className="pharm-table-wrap" style={{ border: 'none' }}>
              <table className="pharm-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Form</th>
                    <th>Usable Stock</th>
                    <th>Reorder</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockAlerts.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{item.name}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{item.strength}</div>
                      </td>
                      <td style={{ fontSize: '0.8rem' }}>{item.dosageForm}</td>
                      <td>
                        <span style={{ fontWeight: 800, color: item.availableStock === 0 ? '#dc2626' : '#d97706' }}>
                          {item.availableStock}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{item.reorderLevel}</td>
                      <td>
                        <span className={`pharm-badge ${item.availableStock === 0 ? 'pharm-badge--danger' : 'pharm-badge--warning'}`}>
                          {item.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                          style={{ fontSize: '0.74rem' }}
                          onClick={() => onNavigateTab('suppliers-reports', { subtab: 'orders' })}
                          title="Generate replenishment purchase requisition"
                        >
                          <ShoppingCart size={13} style={{ marginRight: '0.25rem' }} aria-hidden="true" />
                          Reorder
                        </button>
                      </td>
                    </tr>
                  ))}
                  {lowStockAlerts.length === 0 && !loading && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                        <CheckCircle2 size={24} style={{ color: '#16a34a', margin: '0 auto 0.4rem' }} aria-hidden="true" />
                        <div style={{ fontWeight: 600 }}>All medicine inventory levels healthy</div>
                        <span style={{ fontSize: '0.78rem' }}>No medicines are currently at or below configured reorder points.</span>
                      </td>
                    </tr>
                  )}
                  {loading && !data && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '1.75rem', color: 'var(--text-secondary)' }}>
                        Loading inventory alert records...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Expiry Alerts */}
        <div className="pharm-card" role="region" aria-label="Critical Expiry Alerts">
          <div className="pharm-card-header">
            <h2 className="pharm-card-title">
              <Clock size={18} style={{ color: '#d97706' }} aria-hidden="true" />
              <span>Critical Expiry Alerts</span>
            </h2>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={() => onNavigateTab('inventory-expiry', { subtab: 'batches' })}
              title="View all inventory lots and expiry batches"
            >
              <span>View All Batches</span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
          <div className="pharm-card-body" style={{ padding: 0 }}>
            <div className="pharm-table-wrap" style={{ border: 'none' }}>
              <table className="pharm-table">
                <thead>
                  <tr>
                    <th>Batch Lot</th>
                    <th>Medicine</th>
                    <th>Expiry Date</th>
                    <th>Units</th>
                    <th>Timeline</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {expiryAlerts.map((batch) => (
                    <tr key={batch.id}>
                      <td style={{ fontWeight: 700, color: '#0891b2' }}>{batch.batchNumber}</td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', maxWidth: '130px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {batch.medicineName}
                        </div>
                      </td>
                      <td style={{ fontSize: '0.8rem' }}>{batch.expiryDate}</td>
                      <td style={{ fontWeight: 700 }}>{batch.remainingStock ?? batch.availableQuantity}</td>
                      <td>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: batch.daysRemaining < 0 ? '#b91c1c' : '#d97706' }}>
                          {batch.daysRemaining < 0
                            ? `Expired ${Math.abs(batch.daysRemaining)}d ago`
                            : `In ${batch.daysRemaining} days`}
                        </span>
                      </td>
                      <td>
                        <span className={`pharm-badge ${batch.status === 'Expired' ? 'pharm-badge--danger' : 'pharm-badge--warning'}`}>
                          {batch.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                          style={{ fontSize: '0.74rem' }}
                          onClick={() => onNavigateTab('inventory-expiry', { subtab: 'batches' })}
                          title="Inspect batch in Batches & Expiry tab"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                  {expiryAlerts.length === 0 && !loading && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                        <CheckCircle2 size={24} style={{ color: '#16a34a', margin: '0 auto 0.4rem' }} aria-hidden="true" />
                        <div style={{ fontWeight: 600 }}>No expiry risks detected</div>
                        <span style={{ fontSize: '0.78rem' }}>All active lots have shelf life exceeding the {kpis?.expiryWindowDays || 30}-day threshold.</span>
                      </td>
                    </tr>
                  )}
                  {loading && !data && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '1.75rem', color: 'var(--text-secondary)' }}>
                        Loading batch expiry records...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* ── 6. Dual Split Grid: Financial Summary & Recent Activity ── */}
      <div className="pharm-dash-grid-two">
        {/* Left: Financial & Sales Summary (Shown only if authorized) */}
        {userCanViewFinancials && (
          <div className="pharm-card" role="region" aria-label="Sales and Procurement Summary">
            <div className="pharm-card-header">
              <h2 className="pharm-card-title">
                <CreditCard size={18} style={{ color: '#059669' }} aria-hidden="true" />
                <span>Sales & Procurement Financial Overview</span>
              </h2>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => onNavigateTab('sales-billing')}
                title="View Sales & Billing Invoices"
              >
                <span>Sales & Invoices</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
            <div className="pharm-card-body">
              <div className="pharm-financial-summary-grid">
                <div className="pharm-financial-item">
                  <span className="pharm-financial-label">Today's Revenue</span>
                  <span className="pharm-financial-value" style={{ color: '#059669' }}>
                    {loading && !financialSummary
                      ? '—'
                      : `₹ ${Number(financialSummary?.todaySales || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                  <span className="pharm-financial-sub">
                    {financialSummary?.completedSalesCount ?? 0} completed transactions
                  </span>
                </div>

                <div className="pharm-financial-item">
                  <span className="pharm-financial-label">7-Day Sales Volume</span>
                  <span className="pharm-financial-value" style={{ color: '#0891b2' }}>
                    {loading && !financialSummary
                      ? '—'
                      : `₹ ${Number(financialSummary?.sevenDaySales || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                  <span className="pharm-financial-sub">Rolling 7-day revenue</span>
                </div>

                <div className="pharm-financial-item">
                  <span className="pharm-financial-label">Pending / Unpaid Bills</span>
                  <span
                    className="pharm-financial-value"
                    style={{ color: (financialSummary?.pendingBillsCount ?? 0) > 0 ? '#d97706' : '#64748b' }}
                  >
                    {loading && !financialSummary ? '—' : financialSummary?.pendingBillsCount ?? 0}
                  </span>
                  <span className="pharm-financial-sub">Awaiting desk settlement</span>
                </div>

                <div className="pharm-financial-item">
                  <span className="pharm-financial-label">Active Purchase Orders</span>
                  <span className="pharm-financial-value" style={{ color: '#4f46e5' }}>
                    {loading && !financialSummary
                      ? '—'
                      : `₹ ${Number(financialSummary?.activePurchaseOrdersTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                  <span className="pharm-financial-sub">
                    {financialSummary?.activePurchaseOrdersCount ?? 0} pending procurement orders
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Right: Recent Pharmacy Activity Feed */}
        <div className="pharm-card" role="region" aria-label="Recent Pharmacy Operations">
          <div className="pharm-card-header">
            <h2 className="pharm-card-title">
              <TrendingUp size={18} style={{ color: '#0891b2' }} aria-hidden="true" />
              <span>Recent Pharmacy Operations</span>
            </h2>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={() => onNavigateTab('prescription-dispensing')}
              title="Open dispensing queue"
            >
              <span>Workstation</span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
          <div className="pharm-card-body">
            <div className="pharm-activity-timeline">
              {recentActivity.map((act) => (
                <div key={act.id} className="pharm-activity-row">
                  <div
                    className="pharm-activity-icon"
                    style={{
                      background:
                        act.type === 'dispensation'
                          ? 'rgba(8, 145, 178, 0.1)'
                          : act.type === 'sale'
                          ? 'rgba(16, 185, 129, 0.1)'
                          : act.type === 'adjustment'
                          ? 'rgba(245, 158, 11, 0.1)'
                          : 'rgba(99, 102, 241, 0.1)',
                      color:
                        act.type === 'dispensation'
                          ? '#0891b2'
                          : act.type === 'sale'
                          ? '#059669'
                          : act.type === 'adjustment'
                          ? '#d97706'
                          : '#4f46e5',
                    }}
                  >
                    {act.type === 'dispensation' && <CheckCircle2 size={16} aria-hidden="true" />}
                    {act.type === 'sale' && <CreditCard size={16} aria-hidden="true" />}
                    {act.type === 'adjustment' && <SlidersHorizontal size={16} aria-hidden="true" />}
                    {act.type === 'procurement' && <ClipboardList size={16} aria-hidden="true" />}
                  </div>

                  <div className="pharm-activity-body">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <span className="pharm-activity-title">{act.title}</span>
                      <span className="pharm-badge pharm-badge--info" style={{ fontSize: '0.68rem' }}>
                        {act.status}
                      </span>
                    </div>
                    <span className="pharm-activity-desc">{act.description}</span>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.2rem' }}>
                      <span className="pharm-activity-time">
                        {act.timestamp
                          ? new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : 'Recently'}
                      </span>
                      {act.linkTab && (
                        <button
                          type="button"
                          className="pharm-btn pharm-btn--ghost pharm-btn--sm"
                          style={{ fontSize: '0.72rem', padding: '0 0.2rem', color: '#0891b2' }}
                          onClick={() => onNavigateTab(act.linkTab, { subtab: act.subtab })}
                        >
                          {act.actionText || 'View'} &rarr;
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {recentActivity.length === 0 && !loading && (
                <div style={{ textAlign: 'center', padding: '1.75rem', color: 'var(--text-secondary)' }}>
                  No recent operational events logged.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 7. Pending Clinical Prescriptions Queue ── */}
      <div className="pharm-card" role="region" aria-label="Prescriptions Awaiting Dispensing">
        <div className="pharm-card-header">
          <h2 className="pharm-card-title">
            <Pill size={18} style={{ color: '#0891b2' }} aria-hidden="true" />
            <span>Prescriptions Awaiting Dispensing</span>
          </h2>
          <button
            type="button"
            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
            onClick={() => onNavigateTab('prescription-dispensing', { subtab: 'prescriptions' })}
            title="Open complete prescription fulfillment queue"
          >
            <span>View All in Queue</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Prescription ID</th>
                  <th>Patient</th>
                  <th>Attending Doctor</th>
                  <th>Date</th>
                  <th>Medications</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pendingPrescriptions.map((rx) => (
                  <tr key={rx.id || rx.prescriptionId}>
                    <td style={{ fontWeight: 700, color: '#0891b2' }}>{rx.prescriptionId}</td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{rx.patient}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>ID: {rx.patientId}</div>
                    </td>
                    <td>{rx.doctor}</td>
                    <td>{rx.date}</td>
                    <td>
                      <span className="pharm-badge pharm-badge--info">
                        {rx.items || (rx.medications ? rx.medications.length : 1)} items
                      </span>
                    </td>
                    <td>
                      <span className="pharm-badge pharm-badge--warning">
                        {rx.status || 'Pending'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                        <button
                          type="button"
                          className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                          onClick={() => setSelectedRx(rx)}
                          title="Review Prescription Details"
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>Review</span>
                        </button>
                        <button
                          type="button"
                          className="pharm-btn pharm-btn--primary pharm-btn--sm"
                          onClick={() => {
                            if (onSelectPrescription) onSelectPrescription(rx);
                            onNavigateTab('prescription-dispensing', { subtab: 'dispensing' });
                          }}
                          title="Fulfill Prescription in Dispensing Workstation"
                        >
                          <CheckCircle2 size={14} aria-hidden="true" />
                          <span>Dispense</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {pendingPrescriptions.length === 0 && !loading && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                      No prescriptions currently awaiting dispensing.
                    </td>
                  </tr>
                )}
                {loading && !data && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '1.75rem', color: 'var(--text-secondary)' }}>
                      Loading prescription queue...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ── 8. Prescription Inspection Modal ── */}
      {selectedRx && (
        <div className="pharm-modal-overlay" onClick={() => setSelectedRx(null)}>
          <div className="pharm-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="modal-rx-title">
            <div className="pharm-modal-header">
              <h3 id="modal-rx-title" className="pharm-modal-title">
                Clinical Prescription Details — {selectedRx.prescriptionId}
              </h3>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setSelectedRx(null)}
                aria-label="Close dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="pharm-modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                <div style={{ background: 'var(--bg-surface, #f8fafc)', padding: '0.85rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Patient Information</div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1rem', marginTop: '0.2rem' }}>{selectedRx.patient}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>ID: {selectedRx.patientId}</div>
                </div>
                <div style={{ background: 'var(--bg-surface, #f8fafc)', padding: '0.85rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Attending Physician</div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1rem', marginTop: '0.2rem' }}>{selectedRx.doctor}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Date: {selectedRx.date}</div>
                </div>
              </div>

              {selectedRx.diagnosis && (
                <div style={{ marginBottom: '1.25rem', padding: '0.75rem 1rem', background: '#f0f9ff', borderRadius: '8px', border: '1px solid #bae6fd', fontSize: '0.85rem', color: '#0369a1' }}>
                  <strong>Clinical Diagnosis:</strong> {selectedRx.diagnosis}
                </div>
              )}

              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
                Prescribed Medications ({selectedRx.medications ? selectedRx.medications.length : 1})
              </h4>
              <div className="pharm-table-wrap">
                <table className="pharm-table">
                  <thead>
                    <tr>
                      <th>Medicine</th>
                      <th>Dosage</th>
                      <th>Frequency</th>
                      <th>Duration</th>
                      <th>Instructions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedRx.medications || []).map((med, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 700, color: '#0891b2' }}>{med.name}</td>
                        <td>{med.dosage}</td>
                        <td>{med.frequency}</td>
                        <td>{med.duration}</td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{med.instructions || 'Take as directed'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="pharm-modal-footer">
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setSelectedRx(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="pharm-btn pharm-btn--primary"
                onClick={() => {
                  const rx = selectedRx;
                  setSelectedRx(null);
                  if (onSelectPrescription) onSelectPrescription(rx);
                  onNavigateTab('prescription-dispensing', { subtab: 'dispensing' });
                }}
              >
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Dispense Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
