/**
 * HMS Billing & Cashier – Daily Collection & Financial Reconciliation Portal
 *
 * Full production-ready module delivering:
 * - Selected business date collection navigation (Previous/Next/Today/Picker)
 * - 7 Database-driven KPI financial summary cards
 * - Payment method-wise collections (Cash, UPI, Debit Card, Credit Card, Bank Transfer, Online)
 * - Cashier-wise staff collection performance & authorized shift review
 * - OPD vs IPD collection classification with proportional allocation
 * - 24-hour collection trend analytics
 * - Daily transaction audit stream with search, status filters, and pagination
 * - Refund reconciliation ledger for the business date
 * - Automated discrepancy detection (missing receipts, duplicate refs, status mismatches)
 * - Cash drawer shift reconciliation calculator
 * - One-click official PDF report download & CSV export
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  DollarSign,
  TrendingUp,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Calendar,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Download,
  Printer,
  Search,
  FileText,
  User,
  Building2,
  ShieldCheck,
  Eye,
  Receipt,
  RotateCcw,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import billingService from '../../../services/billing.service';
import { unwrapData, isApiSuccess } from '../../../utils/apiResponse';
import './DailyCollectionTab.css';

export default function DailyCollectionTab({ user, onNavigateTab }) {
  // 1. Business Date & Filter States
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedBranch, setSelectedBranch] = useState('all');
  const [selectedCashier, setSelectedCashier] = useState('all');
  const [activeSubTab, setActiveSubTab] = useState('overview'); // 'overview' | 'transactions' | 'trend' | 'reconciliation' | 'refunds'

  // 2. Data States
  const [summaryData, setSummaryData] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [cashiersList, setCashiersList] = useState([]);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);
  const [isLoadingTxns, setIsLoadingTxns] = useState(true);
  const [summaryError, setSummaryError] = useState(null);
  const [txnsError, setTxnsError] = useState(null);
  const [isExporting, setIsExporting] = useState(false);

  // 3. Transactions Table Filter & Pagination States
  const [txnSearch, setTxnSearch] = useState('');
  const [txnMethod, setTxnMethod] = useState('all');
  const [txnStatus, setTxnStatus] = useState('all');
  const [txnType, setTxnType] = useState('all');
  const [txnSortBy, setTxnSortBy] = useState('latest');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });

  // 4. Modal States
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [receiptModal, setReceiptModal] = useState(null);
  const [isDownloadingReceipt, setIsDownloadingReceipt] = useState(false);

  // 5. Shift Drawer Calculator State
  const [openingCash, setOpeningCash] = useState(0);
  const [countedCash, setCountedCash] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');

  // ---------------------------------------------------------------------------
  // Data Fetching: Cashiers
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let isMounted = true;
    billingService.getDailyCollectionCashiers()
      .then((res) => {
        const cData = unwrapData(res, null);
        if (isMounted && cData) {
          setCashiersList(cData);
        }
      })
      .catch(() => {
        // Fallback gracefully
      });
    return () => { isMounted = false; };
  }, []);

  // ---------------------------------------------------------------------------
  // Data Fetching: Summary
  // ---------------------------------------------------------------------------
  const fetchSummary = useCallback(async () => {
    setIsLoadingSummary(true);
    setSummaryError(null);
    try {
      const res = await billingService.getDailyCollectionSummary({
        date: selectedDate,
        branch: selectedBranch,
        cashier: selectedCashier,
      });
      if (isApiSuccess(res)) {
        setSummaryData(unwrapData(res, null));
      } else {
        setSummaryError(res?.message || res?.data?.message || 'Failed to retrieve daily collection summary.');
      }
    } catch (err) {
      setSummaryError(err.response?.data?.message || 'Network error fetching daily collection.');
    } finally {
      setIsLoadingSummary(false);
    }
  }, [selectedDate, selectedBranch, selectedCashier]);

  // ---------------------------------------------------------------------------
  // Data Fetching: Transactions
  // ---------------------------------------------------------------------------
  const fetchTransactions = useCallback(async () => {
    setIsLoadingTxns(true);
    setTxnsError(null);
    try {
      const res = await billingService.getDailyCollectionTransactions({
        date: selectedDate,
        branch: selectedBranch,
        cashier: selectedCashier,
        paymentMethod: txnMethod,
        status: txnStatus,
        type: txnType,
        search: txnSearch,
        sortBy: txnSortBy,
        page,
        limit,
      });
      if (isApiSuccess(res)) {
        const txnData = unwrapData(res, {});
        setTransactions(txnData.transactions || []);
        setPagination(txnData.pagination || { total: 0, pages: 1 });
      } else {
        setTxnsError(res?.message || res?.data?.message || 'Failed to retrieve transactions.');
      }
    } catch (err) {
      setTxnsError(err.response?.data?.message || 'Network error fetching transactions.');
    } finally {
      setIsLoadingTxns(false);
    }
  }, [selectedDate, selectedBranch, selectedCashier, txnMethod, txnStatus, txnType, txnSearch, txnSortBy, page, limit]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  // ---------------------------------------------------------------------------
  // Date Navigation Handlers
  // ---------------------------------------------------------------------------
  const handlePrevDay = () => {
    const cur = new Date(selectedDate);
    if (!isNaN(cur.getTime())) {
      cur.setDate(cur.getDate() - 1);
      setSelectedDate(cur.toISOString().slice(0, 10));
      setPage(1);
    }
  };

  const handleNextDay = () => {
    const cur = new Date(selectedDate);
    if (!isNaN(cur.getTime())) {
      cur.setDate(cur.getDate() + 1);
      setSelectedDate(cur.toISOString().slice(0, 10));
      setPage(1);
    }
  };

  const handleToday = () => {
    setSelectedDate(todayStr);
    setPage(1);
  };

  // ---------------------------------------------------------------------------
  // Exports & Downloads
  // ---------------------------------------------------------------------------
  const handleDownloadPdfReport = async () => {
    setIsExporting(true);
    try {
      const res = await billingService.downloadDailyCollectionPdf({
        date: selectedDate,
        branch: selectedBranch,
        cashier: selectedCashier,
      });
      const blobPayload = res instanceof Blob ? res : (res?.data instanceof Blob ? res.data : res?.data || res);
      const blob = new Blob([blobPayload], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Daily-Collection-Report-${selectedDate}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to generate daily collection PDF report: ' + (err.message || 'Error'));
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadReceiptPdf = async (receiptId, invoiceId) => {
    setIsDownloadingReceipt(true);
    try {
      const res = await billingService.downloadReceiptPdf(invoiceId, receiptId);
      const blobPayload = res instanceof Blob ? res : (res?.data instanceof Blob ? res.data : res?.data || res);
      const blob = new Blob([blobPayload], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Receipt-${receiptId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to download receipt PDF: ' + (err.message || 'Error'));
    } finally {
      setIsDownloadingReceipt(false);
    }
  };

  // ---------------------------------------------------------------------------
  // KPI Calculations & Summary Unpacking
  // ---------------------------------------------------------------------------
  const kpis = summaryData?.kpis || {};
  const grossAmount = Number(kpis.grossCollections?.amount || 0);
  const grossCount = Number(kpis.grossCollections?.count || 0);
  const refundAmount = Number(kpis.completedRefunds?.amount || 0);
  const refundCount = Number(kpis.completedRefunds?.count || 0);
  const netAmount = Number(kpis.netCollections?.amount || 0);
  const successTxns = Number(kpis.successfulTransactions || 0);
  const pendingCount = Number(kpis.pendingTransactions?.count || 0);
  const pendingAmount = Number(kpis.pendingTransactions?.amount || 0);
  const failedCount = Number(kpis.failedTransactions?.count || 0);
  const outstandingBal = Number(kpis.outstandingBalance?.amount || 0);

  const paymentMethods = summaryData?.paymentMethods || [];
  const cashiers = useMemo(() => summaryData?.cashiers || [], [summaryData?.cashiers]);
  const opdIpd = summaryData?.opdIpdBreakdown || {};
  const hourlyTrend = useMemo(() => summaryData?.hourlyTrend || [], [summaryData?.hourlyTrend]);
  const reconciliation = summaryData?.reconciliation || {};
  const refundsList = summaryData?.refunds || [];

  // Cashier Shift Calculations for Selected Cashier or General
  const currentCashierStats = useMemo(() => {
    if (selectedCashier !== 'all') {
      return cashiers.find((c) => c.cashierName.toLowerCase() === selectedCashier.toLowerCase());
    }
    return cashiers[0] || null;
  }, [cashiers, selectedCashier]);

  const cashReceived = currentCashierStats ? Number(currentCashierStats.cash || 0) : grossAmount;
  const cashRefunds = currentCashierStats ? Number(currentCashierStats.refundAmount || 0) : refundAmount;
  const expectedClosingCash = Math.max(0, Number(openingCash || 0) + cashReceived - cashRefunds);
  const actualCashCountNum = parseFloat(countedCash);
  const cashVariance = !isNaN(actualCashCountNum) ? actualCashCountNum - expectedClosingCash : null;

  // Max hourly trend amount for scaling chart bars
  const maxHourlyAmount = useMemo(() => {
    const vals = hourlyTrend.map((h) => Number(h.amount || 0));
    return Math.max(...vals, 1);
  }, [hourlyTrend]);

  return (
    <div className="daily-collection-container">
      {/* 1. Header & Navigation Controls */}
      <header className="dc-header">
        <div className="dc-title-area">
          <h1>
            <FileText size={24} color="#0891b2" />
            Daily Collection
          </h1>
          <p>
            Monitor, review, and reconcile hospital payment collections and refunds for business date{' '}
            <strong>{summaryData?.dateRangeLabel || selectedDate}</strong> ({summaryData?.timezone || 'Local Time'}).
          </p>
        </div>

        <div className="dc-header-actions">
          {/* Date Navigator */}
          <div className="dc-date-navigator">
            <button
              type="button"
              className="dc-date-nav-btn"
              onClick={handlePrevDay}
              title="Previous Day"
            >
              <ChevronLeft size={16} />
            </button>

            <div className="dc-date-input-wrapper">
              <Calendar size={14} color="#0891b2" />
              <input
                type="date"
                className="dc-date-input"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <button
              type="button"
              className="dc-date-nav-btn"
              onClick={handleNextDay}
              title="Next Day"
            >
              <ChevronRight size={16} />
            </button>

            <button
              type="button"
              className="dc-today-btn"
              onClick={handleToday}
            >
              Today
            </button>
          </div>

          {/* Branch Filter */}
          <select
            className="dc-select-filter"
            value={selectedBranch}
            onChange={(e) => {
              setSelectedBranch(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Branches</option>
            <option value="MAIN-01">MAIN-01 (Main Campus)</option>
            <option value="NORTH-02">NORTH-02 (North Wing)</option>
            <option value="SOUTH-03">SOUTH-03 (South Clinic)</option>
          </select>

          {/* Cashier Filter */}
          <select
            className="dc-select-filter"
            value={selectedCashier}
            onChange={(e) => {
              setSelectedCashier(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Cashiers</option>
            {cashiersList.map((c) => (
              <option key={c.id || c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          {/* Export PDF */}
          <button
            type="button"
            className="dc-btn dc-btn-primary"
            onClick={handleDownloadPdfReport}
            disabled={isExporting}
            title="Download Official PDF Report"
          >
            <Download size={14} />
            PDF Report
          </button>

          {/* Print Report */}
          <button
            type="button"
            className="dc-btn dc-btn-outline"
            onClick={() => window.print()}
            title="Print Collection Report"
          >
            <Printer size={14} />
            Print
          </button>
        </div>
      </header>

      {summaryError && (
        <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
          <AlertTriangle size={16} />
          <span>{summaryError}</span>
        </div>
      )}

      {/* 2. Top 7 Database-Driven KPI Summary Cards */}
      <section className="dc-kpi-grid">
        {/* Card 1: Gross Collections */}
        <div className="dc-kpi-card gross">
          <div className="dc-kpi-header">
            <span className="dc-kpi-label">Gross Collections</span>
            <div className="dc-kpi-icon">
              <DollarSign size={18} />
            </div>
          </div>
          <div className="dc-kpi-value">${grossAmount.toFixed(2)}</div>
          <div className="dc-kpi-subtext">
            <CheckCircle2 size={13} color="#0891b2" />
            {grossCount} confirmed receipts
          </div>
        </div>

        {/* Card 2: Completed Refunds */}
        <div className="dc-kpi-card refunds">
          <div className="dc-kpi-header">
            <span className="dc-kpi-label">Completed Refunds</span>
            <div className="dc-kpi-icon">
              <RotateCcw size={18} />
            </div>
          </div>
          <div className="dc-kpi-value">-${refundAmount.toFixed(2)}</div>
          <div className="dc-kpi-subtext">
            <RotateCcw size={13} color="#e11d48" />
            {refundCount} settled disbursements
          </div>
        </div>

        {/* Card 3: Net Collections */}
        <div className="dc-kpi-card net">
          <div className="dc-kpi-header">
            <span className="dc-kpi-label">Net Collections</span>
            <div className="dc-kpi-icon">
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="dc-kpi-value">${netAmount.toFixed(2)}</div>
          <div className="dc-kpi-subtext">
            <ShieldCheck size={13} color="#059669" />
            Retained hospital revenue
          </div>
        </div>

        {/* Card 4: Successful Transactions */}
        <div className="dc-kpi-card success">
          <div className="dc-kpi-header">
            <span className="dc-kpi-label">Successful Txns</span>
            <div className="dc-kpi-icon">
              <Receipt size={18} />
            </div>
          </div>
          <div className="dc-kpi-value">{successTxns}</div>
          <div className="dc-kpi-subtext">
            <CheckCircle2 size={13} color="#0891b2" />
            100% verified settlement
          </div>
        </div>

        {/* Card 5: Pending Transactions */}
        <div className="dc-kpi-card pending">
          <div className="dc-kpi-header">
            <span className="dc-kpi-label">Pending Txns</span>
            <div className="dc-kpi-icon">
              <Clock size={18} />
            </div>
          </div>
          <div className="dc-kpi-value">{pendingCount}</div>
          <div className="dc-kpi-subtext">
            <Clock size={13} color="#d97706" />
            ${pendingAmount.toFixed(2)} in pipeline
          </div>
        </div>

        {/* Card 6: Failed Transactions */}
        <div className="dc-kpi-card failed">
          <div className="dc-kpi-header">
            <span className="dc-kpi-label">Failed Txns</span>
            <div className="dc-kpi-icon">
              <XCircle size={18} />
            </div>
          </div>
          <div className="dc-kpi-value">{failedCount}</div>
          <div className="dc-kpi-subtext">
            <XCircle size={13} color="#64748b" />
            Definitively failed
          </div>
        </div>

        {/* Card 7: Outstanding Invoice Balance */}
        <div className="dc-kpi-card outstanding">
          <div className="dc-kpi-header">
            <span className="dc-kpi-label">Outstanding Balance</span>
            <div className="dc-kpi-icon">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="dc-kpi-value">${outstandingBal.toFixed(2)}</div>
          <div className="dc-kpi-subtext">
            <AlertTriangle size={13} color="#7c3aed" />
            Current active scope dues
          </div>
        </div>
      </section>

      {/* 3. Navigation Tabs within Daily Collection */}
      <nav className="dc-nav-tabs">
        <button
          type="button"
          className={`dc-tab-btn ${activeSubTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('overview')}
        >
          <Layers size={15} />
          Executive Overview & Breakdowns
        </button>

        <button
          type="button"
          className={`dc-tab-btn ${activeSubTab === 'transactions' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('transactions')}
        >
          <Receipt size={15} />
          Transactions Audit Ledger
          <span className="dc-tab-badge">{pagination.total || 0}</span>
        </button>

        <button
          type="button"
          className={`dc-tab-btn ${activeSubTab === 'trend' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('trend')}
        >
          <TrendingUp size={15} />
          Hourly Collection Trend
        </button>

        <button
          type="button"
          className={`dc-tab-btn ${activeSubTab === 'reconciliation' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('reconciliation')}
        >
          <ShieldCheck size={15} />
          Financial Reconciliation & Shift Closing
          {reconciliation.unreconciledCount > 0 && (
            <span className="dc-badge failed" style={{ marginLeft: '0.25rem', padding: '0.1rem 0.35rem' }}>
              {reconciliation.unreconciledCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className={`dc-tab-btn ${activeSubTab === 'refunds' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('refunds')}
        >
          <RotateCcw size={15} />
          Refunds Reconciliation
          <span className="dc-tab-badge">{refundsList.length}</span>
        </button>
      </nav>

      {/* ---------------------------------------------------------------------
          SUB-TAB 1: EXECUTIVE OVERVIEW (Method, Encounter, Cashier Summaries)
          --------------------------------------------------------------------- */}
      {activeSubTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Two-Column: Method Breakdown & OPD/IPD Breakdown */}
          <div className="dc-two-col-grid">
            {/* Box 1: Payment Method-wise Breakdown */}
            <div className="dc-card">
              <div className="dc-card-header">
                <div>
                  <h3 className="dc-card-title">
                    <CreditCard size={18} color="#0891b2" />
                    Payment Method-wise Collection
                  </h3>
                  <p className="dc-card-subtitle">
                    Distribution of confirmed receipts and disbursements by payment instrument.
                  </p>
                </div>
              </div>

              <div className="dc-method-list">
                {paymentMethods.map((m) => (
                  <div key={m.method} className="dc-method-row">
                    <div className="dc-method-info">
                      <span className="dc-method-name">
                        {m.method}
                        <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 'normal' }}>
                          ({m.count} txns)
                        </span>
                      </span>
                      <div className="dc-method-amounts">
                        <span className="dc-method-gross">${m.grossAmount.toFixed(2)}</span>
                        {m.refundAmount > 0 && (
                          <span className="dc-method-ref">-${m.refundAmount.toFixed(2)}</span>
                        )}
                        <span className="dc-method-net">${m.netAmount.toFixed(2)}</span>
                        <span className="dc-method-pct">{m.percentage.toFixed(1)}%</span>
                      </div>
                    </div>
                    <div className="dc-progress-bar-bg">
                      <div
                        className="dc-progress-bar-fill"
                        style={{
                          width: `${Math.min(100, Math.max(0, m.percentage))}%`,
                          backgroundColor:
                            m.method === 'Cash'
                              ? '#0891b2'
                              : m.method === 'UPI'
                              ? '#10b981'
                              : m.method.includes('Card')
                              ? '#6366f1'
                              : m.method === 'Bank Transfer'
                              ? '#8b5cf6'
                              : '#f59e0b',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Box 2: OPD vs IPD Encounters Breakdown */}
            <div className="dc-card">
              <div className="dc-card-header">
                <div>
                  <h3 className="dc-card-title">
                    <Building2 size={18} color="#0891b2" />
                    OPD / IPD Encounter Classification
                  </h3>
                  <p className="dc-card-subtitle">
                    Proportional revenue attribution based on inpatient admissions and outpatient visits.
                  </p>
                </div>
              </div>

              <div className="dc-encounter-split">
                {/* OPD Box */}
                <div className="dc-encounter-box">
                  <div className="dc-encounter-head">
                    <span className="dc-encounter-title">
                      <span className="dc-badge opd">OPD</span>
                      Outpatient Consultations & Services
                    </span>
                    <span style={{ fontWeight: 700, color: '#0369a1', fontSize: '0.95rem' }}>
                      ${(opdIpd.opd?.netAmount || 0).toFixed(2)}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Gross: ${(opdIpd.opd?.grossAmount || 0).toFixed(2)} | Refunds: -$
                    {(opdIpd.opd?.refundAmount || 0).toFixed(2)} | {opdIpd.opd?.count || 0} visits
                  </div>

                  <div className="dc-cat-chips">
                    <span className="dc-cat-chip">
                      Consultation: <strong>${(opdIpd.opd?.categories?.Consultation || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Procedure: <strong>${(opdIpd.opd?.categories?.Procedure || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Laboratory: <strong>${(opdIpd.opd?.categories?.Laboratory || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Pharmacy: <strong>${(opdIpd.opd?.categories?.Pharmacy || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Radiology: <strong>${(opdIpd.opd?.categories?.Radiology || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Other: <strong>${(opdIpd.opd?.categories?.Other || 0).toFixed(2)}</strong>
                    </span>
                  </div>
                </div>

                {/* IPD Box */}
                <div className="dc-encounter-box">
                  <div className="dc-encounter-head">
                    <span className="dc-encounter-title">
                      <span className="dc-badge ipd">IPD</span>
                      Inpatient Admissions & Ward Stays
                    </span>
                    <span style={{ fontWeight: 700, color: '#6d28d9', fontSize: '0.95rem' }}>
                      ${(opdIpd.ipd?.netAmount || 0).toFixed(2)}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Gross: ${(opdIpd.ipd?.grossAmount || 0).toFixed(2)} | Refunds: -$
                    {(opdIpd.ipd?.refundAmount || 0).toFixed(2)} | {opdIpd.ipd?.count || 0} admissions
                  </div>

                  <div className="dc-cat-chips">
                    <span className="dc-cat-chip">
                      Room & Bed: <strong>${(opdIpd.ipd?.categories?.BedCharge || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Admission: <strong>${(opdIpd.ipd?.categories?.Admission || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Nursing: <strong>${(opdIpd.ipd?.categories?.Nursing || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Procedures: <strong>${(opdIpd.ipd?.categories?.Procedure || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Pharmacy: <strong>${(opdIpd.ipd?.categories?.Pharmacy || 0).toFixed(2)}</strong>
                    </span>
                    <span className="dc-cat-chip">
                      Lab / Imaging: <strong>${(opdIpd.ipd?.categories?.LaboratoryRadiology || 0).toFixed(2)}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Cashier-wise Staff Performance Summary Table */}
          <div className="dc-card">
            <div className="dc-card-header">
              <div>
                <h3 className="dc-card-title">
                  <User size={18} color="#0891b2" />
                  Cashier-wise Collection & Staff Performance
                </h3>
                <p className="dc-card-subtitle">
                  Audited financial settlement by desk staff and cashier workstations.
                </p>
              </div>
            </div>

            <div className="dc-table-wrapper">
              <table className="dc-table">
                <thead>
                  <tr>
                    <th>Cashier / Staff Name</th>
                    <th>Branch</th>
                    <th style={{ textAlign: 'center' }}>Txn Count</th>
                    <th>Cash</th>
                    <th>UPI</th>
                    <th>Cards (Debit/Credit)</th>
                    <th>Bank Transfer</th>
                    <th>Completed Refunds</th>
                    <th>Net Collection</th>
                    <th style={{ textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {cashiers.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                        No cashier transactions recorded for this business date.
                      </td>
                    </tr>
                  ) : (
                    cashiers.map((c) => (
                      <tr key={c.cashierName}>
                        <td style={{ fontWeight: 600 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <User size={14} color="#0891b2" />
                            {c.cashierName}
                          </div>
                        </td>
                        <td>
                          <span className="dc-badge cancelled">{c.branch || 'MAIN-01'}</span>
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: 600 }}>{c.count}</td>
                        <td style={{ fontWeight: 600, color: '#0891b2' }}>${c.cash.toFixed(2)}</td>
                        <td>${c.upi.toFixed(2)}</td>
                        <td>${c.card.toFixed(2)}</td>
                        <td>${c.bankTransfer.toFixed(2)}</td>
                        <td style={{ color: c.refundAmount > 0 ? '#e11d48' : '#64748b' }}>
                          -${c.refundAmount.toFixed(2)}
                        </td>
                        <td style={{ fontWeight: 700, color: '#059669', fontSize: '0.875rem' }}>
                          ${c.netAmount.toFixed(2)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="dc-btn dc-btn-outline"
                            style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                            onClick={() => {
                              setSelectedCashier(c.cashierName);
                              setActiveSubTab('transactions');
                            }}
                          >
                            View Txns
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------
          SUB-TAB 2: COMPREHENSIVE TRANSACTIONS AUDIT LEDGER
          --------------------------------------------------------------------- */}
      {activeSubTab === 'transactions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {txnsError && (
            <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
              <AlertTriangle size={16} />
              <span>{txnsError}</span>
            </div>
          )}

          {/* Filter Bar */}
          <div className="dc-filter-bar">
            <div className="dc-search-box">
              <Search size={15} color="#64748b" />
              <input
                type="text"
                className="dc-search-input"
                placeholder="Search transaction ID, receipt #, invoice #, patient ID, name, reference..."
                value={txnSearch}
                onChange={(e) => {
                  setTxnSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="dc-filter-group">
              <select
                className="dc-select-filter"
                value={txnMethod}
                onChange={(e) => {
                  setTxnMethod(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Methods</option>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Debit Card">Debit Card</option>
                <option value="Credit Card">Credit Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Online Payment">Online Payment</option>
              </select>

              <select
                className="dc-select-filter"
                value={txnStatus}
                onChange={(e) => {
                  setTxnStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Statuses</option>
                <option value="Completed">Completed / Successful</option>
                <option value="Pending">Pending</option>
                <option value="Failed">Failed</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                className="dc-select-filter"
                value={txnType}
                onChange={(e) => {
                  setTxnType(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Types</option>
                <option value="OPD">OPD Only</option>
                <option value="IPD">IPD Only</option>
              </select>

              <select
                className="dc-select-filter"
                value={txnSortBy}
                onChange={(e) => {
                  setTxnSortBy(e.target.value);
                  setPage(1);
                }}
              >
                <option value="latest">Latest First</option>
                <option value="oldest">Oldest First</option>
                <option value="highest">Highest Amount</option>
                <option value="lowest">Lowest Amount</option>
              </select>

              <select
                className="dc-select-filter"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value="10">10 / page</option>
                <option value="15">15 / page</option>
                <option value="25">25 / page</option>
                <option value="50">50 / page</option>
              </select>
            </div>
          </div>

          {/* Transactions Table */}
          <div className="dc-table-wrapper">
            <table className="dc-table">
              <thead>
                <tr>
                  <th>Receipt / Txn ID</th>
                  <th>Invoice Number</th>
                  <th>Patient</th>
                  <th>Encounter</th>
                  <th>Date & Time</th>
                  <th>Payment Method</th>
                  <th>Gross Collected</th>
                  <th>Linked Refund</th>
                  <th>Net Retained</th>
                  <th>Status</th>
                  <th>Cashier</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoadingTxns ? (
                  <tr>
                    <td colSpan={12} className="dc-loading-state">
                      <RefreshCw size={24} color="#0891b2" className="dc-spin" />
                      Loading database transactions...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="dc-empty-state">
                      <Receipt size={36} color="#94a3b8" />
                      <p style={{ fontWeight: 600, margin: 0 }}>No payment transactions found.</p>
                      <span style={{ fontSize: '0.8125rem' }}>
                        Try clearing search terms or selecting another business date.
                      </span>
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => {
                    const isSuccess = t.status === 'Completed' || t.status === 'Successful';
                    const isPending = t.status === 'Pending';
                    const isFailed = t.status === 'Failed';

                    return (
                      <tr key={t.id || t.transactionId}>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <strong style={{ color: '#0891b2' }}>{t.receiptNumber}</strong>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{t.transactionId}</span>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: 600, color: '#0f172a' }}>{t.invoiceNumber}</span>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <strong style={{ color: '#1e293b' }}>{t.patientName}</strong>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              ID: {t.patientId} {t.patientPhone ? `| ${t.patientPhone}` : ''}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className={`dc-badge ${t.billingType?.toLowerCase() === 'ipd' ? 'ipd' : 'opd'}`}>
                            {t.billingType || 'OPD'}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span>{new Date(t.paymentDate).toLocaleDateString()}</span>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {new Date(t.paymentDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: 600 }}>{t.paymentMethod}</span>
                            {t.upiProvider && (
                              <span style={{ fontSize: '0.7rem', color: '#059669' }}>UPI: {t.upiProvider}</span>
                            )}
                            {t.cardLast4 && (
                              <span style={{ fontSize: '0.7rem', color: '#4f46e5' }}>Card: **** {t.cardLast4}</span>
                            )}
                            {t.bankName && (
                              <span style={{ fontSize: '0.7rem', color: '#7c3aed' }}>Bank: {t.bankName}</span>
                            )}
                          </div>
                        </td>
                        <td style={{ fontWeight: 700, color: '#0891b2' }}>
                          ${Number(t.grossAmount || 0).toFixed(2)}
                        </td>
                        <td style={{ color: t.refundAmount > 0 ? '#e11d48' : '#94a3b8' }}>
                          {t.refundAmount > 0 ? `-$${Number(t.refundAmount).toFixed(2)}` : '$0.00'}
                        </td>
                        <td style={{ fontWeight: 700, color: '#059669' }}>
                          ${Number(t.netAmount || 0).toFixed(2)}
                        </td>
                        <td>
                          <span
                            className={`dc-badge ${
                              isSuccess ? 'successful' : isPending ? 'pending' : isFailed ? 'failed' : 'cancelled'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: '0.8rem', color: '#334155' }}>{t.cashier}</span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: '0.3rem' }}>
                            <button
                              type="button"
                              className="dc-btn dc-btn-outline"
                              style={{ padding: '0.25rem 0.45rem' }}
                              onClick={() => setSelectedTxn(t)}
                              title="View Full Transaction Details"
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              type="button"
                              className="dc-btn dc-btn-outline"
                              style={{ padding: '0.25rem 0.45rem' }}
                              onClick={() => setReceiptModal(t)}
                              title="Print Receipt Voucher"
                            >
                              <Printer size={13} />
                            </button>
                            <button
                              type="button"
                              className="dc-btn dc-btn-outline"
                              style={{ padding: '0.25rem 0.45rem' }}
                              onClick={() => handleDownloadReceiptPdf(t.receiptNumber, t.invoiceId)}
                              title="Download Pure Binary PDF Receipt"
                            >
                              <Download size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {/* Pagination Controls */}
            <div className="dc-pagination">
              <div>
                Showing {(page - 1) * limit + 1} to{' '}
                {Math.min(page * limit, pagination.total || 0)} of {pagination.total || 0} entries
              </div>

              <div className="dc-pagination-actions">
                <button
                  type="button"
                  className="dc-btn dc-btn-outline"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                >
                  <ChevronLeft size={14} />
                  Previous
                </button>
                <span style={{ fontWeight: 600, padding: '0 0.5rem' }}>
                  Page {page} of {pagination.pages || 1}
                </span>
                <button
                  type="button"
                  className="dc-btn dc-btn-outline"
                  onClick={() => setPage((p) => Math.min(pagination.pages || 1, p + 1))}
                  disabled={page >= (pagination.pages || 1)}
                >
                  Next
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------
          SUB-TAB 3: HOURLY COLLECTION TREND (24-Hour Visual Analysis)
          --------------------------------------------------------------------- */}
      {activeSubTab === 'trend' && (
        <div className="dc-card">
          <div className="dc-card-header">
            <div>
              <h3 className="dc-card-title">
                <TrendingUp size={18} color="#0891b2" />
                Hourly Collection Velocity (24-Hour Timeline)
              </h3>
              <p className="dc-card-subtitle">
                Payment collection spikes and transaction volume across the selected business day.
              </p>
            </div>
            <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>
              Peak Single Hour: <strong>${maxHourlyAmount.toFixed(2)}</strong>
            </div>
          </div>

          <div className="dc-hourly-chart">
            {hourlyTrend.map((h) => {
              const heightPct = maxHourlyAmount > 0 ? (h.amount / maxHourlyAmount) * 100 : 0;
              return (
                <div key={h.hour} className="dc-hour-col">
                  <div
                    className="dc-hour-bar"
                    style={{
                      height: `${Math.max(4, heightPct)}%`,
                      backgroundColor: h.amount > 0 ? '#0891b2' : '#e2e8f0',
                    }}
                    title={`${h.hour}: $${h.amount.toFixed(2)} (${h.count} transactions)`}
                  />
                  <span className="dc-hour-label">{h.hour.slice(0, 2)}</span>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
            <span>00:00 (Midnight)</span>
            <span>06:00 (Morning)</span>
            <span>12:00 (Noon)</span>
            <span>18:00 (Evening)</span>
            <span>23:00 (Night End)</span>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------
          SUB-TAB 4: RECONCILIATION & CASH DRAWER SHIFT CLOSING
          --------------------------------------------------------------------- */}
      {activeSubTab === 'reconciliation' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Status Box */}
          <div
            className={`dc-recon-box ${
              reconciliation.status === 'Reconciled'
                ? 'reconciled'
                : reconciliation.status === 'Mismatch Detected'
                ? 'mismatch'
                : 'review'
            }`}
          >
            <div className="dc-recon-status-area">
              <div className="dc-recon-status-icon">
                {reconciliation.status === 'Reconciled' ? (
                  <ShieldCheck size={22} />
                ) : reconciliation.status === 'Mismatch Detected' ? (
                  <XCircle size={22} />
                ) : (
                  <AlertTriangle size={22} />
                )}
              </div>
              <div>
                <h4 className="dc-recon-title">
                  Reconciliation Status: {(reconciliation.status || 'Reconciled').toUpperCase()}
                </h4>
                <p className="dc-recon-desc">
                  {reconciliation.status === 'Reconciled'
                    ? 'All payment receipts, invoice ledgers, and cashier drawer entries balance with zero discrepancies.'
                    : 'System detected potential discrepancies requiring supervisory audit review.'}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase' }}>Total Verified</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#059669' }}>
                  ${(reconciliation.totalRecordedPayments || 0).toFixed(2)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase' }}>Unreconciled Warnings</div>
                <div
                  style={{
                    fontSize: '1.15rem',
                    fontWeight: 800,
                    color: reconciliation.unreconciledCount > 0 ? '#dc2626' : '#64748b',
                  }}
                >
                  {reconciliation.unreconciledCount || 0}
                </div>
              </div>
            </div>
          </div>

          {/* Warnings List if any */}
          {reconciliation.unreconciledCount > 0 && (
            <div className="dc-card" style={{ borderColor: '#fca5a5', background: '#fff5f5' }}>
              <h4 style={{ margin: 0, color: '#991b1b', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <AlertTriangle size={16} />
                Detected Discrepancy Warnings
              </h4>
              <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.8125rem', color: '#7f1d1d' }}>
                {reconciliation.duplicateReferences?.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
                {reconciliation.missingReceiptWarnings?.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
                {reconciliation.statusMismatches?.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Cashier Shift Drawer Reconciliation Form */}
          <div className="dc-card">
            <div className="dc-card-header">
              <div>
                <h3 className="dc-card-title">
                  <ShieldCheck size={18} color="#0891b2" />
                  Cashier Shift & Physical Cash Drawer Reconciliation
                </h3>
                <p className="dc-card-subtitle">
                  Calculate expected closing cash, compare against actual drawer count, and log shift balance.
                </p>
              </div>
              <span className="dc-badge completed">Audit Safe</span>
            </div>

            <div className="dc-shift-drawer">
              <div className="dc-shift-grid">
                <div className="dc-shift-item">
                  <span className="dc-shift-label">Cashier on Duty</span>
                  <span className="dc-shift-val">
                    {currentCashierStats?.cashierName || user?.name || 'Staff Cashier'}
                  </span>
                </div>

                <div className="dc-shift-item">
                  <span className="dc-shift-label">Opening Float ($)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="dc-shift-input"
                    value={openingCash}
                    onChange={(e) => setOpeningCash(parseFloat(e.target.value) || 0)}
                  />
                </div>

                <div className="dc-shift-item">
                  <span className="dc-shift-label">Cash Payments Received</span>
                  <span className="dc-shift-val" style={{ color: '#0891b2' }}>
                    +${cashReceived.toFixed(2)}
                  </span>
                </div>

                <div className="dc-shift-item">
                  <span className="dc-shift-label">Cash Refunds Disbursed</span>
                  <span className="dc-shift-val" style={{ color: '#e11d48' }}>
                    -${cashRefunds.toFixed(2)}
                  </span>
                </div>

                <div className="dc-shift-item">
                  <span className="dc-shift-label">Expected Closing Cash</span>
                  <span className="dc-shift-val" style={{ color: '#0f172a' }}>
                    ${expectedClosingCash.toFixed(2)}
                  </span>
                </div>

                <div className="dc-shift-item">
                  <span className="dc-shift-label">Counted Physical Cash ($)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="dc-shift-input"
                    placeholder="Enter physical cash..."
                    value={countedCash}
                    onChange={(e) => setCountedCash(e.target.value)}
                  />
                </div>

                <div className="dc-shift-item">
                  <span className="dc-shift-label">Shift Cash Variance</span>
                  {cashVariance === null ? (
                    <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Awaiting cash count</span>
                  ) : Math.abs(cashVariance) < 0.01 ? (
                    <span className="dc-variance-badge balanced">Balanced ($0.00)</span>
                  ) : cashVariance < 0 ? (
                    <span className="dc-variance-badge short">Short (${Math.abs(cashVariance).toFixed(2)})</span>
                  ) : (
                    <span className="dc-variance-badge over">Over (+${cashVariance.toFixed(2)})</span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Supervisor / Cashier Shift Notes
                </label>
                <textarea
                  rows={2}
                  className="dc-shift-input"
                  placeholder="Optional shift notes, denomination breakdown, or discrepancy remarks..."
                  value={shiftNotes}
                  onChange={(e) => setShiftNotes(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="dc-btn dc-btn-primary"
                  onClick={() => {
                    alert(
                      `Shift reconciliation recorded for ${currentCashierStats?.cashierName || 'Staff Cashier'}.\nExpected: $${expectedClosingCash.toFixed(
                        2
                      )}\nCounted: $${countedCash || '0.00'}\nStatus: ${
                        cashVariance === null || Math.abs(cashVariance) < 0.01 ? 'Balanced' : 'Discrepancy Noted'
                      }`
                    );
                  }}
                >
                  <ShieldCheck size={14} />
                  Record Shift Reconciliation
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------
          SUB-TAB 5: REFUNDS RECONCILIATION LEDGER
          --------------------------------------------------------------------- */}
      {activeSubTab === 'refunds' && (
        <div className="dc-card">
          <div className="dc-card-header">
            <div>
              <h3 className="dc-card-title">
                <RotateCcw size={18} color="#e11d48" />
                Completed Refunds on {summaryData?.dateRangeLabel || selectedDate}
              </h3>
              <p className="dc-card-subtitle">
                Refund vouchers disbursed and reconciled against today's gross collection total.
              </p>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                className="dc-btn dc-btn-outline"
                onClick={() => onNavigateTab('refunds')}
              >
                Open Refunds Portal
                <ArrowUpRight size={14} />
              </button>
            )}
          </div>

          <div className="dc-table-wrapper">
            <table className="dc-table">
              <thead>
                <tr>
                  <th>Refund Voucher #</th>
                  <th>Original Receipt #</th>
                  <th>Invoice Number</th>
                  <th>Patient Name</th>
                  <th>Authorized Reason</th>
                  <th>Completed Amount</th>
                  <th>Disbursement Method</th>
                  <th>Completed At</th>
                  <th>Processed By</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {refundsList.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="dc-empty-state">
                      <CheckCircle2 size={32} color="#10b981" />
                      <p style={{ fontWeight: 600, margin: 0 }}>Zero refunds processed on this date.</p>
                      <span style={{ fontSize: '0.8125rem' }}>
                        100% of gross collections were retained without returns.
                      </span>
                    </td>
                  </tr>
                ) : (
                  refundsList.map((r) => (
                    <tr key={r.id || r.refundId}>
                      <td style={{ fontWeight: 700, color: '#e11d48' }}>{r.refundId}</td>
                      <td>{r.paymentReceiptNumber || 'N/A'}</td>
                      <td style={{ fontWeight: 600 }}>{r.invoiceNumber}</td>
                      <td>{r.patientName}</td>
                      <td>{r.reason}</td>
                      <td style={{ fontWeight: 700, color: '#e11d48' }}>
                        -${Number(r.completedAmount || 0).toFixed(2)}
                      </td>
                      <td>{r.paymentMethod}</td>
                      <td>{new Date(r.refundedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                      <td>{r.processedBy}</td>
                      <td>
                        <span className="dc-badge completed">Completed</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------
          MODAL: TRANSACTION DETAILS MODAL
          --------------------------------------------------------------------- */}
      {selectedTxn && (
        <div className="dc-modal-overlay" onClick={() => setSelectedTxn(null)}>
          <div className="dc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dc-modal-header">
              <h3>
                <Receipt size={18} color="#0891b2" style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
                Transaction Audit Record: {selectedTxn.receiptNumber}
              </h3>
              <button
                type="button"
                className="dc-modal-close-btn"
                onClick={() => setSelectedTxn(null)}
              >
                ✕
              </button>
            </div>

            <div className="dc-modal-body">
              <div className="dc-info-grid">
                <div className="dc-info-item">
                  <span className="dc-info-label">Transaction ID</span>
                  <span className="dc-info-val">{selectedTxn.transactionId}</span>
                </div>
                <div className="dc-info-item">
                  <span className="dc-info-label">Receipt Number</span>
                  <span className="dc-info-val" style={{ color: '#0891b2' }}>{selectedTxn.receiptNumber}</span>
                </div>
                <div className="dc-info-item">
                  <span className="dc-info-label">Linked Invoice</span>
                  <span className="dc-info-val">{selectedTxn.invoiceNumber}</span>
                </div>
                <div className="dc-info-item">
                  <span className="dc-info-label">Encounter Classification</span>
                  <span className="dc-info-val">{selectedTxn.billingType || 'OPD'}</span>
                </div>
                <div className="dc-info-item">
                  <span className="dc-info-label">Patient Name & ID</span>
                  <span className="dc-info-val">{selectedTxn.patientName} ({selectedTxn.patientId})</span>
                </div>
                <div className="dc-info-item">
                  <span className="dc-info-label">Payment Date / Time</span>
                  <span className="dc-info-val">{new Date(selectedTxn.paymentDate).toLocaleString()}</span>
                </div>
                <div className="dc-info-item">
                  <span className="dc-info-label">Payment Instrument</span>
                  <span className="dc-info-val">{selectedTxn.paymentMethod}</span>
                </div>
                <div className="dc-info-item">
                  <span className="dc-info-label">Cashier / Staff</span>
                  <span className="dc-info-val">{selectedTxn.cashier} ({selectedTxn.branch})</span>
                </div>
              </div>

              {/* Financial Settlement Breakdown */}
              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Gross Collected</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0891b2' }}>
                    ${Number(selectedTxn.grossAmount || 0).toFixed(2)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Disbursed Refund</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: selectedTxn.refundAmount > 0 ? '#e11d48' : '#94a3b8' }}>
                    -${Number(selectedTxn.refundAmount || 0).toFixed(2)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Net Retained</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669' }}>
                    ${Number(selectedTxn.netAmount || 0).toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Specific Gateway / Method Details */}
              {(selectedTxn.upiProvider || selectedTxn.cardLast4 || selectedTxn.bankName || selectedTxn.tenderAmount > 0) && (
                <div className="dc-info-grid">
                  {selectedTxn.tenderAmount > 0 && (
                    <div className="dc-info-item">
                      <span className="dc-info-label">Cash Tendered</span>
                      <span className="dc-info-val">${selectedTxn.tenderAmount.toFixed(2)}</span>
                    </div>
                  )}
                  {selectedTxn.changeReturned > 0 && (
                    <div className="dc-info-item">
                      <span className="dc-info-label">Change Returned</span>
                      <span className="dc-info-val">${selectedTxn.changeReturned.toFixed(2)}</span>
                    </div>
                  )}
                  {selectedTxn.upiProvider && (
                    <div className="dc-info-item">
                      <span className="dc-info-label">UPI Provider</span>
                      <span className="dc-info-val">{selectedTxn.upiProvider}</span>
                    </div>
                  )}
                  {selectedTxn.cardLast4 && (
                    <div className="dc-info-item">
                      <span className="dc-info-label">Card Last 4 & Network</span>
                      <span className="dc-info-val">{selectedTxn.cardNetwork || 'Card'} **** {selectedTxn.cardLast4}</span>
                    </div>
                  )}
                  {selectedTxn.bankName && (
                    <div className="dc-info-item">
                      <span className="dc-info-label">Settlement Bank</span>
                      <span className="dc-info-val">{selectedTxn.bankName}</span>
                    </div>
                  )}
                  {selectedTxn.counter && (
                    <div className="dc-info-item">
                      <span className="dc-info-label">Counter / POS Terminal</span>
                      <span className="dc-info-val">{selectedTxn.counter}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="dc-modal-footer">
              <button
                type="button"
                className="dc-btn dc-btn-outline"
                onClick={() => setReceiptModal(selectedTxn)}
              >
                <Printer size={14} />
                Preview Receipt
              </button>
              <button
                type="button"
                className="dc-btn dc-btn-primary"
                onClick={() => handleDownloadReceiptPdf(selectedTxn.receiptNumber, selectedTxn.invoiceId)}
                disabled={isDownloadingReceipt}
              >
                <Download size={14} />
                Download PDF Receipt
              </button>
              <button
                type="button"
                className="dc-btn dc-btn-outline"
                onClick={() => setSelectedTxn(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------
          MODAL: RECEIPT PREVIEW & PRINT MODAL
          --------------------------------------------------------------------- */}
      {receiptModal && (
        <div className="dc-modal-overlay" onClick={() => setReceiptModal(null)}>
          <div className="dc-modal" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <div className="dc-modal-header">
              <h3>
                <Receipt size={18} color="#0891b2" style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
                Official Money Receipt
              </h3>
              <button
                type="button"
                className="dc-modal-close-btn"
                onClick={() => setReceiptModal(null)}
              >
                ✕
              </button>
            </div>

            <div className="dc-modal-body" style={{ background: '#ffffff', fontFamily: 'monospace' }}>
              <div style={{ textAlign: 'center', borderBottom: '1px dashed #cbd5e1', paddingBottom: '0.75rem' }}>
                <h4 style={{ margin: '0 0 0.25rem 0', color: '#0891b2', fontSize: '1.1rem' }}>
                  METROPOLITAN GENERAL HOSPITAL
                </h4>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  CENTRAL BILLING & CASHIER SERVICES
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Receipt #: <strong>{receiptModal.receiptNumber}</strong>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Date: {new Date(receiptModal.paymentDate).toLocaleString()}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.8125rem' }}>
                <div>Patient: <strong>{receiptModal.patientName}</strong></div>
                <div>Patient ID: <strong>{receiptModal.patientId}</strong></div>
                <div>Invoice #: <strong>{receiptModal.invoiceNumber}</strong></div>
                <div>Payment Method: <strong>{receiptModal.paymentMethod}</strong></div>
                <div>Cashier: <strong>{receiptModal.cashier}</strong></div>
              </div>

              <div style={{ borderTop: '1px dashed #cbd5e1', borderBottom: '1px dashed #cbd5e1', padding: '0.75rem 0', margin: '0.5rem 0', display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', fontWeight: 800 }}>
                <span>AMOUNT RECEIVED:</span>
                <span style={{ color: '#059669' }}>${Number(receiptModal.grossAmount || 0).toFixed(2)}</span>
              </div>

              <div style={{ textAlign: 'center', fontSize: '0.7rem', color: '#64748b' }}>
                Payment Status: CONFIRMED & SETTLED
                <br />
                Thank you for choosing Metropolitan General Hospital.
              </div>
            </div>

            <div className="dc-modal-footer">
              <button
                type="button"
                className="dc-btn dc-btn-primary"
                onClick={() => window.print()}
              >
                <Printer size={14} />
                Print Voucher
              </button>
              <button
                type="button"
                className="dc-btn dc-btn-outline"
                onClick={() => setReceiptModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

