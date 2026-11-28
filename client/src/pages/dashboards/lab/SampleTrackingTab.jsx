/**
 * Laboratory Diagnostics — Sample Tracking Workstation Tab
 * 
 * Production-ready biological specimen chain-of-custody tracking:
 * - 8 Live Database Summary KPIs
 * - Multi-criteria search, filtering & server-side pagination
 * - Complete 10-stage lifecycle audit tracking
 * - Detailed specimen dossier & chronological timeline drawer
 * - Phlebotomy collection, courier handover, lab accessioning receipt,
 *   pre-analytical quality verification (accept/reject), and technician assignment workflows.
 * - Barcode label generation & printable tube sticker modal.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Barcode,
  Search,
  RefreshCw,
  Plus,
  Eye,
  CheckCircle2,
  AlertTriangle,
  X,
  ChevronRight,
  Clock,
  User,
  Users,
  MapPin,
  Send,
  PackageCheck,
  ShieldCheck,
  XCircle,
  Printer,
  Layers,
  FlaskConical,
  CheckCircle,
  FileText,
  AlertCircle,
  ArrowUpDown,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './SampleTrackingTab.css';

export default function SampleTrackingTab({ user: _user, onNavigateTab }) {
  // Main Specimen Data & Summary
  const [samples, setSamples] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pendingCollection: 0,
    collected: 0,
    received: 0,
    processing: 0,
    accepted: 0,
    rejected: 0,
    completed: 0,
    recollection: 0,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Pagination & Filtering
  const [stageFilter, setStageFilter] = useState('ALL'); // 'ALL' | 'pending_collection' | 'collected' | 'handed_over' | 'received' | 'processing' | 'accepted' | 'rejected' | 'recollection' | 'completed'
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [specimenTypeFilter, setSpecimenTypeFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [technicianFilter, setTechnicianFilter] = useState('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Auxiliary Directories
  const [techniciansList, setTechniciansList] = useState([]);

  // Drawer & Modals State
  const [selectedSample, setSelectedSample] = useState(null);
  const [collectionModalOpen, setCollectionModalOpen] = useState(false);
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [activeModalSample, setActiveModalSample] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Modal Form States
  const [collectionData, setCollectionData] = useState({
    sampleType: 'Blood (Whole)',
    sampleContainer: 'EDTA Vacutainer (Lavender)',
    sampleCondition: 'Acceptable',
    sampleQuantity: '1 tube (3.5 mL)',
    location: 'Main Phlebotomy Lab',
    collectionNotes: '',
  });

  const [handoverData, setHandoverData] = useState({
    location: 'In Transit to Central Laboratory',
    carrierNotes: 'Cold-chain monitored transport carrier',
  });

  const [receiptData, setReceiptData] = useState({
    condition: 'Acceptable',
    notes: '',
  });

  const [verifyData, setVerifyData] = useState({
    action: 'accept',
    condition: 'Acceptable',
    reason: '',
    notes: '',
    orderRecollection: true,
  });

  const [assignData, setAssignData] = useState({
    technicianId: '',
    notes: '',
  });

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Load Technicians Directory
  useEffect(() => {
    labService.getTechnicians()
      .then((res) => {
        if (res && res.data) {
          setTechniciansList(res.data);
        }
      })
      .catch((err) => {
        console.error('Failed to load technicians directory:', err);
      });
  }, []);

  // Fetch Samples with Server-Side Filters & Real Summary Counts
  const fetchSamples = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        limit,
        sortBy,
        sortOrder,
        stage: stageFilter !== 'ALL' ? stageFilter : undefined,
        search: debouncedSearch.trim() || undefined,
        specimenType: specimenTypeFilter !== 'ALL' ? specimenTypeFilter : undefined,
        priority: priorityFilter !== 'ALL' ? priorityFilter : undefined,
        technicianId: technicianFilter !== 'ALL' ? technicianFilter : undefined,
        dateRange: dateRangeFilter !== 'ALL' ? dateRangeFilter : undefined,
      };

      const res = await labService.getSamples(params);
      if (res && res.success) {
        setSamples(res.data || []);
        if (res.summary) {
          setSummary(res.summary);
        }
        setTotalPages(res.totalPages || 1);
        setTotalCount(res.total || (res.data ? res.data.length : 0));

        // If drawer is open, keep selected sample refreshed
        if (selectedSample) {
          const fresh = (res.data || []).find((s) => s._id === selectedSample._id);
          if (fresh) setSelectedSample(fresh);
        }
      }
    } catch (err) {
      console.error('Failed to query specimen tracking:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Unable to retrieve biological specimens from tracking ledger.',
      });
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    sortBy,
    sortOrder,
    stageFilter,
    debouncedSearch,
    specimenTypeFilter,
    priorityFilter,
    technicianFilter,
    dateRangeFilter,
    selectedSample,
  ]);

  useEffect(() => {
    fetchSamples();
  }, [fetchSamples]);

  // Open Drawer and refresh single record details
  const handleOpenDrawer = async (sample) => {
    setSelectedSample(sample);
    try {
      const res = await labService.getSampleById(sample._id);
      if (res && res.data) {
        setSelectedSample(res.data);
      }
    } catch (err) {
      console.warn('Could not refresh single sample dossier:', err);
    }
  };

  // ─── WORKFLOW ACTION HANDLERS ──────────────────────────────────────

  // 1. Record Collection Submit
  const handleCollectionSubmit = async (e) => {
    e.preventDefault();
    if (!activeModalSample) return;
    setActionLoading(true);
    try {
      const res = await labService.collectSample({
        requestId: activeModalSample._id,
        ...collectionData,
      });
      setFeedback({
        type: 'success',
        message: `Specimen ${res.data?.sampleId || activeModalSample.requestId} successfully collected and logged.`,
      });
      setCollectionModalOpen(false);
      setActiveModalSample(res.data || activeModalSample);
      setLabelModalOpen(true);
      fetchSamples();
    } catch (err) {
      console.error('Collection failed:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to record specimen collection.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 2. Handover / Courier Dispatch Submit
  const handleHandoverSubmit = async (e) => {
    e.preventDefault();
    if (!activeModalSample) return;
    setActionLoading(true);
    try {
      await labService.handoverSample(activeModalSample._id, handoverData);
      setFeedback({
        type: 'success',
        message: `Specimen ${activeModalSample.sampleId || activeModalSample.requestId} logged as Dispatched / Handed Over.`,
      });
      setHandoverModalOpen(false);
      fetchSamples();
    } catch (err) {
      console.error('Handover failed:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to log specimen handover.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Central Lab Receipt Submit
  const handleReceiptSubmit = async (e) => {
    e.preventDefault();
    if (!activeModalSample) return;
    setActionLoading(true);
    try {
      await labService.confirmSampleReceipt(activeModalSample._id, receiptData);
      setFeedback({
        type: 'success',
        message: `Specimen ${activeModalSample.sampleId || activeModalSample.requestId} accessioned at Central Lab.`,
      });
      setReceiptModalOpen(false);
      fetchSamples();
    } catch (err) {
      console.error('Receipt failed:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to confirm laboratory specimen receipt.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 4. Pre-Analytical Quality Verification (Accept / Reject) Submit
  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    if (!activeModalSample) return;
    if (verifyData.action === 'reject' && !verifyData.reason.trim()) {
      setFeedback({
        type: 'error',
        message: 'A clinical rejection reason is mandatory to reject a biological specimen.',
      });
      return;
    }

    setActionLoading(true);
    try {
      await labService.verifySample(activeModalSample._id, verifyData);
      setFeedback({
        type: 'success',
        message: verifyData.action === 'accept'
          ? `Specimen ${activeModalSample.sampleId || activeModalSample.requestId} accepted for analytical processing.`
          : `Specimen ${activeModalSample.sampleId || activeModalSample.requestId} rejected: "${verifyData.reason.trim()}".`,
      });
      setVerifyModalOpen(false);
      fetchSamples();
    } catch (err) {
      console.error('Verification failed:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to complete pre-analytical quality verification.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 5. Assign Technician Submit
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!activeModalSample || !assignData.technicianId) return;
    setActionLoading(true);
    try {
      await labService.assignTechnician(activeModalSample._id, assignData);
      const assignedTech = techniciansList.find((t) => t._id === assignData.technicianId);
      setFeedback({
        type: 'success',
        message: `Specimen assigned to ${assignedTech ? `${assignedTech.firstName} ${assignedTech.lastName}` : 'Technician'}.`,
      });
      setAssignModalOpen(false);
      fetchSamples();
    } catch (err) {
      console.error('Technician assignment failed:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to assign technician.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSortToggle = (field) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  // Helper for Status Badge Class
  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Pending':
      case 'Sample Pending':
      case 'Ordered':
        return 'sample-status-pill--pending';
      case 'Sample Collected':
        return 'sample-status-pill--collected';
      case 'Sample Handed Over':
        return 'sample-status-pill--transit';
      case 'Received':
        return 'sample-status-pill--received';
      case 'Processing':
      case 'Result Pending':
        return 'sample-status-pill--processing';
      case 'Accepted':
      case 'Verified':
      case 'Completed':
        return 'sample-status-pill--completed';
      case 'Rejected':
        return 'sample-status-pill--rejected';
      case 'Recollection Required':
        return 'sample-status-pill--recollection';
      default:
        return 'sample-status-pill--pending';
    }
  };

  // Helper for Priority Badge
  const getPriorityBadgeClass = (priority) => {
    switch (priority) {
      case 'STAT':
        return 'sample-priority-badge--stat';
      case 'Urgent':
        return 'sample-priority-badge--urgent';
      default:
        return 'sample-priority-badge--routine';
    }
  };

  return (
    <div className="sample-tracking-page">
      {/* ── Breadcrumb Navigation ── */}
      <div className="sample-tracking-breadcrumb">
        <button
          type="button"
          onClick={() => onNavigateTab && onNavigateTab('dashboard')}
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#64748b' }}
        >
          Laboratory Diagnostics
        </button>
        <ChevronRight size={13} />
        <span className="sample-tracking-breadcrumb__active">Sample Tracking</span>
      </div>

      {/* ── Page Header ── */}
      <div className="sample-tracking-header">
        <div>
          <h1 className="sample-tracking-title">Sample Tracking</h1>
          <p className="sample-tracking-subtitle">
            End-to-end biological specimen chain-of-custody tracking from phlebotomy collection to validated diagnostic release.
          </p>
        </div>
        <div className="sample-tracking-actions">
          <button
            type="button"
            className="sample-btn sample-btn--primary"
            onClick={() => onNavigateTab ? onNavigateTab('collection') : null}
          >
            <Plus size={15} />
            <span>Specimen Collection Queue</span>
          </button>
        </div>
      </div>

      {/* ── Feedback Alert ── */}
      {feedback && (
        <div className={`sample-tracking-alert sample-tracking-alert--${feedback.type}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            {feedback.type === 'success' ? (
              <CheckCircle size={18} />
            ) : feedback.type === 'error' ? (
              <AlertCircle size={18} />
            ) : (
              <AlertTriangle size={18} />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            className="sample-tracking-alert__close"
            onClick={() => setFeedback(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* ── Section 2: Live Summary KPI Cards Dashboard ── */}
      <div className="sample-tracking-kpis">
        {/* Card 1: Total */}
        <div
          className={`sample-tracking-kpi-card ${stageFilter === 'ALL' ? 'sample-tracking-kpi-card--active' : ''}`}
          onClick={() => { setStageFilter('ALL'); setPage(1); }}
        >
          <div className="sample-tracking-kpi-card__top">
            <span className="sample-tracking-kpi-card__label">Total Samples</span>
            <div className="sample-tracking-kpi-card__icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <Layers size={16} />
            </div>
          </div>
          <div className="sample-tracking-kpi-card__count">{summary.total}</div>
          <div className="sample-tracking-kpi-card__sub">All registered specimens</div>
        </div>

        {/* Card 2: Pending Collection */}
        <div
          className={`sample-tracking-kpi-card ${stageFilter === 'pending_collection' ? 'sample-tracking-kpi-card--active' : ''}`}
          onClick={() => { setStageFilter('pending_collection'); setPage(1); }}
        >
          <div className="sample-tracking-kpi-card__top">
            <span className="sample-tracking-kpi-card__label">Pending Draw</span>
            <div className="sample-tracking-kpi-card__icon" style={{ background: '#fef3c7', color: '#d97706' }}>
              <Clock size={16} />
            </div>
          </div>
          <div className="sample-tracking-kpi-card__count">{summary.pendingCollection}</div>
          <div className="sample-tracking-kpi-card__sub">Awaiting phlebotomy</div>
        </div>

        {/* Card 3: Collected */}
        <div
          className={`sample-tracking-kpi-card ${stageFilter === 'collected' ? 'sample-tracking-kpi-card--active' : ''}`}
          onClick={() => { setStageFilter('collected'); setPage(1); }}
        >
          <div className="sample-tracking-kpi-card__top">
            <span className="sample-tracking-kpi-card__label">Collected</span>
            <div className="sample-tracking-kpi-card__icon" style={{ background: '#e0f2fe', color: '#0369a1' }}>
              <FlaskConical size={16} />
            </div>
          </div>
          <div className="sample-tracking-kpi-card__count">{summary.collected}</div>
          <div className="sample-tracking-kpi-card__sub">Packaged / in transit</div>
        </div>

        {/* Card 4: Received in Lab */}
        <div
          className={`sample-tracking-kpi-card ${stageFilter === 'received' ? 'sample-tracking-kpi-card--active' : ''}`}
          onClick={() => { setStageFilter('received'); setPage(1); }}
        >
          <div className="sample-tracking-kpi-card__top">
            <span className="sample-tracking-kpi-card__label">Received in Lab</span>
            <div className="sample-tracking-kpi-card__icon" style={{ background: '#f0fdf4', color: '#16a34a' }}>
              <PackageCheck size={16} />
            </div>
          </div>
          <div className="sample-tracking-kpi-card__count">{summary.received}</div>
          <div className="sample-tracking-kpi-card__sub">Accessioned at desk</div>
        </div>

        {/* Card 5: In Processing */}
        <div
          className={`sample-tracking-kpi-card ${stageFilter === 'processing' ? 'sample-tracking-kpi-card--active' : ''}`}
          onClick={() => { setStageFilter('processing'); setPage(1); }}
        >
          <div className="sample-tracking-kpi-card__top">
            <span className="sample-tracking-kpi-card__label">In Processing</span>
            <div className="sample-tracking-kpi-card__icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
              <Activity size={16} />
            </div>
          </div>
          <div className="sample-tracking-kpi-card__count">{summary.processing}</div>
          <div className="sample-tracking-kpi-card__sub">Active analyzer assay</div>
        </div>

        {/* Card 6: Accepted */}
        <div
          className={`sample-tracking-kpi-card ${stageFilter === 'accepted' ? 'sample-tracking-kpi-card--active' : ''}`}
          onClick={() => { setStageFilter('accepted'); setPage(1); }}
        >
          <div className="sample-tracking-kpi-card__top">
            <span className="sample-tracking-kpi-card__label">Accepted</span>
            <div className="sample-tracking-kpi-card__icon" style={{ background: '#ecfdf5', color: '#059669' }}>
              <ShieldCheck size={16} />
            </div>
          </div>
          <div className="sample-tracking-kpi-card__count">{summary.accepted}</div>
          <div className="sample-tracking-kpi-card__sub">Passed quality criteria</div>
        </div>

        {/* Card 7: Rejected */}
        <div
          className={`sample-tracking-kpi-card ${stageFilter === 'rejected' ? 'sample-tracking-kpi-card--active' : ''}`}
          onClick={() => { setStageFilter('rejected'); setPage(1); }}
        >
          <div className="sample-tracking-kpi-card__top">
            <span className="sample-tracking-kpi-card__label">Rejected</span>
            <div className="sample-tracking-kpi-card__icon" style={{ background: '#fef2f2', color: '#dc2626' }}>
              <XCircle size={16} />
            </div>
          </div>
          <div className="sample-tracking-kpi-card__count">{summary.rejected}</div>
          <div className="sample-tracking-kpi-card__sub">Specimen failed criteria</div>
        </div>

        {/* Card 8: Completed */}
        <div
          className={`sample-tracking-kpi-card ${stageFilter === 'completed' ? 'sample-tracking-kpi-card--active' : ''}`}
          onClick={() => { setStageFilter('completed'); setPage(1); }}
        >
          <div className="sample-tracking-kpi-card__top">
            <span className="sample-tracking-kpi-card__label">Completed</span>
            <div className="sample-tracking-kpi-card__icon" style={{ background: '#ecfdf5', color: '#10b981' }}>
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="sample-tracking-kpi-card__count">{summary.completed}</div>
          <div className="sample-tracking-kpi-card__sub">Verified diagnostic report</div>
        </div>
      </div>

      {/* ── Section 3: Stage Filter Pills & Search Filters ── */}
      <div className="sample-tracking-filter-card">
        {/* Stage Filter Pills */}
        <div className="sample-tracking-stage-pills">
          {[
            { id: 'ALL', label: 'All Specimens', count: summary.total },
            { id: 'pending_collection', label: 'Pending Draw', count: summary.pendingCollection },
            { id: 'collected', label: 'Collected', count: summary.collected },
            { id: 'received', label: 'Received in Lab', count: summary.received },
            { id: 'processing', label: 'In Processing', count: summary.processing },
            { id: 'accepted', label: 'Accepted', count: summary.accepted },
            { id: 'rejected', label: 'Rejected', count: summary.rejected },
            { id: 'recollection', label: 'Recollection Required', count: summary.recollection },
            { id: 'completed', label: 'Completed', count: summary.completed },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`sample-tracking-stage-pill ${stageFilter === tab.id ? 'sample-tracking-stage-pill--active' : ''}`}
              onClick={() => {
                setStageFilter(tab.id);
                setPage(1);
              }}
            >
              <span>{tab.label}</span>
              <span className="sample-tracking-stage-pill__badge">{tab.count}</span>
            </button>
          ))}
        </div>

        {/* Controls Row */}
        <div className="sample-tracking-controls-row">
          {/* Multi-Field Search */}
          <div className="sample-tracking-search-box">
            <Search size={16} className="sample-tracking-search-icon" />
            <input
              type="text"
              className="sample-tracking-search-input"
              placeholder="Search by Sample ID, Barcode, Request ID, or Patient..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Specimen Type Dropdown */}
          <select
            className="sample-tracking-select"
            value={specimenTypeFilter}
            onChange={(e) => {
              setSpecimenTypeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Specimen Types</option>
            <option value="Blood (Whole)">Whole Blood</option>
            <option value="Serum">Serum</option>
            <option value="Plasma">Plasma</option>
            <option value="Urine">Urine</option>
            <option value="Sputum">Sputum</option>
            <option value="CSF">CSF</option>
            <option value="Stool">Stool</option>
            <option value="Swab">Swab</option>
            <option value="Biopsy">Biopsy Tissue</option>
          </select>

          {/* Assigned Technician Dropdown */}
          <select
            className="sample-tracking-select"
            value={technicianFilter}
            onChange={(e) => {
              setTechnicianFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Technicians</option>
            <option value="unassigned">Unassigned Only</option>
            {techniciansList.map((t) => (
              <option key={t._id} value={t._id}>
                {t.firstName} {t.lastName} ({t.activeOrders || 0} active)
              </option>
            ))}
          </select>

          {/* Priority Dropdown */}
          <select
            className="sample-tracking-select"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Priorities</option>
            <option value="Routine">Routine</option>
            <option value="Urgent">Urgent</option>
            <option value="STAT">STAT / Panic</option>
          </select>

          {/* Date Range Dropdown */}
          <select
            className="sample-tracking-select"
            value={dateRangeFilter}
            onChange={(e) => {
              setDateRangeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Time</option>
            <option value="today">Today</option>
            <option value="week">Past 7 Days</option>
            <option value="month">Past 30 Days</option>
          </select>
        </div>
      </div>

      {/* ── Section 4: Worklist Data Table ── */}
      <div className="sample-tracking-card">
        <div className="sample-tracking-table-wrap">
          {loading ? (
            <div className="sample-tracking-loading">
              <div className="sample-tracking-spinner" />
              <span>Querying specimen tracking ledger & chain-of-custody...</span>
            </div>
          ) : samples.length === 0 ? (
            <div className="sample-tracking-empty">
              <div className="sample-tracking-empty__icon">
                <Barcode size={26} />
              </div>
              <h3 className="sample-tracking-empty__title">No Biological Specimens Found</h3>
              <p className="sample-tracking-empty__desc">
                {debouncedSearch || stageFilter !== 'ALL' || specimenTypeFilter !== 'ALL'
                  ? 'No specimen records matched the active filter criteria. Try clearing search or selecting a different stage tab.'
                  : 'No biological specimens are currently registered in the laboratory tracking system.'}
              </p>
            </div>
          ) : (
            <table className="sample-tracking-table">
              <thead>
                <tr>
                  <th onClick={() => handleSortToggle('sampleId')} style={{ cursor: 'pointer' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>Sample ID / Barcode</span>
                      <ArrowUpDown size={12} color="#94a3b8" />
                    </div>
                  </th>
                  <th>Patient Details</th>
                  <th>Request ID</th>
                  <th>Test Name & Dept</th>
                  <th>Specimen & Container</th>
                  <th onClick={() => handleSortToggle('sampleCollectedAt')} style={{ cursor: 'pointer' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>Collection Details</span>
                      <ArrowUpDown size={12} color="#94a3b8" />
                    </div>
                  </th>
                  <th>Current Location</th>
                  <th onClick={() => handleSortToggle('priority')} style={{ cursor: 'pointer' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>Priority</span>
                      <ArrowUpDown size={12} color="#94a3b8" />
                    </div>
                  </th>
                  <th onClick={() => handleSortToggle('status')} style={{ cursor: 'pointer' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>Status</span>
                      <ArrowUpDown size={12} color="#94a3b8" />
                    </div>
                  </th>
                  <th>Assigned Technician</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {samples.map((s) => {
                  const patientName = s.patient
                    ? `${s.patient.firstName || ''} ${s.patient.lastName || ''}`.trim() || 'Walk-in Patient'
                    : 'Walk-in Patient';
                  const collectorName = s.collectedBy
                    ? `${s.collectedBy.firstName || ''} ${s.collectedBy.lastName || ''}`.trim()
                    : 'Pending';
                  const techName = s.assignedTechnician
                    ? `${s.assignedTechnician.firstName || ''} ${s.assignedTechnician.lastName || ''}`.trim()
                    : 'Unassigned';

                  return (
                    <tr key={s._id}>
                      {/* 1. Sample ID */}
                      <td>
                        <span className="sample-barcode-chip">
                          <Barcode size={13} />
                          <span>{s.sampleId || 'PENDING-ID'}</span>
                        </span>
                      </td>

                      {/* 2. Patient Details */}
                      <td>
                        <div className="sample-patient-cell">
                          <span className="sample-patient-name">{patientName}</span>
                          <span className="sample-patient-meta">
                            {s.patient?.gender ? `${s.patient.gender} • ` : ''}
                            <span className="sample-patient-mrn">
                              {s.patient?.patientId || 'MRN-NEW'}
                            </span>
                          </span>
                        </div>
                      </td>

                      {/* 3. Request ID */}
                      <td>
                        <span className="sample-request-chip">{s.requestId}</span>
                      </td>

                      {/* 4. Test & Department */}
                      <td>
                        <span className="sample-test-name">{s.testName}</span>
                        <span className="sample-test-sub">{s.department || s.category}</span>
                      </td>

                      {/* 5. Specimen & Container */}
                      <td>
                        <span style={{ fontWeight: 600 }}>{s.sampleType || 'Whole Blood'}</span>
                        <span className="sample-test-sub" style={{ display: 'block' }}>
                          {s.sampleContainer || 'Standard Container'} • {s.sampleQuantity || '3.5 mL'}
                        </span>
                      </td>

                      {/* 6. Collection Details */}
                      <td>
                        {s.sampleCollectedAt ? (
                          <>
                            <span style={{ fontWeight: 600 }}>
                              {new Date(s.sampleCollectedAt).toLocaleDateString([], {
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                            <span className="sample-test-sub" style={{ display: 'block' }}>
                              {new Date(s.sampleCollectedAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })} • {collectorName}
                            </span>
                          </>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.75rem', fontStyle: 'italic' }}>
                            Awaiting Draw
                          </span>
                        )}
                      </td>

                      {/* 7. Current Location */}
                      <td>
                        <span className="sample-location-cell">
                          <MapPin size={12} color="#0891b2" />
                          <span>{s.currentLocation || 'Phlebotomy Desk'}</span>
                        </span>
                      </td>

                      {/* 8. Priority */}
                      <td>
                        <span className={`sample-priority-badge ${getPriorityBadgeClass(s.priority)}`}>
                          {s.priority || 'Routine'}
                        </span>
                      </td>

                      {/* 9. Status */}
                      <td>
                        <span className={`sample-status-pill ${getStatusBadgeClass(s.status)}`}>
                          <span className="sample-status-pill__dot" />
                          <span>{s.status}</span>
                        </span>
                      </td>

                      {/* 10. Assigned Technician */}
                      <td>
                        {s.assignedTechnician ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, color: '#0f172a' }}>
                            <User size={13} color="#0891b2" />
                            <span>{techName}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="sample-btn sample-btn--xs sample-btn--secondary"
                            onClick={() => {
                              setActiveModalSample(s);
                              setAssignData({ technicianId: '', notes: '' });
                              setAssignModalOpen(true);
                            }}
                          >
                            <Users size={12} />
                            <span>Assign Tech</span>
                          </button>
                        )}
                      </td>

                      {/* 11. Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div className="sample-actions-cell" style={{ justifyContent: 'flex-end' }}>
                          {/* Dossier & Timeline Button */}
                          <button
                            type="button"
                            className="sample-btn sample-btn--xs sample-btn--secondary"
                            onClick={() => handleOpenDrawer(s)}
                            title="View full audit trail & specimen dossier"
                          >
                            <Eye size={13} />
                            <span>Timeline</span>
                          </button>

                          {/* Print Barcode Label */}
                          <button
                            type="button"
                            className="sample-btn sample-btn--xs sample-btn--secondary sample-btn--icon"
                            onClick={() => {
                              setActiveModalSample(s);
                              setLabelModalOpen(true);
                            }}
                            title="Print barcode specimen label"
                          >
                            <Printer size={13} />
                          </button>

                          {/* Contextual Next-Action Button */}
                          {['Pending', 'Sample Pending', 'Ordered'].includes(s.status) && (
                            <button
                              type="button"
                              className="sample-btn sample-btn--xs sample-btn--primary"
                              onClick={() => {
                                setActiveModalSample(s);
                                setCollectionData({
                                  sampleType: s.sampleType || 'Blood (Whole)',
                                  sampleContainer: s.sampleContainer || 'EDTA Vacutainer (Lavender)',
                                  sampleCondition: 'Acceptable',
                                  sampleQuantity: s.sampleQuantity || '1 tube (3.5 mL)',
                                  location: 'Main Phlebotomy Lab',
                                  collectionNotes: '',
                                });
                                setCollectionModalOpen(true);
                              }}
                            >
                              <FlaskConical size={12} />
                              <span>Collect</span>
                            </button>
                          )}

                          {s.status === 'Sample Collected' && (
                            <button
                              type="button"
                              className="sample-btn sample-btn--xs sample-btn--secondary"
                              onClick={() => {
                                setActiveModalSample(s);
                                setHandoverData({
                                  location: 'In Transit to Central Laboratory',
                                  carrierNotes: 'Cold-chain monitored transport carrier',
                                });
                                setHandoverModalOpen(true);
                              }}
                              title="Handover / Dispatch specimen to central lab"
                            >
                              <Send size={12} />
                              <span>Handover</span>
                            </button>
                          )}

                          {['Sample Collected', 'Sample Handed Over'].includes(s.status) && (
                            <button
                              type="button"
                              className="sample-btn sample-btn--xs sample-btn--primary"
                              onClick={() => {
                                setActiveModalSample(s);
                                setReceiptData({ condition: 'Acceptable', notes: '' });
                                setReceiptModalOpen(true);
                              }}
                              title="Accession specimen at central lab desk"
                            >
                              <PackageCheck size={12} />
                              <span>Receive</span>
                            </button>
                          )}

                          {s.status === 'Received' && (
                            <button
                              type="button"
                              className="sample-btn sample-btn--xs sample-btn--success"
                              onClick={() => {
                                setActiveModalSample(s);
                                setVerifyData({
                                  action: 'accept',
                                  condition: 'Acceptable',
                                  reason: '',
                                  notes: '',
                                  orderRecollection: true,
                                });
                                setVerifyModalOpen(true);
                              }}
                              title="Verify pre-analytical quality and accept or reject"
                            >
                              <ShieldCheck size={12} />
                              <span>Verify / Accept</span>
                            </button>
                          )}

                          {['Accepted', 'Received'].includes(s.status) && (
                            <button
                              type="button"
                              className="sample-btn sample-btn--xs sample-btn--primary"
                              onClick={() => onNavigateTab ? onNavigateTab('processing', s) : null}
                              title="Advance specimen to analytical workstation"
                            >
                              <Activity size={12} />
                              <span>Process</span>
                            </button>
                          )}

                          {s.status === 'Processing' && (
                            <button
                              type="button"
                              className="sample-btn sample-btn--xs sample-btn--primary"
                              onClick={() => onNavigateTab ? onNavigateTab('results', s) : null}
                              title="Move to Results Entry"
                            >
                              <FileText size={12} />
                              <span>Results</span>
                            </button>
                          )}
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
        <div className="sample-tracking-pagination">
          <div>
            Showing <strong>{samples.length}</strong> of <strong>{totalCount}</strong> biological specimens
          </div>
          <div className="sample-tracking-pagination__controls">
            <span style={{ marginRight: '0.5rem' }}>Rows per page:</span>
            <select
              className="sample-tracking-select"
              style={{ padding: '0.35rem 1.6rem 0.35rem 0.6rem', fontSize: '0.8rem' }}
              value={limit}
              onChange={(e) => {
                setLimit(parseInt(e.target.value, 10));
                setPage(1);
              }}
            >
              <option value="10">10</option>
              <option value="25">25</option>
              <option value="50">50</option>
            </select>

            <button
              type="button"
              className="sample-btn sample-btn--xs sample-btn--secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span style={{ padding: '0 0.5rem', fontWeight: 600 }}>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="sample-btn sample-btn--xs sample-btn--secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ── Slide-Over Drawer: Specimen Dossier & Chain-of-Custody Timeline ── */}
      {selectedSample && (
        <div className="sample-drawer-overlay" onClick={() => setSelectedSample(null)}>
          <div className="sample-drawer" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="sample-drawer__header">
              <div>
                <div className="sample-drawer__badge">
                  <Activity size={13} />
                  <span>SPECIMEN CHAIN OF CUSTODY & AUDIT DOSSIER</span>
                </div>
                <h2 className="sample-drawer__title">
                  <span>{selectedSample.sampleId || selectedSample.requestId}</span>
                  <span className={`sample-status-pill ${getStatusBadgeClass(selectedSample.status)}`}>
                    <span className="sample-status-pill__dot" />
                    <span>{selectedSample.status}</span>
                  </span>
                </h2>
              </div>
              <button
                type="button"
                className="sample-drawer__close"
                onClick={() => setSelectedSample(null)}
              >
                <X size={20} />
              </button>
            </div>

            {/* Body */}
            <div className="sample-drawer__body">
              {/* Patient Information Card */}
              <div className="sample-drawer-card">
                <h4 className="sample-drawer-card__title">
                  <User size={14} color="#0891b2" />
                  <span>Patient Demographics</span>
                </h4>
                <div className="sample-grid-2col">
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Full Name</span>
                    <span className="sample-grid-value">
                      {selectedSample.patient ? `${selectedSample.patient.firstName || ''} ${selectedSample.patient.lastName || ''}`.trim() : 'Walk-in'}
                    </span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Patient ID / MRN</span>
                    <span className="sample-grid-value">
                      {selectedSample.patient?.patientId || 'MRN-NEW'}
                    </span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Gender & Age</span>
                    <span className="sample-grid-value">
                      {selectedSample.patient?.gender || 'Unknown'} •{' '}
                      {selectedSample.patient?.dateOfBirth
                        ? `${new Date().getFullYear() - new Date(selectedSample.patient.dateOfBirth).getFullYear()} yrs`
                        : 'Age unrecorded'}
                    </span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Contact Phone</span>
                    <span className="sample-grid-value">
                      {selectedSample.patient?.phone || 'No phone recorded'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Lab Request & Clinical Details Card */}
              <div className="sample-drawer-card">
                <h4 className="sample-drawer-card__title">
                  <FileText size={14} color="#0891b2" />
                  <span>Lab Request Specifications</span>
                </h4>
                <div className="sample-grid-2col">
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Lab Request ID</span>
                    <span className="sample-grid-value">{selectedSample.requestId}</span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Test Ordered</span>
                    <span className="sample-grid-value">{selectedSample.testName}</span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Department</span>
                    <span className="sample-grid-value">{selectedSample.department || selectedSample.category}</span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Priority Level</span>
                    <span className={`sample-priority-badge ${getPriorityBadgeClass(selectedSample.priority)}`}>
                      {selectedSample.priority || 'Routine'}
                    </span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Ordering Clinician</span>
                    <span className="sample-grid-value">
                      {selectedSample.doctor ? `Dr. ${selectedSample.doctor.firstName} ${selectedSample.doctor.lastName}` : 'Hospital Staff'}
                    </span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Order Date</span>
                    <span className="sample-grid-value">
                      {new Date(selectedSample.createdAt).toLocaleString([], {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                  {selectedSample.clinicalNotes && (
                    <div className="sample-grid-item" style={{ gridColumn: 'span 2' }}>
                      <span className="sample-grid-label">Clinical Indication / Notes</span>
                      <span className="sample-grid-value" style={{ fontStyle: 'italic', color: '#475569' }}>
                        {selectedSample.clinicalNotes}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Biological Specimen Specifications Card */}
              <div className="sample-drawer-card">
                <h4 className="sample-drawer-card__title">
                  <FlaskConical size={14} color="#0891b2" />
                  <span>Specimen Logistics</span>
                </h4>
                <div className="sample-grid-2col">
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Specimen ID</span>
                    <span className="sample-grid-value" style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 700 }}>
                      {selectedSample.sampleId || 'PENDING'}
                    </span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Specimen Type</span>
                    <span className="sample-grid-value">{selectedSample.sampleType || 'Whole Blood'}</span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Tube / Container</span>
                    <span className="sample-grid-value">{selectedSample.sampleContainer || 'Standard Vacutainer'}</span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Volume / Quantity</span>
                    <span className="sample-grid-value">{selectedSample.sampleQuantity || '3.5 mL'}</span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Sample Condition</span>
                    <span className="sample-grid-value">{selectedSample.sampleCondition || 'Acceptable'}</span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Current Workstation</span>
                    <span className="sample-grid-value">{selectedSample.currentLocation || 'Central Laboratory'}</span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Assigned Bench Tech</span>
                    <span className="sample-grid-value">
                      {selectedSample.assignedTechnician ? `${selectedSample.assignedTechnician.firstName} ${selectedSample.assignedTechnician.lastName}` : 'Unassigned'}
                    </span>
                  </div>
                  <div className="sample-grid-item">
                    <span className="sample-grid-label">Collector Phlebotomist</span>
                    <span className="sample-grid-value">
                      {selectedSample.collectedBy ? `${selectedSample.collectedBy.firstName} ${selectedSample.collectedBy.lastName}` : 'Pending Draw'}
                    </span>
                  </div>
                </div>
              </div>

              {/* ── Chronological Chain of Custody Timeline ── */}
              <div>
                <h4 className="sample-drawer-card__title" style={{ paddingLeft: '0.2rem' }}>
                  <Clock size={14} color="#0891b2" />
                  <span>Immutable Chain-of-Custody Timeline</span>
                </h4>

                <div className="sample-timeline">
                  {selectedSample.trackingHistory && selectedSample.trackingHistory.length > 0 ? (
                    selectedSample.trackingHistory.map((evt, idx) => {
                      const isLast = idx === selectedSample.trackingHistory.length - 1;
                      const isRejected = evt.status?.toLowerCase().includes('reject');

                      return (
                        <div
                          key={evt._id || idx}
                          className={`sample-timeline-item ${isLast ? 'sample-timeline-item--current' : 'sample-timeline-item--completed'} ${isRejected ? 'sample-timeline-item--rejected' : ''}`}
                        >
                          <div className="sample-timeline-item__dot" />
                          <div className="sample-timeline-item__content">
                            <div className="sample-timeline-item__header">
                              <span className="sample-timeline-item__title">{evt.status}</span>
                              <span className="sample-timeline-item__time">
                                {new Date(evt.timestamp).toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>

                            <div className="sample-timeline-item__meta">
                              <span>By: <strong>{evt.performerName || 'Staff'}</strong></span>
                              {evt.performerRole && (
                                <span className="sample-timeline-item__role">{evt.performerRole}</span>
                              )}
                              {evt.location && (
                                <span>• 📍 {evt.location}</span>
                              )}
                            </div>

                            {evt.reason && (
                              <div className="sample-timeline-item__reason">
                                Clinical Reason: {evt.reason}
                              </div>
                            )}

                            {evt.notes && (
                              <div className="sample-timeline-item__notes">
                                {evt.notes}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ padding: '1rem', color: '#64748b', fontSize: '0.85rem' }}>
                      No tracking milestones recorded yet.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer with Workflow Action Triggers */}
            <div className="sample-drawer__footer">
              <button
                type="button"
                className="sample-btn sample-btn--secondary"
                onClick={() => {
                  setActiveModalSample(selectedSample);
                  setLabelModalOpen(true);
                }}
              >
                <Printer size={15} />
                <span>Print Label</span>
              </button>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {['Pending', 'Sample Pending', 'Ordered'].includes(selectedSample.status) && (
                  <button
                    type="button"
                    className="sample-btn sample-btn--primary"
                    onClick={() => {
                      setActiveModalSample(selectedSample);
                      setCollectionData({
                        sampleType: selectedSample.sampleType || 'Blood (Whole)',
                        sampleContainer: selectedSample.sampleContainer || 'EDTA Vacutainer (Lavender)',
                        sampleCondition: 'Acceptable',
                        sampleQuantity: selectedSample.sampleQuantity || '1 tube (3.5 mL)',
                        location: 'Main Phlebotomy Lab',
                        collectionNotes: '',
                      });
                      setCollectionModalOpen(true);
                    }}
                  >
                    <FlaskConical size={14} />
                    <span>Collect Sample</span>
                  </button>
                )}

                {selectedSample.status === 'Sample Collected' && (
                  <button
                    type="button"
                    className="sample-btn sample-btn--secondary"
                    onClick={() => {
                      setActiveModalSample(selectedSample);
                      setHandoverData({
                        location: 'In Transit to Central Laboratory',
                        carrierNotes: 'Cold-chain monitored transport carrier',
                      });
                      setHandoverModalOpen(true);
                    }}
                  >
                    <Send size={14} />
                    <span>Handover</span>
                  </button>
                )}

                {['Sample Collected', 'Sample Handed Over'].includes(selectedSample.status) && (
                  <button
                    type="button"
                    className="sample-btn sample-btn--primary"
                    onClick={() => {
                      setActiveModalSample(selectedSample);
                      setReceiptData({ condition: 'Acceptable', notes: '' });
                      setReceiptModalOpen(true);
                    }}
                  >
                    <PackageCheck size={14} />
                    <span>Log Lab Receipt</span>
                  </button>
                )}

                {selectedSample.status === 'Received' && (
                  <button
                    type="button"
                    className="sample-btn sample-btn--success"
                    onClick={() => {
                      setActiveModalSample(selectedSample);
                      setVerifyData({
                        action: 'accept',
                        condition: 'Acceptable',
                        reason: '',
                        notes: '',
                        orderRecollection: true,
                      });
                      setVerifyModalOpen(true);
                    }}
                  >
                    <ShieldCheck size={14} />
                    <span>Quality Verification</span>
                  </button>
                )}

                {['Accepted', 'Received'].includes(selectedSample.status) && (
                  <button
                    type="button"
                    className="sample-btn sample-btn--primary"
                    onClick={() => {
                      const s = selectedSample;
                      setSelectedSample(null);
                      if (onNavigateTab) onNavigateTab('processing', s);
                    }}
                  >
                    <Activity size={14} />
                    <span>Start Processing</span>
                  </button>
                )}

                {selectedSample.status === 'Processing' && (
                  <button
                    type="button"
                    className="sample-btn sample-btn--primary"
                    onClick={() => {
                      const s = selectedSample;
                      setSelectedSample(null);
                      if (onNavigateTab) onNavigateTab('results', s);
                    }}
                  >
                    <FileText size={14} />
                    <span>Enter Results</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 1: RECORD SAMPLE COLLECTION ── */}
      {collectionModalOpen && activeModalSample && (
        <div className="sample-modal-backdrop" onClick={() => setCollectionModalOpen(false)}>
          <div className="sample-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sample-modal__header">
              <h3 className="sample-modal__title">
                <FlaskConical size={18} color="#0891b2" />
                <span>Record Specimen Collection</span>
              </h3>
              <button
                type="button"
                className="sample-drawer__close"
                onClick={() => setCollectionModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCollectionSubmit}>
              <div className="sample-modal__body">
                <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.825rem' }}>
                  <div><strong>Patient:</strong> {activeModalSample.patient ? `${activeModalSample.patient.firstName} ${activeModalSample.patient.lastName}` : 'Walk-in'} ({activeModalSample.patient?.patientId || 'MRN-NEW'})</div>
                  <div><strong>Investigation:</strong> {activeModalSample.testName} ({activeModalSample.requestId})</div>
                  <div><strong>Priority:</strong> {activeModalSample.priority || 'Routine'}</div>
                </div>

                <div className="sample-form-group">
                  <label className="sample-form-label">Specimen Type</label>
                  <select
                    className="sample-form-select"
                    value={collectionData.sampleType}
                    onChange={(e) => setCollectionData({ ...collectionData, sampleType: e.target.value })}
                    required
                  >
                    <option value="Blood (Whole)">Blood (Whole)</option>
                    <option value="Serum">Serum</option>
                    <option value="Plasma">Plasma</option>
                    <option value="Urine">Urine</option>
                    <option value="Sputum">Sputum</option>
                    <option value="CSF">CSF</option>
                    <option value="Stool">Stool</option>
                    <option value="Swab">Swab (Nasal/Throat)</option>
                    <option value="Biopsy">Biopsy Specimen</option>
                  </select>
                </div>

                <div className="sample-form-group">
                  <label className="sample-form-label">Collection Tube / Vacutainer Container</label>
                  <select
                    className="sample-form-select"
                    value={collectionData.sampleContainer}
                    onChange={(e) => setCollectionData({ ...collectionData, sampleContainer: e.target.value })}
                    required
                  >
                    <option value="EDTA Vacutainer (Lavender)">EDTA Vacutainer (Lavender top) - Hematology</option>
                    <option value="SST Gel Separator (Gold / Yellow)">SST Gel Separator (Gold/Yellow) - Biochemistry</option>
                    <option value="Plain Clot Activator (Red)">Plain Clot Activator (Red top)</option>
                    <option value="Sodium Citrate (Light Blue)">Sodium Citrate (Light Blue) - Coagulation</option>
                    <option value="Sodium Fluoride (Gray)">Sodium Fluoride (Gray top) - Glucose</option>
                    <option value="Sterile Urine Container (Yellow cap)">Sterile Urine Container (Yellow cap)</option>
                    <option value="Sterile Swab with Transport Medium">Sterile Swab with Transport Medium</option>
                    <option value="Formalin Tissue Container">Formalin Tissue Container - Histopathology</option>
                  </select>
                </div>

                <div className="sample-grid-2col">
                  <div className="sample-form-group">
                    <label className="sample-form-label">Specimen Volume</label>
                    <input
                      type="text"
                      className="sample-form-input"
                      value={collectionData.sampleQuantity}
                      onChange={(e) => setCollectionData({ ...collectionData, sampleQuantity: e.target.value })}
                      placeholder="e.g. 1 tube (3.5 mL)"
                    />
                  </div>

                  <div className="sample-form-group">
                    <label className="sample-form-label">Intake Condition</label>
                    <select
                      className="sample-form-select"
                      value={collectionData.sampleCondition}
                      onChange={(e) => setCollectionData({ ...collectionData, sampleCondition: e.target.value })}
                    >
                      <option value="Acceptable">Acceptable / Optimal</option>
                      <option value="Hemolyzed">Hemolyzed</option>
                      <option value="Lipemic">Lipemic</option>
                      <option value="Clotted">Clotted</option>
                      <option value="Insufficient Volume">Insufficient Volume</option>
                    </select>
                  </div>
                </div>

                <div className="sample-form-group">
                  <label className="sample-form-label">Collection Location</label>
                  <input
                    type="text"
                    className="sample-form-input"
                    value={collectionData.location}
                    onChange={(e) => setCollectionData({ ...collectionData, location: e.target.value })}
                    placeholder="e.g. Main Phlebotomy Lab / OPD"
                  />
                </div>

                <div className="sample-form-group">
                  <label className="sample-form-label">Phlebotomist Remarks & Notes</label>
                  <textarea
                    className="sample-form-textarea"
                    rows={2}
                    value={collectionData.collectionNotes}
                    onChange={(e) => setCollectionData({ ...collectionData, collectionNotes: e.target.value })}
                    placeholder="e.g. Patient verified with two identifiers. Draw on left median cubital vein."
                  />
                </div>
              </div>

              <div className="sample-modal__footer">
                <button
                  type="button"
                  className="sample-btn sample-btn--secondary"
                  onClick={() => setCollectionModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sample-btn sample-btn--primary"
                  disabled={actionLoading}
                >
                  {actionLoading ? 'Recording...' : 'Confirm Specimen Collection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: SPECIMEN HANDOVER & TRANSIT ── */}
      {handoverModalOpen && activeModalSample && (
        <div className="sample-modal-backdrop" onClick={() => setHandoverModalOpen(false)}>
          <div className="sample-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sample-modal__header">
              <h3 className="sample-modal__title">
                <Send size={18} color="#0891b2" />
                <span>Specimen Handover & Transit Dispatch</span>
              </h3>
              <button
                type="button"
                className="sample-drawer__close"
                onClick={() => setHandoverModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleHandoverSubmit}>
              <div className="sample-modal__body">
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                  Log transfer of specimen <strong>{activeModalSample.sampleId || activeModalSample.requestId}</strong> from phlebotomy collection to central laboratory transit.
                </p>

                <div className="sample-form-group">
                  <label className="sample-form-label">Transit Destination / Route</label>
                  <input
                    type="text"
                    className="sample-form-input"
                    value={handoverData.location}
                    onChange={(e) => setHandoverData({ ...handoverData, location: e.target.value })}
                    placeholder="e.g. In Transit to Central Diagnostic Laboratory"
                    required
                  />
                </div>

                <div className="sample-form-group">
                  <label className="sample-form-label">Transport Protocol & Carrier Notes</label>
                  <textarea
                    className="sample-form-textarea"
                    rows={3}
                    value={handoverData.carrierNotes}
                    onChange={(e) => setHandoverData({ ...handoverData, carrierNotes: e.target.value })}
                    placeholder="e.g. Courier batch #492, cool box maintained between 2°C and 8°C."
                  />
                </div>
              </div>

              <div className="sample-modal__footer">
                <button
                  type="button"
                  className="sample-btn sample-btn--secondary"
                  onClick={() => setHandoverModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sample-btn sample-btn--primary"
                  disabled={actionLoading}
                >
                  {actionLoading ? 'Dispatching...' : 'Confirm Dispatch & Handover'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3: CENTRAL LAB ACCESSIONING RECEIPT ── */}
      {receiptModalOpen && activeModalSample && (
        <div className="sample-modal-backdrop" onClick={() => setReceiptModalOpen(false)}>
          <div className="sample-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sample-modal__header">
              <h3 className="sample-modal__title">
                <PackageCheck size={18} color="#0891b2" />
                <span>Central Laboratory Specimen Intake</span>
              </h3>
              <button
                type="button"
                className="sample-drawer__close"
                onClick={() => setReceiptModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleReceiptSubmit}>
              <div className="sample-modal__body">
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                  Accession specimen <strong>{activeModalSample.sampleId || activeModalSample.requestId}</strong> at the central laboratory intake desk.
                </p>

                <div className="sample-form-group">
                  <label className="sample-form-label">Condition Upon Intake</label>
                  <select
                    className="sample-form-select"
                    value={receiptData.condition}
                    onChange={(e) => setReceiptData({ ...receiptData, condition: e.target.value })}
                  >
                    <option value="Acceptable">Acceptable (Container intact, cold chain maintained)</option>
                    <option value="Hemolyzed">Hemolyzed</option>
                    <option value="Lipemic">Lipemic</option>
                    <option value="Clotted">Clotted</option>
                    <option value="Insufficient Volume">Insufficient Volume</option>
                    <option value="Contaminated">Contaminated</option>
                    <option value="Improper Container">Improper Container</option>
                    <option value="Leaking Container">Leaking Container</option>
                  </select>
                </div>

                <div className="sample-form-group">
                  <label className="sample-form-label">Accessioning Notes</label>
                  <textarea
                    className="sample-form-textarea"
                    rows={3}
                    value={receiptData.notes}
                    onChange={(e) => setReceiptData({ ...receiptData, notes: e.target.value })}
                    placeholder="e.g. Specimen received within turnaround SLA. Barcode scanned successfully."
                  />
                </div>
              </div>

              <div className="sample-modal__footer">
                <button
                  type="button"
                  className="sample-btn sample-btn--secondary"
                  onClick={() => setReceiptModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sample-btn sample-btn--primary"
                  disabled={actionLoading}
                >
                  {actionLoading ? 'Logging...' : 'Confirm Specimen Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 4: PRE-ANALYTICAL QUALITY VERIFICATION (ACCEPT / REJECT) ── */}
      {verifyModalOpen && activeModalSample && (
        <div className="sample-modal-backdrop" onClick={() => setVerifyModalOpen(false)}>
          <div className="sample-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sample-modal__header">
              <h3 className="sample-modal__title">
                <ShieldCheck size={18} color="#0891b2" />
                <span>Pre-Analytical Specimen Quality Verification</span>
              </h3>
              <button
                type="button"
                className="sample-drawer__close"
                onClick={() => setVerifyModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleVerifySubmit}>
              <div className="sample-modal__body">
                <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '0.5rem' }}>
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      padding: '0.65rem',
                      borderRadius: '8px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: verifyData.action === 'accept' ? '2px solid #0891b2' : '1px solid #cbd5e1',
                      background: verifyData.action === 'accept' ? '#ecfdf5' : '#ffffff',
                      color: verifyData.action === 'accept' ? '#065f46' : '#64748b',
                    }}
                    onClick={() => setVerifyData({ ...verifyData, action: 'accept' })}
                  >
                    Accept Specimen
                  </button>
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      padding: '0.65rem',
                      borderRadius: '8px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: verifyData.action === 'reject' ? '2px solid #ef4444' : '1px solid #cbd5e1',
                      background: verifyData.action === 'reject' ? '#fef2f2' : '#ffffff',
                      color: verifyData.action === 'reject' ? '#991b1b' : '#64748b',
                    }}
                    onClick={() => setVerifyData({ ...verifyData, action: 'reject' })}
                  >
                    Reject Specimen
                  </button>
                </div>

                {verifyData.action === 'accept' ? (
                  <>
                    <div className="sample-form-group">
                      <label className="sample-form-label">Verified Condition</label>
                      <select
                        className="sample-form-select"
                        value={verifyData.condition}
                        onChange={(e) => setVerifyData({ ...verifyData, condition: e.target.value })}
                      >
                        <option value="Acceptable">Acceptable (No hemolysis, clot or turbidity)</option>
                        <option value="Lipemic">Slightly Lipemic (Acceptable for requested assay)</option>
                      </select>
                    </div>

                    <div className="sample-form-group">
                      <label className="sample-form-label">Verification Remarks</label>
                      <textarea
                        className="sample-form-textarea"
                        rows={2}
                        value={verifyData.notes}
                        onChange={(e) => setVerifyData({ ...verifyData, notes: e.target.value })}
                        placeholder="Specimen quality checked: volume adequate, no hemolysis, barcode verified."
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="sample-form-group">
                      <label className="sample-form-label" style={{ color: '#dc2626' }}>
                        Mandatory Clinical Rejection Reason *
                      </label>
                      <select
                        className="sample-form-select"
                        value={verifyData.reason}
                        onChange={(e) => setVerifyData({ ...verifyData, reason: e.target.value })}
                        required
                      >
                        <option value="">Select rejection rationale...</option>
                        <option value="Severe Gross Hemolysis (unsuitable for photometric analysis)">Severe Gross Hemolysis</option>
                        <option value="Clotted Blood Specimen in EDTA Tube">Clotted Specimen (EDTA tube)</option>
                        <option value="Quantity Not Sufficient (QNS) for requested test profile">Insufficient Quantity (QNS)</option>
                        <option value="Incorrect Container or Anticoagulant Tube used">Incorrect Container / Tube</option>
                        <option value="Container Damaged or Leaking in transit">Container Damaged / Leaking</option>
                        <option value="Improper Patient Identification or Mislabeled Specimen">Improper Identification / Mislabeled</option>
                        <option value="Sample Stability / Transport SLA Exceeded">Sample Stability SLA Exceeded</option>
                      </select>
                    </div>

                    <div className="sample-form-group">
                      <label className="sample-form-label">Rejection Audit Notes</label>
                      <textarea
                        className="sample-form-textarea"
                        rows={2}
                        value={verifyData.notes}
                        onChange={(e) => setVerifyData({ ...verifyData, notes: e.target.value })}
                        placeholder="Explain specific rejection observation for the clinician..."
                      />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#fff7ed', padding: '0.65rem', borderRadius: '8px', border: '1px solid #fed7aa', fontSize: '0.8rem', color: '#c2410c' }}>
                      <input
                        type="checkbox"
                        id="orderRecollectionCheck"
                        checked={verifyData.orderRecollection}
                        onChange={(e) => setVerifyData({ ...verifyData, orderRecollection: e.target.checked })}
                      />
                      <label htmlFor="orderRecollectionCheck" style={{ cursor: 'pointer', fontWeight: 600 }}>
                        Trigger immediate clinical recollection request (alerts ordering doctor & phlebotomy)
                      </label>
                    </div>
                  </>
                )}
              </div>

              <div className="sample-modal__footer">
                <button
                  type="button"
                  className="sample-btn sample-btn--secondary"
                  onClick={() => setVerifyModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`sample-btn ${verifyData.action === 'accept' ? 'sample-btn--success' : 'sample-btn--danger'}`}
                  disabled={actionLoading}
                >
                  {actionLoading
                    ? 'Processing...'
                    : verifyData.action === 'accept'
                    ? 'Accept & Advance to Bench'
                    : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 5: ASSIGN TECHNICIAN ── */}
      {assignModalOpen && activeModalSample && (
        <div className="sample-modal-backdrop" onClick={() => setAssignModalOpen(false)}>
          <div className="sample-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sample-modal__header">
              <h3 className="sample-modal__title">
                <Users size={18} color="#0891b2" />
                <span>Assign Laboratory Technician</span>
              </h3>
              <button
                type="button"
                className="sample-drawer__close"
                onClick={() => setAssignModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit}>
              <div className="sample-modal__body">
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                  Assign specimen <strong>{activeModalSample.sampleId || activeModalSample.requestId}</strong> to an active bench technician.
                </p>

                <div className="sample-form-group">
                  <label className="sample-form-label">Select Laboratory Technician *</label>
                  <select
                    className="sample-form-select"
                    value={assignData.technicianId}
                    onChange={(e) => setAssignData({ ...assignData, technicianId: e.target.value })}
                    required
                  >
                    <option value="">Select active technician...</option>
                    {techniciansList.map((tech) => (
                      <option key={tech._id} value={tech._id}>
                        {tech.firstName} {tech.lastName} • {tech.roleName} ({tech.activeOrders || 0} active orders)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sample-form-group">
                  <label className="sample-form-label">Assignment Instructions / Notes</label>
                  <textarea
                    className="sample-form-textarea"
                    rows={3}
                    value={assignData.notes}
                    onChange={(e) => setAssignData({ ...assignData, notes: e.target.value })}
                    placeholder="e.g. High priority STAT analysis. Run on automated hematology analyzer #2."
                  />
                </div>
              </div>

              <div className="sample-modal__footer">
                <button
                  type="button"
                  className="sample-btn sample-btn--secondary"
                  onClick={() => setAssignModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sample-btn sample-btn--primary"
                  disabled={actionLoading || !assignData.technicianId}
                >
                  {actionLoading ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 6: PRINTABLE BARCODE TUBE LABEL ── */}
      {labelModalOpen && activeModalSample && (
        <div className="sample-modal-backdrop" onClick={() => setLabelModalOpen(false)}>
          <div className="sample-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sample-modal__header">
              <h3 className="sample-modal__title">
                <Printer size={18} color="#0891b2" />
                <span>Print Specimen Barcode Label</span>
              </h3>
              <button
                type="button"
                className="sample-drawer__close"
                onClick={() => setLabelModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="sample-modal__body">
              <p style={{ fontSize: '0.825rem', color: '#64748b', margin: 0 }}>
                Standard diagnostic tube sticker with barcode visualization. Click Print to output directly to the thermal label printer.
              </p>

              {/* Printable Label Box */}
              <div className="sample-label-print-box">
                <div className="sample-label-print-box__header">
                  HMS CENTRAL DIAGNOSTIC LAB
                </div>

                {/* Barcode SVG Visual Representation */}
                <svg className="sample-label-print-box__barcode-svg" width="260" height="55" viewBox="0 0 260 55">
                  {/* Background */}
                  <rect width="260" height="55" fill="#ffffff" />
                  {/* Generated Clean Barcode Lines */}
                  {Array.from({ length: 48 }).map((_, i) => {
                    const x = 12 + i * 5;
                    const width = (i % 3 === 0 || i % 7 === 0) ? 3 : (i % 2 === 0 ? 2 : 1.2);
                    return (
                      <rect
                        key={i}
                        x={x}
                        y="5"
                        width={width}
                        height="45"
                        fill="#000000"
                      />
                    );
                  })}
                </svg>

                <div className="sample-label-print-box__id">
                  *{activeModalSample.sampleId || activeModalSample.requestId}*
                </div>

                <div className="sample-label-print-box__info">
                  <div>
                    <strong>Patient:</strong> {activeModalSample.patient ? `${activeModalSample.patient.firstName} ${activeModalSample.patient.lastName}` : 'Walk-in'}
                  </div>
                  <div>
                    <strong>MRN:</strong> {activeModalSample.patient?.patientId || 'MRN-NEW'}
                  </div>
                  <div>
                    <strong>Test:</strong> {activeModalSample.testName}
                  </div>
                  <div>
                    <strong>Specimen:</strong> {activeModalSample.sampleType || 'Whole Blood'}
                  </div>
                  <div>
                    <strong>Tube:</strong> {activeModalSample.sampleContainer || 'EDTA'}
                  </div>
                  <div>
                    <strong>Date:</strong> {new Date(activeModalSample.sampleCollectedAt || activeModalSample.createdAt || 0).toLocaleDateString([], { month: '2-digit', day: '2-digit', year: '2-digit' })}
                  </div>
                  <div>
                    <strong>Doctor:</strong> {activeModalSample.doctor ? `Dr. ${activeModalSample.doctor.lastName}` : 'OPD'}
                  </div>
                  <div>
                    <strong>Priority:</strong> {activeModalSample.priority || 'Routine'}
                  </div>
                </div>
              </div>
            </div>

            <div className="sample-modal__footer">
              <button
                type="button"
                className="sample-btn sample-btn--secondary"
                onClick={() => setLabelModalOpen(false)}
              >
                Close
              </button>
              <button
                type="button"
                className="sample-btn sample-btn--primary"
                onClick={() => window.print()}
              >
                <Printer size={15} />
                <span>Print Tube Label</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
