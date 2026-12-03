/**
 * Doctor Clinical Workspace — Leave Tab
 *
 * Full production-grade leave management workstation for attending physicians.
 *
 * Features:
 * - Real leave data retrieved directly from backend /api/v1/doctor/leave endpoints
 * - Accurate summary cards for Pending, Approved, Rejected, Upcoming, and Entitlement balances
 * - Application modal with live appointment conflict pre-checking and half-day options
 * - Detail view with approval remarks, timeline, and appointment conflict lists
 * - Edit and withdrawal/cancellation workflows with schedule unblocking
 * - Strict doctor tenant isolation: authenticated doctor manages only their own leave requests
 */

import { useState, useEffect, useCallback, useMemo } from 'react';

const DEFAULT_LEAVE_TYPES = [
  { type: 'Casual Leave', code: 'CL', defaultDays: 12, description: 'Short notice time off for personal and urgent family matters.' },
  { type: 'Sick Leave', code: 'SL', defaultDays: 10, description: 'Absence due to illness, medical appointments, or physical recovery.' },
  { type: 'Earned Leave', code: 'EL', defaultDays: 15, description: 'Planned annual vacation or earned rest leave.' },
  { type: 'Emergency Leave', code: 'EMG', defaultDays: 5, description: 'Immediate unplanned clinical or family emergency leave.' },
  { type: 'Study/Conference Leave', code: 'CME', defaultDays: 7, description: 'Continuing Medical Education, seminars, or medical conferences.' },
  { type: 'Unpaid Leave', code: 'LWP', defaultDays: 0, description: 'Leave without pay subject to special hospital administration approval.' },
  { type: 'Maternity/Paternity Leave', code: 'MPL', defaultDays: 90, description: 'Parental care leave in accordance with statutory hospital guidelines.' },
  { type: 'Compensatory Off', code: 'COMP', defaultDays: 0, description: 'Compensatory off for working on gazetted hospital holidays or overtime duty.' },
];
import {
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  XCircle,
  RefreshCw,
  Plus,
  Search,
  Filter,
  Eye,
  Edit2,
  Trash2,
  AlertTriangle,
  Info,
  X,
  User,
  Phone,
  FileText,
  CalendarDays,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../../context/useAuth';
import { doctorService } from '../../../services/doctor.service';
import { unwrapData } from '../../../utils/apiResponse';
import './DoctorLeaveTab.css';

const toDateInputString = (d) => {
  if (!d) return '';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatDateDisplay = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export default function DoctorLeaveTab({ onNavigateTab }) {
  const { user } = useAuth();

  // ── States ───────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');

  // Summary & Balances
  const [summaryData, setSummaryData] = useState(null);
  const [configuredTypes, setConfiguredTypes] = useState([]);

  // Leave Table List & Filters
  const [leaves, setLeaves] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');

  // Modals
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [selectedLeave, setSelectedLeave] = useState(null);

  // Form State for Apply / Edit
  const [formData, setFormData] = useState({
    leaveType: 'Casual Leave',
    startDate: '',
    endDate: '',
    isHalfDay: false,
    halfDayType: 'First Half',
    reason: '',
    phone: '',
    emergencyContactName: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [submittingForm, setSubmittingForm] = useState(false);

  // Live Conflict Pre-check State
  const [checkingConflicts, setCheckingConflicts] = useState(false);
  const [detectedConflicts, setDetectedConflicts] = useState([]);

  // Cancellation State
  const [cancellationReason, setCancellationReason] = useState('');
  const [cancellingLeave, setCancellingLeave] = useState(false);

  // ── Fetch Summary & Types ──────────────────────────────────────────
  const fetchSummaryAndTypes = useCallback(async () => {
    try {
      const [sumRes, typesRes] = await Promise.allSettled([
        doctorService.getLeaveSummary(),
        doctorService.getLeaveTypes(),
      ]);
      if (sumRes.status === 'fulfilled') {
        setSummaryData(unwrapData(sumRes.value, null));
      }
      if (typesRes.status === 'fulfilled') {
        const typesData = unwrapData(typesRes.value, {});
        const list = typesData?.leaveTypes || (Array.isArray(typesData) ? typesData : []);
        setConfiguredTypes(list.length > 0 ? list : DEFAULT_LEAVE_TYPES);
      } else {
        setConfiguredTypes((prev) => (prev.length > 0 ? prev : DEFAULT_LEAVE_TYPES));
      }
    } catch (err) {
      console.error('Failed to load leave summary/types:', err);
      setConfiguredTypes((prev) => (prev.length > 0 ? prev : DEFAULT_LEAVE_TYPES));
    }
  }, []);

  // ── Fetch Leaves List ──────────────────────────────────────────────
  const fetchLeaves = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        page,
        limit,
        status: statusFilter,
        leaveType: typeFilter,
        search: searchQuery,
      };
      if (startDateFilter) params.startDate = startDateFilter;
      if (endDateFilter) params.endDate = endDateFilter;

      const res = await doctorService.getLeaves(params);
      const resData = unwrapData(res, {});
      setLeaves(resData.leaves || []);
      setTotalCount(resData.pagination?.total || 0);
    } catch (err) {
      console.error('Error fetching doctor leaves:', err);
      setError(err.response?.data?.message || 'Failed to load leave records. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter, typeFilter, searchQuery, startDateFilter, endDateFilter]);

  // Initial load
  useEffect(() => {
    fetchSummaryAndTypes();
  }, [fetchSummaryAndTypes]);

  useEffect(() => {
    fetchLeaves();
  }, [fetchLeaves]);

  // Toast message auto-clear
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(''), 4500);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  // ── Live Conflict Pre-check ────────────────────────────────────────
  useEffect(() => {
    let active = true;
    const checkConflicts = async () => {
      if (!formData.startDate || !formData.endDate) {
        setDetectedConflicts([]);
        return;
      }
      if (formData.endDate < formData.startDate) {
        setDetectedConflicts([]);
        return;
      }

      try {
        setCheckingConflicts(true);
        const res = await doctorService.getLeaveConflicts({
          startDate: formData.startDate,
          endDate: formData.endDate,
        });
        if (active) {
          const cData = unwrapData(res, {});
          setDetectedConflicts(cData?.appointments || (Array.isArray(cData) ? cData : []));
        }
      } catch (err) {
        console.error('Failed to pre-check leave conflicts:', err);
      } finally {
        if (active) setCheckingConflicts(false);
      }
    };

    const debounce = setTimeout(checkConflicts, 400);
    return () => {
      active = false;
      clearTimeout(debounce);
    };
  }, [formData.startDate, formData.endDate]);

  // ── Form Handlers ──────────────────────────────────────────────────
  const handleOpenApplyModal = () => {
    const todayStr = toDateInputString(new Date());
    setFormData({
      leaveType: configuredTypes[0]?.type || 'Casual Leave',
      startDate: todayStr,
      endDate: todayStr,
      isHalfDay: false,
      halfDayType: 'First Half',
      reason: '',
      phone: user?.phone || '',
      emergencyContactName: '',
    });
    setFormErrors({});
    setDetectedConflicts([]);
    setIsApplyModalOpen(true);
  };

  const handleOpenEditModal = (leave) => {
    setSelectedLeave(leave);
    setFormData({
      leaveType: leave.leaveType || 'Casual Leave',
      startDate: toDateInputString(leave.startDate),
      endDate: toDateInputString(leave.endDate),
      isHalfDay: Boolean(leave.isHalfDay),
      halfDayType: leave.halfDayType || 'First Half',
      reason: leave.reason || '',
      phone: leave.contactDuringLeave?.phone || '',
      emergencyContactName: leave.contactDuringLeave?.emergencyContactName || '',
    });
    setFormErrors({});
    setIsEditModalOpen(true);
  };

  const handleOpenDetailModal = async (leave) => {
    setSelectedLeave(leave);
    setIsDetailModalOpen(true);
    // Optionally fetch freshest details
    try {
      const res = await doctorService.getLeaveById(leave._id || leave.leaveId);
      const leaveDetail = unwrapData(res, null);
      if (leaveDetail) {
        setSelectedLeave(leaveDetail);
      }
    } catch (e) {
      console.warn('Could not refresh leave details:', e);
    }
  };

  const handleOpenCancelModal = (leave) => {
    setSelectedLeave(leave);
    setCancellationReason('');
    setIsCancelModalOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.leaveType) errors.leaveType = 'Please select a leave type.';
    if (!formData.startDate) errors.startDate = 'Start date is required.';
    if (!formData.endDate) errors.endDate = 'End date is required.';
    if (formData.startDate && formData.endDate && formData.endDate < formData.startDate) {
      errors.endDate = 'End date cannot be earlier than start date.';
    }
    if (!formData.reason || formData.reason.trim().length < 5) {
      errors.reason = 'Please provide a reason (minimum 5 characters).';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setSubmittingForm(true);
      setError(null);

      const payload = {
        leaveType: formData.leaveType,
        startDate: formData.startDate,
        endDate: formData.endDate,
        isHalfDay: formData.isHalfDay,
        halfDayType: formData.isHalfDay ? formData.halfDayType : 'None',
        reason: formData.reason,
        contactDuringLeave: {
          phone: formData.phone,
          emergencyContactName: formData.emergencyContactName,
        },
      };

      const res = await doctorService.applyLeave(payload);
      const msg = res?.message || res?.data?.message || 'Leave application submitted successfully.';
      setSuccessMessage(msg);
      setIsApplyModalOpen(false);
      fetchSummaryAndTypes();
      fetchLeaves();
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Failed to submit leave application. Please check input.';
      setFormErrors((prev) => ({ ...prev, submit: errMsg }));
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setSubmittingForm(true);
      setError(null);

      const payload = {
        leaveType: formData.leaveType,
        startDate: formData.startDate,
        endDate: formData.endDate,
        isHalfDay: formData.isHalfDay,
        halfDayType: formData.isHalfDay ? formData.halfDayType : 'None',
        reason: formData.reason,
        contactDuringLeave: {
          phone: formData.phone,
          emergencyContactName: formData.emergencyContactName,
        },
      };

      await doctorService.updateLeave(selectedLeave._id || selectedLeave.leaveId, payload);
      setSuccessMessage('Leave application updated successfully.');
      setIsEditModalOpen(false);
      fetchSummaryAndTypes();
      fetchLeaves();
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Failed to update leave application.';
      setFormErrors((prev) => ({ ...prev, submit: errMsg }));
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!cancellationReason.trim()) {
      return;
    }

    try {
      setCancellingLeave(true);
      await doctorService.cancelLeave(selectedLeave._id || selectedLeave.leaveId, {
        reason: cancellationReason.trim(),
      });
      setSuccessMessage('Leave request cancelled successfully.');
      setIsCancelModalOpen(false);
      if (isDetailModalOpen) setIsDetailModalOpen(false);
      fetchSummaryAndTypes();
      fetchLeaves();
    } catch (err) {
      console.error('Failed to cancel leave:', err);
      alert(err.response?.data?.message || 'Failed to cancel leave.');
    } finally {
      setCancellingLeave(false);
    }
  };

  // ── Render Helpers ─────────────────────────────────────────────────
  const getStatusBadge = (status) => {
    switch (status) {
      case 'Pending':
        return (
          <span className="doc-leave-badge doc-leave-badge--pending">
            <Clock size={12} /> Pending Approval
          </span>
        );
      case 'Approved':
        return (
          <span className="doc-leave-badge doc-leave-badge--approved">
            <CheckCircle2 size={12} /> Approved
          </span>
        );
      case 'Rejected':
        return (
          <span className="doc-leave-badge doc-leave-badge--rejected">
            <XCircle size={12} /> Rejected
          </span>
        );
      case 'Cancelled':
        return (
          <span className="doc-leave-badge doc-leave-badge--cancelled">
            <RotateCcw size={12} /> Cancelled
          </span>
        );
      default:
        return <span className="doc-leave-badge">{status}</span>;
    }
  };

  return (
    <div className="doc-leave-container">
      {/* ── SECTION 1: HEADER & BREADCRUMB ──────────────────────────── */}
      <div className="doc-leave-header">
        <div className="doc-leave-header__left">
          <nav className="doc-leave-breadcrumb" aria-label="Breadcrumb">
            <span>Doctor Clinical Workspace</span>
            <span>/</span>
            <strong>Leave</strong>
          </nav>
          <h1 className="doc-leave-title">
            <CalendarDays size={22} style={{ color: '#0891b2' }} />
            Leave
          </h1>
          <p className="doc-leave-desc">
            Manage your clinical availability, apply for leave, and view request approval history.
          </p>
          <div className="doc-leave-doctor-meta">
            <span>
              <User size={13} />
              {summaryData?.doctor?.name || user?.fullName || 'Dr. Attending Physician'}
            </span>
            <span>•</span>
            <span>{summaryData?.doctor?.department || user?.department || 'General Medicine'}</span>
            <span>•</span>
            <span>{summaryData?.doctor?.specialization || 'Clinical Practitioner'}</span>
          </div>
        </div>

        <div className="doc-leave-header__right">
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleOpenApplyModal}
          >
            <Plus size={16} />
            Apply for Leave
          </button>
        </div>
      </div>

      {/* Success Banner */}
      {successMessage && (
        <div className="alert alert--success" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <CheckCircle2 size={18} />
          <span>{successMessage}</span>
          <button
            type="button"
            style={{ marginLeft: 'auto', background: 'transparent', border: 'none', cursor: 'pointer' }}
            onClick={() => setSuccessMessage('')}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="alert alert--danger" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
          <button
            type="button"
            className="btn btn--sm btn--outline"
            style={{ marginLeft: 'auto' }}
            onClick={fetchLeaves}
          >
            Retry
          </button>
        </div>
      )}

      {/* ── SECTION 2: SUMMARY CARDS ─────────────────────────────────── */}
      <section className="doc-leave-kpi-grid" aria-label="Leave Summary Metrics">
        {/* Pending Requests */}
        <div
          className={`doc-leave-kpi-card ${statusFilter === 'Pending' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'Pending' ? 'all' : 'Pending')}
          role="button"
          tabIndex={0}
        >
          <div className="doc-leave-kpi-card__top">
            <span className="doc-leave-kpi-card__title">Pending Requests</span>
            <div className="doc-leave-kpi-card__icon-box" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#d97706' }}>
              <Clock size={17} />
            </div>
          </div>
          <div className="doc-leave-kpi-card__value" style={{ color: '#d97706' }}>
            {summaryData?.summary?.pendingRequests ?? 0}
          </div>
          <p className="doc-leave-kpi-card__subtext">Awaiting administrative approval</p>
        </div>

        {/* Approved Leave */}
        <div
          className={`doc-leave-kpi-card ${statusFilter === 'Approved' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'Approved' ? 'all' : 'Approved')}
          role="button"
          tabIndex={0}
        >
          <div className="doc-leave-kpi-card__top">
            <span className="doc-leave-kpi-card__title">Approved Leave</span>
            <div className="doc-leave-kpi-card__icon-box" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#059669' }}>
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="doc-leave-kpi-card__value" style={{ color: '#059669' }}>
            {summaryData?.summary?.approvedLeave ?? 0}
          </div>
          <p className="doc-leave-kpi-card__subtext">Sanctioned calendar year {summaryData?.summary?.policyYear || 2026}</p>
        </div>

        {/* Rejected Requests */}
        <div
          className={`doc-leave-kpi-card ${statusFilter === 'Rejected' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'Rejected' ? 'all' : 'Rejected')}
          role="button"
          tabIndex={0}
        >
          <div className="doc-leave-kpi-card__top">
            <span className="doc-leave-kpi-card__title">Rejected Requests</span>
            <div className="doc-leave-kpi-card__icon-box" style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#dc2626' }}>
              <XCircle size={17} />
            </div>
          </div>
          <div className="doc-leave-kpi-card__value" style={{ color: '#dc2626' }}>
            {summaryData?.summary?.rejectedRequests ?? 0}
          </div>
          <p className="doc-leave-kpi-card__subtext">Declined requests</p>
        </div>

        {/* Upcoming Approved Leave */}
        <div
          className="doc-leave-kpi-card"
          onClick={() => setStatusFilter('Approved')}
          role="button"
          tabIndex={0}
        >
          <div className="doc-leave-kpi-card__top">
            <span className="doc-leave-kpi-card__title">Upcoming Approved</span>
            <div className="doc-leave-kpi-card__icon-box" style={{ background: 'rgba(8, 145, 178, 0.12)', color: '#0891b2' }}>
              <Calendar size={17} />
            </div>
          </div>
          <div className="doc-leave-kpi-card__value" style={{ color: '#0891b2' }}>
            {summaryData?.summary?.upcomingApprovedLeave ?? 0}
          </div>
          <p className="doc-leave-kpi-card__subtext">
            {summaryData?.summary?.nextUpcomingLeave
              ? `Next: ${formatDateDisplay(summaryData.summary.nextUpcomingLeave.startDate)}`
              : 'No upcoming scheduled leave'}
          </p>
        </div>
      </section>

      {/* ── SECTION 3: LEAVE BALANCES BREAKDOWN ──────────────────────── */}
      {summaryData?.balances && summaryData.balances.length > 0 && (
        <section className="doc-leave-balances-panel" aria-label="Entitlement Balances">
          <div className="doc-leave-balances-header">
            <div className="doc-leave-balances-title">
              <ShieldAlert size={16} style={{ color: '#0891b2' }} />
              Configured Leave Balances — Policy Period {summaryData.summary?.policyYear || 2026}
            </div>
            <span className="doc-leave-balances-badge">
              Total Remaining: {summaryData.summary?.totalRemainingDays || 0} / {summaryData.summary?.totalEntitledDays || 0} Days
            </span>
          </div>

          <div className="doc-leave-balances-grid">
            {summaryData.balances.map((b) => {
              const pct = b.entitled > 0 ? Math.min(100, Math.round((b.remaining / b.entitled) * 100)) : 0;
              return (
                <div key={b.leaveType} className="doc-leave-balance-item">
                  <div className="doc-leave-balance-item__top">
                    <span className="doc-leave-balance-item__name">{b.leaveType}</span>
                    <span className="doc-leave-balance-item__code">{b.code}</span>
                  </div>
                  <div className="doc-leave-balance-item__nums">
                    <span className="doc-leave-balance-item__rem">{b.remaining}d left</span>
                    <span className="doc-leave-balance-item__total">
                      {b.used} used • {b.entitled} max
                    </span>
                  </div>
                  <div className="doc-leave-balance-progress">
                    <div
                      className="doc-leave-balance-progress__bar"
                      style={{
                        width: `${pct}%`,
                        background: pct > 40 ? '#0891b2' : pct > 15 ? '#d97706' : '#dc2626',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── SECTION 4: FILTER & SEARCH TOOLBAR ──────────────────────── */}
      <div className="doc-leave-toolbar">
        <div className="doc-leave-toolbar__search-group">
          <Search size={15} className="doc-leave-toolbar__search-icon" />
          <input
            type="text"
            className="doc-leave-toolbar__search-input"
            placeholder="Search by ID, reason, or leave type..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="doc-leave-toolbar__filters">
          {/* Status Filter */}
          <select
            className="doc-leave-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          {/* Leave Type Filter */}
          <select
            className="doc-leave-select"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Types</option>
            {configuredTypes.map((t) => (
              <option key={t.type} value={t.type}>
                {t.type}
              </option>
            ))}
          </select>

          {/* Clear Filter */}
          {(statusFilter !== 'all' || typeFilter !== 'all' || searchQuery || startDateFilter || endDateFilter) && (
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => {
                setStatusFilter('all');
                setTypeFilter('all');
                setSearchQuery('');
                setStartDateFilter('');
                setEndDateFilter('');
                setPage(1);
              }}
              title="Clear all filters"
            >
              <RotateCcw size={13} />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* ── SECTION 5: LEAVE REQUESTS TABLE ─────────────────────────── */}
      <div className="doc-leave-table-container">
        {loading && leaves.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={26} className="animate-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
            <p>Loading doctor leave requests from hospital database...</p>
          </div>
        ) : leaves.length === 0 ? (
          <div style={{ padding: '3.5rem 1rem', textAlign: 'center' }}>
            <Calendar size={36} style={{ color: '#cbd5e1', margin: '0 auto 0.75rem' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#334155' }}>No Leave Requests Found</h3>
            <p style={{ fontSize: '0.8rem', color: '#64748b', maxWidth: '420px', margin: '0.35rem auto 1rem' }}>
              {searchQuery || statusFilter !== 'all' || typeFilter !== 'all'
                ? 'No leave requests match the selected filters. Try resetting search filters.'
                : 'You have not submitted any leave applications yet. Click "Apply for Leave" above to create one.'}
            </p>
            <button type="button" className="btn btn--primary btn--sm" onClick={handleOpenApplyModal}>
              <Plus size={14} />
              Apply for Leave
            </button>
          </div>
        ) : (
          <table className="doc-leave-table">
            <thead>
              <tr>
                <th>Reference ID</th>
                <th>Leave Type</th>
                <th>Period</th>
                <th>Duration</th>
                <th>Reason</th>
                <th>Conflicts</th>
                <th>Status</th>
                <th>Submitted</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {leaves.map((leave) => {
                const isPending = leave.status === 'Pending';
                const isApproved = leave.status === 'Approved';
                const conflictCount = leave.conflictingAppointmentsCount || (leave.conflictDetails || []).length;

                return (
                  <tr key={leave._id || leave.leaveId}>
                    <td>
                      <span
                        className="doc-leave-id-link"
                        onClick={() => handleOpenDetailModal(leave)}
                      >
                        {leave.leaveId}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600, color: '#0f172a' }}>{leave.leaveType}</span>
                      {leave.isHalfDay && (
                        <span style={{ fontSize: '0.7rem', color: '#0891b2', marginLeft: '0.35rem' }}>
                          ({leave.halfDayType})
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>
                        {formatDateDisplay(leave.startDate)}
                        {formatDateDisplay(leave.startDate) !== formatDateDisplay(leave.endDate) && (
                          <> → {formatDateDisplay(leave.endDate)}</>
                        )}
                      </div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600 }}>
                        {leave.daysCount} {leave.daysCount === 1 ? 'day' : 'days'}
                      </span>
                    </td>
                    <td style={{ maxWidth: '200px' }}>
                      <span
                        style={{
                          display: 'block',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          color: '#475569',
                        }}
                        title={leave.reason}
                      >
                        {leave.reason}
                      </span>
                    </td>
                    <td>
                      {conflictCount > 0 ? (
                        <span
                          className="doc-leave-conflict-tag"
                          title={`${conflictCount} appointments scheduled during this period`}
                        >
                          <AlertTriangle size={11} />
                          {conflictCount} Conflict{conflictCount > 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span className="doc-leave-conflict-tag doc-leave-conflict-tag--none">
                          <CheckCircle2 size={11} /> 0 Conflicts
                        </span>
                      )}
                    </td>
                    <td>{getStatusBadge(leave.status)}</td>
                    <td style={{ color: '#64748b', fontSize: '0.75rem' }}>
                      {formatDateDisplay(leave.appliedAt || leave.createdAt)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="doc-leave-table-actions" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="doc-leave-btn-icon"
                          title="View Details"
                          onClick={() => handleOpenDetailModal(leave)}
                        >
                          <Eye size={15} />
                        </button>
                        {isPending && (
                          <button
                            type="button"
                            className="doc-leave-btn-icon"
                            title="Edit Pending Request"
                            onClick={() => handleOpenEditModal(leave)}
                          >
                            <Edit2 size={14} />
                          </button>
                        )}
                        {(isPending || isApproved) && (
                          <button
                            type="button"
                            className="doc-leave-btn-icon doc-leave-btn-icon--danger"
                            title={isPending ? 'Withdraw Request' : 'Cancel Approved Leave'}
                            onClick={() => handleOpenCancelModal(leave)}
                          >
                            <Trash2 size={14} />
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

      {/* Pagination Footer */}
      {totalCount > limit && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0' }}>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Showing {(page - 1) * limit + 1} to {Math.min(page * limit, totalCount)} of {totalCount} requests
          </span>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              disabled={page * limit >= totalCount}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* ── SECTION 6: APPLY FOR LEAVE MODAL ─────────────────────────── */}
      {isApplyModalOpen && (
        <div className="doc-leave-modal-overlay" onClick={() => setIsApplyModalOpen(false)}>
          <div className="doc-leave-modal" onClick={(e) => e.stopPropagation()}>
            <div className="doc-leave-modal__header">
              <h2 className="doc-leave-modal__title">
                <Plus size={18} style={{ color: '#0891b2' }} />
                Apply for Clinical Leave
              </h2>
              <button
                type="button"
                className="doc-leave-modal__close"
                onClick={() => setIsApplyModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleApplySubmit}>
              <div className="doc-leave-modal__body">
                {formErrors.submit && (
                  <div className="alert alert--danger" style={{ fontSize: '0.8rem' }}>
                    {formErrors.submit}
                  </div>
                )}

                <div className="doc-leave-form-grid">
                  {/* Leave Type */}
                  <div className="doc-leave-form-group doc-leave-form-group--full">
                    <label className="doc-leave-form-label doc-leave-form-label--required">
                      Leave Type
                    </label>
                    <select
                      className="doc-leave-form-input"
                      value={formData.leaveType}
                      onChange={(e) => setFormData({ ...formData, leaveType: e.target.value })}
                    >
                      {(configuredTypes.length > 0 ? configuredTypes : DEFAULT_LEAVE_TYPES).map((t) => (
                        <option key={t.type} value={t.type}>
                          {t.type} {t.defaultDays ? `(Entitlement: ${t.defaultDays} days)` : ''}
                        </option>
                      ))}
                    </select>
                    <span className="doc-leave-form-hint">
                      {(configuredTypes.length > 0 ? configuredTypes : DEFAULT_LEAVE_TYPES).find((t) => t.type === formData.leaveType)?.description || ''}
                    </span>
                  </div>

                  {/* Start Date */}
                  <div className="doc-leave-form-group">
                    <label className="doc-leave-form-label doc-leave-form-label--required">
                      Start Date
                    </label>
                    <input
                      type="date"
                      className={`doc-leave-form-input ${formErrors.startDate ? 'is-error' : ''}`}
                      value={formData.startDate}
                      min={toDateInputString(new Date())}
                      onChange={(e) => {
                        const newStart = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          startDate: newStart,
                          endDate: prev.endDate < newStart ? newStart : prev.endDate,
                        }));
                      }}
                    />
                    {formErrors.startDate && (
                      <span className="doc-leave-form-error">{formErrors.startDate}</span>
                    )}
                  </div>

                  {/* End Date */}
                  <div className="doc-leave-form-group">
                    <label className="doc-leave-form-label doc-leave-form-label--required">
                      End Date
                    </label>
                    <input
                      type="date"
                      className={`doc-leave-form-input ${formErrors.endDate ? 'is-error' : ''}`}
                      value={formData.endDate}
                      min={formData.startDate || toDateInputString(new Date())}
                      onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    />
                    {formErrors.endDate && (
                      <span className="doc-leave-form-error">{formErrors.endDate}</span>
                    )}
                  </div>

                  {/* Half-day toggle */}
                  <div className="doc-leave-form-group doc-leave-form-group--full">
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.825rem' }}>
                      <input
                        type="checkbox"
                        checked={formData.isHalfDay}
                        onChange={(e) => {
                          const isHalf = e.target.checked;
                          setFormData((prev) => ({
                            ...prev,
                            isHalfDay: isHalf,
                            endDate: isHalf ? prev.startDate : prev.endDate,
                          }));
                        }}
                      />
                      <span>Apply for Half-Day Leave</span>
                    </label>
                    {formData.isHalfDay && (
                      <div style={{ marginTop: '0.4rem', display: 'flex', gap: '1rem' }}>
                        <label style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <input
                            type="radio"
                            name="halfDayType"
                            value="First Half"
                            checked={formData.halfDayType === 'First Half'}
                            onChange={(e) => setFormData({ ...formData, halfDayType: e.target.value })}
                          />
                          First Half (Morning)
                        </label>
                        <label style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <input
                            type="radio"
                            name="halfDayType"
                            value="Second Half"
                            checked={formData.halfDayType === 'Second Half'}
                            onChange={(e) => setFormData({ ...formData, halfDayType: e.target.value })}
                          />
                          Second Half (Afternoon/Evening)
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Reason */}
                  <div className="doc-leave-form-group doc-leave-form-group--full">
                    <label className="doc-leave-form-label doc-leave-form-label--required">
                      Reason for Leave
                    </label>
                    <textarea
                      rows={3}
                      className={`doc-leave-form-textarea ${formErrors.reason ? 'is-error' : ''}`}
                      placeholder="Please explain the reason for this leave request..."
                      value={formData.reason}
                      onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                    />
                    {formErrors.reason && (
                      <span className="doc-leave-form-error">{formErrors.reason}</span>
                    )}
                  </div>

                  {/* Contact Phone */}
                  <div className="doc-leave-form-group">
                    <label className="doc-leave-form-label">Contact Phone during Leave</label>
                    <input
                      type="tel"
                      className="doc-leave-form-input"
                      placeholder="e.g. +1 555-0192"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>

                  {/* Emergency Contact Name */}
                  <div className="doc-leave-form-group">
                    <label className="doc-leave-form-label">Emergency Contact Name</label>
                    <input
                      type="text"
                      className="doc-leave-form-input"
                      placeholder="Optional proxy or contact name"
                      value={formData.emergencyContactName}
                      onChange={(e) => setFormData({ ...formData, emergencyContactName: e.target.value })}
                    />
                  </div>
                </div>

                {/* Conflict Pre-check Preview */}
                {checkingConflicts ? (
                  <div style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <RefreshCw size={13} className="animate-spin" /> Checking schedule for appointment conflicts...
                  </div>
                ) : detectedConflicts.length > 0 ? (
                  <div className="doc-leave-conflict-box">
                    <div className="doc-leave-conflict-box__header">
                      <AlertTriangle size={15} />
                      Notice: {detectedConflicts.length} Booked Appointment(s) Overlap with these Dates
                    </div>
                    <p style={{ fontSize: '0.725rem', color: '#9f1239', margin: 0 }}>
                      Hospital administration will review these appointments upon approval. Existing appointments are never silently deleted.
                    </p>
                    <div className="doc-leave-conflict-box__list">
                      {detectedConflicts.map((apt) => (
                        <div key={apt.appointmentId} className="doc-leave-conflict-box__item">
                          <span>
                            <strong>{apt.patientName}</strong> ({apt.patientId})
                          </span>
                          <span>
                            {formatDateDisplay(apt.appointmentDate)} at {apt.appointmentTime}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="doc-leave-modal__footer">
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => setIsApplyModalOpen(false)}
                  disabled={submittingForm}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={submittingForm}
                >
                  {submittingForm ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── SECTION 7: EDIT PENDING LEAVE MODAL ───────────────────────── */}
      {isEditModalOpen && selectedLeave && (
        <div className="doc-leave-modal-overlay" onClick={() => setIsEditModalOpen(false)}>
          <div className="doc-leave-modal" onClick={(e) => e.stopPropagation()}>
            <div className="doc-leave-modal__header">
              <h2 className="doc-leave-modal__title">
                <Edit2 size={18} style={{ color: '#0891b2' }} />
                Edit Leave Request ({selectedLeave.leaveId})
              </h2>
              <button
                type="button"
                className="doc-leave-modal__close"
                onClick={() => setIsEditModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit}>
              <div className="doc-leave-modal__body">
                {formErrors.submit && (
                  <div className="alert alert--danger" style={{ fontSize: '0.8rem' }}>
                    {formErrors.submit}
                  </div>
                )}

                <div className="doc-leave-form-grid">
                  <div className="doc-leave-form-group doc-leave-form-group--full">
                    <label className="doc-leave-form-label doc-leave-form-label--required">
                      Leave Type
                    </label>
                    <select
                      className="doc-leave-form-input"
                      value={formData.leaveType}
                      onChange={(e) => setFormData({ ...formData, leaveType: e.target.value })}
                    >
                      {(configuredTypes.length > 0 ? configuredTypes : DEFAULT_LEAVE_TYPES).map((t) => (
                        <option key={t.type} value={t.type}>
                          {t.type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="doc-leave-form-group">
                    <label className="doc-leave-form-label doc-leave-form-label--required">
                      Start Date
                    </label>
                    <input
                      type="date"
                      className="doc-leave-form-input"
                      value={formData.startDate}
                      onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    />
                  </div>

                  <div className="doc-leave-form-group">
                    <label className="doc-leave-form-label doc-leave-form-label--required">
                      End Date
                    </label>
                    <input
                      type="date"
                      className="doc-leave-form-input"
                      value={formData.endDate}
                      min={formData.startDate}
                      onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    />
                  </div>

                  <div className="doc-leave-form-group doc-leave-form-group--full">
                    <label className="doc-leave-form-label doc-leave-form-label--required">
                      Reason for Leave
                    </label>
                    <textarea
                      rows={3}
                      className="doc-leave-form-textarea"
                      value={formData.reason}
                      onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="doc-leave-modal__footer">
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={submittingForm}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={submittingForm}
                >
                  {submittingForm ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── SECTION 8: REQUEST DETAILS MODAL ─────────────────────────── */}
      {isDetailModalOpen && selectedLeave && (
        <div className="doc-leave-modal-overlay" onClick={() => setIsDetailModalOpen(false)}>
          <div className="doc-leave-modal" onClick={(e) => e.stopPropagation()}>
            <div className="doc-leave-modal__header">
              <h2 className="doc-leave-modal__title">
                <FileText size={18} style={{ color: '#0891b2' }} />
                Leave Request Details
              </h2>
              <button
                type="button"
                className="doc-leave-modal__close"
                onClick={() => setIsDetailModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="doc-leave-modal__body">
              <div className="doc-leave-detail-grid">
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Reference ID</span>
                  <span className="doc-leave-detail-item__value" style={{ color: '#0891b2' }}>
                    {selectedLeave.leaveId}
                  </span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Current Status</span>
                  <span className="doc-leave-detail-item__value">{getStatusBadge(selectedLeave.status)}</span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Leave Type</span>
                  <span className="doc-leave-detail-item__value">{selectedLeave.leaveType}</span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Duration</span>
                  <span className="doc-leave-detail-item__value">
                    {selectedLeave.daysCount} {selectedLeave.daysCount === 1 ? 'day' : 'days'}
                    {selectedLeave.isHalfDay && ` (${selectedLeave.halfDayType})`}
                  </span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Start Date</span>
                  <span className="doc-leave-detail-item__value">{formatDateDisplay(selectedLeave.startDate)}</span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">End Date</span>
                  <span className="doc-leave-detail-item__value">{formatDateDisplay(selectedLeave.endDate)}</span>
                </div>
                <div className="doc-leave-detail-item" style={{ gridColumn: '1 / -1' }}>
                  <span className="doc-leave-detail-item__label">Reason</span>
                  <span className="doc-leave-detail-item__value" style={{ fontWeight: 400, marginTop: '0.2rem' }}>
                    {selectedLeave.reason}
                  </span>
                </div>
                {selectedLeave.contactDuringLeave?.phone && (
                  <div className="doc-leave-detail-item">
                    <span className="doc-leave-detail-item__label">Contact Phone</span>
                    <span className="doc-leave-detail-item__value">
                      {selectedLeave.contactDuringLeave.phone}
                    </span>
                  </div>
                )}
                {selectedLeave.contactDuringLeave?.emergencyContactName && (
                  <div className="doc-leave-detail-item">
                    <span className="doc-leave-detail-item__label">Emergency Contact</span>
                    <span className="doc-leave-detail-item__value">
                      {selectedLeave.contactDuringLeave.emergencyContactName}
                    </span>
                  </div>
                )}
              </div>

              {/* Approval/Review Timeline */}
              <div style={{ marginTop: '0.5rem' }}>
                <span className="doc-leave-detail-item__label">Review & Status Timeline</span>
                <div className="doc-leave-timeline">
                  <div className="doc-leave-timeline__step">
                    <span className="doc-leave-timeline__title">Leave Application Submitted</span>
                    <span className="doc-leave-timeline__time">
                      {formatDateDisplay(selectedLeave.appliedAt || selectedLeave.createdAt)}
                    </span>
                  </div>

                  {selectedLeave.reviewedAt && (
                    <div className="doc-leave-timeline__step">
                      <span className="doc-leave-timeline__title">
                        {selectedLeave.status === 'Approved' ? 'Approved by Administration' : 'Rejected by Administration'}
                      </span>
                      <span className="doc-leave-timeline__time">
                        {formatDateDisplay(selectedLeave.reviewedAt)}
                        {selectedLeave.reviewedBy && (
                          <> by {selectedLeave.reviewedBy.firstName || 'Administrator'} ({selectedLeave.reviewedBy.roleName || 'Hospital Admin'})</>
                        )}
                      </span>
                      {selectedLeave.reviewerRemarks && (
                        <div className="doc-leave-timeline__remarks">
                          <strong>Approver Remarks:</strong> {selectedLeave.reviewerRemarks}
                        </div>
                      )}
                    </div>
                  )}

                  {selectedLeave.cancelledAt && (
                    <div className="doc-leave-timeline__step">
                      <span className="doc-leave-timeline__title">Leave Cancelled / Withdrawn</span>
                      <span className="doc-leave-timeline__time">
                        {formatDateDisplay(selectedLeave.cancelledAt)}
                      </span>
                      {selectedLeave.cancellationReason && (
                        <div className="doc-leave-timeline__remarks">
                          <strong>Cancellation Reason:</strong> {selectedLeave.cancellationReason}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Conflict Breakdown */}
              {selectedLeave.conflictDetails && selectedLeave.conflictDetails.length > 0 && (
                <div className="doc-leave-conflict-box" style={{ marginTop: '0.5rem' }}>
                  <div className="doc-leave-conflict-box__header">
                    <AlertTriangle size={15} />
                    {selectedLeave.conflictDetails.length} Overlapping Appointments Detected
                  </div>
                  <div className="doc-leave-conflict-box__list">
                    {selectedLeave.conflictDetails.map((apt, idx) => (
                      <div key={idx} className="doc-leave-conflict-box__item">
                        <span>
                          <strong>{apt.patientName}</strong> ({apt.patientId})
                        </span>
                        <span>
                          {formatDateDisplay(apt.appointmentDate)} at {apt.appointmentTime} • {apt.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="doc-leave-modal__footer">
              {selectedLeave.status === 'Pending' && (
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => {
                    setIsDetailModalOpen(false);
                    handleOpenEditModal(selectedLeave);
                  }}
                >
                  <Edit2 size={14} /> Edit
                </button>
              )}
              {['Pending', 'Approved'].includes(selectedLeave.status) && (
                <button
                  type="button"
                  className="btn btn--danger btn--outline"
                  onClick={() => {
                    setIsDetailModalOpen(false);
                    handleOpenCancelModal(selectedLeave);
                  }}
                >
                  <Trash2 size={14} /> {selectedLeave.status === 'Pending' ? 'Withdraw' : 'Cancel Leave'}
                </button>
              )}
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setIsDetailModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 9: CANCEL / WITHDRAW CONFIRMATION MODAL ───────────── */}
      {isCancelModalOpen && selectedLeave && (
        <div className="doc-leave-modal-overlay" onClick={() => setIsCancelModalOpen(false)}>
          <div className="doc-leave-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="doc-leave-modal__header">
              <h2 className="doc-leave-modal__title" style={{ color: '#dc2626' }}>
                <AlertTriangle size={18} />
                {selectedLeave.status === 'Pending' ? 'Withdraw Leave Request' : 'Cancel Approved Leave'}
              </h2>
              <button
                type="button"
                className="doc-leave-modal__close"
                onClick={() => setIsCancelModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCancelSubmit}>
              <div className="doc-leave-modal__body">
                <p style={{ fontSize: '0.85rem', color: '#334155', margin: 0 }}>
                  Are you sure you want to {selectedLeave.status === 'Pending' ? 'withdraw' : 'cancel'} leave request{' '}
                  <strong>{selectedLeave.leaveId}</strong> ({selectedLeave.leaveType}, {formatDateDisplay(selectedLeave.startDate)} to {formatDateDisplay(selectedLeave.endDate)})?
                </p>
                {selectedLeave.status === 'Approved' && (
                  <div className="alert alert--info" style={{ fontSize: '0.775rem', margin: 0 }}>
                    Cancelling this approved leave will unblock your clinical availability in <strong>My Schedule</strong> and restore your appointment booking slots.
                  </div>
                )}

                <div className="doc-leave-form-group">
                  <label className="doc-leave-form-label doc-leave-form-label--required">
                    Reason for Cancellation
                  </label>
                  <textarea
                    rows={2}
                    required
                    className="doc-leave-form-textarea"
                    placeholder="Please specify why you are cancelling this leave..."
                    value={cancellationReason}
                    onChange={(e) => setCancellationReason(e.target.value)}
                  />
                </div>
              </div>

              <div className="doc-leave-modal__footer">
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => setIsCancelModalOpen(false)}
                  disabled={cancellingLeave}
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="btn btn--danger"
                  disabled={cancellingLeave || !cancellationReason.trim()}
                >
                  {cancellingLeave ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
