/**
 * Sales & Billing — Sales Overview Tab
 * 
 * Real database-backed sales command center:
 * - 7 Summary KPI cards (Today's Sales, Collected Today, Outstanding, Invoices Count, Pending Count, Refunded, Period Sales)
 * - Recent sales transactions ledger with quick view & pay actions
 * - Recent payments audit list with receipt numbers
 * - Outstanding invoice collection prioritization list
 * - Payment method distribution breakdown (Cash, Card, UPI, etc.)
 * - Daily sales trend (7-day sales and collections)
 * - Top-selling medicines by volume and revenue
 */

import { useState, useEffect, useCallback } from 'react';
import {
  DollarSign,
  CreditCard,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  TrendingUp,
  RefreshCw,
  Eye,
  FileText,
  User,
  ShoppingBag,
  ArrowUpRight,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function SalesOverviewTab({ onNavigateSubTab, onSelectBillForView, onSelectBillForPay }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchOverview = useCallback(() => {
    setLoading(true);
    setError('');
    pharmacyService.getSalesOverview()
      .then((res) => {
        setData(res.data?.data || res.data || {});
      })
      .catch((err) => {
        console.error('Failed to load sales overview:', err);
        setError('Failed to fetch sales overview metrics.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const summary = data?.summary || {
    todaySales: 0,
    todayCollected: 0,
    totalOutstanding: 0,
    todayInvoicesCount: 0,
    pendingInvoicesCount: 0,
    totalRefunded: 0,
    periodSales: 0,
  };

  const recentSales = data?.recentSales || [];
  const _recentPayments = data?.recentPayments || [];
  const outstandingInvoices = data?.outstandingInvoices || [];
  const paymentMethodMap = data?.paymentMethodBreakdown || {};
  const dailySalesTrend = data?.dailySalesTrend || [];
  const topSellingMedicines = data?.topSellingMedicines || [];

  const totalCollectedMethodSum = Object.values(paymentMethodMap).reduce((a, b) => a + (Number(b) || 0), 0) || 1;

  return (
    <div className="pharm-container" style={{ gap: '1.25rem' }}>
      {/* ── Top Bar with Actions ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Sales & Revenue Overview
          </h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Live metrics calculated from persisted pharmacy invoices and verified payment collections.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <button
            type="button"
            className="pharm-btn pharm-btn--primary pharm-btn--sm"
            onClick={() => onNavigateSubTab('new-sale')}
          >
            <ShoppingBag size={14} />
            <span>New Counter Sale</span>
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '0.85rem 1rem', background: '#fee2e2', borderRadius: '8px', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ── 7 Real Summary Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
        {/* Card 1: Today's Total Sales */}
        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #0891b2' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Today's Gross Sales
            </span>
            <DollarSign size={18} style={{ color: '#0891b2' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            ${Number(summary.todaySales).toFixed(2)}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            {summary.todayInvoicesCount} invoices generated today
          </span>
        </div>

        {/* Card 2: Amount Collected Today */}
        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #059669' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Collected Today
            </span>
            <CheckCircle2 size={18} style={{ color: '#059669' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#059669' }}>
            ${Number(summary.todayCollected).toFixed(2)}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600 }}>
            Cash, Card & UPI settled
          </span>
        </div>

        {/* Card 3: Total Outstanding */}
        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #dc2626' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Outstanding Balance
            </span>
            <Clock size={18} style={{ color: '#dc2626' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: summary.totalOutstanding > 0 ? '#dc2626' : 'var(--text-primary)' }}>
            ${Number(summary.totalOutstanding).toFixed(2)}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            Pending collections
          </span>
        </div>

        {/* Card 4: Invoices Today */}
        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #6366f1' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Invoices Today
            </span>
            <FileText size={18} style={{ color: '#6366f1' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {summary.todayInvoicesCount}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            Counter & dispensing bills
          </span>
        </div>

        {/* Card 5: Pending or Partially Paid */}
        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #d97706' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Unpaid / Partial
            </span>
            <AlertTriangle size={18} style={{ color: '#d97706' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#d97706' }}>
            {summary.pendingInvoicesCount}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            Requiring payment action
          </span>
        </div>

        {/* Card 6: Total Refunds */}
        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #ea580c' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Refund Amount
            </span>
            <RotateCcw size={18} style={{ color: '#ea580c' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#ea580c' }}>
            ${Number(summary.totalRefunded).toFixed(2)}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            Audited clinical returns
          </span>
        </div>

        {/* Card 7: Total Period Sales */}
        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #0284c7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Cumulative Sales
            </span>
            <TrendingUp size={18} style={{ color: '#0284c7' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0284c7' }}>
            ${Number(summary.periodSales).toFixed(2)}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            All active pharmacy bills
          </span>
        </div>
      </div>

      {/* ── Mid Row: Daily Sales Trend & Payment Method Distribution ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
        {/* Daily Sales Trend */}
        <div className="pharm-card">
          <div className="pharm-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Daily Sales & Collection Trend (7 Days)
              </h4>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Daily billed vs collected comparison</span>
            </div>
            <TrendingUp size={18} style={{ color: '#0891b2' }} />
          </div>
          <div className="pharm-card-body" style={{ padding: '1rem' }}>
            {dailySalesTrend.length === 0 ? (
              <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '2rem 0' }}>No daily sales records available</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {dailySalesTrend.map((d) => {
                  const maxVal = Math.max(...dailySalesTrend.map((t) => Math.max(t.sales, t.collected)), 100);
                  const salesWidth = Math.min(100, (d.sales / maxVal) * 100);
                  const collWidth = Math.min(100, (d.collected / maxVal) * 100);

                  return (
                    <div key={d.date} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.775rem', fontWeight: 600 }}>
                        <span style={{ color: 'var(--text-primary)' }}>{d.label}</span>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          Billed: <strong>${d.sales.toFixed(2)}</strong> ({d.count} sales) | Coll: <strong style={{ color: '#059669' }}>${d.collected.toFixed(2)}</strong>
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '4px', height: '8px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                        <div style={{ width: `${salesWidth}%`, background: '#0891b2', borderRadius: '4px', transition: 'width 0.4s ease' }} title={`Billed: $${d.sales}`} />
                        <div style={{ width: `${collWidth}%`, background: '#059669', borderRadius: '4px', transition: 'width 0.4s ease' }} title={`Collected: $${d.collected}`} />
                      </div>
                    </div>
                  );
                })}
                <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', marginTop: '0.5rem', justifyContent: 'flex-end' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ width: '10px', height: '10px', background: '#0891b2', borderRadius: '2px', display: 'inline-block' }} /> Gross Billed
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ width: '10px', height: '10px', background: '#059669', borderRadius: '2px', display: 'inline-block' }} /> Collected
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Payment Method Distribution */}
        <div className="pharm-card">
          <div className="pharm-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Payment Method Settlement Breakdown
              </h4>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Settlement distribution across tender types</span>
            </div>
            <CreditCard size={18} style={{ color: '#0891b2' }} />
          </div>
          <div className="pharm-card-body" style={{ padding: '1rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {Object.entries(paymentMethodMap).map(([method, amount]) => {
                const pct = Math.round((amount / totalCollectedMethodSum) * 100) || 0;
                const colors = {
                  Cash: '#059669',
                  Card: '#0284c7',
                  UPI: '#7c3aed',
                  'Net Banking': '#d97706',
                  'Insurance Claim': '#0891b2',
                };
                const color = colors[method] || '#64748b';

                return (
                  <div key={method} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600 }}>
                      <span style={{ color: 'var(--text-primary)' }}>{method}</span>
                      <span>
                        ${Number(amount).toFixed(2)}{' '}
                        <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>({pct}%)</span>
                      </span>
                    </div>
                    <div style={{ width: '100%', height: '8px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          background: color,
                          borderRadius: '4px',
                          transition: 'width 0.4s ease',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ── Lower Row: Recent Sales & Top Selling Medicines ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.25rem' }}>
        {/* Recent Sales Transactions */}
        <div className="pharm-card">
          <div className="pharm-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Recent Sales Transactions
              </h4>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Latest completed and pending bills</span>
            </div>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={() => onNavigateSubTab('invoices')}
              style={{ fontSize: '0.75rem' }}
            >
              <span>View All</span>
              <ArrowUpRight size={13} />
            </button>
          </div>
          <div className="pharm-card-body" style={{ padding: 0 }}>
            <div className="pharm-table-wrap" style={{ border: 'none' }}>
              <table className="pharm-table" style={{ fontSize: '0.825rem' }}>
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Patient</th>
                    <th>Date</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSales.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                        No recent sales recorded
                      </td>
                    </tr>
                  ) : (
                    recentSales.map((b) => (
                      <tr key={b.id || b.billNumber}>
                        <td style={{ fontWeight: 700, color: '#0891b2' }}>{b.billNumber}</td>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{b.patient}</div>
                          {b.prescriptionId && (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Rx: {b.prescriptionId}</span>
                          )}
                        </td>
                        <td>{b.date}</td>
                        <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>${Number(b.total || 0).toFixed(2)}</td>
                        <td>
                          <span
                            className={`pharm-badge ${
                              b.paymentStatus === 'Paid'
                                ? 'pharm-badge--success'
                                : b.paymentStatus === 'Partially Paid'
                                ? 'pharm-badge--warning'
                                : b.paymentStatus === 'Cancelled'
                                ? 'pharm-badge--neutral'
                                : 'pharm-badge--danger'
                            }`}
                          >
                            {b.paymentStatus}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                              onClick={() => onSelectBillForView(b)}
                              title="View Invoice"
                            >
                              <Eye size={13} />
                            </button>
                            {b.paymentStatus !== 'Paid' && b.paymentStatus !== 'Cancelled' && (
                              <button
                                type="button"
                                className="pharm-btn pharm-btn--primary pharm-btn--sm"
                                onClick={() => onSelectBillForPay(b)}
                                title="Collect Payment"
                              >
                                <DollarSign size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Top Selling Medicines */}
        <div className="pharm-card">
          <div className="pharm-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Top Frequently Dispensed Drugs
              </h4>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>High volume pharmaceuticals by sales count</span>
            </div>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={() => onNavigateSubTab('reports')}
              style={{ fontSize: '0.75rem' }}
            >
              <span>Full Report</span>
              <ArrowUpRight size={13} />
            </button>
          </div>
          <div className="pharm-card-body" style={{ padding: 0 }}>
            <div className="pharm-table-wrap" style={{ border: 'none' }}>
              <table className="pharm-table" style={{ fontSize: '0.825rem' }}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Medicine Name</th>
                    <th style={{ textAlign: 'center' }}>Units Sold</th>
                    <th style={{ textAlign: 'right' }}>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {topSellingMedicines.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                        No medicine sales records available
                      </td>
                    </tr>
                  ) : (
                    topSellingMedicines.map((m, idx) => (
                      <tr key={m.name}>
                        <td style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>{idx + 1}</td>
                        <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{m.name}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="pharm-badge pharm-badge--info">
                            {m.unitsSold} units
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#059669' }}>
                          ${m.revenue.toFixed(2)}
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

      {/* ── Bottom Row: Outstanding Invoices Action List ── */}
      {outstandingInvoices.length > 0 && (
        <div className="pharm-card" style={{ border: '1px solid #fed7aa', background: '#fffbeb' }}>
          <div className="pharm-card-header" style={{ borderBottom: '1px solid #fde68a', background: 'transparent' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle size={18} style={{ color: '#d97706' }} />
              <div>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#92400e' }}>
                  Action Required: Pending & Partially Paid Invoices ({outstandingInvoices.length})
                </h4>
                <span style={{ fontSize: '0.75rem', color: '#b45309' }}>
                  Prioritize cashier settlement before pharmacy discharge
                </span>
              </div>
            </div>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={() => onNavigateSubTab('invoices')}
            >
              <span>View Unpaid Queue</span>
            </button>
          </div>
          <div className="pharm-card-body" style={{ padding: '0.75rem 1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
              {outstandingInvoices.map((inv) => (
                <div
                  key={inv.billNumber}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #fde68a',
                    borderRadius: '8px',
                    padding: '0.75rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.4rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, color: '#0891b2', fontSize: '0.85rem' }}>{inv.billNumber}</span>
                    <span style={{ fontWeight: 700, color: '#dc2626', fontSize: '0.85rem' }}>
                      Due: ${Number(inv.outstanding || 0).toFixed(2)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.785rem', color: 'var(--text-primary)' }}>
                    <User size={13} style={{ color: 'var(--text-secondary)' }} />
                    <span style={{ fontWeight: 600 }}>{inv.patient}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.2rem' }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Billed on {inv.date}</span>
                    <button
                      type="button"
                      className="pharm-btn pharm-btn--primary pharm-btn--sm"
                      style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
                      onClick={() => onSelectBillForPay(inv)}
                    >
                      <DollarSign size={12} />
                      <span>Collect</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
