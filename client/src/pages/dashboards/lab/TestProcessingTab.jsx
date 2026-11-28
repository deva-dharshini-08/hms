/**
 * Laboratory Diagnostics — Test Processing Workstation
 * 
 * Production-ready, database-connected In-Vitro Analyzer Workstation managing:
 * - Real-time processing worklist and 8 live database summary KPI cards
 * - Strict sample eligibility & pre-analytical acceptance verification
 * - Staff technician assignments & workload tracking
 * - Processing execution (Start Analyzer Run, Record Reagent Lots, Calibration Check)
 * - Exception handling (Operational holds, Equipment issues, Delay tracking against TAT)
 * - Repeat processing / Reprocessing audit trails
 * - Direct transition to Results Entry upon completion without fabricated results
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Activity,
  Play,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Barcode,
  X,
  Search,
  Filter,
  Clock,
  User,
  UserCheck,
  PauseCircle,
  RotateCcw,
  AlertCircle,
  FileText,
  ChevronRight,
  Eye,
  SlidersHorizontal,
  ArrowRight,
  ShieldAlert,
  Calendar,
  Layers,
  Check,
  Flame,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './TestProcessingTab.css';

const COMMON_ANALYZERS = [
  'Roche Cobas 6000 (Biochemistry & Immunoassays)',
  'Sysmex XN-1000 (Automated 5-Part Differential Hematology)',
  'Beckman Coulter AU480 (Clinical Chemistry)',
  'Bio-Rad D-10 (Hemoglobin HbA1c HPLC Analyzer)',
  'Abbott Architect c4000 (Clinical Chemistry)',
  'Mindray BC-6800 (Hematology Analyzer)',
  'Manual Optical Microscopy & Bench Station',
  'Automated Coagulation Analyzer (Stago STA Compact)',
];

const EXCEPTION_TYPES = [
  'Equipment Unavailable',
  'Equipment Malfunction',
  'Reagent Shortage / Expired',
  'Insufficient Sample Quantity',
  'Sample Quality Concern',
  'Reprocessing Required',
  'Calibration Failure',
  'Technical Issue',
  'Other Operational Exception',
];

const HOLD_REASONS = [
  'Reagent lot calibration check in progress',
  'Quality control run deviation (Out of +/- 2 SD)',
  'Analyzer scheduled preventive maintenance',
  'Clinical order clarification requested from ordering physician',
  'Specimen micro-clot or lipemic interference suspected',
  'Secondary bench technician confirmation required',
  'Other operational hold',
];

export default function TestProcessingTab({ user, activeSample, onNavigateTab }) {
  // Main Data States
  const [queue, setQueue] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    assigned: 0,
    inProgress: 0,
    onHold: 0,
    completed: 0,
    delayed: 0,
    awaitingResults: 0,
  });
  const [technicians, setTechnicians] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Pagination & Filtering
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [technicianFilter, setTechnicianFilter] = useState('all');
  const [tatStatusFilter, setTatStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('priority');
  const [sortOrder, setSortOrder] = useState('desc');

  // Selected Item & Slide-over Drawer
  const [selectedItem, setSelectedItem] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierData, setDossierData] = useState(null);
  const [drawerTab, setDrawerTab] = useState('overview'); // 'overview' | 'timeline' | 'exceptions' | 'specs'

  // Modal Dialogs
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [resumeModalOpen, setResumeModalOpen] = useState(false);
  const [exceptionModalOpen, setExceptionModalOpen] = useState(false);
  const [reprocessModalOpen, setReprocessModalOpen] = useState(false);

  // Form Fields
  const [actionLoading, setActionLoading] = useState(false);
  const [notes, setNotes] = useState('');
  const [selectedAnalyzer, setSelectedAnalyzer] = useState(COMMON_ANALYZERS[0]);
  const [reagentLot, setReagentLot] = useState('LOT-2026-A');
  const [calibrationChecked, setCalibrationChecked] = useState(true);
  const [selectedTechId, setSelectedTechId] = useState('');
  const [reassignmentReason, setReassignmentReason] = useState('Routine workload distribution');
  const [holdReason, setHoldReason] = useState(HOLD_REASONS[0]);
  const [customHoldReason, setCustomHoldReason] = useState('');
  const [exceptionType, setExceptionType] = useState(EXCEPTION_TYPES[0]);
  const [exceptionDesc, setExceptionDesc] = useState('');
  const [exceptionSeverity, setExceptionSeverity] = useState('Medium');
  const [placeHoldWithException, setPlaceHoldWithException] = useState(false);
  const [reprocessReason, setReprocessReason] = useState('Control deviation — repeat assay required');

  // Fetch Processing Queue
  const fetchProcessingQueue = useCallback(() => {
    setLoading(true);
    const params = {
      page,
      limit,
      search: search.trim(),
      status: statusFilter,
      category: categoryFilter,
      priority: priorityFilter,
      technician: technicianFilter,
      tatStatus: tatStatusFilter,
      sortBy,
      sortOrder,
    };

    labService.getProcessingQueue(params)
      .then((res) => {
        const dataList = res.queue || res.data || [];
        setQueue(dataList);
        if (res.summary) setSummary(res.summary);
        if (res.total != null) setTotalCount(res.total);
        if (res.totalPages != null) setTotalPages(res.totalPages);
      })
      .catch((err) => {
        console.error('Failed to load processing queue:', err);
        setFeedback({
          type: 'error',
          message: err?.response?.data?.message || 'Unable to load test processing workstation queue.',
        });
      })
      .finally(() => {
        setLoading(false);
      });
  }, [
    page,
    limit,
    search,
    statusFilter,
    categoryFilter,
    priorityFilter,
    technicianFilter,
    tatStatusFilter,
    sortBy,
    sortOrder,
  ]);

  // Load Technicians on mount
  useEffect(() => {
    labService.getTechnicians()
      .then((res) => {
        setTechnicians(res.data || []);
      })
      .catch((err) => console.warn('Could not load technicians directory:', err));
  }, []);

  // Fetch queue on filter/param changes
  useEffect(() => {
    fetchProcessingQueue();
  }, [fetchProcessingQueue]);

  // Auto-select sample passed from other tabs
  useEffect(() => {
    if (activeSample && activeSample._id) {
      setSelectedItem(activeSample);
      openDossier(activeSample);
    }
  }, [activeSample]);

  // Open Detailed Dossier Drawer
  const openDossier = (item) => {
    setSelectedItem(item);
    setDrawerOpen(true);
    setDossierLoading(true);
    setDrawerTab('overview');

    labService.getProcessingDetails(item._id)
      .then((res) => {
        setDossierData(res.data);
      })
      .catch((err) => {
        console.error('Failed to load processing details:', err);
        setDossierData(item);
      })
      .finally(() => {
        setDossierLoading(false);
      });
  };

  // ── Action Handlers ──

  // 1. Start Processing Run
  const handleStartProcessing = async () => {
    if (!selectedItem) return;
    setActionLoading(true);
    try {
      await labService.startProcessing({
        id: selectedItem._id,
        analyzerName: selectedAnalyzer,
        reagentLot,
        notes: notes.trim(),
      });
      setFeedback({
        type: 'success',
        message: `Analyzer run initiated for ${selectedItem.sampleId || selectedItem.requestId} on ${selectedAnalyzer}.`,
      });
      setStartModalOpen(false);
      setNotes('');
      fetchProcessingQueue();
      if (drawerOpen) openDossier(selectedItem);
    } catch (err) {
      console.error('Start processing error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to start processing.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 2. Complete Processing Run (Advance to Result Entry)
  const handleCompleteProcessing = async () => {
    if (!selectedItem) return;
    setActionLoading(true);
    try {
      const res = await labService.completeProcessing(selectedItem._id, {
        notes: notes.trim(),
      });
      setFeedback({
        type: 'success',
        message: `Processing completed for ${selectedItem.testName}. Advanced to Results Entry workstation.`,
      });
      setCompleteModalOpen(false);
      setNotes('');
      fetchProcessingQueue();
      if (drawerOpen) setDrawerOpen(false);
      // If user wants to immediately proceed to results entry
      if (onNavigateTab) {
        onNavigateTab('results', res.data);
      }
    } catch (err) {
      console.error('Complete processing error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to complete processing.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Assign / Reassign Technician
  const handleAssignTechnician = async () => {
    if (!selectedItem || !selectedTechId) return;
    setActionLoading(true);
    try {
      await labService.assignProcessingTechnician(selectedItem._id, {
        technicianId: selectedTechId,
        reason: reassignmentReason,
        notes: notes.trim(),
      });
      setFeedback({
        type: 'success',
        message: `Investigation assigned successfully.`,
      });
      setAssignModalOpen(false);
      setNotes('');
      fetchProcessingQueue();
      if (drawerOpen) openDossier(selectedItem);
    } catch (err) {
      console.error('Assign technician error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to assign technician.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 4. Place On Hold
  const handleHoldProcessing = async () => {
    if (!selectedItem) return;
    const finalReason = holdReason === 'Other operational hold' ? customHoldReason.trim() : holdReason;
    if (!finalReason) {
      setFeedback({ type: 'error', message: 'A mandatory reason is required to place test processing on hold.' });
      return;
    }
    setActionLoading(true);
    try {
      await labService.holdProcessing(selectedItem._id, {
        reason: finalReason,
        notes: notes.trim(),
      });
      setFeedback({
        type: 'warning',
        message: `Test processing for '${selectedItem.testName}' placed ON HOLD.`,
      });
      setHoldModalOpen(false);
      setNotes('');
      setCustomHoldReason('');
      fetchProcessingQueue();
      if (drawerOpen) openDossier(selectedItem);
    } catch (err) {
      console.error('Hold processing error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to hold processing.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 5. Resume Processing
  const handleResumeProcessing = async () => {
    if (!selectedItem) return;
    setActionLoading(true);
    try {
      await labService.resumeProcessing(selectedItem._id, {
        notes: notes.trim(),
      });
      setFeedback({
        type: 'success',
        message: `Test processing resumed for '${selectedItem.testName}'.`,
      });
      setResumeModalOpen(false);
      setNotes('');
      fetchProcessingQueue();
      if (drawerOpen) openDossier(selectedItem);
    } catch (err) {
      console.error('Resume processing error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to resume processing.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 6. Log Processing Exception
  const handleRecordException = async () => {
    if (!selectedItem || !exceptionDesc.trim()) {
      setFeedback({ type: 'error', message: 'Please provide a detailed exception description.' });
      return;
    }
    setActionLoading(true);
    try {
      await labService.recordProcessingException(selectedItem._id, {
        exceptionType,
        description: exceptionDesc.trim(),
        severity: exceptionSeverity,
        placeOnHold: placeHoldWithException,
      });
      setFeedback({
        type: 'warning',
        message: `Operational exception recorded successfully.`,
      });
      setExceptionModalOpen(false);
      setExceptionDesc('');
      fetchProcessingQueue();
      if (drawerOpen) openDossier(selectedItem);
    } catch (err) {
      console.error('Record exception error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to record exception.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // 7. Reprocessing / Repeat Assay
  const handleReprocess = async () => {
    if (!selectedItem || !reprocessReason.trim()) {
      setFeedback({ type: 'error', message: 'A mandatory reason is required to authorize repeat processing.' });
      return;
    }
    setActionLoading(true);
    try {
      await labService.requestReprocessing(selectedItem._id, {
        reason: reprocessReason.trim(),
        notes: notes.trim(),
      });
      setFeedback({
        type: 'success',
        message: `Reprocessing run initiated for '${selectedItem.testName}'.`,
      });
      setReprocessModalOpen(false);
      setNotes('');
      fetchProcessingQueue();
      if (drawerOpen) openDossier(selectedItem);
    } catch (err) {
      console.error('Reprocess error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to authorize reprocessing.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Helper for quick KPI filter click
  const handleKpiCardClick = (targetStatus, targetTatStatus = 'all') => {
    setStatusFilter(targetStatus);
    setTatStatusFilter(targetTatStatus);
    setPage(1);
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (statusFilter !== 'all') count++;
    if (categoryFilter !== 'ALL') count++;
    if (priorityFilter !== 'ALL') count++;
    if (technicianFilter !== 'all') count++;
    if (tatStatusFilter !== 'all') count++;
    if (search.trim()) count++;
    return count;
  }, [statusFilter, categoryFilter, priorityFilter, technicianFilter, tatStatusFilter, search]);

  const clearAllFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setCategoryFilter('ALL');
    setPriorityFilter('ALL');
    setTechnicianFilter('all');
    setTatStatusFilter('all');
    setPage(1);
  };

  return (
    <div className="proc-container">
      {/* ── Breadcrumb & Header ── */}
      <div className="proc-header">
        <div>
          <div className="proc-header__breadcrumb">
            <span
              className="proc-header__breadcrumb-link"
              onClick={() => onNavigateTab && onNavigateTab('dashboard')}
            >
              Laboratory Diagnostics
            </span>
            <ChevronRight size={14} />
            <span>Test Processing Workstation</span>
          </div>
          <div className="proc-header__badge">
            <Activity size={12} />
            <span>IN-VITRO DIAGNOSTIC WORKSTATION</span>
          </div>
          <h1 className="proc-header__title">Test Processing Workstation</h1>
          <p className="proc-header__subtitle">
            Manage accepted biological samples, execute automated analyzers, track photometric runs, and advance specimens to clinical results recording.
          </p>
        </div>
        <div className="proc-header__actions">
          </div>
      </div>

      {/* ── Feedback Notice ── */}
      {feedback && (
        <div className={`proc-alert proc-alert--${feedback.type}`}>
          {feedback.type === 'success' ? (
            <CheckCircle2 size={18} />
          ) : feedback.type === 'warning' ? (
            <AlertTriangle size={18} />
          ) : (
            <AlertCircle size={18} />
          )}
          <span>{feedback.message}</span>
          <button
            type="button"
            className="proc-alert-close"
            onClick={() => setFeedback(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── 8 Live Database KPI Summary Cards ── */}
      <div className="proc-kpi-grid">
        {/* 1. Total Tests to Process */}
        <div
          className={`proc-kpi-card proc-kpi-card--total ${statusFilter === 'all' && tatStatusFilter === 'all' ? 'proc-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('all', 'all')}
          title="Click to view all active tests in processing workflow"
        >
          <div className="proc-kpi-card__icon-wrap">
            <Layers size={20} />
          </div>
          <div className="proc-kpi-card__info">
            <span className="proc-kpi-card__value">{summary.total || 0}</span>
            <span className="proc-kpi-card__label">Total to Process</span>
          </div>
        </div>

        {/* 2. Pending Processing */}
        <div
          className={`proc-kpi-card proc-kpi-card--pending ${statusFilter === 'pending' ? 'proc-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('pending')}
          title="Click to filter samples received/accepted awaiting analyzer run"
        >
          <div className="proc-kpi-card__icon-wrap">
            <Clock size={20} />
          </div>
          <div className="proc-kpi-card__info">
            <span className="proc-kpi-card__value">{summary.pending || 0}</span>
            <span className="proc-kpi-card__label">Pending Processing</span>
          </div>
        </div>

        {/* 3. Assigned to Technicians */}
        <div
          className={`proc-kpi-card proc-kpi-card--assigned ${statusFilter === 'assigned' ? 'proc-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('assigned')}
          title="Click to filter tests assigned to laboratory technicians"
        >
          <div className="proc-kpi-card__icon-wrap">
            <UserCheck size={20} />
          </div>
          <div className="proc-kpi-card__info">
            <span className="proc-kpi-card__value">{summary.assigned || 0}</span>
            <span className="proc-kpi-card__label">Assigned Technicians</span>
          </div>
        </div>

        {/* 4. In Progress */}
        <div
          className={`proc-kpi-card proc-kpi-card--progress ${statusFilter === 'in_progress' ? 'proc-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('in_progress')}
          title="Click to filter specimens currently undergoing analysis"
        >
          <div className="proc-kpi-card__icon-wrap">
            <Activity size={20} />
          </div>
          <div className="proc-kpi-card__info">
            <span className="proc-kpi-card__value">{summary.inProgress || 0}</span>
            <span className="proc-kpi-card__label">In Progress (Active)</span>
          </div>
        </div>

        {/* 5. On Hold */}
        <div
          className={`proc-kpi-card proc-kpi-card--hold ${statusFilter === 'on_hold' ? 'proc-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('on_hold')}
          title="Click to filter tests paused on operational hold"
        >
          <div className="proc-kpi-card__icon-wrap">
            <PauseCircle size={20} />
          </div>
          <div className="proc-kpi-card__info">
            <span className="proc-kpi-card__value">{summary.onHold || 0}</span>
            <span className="proc-kpi-card__label">On Hold</span>
          </div>
        </div>

        {/* 6. Processing Completed */}
        <div
          className={`proc-kpi-card proc-kpi-card--completed ${statusFilter === 'completed' ? 'proc-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('completed')}
          title="Click to filter tests where analyzer analysis is complete"
        >
          <div className="proc-kpi-card__icon-wrap">
            <CheckCircle2 size={20} />
          </div>
          <div className="proc-kpi-card__info">
            <span className="proc-kpi-card__value">{summary.completed || 0}</span>
            <span className="proc-kpi-card__label">Processing Complete</span>
          </div>
        </div>

        {/* 7. Delayed Tests */}
        <div
          className={`proc-kpi-card proc-kpi-card--delayed ${tatStatusFilter === 'delayed' ? 'proc-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('all', 'delayed')}
          title="Click to filter overdue tests exceeding configured turnaround time"
        >
          <div className="proc-kpi-card__icon-wrap">
            <Flame size={20} />
          </div>
          <div className="proc-kpi-card__info">
            <span className="proc-kpi-card__value">{summary.delayed || 0}</span>
            <span className="proc-kpi-card__label">Delayed (Overdue)</span>
          </div>
        </div>

        {/* 8. Awaiting Result Entry */}
        <div
          className={`proc-kpi-card proc-kpi-card--awaiting ${statusFilter === 'awaiting_results' ? 'proc-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('awaiting_results')}
          title="Click to filter tests ready for clinical parameter entry"
        >
          <div className="proc-kpi-card__icon-wrap">
            <FileText size={20} />
          </div>
          <div className="proc-kpi-card__info">
            <span className="proc-kpi-card__value">{summary.awaitingResults || 0}</span>
            <span className="proc-kpi-card__label">Awaiting Result Entry</span>
          </div>
        </div>
      </div>

      {/* ── Main Worklist Card ── */}
      <div className="proc-card">
        {/* Header */}
        <div className="proc-card__header">
          <div className="proc-card__title-group">
            <Activity size={18} color="#0891b2" />
            <h2 className="proc-card__title">Laboratory Processing Worklist</h2>
            <span className="proc-count-badge">{totalCount} orders</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
              Showing {queue.length} of {totalCount} records
            </span>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="proc-toolbar">
          <div className="proc-toolbar__row">
            {/* Search Input */}
            <div className="proc-search-wrap">
              <Search size={15} className="proc-search-icon" />
              <input
                type="text"
                className="proc-search-input"
                placeholder="Search by Sample ID, Patient, Request ID, Test Name, Processing ID..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            {/* Status Dropdown */}
            <select
              className="proc-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending Processing</option>
              <option value="assigned">Assigned to Tech</option>
              <option value="in_progress">In Progress (Active Run)</option>
              <option value="on_hold">On Hold</option>
              <option value="awaiting_results">Awaiting Result Entry</option>
              <option value="completed">Processing Completed</option>
            </select>

            {/* Category Dropdown */}
            <select
              className="proc-select"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Categories</option>
              <option value="Hematology">Hematology</option>
              <option value="Biochemistry">Biochemistry</option>
              <option value="Microbiology">Microbiology</option>
              <option value="Immunology">Immunology</option>
              <option value="Pathology">Pathology</option>
              <option value="Urinalysis">Urinalysis</option>
              <option value="General">General</option>
            </select>

            {/* Priority Dropdown */}
            <select
              className="proc-select"
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Priorities</option>
              <option value="STAT">STAT Priority</option>
              <option value="Urgent">Urgent Priority</option>
              <option value="Routine">Routine Priority</option>
            </select>

            {/* Technician Dropdown */}
            <select
              className="proc-select"
              value={technicianFilter}
              onChange={(e) => {
                setTechnicianFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Technicians</option>
              <option value="me">My Assigned Work</option>
              <option value="unassigned">Unassigned Only</option>
              {technicians.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.firstName} {t.lastName} ({t.activeWorkload != null ? `${t.activeWorkload} active` : 'Staff'})
                </option>
              ))}
            </select>

            {/* TAT Status Dropdown */}
            <select
              className="proc-select"
              value={tatStatusFilter}
              onChange={(e) => {
                setTatStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All TAT Progress</option>
              <option value="on_track">On Track</option>
              <option value="delayed">Delayed / Overdue</option>
            </select>
          </div>

          {/* Active Filter Chips */}
          {activeFilterCount > 0 && (
            <div className="proc-active-filters">
              <span style={{ fontWeight: 600 }}>Active Filters:</span>
              {statusFilter !== 'all' && (
                <span className="proc-chip">
                  Status: {statusFilter}
                  <span className="proc-chip-remove" onClick={() => setStatusFilter('all')}>
                    <X size={12} />
                  </span>
                </span>
              )}
              {categoryFilter !== 'ALL' && (
                <span className="proc-chip">
                  Category: {categoryFilter}
                  <span className="proc-chip-remove" onClick={() => setCategoryFilter('ALL')}>
                    <X size={12} />
                  </span>
                </span>
              )}
              {priorityFilter !== 'ALL' && (
                <span className="proc-chip">
                  Priority: {priorityFilter}
                  <span className="proc-chip-remove" onClick={() => setPriorityFilter('ALL')}>
                    <X size={12} />
                  </span>
                </span>
              )}
              {technicianFilter !== 'all' && (
                <span className="proc-chip">
                  Tech: {technicianFilter === 'me' ? 'Assigned to Me' : technicianFilter}
                  <span className="proc-chip-remove" onClick={() => setTechnicianFilter('all')}>
                    <X size={12} />
                  </span>
                </span>
              )}
              {tatStatusFilter !== 'all' && (
                <span className="proc-chip">
                  TAT: {tatStatusFilter}
                  <span className="proc-chip-remove" onClick={() => setTatStatusFilter('all')}>
                    <X size={12} />
                  </span>
                </span>
              )}
              {search && (
                <span className="proc-chip">
                  Query: "{search}"
                  <span className="proc-chip-remove" onClick={() => setSearch('')}>
                    <X size={12} />
                  </span>
                </span>
              )}
              <button
                type="button"
                className="proc-btn proc-btn--xs proc-btn--secondary"
                onClick={clearAllFilters}
                style={{ marginLeft: '0.25rem' }}
              >
                Clear All
              </button>
            </div>
          )}
        </div>

        {/* Table Content */}
        <div className="proc-table-wrap">
          {loading ? (
            <div className="proc-loading-block">
              <div className="proc-spinner" />
              <span>Scanning analyzer workstation queue and verifying specimen eligibility...</span>
            </div>
          ) : queue.length === 0 ? (
            <div className="proc-empty-state">
              <CheckCircle2 size={44} color="#10b981" />
              <p className="proc-empty-title">Analyzer Workstation Queue Clear</p>
              <p className="proc-empty-desc">
                No diagnostic test requests currently match the selected workstation criteria. Accepted samples ready for processing will appear here.
              </p>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="proc-btn proc-btn--secondary"
                  onClick={clearAllFilters}
                  style={{ marginTop: '1rem' }}
                >
                  Reset Active Filters
                </button>
              )}
            </div>
          ) : (
            <table className="proc-table">
              <thead>
                <tr>
                  <th>Processing ID</th>
                  <th>Sample ID</th>
                  <th>Lab Request</th>
                  <th>Patient</th>
                  <th>Test & Category</th>
                  <th>Specimen / Tube</th>
                  <th>Assigned Tech</th>
                  <th>Priority</th>
                  <th>Timeline</th>
                  <th>Turnaround Time</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Workstation Actions</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((item) => {
                  const isDelayed = item.isDelayed;
                  return (
                    <tr
                      key={item._id}
                      className={isDelayed ? 'proc-row--delayed' : ''}
                    >
                      {/* Processing ID */}
                      <td>
                        <span className="proc-id-badge">
                          <Barcode size={12} />
                          <span>{item.processingId || `PRC-${String(item._id).slice(-6).toUpperCase()}`}</span>
                        </span>
                      </td>

                      {/* Sample ID */}
                      <td>
                        <span className="proc-sample-badge">
                          {item.sampleId || item.requestId || 'SMP-PENDING'}
                        </span>
                      </td>

                      {/* Lab Request ID */}
                      <td>
                        <span style={{ fontWeight: 600, color: '#475569', fontSize: '0.8125rem' }}>
                          {item.requestId}
                        </span>
                      </td>

                      {/* Patient Details */}
                      <td>
                        <div className="proc-cell-user">
                          <span className="proc-user-name">
                            {item.patient ? `${item.patient.firstName} ${item.patient.lastName}` : 'Walk-in Patient'}
                          </span>
                          <span className="proc-user-sub">
                            {item.patient?.patientId ? `ID: ${item.patient.patientId}` : item.patient?.gender || 'Patient'}
                          </span>
                        </div>
                      </td>

                      {/* Test & Category */}
                      <td>
                        <div className="proc-cell-test">
                          <span className="proc-test-name">{item.testName}</span>
                          <div className="proc-test-code-cat">
                            <span>{item.testCode || 'N/A'}</span>
                            <span className="proc-cat-tag">{item.category || 'General'}</span>
                          </div>
                        </div>
                      </td>

                      {/* Specimen / Tube */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 600, fontSize: '0.8125rem' }}>
                            {item.sampleType || 'Whole Blood'}
                          </span>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {item.sampleContainer || 'Standard Tube'}
                          </span>
                        </div>
                      </td>

                      {/* Assigned Technician */}
                      <td>
                        {item.assignedTechnician ? (
                          <div className="proc-cell-tech" title={item.assignedTechnician.email || ''}>
                            <div className="proc-tech-avatar">
                              {item.assignedTechnician.firstName?.charAt(0) || 'T'}
                            </div>
                            <span style={{ fontSize: '0.8125rem', fontWeight: 600 }}>
                              {item.assignedTechnician.firstName} {item.assignedTechnician.lastName}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="proc-btn proc-btn--xs proc-btn--secondary"
                            onClick={() => {
                              setSelectedItem(item);
                              setAssignModalOpen(true);
                            }}
                          >
                            <UserCheck size={12} />
                            <span>Assign Tech</span>
                          </button>
                        )}
                      </td>

                      {/* Priority */}
                      <td>
                        <span
                          className={`proc-priority-pill proc-priority-pill--${(item.priority || 'Routine').toLowerCase()}`}
                        >
                          {item.priority || 'Routine'}
                        </span>
                      </td>

                      {/* Timeline */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', fontSize: '0.75rem', color: '#64748b' }}>
                          {item.processingStartedAt ? (
                            <span>
                              <strong>Started:</strong> {new Date(item.processingStartedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          ) : item.sampleReceivedAt ? (
                            <span>
                              <strong>Recv:</strong> {new Date(item.sampleReceivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          ) : (
                            <span>Ready to Run</span>
                          )}
                        </div>
                      </td>

                      {/* Turnaround Time & Delay */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600 }}>
                            TAT: {item.turnaroundTimeHours || 4}h
                          </span>
                          {isDelayed ? (
                            <span className="proc-tat-badge proc-tat-badge--delayed">
                              <Flame size={11} />
                              <span>Delayed (+{item.delayMinutes}m)</span>
                            </span>
                          ) : (
                            <span className="proc-tat-badge proc-tat-badge--ok">
                              <Check size={11} />
                              <span>On Track</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td>
                        {item.status === 'Processing' ? (
                          <span className="proc-status-badge proc-status-badge--progress">
                            <Activity size={12} />
                            <span>In Progress</span>
                          </span>
                        ) : item.status === 'On Hold' ? (
                          <span className="proc-status-badge proc-status-badge--hold">
                            <PauseCircle size={12} />
                            <span>On Hold</span>
                          </span>
                        ) : item.status === 'Result Pending' || item.status === 'Processing Completed' ? (
                          <span className="proc-status-badge proc-status-badge--awaiting">
                            <FileText size={12} />
                            <span>Awaiting Results</span>
                          </span>
                        ) : item.assignedTechnician ? (
                          <span className="proc-status-badge proc-status-badge--assigned">
                            <UserCheck size={12} />
                            <span>Assigned</span>
                          </span>
                        ) : (
                          <span className="proc-status-badge proc-status-badge--pending">
                            <Clock size={12} />
                            <span>Pending Run</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div className="proc-row-actions">
                          {/* Primary Stage Action Button */}
                          {item.status !== 'Processing' && item.status !== 'On Hold' && item.status !== 'Result Pending' && item.status !== 'Processing Completed' && item.status !== 'Verified' && item.status !== 'Completed' ? (
                            <button
                              type="button"
                              className="proc-btn proc-btn--xs proc-btn--primary"
                              onClick={() => {
                                setSelectedItem(item);
                                setStartModalOpen(true);
                              }}
                              title="Begin in-vitro automated analyzer run"
                            >
                              <Play size={12} />
                              <span>Start Run</span>
                            </button>
                          ) : item.status === 'Processing' ? (
                            <>
                              <button
                                type="button"
                                className="proc-btn proc-btn--xs proc-btn--emerald"
                                onClick={() => {
                                  setSelectedItem(item);
                                  setCompleteModalOpen(true);
                                }}
                                title="Mark analysis complete and forward to Results Entry"
                              >
                                <CheckCircle2 size={12} />
                                <span>Complete</span>
                              </button>
                              <button
                                type="button"
                                className="proc-btn proc-btn--xs proc-btn--secondary"
                                onClick={() => {
                                  setSelectedItem(item);
                                  setHoldModalOpen(true);
                                }}
                                title="Put processing on operational hold"
                              >
                                <PauseCircle size={12} />
                                <span>Hold</span>
                              </button>
                            </>
                          ) : item.status === 'On Hold' ? (
                            <button
                              type="button"
                              className="proc-btn proc-btn--xs proc-btn--amber"
                              onClick={() => {
                                setSelectedItem(item);
                                setResumeModalOpen(true);
                              }}
                              title="Resume test processing"
                            >
                              <Play size={12} />
                              <span>Resume</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="proc-btn proc-btn--xs proc-btn--primary"
                              onClick={() => onNavigateTab && onNavigateTab('results', item)}
                              title="Open in Results Entry workstation"
                            >
                              <FileText size={12} />
                              <span>Enter Results</span>
                            </button>
                          )}

                          {/* Dossier Inspection */}
                          <button
                            type="button"
                            className="proc-btn proc-btn--xs proc-btn--secondary"
                            onClick={() => openDossier(item)}
                            title="Inspect full test processing dossier and timeline"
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

        {/* Pagination Bar */}
        {totalCount > 0 && (
          <div className="proc-pagination">
            <span>
              Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} total investigations)
            </span>
            <div className="proc-pagination__btns">
              <button
                type="button"
                className="proc-btn proc-btn--xs proc-btn--secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="proc-btn proc-btn--xs proc-btn--secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Slide-over Dossier Drawer (Section 7) ── */}
      {drawerOpen && (
        <div className="proc-drawer-overlay" onClick={() => setDrawerOpen(false)}>
          <div className="proc-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="proc-drawer__header">
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                  Processing Dossier
                </span>
                <h3 className="proc-drawer__title">
                  {selectedItem?.testName || 'Test Details'}
                </h3>
              </div>
              <button
                type="button"
                className="proc-drawer__close"
                onClick={() => setDrawerOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            {/* Navigation Tabs inside Drawer */}
            <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#fafbfc' }}>
              <button
                type="button"
                style={{
                  flex: 1,
                  padding: '0.75rem 1rem',
                  border: 'none',
                  background: drawerTab === 'overview' ? '#ffffff' : 'transparent',
                  borderBottom: drawerTab === 'overview' ? '2px solid #0891b2' : 'none',
                  fontWeight: drawerTab === 'overview' ? 700 : 500,
                  color: drawerTab === 'overview' ? '#0891b2' : '#64748b',
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                }}
                onClick={() => setDrawerTab('overview')}
              >
                Overview & Specs
              </button>
              <button
                type="button"
                style={{
                  flex: 1,
                  padding: '0.75rem 1rem',
                  border: 'none',
                  background: drawerTab === 'timeline' ? '#ffffff' : 'transparent',
                  borderBottom: drawerTab === 'timeline' ? '2px solid #0891b2' : 'none',
                  fontWeight: drawerTab === 'timeline' ? 700 : 500,
                  color: drawerTab === 'timeline' ? '#0891b2' : '#64748b',
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                }}
                onClick={() => setDrawerTab('timeline')}
              >
                Audit Timeline ({dossierData?.trackingHistory?.length || 0})
              </button>
              <button
                type="button"
                style={{
                  flex: 1,
                  padding: '0.75rem 1rem',
                  border: 'none',
                  background: drawerTab === 'exceptions' ? '#ffffff' : 'transparent',
                  borderBottom: drawerTab === 'exceptions' ? '2px solid #0891b2' : 'none',
                  fontWeight: drawerTab === 'exceptions' ? 700 : 500,
                  color: drawerTab === 'exceptions' ? '#0891b2' : '#64748b',
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                }}
                onClick={() => setDrawerTab('exceptions')}
              >
                Exceptions ({dossierData?.processingExceptions?.length || 0})
              </button>
            </div>

            <div className="proc-drawer__body">
              {dossierLoading ? (
                <div className="proc-loading-block">
                  <div className="proc-spinner" />
                  <span>Loading full laboratory processing dossier...</span>
                </div>
              ) : !dossierData ? (
                <p>No details found.</p>
              ) : drawerTab === 'overview' ? (
                <>
                  {/* A. Patient & Request Information */}
                  <div className="proc-section">
                    <h4 className="proc-section__title">
                      <User size={15} color="#0891b2" />
                      <span>A. Patient & Clinical Request</span>
                    </h4>
                    <div className="proc-dossier-grid">
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Patient Name</span>
                        <span className="proc-dossier-val">
                          {dossierData.patient ? `${dossierData.patient.firstName} ${dossierData.patient.lastName}` : 'Walk-in'}
                        </span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Patient ID / MRN</span>
                        <span className="proc-dossier-val">{dossierData.patient?.patientId || 'N/A'}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Lab Request ID</span>
                        <span className="proc-dossier-val">{dossierData.requestId}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Ordering Physician</span>
                        <span className="proc-dossier-val">
                          {dossierData.doctor ? `Dr. ${dossierData.doctor.firstName} ${dossierData.doctor.lastName}` : 'Physician'}
                        </span>
                      </div>
                      <div className="proc-dossier-item" style={{ gridColumn: 'span 2' }}>
                        <span className="proc-dossier-label">Clinical Indication / Diagnosis</span>
                        <span className="proc-dossier-val">{dossierData.clinicalNotes || 'Routine investigation ordered'}</span>
                      </div>
                    </div>
                  </div>

                  {/* B. Sample Information */}
                  <div className="proc-section">
                    <h4 className="proc-section__title">
                      <Barcode size={15} color="#0891b2" />
                      <span>B. Biological Specimen Logistics</span>
                    </h4>
                    <div className="proc-dossier-grid">
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Sample ID / Barcode</span>
                        <span className="proc-dossier-val">{dossierData.sampleId || 'SMP-PENDING'}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Specimen Type</span>
                        <span className="proc-dossier-val">{dossierData.sampleType || 'Whole Blood'}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Collection Tube Container</span>
                        <span className="proc-dossier-val">{dossierData.sampleContainer || 'Standard Tube'}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Pre-Analytical Quality</span>
                        <span className="proc-dossier-val" style={{ color: '#059669' }}>
                          {dossierData.sampleCondition || 'Acceptable'}
                        </span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Collection Timestamp</span>
                        <span className="proc-dossier-val">
                          {dossierData.sampleCollectedAt ? new Date(dossierData.sampleCollectedAt).toLocaleString() : 'Pending'}
                        </span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Laboratory Receipt</span>
                        <span className="proc-dossier-val">
                          {dossierData.sampleReceivedAt ? new Date(dossierData.sampleReceivedAt).toLocaleString() : 'Accessioned'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* C. Test Catalog Specifications */}
                  <div className="proc-section">
                    <h4 className="proc-section__title">
                      <SlidersHorizontal size={15} color="#0891b2" />
                      <span>C. Test Catalog Specifications</span>
                    </h4>
                    <div className="proc-dossier-grid">
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Standard Test Code</span>
                        <span className="proc-dossier-val">{dossierData.testCode || 'N/A'}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Diagnostic Category</span>
                        <span className="proc-dossier-val">{dossierData.category || 'General'}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Configured TAT</span>
                        <span className="proc-dossier-val">{dossierData.turnaroundTimeHours || 4} Hours</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Processing Department</span>
                        <span className="proc-dossier-val">Central Diagnostic Laboratory</span>
                      </div>
                      {dossierData.catalogTest?.specialHandling && dossierData.catalogTest.specialHandling !== 'None' && (
                        <div className="proc-dossier-item" style={{ gridColumn: 'span 2', background: '#fffbeb', borderColor: '#fde68a' }}>
                          <span className="proc-dossier-label" style={{ color: '#92400e' }}>Special Specimen Handling</span>
                          <span className="proc-dossier-val" style={{ color: '#92400e' }}>
                            {dossierData.catalogTest.specialHandling}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* D. Processing Information & Analyzer Run */}
                  <div className="proc-section">
                    <h4 className="proc-section__title">
                      <Activity size={15} color="#0891b2" />
                      <span>D. Analyzer Processing Execution</span>
                    </h4>
                    <div className="proc-dossier-grid">
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Processing ID</span>
                        <span className="proc-dossier-val">{dossierData.processingId || 'N/A'}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Current Stage</span>
                        <span className="proc-dossier-val">{dossierData.status}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Assigned Technician</span>
                        <span className="proc-dossier-val">
                          {dossierData.assignedTechnician ? `${dossierData.assignedTechnician.firstName} ${dossierData.assignedTechnician.lastName}` : 'Unassigned'}
                        </span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Analyzer / Instrument</span>
                        <span className="proc-dossier-val">{dossierData.analyzerName || 'Analytical Workstation'}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Reagent Lot #</span>
                        <span className="proc-dossier-val">{dossierData.reagentLot || 'Verified'}</span>
                      </div>
                      <div className="proc-dossier-item">
                        <span className="proc-dossier-label">Analysis Started</span>
                        <span className="proc-dossier-val">
                          {dossierData.processingStartedAt ? new Date(dossierData.processingStartedAt).toLocaleString() : 'Not Started'}
                        </span>
                      </div>
                    </div>

                    {dossierData.processingHoldReason && (
                      <div style={{ padding: '0.75rem 1rem', background: '#fff7ed', border: '1px solid #ffedd5', borderRadius: '8px', marginTop: '0.5rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#c2410c' }}>Current Hold Reason:</span>
                        <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#9a3412' }}>{dossierData.processingHoldReason}</p>
                      </div>
                    )}
                  </div>
                </>
              ) : drawerTab === 'timeline' ? (
                /* E. Processing Timeline */
                <div className="proc-section">
                  <h4 className="proc-section__title">
                    <Clock size={15} color="#0891b2" />
                    <span>Chronological Audit Trail & Chain of Custody</span>
                  </h4>
                  <div className="proc-timeline" style={{ marginTop: '0.75rem' }}>
                    {(dossierData.trackingHistory || []).map((step, idx) => (
                      <div key={idx} className="proc-timeline-item">
                        <div className="proc-timeline-dot" />
                        <div className="proc-timeline-content">
                          <span className="proc-timeline-stage">{step.stage || step.status}</span>
                          <span className="proc-timeline-meta">
                            {new Date(step.timestamp).toLocaleString()} • {step.performerName || 'Laboratory Staff'} ({step.performerRole || 'Staff'})
                          </span>
                          {step.location && (
                            <span style={{ fontSize: '0.75rem', color: '#0891b2' }}>
                              Location: {step.location}
                            </span>
                          )}
                          {step.notes && (
                            <div className="proc-timeline-notes">{step.notes}</div>
                          )}
                          {step.reason && (
                            <div className="proc-timeline-notes" style={{ borderLeftColor: '#dc2626' }}>
                              <strong>Reason:</strong> {step.reason}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                /* Exceptions & Reprocessing History */
                <div className="proc-section">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <h4 className="proc-section__title" style={{ border: 'none', padding: 0 }}>
                      <AlertTriangle size={15} color="#ea580c" />
                      <span>Operational Exceptions ({dossierData.processingExceptions?.length || 0})</span>
                    </h4>
                    <button
                      type="button"
                      className="proc-btn proc-btn--xs proc-btn--secondary"
                      onClick={() => setExceptionModalOpen(true)}
                    >
                      + Log Exception
                    </button>
                  </div>

                  {(dossierData.processingExceptions || []).length === 0 ? (
                    <div style={{ padding: '2rem', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', color: '#64748b' }}>
                      <CheckCircle2 size={32} color="#10b981" style={{ margin: '0 auto 0.5rem' }} />
                      <p style={{ margin: 0, fontWeight: 600 }}>Zero Operational Exceptions</p>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.8125rem' }}>Specimen has run through analytical workstations without reported defects.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.75rem' }}>
                      {dossierData.processingExceptions.map((exc, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: '0.85rem 1rem',
                            borderRadius: '8px',
                            border: '1px solid #fed7aa',
                            background: '#fffaf5',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.875rem', color: '#9a3412' }}>
                              {exc.exceptionType}
                            </span>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: exc.status === 'Resolved' ? '#059669' : '#ea580c' }}>
                              {exc.status}
                            </span>
                          </div>
                          <p style={{ margin: '0.35rem 0', fontSize: '0.85rem', color: '#334155' }}>{exc.description}</p>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            Reported by {exc.reportedByName || 'Staff'} on {new Date(exc.reportedAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Reprocessing Attempts */}
                  <div style={{ marginTop: '1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <h4 className="proc-section__title" style={{ border: 'none', padding: 0 }}>
                        <RotateCcw size={15} color="#0891b2" />
                        <span>Repeat Processing History ({dossierData.reprocessingHistory?.length || 0})</span>
                      </h4>
                      <button
                        type="button"
                        className="proc-btn proc-btn--xs proc-btn--secondary"
                        onClick={() => setReprocessModalOpen(true)}
                      >
                        + Repeat Assay
                      </button>
                    </div>

                    {(dossierData.reprocessingHistory || []).length === 0 ? (
                      <p style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: '0.5rem' }}>
                        First analytical run. No previous repeat attempts.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.75rem' }}>
                        {dossierData.reprocessingHistory.map((rep, idx) => (
                          <div key={idx} style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: '#0f172a' }}>
                              Reprocessing Attempt #{rep.attemptNumber}
                            </div>
                            <p style={{ margin: '0.2rem 0', fontSize: '0.8125rem', color: '#334155' }}>
                              <strong>Reason:</strong> {rep.reason}
                            </p>
                            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                              Authorized by {rep.requestedByName || 'Supervisor'} on {new Date(rep.requestedAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Footer Actions */}
            <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="proc-btn proc-btn--xs proc-btn--secondary"
                  onClick={() => setAssignModalOpen(true)}
                >
                  <UserCheck size={12} />
                  <span>Assign</span>
                </button>
                {selectedItem?.status === 'Processing' && (
                  <button
                    type="button"
                    className="proc-btn proc-btn--xs proc-btn--secondary"
                    onClick={() => setHoldModalOpen(true)}
                  >
                    <PauseCircle size={12} />
                    <span>Hold</span>
                  </button>
                )}
                {selectedItem?.status === 'On Hold' && (
                  <button
                    type="button"
                    className="proc-btn proc-btn--xs proc-btn--amber"
                    onClick={() => setResumeModalOpen(true)}
                  >
                    <Play size={12} />
                    <span>Resume</span>
                  </button>
                )}
              </div>

              {selectedItem?.status === 'Processing' ? (
                <button
                  type="button"
                  className="proc-btn proc-btn--emerald"
                  onClick={() => setCompleteModalOpen(true)}
                >
                  <CheckCircle2 size={15} />
                  <span>Complete Run</span>
                </button>
              ) : selectedItem?.status === 'Result Pending' || selectedItem?.status === 'Processing Completed' ? (
                <button
                  type="button"
                  className="proc-btn proc-btn--primary"
                  onClick={() => {
                    setDrawerOpen(false);
                    if (onNavigateTab) onNavigateTab('results', selectedItem);
                  }}
                >
                  <FileText size={15} />
                  <span>Enter Results</span>
                </button>
              ) : selectedItem?.status !== 'Verified' && selectedItem?.status !== 'Completed' ? (
                <button
                  type="button"
                  className="proc-btn proc-btn--primary"
                  onClick={() => setStartModalOpen(true)}
                >
                  <Play size={15} />
                  <span>Start Run</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Start Processing Run ── */}
      {startModalOpen && selectedItem && (
        <div className="proc-modal-overlay" onClick={() => setStartModalOpen(false)}>
          <div className="proc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="proc-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Play size={18} color="#0891b2" />
                <h3 className="proc-modal__title">Initiate Analyzer Run</h3>
              </div>
              <button
                type="button"
                className="proc-modal__close"
                onClick={() => setStartModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="proc-modal__body">
              <div style={{ padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ color: '#64748b' }}>Sample ID:</span>
                  <span style={{ fontWeight: 700 }}>{selectedItem.sampleId || selectedItem.requestId}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ color: '#64748b' }}>Test Name:</span>
                  <span style={{ fontWeight: 700 }}>{selectedItem.testName}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Specimen / Container:</span>
                  <span style={{ fontWeight: 600 }}>{selectedItem.sampleType} ({selectedItem.sampleContainer})</span>
                </div>
              </div>

              {/* Analyzer Select */}
              <div className="proc-form-group">
                <label className="proc-form-label">Analytical Instrument / Workstation</label>
                <select
                  className="proc-form-select"
                  value={selectedAnalyzer}
                  onChange={(e) => setSelectedAnalyzer(e.target.value)}
                >
                  {COMMON_ANALYZERS.map((a, i) => (
                    <option key={i} value={a}>{a}</option>
                  ))}
                </select>
              </div>

              {/* Reagent Lot */}
              <div className="proc-form-group">
                <label className="proc-form-label">Reagent Lot & Pack Identifier</label>
                <input
                  type="text"
                  className="proc-form-input"
                  value={reagentLot}
                  onChange={(e) => setReagentLot(e.target.value)}
                  placeholder="e.g. LOT-2026-CH04"
                />
              </div>

              {/* Calibration Checkbox */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                <input
                  type="checkbox"
                  id="chk-calib"
                  checked={calibrationChecked}
                  onChange={(e) => setCalibrationChecked(e.target.checked)}
                />
                <label htmlFor="chk-calib" style={{ fontSize: '0.8125rem', color: '#334155', cursor: 'pointer' }}>
                  Instrument calibration & internal quality controls (IQC) verified within +/- 2 SD
                </label>
              </div>

              {/* Notes */}
              <div className="proc-form-group">
                <label className="proc-form-label">Workstation Notes (Optional)</label>
                <textarea
                  className="proc-form-textarea"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Specimen loaded on rack position #14. Assay run started..."
                />
              </div>
            </div>

            <div className="proc-modal__footer">
              <button
                type="button"
                className="proc-btn proc-btn--secondary"
                onClick={() => setStartModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="proc-btn proc-btn--primary"
                onClick={handleStartProcessing}
                disabled={actionLoading}
              >
                <Play size={14} />
                <span>{actionLoading ? 'Starting Run...' : 'Initiate Run'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Complete Processing Run ── */}
      {completeModalOpen && selectedItem && (
        <div className="proc-modal-overlay" onClick={() => setCompleteModalOpen(false)}>
          <div className="proc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="proc-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <CheckCircle2 size={18} color="#10b981" />
                <h3 className="proc-modal__title">Complete Analytical Run</h3>
              </div>
              <button
                type="button"
                className="proc-modal__close"
                onClick={() => setCompleteModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="proc-modal__body">
              <p style={{ margin: 0, fontSize: '0.875rem', color: '#334155', lineHeight: 1.5 }}>
                Confirm analyzer run completion for specimen{' '}
                <strong>{selectedItem.sampleId || selectedItem.requestId}</strong> ({selectedItem.testName}).
                This will transition the investigation to <strong>Results Entry</strong> workstation.
              </p>

              <div className="proc-form-group">
                <label className="proc-form-label">Analytical Run Observations & Quality Check</label>
                <textarea
                  className="proc-form-textarea"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Photometric assay completed normally without sample clotting or dilution. Quality controls within established limits..."
                />
              </div>
            </div>

            <div className="proc-modal__footer">
              <button
                type="button"
                className="proc-btn proc-btn--secondary"
                onClick={() => setCompleteModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="proc-btn proc-btn--emerald"
                onClick={handleCompleteProcessing}
                disabled={actionLoading}
              >
                <CheckCircle2 size={14} />
                <span>{actionLoading ? 'Finalizing...' : 'Complete & Open Results'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Assign / Reassign Technician (Section 5) ── */}
      {assignModalOpen && selectedItem && (
        <div className="proc-modal-overlay" onClick={() => setAssignModalOpen(false)}>
          <div className="proc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="proc-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <UserCheck size={18} color="#0891b2" />
                <h3 className="proc-modal__title">Assign Laboratory Technician</h3>
              </div>
              <button
                type="button"
                className="proc-modal__close"
                onClick={() => setAssignModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="proc-modal__body">
              <p style={{ margin: 0, fontSize: '0.875rem', color: '#334155' }}>
                Select an authorized laboratory technician to oversee analysis for{' '}
                <strong>{selectedItem.testName}</strong> ({selectedItem.sampleId || selectedItem.requestId}).
              </p>

              <div className="proc-form-group">
                <label className="proc-form-label">Laboratory Staff Member</label>
                <select
                  className="proc-form-select"
                  value={selectedTechId}
                  onChange={(e) => setSelectedTechId(e.target.value)}
                >
                  <option value="">-- Choose Active Technician --</option>
                  {technicians.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.firstName} {t.lastName} ({t.specialization || 'Lab Technician'}) — {t.activeWorkload != null ? `${t.activeWorkload} active runs` : 'Available'}
                    </option>
                  ))}
                </select>
              </div>

              {selectedItem.assignedTechnician && (
                <div className="proc-form-group">
                  <label className="proc-form-label">Reassignment Justification</label>
                  <input
                    type="text"
                    className="proc-form-input"
                    value={reassignmentReason}
                    onChange={(e) => setReassignmentReason(e.target.value)}
                    placeholder="e.g. Shift handover, analyzer specialization"
                  />
                </div>
              )}

              <div className="proc-form-group">
                <label className="proc-form-label">Assignment Instructions (Optional)</label>
                <textarea
                  className="proc-form-textarea"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Priority STAT specimen. Please prioritize on biochemistry line #2..."
                />
              </div>
            </div>

            <div className="proc-modal__footer">
              <button
                type="button"
                className="proc-btn proc-btn--secondary"
                onClick={() => setAssignModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="proc-btn proc-btn--primary"
                onClick={handleAssignTechnician}
                disabled={actionLoading || !selectedTechId}
              >
                <UserCheck size={14} />
                <span>{actionLoading ? 'Assigning...' : 'Confirm Assignment'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Place On Hold (Section 9) ── */}
      {holdModalOpen && selectedItem && (
        <div className="proc-modal-overlay" onClick={() => setHoldModalOpen(false)}>
          <div className="proc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="proc-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <PauseCircle size={18} color="#ea580c" />
                <h3 className="proc-modal__title">Place Processing On Hold</h3>
              </div>
              <button
                type="button"
                className="proc-modal__close"
                onClick={() => setHoldModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="proc-modal__body">
              <p style={{ margin: 0, fontSize: '0.875rem', color: '#9a3412', background: '#fff7ed', padding: '0.65rem 0.85rem', borderRadius: '6px', border: '1px solid #fed7aa' }}>
                Suspending analysis will pause turnaround-time tracking and notify the laboratory supervisor. A mandatory justification is required.
              </p>

              <div className="proc-form-group">
                <label className="proc-form-label">Mandatory Hold Reason</label>
                <select
                  className="proc-form-select"
                  value={holdReason}
                  onChange={(e) => setHoldReason(e.target.value)}
                >
                  {HOLD_REASONS.map((r, i) => (
                    <option key={i} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {holdReason === 'Other operational hold' && (
                <div className="proc-form-group">
                  <label className="proc-form-label">Specific Hold Explanation</label>
                  <input
                    type="text"
                    className="proc-form-input"
                    value={customHoldReason}
                    onChange={(e) => setCustomHoldReason(e.target.value)}
                    placeholder="Provide specific clinical or technical reason..."
                  />
                </div>
              )}

              <div className="proc-form-group">
                <label className="proc-form-label">Additional Action Notes</label>
                <textarea
                  className="proc-form-textarea"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Reagent pack #402 empty; waiting for cold storage delivery..."
                />
              </div>
            </div>

            <div className="proc-modal__footer">
              <button
                type="button"
                className="proc-btn proc-btn--secondary"
                onClick={() => setHoldModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="proc-btn proc-btn--amber"
                onClick={handleHoldProcessing}
                disabled={actionLoading}
              >
                <PauseCircle size={14} />
                <span>{actionLoading ? 'Suspending...' : 'Place On Hold'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Resume Processing ── */}
      {resumeModalOpen && selectedItem && (
        <div className="proc-modal-overlay" onClick={() => setResumeModalOpen(false)}>
          <div className="proc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="proc-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Play size={18} color="#059669" />
                <h3 className="proc-modal__title">Resume Test Processing</h3>
              </div>
              <button
                type="button"
                className="proc-modal__close"
                onClick={() => setResumeModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="proc-modal__body">
              <p style={{ margin: 0, fontSize: '0.875rem', color: '#334155' }}>
                Confirm hold conditions have been resolved for{' '}
                <strong>{selectedItem.testName}</strong> ({selectedItem.sampleId || selectedItem.requestId}).
              </p>

              <div className="proc-form-group">
                <label className="proc-form-label">Resolution Notes</label>
                <textarea
                  className="proc-form-textarea"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Reagent replenished and recalibrated. Resuming photometric analysis..."
                />
              </div>
            </div>

            <div className="proc-modal__footer">
              <button
                type="button"
                className="proc-btn proc-btn--secondary"
                onClick={() => setResumeModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="proc-btn proc-btn--emerald"
                onClick={handleResumeProcessing}
                disabled={actionLoading}
              >
                <Play size={14} />
                <span>{actionLoading ? 'Resuming...' : 'Resume Analysis'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Log Operational Exception (Section 9) ── */}
      {exceptionModalOpen && selectedItem && (
        <div className="proc-modal-overlay" onClick={() => setExceptionModalOpen(false)}>
          <div className="proc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="proc-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertTriangle size={18} color="#ea580c" />
                <h3 className="proc-modal__title">Log Operational Exception</h3>
              </div>
              <button
                type="button"
                className="proc-modal__close"
                onClick={() => setExceptionModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="proc-modal__body">
              <div className="proc-form-group">
                <label className="proc-form-label">Exception Category</label>
                <select
                  className="proc-form-select"
                  value={exceptionType}
                  onChange={(e) => setExceptionType(e.target.value)}
                >
                  {EXCEPTION_TYPES.map((t, i) => (
                    <option key={i} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="proc-form-group">
                <label className="proc-form-label">Severity Level</label>
                <select
                  className="proc-form-select"
                  value={exceptionSeverity}
                  onChange={(e) => setExceptionSeverity(e.target.value)}
                >
                  <option value="Low">Low (Informational / Minor deviation)</option>
                  <option value="Medium">Medium (Attention required)</option>
                  <option value="High">High (Analysis impacted)</option>
                  <option value="Critical">Critical (Immediate shutdown / supervisor intervention)</option>
                </select>
              </div>

              <div className="proc-form-group">
                <label className="proc-form-label">Detailed Description</label>
                <textarea
                  className="proc-form-textarea"
                  rows={3}
                  value={exceptionDesc}
                  onChange={(e) => setExceptionDesc(e.target.value)}
                  placeholder="Detail the operational malfunction, reagent lot problem, or specimen issue..."
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input
                  type="checkbox"
                  id="chk-hold-exc"
                  checked={placeHoldWithException}
                  onChange={(e) => setPlaceHoldWithException(e.target.checked)}
                />
                <label htmlFor="chk-hold-exc" style={{ fontSize: '0.8125rem', color: '#334155', cursor: 'pointer' }}>
                  Automatically place this test run ON HOLD until exception is resolved
                </label>
              </div>
            </div>

            <div className="proc-modal__footer">
              <button
                type="button"
                className="proc-btn proc-btn--secondary"
                onClick={() => setExceptionModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="proc-btn proc-btn--amber"
                onClick={handleRecordException}
                disabled={actionLoading || !exceptionDesc.trim()}
              >
                <AlertTriangle size={14} />
                <span>{actionLoading ? 'Logging...' : 'Log Exception'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Repeat Processing / Reprocess (Section 10) ── */}
      {reprocessModalOpen && selectedItem && (
        <div className="proc-modal-overlay" onClick={() => setReprocessModalOpen(false)}>
          <div className="proc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="proc-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <RotateCcw size={18} color="#0891b2" />
                <h3 className="proc-modal__title">Authorize Repeat Assay / Reprocessing</h3>
              </div>
              <button
                type="button"
                className="proc-modal__close"
                onClick={() => setReprocessModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="proc-modal__body">
              <p style={{ margin: 0, fontSize: '0.875rem', color: '#334155', lineHeight: 1.5 }}>
                Initiating a repeat run will preserve all previous assay timestamps and tracking events into an audited reprocessing archive while resetting the analyzer worklist position for a clean repeat run.
              </p>

              <div className="proc-form-group">
                <label className="proc-form-label">Mandatory Reprocessing Justification</label>
                <input
                  type="text"
                  className="proc-form-input"
                  value={reprocessReason}
                  onChange={(e) => setReprocessReason(e.target.value)}
                  placeholder="e.g. Analyzer photometric error code #41, QC out-of-range"
                />
              </div>

              <div className="proc-form-group">
                <label className="proc-form-label">Supervisory / Quality Notes</label>
                <textarea
                  className="proc-form-textarea"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Authorized by senior clinical biochemist. Reagent re-primed..."
                />
              </div>
            </div>

            <div className="proc-modal__footer">
              <button
                type="button"
                className="proc-btn proc-btn--secondary"
                onClick={() => setReprocessModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="proc-btn proc-btn--primary"
                onClick={handleReprocess}
                disabled={actionLoading || !reprocessReason.trim()}
              >
                <RotateCcw size={14} />
                <span>{actionLoading ? 'Initiating...' : 'Authorize Repeat Run'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
