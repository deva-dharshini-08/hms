/**
 * Reception & Front Desk – Billing Coordination
 * 
 * Complete, production-ready front-desk billing and cashier workstation:
 * - 11 Database-driven KPI summary cards with active card filtering
 * - Multi-identifier patient search & identity verification preview
 * - Comprehensive Invoices Directory with multi-criteria filtering
 * - Itemized charge coordination across OPD, IPD, Pharmacy, Lab, and Radiology
 * - Real-time Desk Payment Collection with receipt generation and overpayment guard
 * - Concession & Discount management with mandatory reason and permission check
 * - Refund coordination with refundable balance validation
 * - Invoice cancellation guardrails
 * - Slide-out Invoice Details Drawer with 5 tabs (Overview, Payments, Discounts, Refunds, Insurance)
 * - Printable Official Payment Receipts & Itemized Hospital Invoices
 * - Revenue & Receivables Analytics modal
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CreditCard,
  Search,
  CheckCircle2,
  AlertCircle,
  Printer,
  Eye,
  RefreshCw,
  Plus,
  X,
  FileText,
  DollarSign,
  TrendingUp,
  Receipt,
  UserCheck,
  Calendar,
  Building2,
  Trash2,
  ShieldCheck,
  RotateCcw,
  Tag,
  Ban,
  Bell,
  Clock,
  ChevronRight,
  BarChart3,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import './BillingCoordinationTab.css';

export default function BillingCoordinationTab({ onSelectPatient, _onNavigateTab }) {
  // ── 1. State Management ──
  const [bills, setBills] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  // Pagination & Sorting
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, pages: 1 });
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [billingTypeFilter, setBillingTypeFilter] = useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all');
  const [insuranceStatusFilter, setInsuranceStatusFilter] = useState('all');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [activeCardFilter, setActiveCardFilter] = useState('');

  // Patient Search & Verification Section
  const [patientSearchTerm, setPatientSearchTerm] = useState('');
  const [searchingPatient, setSearchingPatient] = useState(false);
  const [patientSearchResults, setPatientSearchResults] = useState([]);
  const [selectedVerifiedPatient, setSelectedVerifiedPatient] = useState(null);

  // Drawer & Modals State
  const [detailsDrawerBill, setDetailsDrawerBill] = useState(null);
  const [drawerTab, setDrawerTab] = useState('overview');

  const [createInvoiceModal, setCreateInvoiceModal] = useState({
    open: false,
    patient: null,
    billingType: 'OPD',
    opdVisitId: '',
    admissionId: '',
    appointmentId: '',
    departmentName: '',
    doctorName: '',
    items: [
      { description: 'OPD Specialist Consultation Fee', category: 'Consultation', quantity: 1, unitPrice: 500, total: 500 },
    ],
    discount: 0,
    discountReason: '',
    tax: 0,
    notes: '',
    dueDate: '',
    insuranceProvider: '',
    policyNumber: '',
    claimAmount: '',
  });

  const [paymentModal, setPaymentModal] = useState({
    open: false,
    bill: null,
    amount: '',
    paymentMethod: 'Cash at Desk',
    referenceNumber: '',
    notes: '',
  });

  const [discountModal, setDiscountModal] = useState({
    open: false,
    bill: null,
    discountType: 'Fixed',
    discountValue: '',
    reason: '',
  });

  const [refundModal, setRefundModal] = useState({
    open: false,
    bill: null,
    amount: '',
    reason: '',
    paymentMethod: 'Cash',
  });

  const [cancelModal, setCancelModal] = useState({
    open: false,
    bill: null,
    reason: '',
  });

  const [reminderModal, setReminderModal] = useState({
    open: false,
    bill: null,
    channel: 'Email',
    notes: '',
  });

  const [receiptModal, setReceiptModal] = useState(null);
  const [printInvoiceModal, setPrintInvoiceModal] = useState(null);
  const [analyticsModal, setAnalyticsModal] = useState({ open: false, data: null, loading: false });

  const [submittingAction, setSubmittingAction] = useState(false);

  // ── 2. Data Fetching ──
  const fetchSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const params = {};
      if (billingTypeFilter !== 'all') params.billingType = billingTypeFilter;
      if (startDateFilter) params.startDate = startDateFilter;
      if (endDateFilter) params.endDate = endDateFilter;

      const res = await receptionService.getBillingSummary(params);
      const data = res.data?.summary || res.data?.data || null;
      setSummary(data);
    } catch (err) {
      console.warn('Could not load billing summary:', err.message);
    } finally {
      setSummaryLoading(false);
    }
  }, [billingTypeFilter, startDateFilter, endDateFilter]);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page: pagination.page,
        limit: pagination.limit,
        sortBy,
        order: sortOrder,
      };

      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (billingTypeFilter !== 'all') params.billingType = billingTypeFilter;
      if (paymentStatusFilter !== 'all') params.paymentStatus = paymentStatusFilter;
      if (invoiceStatusFilter !== 'all') params.invoiceStatus = invoiceStatusFilter;
      if (paymentMethodFilter !== 'all') params.paymentMethod = paymentMethodFilter;
      if (insuranceStatusFilter !== 'all') params.insuranceStatus = insuranceStatusFilter;
      if (activeCardFilter) params.cardFilter = activeCardFilter;
      if (startDateFilter) params.startDate = startDateFilter;
      if (endDateFilter) params.endDate = endDateFilter;

      const res = await receptionService.getBillingInvoices(params);
      const list = res.data?.bills || res.data?.invoices || [];
      const pag = res.data?.pagination || { page: 1, limit: 15, total: list.length, pages: 1 };

      setBills(Array.isArray(list) ? list : []);
      setPagination(pag);
    } catch (err) {
      console.error('Error fetching invoices:', err);
      setError(err.message || 'Failed to load billing invoices.');
    } finally {
      setLoading(false);
    }
  }, [
    pagination.page,
    pagination.limit,
    sortBy,
    sortOrder,
    searchQuery,
    billingTypeFilter,
    paymentStatusFilter,
    invoiceStatusFilter,
    paymentMethodFilter,
    insuranceStatusFilter,
    activeCardFilter,
    startDateFilter,
    endDateFilter,
  ]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  // ── 3. Patient Search & Verification Handler ──
  const handleSearchPatient = async (e) => {
    if (e) e.preventDefault();
    if (!patientSearchTerm.trim()) {
      setPatientSearchResults([]);
      return;
    }
    setSearchingPatient(true);
    try {
      const res = await receptionService.searchPatientForBilling({ search: patientSearchTerm.trim() });
      const list = res.data?.patients || [];
      setPatientSearchResults(list);
      if (list.length === 1) {
        setSelectedVerifiedPatient(list[0]);
      }
    } catch (err) {
      console.error('Patient search failed:', err);
      setFeedback({ type: 'error', text: err.message || 'Patient search failed.' });
    } finally {
      setSearchingPatient(false);
    }
  };

  const handleSelectVerifiedPatient = (pat) => {
    setSelectedVerifiedPatient(pat);
    setPatientSearchResults([]);
    setPatientSearchTerm(pat.patientId || `${pat.firstName} ${pat.lastName}`);
  };

  const clearVerifiedPatient = () => {
    setSelectedVerifiedPatient(null);
    setPatientSearchTerm('');
    setPatientSearchResults([]);
  };

  // ── 4. Card Filter Toggle ──
  const handleCardClick = (cardKey) => {
    if (activeCardFilter === cardKey) {
      setActiveCardFilter('');
    } else {
      setActiveCardFilter(cardKey);
    }
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setBillingTypeFilter('all');
    setPaymentStatusFilter('all');
    setInvoiceStatusFilter('all');
    setPaymentMethodFilter('all');
    setInsuranceStatusFilter('all');
    setStartDateFilter('');
    setEndDateFilter('');
    setActiveCardFilter('');
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  // ── 5. Payment Collection Handler ──
  const openCollectModal = (bill) => {
    const net = Number(bill.netAmount) || 0;
    const paid = Number(bill.paidAmount) || 0;
    const ref = Number(bill.refundAmount) || 0;
    const due = Math.max(0, Number((net - paid + ref).toFixed(2)));

    setPaymentModal({
      open: true,
      bill,
      amount: due > 0 ? due : '',
      paymentMethod: 'Cash at Desk',
      referenceNumber: `REC-${Date.now().toString().slice(-6)}`,
      notes: '',
    });
  };

  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    if (!paymentModal.bill) return;

    setSubmittingAction(true);
    try {
      const payload = {
        amount: Number(paymentModal.amount),
        paymentMethod: paymentModal.paymentMethod,
        reference: paymentModal.referenceNumber,
        notes: paymentModal.notes,
      };

      const res = await receptionService.collectPayment(paymentModal.bill._id || paymentModal.bill.id, payload);
      const receiptData = res.data?.receipt;

      setPaymentModal({ open: false, bill: null, amount: '', paymentMethod: 'Cash at Desk', referenceNumber: '', notes: '' });

      if (receiptData) {
        setReceiptModal(receiptData);
      }

      setFeedback({
        type: 'success',
        text: `Payment of ₹${payload.amount.toLocaleString()} collected successfully! Official receipt generated.`,
      });

      fetchSummary();
      fetchInvoices();
      if (detailsDrawerBill) {
        const updatedBill = await receptionService.getBillingInvoiceById(detailsDrawerBill._id || detailsDrawerBill.id);
        setDetailsDrawerBill(updatedBill.data?.bill || updatedBill.data?.invoice);
      }
    } catch (err) {
      console.error('Failed to collect payment:', err);
      alert(err.message || 'Payment collection failed.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // ── 6. Discount & Concession Handler ──
  const openDiscountModal = (bill) => {
    setDiscountModal({
      open: true,
      bill,
      discountType: 'Fixed',
      discountValue: '',
      reason: '',
    });
  };

  const handleDiscountSubmit = async (e) => {
    e.preventDefault();
    if (!discountModal.bill) return;

    setSubmittingAction(true);
    try {
      const payload = {
        discountType: discountModal.discountType,
        discountValue: Number(discountModal.discountValue),
        reason: discountModal.reason,
      };

      await receptionService.applyDiscount(discountModal.bill._id || discountModal.bill.id, payload);

      setDiscountModal({ open: false, bill: null, discountType: 'Fixed', discountValue: '', reason: '' });
      setFeedback({ type: 'success', text: 'Concession / Discount applied successfully!' });
      fetchSummary();
      fetchInvoices();
      if (detailsDrawerBill) {
        const updated = await receptionService.getBillingInvoiceById(detailsDrawerBill._id || detailsDrawerBill.id);
        setDetailsDrawerBill(updated.data?.bill || updated.data?.invoice);
      }
    } catch (err) {
      alert(err.message || 'Failed to apply discount.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // ── 7. Refund Handler ──
  const openRefundModal = (bill) => {
    const paid = Number(bill.paidAmount) || 0;
    const ref = Number(bill.refundAmount) || 0;
    const maxRefund = Math.max(0, paid - ref);

    setRefundModal({
      open: true,
      bill,
      amount: maxRefund,
      reason: '',
      paymentMethod: 'Cash',
    });
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundModal.bill) return;

    setSubmittingAction(true);
    try {
      const payload = {
        amount: Number(refundModal.amount),
        reason: refundModal.reason,
        paymentMethod: refundModal.paymentMethod,
      };

      await receptionService.processRefund(refundModal.bill._id || refundModal.bill.id, payload);
      setRefundModal({ open: false, bill: null, amount: '', reason: '', paymentMethod: 'Cash' });
      setFeedback({ type: 'success', text: `Refund of ₹${payload.amount.toLocaleString()} processed successfully!` });
      fetchSummary();
      fetchInvoices();
      if (detailsDrawerBill) {
        const updated = await receptionService.getBillingInvoiceById(detailsDrawerBill._id || detailsDrawerBill.id);
        setDetailsDrawerBill(updated.data?.bill || updated.data?.invoice);
      }
    } catch (err) {
      alert(err.message || 'Failed to process refund.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // ── 8. Cancel Invoice Handler ──
  const openCancelModal = (bill) => {
    setCancelModal({
      open: true,
      bill,
      reason: '',
    });
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!cancelModal.bill) return;

    setSubmittingAction(true);
    try {
      await receptionService.cancelInvoice(cancelModal.bill._id || cancelModal.bill.id, {
        reason: cancelModal.reason,
      });

      setCancelModal({ open: false, bill: null, reason: '' });
      setFeedback({ type: 'success', text: `Invoice ${cancelModal.bill.invoiceNumber} cancelled successfully.` });
      fetchSummary();
      fetchInvoices();
      if (detailsDrawerBill) {
        setDetailsDrawerBill(null);
      }
    } catch (err) {
      alert(err.message || 'Failed to cancel invoice.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // ── 9. Payment Reminder Handler ──
  const openReminderModal = (bill) => {
    setReminderModal({
      open: true,
      bill,
      channel: 'Email',
      notes: '',
    });
  };

  const handleReminderSubmit = async (e) => {
    e.preventDefault();
    if (!reminderModal.bill) return;

    setSubmittingAction(true);
    try {
      await receptionService.sendPaymentReminder(reminderModal.bill._id || reminderModal.bill.id, {
        channel: reminderModal.channel,
        notes: reminderModal.notes,
      });

      setReminderModal({ open: false, bill: null, channel: 'Email', notes: '' });
      setFeedback({ type: 'success', text: `Payment reminder dispatched via ${reminderModal.channel}.` });
      fetchInvoices();
    } catch (err) {
      alert(err.message || 'Failed to dispatch payment reminder.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // ── 10. Create New Invoice Modal & Item Builder ──
  const openCreateInvoiceModal = (patient = null) => {
    const targetPatient = patient || selectedVerifiedPatient || null;
    setCreateInvoiceModal({
      open: true,
      patient: targetPatient,
      billingType: targetPatient?.activeAdmission ? 'IPD' : 'OPD',
      opdVisitId: targetPatient?.activeOpdVisits?.[0]?.opdVisitId || '',
      admissionId: targetPatient?.activeAdmission?.admissionId || '',
      appointmentId: targetPatient?.activeOpdVisits?.[0]?.appointmentId || '',
      departmentName: targetPatient?.activeOpdVisits?.[0]?.departmentName || 'General Medicine',
      doctorName: targetPatient?.activeOpdVisits?.[0]?.doctorName || 'Dr. Sarah Jenkins',
      items: [
        { description: 'OPD Specialist Consultation Fee', category: 'Consultation', quantity: 1, unitPrice: 500, total: 500 },
      ],
      discount: 0,
      discountReason: '',
      tax: 0,
      notes: '',
      dueDate: '',
      insuranceProvider: targetPatient?.insurance?.provider || '',
      policyNumber: targetPatient?.insurance?.policyNumber || '',
      claimAmount: '',
    });
  };

  const handleAddItemRow = () => {
    setCreateInvoiceModal((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { description: 'Diagnostic Service', category: 'Other', quantity: 1, unitPrice: 350, total: 350 },
      ],
    }));
  };

  const handleRemoveItemRow = (idx) => {
    setCreateInvoiceModal((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  const handleItemChange = (idx, field, value) => {
    setCreateInvoiceModal((prev) => {
      const updated = [...prev.items];
      const current = { ...updated[idx], [field]: value };
      if (field === 'quantity' || field === 'unitPrice') {
        const q = Number(field === 'quantity' ? value : current.quantity) || 1;
        const p = Number(field === 'unitPrice' ? value : current.unitPrice) || 0;
        current.total = Math.round(q * p * 100) / 100;
      }
      updated[idx] = current;
      return { ...prev, items: updated };
    });
  };

  const calculatedInvoiceTotals = useMemo(() => {
    const subtotal = createInvoiceModal.items.reduce((acc, it) => acc + (Number(it.total) || 0), 0);
    const disc = Math.min(subtotal, Math.max(0, Number(createInvoiceModal.discount) || 0));
    const tax = Math.max(0, Number(createInvoiceModal.tax) || 0);
    const net = Math.max(0, subtotal - disc + tax);
    return { subtotal, disc, tax, net };
  }, [createInvoiceModal.items, createInvoiceModal.discount, createInvoiceModal.tax]);

  const handleCreateInvoiceSubmit = async (e) => {
    e.preventDefault();
    if (!createInvoiceModal.patient?._id && !createInvoiceModal.patient?.id) {
      alert('Please select or verify a patient for this invoice.');
      return;
    }
    if (createInvoiceModal.items.length === 0) {
      alert('Please add at least one billable item to the invoice.');
      return;
    }

    setSubmittingAction(true);
    try {
      const pId = createInvoiceModal.patient._id || createInvoiceModal.patient.id;
      const payload = {
        patientId: pId,
        billingType: createInvoiceModal.billingType,
        opdVisitId: createInvoiceModal.opdVisitId,
        admissionId: createInvoiceModal.admissionId,
        appointmentId: createInvoiceModal.appointmentId,
        departmentName: createInvoiceModal.departmentName,
        doctorName: createInvoiceModal.doctorName,
        items: createInvoiceModal.items,
        discount: Number(createInvoiceModal.discount) || 0,
        discountReason: createInvoiceModal.discountReason,
        tax: Number(createInvoiceModal.tax) || 0,
        notes: createInvoiceModal.notes,
        dueDate: createInvoiceModal.dueDate || null,
        insurance: createInvoiceModal.insuranceProvider
          ? {
              hasInsurance: true,
              provider: createInvoiceModal.insuranceProvider,
              policyNumber: createInvoiceModal.policyNumber,
              claimAmount: Number(createInvoiceModal.claimAmount) || 0,
            }
          : null,
      };

      const res = await receptionService.createInvoice(payload);
      const created = res.data?.invoice || res.data?.bill;

      setCreateInvoiceModal({ ...createInvoiceModal, open: false });
      setFeedback({
        type: 'success',
        text: `Invoice ${created.invoiceNumber} generated successfully for ₹${created.netAmount}!`,
      });

      fetchSummary();
      fetchInvoices();

      // Offer to open details drawer or collect payment
      if (created) {
        setDetailsDrawerBill(created);
        setDrawerTab('overview');
      }
    } catch (err) {
      console.error('Invoice creation error:', err);
      alert(err.message || 'Failed to generate invoice.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // ── 11. Analytics Overview Modal ──
  const openAnalytics = async () => {
    setAnalyticsModal({ open: true, data: null, loading: true });
    try {
      const res = await receptionService.getBillingAnalytics({});
      setAnalyticsModal({ open: true, data: res.data || {}, loading: false });
    } catch (err) {
      console.error('Error fetching billing analytics:', err);
      setAnalyticsModal({ open: true, data: null, loading: false });
    }
  };

  // ── 12. Open Invoice Details Drawer ──
  const openDetailsDrawer = async (bill) => {
    setDetailsDrawerBill(bill);
    setDrawerTab('overview');
    try {
      const res = await receptionService.getBillingInvoiceById(bill._id || bill.id);
      if (res.data?.bill || res.data?.invoice) {
        setDetailsDrawerBill(res.data.bill || res.data.invoice);
      }
    } catch (err) {
      console.warn('Could not enrich invoice details:', err.message);
    }
  };

  return (
    <div className="rec-billing">
      {/* ── 1. Header ── */}
      <div className="rec-billing__header">
        <div className="rec-billing__header-left">
          <div className="rec-billing__badge">
            <CreditCard size={13} />
            <span>FRONT-DESK CASHIER & BILLING COORDINATION</span>
          </div>
          <h1 className="rec-billing__title">Billing Coordination</h1>
          <p className="rec-billing__subtitle">
            Search patient records, view OPD & IPD itemized charges, coordinate invoice creation, collect desk payments, issue receipts, and manage front-desk financial accounts.
          </p>
        </div>
        <div className="rec-billing__header-actions">
          <button
            type="button"
            className="rec-btn rec-btn--secondary"
            onClick={openAnalytics}
            title="View Revenue Trends & Receivables Ageing"
          >
            <BarChart3 size={16} />
            <span>Revenue Analytics</span>
          </button>
          <button
            type="button"
            className="rec-btn rec-btn--primary"
            onClick={() => openCreateInvoiceModal()}
          >
            <Plus size={16} />
            <span>New Patient Invoice</span>
          </button>
        </div>
      </div>

      {/* ── 2. Feedback Banner ── */}
      {feedback && (
        <div className={`rec-alert ${feedback.type === 'error' ? 'rec-alert--error' : 'rec-alert--success'}`}>
          {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span style={{ flex: 1 }}>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 'bold' }}
          >
            ×
          </button>
        </div>
      )}

      {/* ── 3. 11 Database-Driven KPI Summary Cards ── */}
      <div className="rec-kpi-grid">
        {/* Card 1: Total Bills Today */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'today' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #0891b2' }}
          onClick={() => handleCardClick('today')}
          title="Click to filter bills created today"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Bills Today</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#e0f2fe', color: '#0369a1' }}>
              <Calendar size={15} />
            </div>
          </div>
          <div className="rec-kpi-value">{summary?.totalBillsToday ?? (summaryLoading ? '...' : 0)}</div>
          <div className="rec-kpi-subtext">Issued during current day</div>
        </div>

        {/* Card 2: Total Invoices Generated */}
        <div
          className={`rec-kpi-card ${activeCardFilter === '' ? '' : ''}`}
          style={{ borderLeft: '4px solid #64748b' }}
          onClick={() => handleResetFilters()}
          title="Total invoices generated in system"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Total Invoices</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#f1f5f9', color: '#475569' }}>
              <FileText size={15} />
            </div>
          </div>
          <div className="rec-kpi-value">{summary?.totalInvoicesGenerated ?? (summaryLoading ? '...' : 0)}</div>
          <div className="rec-kpi-subtext">Registered in database</div>
        </div>

        {/* Card 3: Total Amount Billed */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'billed' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #3b82f6' }}
          onClick={() => handleCardClick('billed')}
          title="Total gross revenue billed"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Total Billed</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#dbeafe', color: '#1d4ed8' }}>
              <DollarSign size={15} />
            </div>
          </div>
          <div className="rec-kpi-value" style={{ color: '#2563eb' }}>
            ₹ {(summary?.totalAmountBilled || 0).toLocaleString()}
          </div>
          <div className="rec-kpi-subtext">Cumulative invoiced net</div>
        </div>

        {/* Card 4: Total Amount Collected */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'collected' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #16a34a' }}
          onClick={() => handleCardClick('collected')}
          title="Actual revenue collected at desk"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Total Collected</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#dcfce7', color: '#15803d' }}>
              <TrendingUp size={15} />
            </div>
          </div>
          <div className="rec-kpi-value" style={{ color: '#16a34a' }}>
            ₹ {(summary?.totalAmountCollected || 0).toLocaleString()}
          </div>
          <div className="rec-kpi-subtext">Realized desk payments</div>
        </div>

        {/* Card 5: Pending Payments */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'pending' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #f59e0b' }}
          onClick={() => handleCardClick('pending')}
          title="Invoices awaiting initial payment"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Pending Bills</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#fef3c7', color: '#b45309' }}>
              <Clock size={15} />
            </div>
          </div>
          <div className="rec-kpi-value" style={{ color: '#d97706' }}>
            {summary?.pendingPayments ?? (summaryLoading ? '...' : 0)}
          </div>
          <div className="rec-kpi-subtext">Unpaid bills requiring collection</div>
        </div>

        {/* Card 6: Outstanding Balance */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'pending' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #ef4444' }}
          onClick={() => handleCardClick('pending')}
          title="Total pending receivables"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Outstanding Balance</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#fee2e2', color: '#dc2626' }}>
              <AlertCircle size={15} />
            </div>
          </div>
          <div className="rec-kpi-value" style={{ color: '#dc2626' }}>
            ₹ {(summary?.outstandingBalance || 0).toLocaleString()}
          </div>
          <div className="rec-kpi-subtext">Uncollected receivables</div>
        </div>

        {/* Card 7: Partially Paid Invoices */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'partiallyPaid' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #d97706' }}
          onClick={() => handleCardClick('partiallyPaid')}
          title="Invoices with partial payments"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Partially Paid</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#fef3c7', color: '#b45309' }}>
              <Receipt size={15} />
            </div>
          </div>
          <div className="rec-kpi-value" style={{ color: '#d97706' }}>
            {summary?.partiallyPaidInvoices ?? (summaryLoading ? '...' : 0)}
          </div>
          <div className="rec-kpi-subtext">Partial collections made</div>
        </div>

        {/* Card 8: Fully Paid Invoices */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'paid' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #10b981' }}
          onClick={() => handleCardClick('paid')}
          title="Fully cleared invoices"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Fully Paid</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#ecfdf5', color: '#047857' }}>
              <CheckCircle2 size={15} />
            </div>
          </div>
          <div className="rec-kpi-value" style={{ color: '#059669' }}>
            {summary?.fullyPaidInvoices ?? (summaryLoading ? '...' : 0)}
          </div>
          <div className="rec-kpi-subtext">Zero balance remaining</div>
        </div>

        {/* Card 9: Insurance Pending */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'insurancePending' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #8b5cf6' }}
          onClick={() => handleCardClick('insurancePending')}
          title="Bills awaiting insurance pre-auth or claim approval"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Insurance Pending</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#ede9fe', color: '#6d28d9' }}>
              <ShieldCheck size={15} />
            </div>
          </div>
          <div className="rec-kpi-value" style={{ color: '#7c3aed' }}>
            {summary?.insurancePending ?? (summaryLoading ? '...' : 0)}
          </div>
          <div className="rec-kpi-subtext">TPA claims under review</div>
        </div>

        {/* Card 10: Refunds Processed */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'refundsPending' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #6366f1' }}
          onClick={() => handleCardClick('refundsPending')}
          title="Invoices with refund adjustments"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Refund Adjustments</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#e0e7ff', color: '#4338ca' }}>
              <RotateCcw size={15} />
            </div>
          </div>
          <div className="rec-kpi-value" style={{ color: '#4f46e5' }}>
            {summary?.refundsPending ?? (summaryLoading ? '...' : 0)}
          </div>
          <div className="rec-kpi-subtext">Processed or requested</div>
        </div>

        {/* Card 11: Cancelled Invoices */}
        <div
          className={`rec-kpi-card ${activeCardFilter === 'cancelled' ? 'rec-kpi-card--active' : ''}`}
          style={{ borderLeft: '4px solid #94a3b8' }}
          onClick={() => handleCardClick('cancelled')}
          title="Voided and cancelled invoices"
        >
          <div className="rec-kpi-header">
            <span className="rec-kpi-title">Cancelled</span>
            <div className="rec-kpi-icon" style={{ backgroundColor: '#f1f5f9', color: '#64748b' }}>
              <Ban size={15} />
            </div>
          </div>
          <div className="rec-kpi-value" style={{ color: '#64748b' }}>
            {summary?.cancelledInvoices ?? (summaryLoading ? '...' : 0)}
          </div>
          <div className="rec-kpi-subtext">Voided with documented reason</div>
        </div>
      </div>

      {/* ── 4. Patient Search & Verification Console ── */}
      <div className="rec-patient-search-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
              Patient Lookup & Identity Verification
            </h3>
            <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Search by Patient ID, Name, Phone, Email, OPD Visit ID, Admission ID, Invoice #, or Receipt # to view financial status before transactions.
            </p>
          </div>
          {selectedVerifiedPatient && (
            <button
              type="button"
              className="rec-btn rec-btn--secondary rec-btn--sm"
              onClick={clearVerifiedPatient}
            >
              <X size={14} />
              <span>Clear Selected Patient</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSearchPatient}>
          <div className="rec-search-input-group">
            <Search size={18} className="rec-search-icon" />
            <input
              type="text"
              placeholder="Search by Patient ID (e.g. HMS-P-10042), Name, Phone, OPD Visit ID, Admission ID, or Invoice #..."
              value={patientSearchTerm}
              onChange={(e) => setPatientSearchTerm(e.target.value)}
              className="rec-search-input"
            />
            {patientSearchTerm && (
              <button
                type="button"
                className="rec-search-clear"
                onClick={() => {
                  setPatientSearchTerm('');
                  setPatientSearchResults([]);
                }}
              >
                <X size={16} />
              </button>
            )}
            <button type="submit" className="rec-btn rec-btn--primary" disabled={searchingPatient}>
              <Search size={16} />
              <span>{searchingPatient ? 'Searching...' : 'Find Patient'}</span>
            </button>
          </div>
        </form>

        {/* Dropdown candidates if multiple patients match */}
        {patientSearchResults.length > 1 && !selectedVerifiedPatient && (
          <div style={{ marginTop: '0.85rem', border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
            <div style={{ padding: '0.5rem 0.85rem', background: '#f8fafc', fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>
              Select matching patient ({patientSearchResults.length} found):
            </div>
            {patientSearchResults.map((p) => (
              <div
                key={p._id}
                onClick={() => handleSelectVerifiedPatient(p)}
                style={{
                  padding: '0.65rem 0.85rem',
                  borderTop: '1px solid #f1f5f9',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f0fdfa')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
              >
                <div>
                  <strong style={{ color: '#0f172a' }}>{p.fullName || `${p.firstName} ${p.lastName}`}</strong>
                  <span style={{ marginLeft: '0.5rem', fontSize: '0.78rem', color: '#64748b' }}>
                    ID: {p.patientId} • Phone: {p.phone || 'N/A'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: p.outstandingBalance > 0 ? '#dc2626' : '#16a34a' }}>
                    Due: ₹{(p.outstandingBalance || 0).toLocaleString()}
                  </span>
                  <ChevronRight size={14} color="#94a3b8" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Selected / Matched Patient Verification Card */}
        {selectedVerifiedPatient && (
          <div className="rec-patient-matched-card">
            <div className="rec-patient-matched-grid">
              {/* Profile Block */}
              <div className="rec-patient-info-block">
                <div className="rec-patient-avatar">
                  {selectedVerifiedPatient.firstName?.[0] || 'P'}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a' }}>
                      {selectedVerifiedPatient.fullName || `${selectedVerifiedPatient.firstName} ${selectedVerifiedPatient.lastName}`}
                    </span>
                    <span className="rec-badge rec-badge--type-opd">
                      ID: {selectedVerifiedPatient.patientId}
                    </span>
                    {selectedVerifiedPatient.isIdentityVerified && (
                      <span className="rec-badge rec-badge--paid" title="Identity Verified with official ID">
                        <UserCheck size={12} />
                        <span>ID Verified</span>
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                    Phone: {selectedVerifiedPatient.phone || 'N/A'} • Email: {selectedVerifiedPatient.email || 'N/A'} • Gender: {selectedVerifiedPatient.gender || 'N/A'}
                  </div>
                </div>
              </div>

              {/* Financial & Active Stay Summary */}
              <div className="rec-patient-financial-summary">
                <div className="rec-fin-pill">
                  <span className="rec-fin-pill__label">Outstanding Balance</span>
                  <span
                    className="rec-fin-pill__value"
                    style={{ color: (selectedVerifiedPatient.outstandingBalance || 0) > 0 ? '#dc2626' : '#16a34a' }}
                  >
                    ₹ {(selectedVerifiedPatient.outstandingBalance || 0).toLocaleString()}
                  </span>
                </div>

                <div className="rec-fin-pill">
                  <span className="rec-fin-pill__label">Active OPD Visits</span>
                  <span className="rec-fin-pill__value" style={{ color: '#0284c7' }}>
                    {selectedVerifiedPatient.activeOpdVisits?.length || 0}
                  </span>
                </div>

                <div className="rec-fin-pill">
                  <span className="rec-fin-pill__label">Inpatient Stay</span>
                  <span className="rec-fin-pill__value" style={{ color: selectedVerifiedPatient.activeAdmission ? '#d97706' : '#64748b' }}>
                    {selectedVerifiedPatient.activeAdmission
                      ? `${selectedVerifiedPatient.activeAdmission.ward} (${selectedVerifiedPatient.activeAdmission.bedNumber})`
                      : 'None'}
                  </span>
                </div>
              </div>

              {/* Quick Actions for Selected Patient */}
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="rec-btn rec-btn--primary rec-btn--sm"
                  onClick={() => openCreateInvoiceModal(selectedVerifiedPatient)}
                >
                  <Plus size={14} />
                  <span>Create Invoice</span>
                </button>
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary rec-btn--sm"
                  onClick={() => {
                    setSearchQuery(selectedVerifiedPatient.patientId);
                    setActiveCardFilter('');
                  }}
                >
                  <FileText size={14} />
                  <span>View All Invoices</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── 5. Search & Multi-Criteria Filter Toolbar ── */}
      <div className="rec-toolbar">
        {/* Search */}
        <div className="rec-toolbar-input">
          <input
            type="text"
            placeholder="Search invoice #, patient name, phone, OPD visit ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="rec-form-input"
          />
        </div>

        {/* Billing Type Filter */}
        <div className="rec-toolbar-filter-item">
          <select
            value={billingTypeFilter}
            onChange={(e) => setBillingTypeFilter(e.target.value)}
            className="rec-form-select"
          >
            <option value="all">All Billing Types</option>
            <option value="OPD">OPD Consultation</option>
            <option value="IPD">IPD Inpatient</option>
            <option value="Pharmacy">Pharmacy</option>
            <option value="Laboratory">Laboratory</option>
            <option value="Radiology">Radiology</option>
          </select>
        </div>

        {/* Payment Status Filter */}
        <div className="rec-toolbar-filter-item">
          <select
            value={paymentStatusFilter}
            onChange={(e) => setPaymentStatusFilter(e.target.value)}
            className="rec-form-select"
          >
            <option value="all">All Payment Statuses</option>
            <option value="Unpaid">Unpaid Only</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Paid">Fully Paid</option>
            <option value="Refunded">Refunded</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        {/* Payment Method Filter */}
        <div className="rec-toolbar-filter-item">
          <select
            value={paymentMethodFilter}
            onChange={(e) => setPaymentMethodFilter(e.target.value)}
            className="rec-form-select"
          >
            <option value="all">All Payment Methods</option>
            <option value="Cash at Desk">Cash at Desk</option>
            <option value="Credit / Debit Card">Credit / Debit Card</option>
            <option value="UPI / QR Code">UPI / QR Code</option>
            <option value="Direct Bank Transfer">Bank Transfer</option>
            <option value="Insurance Claim">Insurance Claim</option>
          </select>
        </div>

        {/* Date Range Start */}
        <div style={{ minWidth: '130px' }}>
          <input
            type="date"
            value={startDateFilter}
            onChange={(e) => setStartDateFilter(e.target.value)}
            className="rec-form-input"
            title="Start Date"
          />
        </div>

        {/* Date Range End */}
        <div style={{ minWidth: '130px' }}>
          <input
            type="date"
            value={endDateFilter}
            onChange={(e) => setEndDateFilter(e.target.value)}
            className="rec-form-input"
            title="End Date"
          />
        </div>

        {/* Reset */}
        {(searchQuery || billingTypeFilter !== 'all' || paymentStatusFilter !== 'all' || paymentMethodFilter !== 'all' || startDateFilter || endDateFilter || activeCardFilter) && (
          <button
            type="button"
            className="rec-btn rec-btn--secondary rec-btn--sm"
            onClick={handleResetFilters}
            title="Clear all filters"
          >
            <X size={14} />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* ── 6. Invoices Directory Registry Table ── */}
      <div className="rec-card">
        <div className="rec-card-header">
          <div>
            <h2 className="rec-card-title">Patient Invoices Registry</h2>
            <p className="rec-card-subtitle">
              Showing {bills.length} of {pagination.total} database records
              {activeCardFilter && ` (Filtered by: ${activeCardFilter})`}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Sort:</span>
            <select
              value={`${sortBy}-${sortOrder}`}
              onChange={(e) => {
                const [sb, so] = e.target.value.split('-');
                setSortBy(sb);
                setSortOrder(so);
              }}
              className="rec-form-select"
              style={{ width: 'auto', padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
            >
              <option value="createdAt-desc">Newest First</option>
              <option value="createdAt-asc">Oldest First</option>
              <option value="netAmount-desc">Highest Amount</option>
              <option value="netAmount-asc">Lowest Amount</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={32} className="rec-spin" style={{ margin: '0 auto 1rem', color: '#0891b2' }} />
            <p style={{ margin: 0, fontWeight: 600 }}>Querying database invoice records...</p>
          </div>
        ) : error ? (
          <div style={{ padding: '2rem' }}>
            <div className="rec-alert rec-alert--error">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          </div>
        ) : bills.length === 0 ? (
          <div style={{ padding: '3.5rem 2rem', textAlign: 'center' }}>
            <CreditCard size={48} style={{ margin: '0 auto 1rem', color: '#94a3b8' }} />
            <h3 style={{ margin: '0 0 0.5rem 0', color: '#1e293b' }}>No Invoices Found</h3>
            <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem' }}>
              No billing records match the active criteria. Click &quot;Reset&quot; or generate a new patient invoice.
            </p>
          </div>
        ) : (
          <div className="rec-table-wrapper">
            <table className="rec-table">
              <thead>
                <tr>
                  <th>Invoice # & Type</th>
                  <th>Patient Details</th>
                  <th>Visit / Admission</th>
                  <th>Bill Date</th>
                  <th>Gross Total (₹)</th>
                  <th>Paid (₹)</th>
                  <th>Balance Due (₹)</th>
                  <th>Insurance</th>
                  <th>Payment Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => {
                  const pName = b.patient
                    ? `${b.patient.firstName || ''} ${b.patient.lastName || ''}`.trim()
                    : b.patientName || 'Walk-in Patient';

                  const net = Number(b.netAmount) || 0;
                  const paid = Number(b.paidAmount) || 0;
                  const ref = Number(b.refundAmount) || 0;
                  const due = Math.max(0, Number((net - paid + ref).toFixed(2)));
                  const isPaid = b.paymentStatus === 'Paid' || (due === 0 && paid > 0);
                  const isPartiallyPaid = b.paymentStatus === 'Partially Paid' || (paid > 0 && due > 0);
                  const isCancelled = b.paymentStatus === 'Cancelled' || b.invoiceStatus === 'Cancelled';
                  const isRefunded = b.paymentStatus === 'Refunded' || b.paymentStatus === 'Partially Refunded';

                  const type = b.billingType || (b.admissionId ? 'IPD' : 'OPD');

                  return (
                    <tr key={b._id || b.id}>
                      {/* Invoice # & Type */}
                      <td>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>
                          {b.invoiceNumber || b.billNumber || b._id}
                        </div>
                        <div style={{ marginTop: '0.2rem' }}>
                          <span
                            className={`rec-badge ${
                              type === 'IPD'
                                ? 'rec-badge--type-ipd'
                                : type === 'Pharmacy'
                                ? 'rec-badge--type-pharm'
                                : type === 'Radiology'
                                ? 'rec-badge--type-rad'
                                : type === 'Laboratory'
                                ? 'rec-badge--type-lab'
                                : 'rec-badge--type-opd'
                            }`}
                          >
                            {type}
                          </span>
                        </div>
                      </td>

                      {/* Patient Details */}
                      <td>
                        <div
                          style={{ fontWeight: 700, color: '#0284c7', cursor: 'pointer' }}
                          onClick={() => {
                            if (b.patient && onSelectPatient) onSelectPatient(b.patient);
                          }}
                          title="Click to view patient profile"
                        >
                          {pName}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                          ID: {b.patient?.patientId || b.patientId || 'HMS-P-GENERAL'}
                          {b.patient?.phone && ` • ${b.patient.phone}`}
                        </div>
                      </td>

                      {/* Visit / Admission Ref */}
                      <td>
                        {b.admissionId ? (
                          <div style={{ fontSize: '0.8rem', color: '#701a75', fontWeight: 600 }}>
                            <Building2 size={12} style={{ display: 'inline', marginRight: '3px' }} />
                            {b.admissionId}
                          </div>
                        ) : b.opdVisitId ? (
                          <div style={{ fontSize: '0.8rem', color: '#0369a1', fontWeight: 600 }}>
                            {b.opdVisitId}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>General Desk</span>
                        )}
                      </td>

                      {/* Bill Date */}
                      <td>
                        <div style={{ fontSize: '0.84rem', color: '#334155' }}>
                          {b.billDate ? new Date(b.billDate).toLocaleDateString() : 'Today'}
                        </div>
                        {b.dueDate && (
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            Due: {new Date(b.dueDate).toLocaleDateString()}
                          </div>
                        )}
                      </td>

                      {/* Gross / Net Amount */}
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          ₹ {net.toLocaleString()}
                        </div>
                        {b.discount > 0 && (
                          <div style={{ fontSize: '0.72rem', color: '#16a34a' }}>
                            - ₹{b.discount} disc
                          </div>
                        )}
                      </td>

                      {/* Amount Paid */}
                      <td style={{ color: '#16a34a', fontWeight: 600 }}>
                        ₹ {paid.toLocaleString()}
                      </td>

                      {/* Balance Due */}
                      <td>
                        <span
                          style={{
                            fontWeight: 800,
                            color: isCancelled ? '#94a3b8' : due > 0 ? '#dc2626' : '#16a34a',
                          }}
                        >
                          ₹ {due.toLocaleString()}
                        </span>
                      </td>

                      {/* Insurance Status */}
                      <td>
                        {b.insurance?.hasInsurance ? (
                          <span className="rec-badge rec-badge--type-rad" title={`Provider: ${b.insurance.provider}`}>
                            <ShieldCheck size={11} />
                            <span>{b.insurance.claimStatus || 'Claim Pending'}</span>
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Self-Pay</span>
                        )}
                      </td>

                      {/* Payment Status Badge */}
                      <td>
                        <span
                          className={`rec-badge ${
                            isCancelled
                              ? 'rec-badge--cancelled'
                              : isPaid
                              ? 'rec-badge--paid'
                              : isPartiallyPaid
                              ? 'rec-badge--partially-paid'
                              : isRefunded
                              ? 'rec-badge--refunded'
                              : 'rec-badge--unpaid'
                          }`}
                        >
                          {isCancelled
                            ? 'Cancelled'
                            : isPaid
                            ? 'Paid'
                            : isPartiallyPaid
                            ? 'Partially Paid'
                            : isRefunded
                            ? 'Refunded'
                            : 'Unpaid'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div className="rec-actions-cell">
                          {/* View Details */}
                          <button
                            type="button"
                            className="rec-btn rec-btn--secondary rec-btn--sm"
                            onClick={() => openDetailsDrawer(b)}
                            title="View itemized breakdown, payments, and history"
                          >
                            <Eye size={14} />
                            <span>Details</span>
                          </button>

                          {/* Collect Payment */}
                          {!isPaid && !isCancelled && (
                            <button
                              type="button"
                              className="rec-btn rec-btn--primary rec-btn--sm"
                              onClick={() => openCollectModal(b)}
                              title="Collect payment at desk"
                            >
                              <CreditCard size={14} />
                              <span>Collect</span>
                            </button>
                          )}

                          {/* Print Invoice */}
                          <button
                            type="button"
                            className="rec-btn rec-btn--secondary rec-btn--sm"
                            onClick={() => setPrintInvoiceModal(b)}
                            title="Print official invoice"
                          >
                            <Printer size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="rec-pagination">
          <span>
            Showing page {pagination.page} of {pagination.pages} ({pagination.total} total invoices)
          </span>
          <div className="rec-pagination-controls">
            <button
              type="button"
              className="rec-btn rec-btn--secondary rec-btn--sm"
              disabled={pagination.page <= 1}
              onClick={() => setPagination((prev) => ({ ...prev, page: prev.page - 1 }))}
            >
              Previous
            </button>
            <button
              type="button"
              className="rec-btn rec-btn--secondary rec-btn--sm"
              disabled={pagination.page >= pagination.pages}
              onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ── 7. Slide-Out Invoice Details Drawer (5 Tabs) ── */}
      {detailsDrawerBill && (
        <div className="rec-drawer-overlay" onClick={() => setDetailsDrawerBill(null)}>
          <div className="rec-drawer" onClick={(e) => e.stopPropagation()}>
            {/* Drawer Header */}
            <div className="rec-drawer-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                    Invoice {detailsDrawerBill.invoiceNumber || detailsDrawerBill.billNumber}
                  </h3>
                  <span
                    className={`rec-badge ${
                      detailsDrawerBill.paymentStatus === 'Paid'
                        ? 'rec-badge--paid'
                        : detailsDrawerBill.paymentStatus === 'Partially Paid'
                        ? 'rec-badge--partially-paid'
                        : 'rec-badge--unpaid'
                    }`}
                  >
                    {detailsDrawerBill.paymentStatus}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Patient:{' '}
                  <strong>
                    {detailsDrawerBill.patient?.firstName
                      ? `${detailsDrawerBill.patient.firstName} ${detailsDrawerBill.patient.lastName}`
                      : detailsDrawerBill.patientName || 'Walk-in Patient'}
                  </strong>{' '}
                  ({detailsDrawerBill.patient?.patientId || detailsDrawerBill.patientId || 'HMS-P-GENERAL'})
                </div>
              </div>
              <button
                type="button"
                className="rec-modal-close"
                onClick={() => setDetailsDrawerBill(null)}
              >
                ×
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="rec-drawer-tabs">
              <button
                type="button"
                className={`rec-drawer-tab-btn ${drawerTab === 'overview' ? 'rec-drawer-tab-btn--active' : ''}`}
                onClick={() => setDrawerTab('overview')}
              >
                1. Overview & Charges
              </button>
              <button
                type="button"
                className={`rec-drawer-tab-btn ${drawerTab === 'payments' ? 'rec-drawer-tab-btn--active' : ''}`}
                onClick={() => setDrawerTab('payments')}
              >
                2. Payments & Receipts ({detailsDrawerBill.paymentHistory?.length || 0})
              </button>
              <button
                type="button"
                className={`rec-drawer-tab-btn ${drawerTab === 'discounts' ? 'rec-drawer-tab-btn--active' : ''}`}
                onClick={() => setDrawerTab('discounts')}
              >
                3. Concessions & Discounts
              </button>
              <button
                type="button"
                className={`rec-drawer-tab-btn ${drawerTab === 'refunds' ? 'rec-drawer-tab-btn--active' : ''}`}
                onClick={() => setDrawerTab('refunds')}
              >
                4. Refunds & Adjustments ({detailsDrawerBill.refundHistory?.length || 0})
              </button>
              <button
                type="button"
                className={`rec-drawer-tab-btn ${drawerTab === 'insurance' ? 'rec-drawer-tab-btn--active' : ''}`}
                onClick={() => setDrawerTab('insurance')}
              >
                5. Insurance & Claims
              </button>
            </div>

            {/* Drawer Body */}
            <div className="rec-drawer-body">
              {/* Tab 1: Overview & Charges */}
              {drawerTab === 'overview' && (
                <div>
                  {/* Meta Card */}
                  <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.82rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.5rem' }}>
                      <div>
                        <span style={{ color: '#64748b' }}>Billing Type:</span>{' '}
                        <strong>{detailsDrawerBill.billingType || (detailsDrawerBill.admissionId ? 'IPD' : 'OPD')}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Date Issued:</span>{' '}
                        <strong>{detailsDrawerBill.billDate ? new Date(detailsDrawerBill.billDate).toLocaleDateString() : 'Today'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Branch:</span>{' '}
                        <strong>{detailsDrawerBill.branchCode || 'MAIN-01'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Created By:</span>{' '}
                        <strong>{detailsDrawerBill.createdBy || 'Staff'}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Items Breakdown Table */}
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden', marginBottom: '1.25rem' }}>
                    <table className="rec-table" style={{ margin: 0 }}>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Service / Item</th>
                          <th>Category</th>
                          <th style={{ textAlign: 'center' }}>Qty</th>
                          <th style={{ textAlign: 'right' }}>Unit Price (₹)</th>
                          <th style={{ textAlign: 'right' }}>Total (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(detailsDrawerBill.items && detailsDrawerBill.items.length > 0
                          ? detailsDrawerBill.items
                          : [{ description: 'Hospital Consultation & Diagnostics', category: 'Consultation', quantity: 1, unitPrice: detailsDrawerBill.totalAmount || 500, total: detailsDrawerBill.totalAmount || 500 }]
                        ).map((item, idx) => (
                          <tr key={idx}>
                            <td style={{ color: '#94a3b8' }}>{idx + 1}</td>
                            <td style={{ fontWeight: 600 }}>{item.description || item.name}</td>
                            <td>
                              <span className="rec-badge rec-badge--type-opd" style={{ fontSize: '0.68rem' }}>
                                {item.category || 'Other'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>{item.quantity || 1}</td>
                            <td style={{ textAlign: 'right' }}>₹ {(item.unitPrice || 0).toLocaleString()}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>₹ {(item.total || 0).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Financial Balance Summary */}
                  <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.88rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>Subtotal (Gross):</span>
                      <strong>₹ {(detailsDrawerBill.totalAmount || 0).toLocaleString()}</strong>
                    </div>
                    {detailsDrawerBill.discount > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                        <span>Discount / Concession:</span>
                        <span>- ₹ {(detailsDrawerBill.discount || 0).toLocaleString()}</span>
                      </div>
                    )}
                    {detailsDrawerBill.tax > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                        <span>Applicable Taxes:</span>
                        <span>+ ₹ {(detailsDrawerBill.tax || 0).toLocaleString()}</span>
                      </div>
                    )}
                    <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.2rem 0' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.98rem' }}>
                      <span>Net Billed Amount:</span>
                      <span>₹ {(detailsDrawerBill.netAmount || 0).toLocaleString()}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a', fontWeight: 700 }}>
                      <span>Amount Collected to Date:</span>
                      <span>₹ {(detailsDrawerBill.paidAmount || 0).toLocaleString()}</span>
                    </div>
                    {detailsDrawerBill.refundAmount > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6d28d9' }}>
                        <span>Refunded:</span>
                        <span>- ₹ {(detailsDrawerBill.refundAmount || 0).toLocaleString()}</span>
                      </div>
                    )}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontWeight: 800,
                        fontSize: '1.15rem',
                        paddingTop: '0.35rem',
                        borderTop: '2px dashed #cbd5e1',
                      }}
                    >
                      <span style={{ color: '#0f172a' }}>Balance Due:</span>
                      <span style={{ color: (detailsDrawerBill.outstanding || 0) > 0 ? '#dc2626' : '#16a34a' }}>
                        ₹ {(detailsDrawerBill.outstanding || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Payments & Receipts */}
              {drawerTab === 'payments' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Collected Desk Payments</h4>
                    {(detailsDrawerBill.outstanding || 0) > 0 && (
                      <button
                        type="button"
                        className="rec-btn rec-btn--primary rec-btn--sm"
                        onClick={() => openCollectModal(detailsDrawerBill)}
                      >
                        <CreditCard size={14} />
                        <span>Collect Payment</span>
                      </button>
                    )}
                  </div>

                  {!detailsDrawerBill.paymentHistory || detailsDrawerBill.paymentHistory.length === 0 ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                      <CreditCard size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
                      <p style={{ margin: 0 }}>No payments recorded yet for this invoice.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {detailsDrawerBill.paymentHistory.map((p, i) => (
                        <div
                          key={p._id || i}
                          style={{
                            padding: '0.85rem 1rem',
                            border: '1px solid #e2e8f0',
                            borderRadius: '8px',
                            background: '#ffffff',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <strong style={{ color: '#16a34a', fontSize: '1rem' }}>
                                ₹ {p.amount.toLocaleString()}
                              </strong>
                              <span className="rec-badge rec-badge--type-pharm">
                                {p.paymentMethod || 'Cash at Desk'}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                              Receipt: <strong>{p.receiptNumber || 'N/A'}</strong> • Txn: {p.transactionId || 'N/A'}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                              {p.paidAt ? new Date(p.paidAt).toLocaleString() : 'Today'} • Cashier: {p.recordedBy || 'Staff'}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="rec-btn rec-btn--secondary rec-btn--sm"
                            onClick={() =>
                              setReceiptModal({
                                receiptNumber: p.receiptNumber || `RCPT-${Date.now().toString().slice(-6)}`,
                                transactionId: p.transactionId,
                                date: p.paidAt ? new Date(p.paidAt).toLocaleDateString() : 'Today',
                                time: p.paidAt ? new Date(p.paidAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
                                patientName: detailsDrawerBill.patientName || `${detailsDrawerBill.patient?.firstName} ${detailsDrawerBill.patient?.lastName}`,
                                patientId: detailsDrawerBill.patient?.patientId || detailsDrawerBill.patientId,
                                invoiceNumber: detailsDrawerBill.invoiceNumber,
                                billNumber: detailsDrawerBill.invoiceNumber,
                                amountPaid: p.amount,
                                paymentMethod: p.paymentMethod || 'Cash at Desk',
                                remainingDue: detailsDrawerBill.outstanding || 0,
                                receivedBy: p.recordedBy || 'Front Desk Staff',
                              })
                            }
                          >
                            <Printer size={13} />
                            <span>Receipt</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: Concessions & Discounts */}
              {drawerTab === 'discounts' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Concessions & Authorized Discounts</h4>
                    {detailsDrawerBill.paymentStatus !== 'Paid' && detailsDrawerBill.paymentStatus !== 'Cancelled' && (
                      <button
                        type="button"
                        className="rec-btn rec-btn--secondary rec-btn--sm"
                        onClick={() => openDiscountModal(detailsDrawerBill)}
                      >
                        <Tag size={14} />
                        <span>Apply Discount</span>
                      </button>
                    )}
                  </div>

                  {detailsDrawerBill.discount <= 0 && (!detailsDrawerBill.discounts || detailsDrawerBill.discounts.length === 0) ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                      <Tag size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
                      <p style={{ margin: 0 }}>No discounts or concessions applied to this invoice.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <div style={{ padding: '0.85rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#166534' }}>
                          <span>Total Discount Deducted:</span>
                          <span>₹ {(detailsDrawerBill.discount || 0).toLocaleString()}</span>
                        </div>
                        {detailsDrawerBill.discountReason && (
                          <div style={{ fontSize: '0.8rem', color: '#15803d', marginTop: '0.35rem' }}>
                            Reason: {detailsDrawerBill.discountReason}
                          </div>
                        )}
                        {detailsDrawerBill.discountApprovedBy && (
                          <div style={{ fontSize: '0.74rem', color: '#166534', marginTop: '0.15rem' }}>
                            Approved By: {detailsDrawerBill.discountApprovedBy}
                          </div>
                        )}
                      </div>

                      {detailsDrawerBill.discounts && detailsDrawerBill.discounts.map((d, i) => (
                        <div key={i} style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '0.82rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                            <span>{d.type} Discount</span>
                            <span style={{ color: '#16a34a' }}>₹ {d.amount}</span>
                          </div>
                          <div style={{ color: '#64748b', fontSize: '0.78rem', marginTop: '0.2rem' }}>
                            {d.reason}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 4: Refunds & Adjustments */}
              {drawerTab === 'refunds' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Refund Transactions</h4>
                    {detailsDrawerBill.paidAmount > 0 && (
                      <button
                        type="button"
                        className="rec-btn rec-btn--secondary rec-btn--sm"
                        onClick={() => openRefundModal(detailsDrawerBill)}
                      >
                        <RotateCcw size={14} />
                        <span>Issue Refund</span>
                      </button>
                    )}
                  </div>

                  {!detailsDrawerBill.refundHistory || detailsDrawerBill.refundHistory.length === 0 ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                      <RotateCcw size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
                      <p style={{ margin: 0 }}>No refunds issued for this invoice.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {detailsDrawerBill.refundHistory.map((r, i) => (
                        <div
                          key={r.refundId || i}
                          style={{
                            padding: '0.85rem 1rem',
                            border: '1px solid #ede9fe',
                            background: '#faf5ff',
                            borderRadius: '8px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ color: '#6d28d9', fontSize: '1rem' }}>
                              - ₹ {r.amount.toLocaleString()}
                            </strong>
                            <span className="rec-badge rec-badge--refunded">{r.status || 'Completed'}</span>
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#4c1d95', marginTop: '0.25rem' }}>
                            Refund ID: <strong>{r.refundId}</strong> via {r.paymentMethod || 'Cash'}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#6b21a8', marginTop: '0.2rem' }}>
                            Reason: {r.reason}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                            Processed on {r.refundedAt ? new Date(r.refundedAt).toLocaleString() : 'Today'} by {r.processedBy || 'Staff'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 5: Insurance & Claims */}
              {drawerTab === 'insurance' && (
                <div>
                  <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700 }}>
                    Insurance Coverage & TPA Claims
                  </h4>

                  {!detailsDrawerBill.insurance?.hasInsurance ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                      <ShieldCheck size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
                      <p style={{ margin: 0 }}>This invoice is billed under Self-Pay (No Insurance attached).</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
                      <div style={{ padding: '0.85rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                          <div>
                            <span style={{ color: '#64748b' }}>Provider:</span>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                              {detailsDrawerBill.insurance.provider || 'National Insurance'}
                            </div>
                          </div>
                          <div>
                            <span style={{ color: '#64748b' }}>Policy / Member ID:</span>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                              {detailsDrawerBill.insurance.policyNumber || 'POL-99214'}
                            </div>
                          </div>
                          <div>
                            <span style={{ color: '#64748b' }}>Claim Reference:</span>
                            <div style={{ fontWeight: 600 }}>{detailsDrawerBill.insurance.claimReference || 'Pending Submission'}</div>
                          </div>
                          <div>
                            <span style={{ color: '#64748b' }}>Claim Status:</span>
                            <div>
                              <span className="rec-badge rec-badge--type-rad">
                                {detailsDrawerBill.insurance.claimStatus || 'Pending'}
                              </span>
                            </div>
                          </div>
                          <div>
                            <span style={{ color: '#64748b' }}>Pre-Authorization:</span>
                            <div>
                              <span className="rec-badge rec-badge--type-opd">
                                {detailsDrawerBill.insurance.preAuthStatus || 'Not Applicable'}
                              </span>
                            </div>
                          </div>
                          <div>
                            <span style={{ color: '#64748b' }}>Settlement Status:</span>
                            <div>
                              <span className="rec-badge rec-badge--type-pharm">
                                {detailsDrawerBill.insurance.settlementStatus || 'Unsettled'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div style={{ padding: '0.85rem', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '8px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                          <span style={{ color: '#0369a1' }}>Claimed Amount:</span>
                          <strong style={{ color: '#0369a1' }}>₹ {(detailsDrawerBill.insurance.claimAmount || 0).toLocaleString()}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#16a34a' }}>Approved / Covered Amount:</span>
                          <strong style={{ color: '#16a34a' }}>₹ {(detailsDrawerBill.insurance.approvedAmount || 0).toLocaleString()}</strong>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Drawer Footer Actions */}
            <div className="rec-drawer-footer">
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary rec-btn--sm"
                  onClick={() => openReminderModal(detailsDrawerBill)}
                  title="Send payment reminder to patient"
                >
                  <Bell size={14} />
                  <span>Reminder</span>
                </button>
                {detailsDrawerBill.paymentStatus !== 'Cancelled' && (
                  <button
                    type="button"
                    className="rec-btn rec-btn--danger rec-btn--sm"
                    onClick={() => openCancelModal(detailsDrawerBill)}
                    title="Cancel or void invoice"
                  >
                    <Ban size={14} />
                    <span>Cancel Invoice</span>
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary rec-btn--sm"
                  onClick={() => setPrintInvoiceModal(detailsDrawerBill)}
                >
                  <Printer size={14} />
                  <span>Print Invoice</span>
                </button>
                {(detailsDrawerBill.outstanding || 0) > 0 && detailsDrawerBill.paymentStatus !== 'Cancelled' && (
                  <button
                    type="button"
                    className="rec-btn rec-btn--primary rec-btn--sm"
                    onClick={() => openCollectModal(detailsDrawerBill)}
                  >
                    <CreditCard size={14} />
                    <span>Collect Payment</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 8. Modal: Collect Payment at Desk ── */}
      {paymentModal.open && (
        <div className="rec-modal-overlay" onClick={() => setPaymentModal({ ...paymentModal, open: false })}>
          <div className="rec-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title">Collect Payment at Desk</h3>
              <button
                type="button"
                className="rec-modal-close"
                onClick={() => setPaymentModal({ ...paymentModal, open: false })}
              >
                ×
              </button>
            </div>
            <form onSubmit={handlePaymentSubmit}>
              <div className="rec-modal-body">
                <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                    <span style={{ color: '#64748b' }}>Patient:</span>
                    <strong>
                      {paymentModal.bill?.patientName ||
                        `${paymentModal.bill?.patient?.firstName} ${paymentModal.bill?.patient?.lastName}`}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                    <span style={{ color: '#64748b' }}>Invoice Number:</span>
                    <strong>{paymentModal.bill?.invoiceNumber}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626', fontWeight: 700, fontSize: '0.95rem' }}>
                    <span>Outstanding Due:</span>
                    <span>₹ {(paymentModal.bill?.outstanding || 0).toLocaleString()}</span>
                  </div>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Payment Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={paymentModal.bill?.outstanding || undefined}
                    value={paymentModal.amount}
                    onChange={(e) => setPaymentModal({ ...paymentModal, amount: e.target.value })}
                    className="rec-form-input"
                    placeholder="Enter amount to receive"
                  />
                  <div className="rec-form-hint">
                    Overpayment is restricted. Maximum acceptable: ₹{(paymentModal.bill?.outstanding || 0).toLocaleString()}
                  </div>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Payment Method *</label>
                  <select
                    value={paymentModal.paymentMethod}
                    onChange={(e) => setPaymentModal({ ...paymentModal, paymentMethod: e.target.value })}
                    className="rec-form-select"
                  >
                    <option value="Cash at Desk">Cash at Desk</option>
                    <option value="Credit / Debit Card">Credit / Debit Card</option>
                    <option value="UPI / QR Code">UPI / QR Code</option>
                    <option value="Direct Bank Transfer">Direct Bank Transfer</option>
                    <option value="Insurance Claim">Insurance Claim</option>
                  </select>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Transaction / POS Reference ID</label>
                  <input
                    type="text"
                    value={paymentModal.referenceNumber}
                    onChange={(e) => setPaymentModal({ ...paymentModal, referenceNumber: e.target.value })}
                    className="rec-form-input"
                    placeholder="e.g. POS-AUTH-99182 / UPI-REF-4412"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Cashier Notes</label>
                  <input
                    type="text"
                    value={paymentModal.notes}
                    onChange={(e) => setPaymentModal({ ...paymentModal, notes: e.target.value })}
                    className="rec-form-input"
                    placeholder="Optional cashier remarks"
                  />
                </div>
              </div>

              <div className="rec-modal-footer">
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  onClick={() => setPaymentModal({ ...paymentModal, open: false })}
                >
                  Cancel
                </button>
                <button type="submit" className="rec-btn rec-btn--primary" disabled={submittingAction}>
                  <CreditCard size={16} />
                  <span>{submittingAction ? 'Processing...' : 'Confirm & Generate Receipt'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 9. Modal: Create New Patient Invoice ── */}
      {createInvoiceModal.open && (
        <div className="rec-modal-overlay" onClick={() => setCreateInvoiceModal({ ...createInvoiceModal, open: false })}>
          <div className="rec-modal-card" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title">Generate Patient Invoice</h3>
              <button
                type="button"
                className="rec-modal-close"
                onClick={() => setCreateInvoiceModal({ ...createInvoiceModal, open: false })}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleCreateInvoiceSubmit}>
              <div className="rec-modal-body">
                {/* Patient Picker / Display */}
                <div style={{ padding: '0.85rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', marginBottom: '1.25rem' }}>
                  {createInvoiceModal.patient ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>
                          {createInvoiceModal.patient.fullName || `${createInvoiceModal.patient.firstName} ${createInvoiceModal.patient.lastName}`}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                          ID: {createInvoiceModal.patient.patientId} • Phone: {createInvoiceModal.patient.phone || 'N/A'}
                        </div>
                      </div>
                      <span className="rec-badge rec-badge--type-opd">Patient Verified</span>
                    </div>
                  ) : (
                    <div style={{ color: '#dc2626', fontSize: '0.85rem' }}>
                      No patient selected. Please use the Patient Lookup above or pick a verified patient.
                    </div>
                  )}
                </div>

                {/* Billing Category & Visit Details */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '1rem' }}>
                  <div className="rec-form-group" style={{ margin: 0 }}>
                    <label className="rec-form-label">Billing Category *</label>
                    <select
                      value={createInvoiceModal.billingType}
                      onChange={(e) => setCreateInvoiceModal({ ...createInvoiceModal, billingType: e.target.value })}
                      className="rec-form-select"
                    >
                      <option value="OPD">OPD Outpatient Consultation</option>
                      <option value="IPD">IPD Inpatient Stay</option>
                      <option value="Pharmacy">Pharmacy Dispensation</option>
                      <option value="Laboratory">Laboratory Diagnostics</option>
                      <option value="Radiology">Medical Imaging</option>
                      <option value="General">General Hospital Services</option>
                    </select>
                  </div>

                  <div className="rec-form-group" style={{ margin: 0 }}>
                    <label className="rec-form-label">Department</label>
                    <input
                      type="text"
                      value={createInvoiceModal.departmentName}
                      onChange={(e) => setCreateInvoiceModal({ ...createInvoiceModal, departmentName: e.target.value })}
                      className="rec-form-input"
                      placeholder="e.g. General Medicine / Cardiology"
                    />
                  </div>
                </div>

                {/* Visit / Admission Ref Link */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '1rem' }}>
                  <div className="rec-form-group" style={{ margin: 0 }}>
                    <label className="rec-form-label">OPD Visit ID (if applicable)</label>
                    <input
                      type="text"
                      value={createInvoiceModal.opdVisitId}
                      onChange={(e) => setCreateInvoiceModal({ ...createInvoiceModal, opdVisitId: e.target.value })}
                      className="rec-form-input"
                      placeholder="e.g. OPD-2611-0001"
                    />
                  </div>

                  <div className="rec-form-group" style={{ margin: 0 }}>
                    <label className="rec-form-label">Admission ID (if IPD)</label>
                    <input
                      type="text"
                      value={createInvoiceModal.admissionId}
                      onChange={(e) => setCreateInvoiceModal({ ...createInvoiceModal, admissionId: e.target.value })}
                      className="rec-form-input"
                      placeholder="e.g. ADM-2611-0001"
                    />
                  </div>
                </div>

                {/* Itemized Charges Builder */}
                <div style={{ marginBottom: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <label className="rec-form-label" style={{ margin: 0 }}>Itemized Billable Services *</label>
                    <button
                      type="button"
                      className="rec-btn rec-btn--secondary rec-btn--sm"
                      onClick={handleAddItemRow}
                    >
                      <Plus size={13} />
                      <span>Add Item</span>
                    </button>
                  </div>

                  <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
                    <table className="rec-table" style={{ margin: 0, fontSize: '0.82rem' }}>
                      <thead>
                        <tr>
                          <th>Description</th>
                          <th>Category</th>
                          <th style={{ width: '70px', textAlign: 'center' }}>Qty</th>
                          <th style={{ width: '100px', textAlign: 'right' }}>Price (₹)</th>
                          <th style={{ width: '100px', textAlign: 'right' }}>Total (₹)</th>
                          <th style={{ width: '40px' }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {createInvoiceModal.items.map((it, idx) => (
                          <tr key={idx}>
                            <td>
                              <input
                                type="text"
                                required
                                value={it.description}
                                onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                                className="rec-form-input"
                                style={{ padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                                placeholder="Service description"
                              />
                            </td>
                            <td>
                              <select
                                value={it.category}
                                onChange={(e) => handleItemChange(idx, 'category', e.target.value)}
                                className="rec-form-select"
                                style={{ padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                              >
                                <option value="Consultation">Consultation</option>
                                <option value="Bed Charge">Bed Charge</option>
                                <option value="Laboratory">Laboratory</option>
                                <option value="Radiology">Radiology</option>
                                <option value="Pharmacy">Pharmacy</option>
                                <option value="Procedure">Procedure</option>
                                <option value="Nursing">Nursing</option>
                                <option value="Other">Other</option>
                              </select>
                            </td>
                            <td>
                              <input
                                type="number"
                                min={1}
                                required
                                value={it.quantity}
                                onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                                className="rec-form-input"
                                style={{ padding: '0.35rem 0.5rem', textAlign: 'center', fontSize: '0.82rem' }}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min={0}
                                required
                                value={it.unitPrice}
                                onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                                className="rec-form-input"
                                style={{ padding: '0.35rem 0.5rem', textAlign: 'right', fontSize: '0.82rem' }}
                              />
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>
                              ₹ {(it.total || 0).toLocaleString()}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {createInvoiceModal.items.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItemRow(idx)}
                                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444' }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Financial Summary & Concessions */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '1rem' }}>
                  <div className="rec-form-group" style={{ margin: 0 }}>
                    <label className="rec-form-label">Authorized Concession / Discount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={createInvoiceModal.discount}
                      onChange={(e) => setCreateInvoiceModal({ ...createInvoiceModal, discount: e.target.value })}
                      className="rec-form-input"
                      placeholder="0"
                    />
                  </div>

                  <div className="rec-form-group" style={{ margin: 0 }}>
                    <label className="rec-form-label">Concession Reason</label>
                    <input
                      type="text"
                      value={createInvoiceModal.discountReason}
                      onChange={(e) => setCreateInvoiceModal({ ...createInvoiceModal, discountReason: e.target.value })}
                      className="rec-form-input"
                      placeholder="e.g. Senior Citizen Concession / Staff"
                    />
                  </div>
                </div>

                {/* Totals Preview Banner */}
                <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                    Subtotal: <strong>₹ {calculatedInvoiceTotals.subtotal.toLocaleString()}</strong> | Discount: -₹ {calculatedInvoiceTotals.disc.toLocaleString()}
                  </div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0891b2' }}>
                    Net Amount: ₹ {calculatedInvoiceTotals.net.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="rec-modal-footer">
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  onClick={() => setCreateInvoiceModal({ ...createInvoiceModal, open: false })}
                >
                  Cancel
                </button>
                <button type="submit" className="rec-btn rec-btn--primary" disabled={submittingAction}>
                  <CheckCircle2 size={16} />
                  <span>{submittingAction ? 'Creating...' : 'Issue Invoice'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 10. Modal: Apply Discount / Concession ── */}
      {discountModal.open && (
        <div className="rec-modal-overlay" onClick={() => setDiscountModal({ ...discountModal, open: false })}>
          <div className="rec-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title">Apply Concession / Discount</h3>
              <button
                type="button"
                className="rec-modal-close"
                onClick={() => setDiscountModal({ ...discountModal, open: false })}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleDiscountSubmit}>
              <div className="rec-modal-body">
                <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                  <div>Invoice: <strong>{discountModal.bill?.invoiceNumber}</strong></div>
                  <div>Gross Amount: <strong>₹ {(discountModal.bill?.totalAmount || 0).toLocaleString()}</strong></div>
                  <div>Current Net: <strong>₹ {(discountModal.bill?.netAmount || 0).toLocaleString()}</strong></div>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Discount Type *</label>
                  <select
                    value={discountModal.discountType}
                    onChange={(e) => setDiscountModal({ ...discountModal, discountType: e.target.value })}
                    className="rec-form-select"
                  >
                    <option value="Fixed">Fixed Amount (₹)</option>
                    <option value="Percentage">Percentage (%)</option>
                  </select>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">
                    Discount Value {discountModal.discountType === 'Percentage' ? '(%)' : '(₹)'} *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={discountModal.discountType === 'Percentage' ? 100 : discountModal.bill?.totalAmount}
                    value={discountModal.discountValue}
                    onChange={(e) => setDiscountModal({ ...discountModal, discountValue: e.target.value })}
                    className="rec-form-input"
                    placeholder={discountModal.discountType === 'Percentage' ? 'e.g. 15%' : 'e.g. 250'}
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Mandatory Approval Reason *</label>
                  <input
                    type="text"
                    required
                    value={discountModal.reason}
                    onChange={(e) => setDiscountModal({ ...discountModal, reason: e.target.value })}
                    className="rec-form-input"
                    placeholder="e.g. Authorized BPL waiver / Hospital Staff discount"
                  />
                </div>
              </div>

              <div className="rec-modal-footer">
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  onClick={() => setDiscountModal({ ...discountModal, open: false })}
                >
                  Cancel
                </button>
                <button type="submit" className="rec-btn rec-btn--primary" disabled={submittingAction}>
                  <Tag size={16} />
                  <span>{submittingAction ? 'Applying...' : 'Apply Discount'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 11. Modal: Process Refund ── */}
      {refundModal.open && (
        <div className="rec-modal-overlay" onClick={() => setRefundModal({ ...refundModal, open: false })}>
          <div className="rec-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title">Process Patient Refund</h3>
              <button
                type="button"
                className="rec-modal-close"
                onClick={() => setRefundModal({ ...refundModal, open: false })}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleRefundSubmit}>
              <div className="rec-modal-body">
                <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                  <div>Invoice: <strong>{refundModal.bill?.invoiceNumber}</strong></div>
                  <div>Amount Collected: <strong>₹ {(refundModal.bill?.paidAmount || 0).toLocaleString()}</strong></div>
                  <div>Prior Refunds: <strong>₹ {(refundModal.bill?.refundAmount || 0).toLocaleString()}</strong></div>
                  <div style={{ color: '#16a34a', fontWeight: 700, marginTop: '0.25rem' }}>
                    Max Refundable Balance: ₹ {Math.max(0, (refundModal.bill?.paidAmount || 0) - (refundModal.bill?.refundAmount || 0)).toLocaleString()}
                  </div>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Refund Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={Math.max(0, (refundModal.bill?.paidAmount || 0) - (refundModal.bill?.refundAmount || 0))}
                    value={refundModal.amount}
                    onChange={(e) => setRefundModal({ ...refundModal, amount: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Refund Method *</label>
                  <select
                    value={refundModal.paymentMethod}
                    onChange={(e) => setRefundModal({ ...refundModal, paymentMethod: e.target.value })}
                    className="rec-form-select"
                  >
                    <option value="Cash">Cash at Desk</option>
                    <option value="Card Reversal">Card Reversal</option>
                    <option value="UPI Reversal">UPI Reversal</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Mandatory Refund Reason *</label>
                  <input
                    type="text"
                    required
                    value={refundModal.reason}
                    onChange={(e) => setRefundModal({ ...refundModal, reason: e.target.value })}
                    className="rec-form-input"
                    placeholder="e.g. Cancelled doctor consultation / Overcharge correction"
                  />
                </div>
              </div>

              <div className="rec-modal-footer">
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  onClick={() => setRefundModal({ ...refundModal, open: false })}
                >
                  Cancel
                </button>
                <button type="submit" className="rec-btn rec-btn--danger" disabled={submittingAction}>
                  <RotateCcw size={16} />
                  <span>{submittingAction ? 'Processing...' : 'Confirm Refund'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 12. Modal: Cancel Invoice ── */}
      {cancelModal.open && (
        <div className="rec-modal-overlay" onClick={() => setCancelModal({ ...cancelModal, open: false })}>
          <div className="rec-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title" style={{ color: '#dc2626' }}>Void / Cancel Invoice</h3>
              <button
                type="button"
                className="rec-modal-close"
                onClick={() => setCancelModal({ ...cancelModal, open: false })}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleCancelSubmit}>
              <div className="rec-modal-body">
                <div className="rec-alert rec-alert--error" style={{ marginBottom: '1.25rem' }}>
                  <AlertCircle size={18} />
                  <div>
                    <strong>Warning:</strong> Voiding an invoice is irreversible. Cancelled invoices are archived from active revenue metrics.
                  </div>
                </div>

                <div style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
                  Invoice: <strong>{cancelModal.bill?.invoiceNumber}</strong> (₹{cancelModal.bill?.netAmount})
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Mandatory Cancellation Reason *</label>
                  <input
                    type="text"
                    required
                    value={cancelModal.reason}
                    onChange={(e) => setCancelModal({ ...cancelModal, reason: e.target.value })}
                    className="rec-form-input"
                    placeholder="e.g. Duplicate visit registration / Patient transferred"
                  />
                </div>
              </div>

              <div className="rec-modal-footer">
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  onClick={() => setCancelModal({ ...cancelModal, open: false })}
                >
                  Close
                </button>
                <button type="submit" className="rec-btn rec-btn--danger" disabled={submittingAction}>
                  <Ban size={16} />
                  <span>{submittingAction ? 'Cancelling...' : 'Confirm Cancellation'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 13. Modal: Payment Reminder ── */}
      {reminderModal.open && (
        <div className="rec-modal-overlay" onClick={() => setReminderModal({ ...reminderModal, open: false })}>
          <div className="rec-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title">Send Payment Reminder</h3>
              <button
                type="button"
                className="rec-modal-close"
                onClick={() => setReminderModal({ ...reminderModal, open: false })}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleReminderSubmit}>
              <div className="rec-modal-body">
                <p style={{ fontSize: '0.88rem', color: '#64748b', marginBottom: '1.25rem' }}>
                  Send formal hospital payment reminder for Invoice{' '}
                  <strong>{reminderModal.bill?.invoiceNumber}</strong> (Outstanding Due: ₹{reminderModal.bill?.outstanding}).
                </p>

                <div className="rec-form-group">
                  <label className="rec-form-label">Notification Channel *</label>
                  <select
                    value={reminderModal.channel}
                    onChange={(e) => setReminderModal({ ...reminderModal, channel: e.target.value })}
                    className="rec-form-select"
                  >
                    <option value="Email">Email Notification</option>
                    <option value="SMS">SMS Text Message</option>
                    <option value="In-App">In-App Patient Portal Alert</option>
                  </select>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Custom Remark / Note</label>
                  <input
                    type="text"
                    value={reminderModal.notes}
                    onChange={(e) => setReminderModal({ ...reminderModal, notes: e.target.value })}
                    className="rec-form-input"
                    placeholder="Optional message text"
                  />
                </div>
              </div>

              <div className="rec-modal-footer">
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  onClick={() => setReminderModal({ ...reminderModal, open: false })}
                >
                  Cancel
                </button>
                <button type="submit" className="rec-btn rec-btn--primary" disabled={submittingAction}>
                  <Bell size={16} />
                  <span>{submittingAction ? 'Sending...' : 'Dispatch Reminder'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 14. Printable Official Payment Receipt Modal ── */}
      {receiptModal && (
        <div className="rec-modal-overlay" onClick={() => setReceiptModal(null)}>
          <div className="rec-modal-card" style={{ maxWidth: '480px', padding: 0 }} onClick={(e) => e.stopPropagation()}>
            <div className="rec-print-area" style={{ padding: '2rem', backgroundColor: '#ffffff', borderRadius: '12px' }}>
              <div style={{ textAlign: 'center', borderBottom: '2px solid #0891b2', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                <div style={{ fontWeight: 800, fontSize: '1.2rem', color: '#0f172a' }}>HEALTHCARE MEDICAL SYSTEM</div>
                <div style={{ fontSize: '0.76rem', color: '#64748b' }}>OFFICIAL FRONT-DESK PAYMENT RECEIPT</div>
                <div style={{ fontSize: '0.75rem', color: '#0891b2', fontWeight: 700, marginTop: '0.2rem' }}>
                  Receipt #: {receiptModal.receiptNumber}
                </div>
              </div>

              <div style={{ fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Date & Time:</span>
                  <span>{receiptModal.date} {receiptModal.time}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Patient Name:</span>
                  <strong>{receiptModal.patientName}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Patient ID:</span>
                  <span>{receiptModal.patientId}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Invoice Reference:</span>
                  <span>{receiptModal.invoiceNumber || receiptModal.billNumber}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Payment Method:</span>
                  <span>{receiptModal.paymentMethod}</span>
                </div>
                {receiptModal.transactionId && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Transaction Ref:</span>
                    <span>{receiptModal.transactionId}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Cashier:</span>
                  <span>{receiptModal.receivedBy}</span>
                </div>
                <hr style={{ border: 'none', borderTop: '1px dashed #cbd5e1', margin: '0.35rem 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem', fontWeight: 800 }}>
                  <span style={{ color: '#0f172a' }}>Amount Paid:</span>
                  <span style={{ color: '#16a34a' }}>₹ {(receiptModal.amountPaid || 0).toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span style={{ color: '#64748b' }}>Remaining Balance Due:</span>
                  <span style={{ color: (receiptModal.remainingDue || 0) > 0 ? '#dc2626' : '#16a34a', fontWeight: 700 }}>
                    ₹ {(receiptModal.remainingDue || 0).toLocaleString()}
                  </span>
                </div>
              </div>

              <div style={{ textAlign: 'center', fontSize: '0.72rem', color: '#94a3b8', borderTop: '1px solid #f1f5f9', paddingTop: '0.5rem', marginBottom: '1.25rem' }}>
                Thank you for choosing our hospital. Computer generated receipt.
              </div>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  style={{ flex: 1 }}
                  onClick={() => setReceiptModal(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="rec-btn rec-btn--primary"
                  style={{ flex: 1 }}
                  onClick={() => window.print()}
                >
                  <Printer size={16} />
                  <span>Print Receipt</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 15. Printable Official Invoice Document Modal ── */}
      {printInvoiceModal && (
        <div className="rec-modal-overlay" onClick={() => setPrintInvoiceModal(null)}>
          <div className="rec-modal-card" style={{ maxWidth: '650px', padding: 0 }} onClick={(e) => e.stopPropagation()}>
            <div className="rec-print-area" style={{ padding: '2.5rem', backgroundColor: '#ffffff', borderRadius: '12px' }}>
              {/* Hospital Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0891b2', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>HEALTHCARE MEDICAL SYSTEM</h2>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Central Hospital & Specialist Medical Center<br />
                    100 Healthcare Boulevard, Main Campus • Emergency: 108
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0891b2' }}>TAX INVOICE</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                    {printInvoiceModal.invoiceNumber || printInvoiceModal.billNumber}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Date: {printInvoiceModal.billDate ? new Date(printInvoiceModal.billDate).toLocaleDateString() : 'Today'}
                  </div>
                </div>
              </div>

              {/* Patient and Visit Details */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', marginBottom: '1.5rem', fontSize: '0.85rem' }}>
                <div>
                  <div style={{ color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>Billed To:</div>
                  <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#0f172a' }}>
                    {printInvoiceModal.patient
                      ? `${printInvoiceModal.patient.firstName || ''} ${printInvoiceModal.patient.lastName || ''}`.trim()
                      : printInvoiceModal.patientName || 'Walk-in Patient'}
                  </div>
                  <div style={{ color: '#64748b' }}>ID: {printInvoiceModal.patient?.patientId || printInvoiceModal.patientId}</div>
                  <div style={{ color: '#64748b' }}>Phone: {printInvoiceModal.patient?.phone || 'N/A'}</div>
                </div>
                <div>
                  <div style={{ color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>Visit Reference:</div>
                  <div style={{ fontWeight: 700 }}>
                    Type: {printInvoiceModal.billingType || (printInvoiceModal.admissionId ? 'IPD' : 'OPD')}
                  </div>
                  {printInvoiceModal.admissionId && <div>Admission ID: {printInvoiceModal.admissionId}</div>}
                  {printInvoiceModal.opdVisitId && <div>OPD Visit ID: {printInvoiceModal.opdVisitId}</div>}
                  <div>Status: <strong>{printInvoiceModal.paymentStatus}</strong></div>
                </div>
              </div>

              {/* Items Table */}
              <table className="rec-table" style={{ marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Service Description</th>
                    <th>Category</th>
                    <th style={{ textAlign: 'center' }}>Qty</th>
                    <th style={{ textAlign: 'right' }}>Rate (₹)</th>
                    <th style={{ textAlign: 'right' }}>Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {(printInvoiceModal.items && printInvoiceModal.items.length > 0
                    ? printInvoiceModal.items
                    : [{ description: 'Hospital Consultation Fee', category: 'Consultation', quantity: 1, unitPrice: printInvoiceModal.totalAmount || 500, total: printInvoiceModal.totalAmount || 500 }]
                  ).map((it, i) => (
                    <tr key={i}>
                      <td style={{ color: '#94a3b8' }}>{i + 1}</td>
                      <td style={{ fontWeight: 600 }}>{it.description || it.name}</td>
                      <td>{it.category || 'Clinical'}</td>
                      <td style={{ textAlign: 'center' }}>{it.quantity || 1}</td>
                      <td style={{ textAlign: 'right' }}>₹ {(it.unitPrice || 0).toLocaleString()}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>₹ {(it.total || 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Financial Totals */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.5rem' }}>
                <div style={{ width: '280px', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.88rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Subtotal:</span>
                    <strong>₹ {(printInvoiceModal.totalAmount || 0).toLocaleString()}</strong>
                  </div>
                  {printInvoiceModal.discount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                      <span>Discount:</span>
                      <span>- ₹ {(printInvoiceModal.discount || 0).toLocaleString()}</span>
                    </div>
                  )}
                  {printInvoiceModal.tax > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                      <span>Taxes:</span>
                      <span>+ ₹ {(printInvoiceModal.tax || 0).toLocaleString()}</span>
                    </div>
                  )}
                  <hr style={{ border: 'none', borderTop: '1px solid #cbd5e1', margin: '0.2rem 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.98rem' }}>
                    <span>Total Net Amount:</span>
                    <span>₹ {(printInvoiceModal.netAmount || 0).toLocaleString()}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a', fontWeight: 700 }}>
                    <span>Total Paid:</span>
                    <span>₹ {(printInvoiceModal.paidAmount || 0).toLocaleString()}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1.15rem', color: '#dc2626', borderTop: '2px solid #e2e8f0', paddingTop: '0.35rem' }}>
                    <span>Balance Due:</span>
                    <span>₹ {(printInvoiceModal.outstanding || 0).toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #e2e8f0', paddingTop: '1.5rem', marginBottom: '1.5rem', fontSize: '0.8rem', color: '#64748b' }}>
                <div>Patient / Attendant Signature</div>
                <div>Authorized Cashier Signature</div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  style={{ flex: 1 }}
                  onClick={() => setPrintInvoiceModal(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="rec-btn rec-btn--primary"
                  style={{ flex: 1 }}
                  onClick={() => window.print()}
                >
                  <Printer size={16} />
                  <span>Print Tax Invoice</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 16. Modal: Revenue & Receivables Analytics ── */}
      {analyticsModal.open && (
        <div className="rec-modal-overlay" onClick={() => setAnalyticsModal({ open: false, data: null, loading: false })}>
          <div className="rec-modal-card" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title">Revenue & Receivables Analytics</h3>
              <button
                type="button"
                className="rec-modal-close"
                onClick={() => setAnalyticsModal({ open: false, data: null, loading: false })}
              >
                ×
              </button>
            </div>
            <div className="rec-modal-body">
              {analyticsModal.loading ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={28} className="rec-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                  <p style={{ margin: 0 }}>Computing financial analytics across records...</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Category Revenue Distribution */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                      Revenue Breakdown by Clinical Department / Category
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.65rem' }}>
                      {(analyticsModal.data?.categoryRevenue || []).map((cat, idx) => (
                        <div key={idx} style={{ padding: '0.65rem 0.85rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>
                            {cat.name}
                          </div>
                          <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                            ₹ {(cat.billed || 0).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Payment Methods Distribution */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                      Desk Collections by Payment Mode
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.65rem' }}>
                      {Object.entries(analyticsModal.data?.paymentMethods || {}).map(([method, amt], idx) => (
                        <div key={idx} style={{ padding: '0.65rem 0.85rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px' }}>
                          <div style={{ fontSize: '0.72rem', color: '#166534', fontWeight: 600 }}>{method}</div>
                          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#15803d', marginTop: '0.15rem' }}>
                            ₹ {Number(amt || 0).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Ageing Analysis of Receivables */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                      Receivables Ageing Analysis
                    </h4>
                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                      <table className="rec-table" style={{ margin: 0, fontSize: '0.82rem' }}>
                        <thead>
                          <tr>
                            <th>Age Bucket</th>
                            <th style={{ textAlign: 'center' }}>Invoices</th>
                            <th style={{ textAlign: 'right' }}>Outstanding Amount (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(analyticsModal.data?.ageingAnalysis || []).map((ag, idx) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 600 }}>{ag.label}</td>
                              <td style={{ textAlign: 'center' }}>{ag.count}</td>
                              <td style={{ textAlign: 'right', fontWeight: 700, color: ag.amount > 0 ? '#dc2626' : '#16a34a' }}>
                                ₹ {(ag.amount || 0).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="rec-modal-footer">
              <button
                type="button"
                className="rec-btn rec-btn--secondary"
                onClick={() => setAnalyticsModal({ open: false, data: null, loading: false })}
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
