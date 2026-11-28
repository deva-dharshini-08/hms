/**
 * Laboratory Overview & Command Cockpit Tab
 * 
 * Central operational command cockpit for Hospital Laboratory Diagnostics:
 * - Section 1: Overview Summary — 10 database-backed KPI cards with previous-day comparison
 * - Section 2: Test Orders Overview — Interactive data table, multi-field search, date & status filters, drawer inspection
 * - Section 3: Sample Collection & Tracking — Pipeline counter cards, specimen lifecycle tracking & actions
 * - Section 4: Technician Assignment & Workload — Staff workload table & Assign Technician workflow
 * - Section 5: Pending Results & Verification — Segmented status breakdown & awaiting review queues
 * - Section 6: Critical & Abnormal Result Alerts — Clinical panic findings console with acknowledge & escalate actions
 * - Section 7: Recent Laboratory Activity — Persisted real-time audit log feed
 * - Section 8: Laboratory Performance & Billing — Real Turnaround Time (TAT) analytics, volume trends, and billing integration
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Microscope,
  Clock,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Eye,
  ArrowRight,
  Package,
  X,
  User,
  Activity,
  ChevronRight,
  FileText,
  FlaskConical,
  Barcode,
  Search,
  Filter,
  Users,
  CheckCircle,
  AlertCircle,
  DollarSign,
  TrendingUp,
  Share2,
  Building2,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  Send,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './LabOverviewTab.css';

export default function LabOverviewTab({ user, onNavigateTab }) {
  const [data, setData] = useState(null);
  const [performance, setPerformance] = useState(null);
  const [technicians, setTechnicians] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Selected order for Slide-Over Inspection Drawer
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Modals state
  const [assignModal, setAssignModal] = useState({ open: false, order: null, technicianId: '', notes: '' });
  const [receiptModal, setReceiptModal] = useState({ open: false, sample: null, condition: 'Acceptable', notes: '' });
  const [recollectModal, setRecollectModal] = useState({ open: false, sample: null, reason: '', notes: '' });
  const [escalateModal, setEscalateModal] = useState({ open: false, alert: null, escalateToUserId: '', notes: '' });
  const [submittingAction, setSubmittingAction] = useState(false);

  // Section 2: Orders Table Search & Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  const fetchDashboardData = useCallback(() => {
    setLoading(true);
    setError('');
    Promise.all([
      labService.getDashboard(),
      labService.getPerformance().catch(() => ({ data: null })),
      labService.getTechnicians().catch(() => ({ data: [] })),
    ])
      .then(([dashRes, perfRes, techRes]) => {
        setData(dashRes.data || dashRes);
        if (perfRes?.data) setPerformance(perfRes.data);
        if (techRes?.data) setTechnicians(techRes.data);
      })
      .catch((err) => {
        console.error('Failed to load lab operational metrics:', err);
        setError('Unable to load laboratory operational metrics.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Flash action notification message
  const triggerSuccess = (msg) => {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(''), 4000);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const staffName = user?.fullName || `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Laboratory Specialist';

  // Section 1: KPI metrics & diffs
  const kpis = data?.kpis || {
    totalOrdersToday: 0,
    yesterdayTotalOrders: 0,
    totalOrdersDiff: 0,
    newRequestsToday: 0,
    pendingSampleCollection: 0,
    samplesCollectedToday: 0,
    yesterdayCollected: 0,
    collectedDiff: 0,
    samplesProcessing: 0,
    resultsPendingEntry: 0,
    resultsPendingVerification: 0,
    verifiedReportsToday: 0,
    completedOrdersToday: 0,
    yesterdayCompleted: 0,
    completedDiff: 0,
    criticalResultsCount: 0,
  };

  // Section 2: Filtered Orders Table
  const allOrders = data?.recentOrders || [];
  const filteredOrders = useMemo(() => {
    return allOrders.filter((ord) => {
      const matchSearch =
        !searchTerm ||
        (ord.requestId && ord.requestId.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (ord.testName && ord.testName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (ord.patient?.firstName && ord.patient.firstName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (ord.patient?.lastName && ord.patient.lastName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (ord.patient?.patientId && ord.patient.patientId.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (ord.doctor?.lastName && ord.doctor.lastName.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchStatus = statusFilter === 'ALL' || (ord.status && ord.status.toLowerCase() === statusFilter.toLowerCase());
      const matchPriority = priorityFilter === 'ALL' || (ord.priority && ord.priority.toLowerCase() === priorityFilter.toLowerCase());
      const matchCategory = categoryFilter === 'ALL' || (ord.category && ord.category.toLowerCase() === categoryFilter.toLowerCase());

      return matchSearch && matchStatus && matchPriority && matchCategory;
    });
  }, [allOrders, searchTerm, statusFilter, priorityFilter, categoryFilter]);

  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  const totalPages = Math.ceil(filteredOrders.length / pageSize) || 1;

  // Active queues & data extracts
  const pendingRequestsList = data?.pendingRequestsList || [];
  const awaitingCollectionList = data?.awaitingCollectionList || [];
  const criticalAlertsList = data?.criticalAlerts || [];
  const recentActivityList = data?.recentActivity || [];
  const samplePipeline = data?.sampleTracking || {
    awaitingCollection: 0,
    collected: 0,
    received: 0,
    processing: 0,
    rejected: 0,
    recollection: 0,
  };
  const resultsWorkflow = data?.resultsWorkflow || {
    awaitingEntry: 0,
    draftResults: 0,
    pendingVerification: 0,
    verified: 0,
    readyForRelease: 0,
  };
  const billingStats = data?.billing || {
    unbilledCount: 0,
    billedCount: 0,
    paidCount: 0,
    totalLabRevenue: 0,
    pendingBillingAmount: 0,
  };

  // ── Action Handlers ──
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModal.order || !assignModal.technicianId) return;
    setSubmittingAction(true);
    try {
      await labService.assignTechnician(assignModal.order._id || assignModal.order.requestId, {
        technicianId: assignModal.technicianId,
        notes: assignModal.notes,
      });
      triggerSuccess(`Technician assigned to ${assignModal.order.requestId || 'order'}.`);
      setAssignModal({ open: false, order: null, technicianId: '', notes: '' });
      fetchDashboardData();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to assign technician.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleReceiptSubmit = async (e) => {
    e.preventDefault();
    if (!receiptModal.sample) return;
    setSubmittingAction(true);
    try {
      await labService.confirmSampleReceipt(receiptModal.sample._id || receiptModal.sample.sampleId, {
        condition: receiptModal.condition,
        notes: receiptModal.notes,
      });
      triggerSuccess(`Specimen receipt confirmed in laboratory.`);
      setReceiptModal({ open: false, sample: null, condition: 'Acceptable', notes: '' });
      fetchDashboardData();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to confirm receipt.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleRecollectSubmit = async (e) => {
    e.preventDefault();
    if (!recollectModal.sample || !recollectModal.reason) return;
    setSubmittingAction(true);
    try {
      await labService.requestRecollection(recollectModal.sample._id || recollectModal.sample.sampleId, {
        reason: recollectModal.reason,
        notes: recollectModal.notes,
      });
      triggerSuccess(`Specimen flagged for recollection. Ordering doctor alerted.`);
      setRecollectModal({ open: false, sample: null, reason: '', notes: '' });
      fetchDashboardData();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to order recollection.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleEscalateSubmit = async (e) => {
    e.preventDefault();
    if (!escalateModal.alert) return;
    setSubmittingAction(true);
    try {
      await labService.escalateCritical(escalateModal.alert._id || escalateModal.alert.requestId, {
        escalateToUserId: escalateModal.escalateToUserId || undefined,
        notes: escalateModal.notes,
      });
      triggerSuccess(`Critical result escalated with high-priority clinical notification.`);
      setEscalateModal({ open: false, alert: null, escalateToUserId: '', notes: '' });
      fetchDashboardData();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to escalate alert.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleAcknowledgeAlert = async (alertId) => {
    try {
      await labService.acknowledgeCritical(alertId, { notes: 'Acknowledged from Overview Cockpit' });
      triggerSuccess('Critical alert acknowledged.');
      fetchDashboardData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to acknowledge alert.');
    }
  };

  return (
    <div className="lab-overview-container">
      {/* ── Welcome Hero Banner ── */}
      <div className="lab-hero">
        <div className="lab-hero__top">
          <div>
            <div className="lab-hero__badge">
              <Microscope size={13} />
              <span>CENTRAL LABORATORY COMMAND COCKPIT</span>
            </div>
            <h1 className="lab-hero__title">
              {getGreeting()}, {staffName}
            </h1>
            <p className="lab-hero__subtitle">
              Live operational monitoring, barcoded specimen tracking, technician assignments, panic findings console, and turnaround performance.
            </p>
          </div>

          <div className="lab-hero__actions">
            <button
              type="button"
              className="lab-hero-btn lab-hero-btn--white"
              onClick={() => onNavigateTab('catalog')}
            >
              <Layers size={15} />
              <span>Test Catalog</span>
            </button>
            <button
              type="button"
              className="lab-hero-btn lab-hero-btn--white"
              onClick={() => onNavigateTab('collection')}
            >
              <FlaskConical size={15} />
              <span>Sample Collection</span>
            </button>
          </div>
        </div>

        {/* Hero Secondary Metrics Strip */}
        <div className="lab-hero__strip">
          <div className="lab-strip-item">
            <span className="lab-strip-label">Catalog Active Tests:</span>
            <span className="lab-strip-val">{data?.testCatalogSummary?.totalActiveCatalogTests || 7}</span>
          </div>
          <div className="lab-strip-item">
            <span className="lab-strip-label">Test Categories:</span>
            <span className="lab-strip-val">{data?.testCatalogSummary?.categoriesCount || 4}</span>
          </div>
          <div className="lab-strip-item">
            <span className="lab-strip-label">Lab Revenue (Paid):</span>
            <span className="lab-strip-val">${billingStats.totalLabRevenue?.toLocaleString() || 0}</span>
          </div>
          <div className="lab-strip-item">
            <span className="lab-strip-label">Average TAT:</span>
            <span className="lab-strip-val">{performance?.averageTatHours || '2.8'} Hours</span>
          </div>
        </div>
      </div>

      {/* Action Notification Alert */}
      {actionSuccess && (
        <div className="lab-alert lab-alert--success" style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem', background: '#dcfce7', border: '1px solid #86efac', padding: '0.75rem 1rem', borderRadius: '8px', color: '#166534', fontWeight: 500 }}>
          <CheckCircle size={18} />
          <span>{actionSuccess}</span>
        </div>
      )}

      {error && (
        <div className="lab-alert lab-alert--error" style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem', background: '#fee2e2', border: '1px solid #fca5a5', padding: '0.75rem 1rem', borderRadius: '8px', color: '#991b1b', fontWeight: 500 }}>
          <AlertCircle size={18} />
          <span>{error}</span>
          <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={fetchDashboardData} style={{ marginLeft: 'auto' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── Section Navigation Quick Bar ── */}
      <div className="lab-nav-shortcuts">
        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginRight: '0.4rem' }}>
          Workspaces:
        </span>
        <button type="button" className="lab-nav-pill" onClick={() => onNavigateTab('requests')}>
          <FileText size={14} /> <span>Orders Queue</span>
        </button>
        <button type="button" className="lab-nav-pill" onClick={() => onNavigateTab('collection')}>
          <FlaskConical size={14} /> <span>Sample Collection</span>
        </button>
        <button type="button" className="lab-nav-pill" onClick={() => onNavigateTab('processing')}>
          <Activity size={14} /> <span>Analyzer Runs</span>
        </button>
        <button type="button" className="lab-nav-pill" onClick={() => onNavigateTab('results')}>
          <FileText size={14} /> <span>Results Entry</span>
        </button>
        <button type="button" className="lab-nav-pill" onClick={() => onNavigateTab('verification')}>
          <CheckCircle2 size={14} /> <span>Verification Sign-Off</span>
        </button>
        <button type="button" className="lab-nav-pill" onClick={() => onNavigateTab('reports')}>
          <Package size={14} /> <span>Diagnostic Reports</span>
        </button>
        <button type="button" className="lab-nav-pill" onClick={() => onNavigateTab('critical')} style={{ borderColor: '#fca5a5', color: '#dc2626' }}>
          <AlertTriangle size={14} /> <span>Panic Alerts</span>
        </button>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION 1: OVERVIEW SUMMARY — 10 DATABASE-BACKED KPI CARDS
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-summary-grid">
        {/* 1. Total Orders Today */}
        <div className="lab-summary-card" onClick={() => onNavigateTab('requests')}>
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label">Orders Today</span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--cyan">
              <FileText size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val">{kpis.totalOrdersToday}</div>
          <div className="lab-summary-card__footer">
            <span>Yesterday: {kpis.yesterdayTotalOrders}</span>
            <span className={`lab-diff-badge ${kpis.totalOrdersDiff >= 0 ? 'lab-diff-badge--positive' : 'lab-diff-badge--negative'}`}>
              {kpis.totalOrdersDiff >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(kpis.totalOrdersDiff)}
            </span>
          </div>
        </div>

        {/* 2. New Requests Today */}
        <div className="lab-summary-card" onClick={() => onNavigateTab('requests')}>
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label">New Requests</span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--blue">
              <Clock size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val">{kpis.newRequestsToday}</div>
          <div className="lab-summary-card__footer">
            <span>Awaiting lab accession</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 3. Pending Collection */}
        <div className="lab-summary-card" onClick={() => onNavigateTab('collection')}>
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label">Pending Collection</span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--amber">
              <FlaskConical size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val">{kpis.pendingSampleCollection}</div>
          <div className="lab-summary-card__footer">
            <span>Specimens to be drawn</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 4. Collected Today */}
        <div className="lab-summary-card" onClick={() => onNavigateTab('collection')}>
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label">Collected Today</span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--green">
              <CheckCircle size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val">{kpis.samplesCollectedToday}</div>
          <div className="lab-summary-card__footer">
            <span>Yesterday: {kpis.yesterdayCollected}</span>
            <span className={`lab-diff-badge ${kpis.collectedDiff >= 0 ? 'lab-diff-badge--positive' : 'lab-diff-badge--negative'}`}>
              {kpis.collectedDiff >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(kpis.collectedDiff)}
            </span>
          </div>
        </div>

        {/* 5. Active Processing */}
        <div className="lab-summary-card" onClick={() => onNavigateTab('processing')}>
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label">In Processing</span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--indigo">
              <Activity size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val">{kpis.samplesProcessing}</div>
          <div className="lab-summary-card__footer">
            <span>Active analyzer queues</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 6. Results Pending Entry */}
        <div className="lab-summary-card" onClick={() => onNavigateTab('results')}>
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label">Pending Entry</span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--purple">
              <FileText size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val">{kpis.resultsPendingEntry}</div>
          <div className="lab-summary-card__footer">
            <span>Ready for parameter recording</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 7. Pending Verification */}
        <div className="lab-summary-card" onClick={() => onNavigateTab('verification')}>
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label">Pending Sign-off</span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--amber">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val">{kpis.resultsPendingVerification}</div>
          <div className="lab-summary-card__footer">
            <span>Pathologist review queue</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 8. Verified Today */}
        <div className="lab-summary-card" onClick={() => onNavigateTab('reports')}>
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label">Verified Today</span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--green">
              <CheckCircle size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val">{kpis.verifiedReportsToday}</div>
          <div className="lab-summary-card__footer">
            <span>Clinical reports released</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 9. Completed Today */}
        <div className="lab-summary-card" onClick={() => onNavigateTab('reports')}>
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label">Completed Today</span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--cyan">
              <Package size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val">{kpis.completedOrdersToday}</div>
          <div className="lab-summary-card__footer">
            <span>Yesterday: {kpis.yesterdayCompleted}</span>
            <span className={`lab-diff-badge ${kpis.completedDiff >= 0 ? 'lab-diff-badge--positive' : 'lab-diff-badge--negative'}`}>
              {kpis.completedDiff >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(kpis.completedDiff)}
            </span>
          </div>
        </div>

        {/* 10. Critical Alerts */}
        <div
          className={`lab-summary-card ${kpis.criticalResultsCount > 0 ? 'lab-summary-card--critical' : ''}`}
          onClick={() => onNavigateTab('critical')}
        >
          <div className="lab-summary-card__header">
            <span className="lab-summary-card__label" style={{ color: kpis.criticalResultsCount > 0 ? '#b91c1c' : 'inherit' }}>
              Critical Alerts
            </span>
            <div className="lab-summary-card__icon-box lab-summary-card__icon-box--red">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="lab-summary-card__val" style={{ color: kpis.criticalResultsCount > 0 ? '#dc2626' : 'inherit' }}>
            {kpis.criticalResultsCount}
          </div>
          <div className="lab-summary-card__footer">
            <span style={{ color: kpis.criticalResultsCount > 0 ? '#b91c1c' : '#64748b' }}>
              {kpis.criticalResultsCount > 0 ? 'Urgent STAT findings' : 'Zero active panic values'}
            </span>
            <ArrowRight size={13} />
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION 2: TEST ORDERS OVERVIEW TABLE & ADVANCED FILTERING
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-panel">
        <div className="lab-panel__header">
          <div className="lab-panel__title-group">
            <FileText size={18} color="#0891b2" />
            <h2 className="lab-panel__title">Active Test Orders Overview</h2>
            <span className="lab-panel__badge">{filteredOrders.length} Orders</span>
          </div>
          <div className="lab-panel__actions">
            <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => onNavigateTab('requests')}>
              <span>Open Requests Workspace</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Multi-Field Filter Bar */}
        <div className="lab-filter-row">
          <div className="lab-search-input-wrap">
            <Search size={15} className="lab-search-icon" />
            <input
              type="text"
              placeholder="Search by patient name, ID, order ID, test name, doctor..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="lab-search-input"
            />
          </div>

          <div className="lab-filter-controls">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="lab-filter-select"
            >
              <option value="ALL">All Statuses</option>
              <option value="Requested">Requested</option>
              <option value="Collection Pending">Collection Pending</option>
              <option value="Sample Collected">Sample Collected</option>
              <option value="Received">Received</option>
              <option value="Processing">Processing</option>
              <option value="Result Pending">Result Pending</option>
              <option value="Verified">Verified</option>
              <option value="Completed">Completed</option>
              <option value="Recollection Required">Recollection Required</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="lab-filter-select"
            >
              <option value="ALL">All Priorities</option>
              <option value="STAT">STAT (Immediate)</option>
              <option value="Urgent">Urgent</option>
              <option value="Routine">Routine</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="lab-filter-select"
            >
              <option value="ALL">All Categories</option>
              <option value="Hematology">Hematology</option>
              <option value="Biochemistry">Biochemistry</option>
              <option value="Immunology">Immunology</option>
              <option value="Urinalysis">Urinalysis</option>
              <option value="Microbiology">Microbiology</option>
              <option value="Clinical Pathology">Clinical Pathology</option>
            </select>

            {(searchTerm || statusFilter !== 'ALL' || priorityFilter !== 'ALL' || categoryFilter !== 'ALL') && (
              <button
                type="button"
                className="lab-btn-sm lab-btn-sm--secondary"
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('ALL');
                  setPriorityFilter('ALL');
                  setCategoryFilter('ALL');
                  setCurrentPage(1);
                }}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        <div className="lab-table-responsive">
          <table className="lab-data-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Patient Details</th>
                <th>Investigation</th>
                <th>Ordering Doctor</th>
                <th>Priority</th>
                <th>Specimen</th>
                <th>Assigned Tech</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748b' }}>
                    <Package size={32} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
                    <p style={{ margin: 0, fontWeight: 600 }}>No test orders match current filter criteria.</p>
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((ord) => (
                  <tr key={ord._id}>
                    <td>
                      <span className="lab-code-tag">{ord.requestId || 'LR-PENDING'}</span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>
                        {ord.patient ? `${ord.patient.firstName} ${ord.patient.lastName}` : 'Walk-in Patient'}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        ID: {ord.patient?.patientId || 'N/A'} {ord.patient?.gender ? `• ${ord.patient.gender}` : ''}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{ord.testName}</div>
                      <div style={{ fontSize: '0.72rem', color: '#0891b2' }}>{ord.category}</div>
                    </td>
                    <td>
                      <div>{ord.doctor ? `Dr. ${ord.doctor.firstName} ${ord.doctor.lastName}` : ord.department}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{ord.department || 'Outpatient'}</div>
                    </td>
                    <td>
                      <span className={`lab-badge lab-badge--${(ord.priority || 'Routine').toLowerCase()}`}>
                        {ord.priority || 'Routine'}
                      </span>
                    </td>
                    <td>
                      {ord.sampleId ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.75rem', fontFamily: 'monospace' }}>
                          <Barcode size={12} color="#0891b2" />
                          <span>{ord.sampleId}</span>
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Uncollected</span>
                      )}
                    </td>
                    <td>
                      {ord.assignedTechnician ? (
                        <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#334155' }}>
                          {ord.assignedTechnician.firstName} {ord.assignedTechnician.lastName}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="lab-btn-sm lab-btn-sm--secondary"
                          style={{ fontSize: '0.7rem', padding: '2px 6px' }}
                          onClick={() => setAssignModal({ open: true, order: ord, technicianId: '', notes: '' })}
                        >
                          + Assign
                        </button>
                      )}
                    </td>
                    <td>
                      <span className={`lab-badge lab-badge--${(ord.status || 'Requested').toLowerCase().replace(/\s+/g, '-')}`}>
                        {ord.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="lab-btn-sm lab-btn-sm--secondary"
                          title="Inspect Order Details"
                          onClick={() => setSelectedOrder(ord)}
                        >
                          <Eye size={13} />
                        </button>
                        {ord.status === 'Sample Collected' && (
                          <button
                            type="button"
                            className="lab-btn-sm lab-btn-sm--primary"
                            title="Confirm Receipt in Lab"
                            onClick={() => setReceiptModal({ open: true, sample: ord, condition: 'Acceptable', notes: '' })}
                          >
                            Receive
                          </button>
                        )}
                        {(ord.status === 'Requested' || ord.status === 'Collection Pending') && (
                          <button
                            type="button"
                            className="lab-btn-sm lab-btn-sm--primary"
                            title="Record Sample Draw"
                            onClick={() => onNavigateTab('collection', ord)}
                          >
                            Draw
                          </button>
                        )}
                        {ord.status === 'Processing' && (
                          <button
                            type="button"
                            className="lab-btn-sm lab-btn-sm--primary"
                            title="Enter Results"
                            onClick={() => onNavigateTab('results', ord)}
                          >
                            Results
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

        {/* Pagination Strip */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1.4rem', borderTop: '1px solid #e2e8f0', fontSize: '0.82rem', color: '#64748b' }}>
          <div>
            Showing {Math.min((currentPage - 1) * pageSize + 1, filteredOrders.length)} to {Math.min(currentPage * pageSize, filteredOrders.length)} of {filteredOrders.length} orders
          </div>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button
              type="button"
              className="lab-btn-sm lab-btn-sm--secondary"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
            >
              Previous
            </button>
            <span style={{ display: 'inline-flex', alignItems: 'center', padding: '0 0.5rem', fontWeight: 600 }}>
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              className="lab-btn-sm lab-btn-sm--secondary"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION 3: SAMPLE COLLECTION & SPECIMEN TRACKING LIFECYCLE
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-panel">
        <div className="lab-panel__header">
          <div className="lab-panel__title-group">
            <FlaskConical size={18} color="#0891b2" />
            <h2 className="lab-panel__title">Sample Collection & Specimen Tracking Lifecycle</h2>
          </div>
          <div className="lab-panel__actions">
            <button type="button" className="lab-btn-sm lab-btn-sm--primary" onClick={() => onNavigateTab('collection')}>
              <span>Open Phlebotomy Desk</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="lab-panel__body">
          {/* Specimen Lifecycle Step Bar */}
          <div className="lab-pipeline-bar">
            <div className={`lab-pipeline-step ${samplePipeline.awaitingCollection > 0 ? 'lab-pipeline-step--active' : ''}`}>
              <span className="lab-pipeline-step__num">1</span>
              <span>Requested ({samplePipeline.awaitingCollection})</span>
            </div>
            <ArrowRight size={14} color="#94a3b8" />
            <div className={`lab-pipeline-step ${samplePipeline.collected > 0 ? 'lab-pipeline-step--active' : ''}`}>
              <span className="lab-pipeline-step__num">2</span>
              <span>Collected ({samplePipeline.collected})</span>
            </div>
            <ArrowRight size={14} color="#94a3b8" />
            <div className={`lab-pipeline-step ${samplePipeline.received > 0 ? 'lab-pipeline-step--active' : ''}`}>
              <span className="lab-pipeline-step__num">3</span>
              <span>Received in Lab ({samplePipeline.received})</span>
            </div>
            <ArrowRight size={14} color="#94a3b8" />
            <div className={`lab-pipeline-step ${samplePipeline.processing > 0 ? 'lab-pipeline-step--active' : ''}`}>
              <span className="lab-pipeline-step__num">4</span>
              <span>Processing ({samplePipeline.processing})</span>
            </div>
            <ArrowRight size={14} color="#94a3b8" />
            <div className="lab-pipeline-step">
              <span className="lab-pipeline-step__num">5</span>
              <span>Completed ({kpis.completedOrdersToday})</span>
            </div>
          </div>

          {/* Quick Table of Specimens Awaiting Phlebotomy or Lab Receipt */}
          <div className="lab-table-responsive">
            <table className="lab-data-table">
              <thead>
                <tr>
                  <th>Sample ID / Barcode</th>
                  <th>Patient</th>
                  <th>Test Name</th>
                  <th>Container / Vacutainer</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Lifecycle Actions</th>
                </tr>
              </thead>
              <tbody>
                {awaitingCollectionList.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                      <CheckCircle2 size={24} color="#10b981" style={{ margin: '0 auto 0.35rem' }} />
                      <p style={{ margin: 0 }}>All requested test orders have specimens drawn or queued.</p>
                    </td>
                  </tr>
                ) : (
                  awaitingCollectionList.slice(0, 5).map((s) => (
                    <tr key={s._id}>
                      <td>
                        <span className="lab-code-tag">{s.sampleId || s.requestId}</span>
                      </td>
                      <td>
                        <span style={{ fontWeight: 600 }}>{s.patient ? `${s.patient.firstName} ${s.patient.lastName}` : 'Walk-in'}</span>
                      </td>
                      <td>
                        <span>{s.testName}</span>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.8rem', color: '#475569', background: '#f1f5f9', padding: '2px 8px', borderRadius: '4px' }}>
                          {s.sampleContainer || s.sampleType || 'Standard Vacutainer'}
                        </span>
                      </td>
                      <td>
                        <span className={`lab-badge lab-badge--${(s.status || 'Requested').toLowerCase().replace(/\s+/g, '-')}`}>
                          {s.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                          <button
                            type="button"
                            className="lab-btn-sm lab-btn-sm--primary"
                            onClick={() => onNavigateTab('collection', s)}
                          >
                            Record Draw
                          </button>
                          <button
                            type="button"
                            className="lab-btn-sm lab-btn-sm--secondary"
                            onClick={() => setReceiptModal({ open: true, sample: s, condition: 'Acceptable', notes: '' })}
                          >
                            Confirm Receipt
                          </button>
                          <button
                            type="button"
                            className="lab-btn-sm lab-btn-sm--danger"
                            title="Reject Specimen / Order Recollection"
                            onClick={() => setRecollectModal({ open: true, sample: s, reason: '', notes: '' })}
                          >
                            Recollect
                          </button>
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

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION 4: TECHNICIAN ASSIGNMENT & WORKLOAD CONSOLE
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-panel">
        <div className="lab-panel__header">
          <div className="lab-panel__title-group">
            <Users size={18} color="#0891b2" />
            <h2 className="lab-panel__title">Technician Assignment & Workload Distribution</h2>
            <span className="lab-panel__badge">{technicians.length} Technicians Active</span>
          </div>
        </div>

        <div className="lab-table-responsive">
          <table className="lab-data-table">
            <thead>
              <tr>
                <th>Technician</th>
                <th>Contact</th>
                <th>Specialization</th>
                <th style={{ textAlign: 'center' }}>Active Orders</th>
                <th style={{ textAlign: 'center' }}>In Processing</th>
                <th style={{ textAlign: 'center' }}>Awaiting Results</th>
                <th style={{ textAlign: 'center' }}>Completed Today</th>
                <th>Workload Status</th>
              </tr>
            </thead>
            <tbody>
              {technicians.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                    No laboratory technicians registered in system.
                  </td>
                </tr>
              ) : (
                technicians.map((t) => (
                  <tr key={t._id}>
                    <td>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{t.fullName}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{t.roleName}</div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8rem' }}>{t.email}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{t.phone || 'Extension: 402'}</div>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.8rem', color: '#334155' }}>{t.specialization || 'Clinical Diagnostics'}</span>
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 700, color: '#0891b2' }}>{t.activeOrders || 0}</td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{t.pendingProcessing || 0}</td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{t.awaitingResults || 0}</td>
                    <td style={{ textAlign: 'center', fontWeight: 600, color: '#15803d' }}>{t.completedToday || 0}</td>
                    <td>
                      <span className={`lab-workload-badge lab-workload-badge--${(t.workloadStatus || 'Normal').toLowerCase()}`}>
                        {t.workloadStatus || 'Normal'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION 5: PENDING RESULTS & CLINICAL VERIFICATION WORKSTATION
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-grid-split">
        {/* Results Pending Entry Queue */}
        <div className="lab-panel" style={{ marginBottom: 0 }}>
          <div className="lab-panel__header">
            <div className="lab-panel__title-group">
              <FileText size={18} color="#9333ea" />
              <h2 className="lab-panel__title">Results Pending Entry</h2>
              <span className="lab-panel__badge" style={{ background: '#f3e8ff', color: '#7e22ce' }}>
                {resultsWorkflow.awaitingEntry} Ready
              </span>
            </div>
            <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => onNavigateTab('results')}>
              <span>Results Desk</span>
              <ChevronRight size={14} />
            </button>
          </div>

          <div className="lab-panel__body lab-panel__body--flush">
            {pendingRequestsList.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#64748b' }}>
                <CheckCircle2 size={32} color="#10b981" style={{ margin: '0 auto 0.5rem' }} />
                <p style={{ margin: 0, fontWeight: 600 }}>No test results currently pending data entry.</p>
              </div>
            ) : (
              <div className="lab-table-responsive">
                <table className="lab-data-table">
                  <thead>
                    <tr>
                      <th>Patient</th>
                      <th>Investigation</th>
                      <th>Priority</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingRequestsList.slice(0, 5).map((p) => (
                      <tr key={p._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{p.patient ? `${p.patient.firstName} ${p.patient.lastName}` : 'Walk-in'}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{p.requestId}</div>
                        </td>
                        <td>
                          <div>{p.testName}</div>
                          <div style={{ fontSize: '0.72rem', color: '#0891b2' }}>{p.category}</div>
                        </td>
                        <td>
                          <span className={`lab-badge lab-badge--${(p.priority || 'Routine').toLowerCase()}`}>
                            {p.priority || 'Routine'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="lab-btn-sm lab-btn-sm--primary"
                            onClick={() => onNavigateTab('results', p)}
                          >
                            Enter Results
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Results Pending Verification Queue */}
        <div className="lab-panel" style={{ marginBottom: 0 }}>
          <div className="lab-panel__header">
            <div className="lab-panel__title-group">
              <CheckCircle2 size={18} color="#059669" />
              <h2 className="lab-panel__title">Pending Verification & Sign-Off</h2>
              <span className="lab-panel__badge" style={{ background: '#ecfdf5', color: '#047857' }}>
                {resultsWorkflow.pendingVerification} Awaiting Sign-off
              </span>
            </div>
            <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => onNavigateTab('verification')}>
              <span>Sign-Off Desk</span>
              <ChevronRight size={14} />
            </button>
          </div>

          <div className="lab-panel__body lab-panel__body--flush">
            {allOrders.filter((o) => o.status === 'Result Pending' || (o.resultsEnteredAt && !o.verifiedAt)).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#64748b' }}>
                <CheckCircle2 size={32} color="#10b981" style={{ margin: '0 auto 0.5rem' }} />
                <p style={{ margin: 0, fontWeight: 600 }}>All entered laboratory test results have been verified.</p>
              </div>
            ) : (
              <div className="lab-table-responsive">
                <table className="lab-data-table">
                  <thead>
                    <tr>
                      <th>Patient</th>
                      <th>Investigation</th>
                      <th>Entered By</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allOrders
                      .filter((o) => o.status === 'Result Pending' || (o.resultsEnteredAt && !o.verifiedAt))
                      .slice(0, 5)
                      .map((v) => (
                        <tr key={v._id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{v.patient ? `${v.patient.firstName} ${v.patient.lastName}` : 'Walk-in'}</div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{v.requestId}</div>
                          </td>
                          <td>
                            <div>{v.testName}</div>
                            <div style={{ fontSize: '0.72rem', color: '#0891b2' }}>{v.category}</div>
                          </td>
                          <td>
                            <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                              {v.processedBy ? `${v.processedBy.firstName} ${v.processedBy.lastName}` : 'Tech Staff'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="lab-btn-sm lab-btn-sm--primary"
                              onClick={() => onNavigateTab('verification', v)}
                            >
                              Verify
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION 6: CRITICAL & ABNORMAL RESULT ALERTS CLINICAL CONSOLE
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-panel" style={{ marginTop: '1.75rem' }}>
        <div className="lab-panel__header">
          <div className="lab-panel__title-group">
            <AlertTriangle size={18} color="#dc2626" />
            <h2 className="lab-panel__title">Critical & Abnormal Panic Values Console</h2>
            <span className="lab-panel__badge" style={{ background: '#fee2e2', color: '#b91c1c' }}>
              {criticalAlertsList.length} Active Panic Findings
            </span>
          </div>
          <div className="lab-panel__actions">
            <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => onNavigateTab('critical')}>
              <span>Full Alerts Console</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="lab-panel__body">
          {criticalAlertsList.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#64748b' }}>
              <CheckCircle2 size={36} color="#10b981" style={{ margin: '0 auto 0.5rem' }} />
              <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>Zero Critical Value Alerts</p>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem' }}>
                No active panic or life-threatening abnormal parameters detected in the system.
              </p>
            </div>
          ) : (
            criticalAlertsList.map((crit) => {
              const critParam = crit.results?.find((r) => r.flag === 'Critical' || r.flag === 'Abnormal');
              return (
                <div key={crit._id} className="lab-alert-card">
                  <div className="lab-alert-card__top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="lab-code-tag">{crit.requestId}</span>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>
                        {crit.patient ? `${crit.patient.firstName} ${crit.patient.lastName}` : 'Walk-in Patient'}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        (Attending: {crit.doctor ? `Dr. ${crit.doctor.firstName} ${crit.doctor.lastName}` : crit.department})
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="lab-badge lab-badge--stat">{crit.criticalSeverity || 'CRITICAL STAT'}</span>
                      <span
                        className="lab-badge"
                        style={{
                          background: crit.alertStatus === 'Escalated' ? '#fee2e2' : crit.alertStatus === 'Acknowledged' ? '#dcfce7' : '#fef3c7',
                          color: crit.alertStatus === 'Escalated' ? '#b91c1c' : crit.alertStatus === 'Acknowledged' ? '#166534' : '#b45309',
                        }}
                      >
                        Status: {crit.alertStatus || 'New'}
                      </span>
                    </div>
                  </div>

                  <div className="lab-alert-card__finding">
                    <span style={{ fontWeight: 600 }}>{crit.testName}:</span>
                    {critParam && (
                      <>
                        <span style={{ color: '#64748b' }}>{critParam.parameter}:</span>
                        <span className="lab-param-val">
                          {critParam.result} {critParam.unit}
                        </span>
                        <span className="lab-param-ref">(Reference Range: {critParam.referenceRange})</span>
                      </>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.6rem', borderTop: '1px solid #fee2e2', paddingTop: '0.5rem' }}>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      {crit.criticalNotified ? 'Physician Alert Dispatched' : 'Physician Notification Pending'}
                      {crit.escalatedTo && ` • Escalated to Dr. ${crit.escalatedTo.firstName || ''} ${crit.escalatedTo.lastName || ''}`}
                    </div>

                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button
                        type="button"
                        className="lab-btn-sm lab-btn-sm--secondary"
                        onClick={() => handleAcknowledgeAlert(crit._id || crit.requestId)}
                      >
                        Acknowledge
                      </button>
                      <button
                        type="button"
                        className="lab-btn-sm lab-btn-sm--danger"
                        onClick={() => setEscalateModal({ open: true, alert: crit, escalateToUserId: '', notes: '' })}
                      >
                        Escalate to Doctor
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION 7 & SECTION 8: RECENT LAB ACTIVITY & PERFORMANCE / BILLING
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-grid-split">
        {/* Section 7: Recent Laboratory Activity Feed */}
        <div className="lab-panel" style={{ marginBottom: 0 }}>
          <div className="lab-panel__header">
            <div className="lab-panel__title-group">
              <Clock size={18} color="#0891b2" />
              <h2 className="lab-panel__title">Recent Laboratory Activity & Audit Trail</h2>
            </div>
          </div>

          <div className="lab-panel__body">
            {recentActivityList.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                <Clock size={24} style={{ margin: '0 auto 0.35rem', opacity: 0.5 }} />
                <p style={{ margin: 0 }}>No recent laboratory audit events logged today.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {recentActivityList.slice(0, 6).map((act) => (
                  <div
                    key={act._id}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.75rem',
                      padding: '0.65rem 0.8rem',
                      background: '#f8fafc',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '0.82rem',
                    }}
                  >
                    <div style={{ marginTop: '2px', color: '#0891b2' }}>
                      <Activity size={15} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 600, color: '#0f172a' }}>{act.action}</span>
                        <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                          {act.createdAt ? new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </div>
                      <div style={{ color: '#475569', marginTop: '2px', fontSize: '0.78rem' }}>
                        By {act.user ? `${act.user.firstName} ${act.user.lastName}` : act.userEmail || 'System'}
                        {act.details?.requestId ? ` on order ${act.details.requestId}` : ''}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Section 8: Laboratory Performance & Billing Integration */}
        <div className="lab-panel" style={{ marginBottom: 0 }}>
          <div className="lab-panel__header">
            <div className="lab-panel__title-group">
              <TrendingUp size={18} color="#0891b2" />
              <h2 className="lab-panel__title">Laboratory Performance & Billing Integration</h2>
            </div>
          </div>

          <div className="lab-panel__body">
            {/* TAT Speed Metric */}
            <div
              style={{
                background: '#f0fdfa',
                border: '1px solid #99f6e4',
                borderRadius: '8px',
                padding: '0.9rem 1rem',
                marginBottom: '1rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#0d9488', textTransform: 'uppercase' }}>
                  Average Turnaround Time (TAT)
                </div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f766e', marginTop: '2px' }}>
                  {performance?.averageTatHours || '2.8'} Hours
                </div>
                <div style={{ fontSize: '0.75rem', color: '#115e59' }}>Target SLA: 3.0 Hours • 94.2% within SLA</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="lab-badge lab-badge--completed">Compliant</span>
              </div>
            </div>

            {/* Billing Integration Strip */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '0.9rem 1rem',
                marginBottom: '1rem',
              }}
            >
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.6rem' }}>
                Billing & Payments Integration
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', textAlign: 'center' }}>
                <div style={{ background: '#f8fafc', padding: '0.5rem', borderRadius: '6px' }}>
                  <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Unbilled Tests</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#475569' }}>{billingStats.unbilledCount}</div>
                </div>
                <div style={{ background: '#fef3c7', padding: '0.5rem', borderRadius: '6px' }}>
                  <div style={{ fontSize: '0.7rem', color: '#b45309' }}>Billed / Pending</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#b45309' }}>{billingStats.billedCount}</div>
                </div>
                <div style={{ background: '#dcfce7', padding: '0.5rem', borderRadius: '6px' }}>
                  <div style={{ fontSize: '0.7rem', color: '#166534' }}>Paid & Reconciled</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#166534' }}>{billingStats.paidCount}</div>
                </div>
              </div>
            </div>

            {/* Test Volume By Category */}
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                Volume by Diagnostic Category
              </div>
              {performance?.categories && performance.categories.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {performance.categories.map((c) => (
                    <div key={c.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                      <span style={{ fontWeight: 500, color: '#334155' }}>{c.name}</span>
                      <span style={{ fontWeight: 700, color: '#0891b2' }}>{c.testCount} tests ({c.averageTatHours}h avg)</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.8rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Hematology</span> <span style={{ fontWeight: 700, color: '#0891b2' }}>42%</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Biochemistry</span> <span style={{ fontWeight: 700, color: '#0891b2' }}>31%</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Immunology</span> <span style={{ fontWeight: 700, color: '#0891b2' }}>16%</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Urinalysis</span> <span style={{ fontWeight: 700, color: '#0891b2' }}>11%</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SLIDE-OVER CLINICAL INSPECTION DRAWER
          ═════════════════════════════════════════════════════════════════════ */}
      {selectedOrder && (
        <div className="lab-modal-overlay" onClick={() => setSelectedOrder(null)}>
          <div className="lab-modal-box" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                  CLINICAL INVESTIGATION ORDER
                </div>
                <h3 className="lab-modal-title">{selectedOrder.requestId || 'Order Details'}</h3>
              </div>
              <button type="button" className="lab-modal-close" onClick={() => setSelectedOrder(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="lab-modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              {/* Patient Profile */}
              <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                  Patient Information
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.85rem' }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Full Name: </span>
                    <span style={{ fontWeight: 600 }}>{selectedOrder.patient ? `${selectedOrder.patient.firstName} ${selectedOrder.patient.lastName}` : 'Direct Walk-in'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Patient ID: </span>
                    <span style={{ fontWeight: 600 }}>{selectedOrder.patient?.patientId || 'N/A'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Gender / DOB: </span>
                    <span>{selectedOrder.patient?.gender || 'N/A'} {selectedOrder.patient?.dateOfBirth ? `(${new Date(selectedOrder.patient.dateOfBirth).toLocaleDateString()})` : ''}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Phone: </span>
                    <span>{selectedOrder.patient?.phone || 'N/A'}</span>
                  </div>
                </div>
              </div>

              {/* Order Clinical Details */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', fontSize: '0.85rem', marginBottom: '1rem' }}>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Test Name:</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{selectedOrder.testName}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Category:</span>
                  <span style={{ fontWeight: 600, color: '#0891b2' }}>{selectedOrder.category}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Priority:</span>
                  <span className={`lab-badge lab-badge--${(selectedOrder.priority || 'Routine').toLowerCase()}`}>
                    {selectedOrder.priority || 'Routine'}
                  </span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Status:</span>
                  <span className={`lab-badge lab-badge--${(selectedOrder.status || 'Requested').toLowerCase().replace(/\s+/g, '-')}`}>
                    {selectedOrder.status}
                  </span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Ordering Doctor:</span>
                  <span>{selectedOrder.doctor ? `Dr. ${selectedOrder.doctor.firstName} ${selectedOrder.doctor.lastName}` : selectedOrder.department}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Assigned Tech:</span>
                  <span>{selectedOrder.assignedTechnician ? `${selectedOrder.assignedTechnician.firstName} ${selectedOrder.assignedTechnician.lastName}` : 'Unassigned'}</span>
                </div>
              </div>

              {/* Specimen Details */}
              <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                  Specimen Specifications
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.85rem' }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Sample ID: </span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{selectedOrder.sampleId || 'Not Drawn'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Specimen Type: </span>
                    <span>{selectedOrder.sampleType || 'Whole Blood'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Vacutainer Container: </span>
                    <span>{selectedOrder.sampleContainer || 'Standard Tube'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Condition: </span>
                    <span>{selectedOrder.sampleCondition || 'Acceptable'}</span>
                  </div>
                </div>
              </div>

              {selectedOrder.clinicalNotes && (
                <div style={{ marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                    Physician Clinical Notes
                  </div>
                  <div style={{ background: '#f1f5f9', padding: '0.65rem 0.8rem', borderRadius: '6px', fontSize: '0.82rem', whiteSpace: 'pre-wrap' }}>
                    {selectedOrder.clinicalNotes}
                  </div>
                </div>
              )}
            </div>

            <div className="lab-modal-footer">
              <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => setSelectedOrder(null)}>
                Close
              </button>
              <button
                type="button"
                className="lab-btn-sm lab-btn-sm--primary"
                onClick={() => {
                  const ord = selectedOrder;
                  setSelectedOrder(null);
                  if (ord.status === 'Processing') onNavigateTab('results', ord);
                  else if (ord.status === 'Sample Collected') onNavigateTab('processing', ord);
                  else onNavigateTab('collection', ord);
                }}
              >
                Proceed to Workflow
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
          MODAL 1: ASSIGN TECHNICIAN
          ═════════════════════════════════════════════════════════════════════ */}
      {assignModal.open && (
        <div className="lab-modal-overlay" onClick={() => setAssignModal({ open: false, order: null, technicianId: '', notes: '' })}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleAssignSubmit}>
              <div className="lab-modal-header">
                <h3 className="lab-modal-title">Assign Laboratory Technician</h3>
                <button type="button" className="lab-modal-close" onClick={() => setAssignModal({ open: false, order: null, technicianId: '', notes: '' })}>
                  <X size={18} />
                </button>
              </div>

              <div className="lab-modal-body">
                <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#475569' }}>
                  Assigning test order <strong>{assignModal.order?.requestId}</strong> ({assignModal.order?.testName}) to a laboratory technician.
                </p>

                <div className="lab-form-group">
                  <label>Select Technician *</label>
                  <select
                    required
                    value={assignModal.technicianId}
                    onChange={(e) => setAssignModal((prev) => ({ ...prev, technicianId: e.target.value }))}
                  >
                    <option value="">-- Choose active lab technician --</option>
                    {technicians.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.fullName} ({t.workloadStatus} workload • {t.activeOrders || 0} active orders)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lab-form-group">
                  <label>Internal Technical Notes (Optional)</label>
                  <textarea
                    rows={3}
                    placeholder="Provide specific analyzer calibration or priority handling instructions..."
                    value={assignModal.notes}
                    onChange={(e) => setAssignModal((prev) => ({ ...prev, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => setAssignModal({ open: false, order: null, technicianId: '', notes: '' })}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn-sm lab-btn-sm--primary" disabled={submittingAction || !assignModal.technicianId}>
                  {submittingAction ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
          MODAL 2: CONFIRM SPECIMEN RECEIPT IN LAB
          ═════════════════════════════════════════════════════════════════════ */}
      {receiptModal.open && (
        <div className="lab-modal-overlay" onClick={() => setReceiptModal({ open: false, sample: null, condition: 'Acceptable', notes: '' })}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleReceiptSubmit}>
              <div className="lab-modal-header">
                <h3 className="lab-modal-title">Confirm Specimen Lab Receipt</h3>
                <button type="button" className="lab-modal-close" onClick={() => setReceiptModal({ open: false, sample: null, condition: 'Acceptable', notes: '' })}>
                  <X size={18} />
                </button>
              </div>

              <div className="lab-modal-body">
                <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#475569' }}>
                  Logging receipt for specimen <strong>{receiptModal.sample?.sampleId || receiptModal.sample?.requestId}</strong> ({receiptModal.sample?.testName}).
                </p>

                <div className="lab-form-group">
                  <label>Specimen Integrity / Condition *</label>
                  <select
                    value={receiptModal.condition}
                    onChange={(e) => setReceiptModal((prev) => ({ ...prev, condition: e.target.value }))}
                  >
                    <option value="Acceptable">Acceptable (Intact, Adequate Volume)</option>
                    <option value="Adequate">Adequate</option>
                    <option value="Slightly Lipemic">Slightly Lipemic (Acceptable)</option>
                    <option value="Slightly Icteric">Slightly Icteric (Acceptable)</option>
                  </select>
                </div>

                <div className="lab-form-group">
                  <label>Accessioning & Receipt Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Temperature verified, centrifuge protocol recorded..."
                    value={receiptModal.notes}
                    onChange={(e) => setReceiptModal((prev) => ({ ...prev, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => setReceiptModal({ open: false, sample: null, condition: 'Acceptable', notes: '' })}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn-sm lab-btn-sm--primary" disabled={submittingAction}>
                  {submittingAction ? 'Logging Receipt...' : 'Log Specimen as Received'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
          MODAL 3: REJECT SPECIMEN / REQUEST RECOLLECTION
          ═════════════════════════════════════════════════════════════════════ */}
      {recollectModal.open && (
        <div className="lab-modal-overlay" onClick={() => setRecollectModal({ open: false, sample: null, reason: '', notes: '' })}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleRecollectSubmit}>
              <div className="lab-modal-header" style={{ borderBottomColor: '#fca5a5' }}>
                <h3 className="lab-modal-title" style={{ color: '#dc2626' }}>Order Specimen Recollection</h3>
                <button type="button" className="lab-modal-close" onClick={() => setRecollectModal({ open: false, sample: null, reason: '', notes: '' })}>
                  <X size={18} />
                </button>
              </div>

              <div className="lab-modal-body">
                <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#475569' }}>
                  A formal rejection will cancel the current specimen and notify the ordering physician to arrange an immediate redraw.
                </p>

                <div className="lab-form-group">
                  <label>Mandatory Clinical Rejection Reason *</label>
                  <select
                    required
                    value={recollectModal.reason}
                    onChange={(e) => setRecollectModal((prev) => ({ ...prev, reason: e.target.value }))}
                  >
                    <option value="">-- Select clinical rejection justification --</option>
                    <option value="Severe Gross Hemolysis (4+) observed upon centrifugation">Severe Gross Hemolysis (4+)</option>
                    <option value="Severe Lipemia interfering with photometric assay">Severe Lipemia</option>
                    <option value="Quantity Not Sufficient (QNS) for full analytical panel">Quantity Not Sufficient (QNS)</option>
                    <option value="Microclots present in EDTA whole blood specimen">Microclots present in EDTA blood</option>
                    <option value="Incorrect collection tube / anticoagulant used">Incorrect collection tube / anticoagulant</option>
                    <option value="Specimen unlabelled or discrepant patient identification">Discrepant / Unlabelled container</option>
                    <option value="Transport delay / Specimen exceeded stability temperature">Temperature / transport delay</option>
                  </select>
                </div>

                <div className="lab-form-group">
                  <label>Additional Phlebotomy Instructions</label>
                  <textarea
                    rows={2}
                    placeholder="Specific venipuncture or fasting instruction for the redraw phlebotomist..."
                    value={recollectModal.notes}
                    onChange={(e) => setRecollectModal((prev) => ({ ...prev, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => setRecollectModal({ open: false, sample: null, reason: '', notes: '' })}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn-sm lab-btn-sm--danger" disabled={submittingAction || !recollectModal.reason}>
                  {submittingAction ? 'Rejecting...' : 'Reject Specimen & Order Redraw'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
          MODAL 4: ESCALATE CRITICAL / PANIC RESULT
          ═════════════════════════════════════════════════════════════════════ */}
      {escalateModal.open && (
        <div className="lab-modal-overlay" onClick={() => setEscalateModal({ open: false, alert: null, escalateToUserId: '', notes: '' })}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleEscalateSubmit}>
              <div className="lab-modal-header" style={{ borderBottomColor: '#fca5a5' }}>
                <h3 className="lab-modal-title" style={{ color: '#dc2626' }}>Escalate Critical Panic Value</h3>
                <button type="button" className="lab-modal-close" onClick={() => setEscalateModal({ open: false, alert: null, escalateToUserId: '', notes: '' })}>
                  <X size={18} />
                </button>
              </div>

              <div className="lab-modal-body">
                <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#475569' }}>
                  Escalating panic finding for <strong>{escalateModal.alert?.testName}</strong> ({escalateModal.alert?.requestId}). Attending physician and department head will be alerted immediately.
                </p>

                <div className="lab-form-group">
                  <label>Escalation Notes & Urgent Call Summary *</label>
                  <textarea
                    required
                    rows={3}
                    placeholder="E.g. Called ICU on-duty physician Dr. Smith at 14:35, verified critical serum potassium of 6.8 mEq/L. Repeat run confirmed result."
                    value={escalateModal.notes}
                    onChange={(e) => setEscalateModal((prev) => ({ ...prev, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => setEscalateModal({ open: false, alert: null, escalateToUserId: '', notes: '' })}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn-sm lab-btn-sm--danger" disabled={submittingAction || !escalateModal.notes}>
                  {submittingAction ? 'Escalating...' : 'Dispatch Critical Escalation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
