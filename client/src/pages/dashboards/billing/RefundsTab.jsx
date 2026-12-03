/**
 * HMS Billing & Cashier – Refunds Management Portal
 *
 * Complete end-to-end hospital refund lifecycle implementation:
 * 1. 6 Top Summary KPI Cards (Total Refund Amount, Completed Today, Pending,
 *    Awaiting Approval, Approved/Processing, Failed Refunds)
 * 2. Search Original Payment & Safe Refund Eligibility Calculation (accounting for
 *    previous completed refunds AND active pending reservations to prevent over-refunding)
 * 3. Formal Refund Request Workflow (Status: Requested)
 * 4. Controlled Approval / Rejection Workflow with Separation of Duties
 * 5. Disbursement & Processing Workflow (Cash, UPI, Card, Bank Transfer)
 * 6. Completion Confirmation & Sequential Reference Issuance (REF-YYMM-XXXXXX)
 * 7. Official Binary ISO 32000-1 PDF Voucher Download & Printable Receipt Modal
 * 8. Comprehensive Refunds Ledger with Multi-Criteria Filters & Pagination
 * 9. Chronological Audit Timeline for every refund transaction
 * 10. Financial Reconciliation with Invoices, Payments, and Billing Dashboard
 */

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  RotateCcw,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  Search,
  RefreshCw,
  Printer,
  Download,
  Eye,
  X,
  Receipt,
  ArrowRight,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  XCircle,
  FileText,
  DollarSign,
  TrendingDown,
  CheckSquare,
  Ban,
} from 'lucide-react';
import { billingService } from '../../../services/billing.service';
import { unwrapData, isApiSuccess } from '../../../utils/apiResponse';
import './RefundsTab.css';

