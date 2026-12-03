/**
 * Billing & Cashier – Invoices Management Module
 * 
 * Complete, secure, database-driven invoice management system providing:
 * 1. 7 Financial Summary KPI Cards (Total, Paid, Unpaid, Partially Paid, Overdue, Drafts, Cancelled)
 * 2. Multi-field Search & Advanced Filter Controls (Type, Status, Payment, Dates, Branch, Department, Sorting)
 * 3. Invoices Table with Complete Columns & Quick Financial Interventions
 * 4. Create New Invoice & Edit Draft Workflow with Service Catalog Itemization
 * 5. Record Payment Collection with Receipt Generation & Balance Settlement
 * 6. Concession / Discount Application with Mandatory Justification & Audit Trail
 * 7. Invoice Cancellation & Voiding Guardrails
 * 8. Invoice Details Modal with Official Hospital Letterhead & Browser Print Layout
 * 9. Digital PDF Download streaming backend ISO 32000-1 binary documents
 * 10. Filtered Invoices CSV Export
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CreditCard,
  Search,
  PlusCircle,
  Download,
  Printer,
  Eye,
  Edit2,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  Send,
  RefreshCw,
  X,
  FileText,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  Tag,
  Trash2,
} from 'lucide-react';
import { billingService } from '../../../services/billing.service';
import { unwrapData, isApiSuccess } from '../../../utils/apiResponse';
import './InvoicesTab.css';

export default function InvoicesTab({ user: _user, onNavigateTab: _onNavigateTab }) {
  // ─── Filter & Search State ──────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [billingTypeFilter, setBillingTypeFilter] = useState('all');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [dateRange, setDateRange] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [cardShortcut, setCardShortcut] = useState('');

  // ─── Pagination State ───────────────────────────────────────────
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [invoicesData, setInvoicesData] = useState({
    invoices: [],
    summary: null,
    pagination: { total: 0, page: 1, limit: 15, pages: 1 },
  });

  // ─── Feedback & Loading ────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null); // { type, text }

  // ─── Service Catalog Autocomplete ──────────────────────────────
  const [serviceCatalog, setServiceCatalog] = useState([]);

  // ─── Modals State ──────────────────────────────────────────────
  const [detailModal, setDetailModal] = useState({ open: false, invoice: null, loading: false });
  const [paymentModal, setPaymentModal] = useState({
    open: false,
    invoice: null,
    amount: '',
    method: 'Cash',
    reference: '',
    notes: '',
    loading: false,
  });
  const [discountModal, setDiscountModal] = useState({
    open: false,
    invoice: null,
    discountType: 'Fixed',
    value: '',
    reason: '',
    loading: false,
  });
  const [cancelModal, setCancelModal] = useState({
    open: false,
    invoice: null,
    reason: '',
    loading: false,
  });
  const [createModal, setCreateModal] = useState({
    open: false,
    isEdit: false,
    invoiceId: null,
    patientQuery: '',
    patientResults: [],
    selectedPatient: null,
    billingType: 'OPD',
    departmentName: 'General Medicine',
    doctorName: '',
    dueDate: '',
    notes: '',
    items: [{ description: 'General Consultation', category: 'Consultation', quantity: 1, unitPrice: 50, total: 50 }],
    discount: 0,
    discountReason: '',
    tax: 0,
    loading: false,
  });

  // ─── Fetch Invoices from Backend ───────────────────────────────
  const fetchInvoices = useCallback(
    async () => {
      setLoading(true);

      try {
        const params = {
          page,
          limit,
          search: searchQuery.trim(),
          billingType: billingTypeFilter,
          invoiceStatus: invoiceStatusFilter,
          paymentStatus: paymentStatusFilter,
          branch: branchFilter,
          department: departmentFilter,
          cardFilter: cardShortcut,
          sortBy,
          order: sortOrder,
        };

        if (dateRange !== 'all') {
          const now = new Date();
          if (dateRange === 'today') {
            params.startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
            params.endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).toISOString();
          } else if (dateRange === 'yesterday') {
            const y = new Date(now.getTime() - 24 * 3600 * 1000);
            params.startDate = new Date(y.getFullYear(), y.getMonth(), y.getDate()).toISOString();
            params.endDate = new Date(y.getFullYear(), y.getMonth(), y.getDate(), 23, 59, 59).toISOString();
          } else if (dateRange === 'last7days') {
            params.startDate = new Date(now.getTime() - 6 * 24 * 3600 * 1000).toISOString();
          } else if (dateRange === 'last30days') {
            params.startDate = new Date(now.getTime() - 29 * 24 * 3600 * 1000).toISOString();
          } else if (dateRange === 'custom') {
            if (startDate) params.startDate = startDate;
            if (endDate) params.endDate = endDate;
          }
        }

        const res = await billingService.getInvoices(params);
        if (isApiSuccess(res)) {
          const invData = unwrapData(res, {});
          setInvoicesData({
            invoices: invData?.invoices || [],
            summary: invData?.summary || null,
            pagination: invData?.pagination || { total: 0, page: 1, limit: 15, pages: 1 },
          });
        }
      } catch (err) {
        console.error('Error fetching invoices:', err);
        setFeedback({
          type: 'error',
          text: err.response?.data?.message || 'Failed to load invoices from database.',
        });
      } finally {
        setLoading(false);
      }
    },
    [
      page,
      limit,
      searchQuery,
      billingTypeFilter,
      invoiceStatusFilter,
      paymentStatusFilter,
      branchFilter,
      departmentFilter,
      cardShortcut,
      dateRange,
      startDate,
      endDate,
      sortBy,
      sortOrder,
    ]
  );

  // Load standard service catalog on mount
  useEffect(() => {
    billingService
      .getServiceCatalog()
      .then((res) => {
        const catData = unwrapData(res, []);
        if (isApiSuccess(res) && Array.isArray(catData)) {
          setServiceCatalog(catData);
        }
      })
      .catch((err) => console.warn('Could not load service catalog:', err.message));
  }, []);

  // Initial and reactive fetch
  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  // Reset page to 1 when filters change
  const handleFilterChange = (setter, val) => {
    setter(val);
    setPage(1);
  };

  // Card click shortcut filter
  const handleCardClick = (shortcutKey) => {
    if (cardShortcut === shortcutKey) {
      setCardShortcut('');
    } else {
      setCardShortcut(shortcutKey);
      setPage(1);
    }
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSearchQuery('');
    setBillingTypeFilter('all');
    setInvoiceStatusFilter('all');
    setPaymentStatusFilter('all');
    setBranchFilter('all');
    setDepartmentFilter('all');
    setDateRange('all');
    setStartDate('');
    setEndDate('');
    setSortBy('createdAt');
    setSortOrder('desc');
    setCardShortcut('');
    setPage(1);
  };

  // ─── Actions: View Details & PDF ──────────────────────────────
  const handleOpenDetail = async (invoiceId) => {
    setDetailModal({ open: true, invoice: null, loading: true });
    try {
      const res = await billingService.getInvoiceById(invoiceId);
      if (isApiSuccess(res)) {
        setDetailModal({ open: true, invoice: unwrapData(res, null), loading: false });
      }
    } catch (err) {
      console.error('Invoice details error:', err);
      setDetailModal({ open: false, invoice: null, loading: false });
      setFeedback({ type: 'error', text: 'Failed to retrieve invoice record.' });
    }
  };

  const handleDownloadPdf = async (invoiceId, invoiceNumber) => {
    try {
      setFeedback({ type: 'info', text: `Generating PDF for #${invoiceNumber}...` });
      const res = await billingService.downloadInvoicePdf(invoiceId);
      const blobPayload = res instanceof Blob ? res : (res?.data instanceof Blob ? res.data : res?.data || res);
      const blob = new Blob([blobPayload], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Invoice-${invoiceNumber || 'INV'}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      setFeedback({ type: 'success', text: `Downloaded Invoice #${invoiceNumber}` });
    } catch (err) {
      console.error('PDF download error:', err);
      setFeedback({ type: 'error', text: 'Failed to download PDF document.' });
    }
  };

  // ─── Actions: Record Payment ───────────────────────────────────
  const handleOpenPayment = (inv) => {
    setPaymentModal({
      open: true,
      invoice: inv,
      amount: inv.outstandingBalance || inv.balance || (inv.netAmount - (inv.paidAmount || 0)),
      method: 'Cash',
      reference: '',
      notes: '',
      loading: false,
    });
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!paymentModal.invoice) return;

    setPaymentModal((p) => ({ ...p, loading: true }));
    try {
      const res = await billingService.collectPayment(paymentModal.invoice.id || paymentModal.invoice._id, {
        amount: Number(paymentModal.amount),
        paymentMethod: paymentModal.method,
        transactionId: paymentModal.reference || `TXN-POS-${Date.now()}`,
        notes: paymentModal.notes,
      });

      if (isApiSuccess(res)) {
        const payData = unwrapData(res, {});
        setPaymentModal((p) => ({ ...p, open: false, loading: false }));
        setFeedback({
          type: 'success',
          text: `Payment of $${paymentModal.amount} recorded! Receipt: ${payData?.receiptNumber || 'RCPT-CONFIRMED'}`,
        });
        fetchInvoices(true);
      }
    } catch (err) {
      console.error('Payment error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Payment collection failed.',
      });
      setPaymentModal((p) => ({ ...p, loading: false }));
    }
  };

  // ─── Actions: Apply Discount ───────────────────────────────────
  const handleOpenDiscount = (inv) => {
    setDiscountModal({
      open: true,
      invoice: inv,
      discountType: 'Fixed',
      value: '',
      reason: '',
      loading: false,
    });
  };

  const handleSubmitDiscount = async (e) => {
    e.preventDefault();
    if (!discountModal.invoice) return;

    setDiscountModal((p) => ({ ...p, loading: true }));
    try {
      const res = await billingService.applyDiscount(discountModal.invoice.id || discountModal.invoice._id, {
        discountType: discountModal.discountType,
        value: Number(discountModal.value),
        reason: discountModal.reason,
      });

      if (isApiSuccess(res)) {
        setDiscountModal((p) => ({ ...p, open: false, loading: false }));
        setFeedback({
          type: 'success',
          text: `Discount applied successfully. New net balance updated.`,
        });
        fetchInvoices(true);
      }
    } catch (err) {
      console.error('Discount error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to apply discount.',
      });
      setDiscountModal((p) => ({ ...p, loading: false }));
    }
  };

  // ─── Actions: Cancel / Void Invoice ────────────────────────────
  const handleOpenCancel = (inv) => {
    setCancelModal({
      open: true,
      invoice: inv,
      reason: '',
      loading: false,
    });
  };

  const handleSubmitCancel = async (e) => {
    e.preventDefault();
    if (!cancelModal.invoice) return;

    setCancelModal((p) => ({ ...p, loading: true }));
    try {
      const res = await billingService.cancelInvoice(cancelModal.invoice.id || cancelModal.invoice._id, {
        reason: cancelModal.reason,
      });

      if (isApiSuccess(res)) {
        setCancelModal((p) => ({ ...p, open: false, loading: false }));
        setFeedback({
          type: 'success',
          text: `Invoice #${cancelModal.invoice.invoiceNumber} cancelled successfully.`,
        });
        fetchInvoices(true);
      }
    } catch (err) {
      console.error('Cancel error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to cancel invoice.',
      });
      setCancelModal((p) => ({ ...p, loading: false }));
    }
  };

  // ─── Actions: Send Reminder ────────────────────────────────────
  const handleSendReminder = async (inv) => {
    try {
      setFeedback({ type: 'info', text: `Sending reminder to ${inv.patientName}...` });
      const res = await billingService.sendPaymentReminder(inv.id || inv._id, { channel: 'SMS' });
      if (isApiSuccess(res)) {
        setFeedback({
          type: 'success',
          text: `Payment reminder sent successfully to ${inv.patientName}!`,
        });
      }
    } catch (err) {
      console.error('Reminder error:', err);
      setFeedback({ type: 'error', text: 'Could not send payment reminder.' });
    }
  };

  // ─── Actions: Finalize Draft Invoice ───────────────────────────
  const handleFinalizeDraft = async (inv) => {
    try {
      setFeedback({ type: 'info', text: `Finalizing draft #${inv.invoiceNumber}...` });
      const res = await billingService.finalizeInvoice(inv.id || inv._id);
      if (isApiSuccess(res)) {
        const finData = unwrapData(res, {});
        setFeedback({
          type: 'success',
          text: `Invoice issued successfully! Assigned Invoice Number: ${finData?.invoice?.invoiceNumber}`,
        });
        fetchInvoices(true);
      }
    } catch (err) {
      console.error('Finalize error:', err);
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Failed to finalize draft.' });
    }
  };

  // ─── Actions: Create or Edit Draft Invoice ─────────────────────
  const handleOpenCreateModal = (inv = null) => {
    if (inv && inv.invoiceStatus === 'Draft') {
      // Edit Draft mode
      setCreateModal({
        open: true,
        isEdit: true,
        invoiceId: inv.id || inv._id,
        patientQuery: inv.patientName || '',
        patientResults: [],
        selectedPatient: inv.patient || { _id: inv.patientId, fullName: inv.patientName, patientId: inv.patientId },
        billingType: inv.billingType || 'OPD',
        departmentName: inv.departmentName || 'General Medicine',
        doctorName: inv.doctorName || '',
        dueDate: inv.dueDate ? new Date(inv.dueDate).toISOString().slice(0, 10) : '',
        notes: inv.notes || '',
        items: Array.isArray(inv.items) && inv.items.length > 0 ? [...inv.items] : [{ description: 'General Consultation', category: 'Consultation', quantity: 1, unitPrice: 50, total: 50 }],
        discount: inv.discount || 0,
        discountReason: inv.discountReason || '',
        tax: inv.tax || 0,
        loading: false,
      });
    } else {
      // New Invoice mode
      setCreateModal({
        open: true,
        isEdit: false,
        invoiceId: null,
        patientQuery: '',
        patientResults: [],
        selectedPatient: null,
        billingType: 'OPD',
        departmentName: 'General Medicine',
        doctorName: '',
        dueDate: '',
        notes: '',
        items: [{ description: 'General Physician Consultation', category: 'Consultation', quantity: 1, unitPrice: 50, total: 50 }],
        discount: 0,
        discountReason: '',
        tax: 0,
        loading: false,
      });
    }
  };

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

  const handleAddCatalogItem = (catItem) => {
    setCreateModal((p) => ({
      ...p,
      items: [
        ...p.items,
        {
          description: catItem.name,
          category: catItem.category,
          quantity: 1,
          unitPrice: catItem.charge,
          total: catItem.charge,
        },
      ],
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

  const createCalculatedTotals = useMemo(() => {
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

  const handleSubmitSaveInvoice = async (asDraft = false) => {
    if (!createModal.selectedPatient) {
      setFeedback({ type: 'error', text: 'Please search and select a patient first.' });
      return;
    }

    setCreateModal((p) => ({ ...p, loading: true }));
    try {
      const payload = {
        patientId: createModal.selectedPatient._id || createModal.selectedPatient.id,
        billingType: createModal.billingType,
        departmentName: createModal.departmentName,
        doctorName: createModal.doctorName,
        dueDate: createModal.dueDate || null,
        items: createModal.items,
        discount: Number(createModal.discount) || 0,
        discountReason: createModal.discountReason,
        tax: Number(createModal.tax) || 0,
        notes: createModal.notes,
        isDraft: asDraft,
        invoiceStatus: asDraft ? 'Draft' : 'Issued',
      };

      let res;
      if (createModal.isEdit && createModal.invoiceId) {
        payload.finalize = !asDraft;
        res = await billingService.updateInvoice(createModal.invoiceId, payload);
      } else {
        res = await billingService.createInvoice(payload);
      }

      if (isApiSuccess(res)) {
        const savedData = unwrapData(res, {});
        setCreateModal((p) => ({ ...p, open: false, loading: false }));
        setFeedback({
          type: 'success',
          text: asDraft
            ? 'Draft invoice saved successfully!'
            : `Invoice #${savedData?.invoice?.invoiceNumber} generated & issued successfully!`,
        });
        fetchInvoices(true);
      }
    } catch (err) {
      console.error('Invoice save error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save invoice.',
      });
      setCreateModal((p) => ({ ...p, loading: false }));
    }
  };

  const summary = invoicesData.summary || {};

  return (
    <div className="invoices-tab-container">
      {/* ── Top Header Bar ── */}
      <div className="invoices-header">
        <div className="invoices-title-group">
          <h2>
            <CreditCard size={22} color="#0891b2" /> Invoices Management
          </h2>
          <p>Create, track, finalize, collect payments, and manage inpatient and outpatient billing invoices.</p>
        </div>

        <div className="invoices-header-actions">
          <button
            type="button"
            className="invoices-btn invoices-btn-primary"
            onClick={() => handleOpenCreateModal()}
          >
            <PlusCircle size={15} /> Create Invoice
          </button>
        </div>
      </div>

      {/* ── Feedback Message ── */}
      {feedback && (
        <div className={`invoices-feedback ${feedback.type}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {feedback.type === 'success' && <CheckCircle2 size={16} />}
            {feedback.type === 'error' && <AlertCircle size={16} />}
            {feedback.type === 'info' && <Clock size={16} />}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── 7 Database-Driven KPI Summary Cards ── */}
      <div className="invoices-summary-grid">
        {/* Card A: Total Invoices */}
        <div
          className={`invoices-kpi-card ${cardShortcut === 'billed' ? 'active-filter' : ''}`}
          onClick={() => handleCardClick('billed')}
        >
          <div className="invoices-kpi-top">
            <span className="invoices-kpi-label">Total Invoices</span>
            <div className="invoices-kpi-icon blue">
              <FileText size={16} />
            </div>
          </div>
          <h3 className="invoices-kpi-value">{summary.totalInvoices?.count || 0}</h3>
          <div className="invoices-kpi-sub">
            <span>Valid Billed:</span>
            <strong>${(summary.totalInvoices?.amount || 0).toLocaleString()}</strong>
          </div>
        </div>

        {/* Card B: Paid Invoices */}
        <div
          className={`invoices-kpi-card ${cardShortcut === 'paid' ? 'active-filter' : ''}`}
          onClick={() => handleCardClick('paid')}
        >
          <div className="invoices-kpi-top">
            <span className="invoices-kpi-label">Paid Invoices</span>
            <div className="invoices-kpi-icon green">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <h3 className="invoices-kpi-value">{summary.paidInvoices?.count || 0}</h3>
          <div className="invoices-kpi-sub">
            <span>Settled Revenue:</span>
            <strong>${(summary.paidInvoices?.amount || 0).toLocaleString()}</strong>
          </div>
        </div>

        {/* Card C: Unpaid Invoices */}
        <div
          className={`invoices-kpi-card ${cardShortcut === 'pending' ? 'active-filter' : ''}`}
          onClick={() => handleCardClick('pending')}
        >
          <div className="invoices-kpi-top">
            <span className="invoices-kpi-label">Unpaid Invoices</span>
            <div className="invoices-kpi-icon orange">
              <Clock size={16} />
            </div>
          </div>
          <h3 className="invoices-kpi-value">{summary.unpaidInvoices?.count || 0}</h3>
          <div className="invoices-kpi-sub">
            <span>Pending Amount:</span>
            <strong>${(summary.unpaidInvoices?.amount || 0).toLocaleString()}</strong>
          </div>
        </div>

        {/* Card D: Partially Paid */}
        <div
          className={`invoices-kpi-card ${cardShortcut === 'partiallyPaid' ? 'active-filter' : ''}`}
          onClick={() => handleCardClick('partiallyPaid')}
        >
          <div className="invoices-kpi-top">
            <span className="invoices-kpi-label">Partially Paid</span>
            <div className="invoices-kpi-icon amber">
              <DollarSign size={16} />
            </div>
          </div>
          <h3 className="invoices-kpi-value">{summary.partiallyPaidInvoices?.count || 0}</h3>
          <div className="invoices-kpi-sub">
            <span>Remaining Balance:</span>
            <strong>${(summary.partiallyPaidInvoices?.balance || 0).toLocaleString()}</strong>
          </div>
        </div>

        {/* Card E: Overdue Invoices */}
        <div
          className={`invoices-kpi-card ${cardShortcut === 'overdue' ? 'active-filter' : ''}`}
          onClick={() => handleCardClick('overdue')}
        >
          <div className="invoices-kpi-top">
            <span className="invoices-kpi-label">Overdue</span>
            <div className="invoices-kpi-icon red">
              <AlertTriangle size={16} />
            </div>
          </div>
          <h3 className="invoices-kpi-value">{summary.overdueInvoices?.count || 0}</h3>
          <div className="invoices-kpi-sub">
            <span>Overdue Amount:</span>
            <strong>${(summary.overdueInvoices?.amount || 0).toLocaleString()}</strong>
          </div>
        </div>

        {/* Card F: Draft Invoices */}
        <div
          className={`invoices-kpi-card ${cardShortcut === 'draft' ? 'active-filter' : ''}`}
          onClick={() => handleCardClick('draft')}
        >
          <div className="invoices-kpi-top">
            <span className="invoices-kpi-label">Drafts</span>
            <div className="invoices-kpi-icon gray">
              <Edit2 size={16} />
            </div>
          </div>
          <h3 className="invoices-kpi-value">{summary.draftInvoices?.count || 0}</h3>
          <div className="invoices-kpi-sub">
            <span>Draft Estimates:</span>
            <strong>${(summary.draftInvoices?.amount || 0).toLocaleString()}</strong>
          </div>
        </div>

        {/* Card G: Cancelled / Voided */}
        <div
          className={`invoices-kpi-card ${cardShortcut === 'cancelled' ? 'active-filter' : ''}`}
          onClick={() => handleCardClick('cancelled')}
        >
          <div className="invoices-kpi-top">
            <span className="invoices-kpi-label">Cancelled / Voided</span>
            <div className="invoices-kpi-icon red">
              <RotateCcw size={16} />
            </div>
          </div>
          <h3 className="invoices-kpi-value">{summary.cancelledInvoices?.count || 0}</h3>
          <div className="invoices-kpi-sub">
            <span>Voided Volume:</span>
            <strong>${(summary.cancelledInvoices?.amount || 0).toLocaleString()}</strong>
          </div>
        </div>
      </div>

      {/* ── Advanced Search & Filter Controls Panel ── */}
      <div className="invoices-filter-panel">
        <div className="invoices-search-row">
          <div className="invoices-search-input-wrap">
            <Search className="invoices-search-icon" size={16} />
            <input
              type="text"
              className="invoices-search-input"
              placeholder="Search by Invoice #, Patient ID, Patient Name, Phone, Visit ID, Admission ID..."
              value={searchQuery}
              onChange={(e) => handleFilterChange(setSearchQuery, e.target.value)}
            />
          </div>

          <button
            type="button"
            className="invoices-btn invoices-btn-outline"
            onClick={handleResetFilters}
          >
            Reset Filters
          </button>
        </div>

        <div className="invoices-filters-grid">
          {/* Invoice Type */}
          <div className="invoices-field-group">
            <label>Invoice Type</label>
            <select
              className="invoices-select"
              value={billingTypeFilter}
              onChange={(e) => handleFilterChange(setBillingTypeFilter, e.target.value)}
            >
              <option value="all">All Types</option>
              <option value="OPD">OPD (Outpatient)</option>
              <option value="IPD">IPD (Inpatient)</option>
              <option value="Pharmacy">Pharmacy</option>
              <option value="Laboratory">Laboratory</option>
              <option value="Radiology">Radiology</option>
              <option value="Emergency">Emergency</option>
              <option value="General">General</option>
            </select>
          </div>

          {/* Invoice Status */}
          <div className="invoices-field-group">
            <label>Invoice Status</label>
            <select
              className="invoices-select"
              value={invoiceStatusFilter}
              onChange={(e) => handleFilterChange(setInvoiceStatusFilter, e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Issued">Issued / Finalized</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Voided">Voided</option>
            </select>
          </div>

          {/* Payment Status */}
          <div className="invoices-field-group">
            <label>Payment Status</label>
            <select
              className="invoices-select"
              value={paymentStatusFilter}
              onChange={(e) => handleFilterChange(setPaymentStatusFilter, e.target.value)}
            >
              <option value="all">All Payments</option>
              <option value="Paid">Fully Paid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Refunded">Refunded</option>
            </select>
          </div>

          {/* Branch / Campus */}
          <div className="invoices-field-group">
            <label>Branch Campus</label>
            <select
              className="invoices-select"
              value={branchFilter}
              onChange={(e) => handleFilterChange(setBranchFilter, e.target.value)}
            >
              <option value="all">All Campuses</option>
              <option value="MAIN-01">Main Hospital Campus (MAIN-01)</option>
              <option value="WEST-02">West Pavilion (WEST-02)</option>
              <option value="EMERG-01">Emergency Wing (EMERG-01)</option>
            </select>
          </div>

          {/* Date Range */}
          <div className="invoices-field-group">
            <label>Date Range</label>
            <select
              className="invoices-select"
              value={dateRange}
              onChange={(e) => handleFilterChange(setDateRange, e.target.value)}
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last7days">Last 7 Days</option>
              <option value="last30days">Last 30 Days</option>
              <option value="custom">Custom Date Range</option>
            </select>
          </div>

          {/* Custom Date Pickers */}
          {dateRange === 'custom' && (
            <>
              <div className="invoices-field-group">
                <label>From Date</label>
                <input
                  type="date"
                  className="invoices-input"
                  value={startDate}
                  onChange={(e) => handleFilterChange(setStartDate, e.target.value)}
                />
              </div>
              <div className="invoices-field-group">
                <label>To Date</label>
                <input
                  type="date"
                  className="invoices-input"
                  value={endDate}
                  onChange={(e) => handleFilterChange(setEndDate, e.target.value)}
                />
              </div>
            </>
          )}

          {/* Sort By */}
          <div className="invoices-field-group">
            <label>Sort By</label>
            <select
              className="invoices-select"
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split(':');
                setSortBy(f);
                setSortOrder(o);
                setPage(1);
              }}
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="createdAt:asc">Oldest First</option>
              <option value="netAmount:desc">Highest Invoice Total</option>
              <option value="netAmount:asc">Lowest Invoice Total</option>
              <option value="dueDate:asc">Due Date (Earliest First)</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── Invoices Data Table ── */}
      <div className="invoices-table-card">
        <div className="invoices-table-header-bar">
          <span className="invoices-table-count">
            Total Invoices: <strong>{invoicesData.pagination.total}</strong>
            {cardShortcut && (
              <span style={{ marginLeft: '0.5rem', color: '#0891b2', fontSize: '0.8rem' }}>
                (Filtered by {cardShortcut})
              </span>
            )}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Rows per page:</span>
            <select
              className="invoices-select"
              style={{ width: 'auto', padding: '0.25rem 0.5rem' }}
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>

        <div className="invoices-table-wrapper">
          <table className="invoices-table">
            <thead>
              <tr>
                <th>Invoice Number</th>
                <th>Patient Details</th>
                <th>Encounter / Ref</th>
                <th>Dates</th>
                <th>Branch</th>
                <th>Subtotal</th>
                <th>Disc / Tax</th>
                <th>Net Total</th>
                <th>Paid Amount</th>
                <th>Balance Due</th>
                <th>Invoice Status</th>
                <th>Payment Status</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && invoicesData.invoices.length === 0 ? (
                <tr>
                  <td colSpan={13} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                    <RefreshCw className="animate-spin" size={20} style={{ margin: '0 auto 0.5rem' }} />
                    Loading database invoices...
                  </td>
                </tr>
              ) : invoicesData.invoices.length === 0 ? (
                <tr>
                  <td colSpan={13} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                    <AlertCircle size={24} style={{ margin: '0 auto 0.5rem', color: '#94a3b8' }} />
                    No invoices match the specified criteria.
                  </td>
                </tr>
              ) : (
                invoicesData.invoices.map((inv) => {
                  const isOverdue =
                    inv.dueDate &&
                    new Date(inv.dueDate) < new Date() &&
                    inv.balance > 0 &&
                    inv.invoiceStatus !== 'Cancelled';

                  return (
                    <tr key={inv.id || inv._id}>
                      {/* Invoice # & Type */}
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{inv.invoiceNumber}</div>
                        <span
                          className={`invoices-badge ${
                            inv.billingType === 'OPD'
                              ? 'invoices-badge-opd'
                              : inv.billingType === 'IPD'
                              ? 'invoices-badge-ipd'
                              : 'invoices-badge-gen'
                          }`}
                        >
                          {inv.billingType || 'OPD'}
                        </span>
                      </td>

                      {/* Patient Details */}
                      <td>
                        <div style={{ fontWeight: 600 }}>{inv.patientName}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>ID: {inv.patientId}</div>
                        {inv.patientPhone && (
                          <div style={{ fontSize: '0.725rem', color: '#94a3b8' }}>{inv.patientPhone}</div>
                        )}
                      </td>

                      {/* Encounter / Ref */}
                      <td>
                        <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                          {inv.opdVisitId || inv.admissionId || inv.appointmentId || 'Walk-in'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{inv.departmentName}</div>
                      </td>

                      {/* Dates */}
                      <td>
                        <div style={{ fontSize: '0.8rem' }}>
                          {inv.billDate ? new Date(inv.billDate).toLocaleDateString() : 'N/A'}
                        </div>
                        {inv.dueDate && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: isOverdue ? '#dc2626' : '#64748b',
                              fontWeight: isOverdue ? 600 : 400,
                            }}
                          >
                            Due: {new Date(inv.dueDate).toLocaleDateString()}
                          </div>
                        )}
                      </td>

                      {/* Branch */}
                      <td>
                        <span style={{ fontSize: '0.8rem', color: '#475569' }}>{inv.branchCode || 'MAIN-01'}</span>
                      </td>

                      {/* Subtotal */}
                      <td>${(inv.subtotal || inv.totalAmount || 0).toLocaleString()}</td>

                      {/* Disc / Tax */}
                      <td>
                        <div style={{ fontSize: '0.75rem', color: '#16a34a' }}>
                          -{inv.discount ? `$${inv.discount}` : '$0'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          +{inv.tax ? `$${inv.tax}` : '$0'}
                        </div>
                      </td>

                      {/* Net Amount */}
                      <td>
                        <strong style={{ color: '#0f172a' }}>${(inv.netAmount || 0).toLocaleString()}</strong>
                      </td>

                      {/* Paid Amount */}
                      <td>
                        <span style={{ color: '#16a34a', fontWeight: 600 }}>
                          ${(inv.paidAmount || 0).toLocaleString()}
                        </span>
                      </td>

                      {/* Balance Due */}
                      <td>
                        <strong
                          style={{
                            color: (inv.outstandingBalance || inv.balance) > 0 ? '#ea580c' : '#16a34a',
                          }}
                        >
                          ${(inv.outstandingBalance || inv.balance || 0).toLocaleString()}
                        </strong>
                      </td>

                      {/* Invoice Status */}
                      <td>
                        <span
                          className={`invoices-badge ${
                            inv.invoiceStatus === 'Draft'
                              ? 'invoices-badge-draft'
                              : inv.invoiceStatus === 'Cancelled'
                              ? 'invoices-badge-cancelled'
                              : 'invoices-badge-paid'
                          }`}
                        >
                          {inv.invoiceStatus || 'Issued'}
                        </span>
                      </td>

                      {/* Payment Status */}
                      <td>
                        <span
                          className={`invoices-badge ${
                            inv.paymentStatus === 'Paid'
                              ? 'invoices-badge-paid'
                              : inv.paymentStatus === 'Partially Paid'
                              ? 'invoices-badge-partial'
                              : isOverdue
                              ? 'invoices-badge-overdue'
                              : 'invoices-badge-unpaid'
                          }`}
                        >
                          {isOverdue && inv.paymentStatus !== 'Paid' ? 'Overdue' : inv.paymentStatus || 'Unpaid'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td>
                        <div className="invoices-actions-cell">
                          {/* View Details */}
                          <button
                            type="button"
                            className="invoices-icon-btn"
                            title="View Invoice & Details"
                            onClick={() => handleOpenDetail(inv.id || inv._id)}
                          >
                            <Eye size={13} />
                          </button>

                          {/* Download PDF */}
                          <button
                            type="button"
                            className="invoices-icon-btn"
                            title="Download PDF"
                            onClick={() => handleDownloadPdf(inv.id || inv._id, inv.invoiceNumber)}
                          >
                            <Download size={13} />
                          </button>

                          {/* Edit Draft */}
                          {inv.invoiceStatus === 'Draft' && (
                            <>
                              <button
                                type="button"
                                className="invoices-icon-btn"
                                title="Edit Draft"
                                onClick={() => handleOpenCreateModal(inv)}
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                type="button"
                                className="invoices-icon-btn"
                                style={{ color: '#059669', borderColor: '#bbf7d0' }}
                                title="Finalize & Issue"
                                onClick={() => handleFinalizeDraft(inv)}
                              >
                                <CheckCircle2 size={13} />
                              </button>
                            </>
                          )}

                          {/* Record Payment (if not fully paid and not cancelled) */}
                          {inv.invoiceStatus !== 'Cancelled' &&
                            inv.invoiceStatus !== 'Draft' &&
                            (inv.outstandingBalance || inv.balance) > 0 && (
                              <button
                                type="button"
                                className="invoices-icon-btn"
                                style={{ color: '#059669', borderColor: '#bbf7d0' }}
                                title="Collect Payment"
                                onClick={() => handleOpenPayment(inv)}
                              >
                                <DollarSign size={13} />
                              </button>
                            )}

                          {/* Apply Concession / Discount */}
                          {inv.invoiceStatus !== 'Cancelled' &&
                            inv.invoiceStatus !== 'Draft' &&
                            (inv.outstandingBalance || inv.balance) > 0 && (
                              <button
                                type="button"
                                className="invoices-icon-btn"
                                title="Apply Concession"
                                onClick={() => handleOpenDiscount(inv)}
                              >
                                <Tag size={13} />
                              </button>
                            )}

                          {/* Send Reminder */}
                          {inv.invoiceStatus !== 'Cancelled' &&
                            (inv.outstandingBalance || inv.balance) > 0 && (
                              <button
                                type="button"
                                className="invoices-icon-btn"
                                title="Send SMS Payment Reminder"
                                onClick={() => handleSendReminder(inv)}
                              >
                                <Send size={13} />
                              </button>
                            )}

                          {/* Cancel Invoice */}
                          {inv.invoiceStatus !== 'Cancelled' && (inv.paidAmount || 0) === 0 && (
                            <button
                              type="button"
                              className="invoices-icon-btn"
                              style={{ color: '#dc2626', borderColor: '#fecaca' }}
                              title="Cancel / Void"
                              onClick={() => handleOpenCancel(inv)}
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="invoices-pagination-bar">
          <span className="invoices-page-info">
            Showing {(page - 1) * limit + 1} to{' '}
            {Math.min(page * limit, invoicesData.pagination.total)} of {invoicesData.pagination.total} invoices
          </span>

          <div className="invoices-page-nav">
            <button
              type="button"
              className="invoices-page-btn"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <span style={{ fontSize: '0.8rem', padding: '0 0.5rem' }}>
              Page <strong>{page}</strong> of <strong>{invoicesData.pagination.pages || 1}</strong>
            </span>
            <button
              type="button"
              className="invoices-page-btn"
              onClick={() => setPage((p) => Math.min(invoicesData.pagination.pages, p + 1))}
              disabled={page >= invoicesData.pagination.pages}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Modal 1: Create or Edit Invoice ── */}
      {createModal.open && (
        <div className="invoices-modal-backdrop">
          <div className="invoices-modal-card large">
            <div className="invoices-modal-header">
              <h3>
                <FileText size={18} color="#0891b2" />
                {createModal.isEdit ? 'Edit Draft Invoice' : 'Create New Invoice'}
              </h3>
              <button
                type="button"
                className="invoices-modal-close"
                onClick={() => setCreateModal((p) => ({ ...p, open: false }))}
              >
                <X size={18} />
              </button>
            </div>

            <div className="invoices-modal-body">
              {/* Patient Selector */}
              <div className="invoices-field-group">
                <label>Select Patient *</label>
                {!createModal.selectedPatient ? (
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      className="invoices-input"
                      style={{ width: '100%' }}
                      placeholder="Type patient name, mobile, or ID to search database..."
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
                          borderRadius: '8px',
                          boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
                          zIndex: 10,
                          maxHeight: '180px',
                          overflowY: 'auto',
                        }}
                      >
                        {createModal.patientResults.map((pat) => (
                          <div
                            key={pat._id || pat.id}
                            style={{
                              padding: '0.6rem 0.85rem',
                              cursor: 'pointer',
                              borderBottom: '1px solid #f1f5f9',
                              fontSize: '0.825rem',
                            }}
                            onClick={() => handleSelectPatientForCreate(pat)}
                          >
                            <strong>{pat.fullName || `${pat.firstName} ${pat.lastName}`}</strong> (
                            {pat.patientId || 'ID-Pending'}) &bull; Phone: {pat.phone || 'N/A'}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: '#f0fdfa',
                      border: '1px solid #99f6e4',
                      padding: '0.6rem 0.85rem',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                    }}
                  >
                    <div>
                      <strong>
                        {createModal.selectedPatient.fullName ||
                          `${createModal.selectedPatient.firstName || ''} ${createModal.selectedPatient.lastName || ''}`}
                      </strong>{' '}
                      &bull; ID: {createModal.selectedPatient.patientId || 'ID-Pending'} &bull; Phone:{' '}
                      {createModal.selectedPatient.phone || 'N/A'}
                    </div>
                    {!createModal.isEdit && (
                      <button
                        type="button"
                        className="invoices-btn invoices-btn-sm invoices-btn-outline"
                        onClick={() =>
                          setCreateModal((p) => ({ ...p, selectedPatient: null, patientQuery: '' }))
                        }
                      >
                        Change
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Encounter Classification */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                <div className="invoices-field-group">
                  <label>Encounter Type</label>
                  <select
                    className="invoices-select"
                    value={createModal.billingType}
                    onChange={(e) => setCreateModal((p) => ({ ...p, billingType: e.target.value }))}
                  >
                    <option value="OPD">OPD (Outpatient)</option>
                    <option value="IPD">IPD (Inpatient)</option>
                    <option value="General">General / Walk-in</option>
                  </select>
                </div>

                <div className="invoices-field-group">
                  <label>Department</label>
                  <input
                    type="text"
                    className="invoices-input"
                    value={createModal.departmentName}
                    onChange={(e) => setCreateModal((p) => ({ ...p, departmentName: e.target.value }))}
                  />
                </div>

                <div className="invoices-field-group">
                  <label>Attending Doctor</label>
                  <input
                    type="text"
                    className="invoices-input"
                    placeholder="e.g. Dr. Specialist"
                    value={createModal.doctorName}
                    onChange={(e) => setCreateModal((p) => ({ ...p, doctorName: e.target.value }))}
                  />
                </div>

                <div className="invoices-field-group">
                  <label>Payment Due Date</label>
                  <input
                    type="date"
                    className="invoices-input"
                    value={createModal.dueDate}
                    onChange={(e) => setCreateModal((p) => ({ ...p, dueDate: e.target.value }))}
                  />
                </div>
              </div>

              {/* Quick Add from Service Catalog */}
              {serviceCatalog.length > 0 && (
                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: '0.4rem' }}>
                    Quick-Add Approved Services:
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {serviceCatalog.slice(0, 6).map((cat) => (
                      <button
                        key={cat.code}
                        type="button"
                        className="invoices-btn invoices-btn-sm invoices-btn-outline"
                        style={{ fontSize: '0.72rem', background: '#ffffff' }}
                        onClick={() => handleAddCatalogItem(cat)}
                      >
                        + {cat.name} (${cat.charge})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Line Items Table */}
              <div className="invoices-field-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label>Itemized Charges *</label>
                  <button
                    type="button"
                    className="invoices-btn invoices-btn-sm invoices-btn-outline"
                    onClick={handleAddItemToCreate}
                  >
                    + Add Custom Row
                  </button>
                </div>

                <table className="invoices-table" style={{ border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <thead>
                    <tr>
                      <th>Service Description</th>
                      <th>Category</th>
                      <th style={{ width: '80px' }}>Qty</th>
                      <th style={{ width: '110px' }}>Unit Price ($)</th>
                      <th style={{ width: '100px' }}>Total ($)</th>
                      <th style={{ width: '40px' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {createModal.items.map((it, idx) => (
                      <tr key={idx}>
                        <td>
                          <input
                            type="text"
                            className="invoices-input"
                            style={{ width: '100%' }}
                            value={it.description}
                            onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                          />
                        </td>
                        <td>
                          <select
                            className="invoices-select"
                            value={it.category}
                            onChange={(e) => handleItemChange(idx, 'category', e.target.value)}
                          >
                            <option value="Consultation">Consultation</option>
                            <option value="Laboratory">Laboratory</option>
                            <option value="Radiology">Radiology</option>
                            <option value="Pharmacy">Pharmacy</option>
                            <option value="Nursing">Nursing</option>
                            <option value="Bed Charge">Bed Charge</option>
                            <option value="Procedure">Procedure</option>
                            <option value="Other">Other</option>
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            className="invoices-input"
                            style={{ width: '70px' }}
                            value={it.quantity}
                            onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className="invoices-input"
                            style={{ width: '90px' }}
                            value={it.unitPrice}
                            onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                          />
                        </td>
                        <td>
                          <strong>${(it.total || 0).toLocaleString()}</strong>
                        </td>
                        <td>
                          {createModal.items.length > 1 && (
                            <button
                              type="button"
                              className="invoices-icon-btn"
                              style={{ color: '#dc2626' }}
                              onClick={() => handleRemoveItem(idx)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Financial Totals & Concessions */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '0.75rem',
                  background: '#f8fafc',
                  padding: '1rem',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div>
                  <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Gross Subtotal:</span>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                    ${createCalculatedTotals.subtotal.toLocaleString()}
                  </div>
                </div>

                <div className="invoices-field-group">
                  <label>Concession / Discount ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="invoices-input"
                    value={createModal.discount}
                    onChange={(e) => setCreateModal((p) => ({ ...p, discount: e.target.value }))}
                  />
                </div>

                <div className="invoices-field-group">
                  <label>Tax Amount ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="invoices-input"
                    value={createModal.tax}
                    onChange={(e) => setCreateModal((p) => ({ ...p, tax: e.target.value }))}
                  />
                </div>

                <div>
                  <span style={{ fontSize: '0.8rem', color: '#0891b2', fontWeight: 600 }}>Final Net Amount:</span>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0891b2' }}>
                    ${createCalculatedTotals.net.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div className="invoices-field-group">
                <label>Billing Notes / Clinical Remarks</label>
                <input
                  type="text"
                  className="invoices-input"
                  placeholder="Optional remarks or encounter notes"
                  value={createModal.notes}
                  onChange={(e) => setCreateModal((p) => ({ ...p, notes: e.target.value }))}
                />
              </div>
            </div>

            <div className="invoices-modal-footer">
              <button
                type="button"
                className="invoices-btn invoices-btn-outline"
                onClick={() => setCreateModal((p) => ({ ...p, open: false }))}
                disabled={createModal.loading}
              >
                Cancel
              </button>

              <button
                type="button"
                className="invoices-btn invoices-btn-secondary"
                onClick={() => handleSubmitSaveInvoice(true)}
                disabled={createModal.loading}
              >
                Save as Draft
              </button>

              <button
                type="button"
                className="invoices-btn invoices-btn-primary"
                onClick={() => handleSubmitSaveInvoice(false)}
                disabled={createModal.loading}
              >
                <CheckCircle2 size={14} /> Finalize & Issue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal 2: View Details & Printable Receipt ── */}
      {detailModal.open && (
        <div className="invoices-modal-backdrop">
          <div className="invoices-modal-card large printable-invoice-modal">
            <div className="invoices-modal-header no-print">
              <h3>
                <FileText size={18} color="#0891b2" />
                Invoice #{detailModal.invoice?.invoiceNumber || 'Loading...'}
              </h3>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="invoices-btn invoices-btn-outline invoices-btn-sm"
                  onClick={() => window.print()}
                >
                  <Printer size={13} /> Print Document
                </button>
                {detailModal.invoice && (
                  <button
                    type="button"
                    className="invoices-btn invoices-btn-primary invoices-btn-sm"
                    onClick={() =>
                      handleDownloadPdf(
                        detailModal.invoice.id || detailModal.invoice._id,
                        detailModal.invoice.invoiceNumber
                      )
                    }
                  >
                    <Download size={13} /> Download PDF
                  </button>
                )}
                <button
                  type="button"
                  className="invoices-modal-close"
                  onClick={() => setDetailModal({ open: false, invoice: null, loading: false })}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="invoices-modal-body">
              {detailModal.loading || !detailModal.invoice ? (
                <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                  <RefreshCw className="animate-spin" size={24} style={{ margin: '0 auto 0.5rem' }} />
                  Retrieving complete invoice records...
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Letterhead */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      borderBottom: '2px solid #0891b2',
                      paddingBottom: '1rem',
                    }}
                  >
                    <div>
                      <h2 style={{ margin: '0 0 0.2rem 0', color: '#0891b2', fontSize: '1.4rem' }}>
                        HOSPITAL MANAGEMENT SYSTEM
                      </h2>
                      <div style={{ fontSize: '0.85rem', color: '#475569' }}>
                        Inpatient & Outpatient Healthcare Services
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        Branch Campus: {detailModal.invoice.branchCode || 'MAIN-01'} &bull; Official Financial Document
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <h3 style={{ margin: '0 0 0.2rem 0', fontSize: '1.2rem', color: '#0f172a' }}>OFFICIAL INVOICE</h3>
                      <div style={{ fontWeight: 700, color: '#0891b2', fontSize: '0.95rem' }}>
                        #{detailModal.invoice.invoiceNumber}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        Date: {detailModal.invoice.billDate ? new Date(detailModal.invoice.billDate).toLocaleDateString() : 'N/A'}
                      </div>
                    </div>
                  </div>

                  {/* Demographics Grid */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '1rem',
                      background: '#f8fafc',
                      padding: '1rem',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '0.825rem',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, color: '#475569', marginBottom: '0.35rem' }}>
                        PATIENT INFORMATION
                      </div>
                      <div>
                        <strong>Name:</strong> {detailModal.invoice.patientName}
                      </div>
                      <div>
                        <strong>Patient ID:</strong> {detailModal.invoice.patientId}
                      </div>
                      <div>
                        <strong>Contact:</strong> {detailModal.invoice.patientPhone || 'N/A'}
                      </div>
                      {detailModal.invoice.patient?.gender && (
                        <div>
                          <strong>Gender / Blood:</strong> {detailModal.invoice.patient.gender} (
                          {detailModal.invoice.patient.bloodGroup || 'N/A'})
                        </div>
                      )}
                    </div>

                    <div>
                      <div style={{ fontWeight: 700, color: '#475569', marginBottom: '0.35rem' }}>
                        ENCOUNTER METADATA
                      </div>
                      <div>
                        <strong>Type:</strong> {detailModal.invoice.billingType || 'OPD'}
                      </div>
                      <div>
                        <strong>Department:</strong> {detailModal.invoice.departmentName || 'General Services'}
                      </div>
                      <div>
                        <strong>Attending Doctor:</strong> {detailModal.invoice.doctorName || 'Assigned Staff'}
                      </div>
                      {detailModal.invoice.dueDate && (
                        <div>
                          <strong>Due Date:</strong> {new Date(detailModal.invoice.dueDate).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Items Table */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.95rem' }}>Itemized Services & Charges</h4>
                    <table className="invoices-table" style={{ border: '1px solid #e2e8f0' }}>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Category</th>
                          <th>Service Description</th>
                          <th style={{ textAlign: 'center' }}>Qty</th>
                          <th style={{ textAlign: 'right' }}>Unit Price ($)</th>
                          <th style={{ textAlign: 'right' }}>Total ($)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Array.isArray(detailModal.invoice.items) &&
                          detailModal.invoice.items.map((it, idx) => (
                            <tr key={idx}>
                              <td>{idx + 1}</td>
                              <td>
                                <span className="invoices-badge invoices-badge-gen">{it.category || 'Service'}</span>
                              </td>
                              <td>{it.description}</td>
                              <td style={{ textAlign: 'center' }}>{it.quantity || 1}</td>
                              <td style={{ textAlign: 'right' }}>${(it.unitPrice || 0).toLocaleString()}</td>
                              <td style={{ textAlign: 'right' }}>
                                <strong>${(it.total || 0).toLocaleString()}</strong>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Financial Breakdown Table */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <div
                      style={{
                        width: '280px',
                        background: '#f8fafc',
                        padding: '0.85rem 1rem',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '0.85rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <span>Gross Subtotal:</span>
                        <strong>${(detailModal.invoice.totalAmount || detailModal.invoice.netAmount || 0).toLocaleString()}</strong>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          marginBottom: '0.35rem',
                          color: '#16a34a',
                        }}
                      >
                        <span>Discount:</span>
                        <strong>-${(detailModal.invoice.discount || 0).toLocaleString()}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <span>Hospital Taxes:</span>
                        <strong>+${(detailModal.invoice.tax || 0).toLocaleString()}</strong>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          borderTop: '1px solid #cbd5e1',
                          paddingTop: '0.5rem',
                          marginTop: '0.5rem',
                          fontSize: '1rem',
                          fontWeight: 700,
                          color: '#0891b2',
                        }}
                      >
                        <span>Net Total:</span>
                        <span>${(detailModal.invoice.netAmount || 0).toLocaleString()}</span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          marginTop: '0.35rem',
                          color: '#16a34a',
                        }}
                      >
                        <span>Amount Paid:</span>
                        <strong>${(detailModal.invoice.paidAmount || 0).toLocaleString()}</strong>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          marginTop: '0.35rem',
                          color: detailModal.invoice.outstandingBalance > 0 ? '#ea580c' : '#16a34a',
                          fontWeight: 700,
                        }}
                      >
                        <span>Balance Due:</span>
                        <span>${(detailModal.invoice.outstandingBalance || 0).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>

                  {/* Payment History */}
                  {Array.isArray(detailModal.invoice.paymentHistory) &&
                    detailModal.invoice.paymentHistory.length > 0 && (
                      <div>
                        <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.9rem', color: '#16a34a' }}>
                          Confirmed Payment Receipts
                        </h4>
                        <table className="invoices-table" style={{ border: '1px solid #e2e8f0' }}>
                          <thead>
                            <tr>
                              <th>Receipt #</th>
                              <th>Transaction ID</th>
                              <th>Method</th>
                              <th>Paid Date</th>
                              <th style={{ textAlign: 'right' }}>Amount Paid</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailModal.invoice.paymentHistory.map((p, idx) => (
                              <tr key={idx}>
                                <td>
                                  <strong>{p.receiptNumber}</strong>
                                </td>
                                <td style={{ fontSize: '0.75rem', color: '#64748b' }}>{p.transactionId}</td>
                                <td>{p.paymentMethod || 'Cash'}</td>
                                <td>{new Date(p.paidAt).toLocaleDateString()}</td>
                                <td style={{ textAlign: 'right', color: '#16a34a', fontWeight: 600 }}>
                                  ${(p.amount || 0).toLocaleString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal 3: Record Payment Modal ── */}
      {paymentModal.open && (
        <div className="invoices-modal-backdrop">
          <div className="invoices-modal-card">
            <div className="invoices-modal-header">
              <h3>
                <DollarSign size={18} color="#059669" />
                Collect Payment for #{paymentModal.invoice?.invoiceNumber}
              </h3>
              <button
                type="button"
                className="invoices-modal-close"
                onClick={() => setPaymentModal((p) => ({ ...p, open: false }))}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitPayment}>
              <div className="invoices-modal-body">
                <div
                  style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    padding: '0.85rem',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                  }}
                >
                  <div>
                    <strong>Patient:</strong> {paymentModal.invoice?.patientName}
                  </div>
                  <div>
                    <strong>Total Net Amount:</strong> ${paymentModal.invoice?.netAmount}
                  </div>
                  <div style={{ color: '#ea580c', fontWeight: 700 }}>
                    <strong>Remaining Balance:</strong> $
                    {paymentModal.invoice?.outstandingBalance || paymentModal.invoice?.balance}
                  </div>
                </div>

                <div className="invoices-field-group">
                  <label>Payment Amount ($) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="invoices-input"
                    required
                    value={paymentModal.amount}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, amount: e.target.value }))}
                  />
                </div>

                <div className="invoices-field-group">
                  <label>Payment Method *</label>
                  <select
                    className="invoices-select"
                    value={paymentModal.method}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, method: e.target.value }))}
                  >
                    <option value="Cash">Cash</option>
                    <option value="Card">Debit / Credit Card</option>
                    <option value="UPI">UPI / QR Code</option>
                    <option value="Net Banking">Net Banking / Wire</option>
                    <option value="Cheque">Bank Cheque</option>
                  </select>
                </div>

                <div className="invoices-field-group">
                  <label>Transaction / Reference ID</label>
                  <input
                    type="text"
                    className="invoices-input"
                    placeholder="e.g. POS Auth / UPI UTR Number"
                    value={paymentModal.reference}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, reference: e.target.value }))}
                  />
                </div>

                <div className="invoices-field-group">
                  <label>Cashier Notes</label>
                  <input
                    type="text"
                    className="invoices-input"
                    placeholder="Optional cashier remarks"
                    value={paymentModal.notes}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="invoices-modal-footer">
                <button
                  type="button"
                  className="invoices-btn invoices-btn-outline"
                  onClick={() => setPaymentModal((p) => ({ ...p, open: false }))}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="invoices-btn invoices-btn-success"
                  disabled={paymentModal.loading}
                >
                  <CheckCircle2 size={14} /> Confirm & Issue Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal 4: Apply Concession / Discount ── */}
      {discountModal.open && (
        <div className="invoices-modal-backdrop">
          <div className="invoices-modal-card">
            <div className="invoices-modal-header">
              <h3>
                <Tag size={18} color="#0891b2" />
                Apply Concession on #{discountModal.invoice?.invoiceNumber}
              </h3>
              <button
                type="button"
                className="invoices-modal-close"
                onClick={() => setDiscountModal((p) => ({ ...p, open: false }))}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitDiscount}>
              <div className="invoices-modal-body">
                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', fontSize: '0.85rem' }}>
                  <div>
                    <strong>Gross Amount:</strong> ${discountModal.invoice?.totalAmount || discountModal.invoice?.netAmount}
                  </div>
                  <div>
                    <strong>Current Balance:</strong> ${discountModal.invoice?.outstandingBalance || discountModal.invoice?.balance}
                  </div>
                </div>

                <div className="invoices-field-group">
                  <label>Discount Type</label>
                  <select
                    className="invoices-select"
                    value={discountModal.discountType}
                    onChange={(e) => setDiscountModal((p) => ({ ...p, discountType: e.target.value }))}
                  >
                    <option value="Fixed">Fixed Amount ($)</option>
                    <option value="Percentage">Percentage (%)</option>
                  </select>
                </div>

                <div className="invoices-field-group">
                  <label>Discount Value *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="invoices-input"
                    required
                    value={discountModal.value}
                    onChange={(e) => setDiscountModal((p) => ({ ...p, value: e.target.value }))}
                  />
                </div>

                <div className="invoices-field-group">
                  <label>Mandatory Concession Reason *</label>
                  <input
                    type="text"
                    className="invoices-input"
                    required
                    placeholder="e.g. Senior citizen privilege / institutional scholarship"
                    value={discountModal.reason}
                    onChange={(e) => setDiscountModal((p) => ({ ...p, reason: e.target.value }))}
                  />
                </div>
              </div>

              <div className="invoices-modal-footer">
                <button
                  type="button"
                  className="invoices-btn invoices-btn-outline"
                  onClick={() => setDiscountModal((p) => ({ ...p, open: false }))}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="invoices-btn invoices-btn-primary"
                  disabled={discountModal.loading}
                >
                  Apply Concession
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal 5: Cancel Invoice Modal ── */}
      {cancelModal.open && (
        <div className="invoices-modal-backdrop">
          <div className="invoices-modal-card">
            <div className="invoices-modal-header">
              <h3 style={{ color: '#dc2626' }}>
                <AlertTriangle size={18} color="#dc2626" />
                Cancel Invoice #{cancelModal.invoice?.invoiceNumber}
              </h3>
              <button
                type="button"
                className="invoices-modal-close"
                onClick={() => setCancelModal((p) => ({ ...p, open: false }))}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitCancel}>
              <div className="invoices-modal-body">
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    padding: '0.85rem',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    color: '#991b1b',
                  }}
                >
                  <strong>Warning:</strong> Cancelling this invoice will permanently mark it as Voided and remove it
                  from hospital active receivables.
                </div>

                <div className="invoices-field-group">
                  <label>Mandatory Cancellation Reason *</label>
                  <textarea
                    rows={3}
                    className="invoices-input"
                    required
                    placeholder="Provide specific administrative rationale for voiding this invoice..."
                    value={cancelModal.reason}
                    onChange={(e) => setCancelModal((p) => ({ ...p, reason: e.target.value }))}
                  />
                </div>
              </div>

              <div className="invoices-modal-footer">
                <button
                  type="button"
                  className="invoices-btn invoices-btn-outline"
                  onClick={() => setCancelModal((p) => ({ ...p, open: false }))}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="invoices-btn invoices-btn-danger"
                  disabled={cancelModal.loading}
                >
                  Confirm Void Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
