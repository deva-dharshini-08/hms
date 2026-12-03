/**
 * HMS Billing & Cashier – Receive Payment Master Portal
 *
 * Full-stack database-backed payment collection module providing:
 * 1. 6 Top Summary KPI Cards (Payments Received Today, Total Transactions, Pending Invoices,
 *    Outstanding Balance, Partially Paid Invoices, Failed Transactions)
 * 2. Search & Select Invoice / Patient (Invoice #, Patient ID, Patient Name, Phone, Visit ID, Admission ID)
 * 3. Invoice Financial Summary (Subtotal, Discounts, Taxes, Net Amount, Previously Paid, Remaining Balance)
 * 4. Multi-Method Payment Form with Dynamic Fields (Cash, UPI, Debit Card, Credit Card, Bank Transfer, Online)
 * 5. Partial & Full Payment Collection with Overpayment Prevention Guardrail
 * 6. Sequential Official Receipt Generation (RCPT-YYMM-XXXXXX)
 * 7. Payment Confirmation & Success Panel with Printable Receipt & Digital Binary PDF Download
 * 8. Outstanding Invoices Quick Worklist
 * 9. Recent Payment Transactions Ledger with Multi-Criteria Filters & Pagination
 * 10. Audit Logging & Real-time Integration with Bills Collection
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  TrendingUp,
  Clock,
  AlertCircle,
  AlertTriangle,
  DollarSign,
  Search,
  RefreshCw,
  Printer,
  Download,
  Eye,
  X,
  CreditCard,
  Building,
  Smartphone,
  Banknote,
  Receipt,
  ArrowRight,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { billingService } from '../../../services/billing.service';
import { unwrapData } from '../../../utils/apiResponse';
import './ReceivePaymentTab.css';

export default function ReceivePaymentTab({ user, onNavigateTab }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const preselectedInvoiceId = searchParams.get('invoiceId') || searchParams.get('invoiceNumber') || '';

  // ─── Global Filters & Controls ────────────────────────────────────
  const [branch, setBranch] = useState('all');
  const [dateRange, setDateRange] = useState('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error' | 'info', text: '' }

  // ─── 6 Top Summary KPIs ───────────────────────────────────────────
  const [summary, setSummary] = useState({
    paymentsReceivedToday: { amount: 0, count: 0, periodAmount: 0, periodCount: 0 },
    totalTransactionsToday: { amount: 0, count: 0, paymentsCount: 0, refundsCount: 0 },
    pendingPayments: { count: 0, amount: 0 },
    outstandingBalance: { count: 0, amount: 0 },
    partiallyPaidInvoices: { count: 0, amount: 0, balance: 0 },
    failedTransactions: { count: 0, amount: 0 },
  });

  // ─── Invoice Search & Selection State ─────────────────────────────
  const [invoiceSearchQuery, setInvoiceSearchQuery] = useState('');
  const [encounterFilter, setEncounterFilter] = useState('all');
  const [isSearchingInvoices, setIsSearchingInvoices] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  // ─── Outstanding Worklist (Right Panel) ───────────────────────────
  const [outstandingInvoices, setOutstandingInvoices] = useState([]);
  const [outstandingLoading, setOutstandingLoading] = useState(false);

  // ─── Payment Form State ───────────────────────────────────────────
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentMethod: 'Cash',
    tenderAmount: '',
    changeReturned: 0,
    referenceNumber: '',
    upiProvider: 'GPay',
    cardNetwork: 'Visa',
    cardLast4: '',
    posTerminalId: 'POS-TERM-01',
    bankName: 'State Bank of India',
    bankTransferDate: new Date().toISOString().split('T')[0],
    counter: 'Counter 1 - Central Billing Desk',
    notes: '',
    submitting: false,
  });

  // ─── Recent Transactions Stream State ─────────────────────────────
  const [txSearch, setTxSearch] = useState('');
  const [txMethodFilter, setTxMethodFilter] = useState('all');
  const [txTypeFilter, setTxTypeFilter] = useState('all');
  const [txDateRange, setTxDateRange] = useState('today');
  const [txPage, setTxPage] = useState(1);
  const [txLoading, setTxLoading] = useState(false);
  const [transactionsData, setTransactionsData] = useState({
    transactions: [],
    pagination: { total: 0, pages: 1, page: 1, limit: 10 },
    summary: { totalCount: 0, totalVolume: 0, totalPayments: 0, totalRefunds: 0 },
  });

  // ─── Modals State ─────────────────────────────────────────────────
  const [successModal, setSuccessModal] = useState({
    open: false,
    receipt: null,
    invoice: null,
  });

  const [receiptModal, setReceiptModal] = useState({
    open: false,
    receipt: null,
    invoice: null,
  });

  const [detailModal, setDetailModal] = useState({
    open: false,
    transaction: null,
  });

  // ─── Fetch KPI Metrics ────────────────────────────────────────────
  const fetchSummaryMetrics = useCallback(async () => {
    setLoading(true);

    try {
      const params = {
        branch,
        dateRange,
        startDate: dateRange === 'custom' ? startDate : undefined,
        endDate: dateRange === 'custom' ? endDate : undefined,
      };

      const res = await billingService.getPaymentsSummary(params);
      const rawSum = unwrapData(res, {});
      const data = rawSum?.summary || rawSum || {};
      setSummary({
        paymentsReceivedToday: data.paymentsReceivedToday || { amount: 0, count: 0, periodAmount: 0, periodCount: 0 },
        totalTransactionsToday: data.totalTransactionsToday || { amount: 0, count: 0, paymentsCount: 0, refundsCount: 0 },
        pendingPayments: data.pendingPayments || { count: 0, amount: 0 },
        outstandingBalance: data.outstandingBalance || { count: 0, amount: 0 },
        partiallyPaidInvoices: data.partiallyPaidInvoices || { count: 0, amount: 0, balance: 0 },
        failedTransactions: data.failedTransactions || { count: 0, amount: 0 },
      });
    } catch (err) {
      console.error('Failed to load payments summary:', err);
      setFeedback({ type: 'error', text: 'Failed to retrieve payments summary cards.' });
    } finally {
      setLoading(false);
    }
  }, [branch, dateRange, startDate, endDate]);

  // ─── Fetch Outstanding Worklist ───────────────────────────────────
  const fetchOutstandingWorklist = useCallback(async () => {
    setOutstandingLoading(true);
    try {
      const res = await billingService.getInvoices({
        paymentStatus: 'Unpaid',
        cardFilter: 'pending',
        branch,
        limit: 8,
        sortBy: 'dueDate',
        order: 'asc',
      });
      const outData = unwrapData(res, {});
      setOutstandingInvoices(outData?.invoices || (Array.isArray(outData) ? outData : []));
    } catch (err) {
      console.error('Failed to load outstanding worklist:', err);
    } finally {
      setOutstandingLoading(false);
    }
  }, [branch]);

  // ─── Fetch Recent Transactions Stream ─────────────────────────────
  const fetchTransactions = useCallback(async () => {
    setTxLoading(true);
    try {
      const params = {
        search: txSearch,
        paymentMethod: txMethodFilter,
        type: txTypeFilter,
        dateRange: txDateRange,
        branch,
        page: txPage,
        limit: 10,
      };
      const res = await billingService.getTransactions(params);
      const data = unwrapData(res, {});
      setTransactionsData({
        transactions: data.transactions || [],
        pagination: data.pagination || { total: 0, pages: 1, page: 1, limit: 10 },
        summary: data.summary || { totalCount: 0, totalVolume: 0, totalPayments: 0, totalRefunds: 0 },
      });
    } catch (err) {
      console.error('Failed to load transactions stream:', err);
    } finally {
      setTxLoading(false);
    }
  }, [txSearch, txMethodFilter, txTypeFilter, txDateRange, branch, txPage]);

  // Initial load & dependency triggers
  useEffect(() => {
    fetchSummaryMetrics();
    fetchOutstandingWorklist();
  }, [fetchSummaryMetrics, fetchOutstandingWorklist]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  // ─── Select Invoice for Payment ───────────────────────────────────
  const handleSelectInvoice = useCallback((invoice) => {
    const bal = Number(invoice.outstandingBalance !== undefined ? invoice.outstandingBalance : invoice.balance || 0);

    setSelectedInvoice(invoice);
    setPaymentForm((prev) => ({
      ...prev,
      amount: bal > 0 ? String(bal) : '',
      tenderAmount: bal > 0 ? String(bal) : '',
      changeReturned: 0,
      referenceNumber: '',
      notes: '',
    }));
    setFeedback({
      type: 'info',
      text: `Loaded Invoice ${invoice.invoiceNumber}. Outstanding balance: $${bal.toFixed(2)}`,
    });
  }, []);

  const handleClearSelection = () => {
    setSelectedInvoice(null);
    setPaymentForm((prev) => ({
      ...prev,
      amount: '',
      tenderAmount: '',
      changeReturned: 0,
      referenceNumber: '',
      notes: '',
    }));
    // Clear URL param if present
    if (preselectedInvoiceId) {
      setSearchParams({ tab: 'payments' });
    }
  };

  // ─── Preselected Invoice by Query Param ───────────────────────────
  useEffect(() => {
    if (preselectedInvoiceId && !selectedInvoice) {
      (async () => {
        try {
          const res = await billingService.getInvoiceById(preselectedInvoiceId);
          const inv = unwrapData(res, null);
          if (inv) {
            handleSelectInvoice(inv);
          }
        } catch (err) {
          console.error('Failed to load preselected invoice:', err);
        }
      })();
    }
  }, [preselectedInvoiceId, selectedInvoice, handleSelectInvoice]);

  // ─── Search Invoices ──────────────────────────────────────────────
  const handleSearchInvoices = async (e) => {
    if (e) e.preventDefault();
    if (!invoiceSearchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearchingInvoices(true);
    try {
      const params = {
        search: invoiceSearchQuery.trim(),
        billingType: encounterFilter !== 'all' ? encounterFilter : undefined,
        branch,
        limit: 10,
      };
      const res = await billingService.getInvoices(params);
      const searchData = unwrapData(res, {});
      setSearchResults(searchData?.invoices || []);
    } catch (err) {
      console.error('Error searching invoices:', err);
      setFeedback({ type: 'error', text: 'Error searching invoices database.' });
    } finally {
      setIsSearchingInvoices(false);
    }
  };

  // ─── Real-time Cash Change Calculation ────────────────────────────
  const handleAmountChange = (val) => {
    const amtNum = parseFloat(val) || 0;
    const tenderNum = parseFloat(paymentForm.tenderAmount) || 0;
    const change = Math.max(0, tenderNum - amtNum);

    setPaymentForm((prev) => ({
      ...prev,
      amount: val,
      changeReturned: Math.round(change * 100) / 100,
    }));
  };

  const handleTenderChange = (val) => {
    const tenderNum = parseFloat(val) || 0;
    const amtNum = parseFloat(paymentForm.amount) || 0;
    const change = Math.max(0, tenderNum - amtNum);

    setPaymentForm((prev) => ({
      ...prev,
      tenderAmount: val,
      changeReturned: Math.round(change * 100) / 100,
    }));
  };

  // ─── Payment Submission ───────────────────────────────────────────
  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!selectedInvoice) {
      setFeedback({ type: 'error', text: 'Please search and select an eligible invoice first.' });
      return;
    }

    const payAmount = parseFloat(paymentForm.amount);
    const balance = Number(selectedInvoice.outstandingBalance !== undefined ? selectedInvoice.outstandingBalance : selectedInvoice.balance || 0);

    if (isNaN(payAmount) || payAmount <= 0) {
      setFeedback({ type: 'error', text: 'Payment amount must be greater than zero.' });
      return;
    }

    if (payAmount > balance) {
      setFeedback({
        type: 'error',
        text: `Payment amount ($${payAmount.toFixed(2)}) exceeds outstanding balance ($${balance.toFixed(2)}). Overpayment is prohibited.`,
      });
      return;
    }

    // Dynamic field validations
    if (['Credit Card', 'Debit Card'].includes(paymentForm.paymentMethod) && paymentForm.cardLast4 && paymentForm.cardLast4.length !== 4) {
      setFeedback({ type: 'error', text: 'Card Last 4 digits must be exactly 4 numbers.' });
      return;
    }

    setPaymentForm((prev) => ({ ...prev, submitting: true }));
    setFeedback(null);

    try {
      const payload = {
        amount: payAmount,
        paymentMethod: paymentForm.paymentMethod,
        reference: paymentForm.referenceNumber,
        referenceNumber: paymentForm.referenceNumber,
        notes: paymentForm.notes,
        tenderAmount: paymentForm.paymentMethod === 'Cash' ? parseFloat(paymentForm.tenderAmount) || payAmount : 0,
        changeReturned: paymentForm.paymentMethod === 'Cash' ? paymentForm.changeReturned : 0,
        upiProvider: paymentForm.paymentMethod === 'UPI' ? paymentForm.upiProvider : undefined,
        cardNetwork: ['Credit Card', 'Debit Card'].includes(paymentForm.paymentMethod) ? paymentForm.cardNetwork : undefined,
        cardLast4: ['Credit Card', 'Debit Card'].includes(paymentForm.paymentMethod) ? paymentForm.cardLast4 : undefined,
        posTerminalId: ['Credit Card', 'Debit Card'].includes(paymentForm.paymentMethod) ? paymentForm.posTerminalId : undefined,
        bankName: paymentForm.paymentMethod === 'Bank Transfer' ? paymentForm.bankName : undefined,
        bankTransferDate: paymentForm.paymentMethod === 'Bank Transfer' ? paymentForm.bankTransferDate : undefined,
        cashier: user?.name || user?.username || undefined,
        counter: paymentForm.counter,
      };

      const res = await billingService.collectPayment(selectedInvoice.id || selectedInvoice._id, payload);
      const resData = unwrapData(res, {});

      const receipt = resData.receipt || resData.payment || {
        receiptNumber: resData.receiptNumber,
        transactionId: resData.transactionId,
        amount: payAmount,
        paymentMethod: paymentForm.paymentMethod,
        paidAt: new Date().toISOString(),
        remainingBalance: resData.remainingDue !== undefined ? resData.remainingDue : resData.balance,
      };

      const updatedInvoice = resData.invoice || resData.bill || selectedInvoice;

      // Show Confirmation / Success Screen
      setSuccessModal({
        open: true,
        receipt,
        invoice: updatedInvoice,
      });

      setFeedback({
        type: 'success',
        text: `Successfully collected $${payAmount.toFixed(2)} for Invoice ${selectedInvoice.invoiceNumber}. Receipt generated: ${receipt.receiptNumber}`,
      });

      // Refresh Dashboard & Transactions in background
      fetchSummaryMetrics(true);
      fetchOutstandingWorklist();
      fetchTransactions();

      // Clear or update selected invoice
      const newBal = Number(resData.remainingDue !== undefined ? resData.remainingDue : resData.balance || 0);
      if (newBal <= 0) {
        setSelectedInvoice(null);
      } else {
        setSelectedInvoice({
          ...selectedInvoice,
          ...updatedInvoice,
          outstandingBalance: newBal,
          balance: newBal,
          paidAmount: (Number(selectedInvoice.paidAmount) || 0) + payAmount,
          paymentStatus: 'Partially Paid',
        });
        setPaymentForm((prev) => ({
          ...prev,
          amount: String(newBal),
          tenderAmount: String(newBal),
          changeReturned: 0,
        }));
      }
    } catch (err) {
      console.error('Failed to collect payment:', err);
      const errMsg = err.response?.data?.message || err.message || 'Payment processing failed. Please check balance and try again.';
      setFeedback({ type: 'error', text: errMsg });
    } finally {
      setPaymentForm((prev) => ({ ...prev, submitting: false }));
    }
  };

  // ─── Download PDF Receipt ─────────────────────────────────────────
  const handleDownloadReceiptPdf = async (receiptId, invoiceId) => {
    try {
      const res = await billingService.downloadReceiptPdf(invoiceId, receiptId);
      const blobPayload = res instanceof Blob ? res : (res?.data instanceof Blob ? res.data : res?.data || res);
      const blob = new Blob([blobPayload], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Receipt-${receiptId}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error('Failed to download receipt PDF:', err);
      setFeedback({ type: 'error', text: 'Failed to download receipt PDF.' });
    }
  };

  // Remaining balance calculation helper
  const liveRemainingAfterPayment = useMemo(() => {
    if (!selectedInvoice) return 0;
    const currentBal = Number(selectedInvoice.outstandingBalance !== undefined ? selectedInvoice.outstandingBalance : selectedInvoice.balance || 0);
    const entered = parseFloat(paymentForm.amount) || 0;
    return Math.max(0, currentBal - entered);
  }, [selectedInvoice, paymentForm.amount]);

  return (
    <div className="receive-payment-container">
      {/* ─── Header ─────────────────────────────────────────────────── */}
      <div className="receive-payment-header">
        <div className="receive-payment-header__title">
          <h1>
            <Banknote size={28} color="#0891b2" />
            Receive Payment
          </h1>
          <p>Collect and record payments against valid outstanding hospital invoices with official receipt issuance.</p>
        </div>

        <div className="receive-payment-header__actions">
          {/* Branch selector */}
          <select
            className="receive-payment-select"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            aria-label="Filter by branch"
          >
            <option value="all">All Branches</option>
            <option value="MAIN-01">Main Hospital Campus</option>
            <option value="NORTH-02">North Wing Facility</option>
            <option value="EAST-03">East OPD Annex</option>
          </select>

          {/* Date range filter */}
          <select
            className="receive-payment-select"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            aria-label="Filter by date range"
          >
            <option value="today">Today's Collections</option>
            <option value="yesterday">Yesterday</option>
            <option value="last7days">Last 7 Days</option>
            <option value="last30days">Last 30 Days</option>
            <option value="thisMonth">This Month</option>
            <option value="all">All Time</option>
            <option value="custom">Custom Range...</option>
          </select>

          {dateRange === 'custom' && (
            <>
              <input
                type="date"
                className="receive-payment-select"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <input
                type="date"
                className="receive-payment-select"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </>
          )}

        </div>
      </div>

      {/* ─── Global Feedback Notification ───────────────────────────── */}
      {feedback && (
        <div className={`receive-payment-alert receive-payment-alert--${feedback.type}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {feedback.type === 'success' && <CheckCircle2 size={18} />}
            {feedback.type === 'error' && <AlertCircle size={18} />}
            {feedback.type === 'info' && <Sparkles size={18} />}
            <span>{feedback.text}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ─── 6 Top KPI Summary Cards ────────────────────────────────── */}
      <div className="receive-payment-kpi-grid">
        {/* Card 1: Payments Received Today */}
        <div className="receive-payment-kpi-card">
          <div className="receive-payment-kpi-card__icon-box" style={{ backgroundColor: '#ecfdf5', color: '#10b981' }}>
            <CheckCircle2 size={24} />
          </div>
          <div className="receive-payment-kpi-card__content">
            <div className="receive-payment-kpi-card__label">Payments Received Today</div>
            <div className="receive-payment-kpi-card__value">
              ${(summary.paymentsReceivedToday.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="receive-payment-kpi-card__sub">
              {summary.paymentsReceivedToday.count || 0} collections logged
            </div>
          </div>
        </div>

        {/* Card 2: Total Transactions Today */}
        <div className="receive-payment-kpi-card">
          <div className="receive-payment-kpi-card__icon-box" style={{ backgroundColor: '#ecfeff', color: '#0891b2' }}>
            <TrendingUp size={24} />
          </div>
          <div className="receive-payment-kpi-card__content">
            <div className="receive-payment-kpi-card__label">Total Transactions Today</div>
            <div className="receive-payment-kpi-card__value">
              {summary.totalTransactionsToday.count || 0}
            </div>
            <div className="receive-payment-kpi-card__sub">
              ${(summary.totalTransactionsToday.amount || 0).toFixed(2)} Vol (P: {summary.totalTransactionsToday.paymentsCount}, R: {summary.totalTransactionsToday.refundsCount})
            </div>
          </div>
        </div>

        {/* Card 3: Pending Payments */}
        <div className="receive-payment-kpi-card">
          <div className="receive-payment-kpi-card__icon-box" style={{ backgroundColor: '#fffbeb', color: '#f59e0b' }}>
            <Clock size={24} />
          </div>
          <div className="receive-payment-kpi-card__content">
            <div className="receive-payment-kpi-card__label">Pending Payments</div>
            <div className="receive-payment-kpi-card__value">
              {summary.pendingPayments.count || 0} Invoices
            </div>
            <div className="receive-payment-kpi-card__sub">
              ${(summary.pendingPayments.amount || 0).toFixed(2)} uncollected
            </div>
          </div>
        </div>

        {/* Card 4: Outstanding Invoice Balance */}
        <div className="receive-payment-kpi-card">
          <div className="receive-payment-kpi-card__icon-box" style={{ backgroundColor: '#fff1f2', color: '#f43f5e' }}>
            <AlertCircle size={24} />
          </div>
          <div className="receive-payment-kpi-card__content">
            <div className="receive-payment-kpi-card__label">Outstanding Balance</div>
            <div className="receive-payment-kpi-card__value" style={{ color: '#be123c' }}>
              ${(summary.outstandingBalance.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="receive-payment-kpi-card__sub">
              Across {summary.outstandingBalance.count || 0} active bills
            </div>
          </div>
        </div>

        {/* Card 5: Partially Paid Invoices */}
        <div className="receive-payment-kpi-card">
          <div className="receive-payment-kpi-card__icon-box" style={{ backgroundColor: '#f5f3ff', color: '#8b5cf6' }}>
            <DollarSign size={24} />
          </div>
          <div className="receive-payment-kpi-card__content">
            <div className="receive-payment-kpi-card__label">Partially Paid Invoices</div>
            <div className="receive-payment-kpi-card__value">
              {summary.partiallyPaidInvoices.count || 0}
            </div>
            <div className="receive-payment-kpi-card__sub">
              ${(summary.partiallyPaidInvoices.amount || 0).toFixed(2)} remaining due
            </div>
          </div>
        </div>

        {/* Card 6: Failed / Reversed Transactions */}
        <div className="receive-payment-kpi-card">
          <div className="receive-payment-kpi-card__icon-box" style={{ backgroundColor: '#f1f5f9', color: '#64748b' }}>
            <AlertTriangle size={24} />
          </div>
          <div className="receive-payment-kpi-card__content">
            <div className="receive-payment-kpi-card__label">Failed / Disputed Txns</div>
            <div className="receive-payment-kpi-card__value">
              {summary.failedTransactions.count || 0}
            </div>
            <div className="receive-payment-kpi-card__sub">
              100% reconciled balance
            </div>
          </div>
        </div>
      </div>

      {/* ─── Main Two-Column Workflow Grid ──────────────────────────── */}
      <div className="receive-payment-main-grid">
        {/* Left Column: Invoice Finder & Receive Payment Form */}
        <div>
          {/* Card 1: Find Invoice / Patient */}
          <div className="receive-payment-panel">
            <div className="receive-payment-panel__title">
              <Search size={18} color="#0891b2" />
              1. Find Outstanding Invoice or Patient
            </div>

            <form onSubmit={handleSearchInvoices} className="receive-payment-search-box">
              <Search size={16} className="receive-payment-search-box__icon" />
              <input
                type="text"
                placeholder="Search by Invoice # (INV-...), Patient ID (HMS-P-...), Name, Phone, Visit ID, Admission ID..."
                value={invoiceSearchQuery}
                onChange={(e) => setInvoiceSearchQuery(e.target.value)}
              />
            </form>

            <div className="receive-payment-filter-pills">
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', alignSelf: 'center', marginRight: '0.25rem' }}>
                Encounter:
              </span>
              {['all', 'OPD', 'IPD', 'Pharmacy', 'Laboratory', 'Radiology', 'Emergency'].map((type) => (
                <button
                  key={type}
                  type="button"
                  className={`receive-payment-pill ${encounterFilter === type ? 'receive-payment-pill--active' : ''}`}
                  onClick={() => setEncounterFilter(type)}
                >
                  {type === 'all' ? 'All Types' : type}
                </button>
              ))}
              <button
                type="button"
                className="receive-payment-btn receive-payment-btn--primary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.75rem', marginLeft: 'auto' }}
                onClick={handleSearchInvoices}
                disabled={isSearchingInvoices}
              >
                {isSearchingInvoices ? 'Searching...' : 'Search'}
              </button>
            </div>

            {/* Search Results Worklist */}
            {searchResults.length > 0 && (
              <div className="receive-payment-table-wrapper" style={{ maxHeight: '250px' }}>
                <table className="receive-payment-table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Patient</th>
                      <th>Type</th>
                      <th>Total</th>
                      <th>Paid</th>
                      <th>Balance</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {searchResults.map((inv) => {
                      const bal = Number(inv.outstandingBalance !== undefined ? inv.outstandingBalance : inv.balance || 0);
                      const isEligible = bal > 0 && inv.invoiceStatus !== 'Cancelled' && inv.invoiceStatus !== 'Draft';

                      return (
                        <tr key={inv.id || inv._id} style={{ backgroundColor: selectedInvoice?.id === inv.id ? '#f0fdfa' : 'transparent' }}>
                          <td>
                            <strong>{inv.invoiceNumber}</strong>
                          </td>
                          <td>
                            <div>{inv.patientName}</div>
                            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{inv.patientId}</div>
                          </td>
                          <td>{inv.billingType || 'OPD'}</td>
                          <td>${Number(inv.netAmount || inv.finalAmount || 0).toFixed(2)}</td>
                          <td>${Number(inv.paidAmount || 0).toFixed(2)}</td>
                          <td style={{ fontWeight: 700, color: bal > 0 ? '#be123c' : '#15803d' }}>
                            ${bal.toFixed(2)}
                          </td>
                          <td>
                            <span className={`receive-payment-badge receive-payment-badge--${bal === 0 ? 'paid' : inv.paidAmount > 0 ? 'partial' : 'unpaid'}`}>
                              {inv.paymentStatus || (bal === 0 ? 'Paid' : 'Unpaid')}
                            </span>
                          </td>
                          <td>
                            {isEligible ? (
                              <button
                                type="button"
                                className="receive-payment-btn receive-payment-btn--primary"
                                style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
                                onClick={() => handleSelectInvoice(inv)}
                              >
                                Select
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                                {bal === 0 ? 'Fully Settled' : 'Not Eligible'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Card 2: Receive Payment Form */}
          <div className="receive-payment-panel">
            <div className="receive-payment-panel__title">
              <CreditCard size={18} color="#0891b2" />
              2. Invoice Details & Payment Collection Form
            </div>

            {!selectedInvoice ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748b' }}>
                <Receipt size={48} color="#94a3b8" style={{ margin: '0 auto 1rem auto', display: 'block' }} />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#334155', margin: '0 0 0.5rem 0' }}>
                  No Invoice Selected
                </h3>
                <p style={{ fontSize: '0.875rem', margin: '0 0 1rem 0' }}>
                  Search for a patient or select an outstanding invoice from the worklist to record a payment.
                </p>
              </div>
            ) : (
              <div>
                {/* Selected Invoice Banner */}
                <div className="receive-payment-selected-banner">
                  <div className="receive-payment-selected-banner__info">
                    <h4>
                      <ShieldCheck size={18} color="#0891b2" />
                      Active Invoice: {selectedInvoice.invoiceNumber}
                    </h4>
                    <p>
                      Patient: <strong>{selectedInvoice.patientName}</strong> ({selectedInvoice.patientId}) | Encounter: {selectedInvoice.billingType || 'OPD'} | Doctor: {selectedInvoice.doctorName || 'General Staff'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="receive-payment-btn receive-payment-btn--secondary"
                    style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
                    onClick={handleClearSelection}
                  >
                    Change Invoice
                  </button>
                </div>

                {/* Financial Summary */}
                <div className="receive-payment-finance-card">
                  <div className="receive-payment-finance-row">
                    <span>Invoice Subtotal:</span>
                    <span>${Number(selectedInvoice.subtotal || selectedInvoice.totalAmount || selectedInvoice.netAmount || 0).toFixed(2)}</span>
                  </div>
                  <div className="receive-payment-finance-row">
                    <span>Concession / Discount:</span>
                    <span>-${Number(selectedInvoice.discount || 0).toFixed(2)}</span>
                  </div>
                  <div className="receive-payment-finance-row">
                    <span>Applicable Tax:</span>
                    <span>+${Number(selectedInvoice.tax || 0).toFixed(2)}</span>
                  </div>
                  <div className="receive-payment-finance-row receive-payment-finance-row--total">
                    <span>Final Net Billed:</span>
                    <span>${Number(selectedInvoice.netAmount || selectedInvoice.finalAmount || 0).toFixed(2)}</span>
                  </div>
                  <div className="receive-payment-finance-row">
                    <span>Amount Previously Paid:</span>
                    <span style={{ color: '#15803d', fontWeight: 600 }}>${Number(selectedInvoice.paidAmount || 0).toFixed(2)}</span>
                  </div>
                  <div className="receive-payment-finance-row receive-payment-finance-row--balance">
                    <span>Current Outstanding Balance:</span>
                    <span>
                      ${Number(selectedInvoice.outstandingBalance !== undefined ? selectedInvoice.outstandingBalance : selectedInvoice.balance || 0).toFixed(2)}
                    </span>
                  </div>
                  {parseFloat(paymentForm.amount) > 0 && (
                    <div className="receive-payment-finance-row receive-payment-finance-row--remaining">
                      <span>Remaining Balance After This Payment:</span>
                      <span>${liveRemainingAfterPayment.toFixed(2)}</span>
                    </div>
                  )}
                </div>

                {/* Payment Entry Form */}
                <form onSubmit={handleSubmitPayment}>
                  {/* Payment Method Selector */}
                  <div style={{ marginBottom: '0.75rem' }}>
                    <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '0.5rem' }}>
                      Select Payment Method *
                    </label>
                    <div className="receive-payment-method-selector">
                      {[
                        { id: 'Cash', label: 'Cash', icon: Banknote },
                        { id: 'UPI', label: 'UPI / QR', icon: Smartphone },
                        { id: 'Debit Card', label: 'Debit Card', icon: CreditCard },
                        { id: 'Credit Card', label: 'Credit Card', icon: CreditCard },
                        { id: 'Bank Transfer', label: 'Bank / NEFT', icon: Building },
                        { id: 'Online Payment', label: 'Online / Gateway', icon: Sparkles },
                      ].map((m) => {
                        const Icon = m.icon;
                        const active = paymentForm.paymentMethod === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={`receive-payment-method-btn ${active ? 'receive-payment-method-btn--active' : ''}`}
                            onClick={() => setPaymentForm((prev) => ({ ...prev, paymentMethod: m.id }))}
                          >
                            <Icon size={18} />
                            <span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Payment Amount & Shortcuts */}
                  <div className="receive-payment-form-grid">
                    <div className="receive-payment-form-group">
                      <label htmlFor="pay-amount">
                        Payment Amount to Collect ($) *
                      </label>
                      <input
                        id="pay-amount"
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={Number(selectedInvoice.outstandingBalance !== undefined ? selectedInvoice.outstandingBalance : selectedInvoice.balance || 0)}
                        placeholder="0.00"
                        value={paymentForm.amount}
                        onChange={(e) => handleAmountChange(e.target.value)}
                        required
                      />
                      <div className="receive-payment-quick-fills">
                        <button
                          type="button"
                          className="receive-payment-quick-btn"
                          onClick={() => {
                            const b = Number(selectedInvoice.outstandingBalance !== undefined ? selectedInvoice.outstandingBalance : selectedInvoice.balance || 0);
                            handleAmountChange(String(b));
                          }}
                        >
                          Full Balance (${Number(selectedInvoice.outstandingBalance !== undefined ? selectedInvoice.outstandingBalance : selectedInvoice.balance || 0).toFixed(2)})
                        </button>
                        <button
                          type="button"
                          className="receive-payment-quick-btn"
                          onClick={() => {
                            const b = Number(selectedInvoice.outstandingBalance !== undefined ? selectedInvoice.outstandingBalance : selectedInvoice.balance || 0);
                            handleAmountChange(String((b / 2).toFixed(2)));
                          }}
                        >
                          50%
                        </button>
                        <button
                          type="button"
                          className="receive-payment-quick-btn"
                          onClick={() => handleAmountChange('')}
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="receive-payment-form-group">
                      <label htmlFor="pay-counter">Cashier Counter / Station ({user?.name || user?.username || 'Cashier Desk'})</label>
                      <select
                        id="pay-counter"
                        value={paymentForm.counter}
                        onChange={(e) => setPaymentForm((prev) => ({ ...prev, counter: e.target.value }))}
                      >
                        <option value="Counter 1 - Central Billing Desk">Counter 1 - Central Billing Desk</option>
                        <option value="Counter 2 - OPD FastTrack Cashier">Counter 2 - OPD FastTrack Cashier</option>
                        <option value="Counter 3 - IPD Admissions Desk">Counter 3 - IPD Admissions Desk</option>
                        <option value="Counter 4 - Emergency Triage Cashier">Counter 4 - Emergency Triage Cashier</option>
                      </select>
                    </div>
                  </div>

                  {/* Dynamic Fields Based on Method */}
                  {paymentForm.paymentMethod === 'Cash' && (
                    <div className="receive-payment-dynamic-box">
                      <div className="receive-payment-form-group">
                        <label htmlFor="tender-amount">Patient Tendered Cash ($)</label>
                        <input
                          id="tender-amount"
                          type="number"
                          step="0.01"
                          placeholder="e.g. 100.00"
                          value={paymentForm.tenderAmount}
                          onChange={(e) => handleTenderChange(e.target.value)}
                        />
                      </div>
                      <div className="receive-payment-form-group">
                        <label>Change to Return to Patient ($)</label>
                        <input
                          type="text"
                          readOnly
                          value={`$${paymentForm.changeReturned.toFixed(2)}`}
                          style={{ backgroundColor: '#f1f5f9', fontWeight: 700, color: paymentForm.changeReturned > 0 ? '#15803d' : '#64748b' }}
                        />
                      </div>
                    </div>
                  )}

                  {paymentForm.paymentMethod === 'UPI' && (
                    <div className="receive-payment-dynamic-box">
                      <div className="receive-payment-form-group">
                        <label htmlFor="upi-ref">UPI Transaction ID / UTR Number *</label>
                        <input
                          id="upi-ref"
                          type="text"
                          placeholder="12-digit UPI reference (e.g. 432109876543)"
                          value={paymentForm.referenceNumber}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, referenceNumber: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="receive-payment-form-group">
                        <label htmlFor="upi-provider">UPI Provider / App</label>
                        <select
                          id="upi-provider"
                          value={paymentForm.upiProvider}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, upiProvider: e.target.value }))}
                        >
                          <option value="Google Pay">Google Pay (GPay)</option>
                          <option value="PhonePe">PhonePe</option>
                          <option value="Paytm">Paytm</option>
                          <option value="BHIM UPI">BHIM UPI</option>
                          <option value="Amazon Pay">Amazon Pay</option>
                          <option value="Other Bank UPI">Other Bank UPI / QR</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {['Credit Card', 'Debit Card'].includes(paymentForm.paymentMethod) && (
                    <div className="receive-payment-dynamic-box">
                      <div className="receive-payment-form-group">
                        <label htmlFor="card-network">Card Network</label>
                        <select
                          id="card-network"
                          value={paymentForm.cardNetwork}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, cardNetwork: e.target.value }))}
                        >
                          <option value="Visa">Visa</option>
                          <option value="MasterCard">MasterCard</option>
                          <option value="RuPay">RuPay</option>
                          <option value="American Express">American Express</option>
                          <option value="Discover">Discover</option>
                        </select>
                      </div>
                      <div className="receive-payment-form-group">
                        <label htmlFor="card-last4">Card Last 4 Digits (Masked) *</label>
                        <input
                          id="card-last4"
                          type="text"
                          maxLength={4}
                          placeholder="e.g. 4242"
                          value={paymentForm.cardLast4}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, cardLast4: e.target.value.replace(/\D/g, '') }))}
                          required
                        />
                      </div>
                      <div className="receive-payment-form-group">
                        <label htmlFor="card-ref">POS Auth Code / Approval Ref *</label>
                        <input
                          id="card-ref"
                          type="text"
                          placeholder="POS approval slip reference"
                          value={paymentForm.referenceNumber}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, referenceNumber: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="receive-payment-form-group">
                        <label htmlFor="pos-term">POS Terminal Machine ID</label>
                        <input
                          id="pos-term"
                          type="text"
                          value={paymentForm.posTerminalId}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, posTerminalId: e.target.value }))}
                        >
                        </input>
                      </div>
                    </div>
                  )}

                  {paymentForm.paymentMethod === 'Bank Transfer' && (
                    <div className="receive-payment-dynamic-box">
                      <div className="receive-payment-form-group">
                        <label htmlFor="bank-ref">Bank UTR / Transaction Reference *</label>
                        <input
                          id="bank-ref"
                          type="text"
                          placeholder="NEFT / RTGS / IMPS Reference"
                          value={paymentForm.referenceNumber}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, referenceNumber: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="receive-payment-form-group">
                        <label htmlFor="bank-name">Originating Bank Name</label>
                        <input
                          id="bank-name"
                          type="text"
                          placeholder="e.g. State Bank of India, Chase, HDFC"
                          value={paymentForm.bankName}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, bankName: e.target.value }))}
                        />
                      </div>
                      <div className="receive-payment-form-group">
                        <label htmlFor="bank-date">Transfer Settlement Date</label>
                        <input
                          id="bank-date"
                          type="date"
                          value={paymentForm.bankTransferDate}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, bankTransferDate: e.target.value }))}
                        />
                      </div>
                    </div>
                  )}

                  {paymentForm.paymentMethod === 'Online Payment' && (
                    <div className="receive-payment-dynamic-box">
                      <div className="receive-payment-form-group receive-payment-form-group--full">
                        <label htmlFor="gateway-ref">Gateway Order / Payment ID *</label>
                        <input
                          id="gateway-ref"
                          type="text"
                          placeholder="Payment Gateway Transaction / Link Reference"
                          value={paymentForm.referenceNumber}
                          onChange={(e) => setPaymentForm((prev) => ({ ...prev, referenceNumber: e.target.value }))}
                          required
                        />
                      </div>
                    </div>
                  )}

                  {/* Notes / Remarks */}
                  <div className="receive-payment-form-group" style={{ marginBottom: '1.25rem' }}>
                    <label htmlFor="pay-notes">Cashier Remarks / Transaction Notes (Optional)</label>
                    <textarea
                      id="pay-notes"
                      rows={2}
                      placeholder="Add any cashier notes or special receipt details..."
                      value={paymentForm.notes}
                      onChange={(e) => setPaymentForm((prev) => ({ ...prev, notes: e.target.value }))}
                    />
                  </div>

                  {/* Form Submission Actions */}
                  <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="receive-payment-btn receive-payment-btn--secondary"
                      onClick={handleClearSelection}
                      disabled={paymentForm.submitting}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="receive-payment-btn receive-payment-btn--primary"
                      disabled={paymentForm.submitting || !parseFloat(paymentForm.amount)}
                    >
                      <CheckCircle2 size={16} />
                      {paymentForm.submitting
                        ? 'Confirming Payment...'
                        : `Confirm & Collect $${(parseFloat(paymentForm.amount) || 0).toFixed(2)}`}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Outstanding Invoices Quick Worklist & Tools */}
        <div>
          {/* Outstanding Worklist */}
          <div className="receive-payment-panel">
            <div className="receive-payment-panel__title" style={{ justifyContent: 'space-between' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Clock size={18} color="#f59e0b" />
                Outstanding Invoices Worklist
              </span>
            </div>

            {outstandingLoading ? (
              <div style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                Loading outstanding invoices...
              </div>
            ) : outstandingInvoices.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                No outstanding invoices found for this filter.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {outstandingInvoices.map((inv) => {
                  const bal = Number(inv.outstandingBalance !== undefined ? inv.outstandingBalance : inv.balance || 0);
                  const isSelected = selectedInvoice?.id === inv.id;

                  return (
                    <div
                      key={inv.id || inv._id}
                      style={{
                        padding: '0.75rem',
                        borderRadius: '0.5rem',
                        border: isSelected ? '1.5px solid #0891b2' : '1px solid #e2e8f0',
                        backgroundColor: isSelected ? '#ecfeff' : '#ffffff',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.5rem',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>
                          {inv.invoiceNumber}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                          {inv.patientName} ({inv.patientId})
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                          {inv.billingType || 'OPD'} • Due: {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : 'Immediate'}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#be123c' }}>
                          ${bal.toFixed(2)}
                        </div>
                        <button
                          type="button"
                          className="receive-payment-btn receive-payment-btn--primary"
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem' }}
                          onClick={() => handleSelectInvoice(inv)}
                        >
                          Collect
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Cashier Tools & Links */}
          <div className="receive-payment-panel">
            <div className="receive-payment-panel__title">
              <ShieldCheck size={18} color="#0891b2" />
              Cashier Quick Links
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <button
                type="button"
                className="receive-payment-btn receive-payment-btn--secondary"
                style={{ width: '100%', justifyContent: 'space-between' }}
                onClick={() => onNavigateTab ? onNavigateTab('invoices') : null}
              >
                <span>View All Invoices Directory</span>
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                className="receive-payment-btn receive-payment-btn--secondary"
                style={{ width: '100%', justifyContent: 'space-between' }}
                onClick={() => onNavigateTab ? onNavigateTab('dashboard') : null}
              >
                <span>Billing Command Center & Analytics</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Recent Payment Transactions Section ────────────────────── */}
      <div className="receive-payment-ledger-panel">
        <div className="receive-payment-ledger-header">
          <div>
            <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
              Recent Transactions Stream
            </h3>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
              Complete audit ledger of confirmed patient payments and refunds with official receipts.
            </p>
          </div>

          {/* Table Filters */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search receipt #, txn ID, invoice #..."
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              className="receive-payment-select"
              style={{ width: '220px' }}
            />

            <select
              className="receive-payment-select"
              value={txMethodFilter}
              onChange={(e) => setTxMethodFilter(e.target.value)}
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
              className="receive-payment-select"
              value={txTypeFilter}
              onChange={(e) => setTxTypeFilter(e.target.value)}
            >
              <option value="all">Payments & Refunds</option>
              <option value="Payment">Payments Only</option>
              <option value="Refund">Refunds Only</option>
            </select>

            <select
              className="receive-payment-select"
              value={txDateRange}
              onChange={(e) => setTxDateRange(e.target.value)}
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last7days">Last 7 Days</option>
              <option value="last30days">Last 30 Days</option>
              <option value="thisMonth">This Month</option>
              <option value="all">All Time</option>
            </select>
          </div>
        </div>

        {/* Transactions Table */}
        <div className="receive-payment-table-wrapper">
          <table className="receive-payment-table">
            <thead>
              <tr>
                <th>Receipt #</th>
                <th>Txn ID</th>
                <th>Invoice #</th>
                <th>Patient</th>
                <th>Date & Time</th>
                <th>Method</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Cashier</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {txLoading ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                    Loading transactions stream...
                  </td>
                </tr>
              ) : transactionsData.transactions.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                    No payment transactions recorded for this filter.
                  </td>
                </tr>
              ) : (
                transactionsData.transactions.map((tx) => (
                  <tr key={tx.id || tx._id || tx.transactionId}>
                    <td>
                      <strong style={{ color: '#0891b2' }}>{tx.receiptNumber}</strong>
                    </td>
                    <td style={{ fontSize: '0.75rem', color: '#475569' }}>{tx.transactionId}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => onNavigateTab ? onNavigateTab('invoices', { search: tx.invoiceNumber }) : null}
                        style={{ background: 'none', border: 'none', color: '#0891b2', cursor: 'pointer', padding: 0, fontWeight: 600, textDecoration: 'underline' }}
                      >
                        {tx.invoiceNumber}
                      </button>
                    </td>
                    <td>
                      <div>{tx.patientName}</div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{tx.patientId}</div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                      {tx.timestamp ? new Date(tx.timestamp).toLocaleString() : 'N/A'}
                    </td>
                    <td>
                      <span className="receive-payment-badge receive-payment-badge--paid" style={{ backgroundColor: '#f0fdfa', color: '#0e7490', borderColor: '#99f6e4' }}>
                        {tx.paymentMethod}
                      </span>
                    </td>
                    <td>
                      <span className={`receive-payment-badge receive-payment-badge--${tx.type === 'Payment' ? 'paid' : 'partial'}`}>
                        {tx.type}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700, color: tx.type === 'Payment' ? '#15803d' : '#b45309' }}>
                      {tx.type === 'Payment' ? '+' : '-'}${Number(tx.amount || 0).toFixed(2)}
                    </td>
                    <td>
                      <span className="receive-payment-badge receive-payment-badge--paid">
                        {tx.status || 'Successful'}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.75rem', color: '#475569' }}>{tx.recordedBy}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        <button
                          type="button"
                          className="receive-payment-btn receive-payment-btn--secondary"
                          style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem' }}
                          title="View Details"
                          onClick={() => setDetailModal({ open: true, transaction: tx })}
                        >
                          <Eye size={12} />
                        </button>
                        <button
                          type="button"
                          className="receive-payment-btn receive-payment-btn--secondary"
                          style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem' }}
                          title="View Printable Receipt"
                          onClick={() => setReceiptModal({ open: true, receipt: tx, invoice: { invoiceNumber: tx.invoiceNumber, patientName: tx.patientName, patientId: tx.patientId } })}
                        >
                          <Printer size={12} />
                        </button>
                        <button
                          type="button"
                          className="receive-payment-btn receive-payment-btn--secondary"
                          style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem' }}
                          title="Download PDF Receipt"
                          onClick={() => handleDownloadReceiptPdf(tx.receiptNumber || tx.transactionId, tx.invoiceId)}
                        >
                          <Download size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Transactions Pagination */}
        <div className="receive-payment-pagination">
          <div>
            Showing Page <strong>{transactionsData.pagination.page}</strong> of <strong>{transactionsData.pagination.pages || 1}</strong> ({transactionsData.pagination.total} total transactions)
          </div>

          <div className="receive-payment-pagination__btns">
            <button
              type="button"
              className="receive-payment-btn receive-payment-btn--secondary"
              style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
              disabled={transactionsData.pagination.page <= 1}
              onClick={() => setTxPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} /> Previous
            </button>
            <button
              type="button"
              className="receive-payment-btn receive-payment-btn--secondary"
              style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
              disabled={transactionsData.pagination.page >= (transactionsData.pagination.pages || 1)}
              onClick={() => setTxPage((p) => p + 1)}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ─── MODAL 1: Payment Success Confirmation Panel ────────────── */}
      {successModal.open && successModal.receipt && (
        <div className="receive-payment-modal-backdrop">
          <div className="receive-payment-modal" style={{ maxWidth: '520px' }}>
            <div className="receive-payment-modal__header" style={{ backgroundColor: '#f0fdf4' }}>
              <h3 style={{ color: '#166534', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <CheckCircle2 size={22} color="#16a34a" />
                Payment Successfully Collected!
              </h3>
              <button
                type="button"
                onClick={() => setSuccessModal({ open: false, receipt: null, invoice: null })}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="receive-payment-modal__body">
              <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Official Receipt Generated</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0891b2', margin: '0.25rem 0' }}>
                  {successModal.receipt.receiptNumber}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                  Transaction ID: {successModal.receipt.transactionId}
                </div>
              </div>

              <div className="receive-payment-finance-card">
                <div className="receive-payment-finance-row">
                  <span>Invoice Number:</span>
                  <strong>{successModal.receipt.invoiceNumber || successModal.invoice?.invoiceNumber}</strong>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Patient Name:</span>
                  <strong>{successModal.receipt.patientName || successModal.invoice?.patientName}</strong>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Payment Method:</span>
                  <span className="receive-payment-badge receive-payment-badge--paid">
                    {successModal.receipt.paymentMethod}
                  </span>
                </div>
                <div className="receive-payment-finance-row receive-payment-finance-row--total">
                  <span>Amount Collected:</span>
                  <span style={{ color: '#15803d', fontSize: '1.1rem' }}>
                    ${Number(successModal.receipt.amount || 0).toFixed(2)}
                  </span>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Remaining Due:</span>
                  <span style={{ fontWeight: 700, color: Number(successModal.receipt.remainingBalance) > 0 ? '#be123c' : '#15803d' }}>
                    ${Number(successModal.receipt.remainingBalance || 0).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <div className="receive-payment-modal__footer" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="receive-payment-btn receive-payment-btn--secondary"
                onClick={() => setSuccessModal({ open: false, receipt: null, invoice: null })}
              >
                Collect Another
              </button>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="receive-payment-btn receive-payment-btn--secondary"
                  onClick={() => {
                    const r = successModal.receipt;
                    const inv = successModal.invoice;
                    setSuccessModal({ open: false, receipt: null, invoice: null });
                    setReceiptModal({ open: true, receipt: r, invoice: inv });
                  }}
                >
                  <Printer size={15} />
                  Print Receipt
                </button>
                <button
                  type="button"
                  className="receive-payment-btn receive-payment-btn--primary"
                  onClick={() => handleDownloadReceiptPdf(successModal.receipt.receiptNumber, successModal.invoice?.id || successModal.invoice?._id)}
                >
                  <Download size={15} />
                  Download PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: View Official Receipt Modal ───────────────────── */}
      {receiptModal.open && receiptModal.receipt && (
        <div className="receive-payment-modal-backdrop">
          <div className="receive-payment-modal" style={{ maxWidth: '650px' }}>
            <div className="receive-payment-modal__header">
              <h3>Hospital Payment Money Receipt</h3>
              <button
                type="button"
                onClick={() => setReceiptModal({ open: false, receipt: null, invoice: null })}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="receive-payment-modal__body">
              <div className="receive-payment-receipt-sheet" id="printable-receipt">
                <div className="receive-payment-receipt-header">
                  <h2>HOSPITAL MANAGEMENT SYSTEM</h2>
                  <p>Central Billing & Cashier Services  |  Official Money Receipt</p>
                  <p style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    Branch: {receiptModal.invoice?.branchCode || 'Main Campus'} | Tel: +1 (800) 555-HMS1
                  </p>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', fontSize: '0.825rem' }}>
                  <div>
                    <div><strong>Receipt #:</strong> {receiptModal.receipt.receiptNumber}</div>
                    <div><strong>Txn Ref:</strong> {receiptModal.receipt.transactionId}</div>
                    <div><strong>Date & Time:</strong> {receiptModal.receipt.paidAt ? new Date(receiptModal.receipt.paidAt).toLocaleString() : new Date().toLocaleString()}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div><strong>Invoice #:</strong> {receiptModal.receipt.invoiceNumber || receiptModal.invoice?.invoiceNumber}</div>
                    <div><strong>Patient:</strong> {receiptModal.receipt.patientName || receiptModal.invoice?.patientName}</div>
                    <div><strong>Patient ID:</strong> {receiptModal.receipt.patientId || receiptModal.invoice?.patientId}</div>
                  </div>
                </div>

                <div style={{ border: '1px solid #e2e8f0', borderRadius: '0.375rem', padding: '0.75rem', marginBottom: '1rem', backgroundColor: '#f8fafc' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                    <span>Payment Method:</span>
                    <strong>{receiptModal.receipt.paymentMethod}</strong>
                  </div>
                  {receiptModal.receipt.referenceNumber && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                      <span>Bank / Gateway / POS Ref:</span>
                      <span>{receiptModal.receipt.referenceNumber}</span>
                    </div>
                  )}
                  {receiptModal.receipt.counter && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                      <span>Cashier Station:</span>
                      <span>{receiptModal.receipt.counter}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span>Cashier In-Charge:</span>
                    <span>{receiptModal.receipt.recordedBy || 'Billing Cashier'}</span>
                  </div>
                </div>

                <div style={{ borderTop: '2px dashed #cbd5e1', paddingTop: '0.75rem', marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', fontWeight: 800, color: '#0891b2', marginBottom: '0.5rem' }}>
                    <span>AMOUNT RECEIVED:</span>
                    <span>${Number(receiptModal.receipt.amount || 0).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#475569' }}>
                    <span>Remaining Outstanding Balance:</span>
                    <span style={{ fontWeight: 700 }}>
                      ${Number(receiptModal.receipt.remainingBalance !== undefined ? receiptModal.receipt.remainingBalance : 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: '0.75rem', color: '#64748b' }}>
                  <div>
                    Computer generated receipt. Valid without physical signature.
                  </div>
                  <div style={{ textAlign: 'center', borderTop: '1px solid #94a3b8', width: '180px', paddingTop: '0.25rem' }}>
                    Authorized Cashier Stamp
                  </div>
                </div>
              </div>
            </div>

            <div className="receive-payment-modal__footer">
              <button
                type="button"
                className="receive-payment-btn receive-payment-btn--secondary"
                onClick={() => setReceiptModal({ open: false, receipt: null, invoice: null })}
              >
                Close
              </button>
              <button
                type="button"
                className="receive-payment-btn receive-payment-btn--secondary"
                onClick={() => window.print()}
              >
                <Printer size={15} />
                Browser Print
              </button>
              <button
                type="button"
                className="receive-payment-btn receive-payment-btn--primary"
                onClick={() => handleDownloadReceiptPdf(receiptModal.receipt.receiptNumber, receiptModal.invoice?.id || receiptModal.invoice?._id)}
              >
                <Download size={15} />
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: Transaction Details Audit View ────────────────── */}
      {detailModal.open && detailModal.transaction && (
        <div className="receive-payment-modal-backdrop">
          <div className="receive-payment-modal">
            <div className="receive-payment-modal__header">
              <h3>Transaction Audit Details</h3>
              <button
                type="button"
                onClick={() => setDetailModal({ open: false, transaction: null })}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="receive-payment-modal__body">
              <div className="receive-payment-finance-card">
                <div className="receive-payment-finance-row">
                  <span>Transaction Type:</span>
                  <span className={`receive-payment-badge receive-payment-badge--${detailModal.transaction.type === 'Payment' ? 'paid' : 'partial'}`}>
                    {detailModal.transaction.type}
                  </span>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Receipt Number:</span>
                  <strong>{detailModal.transaction.receiptNumber}</strong>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Transaction ID:</span>
                  <span>{detailModal.transaction.transactionId}</span>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Invoice Number:</span>
                  <strong>{detailModal.transaction.invoiceNumber}</strong>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Patient Demographics:</span>
                  <span>{detailModal.transaction.patientName} ({detailModal.transaction.patientId})</span>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Payment Method:</span>
                  <strong>{detailModal.transaction.paymentMethod}</strong>
                </div>
                <div className="receive-payment-finance-row receive-payment-finance-row--total">
                  <span>Amount:</span>
                  <span style={{ color: detailModal.transaction.type === 'Payment' ? '#15803d' : '#b45309' }}>
                    ${Number(detailModal.transaction.amount || 0).toFixed(2)}
                  </span>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Recorded Date/Time:</span>
                  <span>{detailModal.transaction.timestamp ? new Date(detailModal.transaction.timestamp).toLocaleString() : 'N/A'}</span>
                </div>
                <div className="receive-payment-finance-row">
                  <span>Cashier / Staff:</span>
                  <span>{detailModal.transaction.recordedBy}</span>
                </div>
                {detailModal.transaction.tenderAmount > 0 && (
                  <div className="receive-payment-finance-row">
                    <span>Tender / Change:</span>
                    <span>Tendered ${detailModal.transaction.tenderAmount} (Change ${detailModal.transaction.changeReturned})</span>
                  </div>
                )}
                {detailModal.transaction.cardLast4 && (
                  <div className="receive-payment-finance-row">
                    <span>Card Details:</span>
                    <span>{detailModal.transaction.cardNetwork} •••• {detailModal.transaction.cardLast4} (Term: {detailModal.transaction.posTerminalId})</span>
                  </div>
                )}
                {detailModal.transaction.upiProvider && (
                  <div className="receive-payment-finance-row">
                    <span>UPI Provider:</span>
                    <span>{detailModal.transaction.upiProvider}</span>
                  </div>
                )}
                {detailModal.transaction.bankName && (
                  <div className="receive-payment-finance-row">
                    <span>Bank Name:</span>
                    <span>{detailModal.transaction.bankName}</span>
                  </div>
                )}
                {detailModal.transaction.notes && (
                  <div className="receive-payment-finance-row" style={{ marginTop: '0.5rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem' }}>
                    <span>Remarks:</span>
                    <em>{detailModal.transaction.notes}</em>
                  </div>
                )}
              </div>
            </div>

            <div className="receive-payment-modal__footer">
              <button
                type="button"
                className="receive-payment-btn receive-payment-btn--secondary"
                onClick={() => setDetailModal({ open: false, transaction: null })}
              >
                Close
              </button>
              <button
                type="button"
                className="receive-payment-btn receive-payment-btn--primary"
                onClick={() => handleDownloadReceiptPdf(detailModal.transaction.receiptNumber, detailModal.transaction.invoiceId)}
              >
                <Download size={15} />
                Download PDF Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
