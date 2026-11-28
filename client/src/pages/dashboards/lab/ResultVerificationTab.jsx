/**
 * Laboratory Diagnostics — Result Verification Workstation Tab
 * 
 * Clinical authorization and diagnostic sign-off module:
 * - 7 Live database-backed summary KPI cards with click-to-filter
 * - Complete worklist table with multi-criteria search, filters, sorting, and pagination
 * - Slide-over review dossier drawer with patient demographics, test parameters, and audit timeline
 * - Authorized clinical actions: Verify & Sign-Off, Reject, Return for Correction, and Clinical Amendment
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  XCircle,
  RefreshCw,
  Search,
  Filter,
  Eye,
  X,
  Barcode,
  Calendar,
  Clock,
  User,
  FlaskConical,
  FileText,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ArrowRight,
  Edit3,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './ResultVerificationTab.css';

export default function ResultVerificationTab({ onNavigateTab }) {
  // ── Worklist State ──
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // ── 7 Live Database KPI Counters ──
  const [summary, setSummary] = useState({
    awaitingVerification: 0,
    highPriority: 0,
    criticalResults: 0,
    underReview: 0,
    verifiedResults: 0,
    rejectedResults: 0,
    returnedForCorrection: 0,
  });

  // ── Filters & Pagination State ──
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('awaiting'); // 'awaiting' | 'verified' | 'rejected' | 'returned' | 'critical' | 'all'
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [flagFilter, setFlagFilter] = useState('All');
  const [sortBy, setSortBy] = useState('resultsEnteredAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // ── Detailed Review Dossier Drawer ──
  const [selectedResult, setSelectedResult] = useState(null);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierCatalog, setDossierCatalog] = useState(null);

  // ── Action Modals State ──
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [amendModalOpen, setAmendModalOpen] = useState(false);

  // Modal Form Inputs
  const [verificationNotes, setVerificationNotes] = useState('Clinical findings reviewed, verified and approved.');
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionComments, setRejectionComments] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [parameterNotes, setParameterNotes] = useState('');
  const [amendmentReason, setAmendmentReason] = useState('');
  const [amendedParameters, setAmendedParameters] = useState([]);
  const [actionLoading, setActionLoading] = useState(false);

  // Lifecycle guards to prevent duplicate concurrent calls and unmount issues
  const isMountedRef = useRef(true);
  const isFetchingRef = useRef(false);

  /**
   * Fetches the verification queue and live KPI summary metrics from backend
   */
  const fetchQueue = useCallback(async (isManualRefresh = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setLoading(true);
    setFetchError(null);

    try {
      const params = {
        search: searchQuery.trim(),
        status: statusFilter,
        priority: priorityFilter !== 'All' ? priorityFilter : undefined,
        category: categoryFilter !== 'All' ? categoryFilter : undefined,
        flag: flagFilter !== 'All' ? flagFilter : undefined,
        sortBy,
        sortOrder,
        page: currentPage,
        limit: 10,
      };

      const res = await labService.getVerificationQueue(params);
      if (!isMountedRef.current) return;

      const rawData = res?.data ?? res;
      const list = Array.isArray(rawData) ? rawData : (res?.data?.data || []);

      setQueue(list);
      setTotalCount(res?.total ?? list.length);
      setTotalPages(res?.totalPages ?? Math.max(1, Math.ceil((res?.total || list.length) / 10)));

      if (res?.summary) {
        setSummary(res.summary);
      }

      if (isManualRefresh) {
        setFeedback({
          type: 'success',
          message: `Queue refreshed (${list.length} record${list.length === 1 ? '' : 's'}).`,
        });
      }
    } catch (err) {
      console.error('Failed to load verification queue:', err);
      if (isMountedRef.current) {
        const msg = err?.response?.data?.message || err?.message || 'Unable to load verification queue.';
        setFetchError(msg);
        setFeedback({ type: 'error', message: msg });
      }
    } finally {
      isFetchingRef.current = false;
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [searchQuery, statusFilter, priorityFilter, categoryFilter, flagFilter, sortBy, sortOrder, currentPage]);

  useEffect(() => {
    isMountedRef.current = true;
    fetchQueue();
    return () => {
      isMountedRef.current = false;
    };
  }, [fetchQueue]);

  /**
   * Opens detailed review dossier for selected test order
   */
  const handleOpenDossier = async (item) => {
    setSelectedResult(item);
    setDossierLoading(true);
    setDossierCatalog(null);

    try {
      const res = await labService.getVerificationDetails(item._id);
      if (isMountedRef.current && res?.data) {
        setSelectedResult(res.data);
        if (res.catalog) {
          setDossierCatalog(res.catalog);
        }
      }
    } catch (err) {
      console.warn('Unable to fetch extended verification details, using cached queue record:', err);
    } finally {
      if (isMountedRef.current) {
        setDossierLoading(false);
      }
    }
  };

  /**
   * Action A: Verify and Sign Off
   */
  const handleVerify = async () => {
    if (!selectedResult || actionLoading) return;
    setActionLoading(true);

    try {
      const res = await labService.verifyResult(selectedResult._id, {
        verificationNotes,
      });

      setFeedback({
        type: 'success',
        message: 'Investigation result clinically verified and signed off for official reporting.',
      });

      setVerifyModalOpen(false);
      setSelectedResult(null);
      fetchQueue(false);

      if (typeof onNavigateTab === 'function') {
        onNavigateTab('reports', res.data);
      }
    } catch (err) {
      console.error('Verification error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Failed to verify result.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  /**
   * Action B: Reject Result
   */
  const handleReject = async () => {
    if (!selectedResult || !rejectionReason.trim() || actionLoading) return;
    setActionLoading(true);

    try {
      await labService.rejectResult(selectedResult._id, {
        reason: rejectionReason.trim(),
        comments: rejectionComments.trim(),
      });

      setFeedback({
        type: 'success',
        message: 'Result rejected and recorded in clinical audit history.',
      });

      setRejectModalOpen(false);
      setRejectionReason('');
      setRejectionComments('');
      setSelectedResult(null);
      fetchQueue(false);
    } catch (err) {
      console.error('Rejection error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Failed to reject result.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  /**
   * Action C: Return for Correction
   */
  const handleReturn = async () => {
    if (!selectedResult || !returnReason.trim() || actionLoading) return;
    setActionLoading(true);

    try {
      await labService.returnResult(selectedResult._id, {
        reason: returnReason.trim(),
        parameterNotes: parameterNotes.trim(),
      });

      setFeedback({
        type: 'success',
        message: 'Result returned to technician for parameter correction.',
      });

      setReturnModalOpen(false);
      setReturnReason('');
      setParameterNotes('');
      setSelectedResult(null);
      fetchQueue(false);
    } catch (err) {
      console.error('Return error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Failed to return result.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  /**
   * Action D: Clinical Amendment
   */
  const handleOpenAmendModal = () => {
    if (!selectedResult) return;
    setAmendmentReason('');
    setAmendedParameters(
      (selectedResult.results || []).map((r) => ({
        parameter: r.parameter,
        result: r.result,
        unit: r.unit || '',
        referenceRange: r.referenceRange || '',
        flag: r.flag || 'Normal',
        method: r.method || '',
      }))
    );
    setAmendModalOpen(true);
  };

  const handleAmend = async () => {
    if (!selectedResult || !amendmentReason.trim() || actionLoading) return;
    setActionLoading(true);

    try {
      const res = await labService.amendResult(selectedResult._id, {
        reason: amendmentReason.trim(),
        results: amendedParameters,
        verificationNotes: `Clinically amended: ${amendmentReason.trim()}`,
      });

      setFeedback({
        type: 'success',
        message: res.message || 'Diagnostic report successfully amended with clinical addendum.',
      });

      setAmendModalOpen(false);
      setAmendmentReason('');
      setSelectedResult(res.data);
      fetchQueue(false);
    } catch (err) {
      console.error('Amendment error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Failed to amend result.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('awaiting');
    setPriorityFilter('All');
    setCategoryFilter('All');
    setFlagFilter('All');
    setCurrentPage(1);
  };

  return (
    <div className="verification-container">
      {/* ── Page Header ── */}
      <div className="lab-header">
        <div className="lab-header-left">
          <div className="lab-header-badge">
            <ShieldCheck size={13} />
            <span>CLINICAL AUTHORIZATION WORKSTATION</span>
          </div>
          <h1 className="lab-header-title">Result Verification</h1>
          <p className="lab-header-subtitle">
            Review recorded parameters, confirm diagnostic consistency, sign off official reports, or return for correction.
          </p>
        </div>
        <div className="lab-header-actions">
          </div>
      </div>

      {feedback && (
        <div className={`lab-alert lab-alert--${feedback.type}`} style={{ marginBottom: '1.25rem' }}>
          {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{feedback.message}</span>
          <button
            type="button"
            className="lab-alert-close"
            onClick={() => setFeedback(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── 7 Live Database KPI Summary Cards ── */}
      <div className="verification-kpi-grid">
        {/* 1. Awaiting Verification */}
        <div
          className={`verification-kpi-card verification-kpi-card--awaiting ${statusFilter === 'awaiting' ? 'verification-kpi-card--active' : ''}`}
          onClick={() => { setStatusFilter('awaiting'); setCurrentPage(1); }}
        >
          <div className="verification-kpi-card__top">
            <span className="verification-kpi-card__label">Awaiting Verification</span>
            <div className="verification-kpi-card__icon">
              <Clock size={18} />
            </div>
          </div>
          <div className="verification-kpi-card__val">{summary.awaitingVerification}</div>
          <div className="verification-kpi-card__sub">Pending clinical review</div>
        </div>

        {/* 2. High Priority */}
        <div
          className={`verification-kpi-card verification-kpi-card--urgent ${statusFilter === 'urgent' ? 'verification-kpi-card--active' : ''}`}
          onClick={() => { setStatusFilter('urgent'); setCurrentPage(1); }}
        >
          <div className="verification-kpi-card__top">
            <span className="verification-kpi-card__label">High Priority</span>
            <div className="verification-kpi-card__icon">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="verification-kpi-card__val">{summary.highPriority}</div>
          <div className="verification-kpi-card__sub">STAT & Urgent orders</div>
        </div>

        {/* 3. Critical Attention */}
        <div
          className={`verification-kpi-card verification-kpi-card--critical ${statusFilter === 'critical' ? 'verification-kpi-card--active' : ''}`}
          onClick={() => { setStatusFilter('critical'); setCurrentPage(1); }}
        >
          <div className="verification-kpi-card__top">
            <span className="verification-kpi-card__label">Critical Attention</span>
            <div className="verification-kpi-card__icon">
              <ShieldAlert size={18} />
            </div>
          </div>
          <div className="verification-kpi-card__val">{summary.criticalResults}</div>
          <div className="verification-kpi-card__sub">Panic / STAT thresholds</div>
        </div>

        {/* 4. Under Review */}
        <div
          className={`verification-kpi-card verification-kpi-card--review ${statusFilter === 'under_review' ? 'verification-kpi-card--active' : ''}`}
          onClick={() => { setStatusFilter('under_review'); setCurrentPage(1); }}
        >
          <div className="verification-kpi-card__top">
            <span className="verification-kpi-card__label">Under Review</span>
            <div className="verification-kpi-card__icon">
              <Eye size={18} />
            </div>
          </div>
          <div className="verification-kpi-card__val">{summary.underReview}</div>
          <div className="verification-kpi-card__sub">Assigned to pathologist</div>
        </div>

        {/* 5. Verified Results */}
        <div
          className={`verification-kpi-card verification-kpi-card--verified ${statusFilter === 'verified' ? 'verification-kpi-card--active' : ''}`}
          onClick={() => { setStatusFilter('verified'); setCurrentPage(1); }}
        >
          <div className="verification-kpi-card__top">
            <span className="verification-kpi-card__label">Verified Results</span>
            <div className="verification-kpi-card__icon">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="verification-kpi-card__val">{summary.verifiedResults}</div>
          <div className="verification-kpi-card__sub">Signed off & report-ready</div>
        </div>

        {/* 6. Rejected Results */}
        <div
          className={`verification-kpi-card verification-kpi-card--rejected ${statusFilter === 'rejected' ? 'verification-kpi-card--active' : ''}`}
          onClick={() => { setStatusFilter('rejected'); setCurrentPage(1); }}
        >
          <div className="verification-kpi-card__top">
            <span className="verification-kpi-card__label">Rejected Results</span>
            <div className="verification-kpi-card__icon">
              <XCircle size={18} />
            </div>
          </div>
          <div className="verification-kpi-card__val">{summary.rejectedResults}</div>
          <div className="verification-kpi-card__sub">Clinically rejected</div>
        </div>

        {/* 7. Returned for Correction */}
        <div
          className={`verification-kpi-card verification-kpi-card--returned ${statusFilter === 'returned' ? 'verification-kpi-card--active' : ''}`}
          onClick={() => { setStatusFilter('returned'); setCurrentPage(1); }}
        >
          <div className="verification-kpi-card__top">
            <span className="verification-kpi-card__label">Returned Correction</span>
            <div className="verification-kpi-card__icon">
              <RotateCcw size={18} />
            </div>
          </div>
          <div className="verification-kpi-card__val">{summary.returnedForCorrection}</div>
          <div className="verification-kpi-card__sub">Sent back to technician</div>
        </div>
      </div>

      {/* ── Filter Toolbar ── */}
      <div className="verification-toolbar">
        <div className="verification-search-wrap">
          <Search size={16} className="verification-search-icon" />
          <input
            type="text"
            className="verification-search-input"
            placeholder="Search by Patient Name, Patient ID, Request ID, Sample ID, Test..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
          />
        </div>

        {/* Status Dropdown */}
        <select
          className="verification-filter-select"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
        >
          <option value="awaiting">Awaiting Verification</option>
          <option value="verified">Verified Results</option>
          <option value="rejected">Rejected Results</option>
          <option value="returned">Returned for Correction</option>
          <option value="critical">Critical Results</option>
          <option value="urgent">High Priority (STAT/Urgent)</option>
          <option value="all">All Verification Records</option>
        </select>

        {/* Priority Filter */}
        <select
          className="verification-filter-select"
          value={priorityFilter}
          onChange={(e) => { setPriorityFilter(e.target.value); setCurrentPage(1); }}
        >
          <option value="All">All Priorities</option>
          <option value="STAT">STAT</option>
          <option value="Urgent">Urgent</option>
          <option value="Routine">Routine</option>
        </select>

        {/* Flag Filter */}
        <select
          className="verification-filter-select"
          value={flagFilter}
          onChange={(e) => { setFlagFilter(e.target.value); setCurrentPage(1); }}
        >
          <option value="All">All Clinical Flags</option>
          <option value="Critical">Critical Only</option>
          <option value="Abnormal">Abnormal (High/Low)</option>
          <option value="Normal">Normal Only</option>
        </select>

        {/* Sort By */}
        <select
          className="verification-filter-select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
        >
          <option value="resultsEnteredAt">Sort: Submission Date</option>
          <option value="priority">Sort: Priority</option>
          <option value="status">Sort: Status</option>
          <option value="createdAt">Sort: Order Date</option>
        </select>

        <button
          type="button"
          className="verification-reset-btn"
          onClick={handleResetFilters}
          title="Reset all filters to defaults"
        >
          <RotateCcw size={13} />
          <span>Reset</span>
        </button>
      </div>

      {/* ── Worklist Table Card ── */}
      <div className="verification-card">
        <div className="verification-card__header">
          <div className="verification-card__title-group">
            <ShieldCheck size={18} className="lab-color-green" />
            <h2 className="verification-card__title">
              {statusFilter === 'verified'
                ? 'Verified Diagnostic Reports'
                : statusFilter === 'rejected'
                  ? 'Rejected Laboratory Investigations'
                  : statusFilter === 'returned'
                    ? 'Investigations Returned for Parameter Correction'
                    : 'Investigations Awaiting Clinical Sign-Off'}
            </h2>
            <span className="verification-badge-count">{totalCount}</span>
          </div>

          <div style={{ fontSize: '0.825rem', color: '#64748b' }}>
            Showing page {currentPage} of {totalPages}
          </div>
        </div>

        <div className="lab-card__body lab-card__body--flush">
          {loading ? (
            <div className="lab-loading-block" style={{ padding: '3.5rem 1rem' }}>
              <div className="lab-spinner" />
              <span>Scanning verification records...</span>
            </div>
          ) : fetchError ? (
            <div className="lab-empty-state" style={{ padding: '3rem 1.5rem' }}>
              <AlertTriangle size={36} style={{ color: '#ef4444', marginBottom: '0.5rem' }} />
              <p className="lab-empty-title" style={{ color: '#991b1b' }}>Failed to Load Verification Queue</p>
              <p className="lab-empty-desc" style={{ color: '#64748b' }}>{fetchError}</p>
              <button
                type="button"
                className="lab-btn lab-btn--sm lab-btn--secondary"
                onClick={() => fetchQueue(true)}
                style={{ marginTop: '0.75rem' }}
              >
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
            </div>
          ) : queue.length === 0 ? (
            <div className="lab-empty-state" style={{ padding: '3.5rem 1.5rem' }}>
              <CheckCircle2 size={42} className="lab-empty-icon lab-color-green" />
              <p className="lab-empty-title">
                {statusFilter === 'awaiting' ? 'Queue Cleared' : 'No Records Found'}
              </p>
              <p className="lab-empty-desc">
                {statusFilter === 'awaiting'
                  ? 'All entered results have been verified and signed off.'
                  : 'No laboratory investigations match the selected filters.'}
              </p>
              {statusFilter !== 'awaiting' && (
                <button
                  type="button"
                  className="lab-btn lab-btn--sm lab-btn--secondary"
                  onClick={handleResetFilters}
                  style={{ marginTop: '0.75rem' }}
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="verification-table-wrap">
              <table className="verification-table">
                <thead>
                  <tr>
                    <th>Request ID</th>
                    <th>Sample ID</th>
                    <th>Patient Demographics</th>
                    <th>Investigation / Panel</th>
                    <th>Priority</th>
                    <th>Entered By</th>
                    <th>Submission Time</th>
                    <th>Clinical Flag</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((item) => {
                    const patientName = item.patient
                      ? `${item.patient.firstName || ''} ${item.patient.lastName || ''}`.trim()
                      : 'Direct Patient';
                    const patientId = item.patient?.patientId || (item.patient?._id ? String(item.patient._id).slice(-6) : 'N/A');
                    const isCritical = item.isCritical || (item.results || []).some((r) => r.flag === 'Critical');
                    const isAbnormal = !isCritical && (item.results || []).some((r) => ['High', 'Low', 'Abnormal'].includes(r.flag));

                    return (
                      <tr key={item._id}>
                        <td>
                          <span className="lab-code-chip">{item.requestId}</span>
                        </td>
                        <td>
                          <span className="lab-barcode-chip">
                            <Barcode size={12} />
                            <span>{item.sampleId || 'SMP-LOG'}</span>
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: 600, color: '#0f172a' }}>{patientName}</span>
                            <span style={{ fontSize: '0.725rem', color: '#64748b' }}>
                              ID: {patientId} {item.patient?.gender ? `• ${item.patient.gender}` : ''}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: 600, color: '#1e293b' }}>{item.testName}</span>
                            <span style={{ fontSize: '0.725rem', color: '#64748b' }}>
                              {item.category || 'Clinical Pathology'} {item.testCode ? `(${item.testCode})` : ''}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className={`verif-pill verif-pill--${(item.priority || 'Routine').toLowerCase()}`}>
                            {item.priority || 'Routine'}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                            {item.resultsEnteredBy
                              ? `${item.resultsEnteredBy.firstName || ''} ${item.resultsEnteredBy.lastName || ''}`.trim()
                              : 'Lab Technician'}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                            {item.resultsEnteredAt
                              ? new Date(item.resultsEnteredAt).toLocaleString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'N/A'}
                          </span>
                        </td>
                        <td>
                          {isCritical ? (
                            <span className="verif-pill verif-pill--stat">CRITICAL</span>
                          ) : isAbnormal ? (
                            <span className="verif-pill verif-pill--urgent">ABNORMAL</span>
                          ) : (
                            <span className="verif-status verif-status--verified">NORMAL</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`verif-status ${
                              item.status === 'Verified'
                                ? 'verif-status--verified'
                                : item.status === 'Rejected'
                                  ? 'verif-status--rejected'
                                  : item.status === 'Returned for Correction'
                                    ? 'verif-status--returned'
                                    : 'verif-status--awaiting'
                            }`}
                          >
                            {item.status || 'Result Pending'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="lab-btn lab-btn--xs lab-btn--secondary"
                            onClick={() => handleOpenDossier(item)}
                          >
                            <Eye size={13} />
                            <span>{item.status === 'Verified' ? 'View Report' : 'Review'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* ── Pagination Controls ── */}
          {totalPages > 1 && (
            <div className="verification-pagination">
              <span>
                Showing {queue.length > 0 ? (currentPage - 1) * 10 + 1 : 0} to{' '}
                {Math.min(currentPage * 10, totalCount)} of {totalCount} records
              </span>

              <div className="verification-page-btns">
                <button
                  type="button"
                  className="verification-page-btn"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1 || loading}
                >
                  <ChevronLeft size={14} style={{ display: 'inline', verticalAlign: 'middle' }} />
                  <span>Previous</span>
                </button>

                <span style={{ margin: '0 0.5rem', fontWeight: 600, color: '#334155' }}>
                  {currentPage} / {totalPages}
                </span>

                <button
                  type="button"
                  className="verification-page-btn"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages || loading}
                >
                  <span>Next</span>
                  <ChevronRight size={14} style={{ display: 'inline', verticalAlign: 'middle' }} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Slide-Over Dossier Drawer: Review Findings & Authorize ── */}
      {selectedResult && (
        <div className="verif-drawer-overlay" onClick={() => setSelectedResult(null)}>
          <div className="verif-drawer" onClick={(e) => e.stopPropagation()}>
            {/* Drawer Header */}
            <div className="verif-drawer__header">
              <div>
                <div className="lab-header-badge">INVESTIGATION FINDINGS DOSSIER</div>
                <h3 className="verif-drawer__title">{selectedResult.testName}</h3>
                <div className="verif-drawer__sub">
                  Order: <strong>{selectedResult.requestId}</strong> | Specimen:{' '}
                  <strong>{selectedResult.sampleId || 'N/A'}</strong> | Status:{' '}
                  <strong>{selectedResult.status}</strong>
                </div>
              </div>
              <button
                type="button"
                className="lab-drawer__close"
                onClick={() => setSelectedResult(null)}
              >
                <X size={18} />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="verif-drawer__body">
              {dossierLoading ? (
                <div className="lab-loading-block" style={{ padding: '2rem 1rem' }}>
                  <div className="lab-spinner" />
                  <span>Loading full clinical dossier...</span>
                </div>
              ) : (
                <>
                  {/* Critical Alert Warning Banner */}
                  {(selectedResult.isCritical || (selectedResult.results || []).some((r) => r.flag === 'Critical')) && (
                    <div className="lab-alert lab-alert--critical" style={{ marginBottom: '1.25rem' }}>
                      <ShieldAlert size={20} />
                      <div>
                        <strong>STAT CRITICAL ALERT:</strong> One or more parameter values violate panic thresholds.
                        Verify immediate clinical notification has been dispatched to ordering physician.
                      </div>
                    </div>
                  )}

                  {/* Section 1: Clinical & Specimen Details */}
                  <div className="verif-dossier-section">
                    <div className="verif-dossier-section__header">
                      <User size={15} />
                      <span>Patient & Order Demographics</span>
                    </div>
                    <div className="verif-dossier-grid">
                      <div className="verif-dossier-item">
                        <span className="verif-dossier-item__label">Patient Name</span>
                        <span className="verif-dossier-item__val">
                          {selectedResult.patient
                            ? `${selectedResult.patient.firstName || ''} ${selectedResult.patient.lastName || ''}`.trim()
                            : 'Direct Patient'}
                        </span>
                      </div>
                      <div className="verif-dossier-item">
                        <span className="verif-dossier-item__label">Patient ID</span>
                        <span className="verif-dossier-item__val">
                          {selectedResult.patient?.patientId || (selectedResult.patient?._id ? String(selectedResult.patient._id).slice(-6) : 'N/A')}
                        </span>
                      </div>
                      <div className="verif-dossier-item">
                        <span className="verif-dossier-item__label">Age & Gender</span>
                        <span className="verif-dossier-item__val">
                          {selectedResult.patient?.gender || 'Unknown'}
                          {selectedResult.patient?.dateOfBirth
                            ? ` (${Math.floor((new Date() - new Date(selectedResult.patient.dateOfBirth)) / (365.25 * 24 * 3600 * 1000))} yrs)`
                            : ''}
                        </span>
                      </div>
                      <div className="verif-dossier-item">
                        <span className="verif-dossier-item__label">Ordering Doctor</span>
                        <span className="verif-dossier-item__val">
                          {selectedResult.doctor
                            ? `Dr. ${selectedResult.doctor.firstName || ''} ${selectedResult.doctor.lastName || ''}`.trim()
                            : 'OPD Walk-in / Direct Order'}
                        </span>
                      </div>
                      <div className="verif-dossier-item">
                        <span className="verif-dossier-item__label">Department</span>
                        <span className="verif-dossier-item__val">{selectedResult.category || 'Clinical Pathology'}</span>
                      </div>
                      <div className="verif-dossier-item">
                        <span className="verif-dossier-item__label">Specimen Type</span>
                        <span className="verif-dossier-item__val">{selectedResult.specimenType || 'Venous Blood'}</span>
                      </div>
                      <div className="verif-dossier-item">
                        <span className="verif-dossier-item__label">Collected At</span>
                        <span className="verif-dossier-item__val">
                          {selectedResult.collectionTime
                            ? new Date(selectedResult.collectionTime).toLocaleString()
                            : 'N/A'}
                        </span>
                      </div>
                      <div className="verif-dossier-item">
                        <span className="verif-dossier-item__label">Result Entered By</span>
                        <span className="verif-dossier-item__val">
                          {selectedResult.resultsEnteredBy
                            ? `${selectedResult.resultsEnteredBy.firstName || ''} ${selectedResult.resultsEnteredBy.lastName || ''}`.trim()
                            : 'Lab Technician'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Parameter-Wise Findings Table */}
                  <div className="verif-dossier-section">
                    <div className="verif-dossier-section__header">
                      <FlaskConical size={15} />
                      <span>Parameter-Wise Diagnostic Findings</span>
                    </div>
                    <div className="lab-table-wrap">
                      <table className="lab-table">
                        <thead>
                          <tr>
                            <th>Parameter</th>
                            <th>Observed Result</th>
                            <th>Unit</th>
                            <th>Configured Range</th>
                            <th>Clinical Flag</th>
                            <th>Method</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(selectedResult.results || []).map((r, idx) => (
                            <tr key={idx}>
                              <td className="lab-text-bold">{r.parameter}</td>
                              <td>
                                <span
                                  className={`lab-result-chip ${
                                    r.flag === 'Critical'
                                      ? 'lab-result-chip--critical'
                                      : r.flag === 'High' || r.flag === 'Low' || r.flag === 'Abnormal'
                                        ? 'lab-result-chip--abnormal'
                                        : 'lab-result-chip--normal'
                                  }`}
                                  style={{ fontWeight: 700 }}
                                >
                                  {r.result}
                                </span>
                              </td>
                              <td>{r.unit || '—'}</td>
                              <td>{r.referenceRange || '—'}</td>
                              <td>
                                <span
                                  className={`verif-pill ${
                                    r.flag === 'Critical'
                                      ? 'verif-pill--stat'
                                      : r.flag === 'High' || r.flag === 'Low' || r.flag === 'Abnormal'
                                        ? 'verif-pill--urgent'
                                        : 'verif-pill--routine'
                                  }`}
                                >
                                  {r.flag}
                                </span>
                              </td>
                              <td style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {r.method || 'Standard Automated'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Section 3: Technical & Physician Notes */}
                  <div className="verif-dossier-section">
                    <div className="verif-dossier-section__header">
                      <FileText size={15} />
                      <span>Laboratory Notes & Observations</span>
                    </div>
                    <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {selectedResult.technicianNotes ? (
                        <div>
                          <strong style={{ fontSize: '0.78rem', color: '#475569' }}>Technician Observations:</strong>
                          <div className="lab-notes-box" style={{ marginTop: '0.25rem' }}>
                            {selectedResult.technicianNotes}
                          </div>
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic' }}>
                          No technician notes recorded.
                        </div>
                      )}

                      {selectedResult.returnReason && (
                        <div>
                          <strong style={{ fontSize: '0.78rem', color: '#dc2626' }}>Previous Correction Rationale:</strong>
                          <div className="lab-notes-box" style={{ marginTop: '0.25rem', borderLeftColor: '#dc2626', background: '#fff5f5' }}>
                            {selectedResult.returnReason}
                          </div>
                        </div>
                      )}

                      {selectedResult.verificationNotes && (
                        <div>
                          <strong style={{ fontSize: '0.78rem', color: '#16a34a' }}>Pathologist Sign-off Remarks:</strong>
                          <div className="lab-notes-box" style={{ marginTop: '0.25rem', borderLeftColor: '#16a34a' }}>
                            {selectedResult.verificationNotes}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section 4: Audit Trail Timeline */}
                  <div className="verif-dossier-section">
                    <div className="verif-dossier-section__header">
                      <Clock size={15} />
                      <span>Clinical Verification & Custody Audit Trail</span>
                    </div>
                    <div className="verif-timeline">
                      {/* Synthesized chronological events */}
                      <div className="verif-timeline-item">
                        <div className="verif-timeline-dot" style={{ background: '#0284c7' }} />
                        <div className="verif-timeline-content">
                          <div className="verif-timeline-top">
                            <span className="verif-timeline-action">Test Order Created</span>
                            <span className="verif-timeline-time">
                              {new Date(selectedResult.createdAt || selectedResult.testDate).toLocaleString()}
                            </span>
                          </div>
                          <div className="verif-timeline-desc">Order {selectedResult.requestId} accessioned</div>
                        </div>
                      </div>

                      {selectedResult.resultsEnteredAt && (
                        <div className="verif-timeline-item">
                          <div className="verif-timeline-dot" style={{ background: '#8b5cf6' }} />
                          <div className="verif-timeline-content">
                            <div className="verif-timeline-top">
                              <span className="verif-timeline-action">Results Recorded</span>
                              <span className="verif-timeline-time">
                                {new Date(selectedResult.resultsEnteredAt).toLocaleString()}
                              </span>
                            </div>
                            <div className="verif-timeline-desc">
                              Parameters entered by{' '}
                              {selectedResult.resultsEnteredBy
                                ? `${selectedResult.resultsEnteredBy.firstName || ''} ${selectedResult.resultsEnteredBy.lastName || ''}`.trim()
                                : 'Technician'}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Dynamic Verification History Events */}
                      {(selectedResult.verificationHistory || []).map((ev, idx) => (
                        <div className="verif-timeline-item" key={idx}>
                          <div
                            className="verif-timeline-dot"
                            style={{
                              background:
                                ev.action === 'VERIFIED'
                                  ? '#16a34a'
                                  : ev.action === 'REJECTED'
                                    ? '#dc2626'
                                    : ev.action === 'RETURNED_FOR_CORRECTION'
                                      ? '#d97706'
                                      : '#0891b2',
                            }}
                          />
                          <div className="verif-timeline-content">
                            <div className="verif-timeline-top">
                              <span className="verif-timeline-action">
                                {ev.action === 'VERIFIED'
                                  ? 'Clinically Verified & Authorized'
                                  : ev.action === 'REJECTED'
                                    ? 'Result Rejected'
                                    : ev.action === 'RETURNED_FOR_CORRECTION'
                                      ? 'Returned for Correction'
                                      : ev.action}
                              </span>
                              <span className="verif-timeline-time">{new Date(ev.timestamp).toLocaleString()}</span>
                            </div>
                            <div className="verif-timeline-desc">
                              {ev.performerName ? `By ${ev.performerName} (${ev.performerRole || 'Verifier'}): ` : ''}
                              {ev.reason || ev.comments || 'No remarks recorded.'}
                            </div>
                          </div>
                        </div>
                      ))}

                      {selectedResult.verifiedAt && (!selectedResult.verificationHistory || selectedResult.verificationHistory.length === 0) && (
                        <div className="verif-timeline-item">
                          <div className="verif-timeline-dot" style={{ background: '#16a34a' }} />
                          <div className="verif-timeline-content">
                            <div className="verif-timeline-top">
                              <span className="verif-timeline-action">Clinically Verified & Published</span>
                              <span className="verif-timeline-time">{new Date(selectedResult.verifiedAt).toLocaleString()}</span>
                            </div>
                            <div className="verif-timeline-desc">{selectedResult.verificationNotes || 'Approved by pathologist'}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Drawer Footer Actions */}
            <div className="verif-drawer__footer">
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {selectedResult.status !== 'Verified' ? (
                  <>
                    <button
                      type="button"
                      className="lab-btn lab-btn--danger"
                      onClick={() => setRejectModalOpen(true)}
                    >
                      <XCircle size={15} />
                      <span>Reject Result</span>
                    </button>
                    <button
                      type="button"
                      className="lab-btn lab-btn--secondary"
                      style={{ color: '#b45309', borderColor: '#fde68a' }}
                      onClick={() => setReturnModalOpen(true)}
                    >
                      <RotateCcw size={15} />
                      <span>Return for Correction</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="lab-btn lab-btn--secondary"
                    onClick={handleOpenAmendModal}
                  >
                    <Edit3 size={15} />
                    <span>Create Clinical Amendment (v{(selectedResult.version || 1) + 1})</span>
                  </button>
                )}
              </div>

              <div>
                {selectedResult.status !== 'Verified' ? (
                  <button
                    type="button"
                    className="lab-btn lab-btn--primary"
                    style={{ background: '#16a34a', borderColor: '#15803d' }}
                    onClick={() => setVerifyModalOpen(true)}
                  >
                    <CheckCircle2 size={16} />
                    <span>Sign-off & Verify Report</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="lab-btn lab-btn--primary"
                    onClick={() => {
                      if (typeof onNavigateTab === 'function') {
                        onNavigateTab('reports', selectedResult);
                      }
                    }}
                  >
                    <FileText size={15} />
                    <span>View Official Report</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal A: Verify & Sign-Off Confirmation ── */}
      {verifyModalOpen && selectedResult && (
        <div className="verif-modal-overlay">
          <div className="verif-modal">
            <div className="verif-modal__header">
              <div className="verif-modal__title-group">
                <CheckCircle2 size={19} className="lab-color-green" />
                <h3 className="verif-modal__title">Clinical Authorization Sign-Off</h3>
              </div>
              <button
                type="button"
                className="lab-modal__close"
                onClick={() => setVerifyModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="verif-modal__body">
              <p style={{ margin: '0 0 1rem', fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                You are clinically authorizing and signing off official diagnostic findings for order{' '}
                <strong>{selectedResult.requestId}</strong> ({selectedResult.testName}).
                This will immediately make the diagnostic report visible to the patient and ordering physician.
              </p>

              <div className="lab-form-group">
                <label className="lab-form-label">Pathologist Sign-off Note / Remarks</label>
                <textarea
                  className="lab-textarea"
                  rows={3}
                  value={verificationNotes}
                  onChange={(e) => setVerificationNotes(e.target.value)}
                  placeholder="e.g. Findings reviewed against clinical history. Normal morphology confirmed..."
                />
              </div>
            </div>

            <div className="verif-modal__footer">
              <button
                type="button"
                className="lab-btn lab-btn--secondary"
                onClick={() => setVerifyModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="lab-btn lab-btn--primary"
                style={{ background: '#16a34a', borderColor: '#15803d' }}
                onClick={handleVerify}
                disabled={actionLoading}
              >
                <CheckCircle2 size={15} />
                <span>{actionLoading ? 'Signing off...' : 'Confirm & Sign Off'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal B: Reject Result Confirmation ── */}
      {rejectModalOpen && selectedResult && (
        <div className="verif-modal-overlay">
          <div className="verif-modal">
            <div className="verif-modal__header">
              <div className="verif-modal__title-group">
                <XCircle size={19} className="lab-color-red" />
                <h3 className="verif-modal__title">Reject Diagnostic Result</h3>
              </div>
              <button
                type="button"
                className="lab-modal__close"
                onClick={() => setRejectModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="verif-modal__body">
              <p style={{ margin: '0 0 1rem', fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                Rejecting order <strong>{selectedResult.requestId}</strong> will mark the findings invalid in the clinical record.
                A mandatory justification reason must be supplied for audit tracking.
              </p>

              <div className="lab-form-group" style={{ marginBottom: '0.85rem' }}>
                <label className="lab-form-label">Clinical Justification Reason *</label>
                <textarea
                  className="lab-textarea"
                  rows={2}
                  placeholder="e.g. Gross hemolysis noted; sample clotted on analyzer run. Specimen integrity compromised."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  required
                />
              </div>

              <div className="lab-form-group">
                <label className="lab-form-label">Additional Review Comments (Optional)</label>
                <textarea
                  className="lab-textarea"
                  rows={2}
                  placeholder="Instructions for recollecting or canceling order..."
                  value={rejectionComments}
                  onChange={(e) => setRejectionComments(e.target.value)}
                />
              </div>
            </div>

            <div className="verif-modal__footer">
              <button
                type="button"
                className="lab-btn lab-btn--secondary"
                onClick={() => setRejectModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="lab-btn lab-btn--danger"
                disabled={!rejectionReason.trim() || actionLoading}
                onClick={handleReject}
              >
                <XCircle size={15} />
                <span>{actionLoading ? 'Rejecting...' : 'Confirm Rejection'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal C: Return for Parameter Correction ── */}
      {returnModalOpen && selectedResult && (
        <div className="verif-modal-overlay">
          <div className="verif-modal">
            <div className="verif-modal__header">
              <div className="verif-modal__title-group">
                <RotateCcw size={19} style={{ color: '#d97706' }} />
                <h3 className="verif-modal__title">Return for Parameter Correction</h3>
              </div>
              <button
                type="button"
                className="lab-modal__close"
                onClick={() => setReturnModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="verif-modal__body">
              <p style={{ margin: '0 0 1rem', fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                Provide clinical instructions for returning order{' '}
                <strong>{selectedResult.requestId}</strong> to the technician for re-test or parameter correction.
              </p>

              <div className="lab-form-group" style={{ marginBottom: '0.85rem' }}>
                <label className="lab-form-label">Correction Rationale *</label>
                <textarea
                  className="lab-textarea"
                  rows={2}
                  placeholder="e.g. Discrepancy between Hemoglobin and RBC count. Repeat run on secondary analyzer..."
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  required
                />
              </div>

              <div className="lab-form-group">
                <label className="lab-form-label">Specific Parameters Requiring Review</label>
                <input
                  type="text"
                  className="lab-input"
                  placeholder="e.g. Hemoglobin, Hematocrit, Platelets"
                  value={parameterNotes}
                  onChange={(e) => setParameterNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="verif-modal__footer">
              <button
                type="button"
                className="lab-btn lab-btn--secondary"
                onClick={() => setReturnModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="lab-btn lab-btn--primary"
                style={{ background: '#d97706', borderColor: '#b45309' }}
                disabled={!returnReason.trim() || actionLoading}
                onClick={handleReturn}
              >
                <RotateCcw size={15} />
                <span>{actionLoading ? 'Returning...' : 'Confirm Return'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal D: Clinical Amendment (for verified results) ── */}
      {amendModalOpen && selectedResult && (
        <div className="verif-modal-overlay">
          <div className="verif-modal" style={{ maxWidth: '680px' }}>
            <div className="verif-modal__header">
              <div className="verif-modal__title-group">
                <Edit3 size={19} className="lab-color-purple" />
                <h3 className="verif-modal__title">Clinical Amendment Addendum</h3>
              </div>
              <button
                type="button"
                className="lab-modal__close"
                onClick={() => setAmendModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="verif-modal__body">
              <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: '#334155' }}>
                Creating version <strong>v{(selectedResult.version || 1) + 1}</strong> addendum for order{' '}
                <strong>{selectedResult.requestId}</strong>. The original verified report will be preserved in the audit archive.
              </p>

              <div className="lab-form-group" style={{ marginBottom: '1rem' }}>
                <label className="lab-form-label">Amendment Clinical Justification *</label>
                <textarea
                  className="lab-textarea"
                  rows={2}
                  placeholder="e.g. Correction of transcript error in Bilirubin post-dilution verification..."
                  value={amendmentReason}
                  onChange={(e) => setAmendmentReason(e.target.value)}
                  required
                />
              </div>

              <div className="lab-table-wrap" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                <table className="lab-table">
                  <thead>
                    <tr>
                      <th>Parameter</th>
                      <th>Adjusted Result</th>
                      <th>Unit</th>
                      <th>Flag</th>
                    </tr>
                  </thead>
                  <tbody>
                    {amendedParameters.map((p, idx) => (
                      <tr key={idx}>
                        <td className="lab-text-bold">{p.parameter}</td>
                        <td>
                          <input
                            type="text"
                            className="lab-input lab-input--sm"
                            value={p.result}
                            onChange={(e) => {
                              const updated = [...amendedParameters];
                              updated[idx].result = e.target.value;
                              setAmendedParameters(updated);
                            }}
                          />
                        </td>
                        <td>{p.unit}</td>
                        <td>
                          <select
                            className="lab-select lab-select--sm"
                            value={p.flag}
                            onChange={(e) => {
                              const updated = [...amendedParameters];
                              updated[idx].flag = e.target.value;
                              setAmendedParameters(updated);
                            }}
                          >
                            <option value="Normal">Normal</option>
                            <option value="Low">Low</option>
                            <option value="High">High</option>
                            <option value="Critical">Critical</option>
                            <option value="Abnormal">Abnormal</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="verif-modal__footer">
              <button
                type="button"
                className="lab-btn lab-btn--secondary"
                onClick={() => setAmendModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="lab-btn lab-btn--primary"
                disabled={!amendmentReason.trim() || actionLoading}
                onClick={handleAmend}
              >
                <CheckCircle2 size={15} />
                <span>{actionLoading ? 'Saving Addendum...' : 'Publish Amended Report'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