export default function RefundsTab({ user, onNavigateTab }) {
  const [searchParams] = useSearchParams();
  const preselectedRefundId = searchParams.get('refundId') || '';

  // ─── Global Filters & Controls ────────────────────────────────────
  const [branch, setBranch] = useState('all');
  const [dateRange, setDateRange] = useState('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error' | 'info' | 'warning', text: '' }

  // ─── 6 Top Summary KPIs ───────────────────────────────────────────
  const [summary, setSummary] = useState({
    totalRefundAmount: 0,
    refundsCompletedToday: { count: 0, amount: 0 },
    pendingRefundRequests: { count: 0, amount: 0 },
    awaitingApproval: { count: 0, amount: 0 },
    approvedAwaitingProcessing: { count: 0, amount: 0 },
    failedRefunds: { count: 0, amount: 0 },
    totalRefundRequests: 0,
    rejectedRefundsCount: 0,
    cancelledRefundsCount: 0,
    averageProcessingHours: 0,
  });

  // ─── Table Filter States ──────────────────────────────────────────
  const [statusFilter, setStatusFilter] = useState('all');
  const [tableSearch, setTableSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [reasonFilter, setReasonFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [tableLoading, setTableLoading] = useState(false);
  const [refundsData, setRefundsData] = useState({
    refunds: [],
    pagination: { total: 0, pages: 1, page: 1, limit: 10 },
  });

  // ─── Modals State ─────────────────────────────────────────────────
  // 1. Request Refund Wizard Modal
  const [requestModal, setRequestModal] = useState({
    open: false,
    step: 1, // 1: Search Payment, 2: Enter Details
    searchQuery: '',
    searchingPayments: false,
    eligiblePayments: [],
    selectedPayment: null,
    submitting: false,
    form: {
      amount: '',
      reason: 'Cancelled Service',
      detailedExplanation: '',
      paymentMethod: 'Original Payment Method',
      supportingDocument: '',
    },
  });

  // 2. Refund Details & Timeline Modal
  const [detailsModal, setDetailsModal] = useState({
    open: false,
    loading: false,
    data: null,
  });

  // 3. Approve / Reject Modal
  const [approvalModal, setApprovalModal] = useState({
    open: false,
    mode: 'approve', // 'approve' | 'reject'
    refund: null,
    approvedAmount: '',
    remarks: '',
    rejectionReason: '',
    submitting: false,
  });

  // 4. Process / Disburse Modal
  const [processModal, setProcessModal] = useState({
    open: false,
    refund: null,
    confirmCompletion: true,
    paymentMethod: 'Cash',
    processingReference: '',
    bankName: '',
    bankAccountLast4: '',
    counter: 'Counter 1 - Central Billing Desk',
    notes: '',
    submitting: false,
  });

  // 5. Printable Voucher Modal
  const [voucherModal, setVoucherModal] = useState({
    open: false,
    refund: null,
  });

  // ─── Fetch Summary Metrics ────────────────────────────────────────
  const fetchSummaryMetrics = useCallback(async () => {
    try {
      const params = {
        branch,
        dateRange,
        startDate: dateRange === 'custom' ? startDate : undefined,
        endDate: dateRange === 'custom' ? endDate : undefined,
      };
      const res = await billingService.getRefundsSummary(params);
      const sumData = unwrapData(res, null);
      if (isApiSuccess(res) && sumData) {
        setSummary(sumData.summary || sumData);
      }
    } catch (err) {
      console.error('Failed to fetch refunds summary metrics:', err);
      setFeedback({ type: 'error', text: 'Failed to fetch refunds summary metrics.' });
    }
  }, [branch, dateRange, startDate, endDate]);

  // ─── Fetch Refunds Directory ──────────────────────────────────────
  const fetchRefunds = useCallback(async () => {
    setTableLoading(true);
    try {
      const params = {
        status: statusFilter,
        search: tableSearch.trim() || undefined,
        refundMethod: methodFilter !== 'all' ? methodFilter : undefined,
        reason: reasonFilter !== 'all' ? reasonFilter : undefined,
        branch,
        dateRange,
        startDate: dateRange === 'custom' ? startDate : undefined,
        endDate: dateRange === 'custom' ? endDate : undefined,
        page,
        limit: 10,
      };
      const res = await billingService.getRefunds(params);
      const rData = unwrapData(res, null);
      if (isApiSuccess(res) && rData) {
        setRefundsData(rData);
      }
    } catch (err) {
      console.error('Failed to fetch refunds:', err);
      setFeedback({ type: 'error', text: 'Failed to fetch refunds ledger.' });
    } finally {
      setTableLoading(false);
    }
  }, [statusFilter, tableSearch, methodFilter, reasonFilter, branch, dateRange, startDate, endDate, page]);

  useEffect(() => {
    fetchSummaryMetrics();
  }, [fetchSummaryMetrics]);

  useEffect(() => {
    fetchRefunds();
  }, [fetchRefunds]);

  // Handle preselected refund by URL query
  useEffect(() => {
    if (preselectedRefundId) {
      (async () => {
        try {
          const res = await billingService.getRefundById(preselectedRefundId);
          const detData = unwrapData(res, null);
          if (isApiSuccess(res) && detData) {
            setDetailsModal({ open: true, loading: false, data: detData });
          }
        } catch (err) {
          console.error('Failed to load preselected refund:', err);
        }
      })();
    }
  }, [preselectedRefundId]);

  // ─── Refresh All ──────────────────────────────────────────────────
  const handleRefreshAll = () => {
    fetchSummaryMetrics(true);
    fetchRefunds();
  };

  // ─── Search Eligible Payments for Refund ──────────────────────────
  const handleSearchEligiblePayments = async (query = '') => {
    setRequestModal((prev) => ({ ...prev, searchingPayments: true }));
    try {
      const params = {
        search: query.trim(),
        branch,
        limit: 15,
      };
      const res = await billingService.getEligiblePaymentsForRefund(params);
      const eligData = unwrapData(res, {});
      setRequestModal((prev) => ({
        ...prev,
        searchingPayments: false,
        eligiblePayments: eligData?.eligiblePayments || (Array.isArray(eligData) ? eligData : []),
      }));
    } catch (err) {
      console.error('Error searching eligible payments:', err);
      setRequestModal((prev) => ({ ...prev, searchingPayments: false }));
      setFeedback({ type: 'error', text: 'Error finding eligible payments for refund.' });
    }
  };

  // ─── Select Payment in Wizard ─────────────────────────────────────
  const handleSelectPayment = (pay) => {
    setRequestModal((prev) => ({
      ...prev,
      selectedPayment: pay,
      step: 2,
      form: {
        amount: String(pay.remainingRefundable || ''),
        reason: 'Cancelled Service',
        detailedExplanation: '',
        paymentMethod: pay.paymentMethod || 'Original Payment Method',
        supportingDocument: '',
      },
    }));
  };

  // ─── Submit Refund Request ────────────────────────────────────────
  const handleSubmitRefundRequest = async (e) => {
    e.preventDefault();
    const { selectedPayment, form } = requestModal;
    if (!selectedPayment) return;

    const reqAmt = parseFloat(form.amount) || 0;
    if (reqAmt <= 0) {
      setFeedback({ type: 'error', text: 'Refund amount must be greater than zero.' });
      return;
    }

    if (reqAmt > selectedPayment.remainingRefundable) {
      setFeedback({
        type: 'error',
        text: `Requested amount ($${reqAmt.toFixed(2)}) exceeds available refundable balance ($${selectedPayment.remainingRefundable.toFixed(2)}).`,
      });
      return;
    }

    if (form.reason === 'Other' && !form.detailedExplanation.trim()) {
      setFeedback({ type: 'error', text: 'Detailed explanation is required when reason is Other.' });
      return;
    }

    setRequestModal((prev) => ({ ...prev, submitting: true }));
    try {
      const payload = {
        invoiceId: selectedPayment.invoiceId,
        paymentId: selectedPayment.paymentId,
        amount: reqAmt,
        reason: form.reason,
        detailedExplanation: form.detailedExplanation,
        paymentMethod: form.paymentMethod === 'Original Payment Method' ? selectedPayment.paymentMethod : form.paymentMethod,
        supportingDocument: form.supportingDocument,
      };

      const res = await billingService.requestRefund(payload);
      const resData = unwrapData(res, {});

      setFeedback({
        type: 'success',
        text: `Refund request ${resData.refundId || ''} submitted successfully for Invoice ${selectedPayment.invoiceNumber}. Status: Requested.`,
      });

      setRequestModal({
        open: false,
        step: 1,
        searchQuery: '',
        searchingPayments: false,
        eligiblePayments: [],
        selectedPayment: null,
        submitting: false,
        form: {
          amount: '',
          reason: 'Cancelled Service',
          detailedExplanation: '',
          paymentMethod: 'Original Payment Method',
          supportingDocument: '',
        },
      });

      handleRefreshAll();
    } catch (err) {
      console.error('Error submitting refund request:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to submit refund request.';
      setFeedback({ type: 'error', text: errMsg });
    } finally {
      setRequestModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  // ─── Open Details Modal ───────────────────────────────────────────
  const handleOpenDetails = async (refundId) => {
    setDetailsModal({ open: true, loading: true, data: null });
    try {
      const res = await billingService.getRefundById(refundId);
      setDetailsModal({ open: true, loading: false, data: unwrapData(res, null) });
    } catch (err) {
      console.error('Failed to load refund details:', err);
      setDetailsModal({ open: false, loading: false, data: null });
      setFeedback({ type: 'error', text: 'Failed to retrieve refund details.' });
    }
  };

  // ─── Open Review ──────────────────────────────────────────────────
  const handleReviewRefund = async (refund) => {
    try {
      await billingService.reviewRefund(refund.refundId || refund.id, { remarks: 'Review initiated by billing supervisor' });
      setFeedback({ type: 'info', text: `Refund ${refund.refundId} marked as Under Review.` });
      handleRefreshAll();
    } catch (err) {
      console.error('Failed to review refund:', err);
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Failed to update refund review status.' });
    }
  };

  // ─── Open Approval Modal ──────────────────────────────────────────
  const handleOpenApproveModal = (refund) => {
    setApprovalModal({
      open: true,
      mode: 'approve',
      refund,
      approvedAmount: String(refund.amount || ''),
      remarks: '',
      rejectionReason: '',
      submitting: false,
    });
  };

  // ─── Open Reject Modal ────────────────────────────────────────────
  const handleOpenRejectModal = (refund) => {
    setApprovalModal({
      open: true,
      mode: 'reject',
      refund,
      approvedAmount: '',
      remarks: '',
      rejectionReason: '',
      submitting: false,
    });
  };

  // ─── Submit Approval or Rejection ─────────────────────────────────
  const handleSubmitApproval = async (e) => {
    e.preventDefault();
    const { refund, mode, approvedAmount, remarks, rejectionReason } = approvalModal;
    if (!refund) return;

    setApprovalModal((prev) => ({ ...prev, submitting: true }));
    try {
      if (mode === 'approve') {
        const appAmt = parseFloat(approvedAmount) || refund.amount;
        await billingService.approveRefund(refund.refundId || refund.id, {
          approvedAmount: appAmt,
          remarks,
        });
        setFeedback({
          type: 'success',
          text: `Refund ${refund.refundId} approved for $${appAmt.toFixed(2)}. Status: Approved – Awaiting Processing.`,
        });
      } else {
        if (!rejectionReason.trim()) {
          setFeedback({ type: 'error', text: 'Rejection reason is mandatory.' });
          setApprovalModal((prev) => ({ ...prev, submitting: false }));
          return;
        }
        await billingService.rejectRefund(refund.refundId || refund.id, {
          reason: rejectionReason.trim(),
        });
        setFeedback({
          type: 'warning',
          text: `Refund request ${refund.refundId} was rejected. Reserved refundable amount released.`,
        });
      }

      setApprovalModal({
        open: false,
        mode: 'approve',
        refund: null,
        approvedAmount: '',
        remarks: '',
        rejectionReason: '',
        submitting: false,
      });

      handleRefreshAll();
    } catch (err) {
      console.error('Error updating approval status:', err);
      const errMsg = err.response?.data?.message || err.message || 'Action failed.';
      setFeedback({ type: 'error', text: errMsg });
    } finally {
      setApprovalModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  // ─── Open Process / Disbursal Modal ───────────────────────────────
  const handleOpenProcessModal = (refund) => {
    setProcessModal({
      open: true,
      refund,
      confirmCompletion: true,
      paymentMethod: refund.refundMethod || refund.paymentMethod || 'Cash',
      processingReference: `REF-TX-${Date.now().toString().slice(-6)}`,
      bankName: refund.bankName || 'State Bank of India',
      bankAccountLast4: refund.bankAccountLast4 || '',
      counter: refund.counter || 'Counter 1 - Central Billing Desk',
      notes: '',
      submitting: false,
    });
  };

  // ─── Submit Processing / Disbursal ────────────────────────────────
  const handleSubmitProcess = async (e) => {
    e.preventDefault();
    const { refund, confirmCompletion, paymentMethod, processingReference, bankName, bankAccountLast4, counter, notes } =
      processModal;
    if (!refund) return;

    setProcessModal((prev) => ({ ...prev, submitting: true }));
    try {
      const payload = {
        confirmCompletion,
        paymentMethod,
        processingReference,
        bankName: paymentMethod === 'Bank Transfer' ? bankName : undefined,
        bankAccountLast4: paymentMethod === 'Bank Transfer' ? bankAccountLast4 : undefined,
        counter,
        notes,
      };

      const res = await billingService.processRefundAction(refund.refundId || refund.id, payload);
      const resData = unwrapData(res, {});

      if (confirmCompletion) {
        setFeedback({
          type: 'success',
          text: `Refund ${refund.refundId} completed and disbursed successfully. Voucher issued: ${resData.refund?.refundReceiptNumber || refund.refundId}`,
        });
        // Open printable voucher modal directly for immediate receipt print
        setVoucherModal({
          open: true,
          refund: {
            ...refund,
            ...resData.refund,
            completedAmount: resData.completedAmount,
            refundedAt: new Date().toISOString(),
          },
        });
      } else {
        setFeedback({
          type: 'info',
          text: `Refund ${refund.refundId} moved to Processing.`,
        });
      }

      setProcessModal({
        open: false,
        refund: null,
        confirmCompletion: true,
        paymentMethod: 'Cash',
        processingReference: '',
        bankName: '',
        bankAccountLast4: '',
        counter: 'Counter 1 - Central Billing Desk',
        notes: '',
        submitting: false,
      });

      handleRefreshAll();
    } catch (err) {
      console.error('Error processing refund:', err);
      const errMsg = err.response?.data?.message || err.message || 'Refund processing failed.';
      setFeedback({ type: 'error', text: errMsg });
    } finally {
      setProcessModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  // ─── Cancel Refund Request ────────────────────────────────────────
  const handleCancelRequest = async (refund) => {
    const reason = window.prompt(`Enter reason for cancelling refund request ${refund.refundId}:`, 'Requested by patient/staff');
    if (reason === null) return;

    try {
      await billingService.cancelRefundRequest(refund.refundId || refund.id, { reason: reason || 'Cancelled by staff' });
      setFeedback({
        type: 'warning',
        text: `Refund request ${refund.refundId} cancelled. Reserved funds released.`,
      });
      handleRefreshAll();
    } catch (err) {
      console.error('Error cancelling refund request:', err);
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Failed to cancel refund request.' });
    }
  };

  // ─── Download Binary PDF Voucher ──────────────────────────────────
  const handleDownloadPdf = async (refundId) => {
    try {
      const res = await billingService.downloadRefundPdf(refundId);
      const blobPayload = res instanceof Blob ? res : (res?.data instanceof Blob ? res.data : res?.data || res);
      const blob = new Blob([blobPayload], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Refund-Voucher-${refundId}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      setFeedback({ type: 'success', text: `Downloaded official PDF voucher for ${refundId}.` });
    } catch (err) {
      console.error('Failed to download refund voucher PDF:', err);
      setFeedback({ type: 'error', text: 'Failed to download refund voucher PDF.' });
    }
  };

  // Helper status badge renderer
  const renderStatusBadge = (status) => {
    const s = (status || 'requested').toLowerCase().replace(' ', '-');
    return (
      <span className={`refunds-badge refunds-badge--${s}`}>
        {status === 'Completed' && <CheckCircle2 size={12} />}
        {status === 'Approved' && <ShieldCheck size={12} />}
        {status === 'Requested' && <Clock size={12} />}
        {status === 'Under Review' && <CheckSquare size={12} />}
        {status === 'Processing' && <RotateCcw size={12} className="refunds-spin" />}
        {status === 'Rejected' && <XCircle size={12} />}
        {status === 'Failed' && <AlertCircle size={12} />}
        {status === 'Cancelled' && <Ban size={12} />}
        <span>{status}</span>
      </span>
    );
  };

  return (
    <div className="refunds-portal-container">
      {/* ─── Header ─────────────────────────────────────────────────── */}
      <div className="refunds-header">
        <div className="refunds-header__title">
          <h1>
            <RotateCcw size={28} color="#0891b2" />
            Refunds
          </h1>
          <p>Manage refund requests, approvals, processing, successful refunds, and refund history.</p>
        </div>

        <div className="refunds-header__actions">
          {/* Branch filter */}
          <select
            className="refunds-select"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            aria-label="Filter by branch"
          >
            <option value="all">All Branches</option>
            <option value="MAIN-01">Main Hospital Campus</option>
            <option value="NORTH-02">North Wing Facility</option>
            <option value="EAST-03">East OPD Annex</option>
          </select>

          {/* Date Range filter */}
          <select
            className="refunds-select"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            aria-label="Filter by date range"
          >
            <option value="today">Today</option>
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
                className="refunds-select"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <input
                type="date"
                className="refunds-select"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </>
          )}

          {/* Request Refund Action */}
          <button
            className="refunds-btn refunds-btn--primary"
            onClick={() => {
              setRequestModal((prev) => ({
                ...prev,
                open: true,
                step: 1,
                selectedPayment: null,
              }));
              handleSearchEligiblePayments('');
            }}
          >
            <RotateCcw size={16} />
            <span>Request Refund</span>
          </button>
        </div>
      </div>

      {/* ─── Feedback Notification ───────────────────────────────────── */}
      {feedback && (
        <div className={`refunds-alert refunds-alert--${feedback.type}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {feedback.type === 'success' && <CheckCircle2 size={18} />}
            {feedback.type === 'error' && <AlertCircle size={18} />}
            {feedback.type === 'warning' && <AlertTriangle size={18} />}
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

      {/* ─── 6 Top Summary KPI Cards ────────────────────────────────── */}
      <div className="refunds-kpi-grid">
        {/* Card 1: Total Refund Amount */}
        <div className="refunds-kpi-card">
          <div className="refunds-kpi-card__icon-box" style={{ backgroundColor: '#fff1f2', color: '#e11d48' }}>
            <TrendingDown size={24} />
          </div>
          <div className="refunds-kpi-card__content">
            <div className="refunds-kpi-card__label">Total Refund Amount</div>
            <div className="refunds-kpi-card__value" style={{ color: '#be123c' }}>
              ${(summary.totalRefundAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="refunds-kpi-card__sub">Successfully Disbursed</div>
          </div>
        </div>

        {/* Card 2: Refunds Completed Today */}
        <div className="refunds-kpi-card">
          <div className="refunds-kpi-card__icon-box" style={{ backgroundColor: '#ecfdf5', color: '#10b981' }}>
            <CheckCircle2 size={24} />
          </div>
          <div className="refunds-kpi-card__content">
            <div className="refunds-kpi-card__label">Completed Today</div>
            <div className="refunds-kpi-card__value">
              ${(summary.refundsCompletedToday?.amount || 0).toFixed(2)}
            </div>
            <div className="refunds-kpi-card__sub">
              {summary.refundsCompletedToday?.count || 0} refunds settled today
            </div>
          </div>
        </div>

        {/* Card 3: Pending Refund Requests */}
        <div className="refunds-kpi-card">
          <div className="refunds-kpi-card__icon-box" style={{ backgroundColor: '#fffbeb', color: '#f59e0b' }}>
            <Clock size={24} />
          </div>
          <div className="refunds-kpi-card__content">
            <div className="refunds-kpi-card__label">Pending Requests</div>
            <div className="refunds-kpi-card__value">
              {summary.pendingRefundRequests?.count || 0}
            </div>
            <div className="refunds-kpi-card__sub">
              ${(summary.pendingRefundRequests?.amount || 0).toFixed(2)} in pipeline
            </div>
          </div>
        </div>

        {/* Card 4: Awaiting Approval */}
        <div className="refunds-kpi-card">
          <div className="refunds-kpi-card__icon-box" style={{ backgroundColor: '#fef3c7', color: '#d97706' }}>
            <CheckSquare size={24} />
          </div>
          <div className="refunds-kpi-card__content">
            <div className="refunds-kpi-card__label">Awaiting Approval</div>
            <div className="refunds-kpi-card__value" style={{ color: '#b45309' }}>
              {summary.awaitingApproval?.count || 0}
            </div>
            <div className="refunds-kpi-card__sub">
              ${(summary.awaitingApproval?.amount || 0).toFixed(2)} requires sign-off
            </div>
          </div>
        </div>

        {/* Card 5: Approved – Awaiting Processing */}
        <div className="refunds-kpi-card">
          <div className="refunds-kpi-card__icon-box" style={{ backgroundColor: '#eff6ff', color: '#3b82f6' }}>
            <ShieldCheck size={24} />
          </div>
          <div className="refunds-kpi-card__content">
            <div className="refunds-kpi-card__label">Approved – Awaiting Payout</div>
            <div className="refunds-kpi-card__value" style={{ color: '#1d4ed8' }}>
              {summary.approvedAwaitingProcessing?.count || 0}
            </div>
            <div className="refunds-kpi-card__sub">
              ${(summary.approvedAwaitingProcessing?.amount || 0).toFixed(2)} ready to disburse
            </div>
          </div>
        </div>

        {/* Card 6: Failed Refunds */}
        <div className="refunds-kpi-card">
          <div className="refunds-kpi-card__icon-box" style={{ backgroundColor: '#fef2f2', color: '#ef4444' }}>
            <AlertCircle size={24} />
          </div>
          <div className="refunds-kpi-card__content">
            <div className="refunds-kpi-card__label">Failed Refunds</div>
            <div className="refunds-kpi-card__value" style={{ color: '#b91c1c' }}>
              {summary.failedRefunds?.count || 0}
            </div>
            <div className="refunds-kpi-card__sub">
              ${(summary.failedRefunds?.amount || 0).toFixed(2)} needs attention
            </div>
          </div>
        </div>
      </div>

      {/* ─── Performance Meta Strip ─────────────────────────────────── */}
      <div className="refunds-meta-strip">
        <div className="refunds-meta-strip__item">
          <span>Total Requests Logged:</span>
          <strong>{summary.totalRefundRequests || 0}</strong>
        </div>
        <div className="refunds-meta-strip__item">
          <span>Rejected Requests:</span>
          <strong>{summary.rejectedRefundsCount || 0}</strong>
        </div>
        <div className="refunds-meta-strip__item">
          <span>Cancelled Requests:</span>
          <strong>{summary.cancelledRefundsCount || 0}</strong>
        </div>
        <div className="refunds-meta-strip__item">
          <span>Average Processing Turnaround:</span>
          <strong>{summary.averageProcessingHours || 0} hrs</strong>
        </div>
      </div>

      {/* ─── Status Filter Pills ───────────────────────────────────── */}
      <div className="refunds-status-pills">
        {[
          { id: 'all', label: 'All Refunds' },
          { id: 'Requested', label: 'Requested' },
          { id: 'Under Review', label: 'Under Review' },
          { id: 'Approved', label: 'Approved' },
          { id: 'Processing', label: 'Processing' },
          { id: 'Completed', label: 'Completed' },
          { id: 'Rejected', label: 'Rejected' },
          { id: 'Failed', label: 'Failed' },
          { id: 'Cancelled', label: 'Cancelled' },
        ].map((pill) => (
          <button
            key={pill.id}
            type="button"
            className={`refunds-pill ${statusFilter === pill.id ? 'refunds-pill--active' : ''}`}
            onClick={() => {
              setStatusFilter(pill.id);
              setPage(1);
            }}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* ─── Refunds Directory Card ─────────────────────────────────── */}
      <div className="refunds-card">
        {/* Toolbar */}
        <div className="refunds-card__toolbar">
          <div className="refunds-card__search-box">
            <Search size={16} />
            <input
              type="text"
              className="refunds-card__search-input"
              placeholder="Search by Refund ID, Invoice #, Patient, Receipt #, UTR..."
              value={tableSearch}
              onChange={(e) => {
                setTableSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="refunds-card__filters">
            {/* Method filter */}
            <select
              className="refunds-select"
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by refund method"
            >
              <option value="all">All Methods</option>
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Credit Card">Credit Card</option>
              <option value="Debit Card">Debit Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Online">Online Gateway</option>
            </select>

            {/* Reason filter */}
            <select
              className="refunds-select"
              value={reasonFilter}
              onChange={(e) => {
                setReasonFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by reason"
            >
              <option value="all">All Reasons</option>
              <option value="Cancelled Service">Cancelled Service</option>
              <option value="Duplicate Payment">Duplicate Payment</option>
              <option value="Excess Payment">Excess Payment</option>
              <option value="Appointment Cancellation">Appointment Cancellation</option>
              <option value="Billing Correction">Billing Correction</option>
              <option value="Incorrect Charge">Incorrect Charge</option>
              <option value="Service Not Provided">Service Not Provided</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="refunds-table-responsive">
          <table className="refunds-table">
            <thead>
              <tr>
                <th>Refund Voucher / ID</th>
                <th>Patient Details</th>
                <th>Original Reference</th>
                <th>Reason</th>
                <th>Requested</th>
                <th>Disbursed</th>
                <th>Method</th>
                <th>Status</th>
                <th>Audited Dates</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tableLoading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                    <RefreshCw size={24} className="refunds-spin" style={{ margin: '0 auto 0.5rem auto', display: 'block', color: '#0891b2' }} />
                    Loading refunds ledger...
                  </td>
                </tr>
              ) : refundsData.refunds.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '3rem 1rem', color: '#94a3b8' }}>
                    <RotateCcw size={32} style={{ margin: '0 auto 0.5rem auto', display: 'block', opacity: 0.4 }} />
                    No refund records found matching current filters.
                  </td>
                </tr>
              ) : (
                refundsData.refunds.map((ref) => (
                  <tr key={ref.id || ref._id || ref.refundId}>
                    <td>
                      <strong style={{ color: '#0f172a' }}>{ref.refundId}</strong>
                      {ref.refundReceiptNumber && ref.refundReceiptNumber !== ref.refundId && (
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Receipt: {ref.refundReceiptNumber}</div>
                      )}
                    </td>

                    <td>
                      <strong>{ref.patientName}</strong>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{ref.patientId || 'N/A'}</div>
                    </td>

                    <td>
                      <span
                        style={{ color: '#0891b2', cursor: 'pointer', fontWeight: 600 }}
                        onClick={() => onNavigateTab && onNavigateTab('invoices', { search: ref.invoiceNumber })}
                        title="View Linked Invoice"
                      >
                        {ref.invoiceNumber}
                      </span>
                      {ref.paymentReceiptNumber && (
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Orig Receipt: {ref.paymentReceiptNumber}</div>
                      )}
                    </td>

                    <td>
                      <span>{ref.reason}</span>
                      {ref.detailedExplanation && (
                        <div style={{ fontSize: '0.75rem', color: '#64748b', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ref.detailedExplanation}
                        </div>
                      )}
                    </td>

                    <td>
                      <strong>${(ref.requestedAmount || 0).toFixed(2)}</strong>
                    </td>

                    <td>
                      <strong style={{ color: ref.status === 'Completed' ? '#047857' : '#64748b' }}>
                        {ref.status === 'Completed' ? `$${(ref.completedAmount || ref.amount || 0).toFixed(2)}` : '—'}
                      </strong>
                    </td>

                    <td>
                      <span style={{ fontSize: '0.8125rem' }}>{ref.refundMethod}</span>
                      {ref.processingReference && (
                        <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Ref: {ref.processingReference}</div>
                      )}
                    </td>

                    <td>{renderStatusBadge(ref.status)}</td>

                    <td style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      <div>Req: {new Date(ref.requestedAt).toLocaleDateString()}</div>
                      {ref.refundedAt && <div>Settled: {new Date(ref.refundedAt).toLocaleDateString()}</div>}
                    </td>

                    <td>
                      <div className="refunds-table-actions">
                        {/* View Details Modal */}
                        <button
                          type="button"
                          className="refunds-icon-btn"
                          title="View Details & Audit Timeline"
                          onClick={() => handleOpenDetails(ref.refundId || ref.id)}
                        >
                          <Eye size={15} />
                        </button>

                        {/* Review Action */}
                        {ref.status === 'Requested' && (
                          <button
                            type="button"
                            className="refunds-icon-btn"
                            title="Mark Under Review"
                            onClick={() => handleReviewRefund(ref)}
                          >
                            <CheckSquare size={15} />
                          </button>
                        )}

                        {/* Approve Action */}
                        {['Requested', 'Under Review'].includes(ref.status) && (
                          <button
                            type="button"
                            className="refunds-icon-btn refunds-icon-btn--primary"
                            title="Approve Refund"
                            onClick={() => handleOpenApproveModal(ref)}
                          >
                            <ShieldCheck size={15} />
                          </button>
                        )}

                        {/* Reject Action */}
                        {['Requested', 'Under Review'].includes(ref.status) && (
                          <button
                            type="button"
                            className="refunds-icon-btn refunds-icon-btn--danger"
                            title="Reject Refund"
                            onClick={() => handleOpenRejectModal(ref)}
                          >
                            <XCircle size={15} />
                          </button>
                        )}

                        {/* Process / Disburse Action */}
                        {['Approved', 'Processing'].includes(ref.status) && (
                          <button
                            type="button"
                            className="refunds-icon-btn refunds-icon-btn--success"
                            title="Process Disbursement & Confirm"
                            onClick={() => handleOpenProcessModal(ref)}
                          >
                            <DollarSign size={15} />
                          </button>
                        )}

                        {/* Cancel Action */}
                        {['Requested', 'Under Review'].includes(ref.status) && (
                          <button
                            type="button"
                            className="refunds-icon-btn refunds-icon-btn--danger"
                            title="Cancel Request"
                            onClick={() => handleCancelRequest(ref)}
                          >
                            <Ban size={15} />
                          </button>
                        )}

                        {/* Print Voucher */}
                        {ref.status === 'Completed' && (
                          <button
                            type="button"
                            className="refunds-icon-btn"
                            title="Print Refund Voucher"
                            onClick={() => setVoucherModal({ open: true, refund: ref })}
                          >
                            <Printer size={15} />
                          </button>
                        )}

                        {/* Download PDF Voucher */}
                        {ref.status === 'Completed' && (
                          <button
                            type="button"
                            className="refunds-icon-btn refunds-icon-btn--primary"
                            title="Download Binary PDF Voucher"
                            onClick={() => handleDownloadPdf(ref.refundId)}
                          >
                            <Download size={15} />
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

        {/* Pagination Footer */}
        <div className="refunds-pagination">
          <div>
            Showing Page <strong>{refundsData.pagination?.page || 1}</strong> of{' '}
            <strong>{refundsData.pagination?.pages || 1}</strong> ({refundsData.pagination?.total || 0} total records)
          </div>

          <div className="refunds-pagination__btns">
            <button
              className="refunds-btn refunds-btn--secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} />
              <span>Previous</span>
            </button>
            <button
              className="refunds-btn refunds-btn--secondary"
              disabled={page >= (refundsData.pagination?.pages || 1)}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* ─── MODAL 1: Request Refund Wizard ───────────────────────────── */}
      {requestModal.open && (
        <div className="refunds-modal-overlay">
          <div className="refunds-modal-box refunds-modal-box--wide">
            <div className="refunds-modal-header">
              <h2>
                <RotateCcw size={20} color="#0891b2" />
                <span>Request Refund {requestModal.step === 2 && '– Details & Eligibility'}</span>
              </h2>
              <button
                type="button"
                className="refunds-modal-close"
                onClick={() => setRequestModal((prev) => ({ ...prev, open: false }))}
              >
                <X size={20} />
              </button>
            </div>

            <div className="refunds-modal-body">
              {requestModal.step === 1 ? (
                <>
                  <p style={{ color: '#64748b', fontSize: '0.875rem', marginBottom: '1rem' }}>
                    Search for an eligible confirmed payment transaction to originate the refund request.
                  </p>

                  <div className="refunds-form-group">
                    <label htmlFor="search-orig-payment">Search Original Payment / Invoice / Patient</label>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <input
                        id="search-orig-payment"
                        type="text"
                        placeholder="Enter Invoice #, Patient Name, Patient ID, Receipt #, or Phone..."
                        value={requestModal.searchQuery}
                        onChange={(e) => setRequestModal((prev) => ({ ...prev, searchQuery: e.target.value }))}
                        onKeyDown={(e) => e.key === 'Enter' && handleSearchEligiblePayments(requestModal.searchQuery)}
                      />
                      <button
                        type="button"
                        className="refunds-btn refunds-btn--primary"
                        onClick={() => handleSearchEligiblePayments(requestModal.searchQuery)}
                        disabled={requestModal.searchingPayments}
                      >
                        <Search size={16} />
                        <span>Search</span>
                      </button>
                    </div>
                  </div>

                  <div className="refunds-payment-list">
                    {requestModal.searchingPayments ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                        <RefreshCw size={20} className="refunds-spin" style={{ margin: '0 auto 0.5rem auto' }} />
                        Querying eligible payment records...
                      </div>
                    ) : requestModal.eligiblePayments.length === 0 ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                        No eligible payments found with active refundable balances.
                      </div>
                    ) : (
                      requestModal.eligiblePayments.map((pay) => (
                        <div
                          key={pay.paymentId}
                          className="refunds-payment-item"
                          onClick={() => handleSelectPayment(pay)}
                        >
                          <div>
                            <strong style={{ color: '#0f172a' }}>{pay.patientName}</strong> ({pay.patientId})
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                              Invoice: <strong>{pay.invoiceNumber}</strong> | Receipt: {pay.receiptNumber} | Method: {pay.paymentMethod}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                              Original Paid: ${pay.originalAmount.toFixed(2)} | Previously Refunded: ${pay.previouslyRefunded.toFixed(2)}
                              {pay.pendingReserved > 0 && <span> | Pending Reserved: ${pay.pendingReserved.toFixed(2)}</span>}
                            </div>
                          </div>

                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.75rem', color: '#0891b2', fontWeight: 600 }}>MAX REFUNDABLE</div>
                            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: '#047857' }}>
                              ${pay.remainingRefundable.toFixed(2)}
                            </div>
                            <button
                              type="button"
                              className="refunds-btn refunds-btn--secondary"
                              style={{ padding: '0.25rem 0.625rem', fontSize: '0.75rem', marginTop: '0.25rem' }}
                            >
                              Select & Continue <ArrowRight size={12} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : (
                /* Step 2: Form */
                <form onSubmit={handleSubmitRefundRequest}>
                  {/* Selected Payment Context */}
                  {requestModal.selectedPayment && (
                    <div className="refunds-calc-box">
                      <div className="refunds-calc-row">
                        <span>Patient:</span>
                        <strong>{requestModal.selectedPayment.patientName} ({requestModal.selectedPayment.patientId})</strong>
                      </div>
                      <div className="refunds-calc-row">
                        <span>Original Invoice & Receipt:</span>
                        <span>{requestModal.selectedPayment.invoiceNumber} | {requestModal.selectedPayment.receiptNumber}</span>
                      </div>
                      <div className="refunds-calc-row">
                        <span>Original Payment Amount:</span>
                        <strong>${requestModal.selectedPayment.originalAmount.toFixed(2)} ({requestModal.selectedPayment.paymentMethod})</strong>
                      </div>
                      <div className="refunds-calc-row">
                        <span>Previous Completed Refunds:</span>
                        <span>${requestModal.selectedPayment.previouslyRefunded.toFixed(2)}</span>
                      </div>
                      {requestModal.selectedPayment.pendingReserved > 0 && (
                        <div className="refunds-calc-row" style={{ color: '#d97706' }}>
                          <span>Active Pending Reservations:</span>
                          <span>-${requestModal.selectedPayment.pendingReserved.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="refunds-calc-row refunds-calc-row--highlight refunds-calc-row--refundable">
                        <span>Maximum Available for Refund:</span>
                        <strong>${requestModal.selectedPayment.remainingRefundable.toFixed(2)}</strong>
                      </div>
                    </div>
                  )}

                  <div className="refunds-form-grid">
                    {/* Refund Amount */}
                    <div className="refunds-form-group">
                      <label htmlFor="req-amount">Requested Refund Amount ($) *</label>
                      <input
                        id="req-amount"
                        type="number"
                        step="0.01"
                        required
                        max={requestModal.selectedPayment?.remainingRefundable || 0}
                        placeholder="e.g. 50.00"
                        value={requestModal.form.amount}
                        onChange={(e) =>
                          setRequestModal((prev) => ({
                            ...prev,
                            form: { ...prev.form, amount: e.target.value },
                          }))
                        }
                      />
                    </div>

                    {/* Refund Reason */}
                    <div className="refunds-form-group">
                      <label htmlFor="req-reason">Refund Reason *</label>
                      <select
                        id="req-reason"
                        required
                        value={requestModal.form.reason}
                        onChange={(e) =>
                          setRequestModal((prev) => ({
                            ...prev,
                            form: { ...prev.form, reason: e.target.value },
                          }))
                        }
                      >
                        <option value="Cancelled Service">Cancelled Service</option>
                        <option value="Duplicate Payment">Duplicate Payment</option>
                        <option value="Excess Payment">Excess Payment</option>
                        <option value="Appointment Cancellation">Appointment Cancellation</option>
                        <option value="Billing Correction">Billing Correction</option>
                        <option value="Incorrect Charge">Incorrect Charge</option>
                        <option value="Service Not Provided">Service Not Provided</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="refunds-form-grid">
                    {/* Refund Method */}
                    <div className="refunds-form-group">
                      <label htmlFor="req-method">Requested Refund Method *</label>
                      <select
                        id="req-method"
                        required
                        value={requestModal.form.paymentMethod}
                        onChange={(e) =>
                          setRequestModal((prev) => ({
                            ...prev,
                            form: { ...prev.form, paymentMethod: e.target.value },
                          }))
                        }
                      >
                        <option value="Original Payment Method">Original Payment Method ({requestModal.selectedPayment?.paymentMethod})</option>
                        <option value="Cash">Cash</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="UPI">UPI</option>
                        <option value="Credit Card">Credit Card</option>
                        <option value="Debit Card">Debit Card</option>
                        <option value="Online">Online</option>
                      </select>
                    </div>

                    {/* Supporting document reference */}
                    <div className="refunds-form-group">
                      <label htmlFor="req-doc">Supporting Doc / Clinical Ref # (Optional)</label>
                      <input
                        id="req-doc"
                        type="text"
                        placeholder="e.g. DOC-DR-APPROVAL-01"
                        value={requestModal.form.supportingDocument}
                        onChange={(e) =>
                          setRequestModal((prev) => ({
                            ...prev,
                            form: { ...prev.form, supportingDocument: e.target.value },
                          }))
                        }
                      />
                    </div>
                  </div>

                  {/* Detailed explanation */}
                  <div className="refunds-form-group">
                    <label htmlFor="req-notes">
                      Detailed Explanation / Audit Justification {requestModal.form.reason === 'Other' && '*'}
                    </label>
                    <textarea
                      id="req-notes"
                      rows={3}
                      required={requestModal.form.reason === 'Other'}
                      placeholder="Provide detailed explanation for audit compliance and clinical supervisor sign-off..."
                      value={requestModal.form.detailedExplanation}
                      onChange={(e) =>
                        setRequestModal((prev) => ({
                          ...prev,
                          form: { ...prev.form, detailedExplanation: e.target.value },
                        }))
                      }
                    />
                  </div>

                  <div className="refunds-modal-footer">
                    <button
                      type="button"
                      className="refunds-btn refunds-btn--secondary"
                      onClick={() => setRequestModal((prev) => ({ ...prev, step: 1 }))}
                    >
                      <ChevronLeft size={16} /> Back
                    </button>
                    <button
                      type="submit"
                      className="refunds-btn refunds-btn--primary"
                      disabled={requestModal.submitting}
                    >
                      {requestModal.submitting ? 'Submitting...' : 'Submit Refund Request'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: Details & Audit Timeline Modal ──────────────────── */}
      {detailsModal.open && (
        <div className="refunds-modal-overlay">
          <div className="refunds-modal-box refunds-modal-box--wide">
            <div className="refunds-modal-header">
              <h2>
                <FileText size={20} color="#0891b2" />
                <span>Refund Details & Audit Timeline</span>
              </h2>
              <button
                type="button"
                className="refunds-modal-close"
                onClick={() => setDetailsModal({ open: false, loading: false, data: null })}
              >
                <X size={20} />
              </button>
            </div>

            <div className="refunds-modal-body">
              {detailsModal.loading || !detailsModal.data ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={24} className="refunds-spin" style={{ margin: '0 auto 0.5rem auto' }} />
                  Loading refund details...
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a' }}>
                        {detailsModal.data.refund.refundId}
                      </h3>
                      <div style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: '0.25rem' }}>
                        Receipt Reference: {detailsModal.data.refund.refundReceiptNumber || detailsModal.data.refund.refundId}
                      </div>
                    </div>
                    {renderStatusBadge(detailsModal.data.refund.status)}
                  </div>

                  {/* 4 Context Grid Boxes */}
                  <div className="refunds-form-grid" style={{ marginBottom: '1.25rem' }}>
                    {/* Box 1: Patient */}
                    <div className="refunds-calc-box">
                      <strong style={{ color: '#0891b2', fontSize: '0.8125rem' }}>PATIENT DEMOGRAPHICS</strong>
                      <div style={{ marginTop: '0.5rem', fontSize: '0.875rem' }}>
                        <strong>{detailsModal.data.patient?.name}</strong>
                      </div>
                      <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>ID: {detailsModal.data.patient?.patientId}</div>
                      <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>Phone: {detailsModal.data.patient?.phone || 'N/A'}</div>
                    </div>

                    {/* Box 2: Linked Invoice */}
                    <div className="refunds-calc-box">
                      <strong style={{ color: '#0891b2', fontSize: '0.8125rem' }}>LINKED INVOICE</strong>
                      <div style={{ marginTop: '0.5rem', fontSize: '0.875rem' }}>
                        <strong>{detailsModal.data.invoice?.invoiceNumber}</strong> ({detailsModal.data.invoice?.billingType || 'OPD'})
                      </div>
                      <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>Dept: {detailsModal.data.invoice?.department || 'General'}</div>
                      <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>Doctor: {detailsModal.data.invoice?.doctor || 'Attending Staff'}</div>
                    </div>
                  </div>

                  {/* Box 3: Original Payment vs Refund Calculations */}
                  <div className="refunds-calc-box" style={{ marginBottom: '1.25rem' }}>
                    <strong style={{ color: '#0891b2', fontSize: '0.8125rem' }}>FINANCIAL BREAKDOWN</strong>
                    <div className="refunds-calc-row" style={{ marginTop: '0.5rem' }}>
                      <span>Original Payment Collected:</span>
                      <strong>${(detailsModal.data.originalPayment?.amount || 0).toFixed(2)} ({detailsModal.data.originalPayment?.paymentMethod || 'Cash'})</strong>
                    </div>
                    <div className="refunds-calc-row">
                      <span>Original Receipt Number:</span>
                      <span>{detailsModal.data.originalPayment?.receiptNumber || 'N/A'}</span>
                    </div>
                    <div className="refunds-calc-row">
                      <span>Requested Refund Amount:</span>
                      <strong>${(detailsModal.data.refund.amount || 0).toFixed(2)}</strong>
                    </div>
                    {detailsModal.data.refund.approvedAmount > 0 && (
                      <div className="refunds-calc-row">
                        <span>Approved Refund Amount:</span>
                        <strong style={{ color: '#1d4ed8' }}>${detailsModal.data.refund.approvedAmount.toFixed(2)}</strong>
                      </div>
                    )}
                    {detailsModal.data.refund.status === 'Completed' && (
                      <div className="refunds-calc-row refunds-calc-row--highlight" style={{ color: '#047857' }}>
                        <span>Completed Disbursed Amount:</span>
                        <strong>${(detailsModal.data.refund.completedAmount || detailsModal.data.refund.amount || 0).toFixed(2)}</strong>
                      </div>
                    )}
                    <div className="refunds-calc-row">
                      <span>Disbursal Method:</span>
                      <span>{detailsModal.data.refund.paymentMethod}</span>
                    </div>
                    {detailsModal.data.refund.processingReference && (
                      <div className="refunds-calc-row">
                        <span>Processing Reference:</span>
                        <strong>{detailsModal.data.refund.processingReference}</strong>
                      </div>
                    )}
                  </div>

                  {/* Chronological Audit Timeline */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.9375rem', color: '#0f172a' }}>
                      Chronological Audit Timeline
                    </h4>
                    <div className="refunds-timeline">
                      {(detailsModal.data.timeline || []).map((t, idx) => (
                        <div key={idx} className="refunds-timeline-item">
                          <div className={`refunds-timeline-dot refunds-timeline-dot--${t.event.toLowerCase()}`} />
                          <div className="refunds-timeline-title">{t.title}</div>
                          <div className="refunds-timeline-desc">{t.description}</div>
                          <div className="refunds-timeline-time">
                            {new Date(t.timestamp).toLocaleString()} {t.actor && `• Actor: ${t.actor}`}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="refunds-modal-footer">
              {detailsModal.data?.refund?.status === 'Completed' && (
                <button
                  type="button"
                  className="refunds-btn refunds-btn--primary"
                  onClick={() => handleDownloadPdf(detailsModal.data.refund.refundId)}
                >
                  <Download size={15} />
                  <span>Download Voucher PDF</span>
                </button>
              )}
              <button
                type="button"
                className="refunds-btn refunds-btn--secondary"
                onClick={() => setDetailsModal({ open: false, loading: false, data: null })}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: Approval / Rejection Modal ───────────────────────── */}
      {approvalModal.open && (
        <div className="refunds-modal-overlay">
          <div className="refunds-modal-box">
            <div className="refunds-modal-header">
              <h2>
                {approvalModal.mode === 'approve' ? (
                  <>
                    <ShieldCheck size={20} color="#0891b2" />
                    <span>Approve Refund Request</span>
                  </>
                ) : (
                  <>
                    <XCircle size={20} color="#f43f5e" />
                    <span>Reject Refund Request</span>
                  </>
                )}
              </h2>
              <button
                type="button"
                className="refunds-modal-close"
                onClick={() => setApprovalModal((prev) => ({ ...prev, open: false }))}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitApproval}>
              <div className="refunds-modal-body">
                {approvalModal.refund && (
                  <div className="refunds-calc-box">
                    <div className="refunds-calc-row">
                      <span>Refund Request:</span>
                      <strong>{approvalModal.refund.refundId}</strong>
                    </div>
                    <div className="refunds-calc-row">
                      <span>Patient:</span>
                      <span>{approvalModal.refund.patientName}</span>
                    </div>
                    <div className="refunds-calc-row">
                      <span>Invoice:</span>
                      <span>{approvalModal.refund.invoiceNumber}</span>
                    </div>
                    <div className="refunds-calc-row">
                      <span>Requested Amount:</span>
                      <strong>${(approvalModal.refund.requestedAmount || approvalModal.refund.amount || 0).toFixed(2)}</strong>
                    </div>
                  </div>
                )}

                {approvalModal.mode === 'approve' ? (
                  <>
                    <div className="refunds-form-group">
                      <label htmlFor="app-amt">Approved Refund Amount ($) *</label>
                      <input
                        id="app-amt"
                        type="number"
                        step="0.01"
                        required
                        value={approvalModal.approvedAmount}
                        onChange={(e) => setApprovalModal((prev) => ({ ...prev, approvedAmount: e.target.value }))}
                      />
                    </div>

                    <div className="refunds-form-group">
                      <label htmlFor="app-remarks">Approval Remarks / Supervisor Notes</label>
                      <textarea
                        id="app-remarks"
                        rows={3}
                        placeholder="e.g. Verified appointment cancellation. Approved for cash disbursement."
                        value={approvalModal.remarks}
                        onChange={(e) => setApprovalModal((prev) => ({ ...prev, remarks: e.target.value }))}
                      />
                    </div>
                  </>
                ) : (
                  <div className="refunds-form-group">
                    <label htmlFor="rej-reason">Rejection Reason (Mandatory) *</label>
                    <textarea
                      id="rej-reason"
                      rows={3}
                      required
                      placeholder="Specify reasons why refund cannot be authorized (e.g. Service was rendered, invalid claim)..."
                      value={approvalModal.rejectionReason}
                      onChange={(e) => setApprovalModal((prev) => ({ ...prev, rejectionReason: e.target.value }))}
                    />
                  </div>
                )}
              </div>

              <div className="refunds-modal-footer">
                <button
                  type="button"
                  className="refunds-btn refunds-btn--secondary"
                  onClick={() => setApprovalModal((prev) => ({ ...prev, open: false }))}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`refunds-btn ${approvalModal.mode === 'approve' ? 'refunds-btn--primary' : 'refunds-btn--danger'}`}
                  disabled={approvalModal.submitting}
                >
                  {approvalModal.submitting ? 'Processing...' : approvalModal.mode === 'approve' ? 'Confirm Approval' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 4: Process / Disburse Refund Modal ─────────────────── */}
      {processModal.open && (
        <div className="refunds-modal-overlay">
          <div className="refunds-modal-box">
            <div className="refunds-modal-header">
              <h2>
                <DollarSign size={20} color="#10b981" />
                <span>Process Refund Disbursement</span>
              </h2>
              <button
                type="button"
                className="refunds-modal-close"
                onClick={() => setProcessModal((prev) => ({ ...prev, open: false }))}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitProcess}>
              <div className="refunds-modal-body">
                {processModal.refund && (
                  <div className="refunds-calc-box">
                    <div className="refunds-calc-row">
                      <span>Voucher ID:</span>
                      <strong>{processModal.refund.refundId}</strong>
                    </div>
                    <div className="refunds-calc-row">
                      <span>Beneficiary:</span>
                      <span>{processModal.refund.patientName}</span>
                    </div>
                    <div className="refunds-calc-row refunds-calc-row--highlight" style={{ color: '#047857' }}>
                      <span>Disbursable Amount:</span>
                      <strong>${(processModal.refund.approvedAmount || processModal.refund.amount || 0).toFixed(2)}</strong>
                    </div>
                  </div>
                )}

                <div className="refunds-form-grid">
                  <div className="refunds-form-group">
                    <label htmlFor="proc-method">Disbursement Payment Method</label>
                    <select
                      id="proc-method"
                      value={processModal.paymentMethod}
                      onChange={(e) => setProcessModal((prev) => ({ ...prev, paymentMethod: e.target.value }))}
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="Credit Card">Credit Card</option>
                      <option value="Debit Card">Debit Card</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Online">Online Gateway</option>
                    </select>
                  </div>

                  <div className="refunds-form-group">
                    <label htmlFor="proc-ref">Transaction / UTR Reference #</label>
                    <input
                      id="proc-ref"
                      type="text"
                      placeholder="e.g. UTR-99882200"
                      value={processModal.processingReference}
                      onChange={(e) => setProcessModal((prev) => ({ ...prev, processingReference: e.target.value }))}
                    />
                  </div>
                </div>

                {processModal.paymentMethod === 'Bank Transfer' && (
                  <div className="refunds-form-grid">
                    <div className="refunds-form-group">
                      <label htmlFor="proc-bank">Bank Name</label>
                      <input
                        id="proc-bank"
                        type="text"
                        value={processModal.bankName}
                        onChange={(e) => setProcessModal((prev) => ({ ...prev, bankName: e.target.value }))}
                      />
                    </div>
                    <div className="refunds-form-group">
                      <label htmlFor="proc-acct">Account Last 4</label>
                      <input
                        id="proc-acct"
                        type="text"
                        maxLength={4}
                        placeholder="e.g. 5566"
                        value={processModal.bankAccountLast4}
                        onChange={(e) => setProcessModal((prev) => ({ ...prev, bankAccountLast4: e.target.value }))}
                      />
                    </div>
                  </div>
                )}

                <div className="refunds-form-group">
                  <label htmlFor="proc-counter">Cashier Counter / Station ({user?.name || user?.username || 'Cashier Desk'})</label>
                  <select
                    id="proc-counter"
                    value={processModal.counter}
                    onChange={(e) => setProcessModal((prev) => ({ ...prev, counter: e.target.value }))}
                  >
                    <option value="Counter 1 - Central Billing Desk">Counter 1 - Central Billing Desk</option>
                    <option value="Counter 2 - OPD FastTrack Cashier">Counter 2 - OPD FastTrack Cashier</option>
                    <option value="Counter 3 - IPD Admissions Desk">Counter 3 - IPD Admissions Desk</option>
                    <option value="Counter 4 - Emergency Triage Cashier">Counter 4 - Emergency Triage Cashier</option>
                  </select>
                </div>

                <div className="refunds-form-group">
                  <label htmlFor="proc-notes">Disbursement Notes</label>
                  <textarea
                    id="proc-notes"
                    rows={2}
                    placeholder="e.g. Cash handed to patient at Counter 1."
                    value={processModal.notes}
                    onChange={(e) => setProcessModal((prev) => ({ ...prev, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="refunds-modal-footer">
                <button
                  type="button"
                  className="refunds-btn refunds-btn--secondary"
                  onClick={() => setProcessModal((prev) => ({ ...prev, open: false }))}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="refunds-btn refunds-btn--success"
                  disabled={processModal.submitting}
                >
                  {processModal.submitting ? 'Confirming...' : 'Confirm Disbursement & Complete Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 5: Printable Voucher Modal ─────────────────────────── */}
      {voucherModal.open && voucherModal.refund && (
        <div className="refunds-modal-overlay">
          <div className="refunds-modal-box">
            <div className="refunds-modal-header">
              <h2>
                <Receipt size={20} color="#0891b2" />
                <span>Official Refund Voucher</span>
              </h2>
              <button
                type="button"
                className="refunds-modal-close"
                onClick={() => setVoucherModal({ open: false, refund: null })}
              >
                <X size={20} />
              </button>
            </div>

            <div className="refunds-modal-body">
              <div className="refunds-voucher-preview">
                <div className="refunds-voucher-preview__header">
                  <h3>METROPOLITAN GENERAL HOSPITAL</h3>
                  <p>Official Patient Refund Disbursement Voucher</p>
                </div>

                <div className="refunds-calc-row">
                  <span>Voucher Reference:</span>
                  <strong>{voucherModal.refund.refundReceiptNumber || voucherModal.refund.refundId}</strong>
                </div>
                <div className="refunds-calc-row">
                  <span>Date & Time:</span>
                  <span>{new Date(voucherModal.refund.refundedAt || new Date()).toLocaleString()}</span>
                </div>
                <div className="refunds-calc-row">
                  <span>Patient Beneficiary:</span>
                  <strong>{voucherModal.refund.patientName}</strong>
                </div>
                <div className="refunds-calc-row">
                  <span>Linked Invoice:</span>
                  <span>{voucherModal.refund.invoiceNumber}</span>
                </div>
                <div className="refunds-calc-row">
                  <span>Disbursement Method:</span>
                  <span>{voucherModal.refund.refundMethod || voucherModal.refund.paymentMethod}</span>
                </div>
                {voucherModal.refund.processingReference && (
                  <div className="refunds-calc-row">
                    <span>Reference / UTR:</span>
                    <strong>{voucherModal.refund.processingReference}</strong>
                  </div>
                )}
                <div className="refunds-calc-row refunds-calc-row--highlight" style={{ fontSize: '1rem', color: '#be123c' }}>
                  <span>Total Amount Refunded:</span>
                  <strong>${Number(voucherModal.refund.completedAmount || voucherModal.refund.amount || 0).toFixed(2)}</strong>
                </div>

                <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b' }}>
                  <div>Cashier: {voucherModal.refund.processedBy || 'Billing Staff'}</div>
                  <div>Status: COMPLETED</div>
                </div>
              </div>
            </div>

            <div className="refunds-modal-footer">
              <button
                type="button"
                className="refunds-btn refunds-btn--secondary"
                onClick={() => window.print()}
              >
                <Printer size={15} />
                <span>Print Voucher</span>
              </button>
              <button
                type="button"
                className="refunds-btn refunds-btn--primary"
                onClick={() => handleDownloadPdf(voucherModal.refund.refundId)}
              >
                <Download size={15} />
                <span>Download PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
