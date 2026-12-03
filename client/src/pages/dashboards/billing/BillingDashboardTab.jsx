/**
 * Billing & Cashier Master Dashboard Component
 *
 * Full-stack database-backed financial dashboard providing:
 * 1. Global Date Range & Branch Filters
 * 2. 6 Financial Summary Cards (Billed, Collections, Outstanding, Pending, Refunds, Insurance)
 * 3. Financial Overview Charts (Revenue Trend, Payment Methods, OPD vs IPD, Category Charges)
 * 4. Separate OPD vs IPD Financial Summaries
 * 5. Actionable Outstanding Invoices with Aging Analysis (0-30, 31-60, 61-90, 90+ days)
 * 6. Recent Invoices Overview (search, filters, pagination)
 * 7. Recent Transactions Stream (chronological payments & refunds with receipts)
 * 8. Quick Actions & Billing Operational Alerts
 * 9. Modals: Record Payment, Create Invoice, View Invoice Details & Print, Process Refund
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CreditCard,
  DollarSign,
  TrendingUp,
  Clock,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  RefreshCw,
  Search,
  Building,
  Eye,
  Send,
  PlusCircle,
  FileText,
  Printer,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  ArrowDownLeft,
  X,
} from 'lucide-react';
import { billingService } from '../../../services/billing.service';
import { unwrapData, isApiSuccess } from '../../../utils/apiResponse';
import './BillingDashboardTab.css';

export default function BillingDashboardTab({ user: _user, onNavigateTab }) {
  // ─── Filters & Search State ───────────────────────────────────────
  const [dateRange, setDateRange] = useState('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('all');

  // Loading & Feedback State
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error' | 'info', text: '' }

  // Dashboard Data State
  const [dashboardData, setDashboardData] = useState(null);

  // Invoices Table State
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceTypeFilter, setInvoiceTypeFilter] = useState('all');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('all');
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoicesData, setInvoicesData] = useState({ invoices: [], pagination: { total: 0, pages: 1, page: 1, limit: 10 } });

  // Modals State
  const [paymentModal, setPaymentModal] = useState({ open: false, invoice: null, amount: '', method: 'Cash', reference: '', notes: '', loading: false });
  const [refundModal, setRefundModal] = useState({ open: false, invoice: null, amount: '', reason: '', method: 'Cash', loading: false });
  const [detailModal, setDetailModal] = useState({ open: false, invoice: null, loading: false });
  const [createModal, setCreateModal] = useState({
    open: false,
    patientQuery: '',
    patientResults: [],
    selectedPatient: null,
    billingType: 'OPD',
    departmentName: 'General Medicine',
    doctorName: '',
    items: [{ description: 'General Physician Consultation', category: 'Consultation', quantity: 1, unitPrice: 50, total: 50 }],
    discount: 0,
    discountReason: '',
    tax: 0,
    notes: '',
    loading: false,
  });

  // ─── Fetch Dashboard Aggregate Metrics ─────────────────────────────
  const fetchDashboardMetrics = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const params = {
        dateRange,
        branch: selectedBranch,
      };
      if (dateRange === 'custom') {
        params.startDate = startDate;
        params.endDate = endDate;
      }

      const res = await billingService.getDashboard(params);
      const dashPayload = unwrapData(res, null);
      if (isApiSuccess(res) && dashPayload) {
        setDashboardData(dashPayload);
      }
    } catch (err) {
      console.error('Error fetching billing dashboard metrics:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load billing dashboard metrics.',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [dateRange, selectedBranch, startDate, endDate]);

  // ─── Fetch Invoices Directory ──────────────────────────────────────
  const fetchInvoices = useCallback(async () => {
    try {
      const params = {
        search: invoiceSearch,
        billingType: invoiceTypeFilter,
        paymentStatus: invoiceStatusFilter,
        branch: selectedBranch,
        page: invoicePage,
        limit: 10,
      };
      if (dateRange !== 'today' && dateRange !== 'all') {
        params.cardFilter = dateRange === 'yesterday' ? 'yesterday' : '';
      }

      const res = await billingService.getInvoices(params);
      const invPayload = unwrapData(res, null);
      if (isApiSuccess(res) && invPayload) {
        setInvoicesData(invPayload);
      }
    } catch (err) {
      console.error('Error fetching invoices:', err);
    }
  }, [invoiceSearch, invoiceTypeFilter, invoiceStatusFilter, selectedBranch, invoicePage, dateRange]);

  useEffect(() => {
    fetchDashboardMetrics();
    fetchInvoices();
  }, [fetchDashboardMetrics, fetchInvoices]);

  // ─── Quick Actions Handlers ────────────────────────────────────────
  const handleOpenRecordPayment = (invoice = null) => {
    if (invoice) {
      setPaymentModal({
        open: true,
        invoice,
        amount: invoice.outstandingBalance || invoice.pendingAmount || '',
        method: 'Cash',
        reference: '',
        notes: '',
        loading: false,
      });
    } else if (dashboardData?.outstandingInvoices?.length > 0) {
      const firstDue = dashboardData.outstandingInvoices[0];
      setPaymentModal({
        open: true,
        invoice: firstDue,
        amount: firstDue.outstandingBalance || '',
        method: 'Cash',
        reference: '',
        notes: '',
        loading: false,
      });
    } else {
      setFeedback({ type: 'info', text: 'Select an outstanding invoice from the table below to record payment.' });
    }
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!paymentModal.invoice) return;

    setPaymentModal((p) => ({ ...p, loading: true }));
    try {
      const res = await billingService.collectPayment(paymentModal.invoice.id || paymentModal.invoice._id, {
        amount: Number(paymentModal.amount),
        paymentMethod: paymentModal.method,
        reference: paymentModal.reference,
        notes: paymentModal.notes,
      });

      if (isApiSuccess(res)) {
        const payData = unwrapData(res, {});
        setPaymentModal((p) => ({ ...p, open: false, loading: false }));
        setFeedback({
          type: 'success',
          text: `Payment of ${dashboardData?.metadata?.currencySymbol || '$'}${paymentModal.amount} collected! Receipt #${payData?.receiptNumber || 'RCPT'} generated.`,
        });
        fetchDashboardMetrics(true);
        fetchInvoices();
      }
    } catch (err) {
      console.error('Payment collection error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Payment collection failed.',
      });
      setPaymentModal((p) => ({ ...p, loading: false }));
    }
  };

  const handleOpenRefund = (invoice) => {
    setRefundModal({
      open: true,
      invoice,
      amount: invoice.paidAmount || '',
      reason: '',
      method: 'Cash',
      loading: false,
    });
  };

  const handleSubmitRefund = async (e) => {
    e.preventDefault();
    if (!refundModal.invoice) return;

    setRefundModal((p) => ({ ...p, loading: true }));
    try {
      const res = await billingService.processRefund(refundModal.invoice.id || refundModal.invoice._id, {
        amount: Number(refundModal.amount),
        reason: refundModal.reason,
        paymentMethod: refundModal.method,
      });

      if (isApiSuccess(res)) {
        setRefundModal((p) => ({ ...p, open: false, loading: false }));
        setFeedback({
          type: 'success',
          text: `Refund of ${dashboardData?.metadata?.currencySymbol || '$'}${refundModal.amount} approved & recorded successfully!`,
        });
        fetchDashboardMetrics(true);
        fetchInvoices();
      }
    } catch (err) {
      console.error('Refund processing error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Refund processing failed.',
      });
      setRefundModal((p) => ({ ...p, loading: false }));
    }
  };

  const handleOpenInvoiceDetail = async (invoiceId) => {
    setDetailModal({ open: true, invoice: null, loading: true });
    try {
      const res = await billingService.getInvoiceById(invoiceId);
      if (isApiSuccess(res)) {
        setDetailModal({ open: true, invoice: unwrapData(res, null), loading: false });
      }
    } catch (err) {
      console.error('Invoice details error:', err);
      setDetailModal({ open: false, invoice: null, loading: false });
      setFeedback({ type: 'error', text: 'Failed to retrieve invoice itemized details.' });
    }
  };

  const handleSendReminder = async (invoiceId, invNumber) => {
    try {
      const res = await billingService.sendPaymentReminder(invoiceId, { channel: 'SMS' });
      if (isApiSuccess(res)) {
        setFeedback({
          type: 'success',
          text: `SMS Payment reminder dispatched to patient for Invoice ${invNumber}!`,
        });
      }
    } catch (err) {
      console.error('Reminder error:', err);
      setFeedback({ type: 'error', text: 'Could not send payment reminder.' });
    }
  };

  // ─── Patient Search for New Invoice Modal ──────────────────────────
  const handleSearchPatientForCreate = async (q) => {
    setCreateModal((p) => ({ ...p, patientQuery: q }));
    if (!q || q.trim().length < 2) {
      setCreateModal((p) => ({ ...p, patientResults: [] }));
      return;
    }
    try {
      const res = await billingService.searchPatientForBilling({ query: q.trim() });
      const patList = unwrapData(res, []);
      if (isApiSuccess(res) && Array.isArray(patList)) {
        setCreateModal((p) => ({ ...p, patientResults: patList }));
      }
    } catch (err) {
      console.error('Patient search error:', err);
    }
  };

  const handleSelectPatientForCreate = (pat) => {
    setCreateModal((p) => ({
      ...p,
      selectedPatient: pat,
      patientQuery: pat.fullName || `${pat.firstName} ${pat.lastName}`,
      patientResults: [],
    }));
  };

  const handleAddItemToCreate = () => {
    setCreateModal((p) => ({
      ...p,
      items: [...p.items, { description: 'Clinical Service', category: 'Other', quantity: 1, unitPrice: 30, total: 30 }],
    }));
  };

  const handleItemChange = (index, field, val) => {
    setCreateModal((p) => {
      const copy = [...p.items];
      copy[index] = { ...copy[index], [field]: val };
      if (field === 'quantity' || field === 'unitPrice') {
        const q = Number(field === 'quantity' ? val : copy[index].quantity) || 1;
        const pr = Number(field === 'unitPrice' ? val : copy[index].unitPrice) || 0;
        copy[index].total = Math.round(q * pr * 100) / 100;
      }
      return { ...p, items: copy };
    });
  };

  const handleRemoveItem = (index) => {
    setCreateModal((p) => {
      if (p.items.length <= 1) return p;
      return { ...p, items: p.items.filter((_, idx) => idx !== index) };
    });
  };

  const calculateCreateTotals = useMemo(() => {
    let subtotal = 0;
    createModal.items.forEach((it) => {
      subtotal += Number(it.total) || 0;
    });
    subtotal = Math.round(subtotal * 100) / 100;
    const disc = Math.min(subtotal, Math.max(0, Number(createModal.discount) || 0));
    const tax = Math.max(0, Number(createModal.tax) || 0);
    const net = Math.max(0, Math.round((subtotal - disc + tax) * 100) / 100);
    return { subtotal, disc, tax, net };
  }, [createModal.items, createModal.discount, createModal.tax]);

  const handleSubmitCreateInvoice = async (e) => {
    e.preventDefault();
    if (!createModal.selectedPatient) {
      setFeedback({ type: 'error', text: 'Please search and select a patient first.' });
      return;
    }

    setCreateModal((p) => ({ ...p, loading: true }));
    try {
      const res = await billingService.createInvoice({
        patientId: createModal.selectedPatient._id || createModal.selectedPatient.id,
        billingType: createModal.billingType,
        departmentName: createModal.departmentName,
        doctorName: createModal.doctorName,
        items: createModal.items,
        discount: createModal.discount,
        discountReason: createModal.discountReason,
        tax: createModal.tax,
        notes: createModal.notes,
      });

      if (isApiSuccess(res)) {
        const createdPayload = unwrapData(res, {});
        setCreateModal((p) => ({
          ...p,
          open: false,
          loading: false,
          selectedPatient: null,
          patientQuery: '',
          discount: 0,
        }));
        setFeedback({
          type: 'success',
          text: `Invoice #${createdPayload?.invoice?.invoiceNumber} generated successfully!`,
        });
        fetchDashboardMetrics(true);
        fetchInvoices();
      }
    } catch (err) {
      console.error('Invoice create error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Invoice creation failed.',
      });
      setCreateModal((p) => ({ ...p, loading: false }));
    }
  };

  const currencySymbol = dashboardData?.metadata?.currencySymbol || '$';
  const summary = dashboardData?.summary || {};
  const charts = dashboardData?.charts || {};
  const alerts = dashboardData?.alerts || [];

  return (
    <div className="billing-dash-container">
      {/* ── Top Header ── */}
      <div className="billing-dash-header">
        <div className="billing-dash-title-group">
          <h2>
            <CreditCard size={24} /> Billing & Cashier Dashboard
          </h2>
          <p>
            Real-time financial performance, daily collections, outstanding receivables, and transactional audit feed.
          </p>
        </div>

        <div className="billing-dash-header-meta">
          <div className="billing-meta-pill">
            <Building size={14} />
            <span>Branch: <strong>{selectedBranch === 'all' ? 'All Campuses' : selectedBranch}</strong></span>
          </div>

          <div className="billing-meta-pill">
            <DollarSign size={14} />
            <span>Currency: <strong>{dashboardData?.metadata?.currency || 'USD'} ({currencySymbol})</strong></span>
          </div>

          <button
            type="button"
            className="billing-btn billing-btn-outline"
            onClick={() => {
              fetchDashboardMetrics(true);
              fetchInvoices();
            }}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Syncing...' : 'Live Sync'}
          </button>
        </div>
      </div>

      {/* ── Feedback Banner ── */}
      {feedback && (
        <div className={`billing-alert ${feedback.type}`} style={{ animation: 'fadeIn 0.2s ease' }}>
          <div className="billing-alert-left">
            {feedback.type === 'success' && <CheckCircle2 size={16} />}
            {feedback.type === 'error' && <AlertCircle size={16} />}
            {feedback.type === 'info' && <Clock size={16} />}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
            onClick={() => setFeedback(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── Global Filter Bar ── */}
      <div className="billing-filter-bar">
        <div className="billing-filter-left">
          <div className="billing-filter-item">
            <label>Reporting Period:</label>
            <select
              className="billing-select"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last7days">Last 7 Days</option>
              <option value="last30days">Last 30 Days</option>
              <option value="thisMonth">This Month</option>
              <option value="prevMonth">Previous Month</option>
              <option value="custom">Custom Date Range</option>
            </select>
          </div>

          {dateRange === 'custom' && (
            <>
              <div className="billing-filter-item">
                <input
                  type="date"
                  className="billing-input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="billing-filter-item">
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>to</span>
                <input
                  type="date"
                  className="billing-input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="billing-filter-item">
            <label>Branch Campus:</label>
            <select
              className="billing-select"
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
            >
              <option value="all">All Authorized Branches</option>
              {dashboardData?.metadata?.availableBranches?.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="billing-filter-right">
          <button
            type="button"
            className="billing-btn billing-btn-outline billing-btn-sm"
            onClick={() => {
              setDateRange('today');
              setSelectedBranch('all');
            }}
          >
            Reset Filters
          </button>
        </div>
      </div>

      {loading && !dashboardData && (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
          <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
          Loading billing analytics and ledger...
        </div>
      )}

      {/* ── Quick Action Bar ── */}
      <div className="billing-quick-actions">
        <button
          type="button"
          className="billing-qa-btn"
          onClick={() => setCreateModal((p) => ({ ...p, open: true }))}
        >
          <PlusCircle size={15} /> Create Invoice
        </button>

        <button
          type="button"
          className="billing-qa-btn"
          onClick={() => handleOpenRecordPayment()}
        >
          <DollarSign size={15} /> Record Payment
        </button>

        <button
          type="button"
          className="billing-qa-btn"
          onClick={() => {
            const el = document.getElementById('recent-invoices-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <FileText size={15} /> View Invoices
        </button>

        <button
          type="button"
          className="billing-qa-btn"
          onClick={() => {
            const el = document.getElementById('recent-transactions-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <TrendingUp size={15} /> View Transactions
        </button>

        <button
          type="button"
          className="billing-qa-btn"
          onClick={() => {
            const firstPaid = invoicesData.invoices.find((i) => i.paidAmount > 0);
            if (firstPaid) handleOpenRefund(firstPaid);
            else setFeedback({ type: 'info', text: 'No paid invoices available to issue refunds.' });
          }}
        >
          <RotateCcw size={15} /> Process Refund
        </button>

        <button
          type="button"
          className="billing-qa-btn"
          onClick={() => {
            const el = document.getElementById('actionable-outstanding-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <Clock size={15} /> Outstanding Payments
        </button>

        {onNavigateTab && (
          <button
            type="button"
            className="billing-qa-btn"
            onClick={() => onNavigateTab('reports')}
          >
            <Printer size={15} /> Daily Collection Report
          </button>
        )}
      </div>

      {/* ── Billing Operational Alerts Bar ── */}
      {alerts.length > 0 && (
        <div className="billing-alerts-container">
          {alerts.map((al, idx) => (
            <div key={idx} className={`billing-alert ${al.type}`}>
              <div className="billing-alert-left">
                {al.type === 'danger' && <AlertTriangle size={16} />}
                {al.type === 'warning' && <AlertCircle size={16} />}
                {al.type === 'info' && <Clock size={16} />}
                <div>
                  <strong>{al.title}:</strong> {al.message}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── 6 Financial Summary Cards ── */}
      <div className="billing-summary-grid">
        {/* Card A: Total Billing */}
        <div className="billing-card">
          <div className="billing-card-top">
            <span className="billing-card-label">Total Billing</span>
            <div className="billing-card-icon blue">
              <FileText size={18} />
            </div>
          </div>
          <h3 className="billing-card-value">
            {currencySymbol}{(summary.billing?.totalBilled || 0).toLocaleString()}
          </h3>
          <div className="billing-card-breakdown">
            <div className="billing-card-breakdown-row">
              <span>Invoices Generated:</span>
              <strong>{summary.billing?.totalInvoices || 0}</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>OPD Invoices:</span>
              <strong>{currencySymbol}{(summary.billing?.opdBilled || 0).toLocaleString()} ({summary.billing?.opdInvoicesCount || 0})</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>IPD Invoices:</span>
              <strong>{currencySymbol}{(summary.billing?.ipdBilled || 0).toLocaleString()} ({summary.billing?.ipdInvoicesCount || 0})</strong>
            </div>
          </div>
        </div>

        {/* Card B: Total Collections */}
        <div className="billing-card">
          <div className="billing-card-top">
            <span className="billing-card-label">Total Collections</span>
            <div className="billing-card-icon green">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <h3 className="billing-card-value green">
            {currencySymbol}{(summary.collections?.totalCollected || 0).toLocaleString()}
          </h3>
          <div className="billing-card-breakdown">
            <div className="billing-card-breakdown-row">
              <span>Confirmed Transactions:</span>
              <strong>{summary.collections?.totalTransactionsCount || 0}</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>Cash Collections:</span>
              <strong>{currencySymbol}{(summary.collections?.cash || 0).toLocaleString()}</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>Card / UPI / Online:</span>
              <strong>{currencySymbol}{((summary.collections?.card || 0) + (summary.collections?.upi || 0) + (summary.collections?.online || 0)).toLocaleString()}</strong>
            </div>
          </div>
        </div>

        {/* Card C: Outstanding Balance */}
        <div className="billing-card">
          <div className="billing-card-top">
            <span className="billing-card-label">Outstanding Balance</span>
            <div className="billing-card-icon amber">
              <Clock size={18} />
            </div>
          </div>
          <h3 className="billing-card-value amber">
            {currencySymbol}{(summary.outstanding?.outstandingBalance || 0).toLocaleString()}
          </h3>
          <div className="billing-card-breakdown">
            <div className="billing-card-breakdown-row">
              <span>Pending Invoices:</span>
              <strong>{summary.outstanding?.pendingInvoicesCount || 0}</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>Partially Paid:</span>
              <strong>{summary.outstanding?.partiallyPaidCount || 0}</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span style={{ color: '#b91c1c' }}>Past Due (Overdue):</span>
              <strong style={{ color: '#b91c1c' }}>{summary.outstanding?.overdueInvoicesCount || 0} ({currencySymbol}{(summary.outstanding?.overdueAmount || 0).toLocaleString()})</strong>
            </div>
          </div>
        </div>

        {/* Card D: Pending Payments */}
        <div className="billing-card">
          <div className="billing-card-top">
            <span className="billing-card-label">Pending Payments</span>
            <div className="billing-card-icon purple">
              <TrendingUp size={18} />
            </div>
          </div>
          <h3 className="billing-card-value">
            {currencySymbol}{(summary.pending?.pendingPaymentsAmount || 0).toLocaleString()}
          </h3>
          <div className="billing-card-breakdown">
            <div className="billing-card-breakdown-row">
              <span>Awaiting Confirmation:</span>
              <strong>{summary.pending?.pendingPaymentsCount || 0}</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>Verification Status:</span>
              <strong style={{ color: '#0284c7' }}>Operational Desk</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>Accounting Sync:</span>
              <strong>Separated from Collections</strong>
            </div>
          </div>
        </div>

        {/* Card E: Refunds */}
        <div className="billing-card">
          <div className="billing-card-top">
            <span className="billing-card-label">Refunds</span>
            <div className="billing-card-icon rose">
              <RotateCcw size={18} />
            </div>
          </div>
          <h3 className="billing-card-value rose">
            {currencySymbol}{(summary.refunds?.totalRefunded || 0).toLocaleString()}
          </h3>
          <div className="billing-card-breakdown">
            <div className="billing-card-breakdown-row">
              <span>Completed Refunds:</span>
              <strong>{summary.refunds?.refundTransactionsCount || 0}</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>Pending Review:</span>
              <strong>{summary.refunds?.pendingRefundsCount || 0} ({currencySymbol}{(summary.refunds?.pendingRefundsAmount || 0).toLocaleString()})</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>Net Cash Collections:</span>
              <strong>{currencySymbol}{(summary.collections?.netCollections || 0).toLocaleString()}</strong>
            </div>
          </div>
        </div>

        {/* Card F: Insurance & Claims */}
        <div className="billing-card">
          <div className="billing-card-top">
            <span className="billing-card-label">Insurance Claims</span>
            <div className="billing-card-icon slate">
              <ShieldCheck size={18} />
            </div>
          </div>
          <h3 className="billing-card-value">
            {summary.insurance?.claimsSubmitted || 0} <span style={{ fontSize: '0.875rem', fontWeight: 500, color: '#64748b' }}>Claims</span>
          </h3>
          <div className="billing-card-breakdown">
            <div className="billing-card-breakdown-row">
              <span>Pending Approval:</span>
              <strong style={{ color: '#d97706' }}>{summary.insurance?.claimsPending || 0}</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>Approved (Pre-Settled):</span>
              <strong style={{ color: '#0284c7' }}>{summary.insurance?.claimsApproved || 0}</strong>
            </div>
            <div className="billing-card-breakdown-row">
              <span>Claims Settled:</span>
              <strong style={{ color: '#16a34a' }}>{summary.insurance?.claimsSettled || 0}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* ── Financial Overview Charts (Row 1) ── */}
      <div className="billing-charts-grid">
        {/* Chart A: Revenue & Collection Trend */}
        <div className="billing-chart-panel">
          <div className="billing-chart-panel-header">
            <div>
              <h3>
                <TrendingUp size={18} style={{ color: '#0891b2' }} /> Revenue & Collection Trend
              </h3>
              <p>Chronological distribution of billed amounts vs actual collected payments.</p>
            </div>
            <div className="billing-chart-legend">
              <div className="billing-legend-item">
                <span className="billing-legend-dot" style={{ background: '#0891b2' }} />
                <span>Billed</span>
              </div>
              <div className="billing-legend-item">
                <span className="billing-legend-dot" style={{ background: '#10b981' }} />
                <span>Collected</span>
              </div>
              <div className="billing-legend-item">
                <span className="billing-legend-dot" style={{ background: '#f59e0b' }} />
                <span>Due</span>
              </div>
            </div>
          </div>

          {/* SVG Trend Chart */}
          <div className="billing-svg-chart-container">
            {charts.revenueTrend && charts.revenueTrend.length > 0 ? (
              <svg width="100%" height="100%" viewBox="0 0 600 200" preserveAspectRatio="none">
                {/* Horizontal Grid lines */}
                <line x1="0" y1="40" x2="600" y2="40" stroke="#f1f5f9" strokeWidth="1" />
                <line x1="0" y1="90" x2="600" y2="90" stroke="#f1f5f9" strokeWidth="1" />
                <line x1="0" y1="140" x2="600" y2="140" stroke="#f1f5f9" strokeWidth="1" />
                <line x1="0" y1="180" x2="600" y2="180" stroke="#e2e8f0" strokeWidth="1" />

                {/* Bars / Lines */}
                {charts.revenueTrend.map((pt, i) => {
                  const x = (i / (charts.revenueTrend.length - 1 || 1)) * 560 + 20;
                  const maxVal = Math.max(...charts.revenueTrend.map((p) => Math.max(p.billed, p.collected, p.outstanding)), 100);
                  const billedH = (pt.billed / maxVal) * 140;
                  const collectedH = (pt.collected / maxVal) * 140;

                  return (
                    <g key={pt.date}>
                      {/* Billed bar */}
                      <rect
                        x={x - 6}
                        y={180 - billedH}
                        width="5"
                        height={billedH}
                        fill="#0891b2"
                        rx="2"
                        opacity="0.85"
                      >
                        <title>{`${pt.label}: Billed ${currencySymbol}${pt.billed}`}</title>
                      </rect>
                      {/* Collected bar */}
                      <rect
                        x={x + 1}
                        y={180 - collectedH}
                        width="5"
                        height={collectedH}
                        fill="#10b981"
                        rx="2"
                        opacity="0.95"
                      >
                        <title>{`${pt.label}: Collected ${currencySymbol}${pt.collected}`}</title>
                      </rect>
                      {/* X-axis label */}
                      {i % Math.ceil(charts.revenueTrend.length / 7) === 0 && (
                        <text x={x} y="195" fontSize="10" fill="#94a3b8" textAnchor="middle">
                          {pt.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            ) : (
              <div style={{ textAlign: 'center', padding: '3rem 0', color: '#94a3b8' }}>
                No financial activity recorded in the selected period.
              </div>
            )}
          </div>
        </div>

        {/* Chart B: Payment Method Breakdown */}
        <div className="billing-chart-panel">
          <div className="billing-chart-panel-header">
            <div>
              <h3>
                <CreditCard size={18} style={{ color: '#10b981' }} /> Payment Method Breakdown
              </h3>
              <p>Confirmed collections grouped by payment gateway / channel.</p>
            </div>
          </div>

          <div className="billing-methods-list">
            {charts.paymentMethods && charts.paymentMethods.length > 0 ? (
              charts.paymentMethods.map((m) => (
                <div key={m.method} className="billing-method-item">
                  <div className="billing-method-item-header">
                    <span>{m.method}</span>
                    <span>
                      {currencySymbol}{m.amount.toLocaleString()}{' '}
                      <span style={{ color: '#64748b', fontSize: '0.75rem' }}>({m.percentage}%)</span>
                    </span>
                  </div>
                  <div className="billing-progress-bar-bg">
                    <div
                      className="billing-progress-bar-fill"
                      style={{ width: `${m.percentage}%`, background: m.color || '#0891b2' }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem 0', color: '#94a3b8' }}>
                No collections logged.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── OPD vs IPD & Charge Categories (Row 2) ── */}
      <div className="billing-opd-ipd-grid">
        {/* OPD vs IPD Comparison Card */}
        <div className="billing-encounter-card">
          <div className="billing-encounter-header">
            <div className="billing-encounter-title">
              <Building size={18} style={{ color: '#0891b2' }} /> Outpatient (OPD) Financial Overview
            </div>
            <span className="billing-badge paid">Outpatient Care</span>
          </div>

          <div className="billing-encounter-stats">
            <div className="billing-enc-stat-box">
              <span className="billing-enc-stat-val">
                {currencySymbol}{(charts.opdVsIpd?.opd?.billed || 0).toLocaleString()}
              </span>
              <span className="billing-enc-stat-lbl">OPD Billed</span>
            </div>
            <div className="billing-enc-stat-box">
              <span className="billing-enc-stat-val" style={{ color: '#16a34a' }}>
                {currencySymbol}{(charts.opdVsIpd?.opd?.collected || 0).toLocaleString()}
              </span>
              <span className="billing-enc-stat-lbl">OPD Collected</span>
            </div>
            <div className="billing-enc-stat-box">
              <span className="billing-enc-stat-val" style={{ color: '#d97706' }}>
                {currencySymbol}{(charts.opdVsIpd?.opd?.outstanding || 0).toLocaleString()}
              </span>
              <span className="billing-enc-stat-lbl">Outstanding</span>
            </div>
          </div>
        </div>

        {/* IPD Overview Card */}
        <div className="billing-encounter-card">
          <div className="billing-encounter-header">
            <div className="billing-encounter-title">
              <Building size={18} style={{ color: '#9333ea' }} /> Inpatient (IPD) Financial Overview
            </div>
            <span className="billing-badge" style={{ background: '#f3e8ff', color: '#9333ea' }}>Inpatient Admissions</span>
          </div>

          <div className="billing-encounter-stats">
            <div className="billing-enc-stat-box">
              <span className="billing-enc-stat-val">
                {currencySymbol}{(charts.opdVsIpd?.ipd?.billed || 0).toLocaleString()}
              </span>
              <span className="billing-enc-stat-lbl">IPD Billed</span>
            </div>
            <div className="billing-enc-stat-box">
              <span className="billing-enc-stat-val" style={{ color: '#16a34a' }}>
                {currencySymbol}{(charts.opdVsIpd?.ipd?.collected || 0).toLocaleString()}
              </span>
              <span className="billing-enc-stat-lbl">IPD Collected</span>
            </div>
            <div className="billing-enc-stat-box">
              <span className="billing-enc-stat-val" style={{ color: '#d97706' }}>
                {currencySymbol}{(charts.opdVsIpd?.ipd?.outstanding || 0).toLocaleString()}
              </span>
              <span className="billing-enc-stat-lbl">Outstanding</span>
            </div>
          </div>
        </div>
      </div>

      {/* Charge Categories Breakdown Panel */}
      <div className="billing-section-panel">
        <div className="billing-section-header">
          <div className="billing-section-header-left">
            <h3>
              <FileText size={16} /> Hospital Services & Departmental Charge Distribution
            </h3>
            <p>Breakdown of billing across consultations, room/bed charges, laboratory, radiology, and pharmacy.</p>
          </div>
        </div>
        <div style={{ padding: '1rem' }}>
          <div className="billing-category-grid">
            {charts.categoryBreakdown && charts.categoryBreakdown.map((c) => (
              <div key={c.category} className="billing-category-card">
                <span className="billing-category-card-name" title={c.name}>{c.name}</span>
                <span className="billing-category-card-amount">
                  {currencySymbol}{c.amount.toLocaleString()}
                </span>
                <span className="billing-category-card-sub">
                  {c.count} items ({c.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Actionable Outstanding Invoices with Aging ── */}
      <div id="actionable-outstanding-section" className="billing-section-panel">
        <div className="billing-section-header">
          <div className="billing-section-header-left">
            <h3>
              <Clock size={16} style={{ color: '#d97706' }} /> Actionable Outstanding Receivables & Aging
            </h3>
            <p>Unpaid and partially paid invoices requiring cashier collection or patient reminder follow-up.</p>
          </div>
        </div>

        <div className="billing-table-responsive">
          <table className="billing-table">
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Patient</th>
                <th>Type</th>
                <th>Bill Date</th>
                <th>Due Date</th>
                <th>Aging Bucket</th>
                <th>Total Billed</th>
                <th>Paid</th>
                <th>Outstanding</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {dashboardData?.outstandingInvoices && dashboardData.outstandingInvoices.length > 0 ? (
                dashboardData.outstandingInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <strong>{inv.invoiceNumber}</strong>
                    </td>
                    <td>
                      <div>{inv.patientName}</div>
                      <small style={{ color: '#64748b' }}>{inv.patientId}</small>
                    </td>
                    <td>
                      <span className="billing-badge" style={{ background: '#f1f5f9', color: '#475569' }}>
                        {inv.billingType}
                      </span>
                    </td>
                    <td>{new Date(inv.billDate).toLocaleDateString()}</td>
                    <td>
                      <span style={{ color: inv.isOverdue ? '#dc2626' : 'inherit', fontWeight: inv.isOverdue ? 700 : 400 }}>
                        {new Date(inv.dueDate).toLocaleDateString()}
                      </span>
                    </td>
                    <td>
                      <span className={`billing-aging-badge ${inv.daysOld > 90 ? 'ninety' : inv.daysOld > 60 ? 'sixty' : inv.daysOld > 30 ? 'thirty' : 'current'}`}>
                        {inv.agingBucket} ({inv.daysOld}d)
                      </span>
                    </td>
                    <td>{currencySymbol}{inv.totalAmount.toLocaleString()}</td>
                    <td style={{ color: '#16a34a' }}>{currencySymbol}{inv.paidAmount.toLocaleString()}</td>
                    <td>
                      <strong style={{ color: '#b45309' }}>
                        {currencySymbol}{inv.outstandingBalance.toLocaleString()}
                      </strong>
                    </td>
                    <td>
                      <span className={`billing-badge ${inv.paymentStatus.toLowerCase().replace(/\s+/g, '_')}`}>
                        {inv.paymentStatus}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="billing-btn billing-btn-primary billing-btn-sm"
                          onClick={() => handleOpenRecordPayment(inv)}
                          title="Record payment"
                        >
                          <DollarSign size={12} /> Pay
                        </button>
                        <button
                          type="button"
                          className="billing-btn billing-btn-outline billing-btn-sm"
                          onClick={() => handleSendReminder(inv.id, inv.invoiceNumber)}
                          title="Send SMS reminder"
                        >
                          <Send size={12} />
                        </button>
                        <button
                          type="button"
                          className="billing-btn billing-btn-outline billing-btn-sm"
                          onClick={() => handleOpenInvoiceDetail(inv.id)}
                          title="View Invoice"
                        >
                          <Eye size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="11" style={{ textAlign: 'center', padding: '2rem 0', color: '#94a3b8' }}>
                    Zero outstanding receivables! All active invoices in the reporting scope are settled.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Recent Invoices Table (Directory Overview) ── */}
      <div id="recent-invoices-section" className="billing-section-panel">
        <div className="billing-section-header">
          <div className="billing-section-header-left">
            <h3>
              <FileText size={16} /> Recent Hospital Invoices Directory
            </h3>
            <p>Database-driven registry of generated patient invoices across departments.</p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.6rem', top: '0.6rem', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search invoice, patient..."
                className="billing-input"
                style={{ paddingLeft: '1.8rem', width: '200px' }}
                value={invoiceSearch}
                onChange={(e) => {
                  setInvoiceSearch(e.target.value);
                  setInvoicePage(1);
                }}
              />
            </div>

            <select
              className="billing-select"
              value={invoiceTypeFilter}
              onChange={(e) => {
                setInvoiceTypeFilter(e.target.value);
                setInvoicePage(1);
              }}
            >
              <option value="all">All Types</option>
              <option value="OPD">OPD</option>
              <option value="IPD">IPD</option>
              <option value="Pharmacy">Pharmacy</option>
              <option value="Radiology">Radiology</option>
            </select>

            <select
              className="billing-select"
              value={invoiceStatusFilter}
              onChange={(e) => {
                setInvoiceStatusFilter(e.target.value);
                setInvoicePage(1);
              }}
            >
              <option value="all">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="billing-table-responsive">
          <table className="billing-table">
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Patient Name</th>
                <th>Patient ID</th>
                <th>Type</th>
                <th>Date</th>
                <th>Total</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Invoice Status</th>
                <th>Payment Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {invoicesData.invoices && invoicesData.invoices.length > 0 ? (
                invoicesData.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <strong>{inv.invoiceNumber}</strong>
                    </td>
                    <td>{inv.patientName}</td>
                    <td>
                      <code>{inv.patientId}</code>
                    </td>
                    <td>
                      <span className="billing-badge" style={{ background: '#f8fafc', color: '#475569' }}>
                        {inv.billingType}
                      </span>
                    </td>
                    <td>{new Date(inv.billDate).toLocaleDateString()}</td>
                    <td>{currencySymbol}{inv.totalAmount.toLocaleString()}</td>
                    <td style={{ color: '#16a34a' }}>{currencySymbol}{inv.paidAmount.toLocaleString()}</td>
                    <td>
                      <strong>{currencySymbol}{inv.outstandingBalance.toLocaleString()}</strong>
                    </td>
                    <td>
                      <span className={`billing-badge ${inv.invoiceStatus.toLowerCase().replace(/\s+/g, '_')}`}>
                        {inv.invoiceStatus}
                      </span>
                    </td>
                    <td>
                      <span className={`billing-badge ${inv.paymentStatus.toLowerCase().replace(/\s+/g, '_')}`}>
                        {inv.paymentStatus}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="billing-btn billing-btn-outline billing-btn-sm"
                          onClick={() => handleOpenInvoiceDetail(inv.id)}
                          title="View Details"
                        >
                          <Eye size={12} /> View
                        </button>
                        {inv.outstandingBalance > 0 && inv.paymentStatus !== 'Cancelled' && (
                          <button
                            type="button"
                            className="billing-btn billing-btn-primary billing-btn-sm"
                            onClick={() => handleOpenRecordPayment(inv)}
                            title="Collect Payment"
                          >
                            <DollarSign size={12} /> Pay
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="11" style={{ textAlign: 'center', padding: '2rem 0', color: '#94a3b8' }}>
                    No invoices match your search query or filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Invoices Pagination */}
        {invoicesData.pagination && invoicesData.pagination.pages > 1 && (
          <div className="billing-pagination">
            <span>
              Showing Page {invoicesData.pagination.page} of {invoicesData.pagination.pages} ({invoicesData.pagination.total} records)
            </span>
            <div className="billing-pagination-actions">
              <button
                type="button"
                className="billing-btn billing-btn-outline billing-btn-sm"
                disabled={invoicesData.pagination.page <= 1}
                onClick={() => setInvoicePage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <button
                type="button"
                className="billing-btn billing-btn-outline billing-btn-sm"
                disabled={invoicesData.pagination.page >= invoicesData.pagination.pages}
                onClick={() => setInvoicePage((p) => p + 1)}
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Recent Financial Transactions Stream ── */}
      <div id="recent-transactions-section" className="billing-section-panel">
        <div className="billing-section-header">
          <div className="billing-section-header-left">
            <h3>
              <TrendingUp size={16} /> Recent Financial Transactions Stream
            </h3>
            <p>Chronological stream of payments received and refunds processed at cashier desks.</p>
          </div>
        </div>

        <div className="billing-table-responsive">
          <table className="billing-table">
            <thead>
              <tr>
                <th>Receipt # / Ref</th>
                <th>Transaction ID</th>
                <th>Invoice #</th>
                <th>Patient</th>
                <th>Type</th>
                <th>Method</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Cashier</th>
                <th>Date & Time</th>
              </tr>
            </thead>
            <tbody>
              {dashboardData?.recentTransactions && dashboardData.recentTransactions.length > 0 ? (
                dashboardData.recentTransactions.map((tx) => (
                  <tr key={tx.id || tx.transactionId}>
                    <td>
                      <strong>{tx.receiptNumber}</strong>
                    </td>
                    <td>
                      <code>{tx.transactionId}</code>
                    </td>
                    <td>
                      <span
                        style={{ color: '#0891b2', cursor: 'pointer', fontWeight: 600 }}
                        onClick={() => handleOpenInvoiceDetail(tx.invoiceId)}
                      >
                        {tx.invoiceNumber}
                      </span>
                    </td>
                    <td>{tx.patientName}</td>
                    <td>
                      <span
                        className="billing-badge"
                        style={{
                          background: tx.type === 'Payment' ? '#dcfce7' : '#fee2e2',
                          color: tx.type === 'Payment' ? '#15803d' : '#b91c1c',
                        }}
                      >
                        {tx.type === 'Payment' ? <ArrowDownLeft size={10} /> : <ArrowUpRight size={10} />}
                        {tx.type}
                      </span>
                    </td>
                    <td>{tx.paymentMethod}</td>
                    <td>
                      <strong style={{ color: tx.type === 'Payment' ? '#15803d' : '#b91c1c' }}>
                        {currencySymbol}{tx.amount.toLocaleString()}
                      </strong>
                    </td>
                    <td>
                      <span className={`billing-badge ${tx.status.toLowerCase()}`}>
                        {tx.status}
                      </span>
                    </td>
                    <td>{tx.recordedBy}</td>
                    <td>{new Date(tx.paidAt || tx.timestamp).toLocaleString()}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="10" style={{ textAlign: 'center', padding: '2rem 0', color: '#94a3b8' }}>
                    No payment or refund transactions logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── MODAL: Record Payment ── */}
      {paymentModal.open && paymentModal.invoice && (
        <div className="billing-modal-overlay" onClick={() => setPaymentModal((p) => ({ ...p, open: false }))}>
          <div className="billing-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="billing-modal-header">
              <h4>
                <DollarSign size={18} style={{ color: '#16a34a' }} /> Collect Cashier Payment
              </h4>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                onClick={() => setPaymentModal((p) => ({ ...p, open: false }))}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitPayment}>
              <div className="billing-modal-body">
                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.8125rem' }}>
                  <div><strong>Invoice:</strong> {paymentModal.invoice.invoiceNumber}</div>
                  <div><strong>Patient:</strong> {paymentModal.invoice.patientName} ({paymentModal.invoice.patientId})</div>
                  <div><strong>Outstanding Balance:</strong> <span style={{ color: '#b45309', fontWeight: 700 }}>{currencySymbol}{paymentModal.invoice.outstandingBalance || paymentModal.invoice.pendingAmount}</span></div>
                </div>

                <div className="billing-field-group">
                  <label className="billing-field-label">Payment Amount ({currencySymbol}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={paymentModal.invoice.outstandingBalance || paymentModal.invoice.pendingAmount}
                    required
                    className="billing-input"
                    value={paymentModal.amount}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, amount: e.target.value }))}
                  />
                </div>

                <div className="billing-field-group">
                  <label className="billing-field-label">Payment Method *</label>
                  <select
                    className="billing-select"
                    value={paymentModal.method}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, method: e.target.value }))}
                  >
                    <option value="Cash">Cash at Desk</option>
                    <option value="Card">Credit / Debit Card</option>
                    <option value="UPI / QR">UPI / QR Digital</option>
                    <option value="Online">Online Banking</option>
                    <option value="Cheque">Bank Cheque</option>
                  </select>
                </div>

                <div className="billing-field-group">
                  <label className="billing-field-label">Transaction / POS Reference</label>
                  <input
                    type="text"
                    placeholder="e.g. POS-98472 or Bank Txn ID"
                    className="billing-input"
                    value={paymentModal.reference}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, reference: e.target.value }))}
                  />
                </div>

                <div className="billing-field-group">
                  <label className="billing-field-label">Cashier Remarks</label>
                  <input
                    type="text"
                    placeholder="Optional notes"
                    className="billing-input"
                    value={paymentModal.notes}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="billing-modal-footer">
                <button
                  type="button"
                  className="billing-btn billing-btn-outline"
                  onClick={() => setPaymentModal((p) => ({ ...p, open: false }))}
                  disabled={paymentModal.loading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="billing-btn billing-btn-success"
                  disabled={paymentModal.loading}
                >
                  {paymentModal.loading ? 'Recording...' : `Confirm & Issue Receipt`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: Process Refund ── */}
      {refundModal.open && refundModal.invoice && (
        <div className="billing-modal-overlay" onClick={() => setRefundModal((p) => ({ ...p, open: false }))}>
          <div className="billing-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="billing-modal-header">
              <h4>
                <RotateCcw size={18} style={{ color: '#dc2626' }} /> Process Refund
              </h4>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                onClick={() => setRefundModal((p) => ({ ...p, open: false }))}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitRefund}>
              <div className="billing-modal-body">
                <div style={{ background: '#fef2f2', padding: '0.75rem', borderRadius: '8px', border: '1px solid #fecaca', fontSize: '0.8125rem', color: '#991b1b' }}>
                  <div><strong>Invoice:</strong> {refundModal.invoice.invoiceNumber}</div>
                  <div><strong>Total Paid to Date:</strong> {currencySymbol}{refundModal.invoice.paidAmount}</div>
                  <div><strong>Max Refundable:</strong> {currencySymbol}{Math.max(0, (refundModal.invoice.paidAmount || 0) - (refundModal.invoice.refundAmount || 0))}</div>
                </div>

                <div className="billing-field-group">
                  <label className="billing-field-label">Refund Amount ({currencySymbol}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={Math.max(0, (refundModal.invoice.paidAmount || 0) - (refundModal.invoice.refundAmount || 0))}
                    required
                    className="billing-input"
                    value={refundModal.amount}
                    onChange={(e) => setRefundModal((p) => ({ ...p, amount: e.target.value }))}
                  />
                </div>

                <div className="billing-field-group">
                  <label className="billing-field-label">Refund Reason (Mandatory Audit) *</label>
                  <textarea
                    required
                    rows="2"
                    placeholder="Specify clinical or operational reason for refund..."
                    className="billing-input"
                    value={refundModal.reason}
                    onChange={(e) => setRefundModal((p) => ({ ...p, reason: e.target.value }))}
                  />
                </div>

                <div className="billing-field-group">
                  <label className="billing-field-label">Payout Method *</label>
                  <select
                    className="billing-select"
                    value={refundModal.method}
                    onChange={(e) => setRefundModal((p) => ({ ...p, method: e.target.value }))}
                  >
                    <option value="Cash">Cash Payout</option>
                    <option value="Card Refund">Card Chargeback / Refund</option>
                    <option value="Bank Transfer">Direct Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div className="billing-modal-footer">
                <button
                  type="button"
                  className="billing-btn billing-btn-outline"
                  onClick={() => setRefundModal((p) => ({ ...p, open: false }))}
                  disabled={refundModal.loading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="billing-btn billing-btn-primary"
                  style={{ background: '#dc2626' }}
                  disabled={refundModal.loading}
                >
                  {refundModal.loading ? 'Processing...' : 'Approve Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: Create New Invoice ── */}
      {createModal.open && (
        <div className="billing-modal-overlay" onClick={() => setCreateModal((p) => ({ ...p, open: false }))}>
          <div className="billing-modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="billing-modal-header">
              <h4>
                <PlusCircle size={18} style={{ color: '#0891b2' }} /> Generate Patient Invoice
              </h4>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                onClick={() => setCreateModal((p) => ({ ...p, open: false }))}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitCreateInvoice}>
              <div className="billing-modal-body">
                {/* Patient Lookup */}
                <div className="billing-field-group" style={{ position: 'relative' }}>
                  <label className="billing-field-label">Select Patient *</label>
                  <input
                    type="text"
                    placeholder="Search by Patient Name, ID, or Phone..."
                    className="billing-input"
                    value={createModal.patientQuery}
                    onChange={(e) => handleSearchPatientForCreate(e.target.value)}
                  />
                  {createModal.patientResults.length > 0 && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        zIndex: 20,
                        maxHeight: '160px',
                        overflowY: 'auto',
                        boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
                      }}
                    >
                      {createModal.patientResults.map((pat) => (
                        <div
                          key={pat._id || pat.id}
                          style={{ padding: '0.5rem 0.75rem', cursor: 'pointer', borderBottom: '1px solid #f1f5f9', fontSize: '0.8125rem' }}
                          onClick={() => handleSelectPatientForCreate(pat)}
                        >
                          <strong>{pat.fullName}</strong> • <code>{pat.patientId}</code> • {pat.phone}
                        </div>
                      ))}
                    </div>
                  )}
                  {createModal.selectedPatient && (
                    <small style={{ color: '#16a34a', fontWeight: 600 }}>
                      Selected: {createModal.selectedPatient.fullName} ({createModal.selectedPatient.patientId})
                    </small>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="billing-field-group">
                    <label className="billing-field-label">Billing Encounter Type</label>
                    <select
                      className="billing-select"
                      value={createModal.billingType}
                      onChange={(e) => setCreateModal((p) => ({ ...p, billingType: e.target.value }))}
                    >
                      <option value="OPD">OPD (Outpatient)</option>
                      <option value="IPD">IPD (Inpatient)</option>
                      <option value="Pharmacy">Pharmacy</option>
                      <option value="Radiology">Radiology</option>
                      <option value="Laboratory">Laboratory</option>
                      <option value="General">General Hospital</option>
                    </select>
                  </div>

                  <div className="billing-field-group">
                    <label className="billing-field-label">Department</label>
                    <input
                      type="text"
                      className="billing-input"
                      value={createModal.departmentName}
                      onChange={(e) => setCreateModal((p) => ({ ...p, departmentName: e.target.value }))}
                    />
                  </div>
                </div>

                {/* Billable Items Builder */}
                <div className="billing-field-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <label className="billing-field-label">Billable Items ({createModal.items.length})</label>
                    <button
                      type="button"
                      className="billing-btn billing-btn-outline billing-btn-sm"
                      onClick={handleAddItemToCreate}
                    >
                      + Add Item
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '180px', overflowY: 'auto' }}>
                    {createModal.items.map((it, idx) => (
                      <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr auto', gap: '0.35rem', alignItems: 'center' }}>
                        <input
                          type="text"
                          placeholder="Description"
                          className="billing-input"
                          value={it.description}
                          onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                        />
                        <select
                          className="billing-select"
                          value={it.category}
                          onChange={(e) => handleItemChange(idx, 'category', e.target.value)}
                        >
                          <option value="Consultation">Consultation</option>
                          <option value="Laboratory">Lab</option>
                          <option value="Radiology">Imaging</option>
                          <option value="Pharmacy">Pharmacy</option>
                          <option value="Bed Charge">Bed/Room</option>
                          <option value="Procedure">Procedure</option>
                          <option value="Other">Other</option>
                        </select>
                        <input
                          type="number"
                          min="1"
                          placeholder="Qty"
                          className="billing-input"
                          value={it.quantity}
                          onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Price"
                          className="billing-input"
                          value={it.unitPrice}
                          onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                        />
                        <button
                          type="button"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626' }}
                          onClick={() => handleRemoveItem(idx)}
                          disabled={createModal.items.length <= 1}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="billing-field-group">
                    <label className="billing-field-label">Discount Concession ({currencySymbol})</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="billing-input"
                      value={createModal.discount}
                      onChange={(e) => setCreateModal((p) => ({ ...p, discount: e.target.value }))}
                    />
                  </div>
                  <div className="billing-field-group">
                    <label className="billing-field-label">Tax / GST ({currencySymbol})</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="billing-input"
                      value={createModal.tax}
                      onChange={(e) => setCreateModal((p) => ({ ...p, tax: e.target.value }))}
                    />
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                  <span>Gross: {currencySymbol}{calculateCreateTotals.subtotal}</span>
                  <span>Disc: -{currencySymbol}{calculateCreateTotals.disc}</span>
                  <span>Tax: +{currencySymbol}{calculateCreateTotals.tax}</span>
                  <strong>Net Payable: {currencySymbol}{calculateCreateTotals.net}</strong>
                </div>
              </div>

              <div className="billing-modal-footer">
                <button
                  type="button"
                  className="billing-btn billing-btn-outline"
                  onClick={() => setCreateModal((p) => ({ ...p, open: false }))}
                  disabled={createModal.loading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="billing-btn billing-btn-primary"
                  disabled={createModal.loading || !createModal.selectedPatient}
                >
                  {createModal.loading ? 'Generating...' : 'Create & Issue Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: Invoice Details & Printable View ── */}
      {detailModal.open && (
        <div className="billing-modal-overlay" onClick={() => setDetailModal({ open: false, invoice: null, loading: false })}>
          <div className="billing-modal-card" style={{ maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
            <div className="billing-modal-header">
              <h4>
                <FileText size={18} style={{ color: '#0891b2' }} /> Invoice #{detailModal.invoice?.invoiceNumber || '...'}
              </h4>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                onClick={() => setDetailModal({ open: false, invoice: null, loading: false })}
              >
                <X size={18} />
              </button>
            </div>

            <div className="billing-modal-body">
              {detailModal.loading ? (
                <div style={{ textAlign: 'center', padding: '2rem 0', color: '#64748b' }}>
                  <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem auto' }} />
                  <p>Loading invoice records from MongoDB...</p>
                </div>
              ) : detailModal.invoice ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.8125rem' }}>
                    <div><strong>Patient:</strong> {detailModal.invoice.patientName}</div>
                    <div><strong>Patient MRN:</strong> {detailModal.invoice.patientId}</div>
                    <div><strong>Date:</strong> {new Date(detailModal.invoice.billDate).toLocaleDateString()}</div>
                    <div><strong>Due Date:</strong> {new Date(detailModal.invoice.dueDate).toLocaleDateString()}</div>
                    <div><strong>Status:</strong> <span className={`billing-badge ${detailModal.invoice.paymentStatus.toLowerCase().replace(/\s+/g, '_')}`}>{detailModal.invoice.paymentStatus}</span></div>
                    <div><strong>Encounter:</strong> {detailModal.invoice.billingType}</div>
                  </div>

                  <div>
                    <h5 style={{ margin: '0.75rem 0 0.5rem 0', fontSize: '0.875rem' }}>Itemized Services</h5>
                    <table className="billing-table">
                      <thead>
                        <tr>
                          <th>Description</th>
                          <th>Category</th>
                          <th>Qty</th>
                          <th>Price</th>
                          <th>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailModal.invoice.items?.map((it, idx) => (
                          <tr key={idx}>
                            <td>{it.description}</td>
                            <td>{it.category}</td>
                            <td>{it.quantity}</td>
                            <td>{currencySymbol}{it.unitPrice}</td>
                            <td><strong>{currencySymbol}{it.total}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ textAlign: 'right', fontSize: '0.8125rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <div>Subtotal: {currencySymbol}{detailModal.invoice.totalAmount}</div>
                    {detailModal.invoice.discount > 0 && <div style={{ color: '#16a34a' }}>Discount: -{currencySymbol}{detailModal.invoice.discount}</div>}
                    {detailModal.invoice.tax > 0 && <div>Tax: +{currencySymbol}{detailModal.invoice.tax}</div>}
                    <div style={{ fontSize: '1rem', fontWeight: 700 }}>Total Net: {currencySymbol}{detailModal.invoice.netAmount}</div>
                    <div style={{ color: '#16a34a' }}>Paid to Date: {currencySymbol}{detailModal.invoice.paidAmount}</div>
                    <div style={{ color: '#b45309', fontWeight: 700 }}>Balance Remaining: {currencySymbol}{detailModal.invoice.outstandingBalance}</div>
                  </div>

                  {detailModal.invoice.paymentHistory?.length > 0 && (
                    <div>
                      <h5 style={{ margin: '0.75rem 0 0.5rem 0', fontSize: '0.875rem' }}>Payment Transactions</h5>
                      <table className="billing-table">
                        <thead>
                          <tr>
                            <th>Receipt #</th>
                            <th>Method</th>
                            <th>Amount</th>
                            <th>Date</th>
                            <th>Cashier</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detailModal.invoice.paymentHistory.map((p, idx) => (
                            <tr key={idx}>
                              <td><strong>{p.receiptNumber}</strong></td>
                              <td>{p.paymentMethod}</td>
                              <td style={{ color: '#16a34a' }}>{currencySymbol}{p.amount}</td>
                              <td>{new Date(p.paidAt).toLocaleDateString()}</td>
                              <td>{p.recordedBy}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : null}
            </div>

            <div className="billing-modal-footer">
              <button
                type="button"
                className="billing-btn billing-btn-outline"
                onClick={() => window.print()}
              >
                <Printer size={14} /> Print Receipt / Invoice
              </button>
              <button
                type="button"
                className="billing-btn billing-btn-primary"
                onClick={() => setDetailModal({ open: false, invoice: null, loading: false })}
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
