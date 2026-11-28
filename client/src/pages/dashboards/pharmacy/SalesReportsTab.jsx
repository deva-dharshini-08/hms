/**
 * Sales & Revenue Reports Tab
 * 
 * Comprehensive pharmacy financial analytics:
 * - Real-time revenue metrics from database transactions
 * - Date range filters (Today, Yesterday, Last 7 Days, This Month, Custom)
 * - Tender breakdown: Cash, Card, UPI, Insurance
 * - Daily sales & collections trend table
 * - Top-selling medicines by volume & revenue
 * - CSV export of report records
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Download,
  RefreshCw,
  AlertCircle,
  ShoppingBag,
  CreditCard,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function SalesReportsTab() {
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Date Filters
  const [datePreset, setDatePreset] = useState('month'); // 'today' | 'yesterday' | 'week' | 'month' | '30days' | 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const fetchReports = useCallback(() => {
    setLoading(true);
    setError('');

    let sDate = startDate;
    let eDate = endDate;
    const now = new Date();

    if (datePreset === 'today') {
      sDate = now.toISOString().split('T')[0];
      eDate = sDate;
    } else if (datePreset === 'yesterday') {
      const y = new Date(now.getTime() - 86400000);
      sDate = y.toISOString().split('T')[0];
      eDate = sDate;
    } else if (datePreset === 'week') {
      const w = new Date(now.getTime() - 7 * 86400000);
      sDate = w.toISOString().split('T')[0];
      eDate = now.toISOString().split('T')[0];
    } else if (datePreset === 'month') {
      const m = new Date(now.getFullYear(), now.getMonth(), 1);
      sDate = m.toISOString().split('T')[0];
      eDate = now.toISOString().split('T')[0];
    } else if (datePreset === '30days') {
      const d = new Date(now.getTime() - 30 * 86400000);
      sDate = d.toISOString().split('T')[0];
      eDate = now.toISOString().split('T')[0];
    }

    pharmacyService.getSalesReports({
      startDate: sDate || undefined,
      endDate: eDate || undefined,
    })
      .then((res) => {
        const payload = res.data?.data ? res.data.data : (res.data || {});
        setReportData(payload);
      })
      .catch((err) => {
        console.error('Failed to load pharmacy sales reports:', err);
        setError('Failed to fetch sales analytics report.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [datePreset, startDate, endDate]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Export CSV
  const handleExportCSV = () => {
    if (!reportData) return;

    const summary = reportData.summary || {};
    const daily = reportData.dailyBreakdown || [];
    const topMeds = reportData.topMedicines || [];

    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += 'PHARMACY SALES & REVENUE REPORT\n';
    csvContent += `Generated On,${new Date().toLocaleString()}\n`;
    csvContent += `Date Range,${reportData.dateRange?.startDate || 'All'} to ${reportData.dateRange?.endDate || 'All'}\n\n`;

    // Summary Section
    csvContent += 'FINANCIAL KPI SUMMARY\n';
    csvContent += 'Metric,Amount ($)\n';
    csvContent += `Gross Billed Sales,${summary.grossSales || 0}\n`;
    csvContent += `Total Discounts,${summary.totalDiscounts || 0}\n`;
    csvContent += `Configured GST Tax,${summary.totalTax || 0}\n`;
    csvContent += `Net Sales Revenue,${summary.netSales || 0}\n`;
    csvContent += `Total Cash & Digital Collections,${summary.totalCollected || 0}\n`;
    csvContent += `Total Outstanding Balance,${summary.totalOutstanding || 0}\n`;
    csvContent += `Total Refunds Processed,${summary.totalRefunded || 0}\n`;
    csvContent += `Total Invoices Generated,${summary.invoicesCount || 0}\n\n`;

    // Daily Breakdown
    csvContent += 'DAILY SALES BREAKDOWN\n';
    csvContent += 'Date,Invoices,Gross Sales ($),Collections ($),Net Sales ($)\n';
    daily.forEach((d) => {
      csvContent += `${d.date || d.label},${d.invoicesCount || d.count || 0},${d.grossSales || 0},${d.collections || d.collected || 0},${d.netSales || d.sales || 0}\n`;
    });
    csvContent += '\n';

    // Top Medicines
    csvContent += 'TOP SELLING MEDICINES\n';
    csvContent += 'Medicine Name,Units Sold,Revenue Generated ($)\n';
    topMeds.forEach((m) => {
      csvContent += `"${m.name}",${m.unitsSold},${m.revenue}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `pharmacy_sales_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const summary = reportData?.summary || {
    grossSales: 0,
    totalDiscounts: 0,
    totalTax: 0,
    netSales: 0,
    totalCollected: 0,
    totalOutstanding: 0,
    totalRefunded: 0,
    invoicesCount: 0,
    paidInvoicesCount: 0,
  };

  const tenderBreakdown = reportData?.paymentMethodBreakdown || {
    cash: 0,
    card: 0,
    upi: 0,
    insurance: 0,
  };

  const totalTender = (tenderBreakdown.cash || 0) + (tenderBreakdown.card || 0) + (tenderBreakdown.upi || 0) + (tenderBreakdown.insurance || 0);

  return (
    <div className="pharm-container" style={{ maxWidth: '1440px', margin: '0 auto' }}>
      {/* ── Header ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">FINANCIAL REPORTING</div>
          <h1 className="pharm-header-title">Sales & Revenue Reports</h1>
          <p className="pharm-header-subtitle">
            Audit pharmacy turnover, payment tender distribution, and high-volume pharmaceutical sales.
          </p>
        </div>
        <div className="pharm-header-actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--secondary"
            onClick={fetchReports}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? 'rec-spin' : ''} />
            <span>Recalculate</span>
          </button>
          </div>
      </div>

      {/* ── Date Preset Switcher ── */}
      <div className="pharm-filter-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Calendar size={18} style={{ color: '#0891b2' }} />
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Reporting Period:
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {[
            { id: 'today', label: 'Today' },
            { id: 'yesterday', label: 'Yesterday' },
            { id: 'week', label: 'Past 7 Days' },
            { id: 'month', label: 'This Month' },
            { id: '30days', label: 'Past 30 Days' },
            { id: 'custom', label: 'Custom Range' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`pharm-btn pharm-btn--sm ${datePreset === item.id ? 'pharm-btn--primary' : 'pharm-btn--secondary'}`}
              onClick={() => setDatePreset(item.id)}
            >
              {item.label}
            </button>
          ))}

          {datePreset === 'custom' && (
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
        <div style={{ padding: '0.85rem 1rem', background: '#fee2e2', borderRadius: '8px', color: '#b91c1c', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ── 8 Revenue Summary KPI Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        {/* Gross Sales */}
        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Gross Billed Sales</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
            ${Number(summary.grossSales || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Before discounts & taxes
          </div>
        </div>

        {/* Total Discounts */}
        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Discounts & Concessions</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#d97706', marginTop: '0.25rem' }}>
            -${Number(summary.totalDiscounts || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Approved concessions
          </div>
        </div>

        {/* GST Tax */}
        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Hospital GST (5%)</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#7c3aed', marginTop: '0.25rem' }}>
            +${Number(summary.totalTax || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Statutory tax component
          </div>
        </div>

        {/* Net Sales */}
        <div className="pharm-card" style={{ padding: '1.25rem', border: '2px solid rgba(8, 145, 178, 0.3)' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>Net Sales Revenue</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 900, color: '#0891b2', marginTop: '0.25rem' }}>
            ${Number(summary.netSales || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Payable billing turnover
          </div>
        </div>

        {/* Collections */}
        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>Total Collections</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#059669', marginTop: '0.25rem' }}>
            ${Number(summary.totalCollected || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Realized cash & digital payments
          </div>
        </div>

        {/* Outstanding */}
        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#dc2626', textTransform: 'uppercase' }}>Outstanding Balance</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#dc2626', marginTop: '0.25rem' }}>
            ${Number(summary.totalOutstanding || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Uncollected patient credit
          </div>
        </div>

        {/* Refunds */}
        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Refunds & Returns</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#b91c1c', marginTop: '0.25rem' }}>
            ${Number(summary.totalRefunded || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Reversed transactions
          </div>
        </div>

        {/* Invoices Count */}
        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Total Invoices</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
            {summary.invoicesCount || 0}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            {summary.paidInvoicesCount || 0} fully settled
          </div>
        </div>
      </div>

      {/* ── Payment Tender Distribution ── */}
      <div className="pharm-card" style={{ marginBottom: '1.5rem' }}>
        <div className="pharm-card-header" style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CreditCard size={18} style={{ color: '#0891b2' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>Payment Method & Tender Distribution</h3>
          </div>
        </div>

        <div className="pharm-card-body" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            {[
              { label: 'Physical Cash', amount: tenderBreakdown.cash, color: '#059669', bg: 'rgba(5, 150, 105, 0.1)' },
              { label: 'Credit / Debit Card (POS)', amount: tenderBreakdown.card, color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.1)' },
              { label: 'UPI / Digital QR', amount: tenderBreakdown.upi, color: '#0891b2', bg: 'rgba(8, 145, 178, 0.1)' },
              { label: 'Insurance Settlements', amount: tenderBreakdown.insurance, color: '#d97706', bg: 'rgba(217, 119, 6, 0.1)' },
            ].map((tender, i) => {
              const pct = totalTender > 0 ? ((tender.amount || 0) / totalTender) * 100 : 0;
              return (
                <div key={i} style={{ padding: '1rem', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{tender.label}</span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: tender.color }}>{pct.toFixed(1)}%</span>
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: tender.color }}>
                    ${Number(tender.amount || 0).toFixed(2)}
                  </div>
                  <div style={{ width: '100%', height: '6px', background: 'var(--border-color)', borderRadius: '3px', marginTop: '0.75rem', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: tender.color, borderRadius: '3px', transition: 'width 0.4s' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Daily Breakdown & Top Selling Medicines ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(360px, 1fr)', gap: '1.5rem', alignItems: 'start' }}>
        {/* Daily Breakdown Table */}
        <div className="pharm-card">
          <div className="pharm-card-header" style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>Daily Sales & Collections Audit</h3>
          </div>

          <div className="pharm-card-body" style={{ padding: 0 }}>
            <div className="pharm-table-wrap" style={{ border: 'none' }}>
              <table className="pharm-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Invoices</th>
                    <th>Gross Sales</th>
                    <th>Collections</th>
                    <th style={{ textAlign: 'right' }}>Net Sales</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                        <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', color: '#0891b2' }} />
                        <div>Aggregating daily records...</div>
                      </td>
                    </tr>
                  ) : (reportData?.dailyBreakdown || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                        No transactions found for this period.
                      </td>
                    </tr>
                  ) : (
                    (reportData?.dailyBreakdown || []).map((row, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 600 }}>{row.date || row.label}</td>
                        <td>
                          <span className="pharm-badge pharm-badge--info">
                            {row.invoicesCount || row.count || 0} Bills
                          </span>
                        </td>
                        <td>${Number(row.grossSales || row.sales || 0).toFixed(2)}</td>
                        <td style={{ color: '#059669', fontWeight: 600 }}>
                          ${Number(row.collections || row.collected || 0).toFixed(2)}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#0891b2' }}>
                          ${Number(row.netSales || row.sales || 0).toFixed(2)}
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
          <div className="pharm-card-header" style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShoppingBag size={18} style={{ color: '#0891b2' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>Top Selling Medicines</h3>
            </div>
          </div>

          <div className="pharm-card-body" style={{ padding: 0 }}>
            <div className="pharm-table-wrap" style={{ border: 'none' }}>
              <table className="pharm-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th style={{ textAlign: 'center' }}>Units Sold</th>
                    <th style={{ textAlign: 'right' }}>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                        <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', color: '#0891b2' }} />
                        <div>Calculating rankings...</div>
                      </td>
                    </tr>
                  ) : (reportData?.topMedicines || []).length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                        No medicine sales records found.
                      </td>
                    </tr>
                  ) : (
                    (reportData?.topMedicines || []).map((med, idx) => (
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
      </div>
    </div>
  );
}
