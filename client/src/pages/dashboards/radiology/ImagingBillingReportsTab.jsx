/**
 * Imaging Billing & Reports Tab (Page 6 of 7)
 * 
 * Radiology Financial Management & Global HMS Billing Integration:
 * - 11 Persisted real-time Billing KPIs (Revenue, Collected, Outstanding, Refunds, Overdue, Modality)
 * - 19+ Column Comprehensive Diagnostic Imaging Billing Worklist with Multi-Criteria Filtering
 * - Dedicated Outstanding & Overdue Accounts Manager with automated payment reminders
 * - Financial Reports & Analytics (Modality breakdown, daily revenue trends, procedure-wise distribution, ageing analysis)
 * - Single-source invoice generation linked to HospitalSetting configured services & charges
 * - Multi-method payment collection (Cash, Card, UPI, Bank Transfer, Insurance) with receipt generation
 * - Strict refund processing enforcing eligible paid balance boundaries and audit lineage
 * - Authorized discounts & adjustments with mandatory clinical/administrative justifications
 * - Comprehensive 5-tab Details Drawer (Summary, Line Items, Payments, Refunds, Audit Trail)
 * - Printable official branded Invoice & Receipt modal with print media stylesheet
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CreditCard,
  DollarSign,
  TrendingUp,
  Download,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  Printer,
  FileText,
  Layers,
  ChevronRight,
  Calendar,
  Building,
  User,
  ShieldAlert,
  ArrowUpRight,
  ArrowDownLeft,
  RotateCcw,
  Tag,
  Bell,
  Ban,
  Receipt,
  ExternalLink,
  ChevronDown,
  Filter,
  BarChart2,
  PieChart,
  ListFilter,
  Eye,
  Check,
} from 'lucide-react';
import { radiologyService } from '../../../services/radiology.service';

export default function ImagingBillingReportsTab({ onNavigateTab }) {
  // Navigation sub-tabs
  const [activeSubTab, setActiveSubTab] = useState('invoices'); // 'invoices' | 'outstanding' | 'analytics' | 'unbilled'

  // Data state
  const [invoices, setInvoices] = useState([]);
  const [unbilledStudies, setUnbilledStudies] = useState([]);
  const [configuredServices, setConfiguredServices] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [currencySymbol, setCurrencySymbol] = useState('$');
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 11 Dynamic Summary KPIs
  const [summary, setSummary] = useState({
    totalRevenue: 0,
    todayRevenue: 0,
    thisMonthRevenue: 0,
    totalInvoices: 0,
    paidInvoices: 0,
    partiallyPaidInvoices: 0,
    unpaidInvoices: 0,
    overdueInvoices: 0,
    pendingPayments: 0,
    refundsCount: 0,
    totalRefundAmount: 0,
    outstandingAmount: 0,
    totalBilled: 0,
    totalPaid: 0,
    collectionRate: 100,
    modalityRevenue: {},
  });

  // Filters & Search
  const [search, setSearch] = useState('');
  const [cardFilter, setCardFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [modalityFilter, setModalityFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [dateRangePreset, setDateRangePreset] = useState('all'); // 'today' | 'week' | 'month' | 'all' | 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [order, setOrder] = useState('desc');

  // Modals & Drawers
  const [detailsDrawerInvoice, setDetailsDrawerInvoice] = useState(null);
  const [detailsTab, setDetailsTab] = useState('summary'); // 'summary' | 'items' | 'payments' | 'refunds' | 'audit'

  // Create Invoice Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedStudyForInvoice, setSelectedStudyForInvoice] = useState(null);
  const [invoiceForm, setInvoiceForm] = useState({
    selectedServiceCode: '',
    basePrice: 150,
    contrastFee: 0,
    interpretationFee: 50,
    discountAmount: 0,
    discountReason: '',
    taxRate: 0,
    paymentStatus: 'Pending',
    paymentMethod: 'Cash',
    dueDate: '',
    notes: '',
  });
  const [submittingInvoice, setSubmittingInvoice] = useState(false);

  // Record Payment Modal
  const [paymentModalInvoice, setPaymentModalInvoice] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentMethod: 'Cash',
    transactionId: '',
    notes: '',
  });
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Refund Modal
  const [refundModalInvoice, setRefundModalInvoice] = useState(null);
  const [refundForm, setRefundForm] = useState({
    amount: '',
    reason: '',
    paymentMethod: 'Cash',
    notes: '',
  });
  const [submittingRefund, setSubmittingRefund] = useState(false);

  // Discount Modal
  const [discountModalInvoice, setDiscountModalInvoice] = useState(null);
  const [discountForm, setDiscountForm] = useState({
    discountAmount: '',
    discountType: 'fixed',
    reason: '',
    notes: '',
  });
  const [submittingDiscount, setSubmittingDiscount] = useState(false);

  // Cancel Invoice Modal
  const [cancelModalInvoice, setCancelModalInvoice] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  // Print Modals
  const [printInvoiceData, setPrintInvoiceData] = useState(null);
  const [printReceiptData, setPrintReceiptData] = useState(null);

  // Feedback notifications
  const [successBanner, setSuccessBanner] = useState('');

  // ── Fetch Main Billing Data ──────────────────────────────────────
  const loadBillingData = useCallback(() => {
    setLoading(true);
    setError('');

    // Compute effective dates from preset
    let effStart = startDate;
    let effEnd = endDate;
    const now = new Date();
    if (dateRangePreset === 'today') {
      effStart = now.toISOString().slice(0, 10);
      effEnd = now.toISOString().slice(0, 10);
    } else if (dateRangePreset === 'week') {
      const d = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
      effStart = d.toISOString().slice(0, 10);
      effEnd = now.toISOString().slice(0, 10);
    } else if (dateRangePreset === 'month') {
      const d = new Date(now.getFullYear(), now.getMonth(), 1);
      effStart = d.toISOString().slice(0, 10);
      effEnd = now.toISOString().slice(0, 10);
    }

    Promise.all([
      radiologyService.getBillingInvoices({
        search: search.trim() || undefined,
        cardFilter: cardFilter || undefined,
        paymentStatus: activeSubTab === 'outstanding' ? undefined : (paymentStatusFilter !== 'all' ? paymentStatusFilter : undefined),
        outstanding: activeSubTab === 'outstanding' ? 'true' : undefined,
        modality: modalityFilter !== 'all' ? modalityFilter : undefined,
        branch: branchFilter !== 'all' ? branchFilter : undefined,
        startDate: effStart || undefined,
        endDate: effEnd || undefined,
        sortBy,
        order,
        page: pagination.page,
        limit: pagination.limit,
      }),
      radiologyService.getBillingSummary({
        branch: branchFilter !== 'all' ? branchFilter : undefined,
        startDate: effStart || undefined,
        endDate: effEnd || undefined,
      }),
      radiologyService.getStudies({ status: 'Completed' }),
      radiologyService.getConfiguredServices(),
      radiologyService.getBillingAnalytics({ branch: branchFilter !== 'all' ? branchFilter : undefined }),
    ])
      .then(([invRes, sumRes, studiesRes, svcRes, anaRes]) => {
        const invRaw = invRes?.data?.data || invRes?.data;
        const invList = Array.isArray(invRaw) ? invRaw : (invRaw?.invoices || []);
        const pag = invRes?.pagination || invRes?.data?.pagination || invRaw?.pagination || { total: invList.length, page: 1, limit: 15, pages: 1 };
        const sumRaw = sumRes?.data?.data || sumRes?.data || {};
        const sumData = sumRaw?.summary || sumRaw || {};
        const stRaw = studiesRes?.data?.data || studiesRes?.data;
        const stList = Array.isArray(stRaw) ? stRaw : (stRaw?.studies || []);
        const svcRaw = svcRes?.data?.data || svcRes?.data;
        const svcs = Array.isArray(svcRaw) ? svcRaw : (svcRaw?.services || []);
        const ana = anaRes?.data?.data || anaRes?.data || null;

        setInvoices(invList);
        setPagination(pag);
        setSummary({
          totalRevenue: sumData.totalRevenue || 0,
          todayRevenue: sumData.todayRevenue || 0,
          thisMonthRevenue: sumData.thisMonthRevenue || 0,
          totalInvoices: sumData.totalInvoices || invList.length,
          paidInvoices: sumData.paidInvoices || 0,
          partiallyPaidInvoices: sumData.partiallyPaidInvoices || 0,
          unpaidInvoices: sumData.unpaidInvoices || 0,
          overdueInvoices: sumData.overdueInvoices || 0,
          pendingPayments: sumData.pendingPayments || 0,
          refundsCount: sumData.refundsCount || 0,
          totalRefundAmount: sumData.totalRefundAmount || 0,
          outstandingAmount: sumData.outstandingAmount || 0,
          totalBilled: sumData.totalBilled || 0,
          totalPaid: sumData.totalPaid || 0,
          collectionRate: sumData.collectionRate || 100,
          modalityRevenue: sumData.modalityRevenue || sumData.modalityTotals || {},
        });
        setUnbilledStudies(stList.filter((s) => !s.bill && (!s.billingStatus || s.billingStatus === 'Unbilled')));
        setConfiguredServices(svcs);
        setAnalyticsData(ana);
        if (svcRes.data?.currencySymbol) setCurrencySymbol(svcRes.data.currencySymbol);
      })
      .catch((err) => {
        console.error('Failed to load imaging billing records:', err);
        setError(err.response?.data?.message || 'Failed to fetch imaging billing records.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [
    activeSubTab,
    search,
    cardFilter,
    paymentStatusFilter,
    modalityFilter,
    branchFilter,
    dateRangePreset,
    startDate,
    endDate,
    sortBy,
    order,
    pagination.page,
    pagination.limit,
  ]);

  useEffect(() => {
    loadBillingData();
  }, [loadBillingData]);

  // Handle Quick Filter click on KPI Card
  const handleCardFilterClick = (filterKey) => {
    if (cardFilter === filterKey) {
      setCardFilter('');
    } else {
      setCardFilter(filterKey);
      if (activeSubTab === 'analytics' || activeSubTab === 'unbilled') {
        setActiveSubTab('invoices');
      }
    }
  };

  // ── Invoice Generation Action ────────────────────────────────────
  const handleSelectServiceChange = (code) => {
    const svc = configuredServices.find((s) => s.code === code);
    if (svc) {
      setInvoiceForm((prev) => ({
        ...prev,
        selectedServiceCode: svc.code,
        basePrice: svc.charge,
      }));
    }
  };

  const handleCreateInvoiceSubmit = async (e) => {
    e.preventDefault();
    if (!selectedStudyForInvoice) {
      alert('Please select an unbilled imaging study.');
      return;
    }
    setSubmittingInvoice(true);
    try {
      const base = Number(invoiceForm.basePrice || 0);
      const contrast = Number(invoiceForm.contrastFee || 0);
      const interp = Number(invoiceForm.interpretationFee || 0);
      const subtotal = base + contrast + interp;

      const items = [
        {
          description: `${selectedStudyForInvoice.examinationName || selectedStudyForInvoice.procedureName || 'Diagnostic Examination'} (${selectedStudyForInvoice.modality})`,
          category: 'Radiology',
          unitPrice: base,
          quantity: 1,
          totalPrice: base,
        },
        ...(contrast > 0
          ? [
              {
                description: 'IV Non-Ionic Contrast Media Administration',
                category: 'Radiology',
                unitPrice: contrast,
                quantity: 1,
                totalPrice: contrast,
              },
            ]
          : []),
        ...(interp > 0
          ? [
              {
                description: 'Consultant Radiologist Professional Interpretation Fee',
                category: 'Radiology',
                unitPrice: interp,
                quantity: 1,
                totalPrice: interp,
              },
            ]
          : []),
      ];

      await radiologyService.createInvoice({
        reportId: selectedStudyForInvoice._id || selectedStudyForInvoice.id,
        items,
        amount: subtotal,
        discount: Number(invoiceForm.discountAmount || 0),
        discountReason: invoiceForm.discountReason,
        paymentStatus: invoiceForm.paymentStatus,
        paymentMethod: invoiceForm.paymentMethod,
        dueDate: invoiceForm.dueDate || undefined,
        notes: invoiceForm.notes,
      });

      setShowCreateModal(false);
      setSelectedStudyForInvoice(null);
      setSuccessBanner('Official imaging invoice generated and synchronized with Global Billing.');
      setTimeout(() => setSuccessBanner(''), 5000);
      loadBillingData();
    } catch (err) {
      console.error('Error generating invoice:', err);
      alert(err.response?.data?.message || 'Error generating invoice.');
    } finally {
      setSubmittingInvoice(false);
    }
  };

  // ── Record Payment Action ────────────────────────────────────────
  const handleRecordPaymentSubmit = async (e) => {
    e.preventDefault();
    if (!paymentModalInvoice) return;
    const payAmt = parseFloat(paymentForm.amount);
    if (isNaN(payAmt) || payAmt <= 0) {
      alert('Please enter a valid payment amount greater than zero.');
      return;
    }
    setSubmittingPayment(true);
    try {
      await radiologyService.recordBillingPayment({
        invoiceId: paymentModalInvoice._id || paymentModalInvoice.id,
        amount: payAmt,
        paymentMethod: paymentForm.paymentMethod,
        transactionId: paymentForm.transactionId,
        notes: paymentForm.notes,
      });

      setPaymentModalInvoice(null);
      setSuccessBanner(`Payment of ${currencySymbol}${payAmt.toFixed(2)} recorded successfully.`);
      setTimeout(() => setSuccessBanner(''), 5000);
      loadBillingData();
    } catch (err) {
      console.error('Error recording payment:', err);
      alert(err.response?.data?.message || 'Error recording payment.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  // ── Process Refund Action ────────────────────────────────────────
  const handleProcessRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundModalInvoice) return;
    const refAmt = parseFloat(refundForm.amount);
    if (isNaN(refAmt) || refAmt <= 0) {
      alert('Please enter a valid refund amount.');
      return;
    }
    if (!refundForm.reason.trim()) {
      alert('Mandatory reason for refund is required.');
      return;
    }
    setSubmittingRefund(true);
    try {
      await radiologyService.processBillingRefund(refundModalInvoice._id || refundModalInvoice.id, {
        amount: refAmt,
        reason: refundForm.reason.trim(),
        paymentMethod: refundForm.paymentMethod,
        notes: refundForm.notes,
      });

      setRefundModalInvoice(null);
      setSuccessBanner(`Refund of ${currencySymbol}${refAmt.toFixed(2)} processed successfully.`);
      setTimeout(() => setSuccessBanner(''), 5000);
      loadBillingData();
    } catch (err) {
      console.error('Error processing refund:', err);
      alert(err.response?.data?.message || 'Error processing refund.');
    } finally {
      setSubmittingRefund(false);
    }
  };

  // ── Apply Discount Action ────────────────────────────────────────
  const handleApplyDiscountSubmit = async (e) => {
    e.preventDefault();
    if (!discountModalInvoice) return;
    const dVal = parseFloat(discountForm.discountAmount);
    if (isNaN(dVal) || dVal <= 0) {
      alert('Please enter a valid discount amount.');
      return;
    }
    if (!discountForm.reason.trim()) {
      alert('Mandatory clinical or administrative justification required.');
      return;
    }
    setSubmittingDiscount(true);
    try {
      await radiologyService.applyBillingDiscount(discountModalInvoice._id || discountModalInvoice.id, {
        discountAmount: dVal,
        discountType: discountForm.discountType,
        reason: discountForm.reason.trim(),
        notes: discountForm.notes,
      });

      setDiscountModalInvoice(null);
      setSuccessBanner('Authorized discount applied and invoice recalculated.');
      setTimeout(() => setSuccessBanner(''), 5000);
      loadBillingData();
    } catch (err) {
      console.error('Error applying discount:', err);
      alert(err.response?.data?.message || 'Error applying discount.');
    } finally {
      setSubmittingDiscount(false);
    }
  };

  // ── Cancel Invoice Action ────────────────────────────────────────
  const handleCancelInvoiceSubmit = async (e) => {
    e.preventDefault();
    if (!cancelModalInvoice) return;
    if (!cancelReason.trim()) {
      alert('Mandatory cancellation reason is required.');
      return;
    }
    setSubmittingCancel(true);
    try {
      await radiologyService.cancelBillingInvoice(cancelModalInvoice._id || cancelModalInvoice.id, {
        cancellationReason: cancelReason.trim(),
      });

      setCancelModalInvoice(null);
      setCancelReason('');
      setSuccessBanner('Invoice cancelled and study reset to unbilled status.');
      setTimeout(() => setSuccessBanner(''), 5000);
      loadBillingData();
    } catch (err) {
      console.error('Error cancelling invoice:', err);
      alert(err.response?.data?.message || 'Error cancelling invoice.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  // ── Send Payment Reminder ────────────────────────────────────────
  const handleSendReminder = async (inv) => {
    try {
      await radiologyService.sendPaymentReminder(inv._id || inv.id, {
        channel: 'Email',
        notes: 'Automated statement reminder dispatched',
      });
      setSuccessBanner(`Payment reminder sent to ${inv.patientName} for invoice ${inv.invoiceNumber}.`);
      setTimeout(() => setSuccessBanner(''), 5000);
      loadBillingData();
    } catch (err) {
      console.error('Error sending reminder:', err);
      alert(err.response?.data?.message || 'Failed to send reminder.');
    }
  };

  // ── Print Invoice / Receipt ──────────────────────────────────────
  const handleOpenPrintInvoice = async (inv) => {
    try {
      const res = await radiologyService.getBillingInvoicePrint(inv._id || inv.id);
      setPrintInvoiceData(res?.data?.data || res?.data || null);
    } catch (err) {
      console.error('Error fetching print invoice:', err);
      alert('Failed to load printable invoice.');
    }
  };

  const handleOpenPrintReceipt = async (inv, receiptId) => {
    try {
      const rId = receiptId || inv.paymentHistory?.[0]?._id || inv.paymentHistory?.[0]?.receiptNumber;
      if (!rId) {
        alert('No payment receipt available for this invoice yet.');
        return;
      }
      const res = await radiologyService.getBillingReceiptPrint(inv._id || inv.id, rId);
      setPrintReceiptData(res?.data?.data || res?.data || null);
    } catch (err) {
      console.error('Error fetching print receipt:', err);
      alert('Failed to load printable receipt.');
    }
  };

  // ── Export CSV Ledger ────────────────────────────────────────────
  const exportCSV = () => {
    if (!invoices.length) {
      alert('No invoice records to export.');
      return;
    }
    const headers = [
      'Invoice Number',
      'Date',
      'Due Date',
      'Patient Name',
      'Patient ID / MRN',
      'Request ID',
      'Study ID',
      'Modality',
      'Procedure',
      'Branch',
      'Total Billed ($)',
      'Discount ($)',
      'Tax ($)',
      'Net Amount ($)',
      'Paid ($)',
      'Refunded ($)',
      'Outstanding ($)',
      'Payment Status',
      'Invoice Status',
    ];
    const rows = invoices.map((b) => [
      b.invoiceNumber || 'N/A',
      b.billDate ? new Date(b.billDate).toLocaleDateString() : 'N/A',
      b.dueDate ? new Date(b.dueDate).toLocaleDateString() : 'N/A',
      `"${b.patientName || 'Patient'}"`,
      b.patientId || 'N/A',
      b.requestId || 'N/A',
      b.studyId || 'N/A',
      b.modality || 'Radiology',
      `"${b.procedureName || 'Procedure'}"`,
      b.branch || 'MAIN-01',
      b.totalAmount || 0,
      b.discount || 0,
      b.tax || 0,
      b.netAmount || 0,
      b.paidAmount || 0,
      b.refundAmount || 0,
      b.outstandingAmount || 0,
      b.paymentStatus || 'Pending',
      b.invoiceStatus || 'Issued',
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Radiology_Billing_Ledger_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="lab-container">
      {/* ── Page Header ── */}
      <div className="lab-header">
        <div className="lab-header-left">
          <div className="rad-header-badge" style={{ color: '#0891b2', background: 'rgba(8,145,178,0.1)' }}>
            <CreditCard size={13} />
            <span>GLOBAL BILLING & PAYMENTS INTEGRATION</span>
          </div>
          <h1 className="lab-header-title" style={{ color: '#0f172a' }}>Imaging Billing & Reports</h1>
          <p className="lab-header-subtitle">
            Diagnostic imaging revenue ledger, automated service invoicing, collections, refunds, and financial reporting.
          </p>
        </div>
        <div className="lab-header-actions" style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            className="lab-btn lab-btn-primary"
            style={{ background: '#0891b2', borderColor: '#0e7490', color: '#fff' }}
            onClick={() => {
              setSelectedStudyForInvoice(unbilledStudies[0] || null);
              setShowCreateModal(true);
            }}
          >
            <Plus size={15} />
            <span>Create Invoice</span>
          </button>
        </div>
      </div>

      {/* ── Success Alert Banner ── */}
      {successBanner && (
        <div className="lab-alert-banner" style={{ background: '#ecfdf5', borderColor: '#a7f3d0', color: '#065f46', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1rem', borderRadius: '8px' }}>
          <CheckCircle2 size={18} color="#059669" />
          <span style={{ fontWeight: 600 }}>{successBanner}</span>
        </div>
      )}

      {/* ── Error Banner ── */}
      {error && (
        <div className="lab-alert-banner lab-alert-banner-error" style={{ marginBottom: '1.25rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
          <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={loadBillingData} style={{ marginLeft: 'auto' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── 11 Dynamic Financial KPI Summary Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem', marginBottom: '1.5rem' }}>
        {/* Card 1: Total Revenue */}
        <div
          className={`lab-card ${cardFilter === 'revenue' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('revenue')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #0891b2', transition: 'all 0.2s', background: cardFilter === 'revenue' ? '#f0fdfa' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Total Revenue</span>
            <div style={{ background: 'rgba(8,145,178,0.1)', color: '#0891b2', padding: '0.35rem', borderRadius: '6px' }}>
              <DollarSign size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', margin: '0.25rem 0' }}>
            {currencySymbol}{Math.round(summary.totalRevenue).toLocaleString()}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Net collections after refunds</span>
        </div>

        {/* Card 2: Today's Revenue */}
        <div
          className={`lab-card ${cardFilter === 'todayRevenue' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('todayRevenue')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #10b981', transition: 'all 0.2s', background: cardFilter === 'todayRevenue' ? '#f0fdf4' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Today's Revenue</span>
            <div style={{ background: 'rgba(16,185,129,0.1)', color: '#10b981', padding: '0.35rem', borderRadius: '6px' }}>
              <ArrowUpRight size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10b981', margin: '0.25rem 0' }}>
            {currencySymbol}{Math.round(summary.todayRevenue).toLocaleString()}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Collected today</span>
        </div>

        {/* Card 3: This Month's Revenue */}
        <div
          className={`lab-card ${cardFilter === 'thisMonthRevenue' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('thisMonthRevenue')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #0284c7', transition: 'all 0.2s', background: cardFilter === 'thisMonthRevenue' ? '#f0f9ff' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>This Month</span>
            <div style={{ background: 'rgba(2,132,199,0.1)', color: '#0284c7', padding: '0.35rem', borderRadius: '6px' }}>
              <Calendar size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0284c7', margin: '0.25rem 0' }}>
            {currencySymbol}{Math.round(summary.thisMonthRevenue).toLocaleString()}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Current calendar month</span>
        </div>

        {/* Card 4: Total Invoices */}
        <div
          className={`lab-card ${cardFilter === 'total' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('total')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #6366f1', transition: 'all 0.2s', background: cardFilter === 'total' ? '#eef2ff' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Total Invoices</span>
            <div style={{ background: 'rgba(99,102,241,0.1)', color: '#6366f1', padding: '0.35rem', borderRadius: '6px' }}>
              <FileText size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', margin: '0.25rem 0' }}>
            {summary.totalInvoices}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Total billed amount: {currencySymbol}{Math.round(summary.totalBilled).toLocaleString()}</span>
        </div>

        {/* Card 5: Paid Invoices */}
        <div
          className={`lab-card ${cardFilter === 'paid' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('paid')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #10b981', transition: 'all 0.2s', background: cardFilter === 'paid' ? '#f0fdf4' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Paid Invoices</span>
            <div style={{ background: 'rgba(16,185,129,0.1)', color: '#10b981', padding: '0.35rem', borderRadius: '6px' }}>
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10b981', margin: '0.25rem 0' }}>
            {summary.paidInvoices}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Efficiency: {summary.collectionRate}%</span>
        </div>

        {/* Card 6: Partially Paid Invoices */}
        <div
          className={`lab-card ${cardFilter === 'partiallyPaid' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('partiallyPaid')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #f59e0b', transition: 'all 0.2s', background: cardFilter === 'partiallyPaid' ? '#fffbeb' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Partially Paid</span>
            <div style={{ background: 'rgba(245,158,11,0.1)', color: '#f59e0b', padding: '0.35rem', borderRadius: '6px' }}>
              <Clock size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#f59e0b', margin: '0.25rem 0' }}>
            {summary.partiallyPaidInvoices}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Partial installments paid</span>
        </div>

        {/* Card 7: Unpaid Invoices */}
        <div
          className={`lab-card ${cardFilter === 'unpaid' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('unpaid')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #ef4444', transition: 'all 0.2s', background: cardFilter === 'unpaid' ? '#fef2f2' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Unpaid Invoices</span>
            <div style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', padding: '0.35rem', borderRadius: '6px' }}>
              <AlertCircle size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#ef4444', margin: '0.25rem 0' }}>
            {summary.unpaidInvoices}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Zero payment collected</span>
        </div>

        {/* Card 8: Overdue Invoices */}
        <div
          className={`lab-card ${cardFilter === 'overdue' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('overdue')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #b91c1c', transition: 'all 0.2s', background: cardFilter === 'overdue' ? '#fff1f2' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#b91c1c' }}>Overdue Invoices</span>
            <div style={{ background: 'rgba(185,28,28,0.1)', color: '#b91c1c', padding: '0.35rem', borderRadius: '6px' }}>
              <ShieldAlert size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#b91c1c', margin: '0.25rem 0' }}>
            {summary.overdueInvoices}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#b91c1c' }}>Past scheduled due date</span>
        </div>

        {/* Card 9: Pending Payments */}
        <div
          className={`lab-card ${cardFilter === 'pending' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('pending')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #8b5cf6', transition: 'all 0.2s', background: cardFilter === 'pending' ? '#f5f3ff' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Pending Payments</span>
            <div style={{ background: 'rgba(139,92,246,0.1)', color: '#8b5cf6', padding: '0.35rem', borderRadius: '6px' }}>
              <Clock size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#8b5cf6', margin: '0.25rem 0' }}>
            {summary.pendingPayments}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Awaiting patient settlement</span>
        </div>

        {/* Card 10: Refunds */}
        <div
          className={`lab-card ${cardFilter === 'refunds' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('refunds')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #ea580c', transition: 'all 0.2s', background: cardFilter === 'refunds' ? '#fff7ed' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Refunds</span>
            <div style={{ background: 'rgba(234,88,12,0.1)', color: '#ea580c', padding: '0.35rem', borderRadius: '6px' }}>
              <RotateCcw size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#ea580c', margin: '0.25rem 0' }}>
            {currencySymbol}{Math.round(summary.totalRefundAmount).toLocaleString()}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>{summary.refundsCount} refund actions</span>
        </div>

        {/* Card 11: Outstanding Amount */}
        <div
          className={`lab-card ${cardFilter === 'outstanding' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardFilterClick('outstanding')}
          style={{ padding: '1rem', cursor: 'pointer', borderLeft: '4px solid #d97706', transition: 'all 0.2s', background: cardFilter === 'outstanding' ? '#fffbeb' : '#fff' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Outstanding Amount</span>
            <div style={{ background: 'rgba(217,119,6,0.1)', color: '#d97706', padding: '0.35rem', borderRadius: '6px' }}>
              <TrendingUp size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#d97706', margin: '0.25rem 0' }}>
            {currencySymbol}{Math.round(summary.outstandingAmount).toLocaleString()}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Total receivables pending</span>
        </div>
      </div>

      {/* ── Sub-navigation Tabs ── */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid #e2e8f0', marginBottom: '1.25rem' }}>
        <button
          className={`rad-subnav-btn ${activeSubTab === 'invoices' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('invoices')}
        >
          <CreditCard size={15} />
          <span>Billing Invoices ({pagination.total})</span>
        </button>
        <button
          className={`rad-subnav-btn ${activeSubTab === 'outstanding' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('outstanding')}
        >
          <AlertCircle size={15} />
          <span>Outstanding & Overdue ({summary.pendingPayments})</span>
        </button>
        <button
          className={`rad-subnav-btn ${activeSubTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('analytics')}
        >
          <BarChart2 size={15} />
          <span>Financial Reports & Analytics</span>
        </button>
        <button
          className={`rad-subnav-btn ${activeSubTab === 'unbilled' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('unbilled')}
        >
          <Clock size={15} />
          <span>Unbilled Completed Studies ({unbilledStudies.length})</span>
        </button>
      </div>

      {/* ── FILTER TOOLBAR ── */}
      {activeSubTab !== 'analytics' && activeSubTab !== 'unbilled' && (
        <div className="lab-card" style={{ marginBottom: '1.25rem', padding: '0.85rem' }}>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Search Input */}
            <div style={{ flex: '1 1 220px', position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search invoice #, patient, request, study..."
                className="lab-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: '100%', paddingLeft: '2rem', fontSize: '0.85rem' }}
              />
            </div>

            {/* Modality Filter */}
            <div style={{ minWidth: '130px' }}>
              <select className="lab-select" value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value)} style={{ fontSize: '0.85rem', width: '100%' }}>
                <option value="all">All Modalities</option>
                <option value="X-Ray">X-Ray</option>
                <option value="CT Scan">CT Scan</option>
                <option value="MRI">MRI</option>
                <option value="Ultrasound">Ultrasound</option>
                <option value="Mammography">Mammography</option>
                <option value="PET Scan">PET-CT</option>
              </select>
            </div>

            {/* Payment Status Filter (if not outstanding tab) */}
            {activeSubTab !== 'outstanding' && (
              <div style={{ minWidth: '140px' }}>
                <select className="lab-select" value={paymentStatusFilter} onChange={(e) => setPaymentStatusFilter(e.target.value)} style={{ fontSize: '0.85rem', width: '100%' }}>
                  <option value="all">All Statuses</option>
                  <option value="Paid">Fully Paid</option>
                  <option value="Partially Paid">Partially Paid</option>
                  <option value="Unpaid">Unpaid</option>
                  <option value="Pending">Pending</option>
                  <option value="Overdue">Overdue</option>
                  <option value="Refunded">Refunded</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
            )}

            {/* Date Range Preset */}
            <div style={{ minWidth: '130px' }}>
              <select className="lab-select" value={dateRangePreset} onChange={(e) => setDateRangePreset(e.target.value)} style={{ fontSize: '0.85rem', width: '100%' }}>
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="week">Past 7 Days</option>
                <option value="month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>

            {dateRangePreset === 'custom' && (
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <input
                  type="date"
                  className="lab-input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  style={{ fontSize: '0.8rem', padding: '0.35rem' }}
                />
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>to</span>
                <input
                  type="date"
                  className="lab-input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={{ fontSize: '0.8rem', padding: '0.35rem' }}
                />
              </div>
            )}

            {/* Branch Filter */}
            <div style={{ minWidth: '120px' }}>
              <select className="lab-select" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} style={{ fontSize: '0.85rem', width: '100%' }}>
                <option value="all">All Branches</option>
                <option value="MAIN-01">Main Hospital (MAIN-01)</option>
                <option value="NORTH-02">North Wing (NORTH-02)</option>
              </select>
            </div>

            {/* Clear Filters Button */}
            {(cardFilter || search || paymentStatusFilter !== 'all' || modalityFilter !== 'all' || branchFilter !== 'all' || dateRangePreset !== 'all') && (
              <button
                className="lab-btn lab-btn-sm lab-btn-secondary"
                onClick={() => {
                  setSearch('');
                  setCardFilter('');
                  setPaymentStatusFilter('all');
                  setModalityFilter('all');
                  setBranchFilter('all');
                  setDateRangePreset('all');
                  setStartDate('');
                  setEndDate('');
                }}
                style={{ fontSize: '0.8rem' }}
              >
                <X size={12} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 1 & 2: INVOICES WORKLIST / OUTSTANDING WORKLIST ── */}
      {(activeSubTab === 'invoices' || activeSubTab === 'outstanding') && (
        <div className="lab-card">
          <div className="lab-table-container">
            {loading ? (
              <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
                <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 0.75rem' }} />
                <p>Loading imaging financial ledger...</p>
              </div>
            ) : invoices.length === 0 ? (
              <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
                <CreditCard size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
                <p style={{ fontWeight: 600, color: '#334155', fontSize: '1rem' }}>No billing invoices match criteria.</p>
                <p style={{ fontSize: '0.85rem' }}>Adjust your filters or generate a new invoice for completed studies.</p>
              </div>
            ) : (
              <table className="lab-table" style={{ fontSize: '0.85rem' }}>
                <thead>
                  <tr>
                    <th>Invoice ID</th>
                    <th>Patient</th>
                    <th>Request ID</th>
                    <th>Study ID</th>
                    <th>Modality</th>
                    <th>Procedure / Service</th>
                    <th>Invoice Date</th>
                    <th>Due Date</th>
                    <th>Net Amount</th>
                    <th>Paid Amount</th>
                    <th>Outstanding</th>
                    <th>Payment Status</th>
                    <th>Invoice Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => {
                    const isPaid = inv.paymentStatus === 'Paid';
                    const isPartial = inv.paymentStatus === 'Partially Paid';
                    const isRefunded = inv.paymentStatus === 'Refunded' || inv.paymentStatus === 'Partially Refunded';
                    const isCancelled = inv.paymentStatus === 'Cancelled';

                    return (
                      <tr key={inv._id || inv.id}>
                        {/* 1. Invoice ID */}
                        <td>
                          <button
                            onClick={() => {
                              setDetailsDrawerInvoice(inv);
                              setDetailsTab('summary');
                            }}
                            className="font-mono"
                            style={{ background: 'none', border: 'none', color: '#0891b2', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                          >
                            {inv.invoiceNumber}
                          </button>
                        </td>

                        {/* 2. Patient */}
                        <td>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{inv.patientName}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>MRN: {inv.patientId}</div>
                        </td>

                        {/* 3. Request ID */}
                        <td>
                          <span className="font-mono text-xs" style={{ color: '#475569' }}>
                            {inv.requestId || 'N/A'}
                          </span>
                        </td>

                        {/* 4. Study ID */}
                        <td>
                          <span className="font-mono text-xs" style={{ color: '#475569' }}>
                            {inv.studyId || 'N/A'}
                          </span>
                        </td>

                        {/* 5. Modality */}
                        <td>
                          <span className="rad-badge-modality" style={{ background: '#f1f5f9', color: '#334155', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                            {inv.modality || 'Radiology'}
                          </span>
                        </td>

                        {/* 6. Procedure / Service */}
                        <td>
                          <div style={{ fontWeight: 500, maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={inv.procedureName}>
                            {inv.procedureName}
                          </div>
                        </td>

                        {/* 7. Invoice Date */}
                        <td style={{ color: '#64748b', fontSize: '0.8rem' }}>
                          {inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                        </td>

                        {/* 8. Due Date */}
                        <td style={{ fontSize: '0.8rem' }}>
                          <span style={{ color: inv.isOverdue ? '#b91c1c' : '#64748b', fontWeight: inv.isOverdue ? 700 : 400 }}>
                            {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'N/A'}
                          </span>
                          {inv.isOverdue && (
                            <span style={{ display: 'block', fontSize: '0.7rem', color: '#b91c1c' }}>
                              ({inv.daysOverdue}d overdue)
                            </span>
                          )}
                        </td>

                        {/* 9. Net Amount */}
                        <td>
                          <strong style={{ color: '#0f172a' }}>{currencySymbol}{inv.netAmount.toFixed(2)}</strong>
                        </td>

                        {/* 10. Paid Amount */}
                        <td style={{ color: '#10b981', fontWeight: 600 }}>
                          {currencySymbol}{inv.paidAmount.toFixed(2)}
                        </td>

                        {/* 11. Outstanding Amount */}
                        <td>
                          <strong style={{ color: inv.outstandingAmount > 0 ? '#b91c1c' : '#64748b' }}>
                            {currencySymbol}{inv.outstandingAmount.toFixed(2)}
                          </strong>
                        </td>

                        {/* 12. Payment Status */}
                        <td>
                          <span className={`lab-badge ${
                            isPaid ? 'lab-badge-success' : isPartial ? 'lab-badge-warning' : isRefunded ? 'lab-badge-warning' : isCancelled ? 'lab-badge-secondary' : 'lab-badge-danger'
                          }`}>
                            {inv.paymentStatus.toUpperCase()}
                          </span>
                        </td>

                        {/* 13. Invoice Status */}
                        <td>
                          <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600 }}>
                            {inv.invoiceStatus || 'Issued'}
                          </span>
                        </td>

                        {/* 14. Actions */}
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                            {/* Record Payment Button */}
                            {!isPaid && !isCancelled && (
                              <button
                                className="lab-btn lab-btn-sm"
                                style={{ background: '#10b981', color: '#fff', border: 'none', padding: '0.25rem 0.5rem' }}
                                onClick={() => {
                                  setPaymentModalInvoice(inv);
                                  setPaymentForm({
                                    amount: inv.outstandingAmount.toFixed(2),
                                    paymentMethod: 'Cash',
                                    transactionId: '',
                                    notes: '',
                                  });
                                }}
                                title="Record payment collection"
                              >
                                <DollarSign size={13} />
                                <span>Pay</span>
                              </button>
                            )}

                            {/* View / Print Invoice */}
                            <button
                              className="lab-btn lab-btn-sm lab-btn-secondary"
                              onClick={() => handleOpenPrintInvoice(inv)}
                              title="Print official diagnostic invoice"
                              style={{ padding: '0.25rem 0.45rem' }}
                            >
                              <Printer size={13} />
                            </button>

                            {/* View / Print Receipt */}
                            {inv.paidAmount > 0 && (
                              <button
                                className="lab-btn lab-btn-sm lab-btn-secondary"
                                onClick={() => handleOpenPrintReceipt(inv)}
                                title="Print payment receipt"
                                style={{ padding: '0.25rem 0.45rem' }}
                              >
                                <Receipt size={13} />
                              </button>
                            )}

                            {/* Details Drawer */}
                            <button
                              className="lab-btn lab-btn-sm lab-btn-secondary"
                              onClick={() => {
                                setDetailsDrawerInvoice(inv);
                                setDetailsTab('summary');
                              }}
                              title="View billing record details"
                              style={{ padding: '0.25rem 0.45rem' }}
                            >
                              <Eye size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* ── Pagination Footer ── */}
          {pagination.pages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', borderTop: '1px solid #e2e8f0', fontSize: '0.85rem' }}>
              <span style={{ color: '#64748b' }}>
                Showing page {pagination.page} of {pagination.pages} ({pagination.total} total invoices)
              </span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  className="lab-btn lab-btn-sm lab-btn-secondary"
                  disabled={pagination.page <= 1}
                  onClick={() => setPagination((prev) => ({ ...prev, page: prev.page - 1 }))}
                >
                  Previous
                </button>
                <button
                  className="lab-btn lab-btn-sm lab-btn-secondary"
                  disabled={pagination.page >= pagination.pages}
                  onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: FINANCIAL REPORTS & ANALYTICS ── */}
      {activeSubTab === 'analytics' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Modality Revenue Distribution */}
          <div className="lab-card" style={{ padding: '1.25rem' }}>
            <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
              Modality Revenue Breakdown
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.85rem' }}>
              {[
                { name: 'X-Ray', val: summary.modalityRevenue['X-Ray']?.collected || summary.modalityRevenue['X-Ray']?.billed || 0, count: summary.modalityRevenue['X-Ray']?.count || 0, color: '#0891b2' },
                { name: 'CT Scan', val: summary.modalityRevenue['CT Scan']?.collected || summary.modalityRevenue['CT Scan']?.billed || 0, count: summary.modalityRevenue['CT Scan']?.count || 0, color: '#0284c7' },
                { name: 'MRI', val: summary.modalityRevenue['MRI']?.collected || summary.modalityRevenue['MRI']?.billed || 0, count: summary.modalityRevenue['MRI']?.count || 0, color: '#6366f1' },
                { name: 'Ultrasound', val: summary.modalityRevenue['Ultrasound']?.collected || summary.modalityRevenue['Ultrasound']?.billed || 0, count: summary.modalityRevenue['Ultrasound']?.count || 0, color: '#10b981' },
                { name: 'Mammography', val: summary.modalityRevenue['Mammography']?.collected || summary.modalityRevenue['Mammography']?.billed || 0, count: summary.modalityRevenue['Mammography']?.count || 0, color: '#ec4899' },
                { name: 'PET-CT', val: summary.modalityRevenue['PET Scan']?.collected || summary.modalityRevenue['PET Scan']?.billed || 0, count: summary.modalityRevenue['PET Scan']?.count || 0, color: '#f59e0b' },
              ].map((m) => (
                <div key={m.name} style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>{m.name}</span>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: m.color, marginTop: '0.2rem' }}>
                    {currencySymbol}{Math.round(m.val).toLocaleString()}
                  </div>
                  <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{m.count} procedures</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem' }}>
            {/* Ageing Analysis */}
            <div className="lab-card" style={{ padding: '1.25rem' }}>
              <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                Ageing of Outstanding Balances
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {(analyticsData?.ageingAnalysis || []).map((ag, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <div>
                      <strong style={{ fontSize: '0.85rem', color: '#334155' }}>{ag.label}</strong>
                      <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>{ag.count} invoices</span>
                    </div>
                    <strong style={{ color: ag.amount > 0 ? '#b91c1c' : '#10b981', fontSize: '0.95rem' }}>
                      {currencySymbol}{Math.round(ag.amount).toLocaleString()}
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment Methods Breakdown */}
            <div className="lab-card" style={{ padding: '1.25rem' }}>
              <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                Payment Method Collections
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {Object.entries(analyticsData?.paymentMethods || { Cash: 0, Card: 0, UPI: 0, 'Bank Transfer': 0, Insurance: 0 }).map(([meth, amt]) => (
                  <div key={meth} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <CreditCard size={15} color="#0891b2" />
                      <strong style={{ fontSize: '0.85rem', color: '#334155' }}>{meth}</strong>
                    </div>
                    <strong style={{ color: '#10b981', fontSize: '0.95rem' }}>
                      {currencySymbol}{Math.round(amt).toLocaleString()}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 4: UNBILLED COMPLETED STUDIES ── */}
      {activeSubTab === 'unbilled' && (
        <div className="lab-card">
          <div style={{ padding: '1rem', borderBottom: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Queue of Completed Studies Ready for Invoicing</h3>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Studies marked completed during image acquisition with no active invoice attached
            </span>
          </div>
          <div className="lab-table-container">
            {unbilledStudies.length === 0 ? (
              <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
                <CheckCircle2 size={40} style={{ margin: '0 auto 0.75rem', color: '#10b981' }} />
                <p style={{ fontWeight: 600, color: '#334155' }}>All completed studies have been invoiced.</p>
                <p style={{ fontSize: '0.85rem' }}>No unbilled diagnostic imaging studies are pending.</p>
              </div>
            ) : (
              <table className="lab-table">
                <thead>
                  <tr>
                    <th>Study ID</th>
                    <th>Request ID</th>
                    <th>Patient Info</th>
                    <th>Modality</th>
                    <th>Examination</th>
                    <th>Completed Date</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {unbilledStudies.map((st) => (
                    <tr key={st._id || st.id}>
                      <td className="font-mono text-xs">{st.studyId || st.accessionNumber || 'N/A'}</td>
                      <td className="font-mono text-xs">{st.requestId || 'N/A'}</td>
                      <td>
                        <strong>{st.patientName || (st.patient ? `${st.patient.firstName || ''} ${st.patient.lastName || ''}`.trim() : 'Patient')}</strong>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>MRN: {st.patientId}</div>
                      </td>
                      <td>
                        <span className="rad-badge-modality" style={{ background: '#f1f5f9', color: '#334155', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                          {st.modality}
                        </span>
                      </td>
                      <td><strong>{st.examinationName || st.procedureName}</strong></td>
                      <td style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        {st.studyCompletedAt ? new Date(st.studyCompletedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recently'}
                      </td>
                      <td>
                        <button
                          className="lab-btn lab-btn-sm lab-btn-primary"
                          style={{ background: '#0891b2', borderColor: '#0e7490', color: '#fff' }}
                          onClick={() => {
                            setSelectedStudyForInvoice(st);
                            setShowCreateModal(true);
                          }}
                        >
                          <Plus size={13} />
                          <span>Generate Bill</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── CREATE INVOICE MODAL ── */}
      {showCreateModal && (
        <div className="lab-modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="lab-modal" style={{ maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>Generate Diagnostic Imaging Invoice</h3>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Connected to Global Hospital Billing & Services Configuration</span>
              </div>
              <button className="lab-btn-icon" onClick={() => setShowCreateModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateInvoiceSubmit}>
              <div className="lab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Study Context */}
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Select Unbilled Imaging Study *
                  </label>
                  {selectedStudyForInvoice ? (
                    <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '6px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>
                          {selectedStudyForInvoice.patientName || (selectedStudyForInvoice.patient ? `${selectedStudyForInvoice.patient.firstName || ''} ${selectedStudyForInvoice.patient.lastName || ''}`.trim() : 'Patient')}
                        </strong>
                        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                          {selectedStudyForInvoice.examinationName || selectedStudyForInvoice.procedureName} ({selectedStudyForInvoice.modality}) — Ref: {selectedStudyForInvoice.requestId}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="lab-btn lab-btn-sm lab-btn-secondary"
                        onClick={() => setSelectedStudyForInvoice(null)}
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <select
                      className="lab-select"
                      style={{ width: '100%' }}
                      onChange={(e) => {
                        const s = unbilledStudies.find((st) => (st._id || st.id) === e.target.value);
                        setSelectedStudyForInvoice(s || null);
                      }}
                      required
                    >
                      <option value="">-- Choose Completed Study to Bill --</option>
                      {unbilledStudies.map((st) => (
                        <option key={st._id || st.id} value={st._id || st.id}>
                          {st.patientName || st.patient?.firstName} — {st.examinationName || st.procedureName} ({st.modality}) [{st.requestId}]
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Service Charge Catalog Selector */}
                {configuredServices.length > 0 && (
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Configured Hospital Radiology Service (Optional Override)
                    </label>
                    <select
                      className="lab-select"
                      style={{ width: '100%' }}
                      value={invoiceForm.selectedServiceCode}
                      onChange={(e) => handleSelectServiceChange(e.target.value)}
                    >
                      <option value="">-- Apply Configured Service Price --</option>
                      {configuredServices.map((svc) => (
                        <option key={svc.code} value={svc.code}>
                          {svc.name} [{svc.code}] — {currencySymbol}{svc.charge}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Line Item Fee Breakdown */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Scanner / Exam Fee ($) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      step="any"
                      className="lab-input"
                      value={invoiceForm.basePrice}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, basePrice: Number(e.target.value) })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      IV Contrast Fee ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      className="lab-input"
                      value={invoiceForm.contrastFee}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, contrastFee: Number(e.target.value) })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Radiologist Fee ($) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      step="any"
                      className="lab-input"
                      value={invoiceForm.interpretationFee}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, interpretationFee: Number(e.target.value) })}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                {/* Discount & Terms */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Discount Amount ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      className="lab-input"
                      value={invoiceForm.discountAmount}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, discountAmount: Number(e.target.value) })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Discount Justification / Code
                    </label>
                    <input
                      type="text"
                      className="lab-input"
                      placeholder="Senior citizen, hospital staff, insurance waiver..."
                      value={invoiceForm.discountReason}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, discountReason: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                {/* Net Total Preview */}
                <div style={{ background: '#f0fdf4', padding: '0.85rem', borderRadius: '8px', border: '1px solid #bbf7d0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#166534', fontWeight: 600 }}>Total Net Invoiced:</span>
                    <div style={{ fontSize: '0.75rem', color: '#15803d' }}>
                      Gross: {currencySymbol}{(Number(invoiceForm.basePrice || 0) + Number(invoiceForm.contrastFee || 0) + Number(invoiceForm.interpretationFee || 0)).toFixed(2)} | Discount: {currencySymbol}{Number(invoiceForm.discountAmount || 0).toFixed(2)}
                    </div>
                  </div>
                  <strong style={{ fontSize: '1.4rem', color: '#15803d' }}>
                    {currencySymbol}{Math.max(0, Number(invoiceForm.basePrice || 0) + Number(invoiceForm.contrastFee || 0) + Number(invoiceForm.interpretationFee || 0) - Number(invoiceForm.discountAmount || 0)).toFixed(2)}
                  </strong>
                </div>

                {/* Initial Settlement Option */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Initial Payment Status
                    </label>
                    <select
                      className="lab-select"
                      value={invoiceForm.paymentStatus}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, paymentStatus: e.target.value })}
                      style={{ width: '100%' }}
                    >
                      <option value="Pending">Unpaid (Bill Later)</option>
                      <option value="Paid">Paid in Full Immediately</option>
                    </select>
                  </div>
                  {invoiceForm.paymentStatus === 'Paid' && (
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                        Payment Method
                      </label>
                      <select
                        className="lab-select"
                        value={invoiceForm.paymentMethod}
                        onChange={(e) => setInvoiceForm({ ...invoiceForm, paymentMethod: e.target.value })}
                        style={{ width: '100%' }}
                      >
                        <option value="Cash">Cash</option>
                        <option value="Card">Credit / Debit Card</option>
                        <option value="UPI">UPI / Instant Online</option>
                        <option value="Insurance">Insurance TPA</option>
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Billing Notes & Insurance Memo
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    placeholder="Enter insurance policy number, approval code, or cashier memo..."
                    value={invoiceForm.notes}
                    onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button
                  type="button"
                  className="lab-btn lab-btn-secondary"
                  onClick={() => setShowCreateModal(false)}
                  disabled={submittingInvoice}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="lab-btn lab-btn-primary"
                  style={{ background: '#0891b2', borderColor: '#0e7490', color: '#fff' }}
                  disabled={submittingInvoice}
                >
                  {submittingInvoice ? 'Generating...' : 'Confirm & Post to Global Ledger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── RECORD PAYMENT MODAL ── */}
      {paymentModalInvoice && (
        <div className="lab-modal-overlay" onClick={() => setPaymentModalInvoice(null)}>
          <div className="lab-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>Record Payment Collection</h3>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Invoice #{paymentModalInvoice.invoiceNumber}
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setPaymentModalInvoice(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRecordPaymentSubmit}>
              <div className="lab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Net Invoiced:</span>
                    <div style={{ fontWeight: 700 }}>{currencySymbol}{paymentModalInvoice.netAmount.toFixed(2)}</div>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Already Paid:</span>
                    <div style={{ fontWeight: 700, color: '#10b981' }}>{currencySymbol}{paymentModalInvoice.paidAmount.toFixed(2)}</div>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Remaining Due:</span>
                    <div style={{ fontWeight: 700, color: '#b91c1c' }}>{currencySymbol}{paymentModalInvoice.outstandingAmount.toFixed(2)}</div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Payment Amount ($) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0.01}
                      max={paymentModalInvoice.outstandingAmount}
                      step="any"
                      className="lab-input"
                      value={paymentForm.amount}
                      onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Payment Method *
                    </label>
                    <select
                      className="lab-select"
                      value={paymentForm.paymentMethod}
                      onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
                      style={{ width: '100%' }}
                    >
                      <option value="Cash">Cash</option>
                      <option value="Card">Credit / Debit Card</option>
                      <option value="UPI">UPI / QR Code</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Insurance">Insurance TPA</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Transaction Reference ID / Approval Code
                  </label>
                  <input
                    type="text"
                    className="lab-input"
                    placeholder="e.g. TXN-CARD-99482, UPI Ref ID..."
                    value={paymentForm.transactionId}
                    onChange={(e) => setPaymentForm({ ...paymentForm, transactionId: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Notes
                  </label>
                  <input
                    type="text"
                    className="lab-input"
                    placeholder="Cashier remarks, payer name..."
                    value={paymentForm.notes}
                    onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button
                  type="button"
                  className="lab-btn lab-btn-secondary"
                  onClick={() => setPaymentModalInvoice(null)}
                  disabled={submittingPayment}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="lab-btn lab-btn-primary"
                  style={{ background: '#10b981', borderColor: '#059669', color: '#fff' }}
                  disabled={submittingPayment}
                >
                  {submittingPayment ? 'Processing...' : 'Confirm Payment & Issue Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── PROCESS REFUND MODAL ── */}
      {refundModalInvoice && (
        <div className="lab-modal-overlay" onClick={() => setRefundModalInvoice(null)}>
          <div className="lab-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>Process Diagnostic Refund</h3>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Invoice #{refundModalInvoice.invoiceNumber}
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setRefundModalInvoice(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleProcessRefundSubmit}>
              <div className="lab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ background: '#fff7ed', padding: '0.75rem', borderRadius: '6px', border: '1px solid #fed7aa', display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#9a3412' }}>Total Paid:</span>
                    <div style={{ fontWeight: 700, color: '#15803d' }}>{currencySymbol}{refundModalInvoice.paidAmount.toFixed(2)}</div>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#9a3412' }}>Already Refunded:</span>
                    <div style={{ fontWeight: 700, color: '#ea580c' }}>{currencySymbol}{(refundModalInvoice.refundAmount || 0).toFixed(2)}</div>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#9a3412' }}>Max Eligible Refund:</span>
                    <div style={{ fontWeight: 700, color: '#b91c1c' }}>
                      {currencySymbol}{Math.max(0, refundModalInvoice.paidAmount - (refundModalInvoice.refundAmount || 0)).toFixed(2)}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Refund Amount ($) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0.01}
                      max={Math.max(0, refundModalInvoice.paidAmount - (refundModalInvoice.refundAmount || 0))}
                      step="any"
                      className="lab-input"
                      value={refundForm.amount}
                      onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Refund Method
                    </label>
                    <select
                      className="lab-select"
                      value={refundForm.paymentMethod}
                      onChange={(e) => setRefundForm({ ...refundForm, paymentMethod: e.target.value })}
                      style={{ width: '100%' }}
                    >
                      <option value="Cash">Cash Return</option>
                      <option value="Card">Original Card</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Mandatory Refund Reason *
                  </label>
                  <textarea
                    rows={2}
                    required
                    className="lab-textarea"
                    placeholder="Examination cancelled, patient contraindicated, overbilling correction..."
                    value={refundForm.reason}
                    onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button
                  type="button"
                  className="lab-btn lab-btn-secondary"
                  onClick={() => setRefundModalInvoice(null)}
                  disabled={submittingRefund}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="lab-btn lab-btn-primary"
                  style={{ background: '#ea580c', borderColor: '#c2410c', color: '#fff' }}
                  disabled={submittingRefund}
                >
                  {submittingRefund ? 'Processing...' : 'Authorize Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DETAILS DRAWER ── */}
      {detailsDrawerInvoice && (
        <div className="lab-modal-overlay" onClick={() => setDetailsDrawerInvoice(null)}>
          <div
            className="lab-modal"
            style={{ maxWidth: '680px', width: '90%', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lab-modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>
                  Invoice Details: {detailsDrawerInvoice.invoiceNumber}
                </h3>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Patient: {detailsDrawerInvoice.patientName} (MRN: {detailsDrawerInvoice.patientId})
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setDetailsDrawerInvoice(null)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid #e2e8f0', padding: '0 1.25rem', marginTop: '0.5rem' }}>
              {['summary', 'items', 'payments', 'refunds'].map((t) => (
                <button
                  key={t}
                  className={`rad-subnav-btn ${detailsTab === t ? 'active' : ''}`}
                  onClick={() => setDetailsTab(t)}
                  style={{ textTransform: 'capitalize' }}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="lab-modal-body" style={{ padding: '1.25rem' }}>
              {detailsTab === 'summary' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', background: '#f8fafc', padding: '0.85rem', borderRadius: '8px' }}>
                    <div><strong>Request ID:</strong> {detailsDrawerInvoice.requestId || 'N/A'}</div>
                    <div><strong>Study ID:</strong> {detailsDrawerInvoice.studyId || 'N/A'}</div>
                    <div><strong>Modality:</strong> {detailsDrawerInvoice.modality}</div>
                    <div><strong>Procedure:</strong> {detailsDrawerInvoice.procedureName}</div>
                    <div><strong>Invoice Date:</strong> {new Date(detailsDrawerInvoice.invoiceDate).toLocaleDateString()}</div>
                    <div><strong>Due Date:</strong> {detailsDrawerInvoice.dueDate ? new Date(detailsDrawerInvoice.dueDate).toLocaleDateString() : 'N/A'}</div>
                    <div><strong>Payment Status:</strong> {detailsDrawerInvoice.paymentStatus}</div>
                    <div><strong>Branch:</strong> {detailsDrawerInvoice.branch}</div>
                  </div>

                  <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.85rem', display: 'flex', justifyContent: 'space-between' }}>
                    <div>
                      <span style={{ color: '#64748b' }}>Subtotal: {currencySymbol}{detailsDrawerInvoice.totalAmount.toFixed(2)}</span>
                      {detailsDrawerInvoice.discount > 0 && (
                        <div style={{ color: '#ea580c' }}>Discount: -{currencySymbol}{detailsDrawerInvoice.discount.toFixed(2)}</div>
                      )}
                      {detailsDrawerInvoice.tax > 0 && (
                        <div style={{ color: '#64748b' }}>Tax: +{currencySymbol}{detailsDrawerInvoice.tax.toFixed(2)}</div>
                      )}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>Net Total: {currencySymbol}{detailsDrawerInvoice.netAmount.toFixed(2)}</div>
                      <div style={{ color: '#10b981', fontWeight: 600 }}>Paid: {currencySymbol}{detailsDrawerInvoice.paidAmount.toFixed(2)}</div>
                      <div style={{ color: '#b91c1c', fontWeight: 700 }}>Balance: {currencySymbol}{detailsDrawerInvoice.outstandingAmount.toFixed(2)}</div>
                    </div>
                  </div>

                  {detailsDrawerInvoice.notes && (
                    <div style={{ background: '#f1f5f9', padding: '0.75rem', borderRadius: '6px', fontSize: '0.85rem' }}>
                      <strong>Billing Notes:</strong> {detailsDrawerInvoice.notes}
                    </div>
                  )}
                </div>
              )}

              {detailsTab === 'items' && (
                <div>
                  <table className="lab-table">
                    <thead>
                      <tr>
                        <th>Description</th>
                        <th>Category</th>
                        <th>Qty</th>
                        <th>Unit Price</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detailsDrawerInvoice.items || []).map((it, idx) => (
                        <tr key={idx}>
                          <td><strong>{it.description}</strong></td>
                          <td>{it.category || 'Radiology'}</td>
                          <td>{it.quantity || 1}</td>
                          <td>{currencySymbol}{(it.unitPrice || 0).toFixed(2)}</td>
                          <td>{currencySymbol}{(it.total || it.unitPrice || 0).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {detailsTab === 'payments' && (
                <div>
                  {(detailsDrawerInvoice.paymentHistory || []).length === 0 ? (
                    <p style={{ textAlign: 'center', color: '#94a3b8', padding: '1.5rem' }}>No payments recorded yet.</p>
                  ) : (
                    <table className="lab-table">
                      <thead>
                        <tr>
                          <th>Receipt #</th>
                          <th>Method</th>
                          <th>Amount</th>
                          <th>Date</th>
                          <th>Recorded By</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailsDrawerInvoice.paymentHistory.map((p, idx) => (
                          <tr key={idx}>
                            <td className="font-mono text-xs">{p.receiptNumber}</td>
                            <td>{p.paymentMethod}</td>
                            <td style={{ color: '#10b981', fontWeight: 700 }}>{currencySymbol}{Number(p.amount).toFixed(2)}</td>
                            <td>{new Date(p.paidAt).toLocaleDateString()}</td>
                            <td>{p.recordedBy}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {detailsTab === 'refunds' && (
                <div>
                  {(detailsDrawerInvoice.refundHistory || []).length === 0 ? (
                    <p style={{ textAlign: 'center', color: '#94a3b8', padding: '1.5rem' }}>No refunds issued.</p>
                  ) : (
                    <table className="lab-table">
                      <thead>
                        <tr>
                          <th>Refund ID</th>
                          <th>Amount</th>
                          <th>Reason</th>
                          <th>Date</th>
                          <th>Processed By</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailsDrawerInvoice.refundHistory.map((r, idx) => (
                          <tr key={idx}>
                            <td className="font-mono text-xs">{r.refundId}</td>
                            <td style={{ color: '#ea580c', fontWeight: 700 }}>{currencySymbol}{Number(r.amount).toFixed(2)}</td>
                            <td>{r.reason}</td>
                            <td>{new Date(r.refundedAt).toLocaleDateString()}</td>
                            <td>{r.processedBy}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>

            <div className="lab-modal-footer">
              <button className="lab-btn lab-btn-secondary" onClick={() => setDetailsDrawerInvoice(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PRINT OFFICIAL INVOICE MODAL ── */}
      {printInvoiceData && (
        <div className="lab-modal-overlay" onClick={() => setPrintInvoiceData(null)}>
          <div className="lab-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>Print Official Diagnostic Invoice</h3>
              <button className="lab-btn-icon" onClick={() => setPrintInvoiceData(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="lab-modal-body" style={{ background: '#fff', padding: '1.5rem', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
              {/* Header Branding */}
              <div style={{ textAlign: 'center', borderBottom: '2px solid #0891b2', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#0f172a' }}>{printInvoiceData.hospital?.name}</h2>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{printInvoiceData.hospital?.tagline}</div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Tax ID: {printInvoiceData.hospital?.taxId} | Phone: {printInvoiceData.hospital?.phone}</div>
              </div>

              {/* Watermark badge */}
              <div style={{ textAlign: 'center', margin: '0.5rem 0 1rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 800, letterSpacing: '0.08em', padding: '0.25rem 0.75rem', borderRadius: '4px', background: printInvoiceData.invoice?.watermark === 'PAID IN FULL' ? '#dcfce7' : '#fee2e2', color: printInvoiceData.invoice?.watermark === 'PAID IN FULL' ? '#15803d' : '#b91c1c' }}>
                  {printInvoiceData.invoice?.watermark}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.825rem', marginBottom: '1rem' }}>
                <div><strong>Patient:</strong> {printInvoiceData.patient?.name}</div>
                <div><strong>Invoice #:</strong> {printInvoiceData.invoice?.invoiceNumber}</div>
                <div><strong>Patient MRN:</strong> {printInvoiceData.patient?.patientId}</div>
                <div><strong>Date:</strong> {new Date(printInvoiceData.invoice?.billDate).toLocaleDateString()}</div>
                <div><strong>Procedure:</strong> {printInvoiceData.imaging?.procedureName}</div>
                <div><strong>Due Date:</strong> {new Date(printInvoiceData.invoice?.dueDate).toLocaleDateString()}</div>
              </div>

              {/* Itemized Table */}
              <div style={{ borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0', padding: '0.75rem 0', margin: '0.75rem 0' }}>
                {(printInvoiceData.invoice?.items || []).map((it, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                    <span>{it.description}</span>
                    <strong>{currencySymbol}{(it.total || it.unitPrice || 0).toFixed(2)}</strong>
                  </div>
                ))}
              </div>

              {/* Summary Totals */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'flex-end', fontSize: '0.85rem' }}>
                <div>Subtotal: {currencySymbol}{printInvoiceData.invoice?.subtotal?.toFixed(2)}</div>
                {printInvoiceData.invoice?.discount > 0 && (
                  <div style={{ color: '#ea580c' }}>Discount: -{currencySymbol}{printInvoiceData.invoice?.discount?.toFixed(2)}</div>
                )}
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', borderTop: '1px solid #e2e8f0', paddingTop: '0.35rem' }}>
                  Net Total: {currencySymbol}{printInvoiceData.invoice?.netAmount?.toFixed(2)}
                </div>
                <div style={{ color: '#10b981', fontWeight: 600 }}>Amount Paid: {currencySymbol}{printInvoiceData.invoice?.paidAmount?.toFixed(2)}</div>
                <div style={{ color: '#b91c1c', fontWeight: 800 }}>Balance Due: {currencySymbol}{printInvoiceData.invoice?.balanceDue?.toFixed(2)}</div>
              </div>
            </div>

            <div className="lab-modal-footer">
              <button className="lab-btn lab-btn-secondary" onClick={() => setPrintInvoiceData(null)}>
                Close
              </button>
              <button
                className="lab-btn lab-btn-primary"
                style={{ background: '#0891b2', borderColor: '#0e7490', color: '#fff' }}
                onClick={() => window.print()}
              >
                <Printer size={14} />
                <span>Print Document</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PRINT RECEIPT MODAL ── */}
      {printReceiptData && (
        <div className="lab-modal-overlay" onClick={() => setPrintReceiptData(null)}>
          <div className="lab-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>Official Payment Receipt</h3>
              <button className="lab-btn-icon" onClick={() => setPrintReceiptData(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="lab-modal-body" style={{ background: '#fff', padding: '1.5rem', border: '1px dashed #cbd5e1', borderRadius: '6px' }}>
              <div style={{ textAlign: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>{printReceiptData.hospital?.name}</h2>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>DEPARTMENT OF RADIOLOGY & IMAGING</div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>RECEIPT #{printReceiptData.receipt?.receiptNumber}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.825rem', marginBottom: '1rem' }}>
                <div><strong>Patient:</strong> {printReceiptData.patient?.name}</div>
                <div><strong>Invoice #:</strong> {printReceiptData.invoice?.invoiceNumber}</div>
                <div><strong>Paid At:</strong> {new Date(printReceiptData.receipt?.paidAt).toLocaleString()}</div>
                <div><strong>Method:</strong> {printReceiptData.receipt?.paymentMethod}</div>
                <div><strong>Txn Ref:</strong> {printReceiptData.receipt?.transactionId}</div>
                <div><strong>Cashier:</strong> {printReceiptData.receipt?.recordedBy}</div>
              </div>

              <div style={{ borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0', padding: '0.75rem 0', margin: '0.5rem 0', display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem', fontWeight: 800 }}>
                <span>Amount Paid:</span>
                <span style={{ color: '#10b981' }}>{currencySymbol}{printReceiptData.receipt?.amount?.toFixed(2)}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#64748b' }}>
                <span>Remaining Outstanding Balance:</span>
                <strong>{currencySymbol}{printReceiptData.invoice?.remainingBalance?.toFixed(2)}</strong>
              </div>
            </div>

            <div className="lab-modal-footer">
              <button className="lab-btn lab-btn-secondary" onClick={() => setPrintReceiptData(null)}>
                Close
              </button>
              <button
                className="lab-btn lab-btn-primary"
                style={{ background: '#0891b2', borderColor: '#0e7490', color: '#fff' }}
                onClick={() => window.print()}
              >
                <Printer size={14} />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
