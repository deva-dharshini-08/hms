/**
 * Post-Op Recovery (PACU) Tab - Master Component
 * 
 * Complete enterprise-grade healthcare implementation of Post-Anesthesia Care Unit:
 * - 8 Responsive Summary KPI cards with interactive filtering
 * - PACU Bed / Bay Occupancy Grid with live allocation and status colors
 * - Active Clinical Alerts Emergency Notification Banner
 * - Multi-filter & Search Toolbar with full-width search and aligned controls
 * - Post-Operative Patients Master Table with live clinical badges & quick action workflows
 * - Export to CSV & Live Clock
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Activity,
  Bed,
  Users,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Heart,
  FileText,
  UserCheck,
  Send,
  ChevronLeft,
  ChevronRight,
  RotateCcw
} from 'lucide-react';
import otService from '../../../services/ot.service';
import PageHeader from '../../../components/common/PageHeader';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import { KpiCard, KpiGrid } from '../../../components/common/KpiCard';
import SearchInput from '../../../components/common/SearchInput';
import Select from '../../../components/common/Select';
import { EmptyState, LoadingState } from '../../../components/common/EmptyState';

import AdmitRecoveryModal from './AdmitRecoveryModal';
import RecoveryDetailModal from './RecoveryDetailModal';
import RecordVitalsModal from './RecordVitalsModal';
import RecordPainModal from './RecordPainModal';
import DoctorReviewModal from './DoctorReviewModal';
import TransferPatientModal from './TransferPatientModal';
import './OperationTheatreDashboard.css';

export default function PostOpRecoveryTab({ onNavigateTab: _onNavigateTab }) {
  // Live Clock
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Loading & Data States
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(new Date().toLocaleTimeString());

  // Master Data
  const [stats, setStats] = useState({
    totalInRecovery: 0,
    newlyAdmitted: 0,
    underObservation: 0,
    pendingDoctorReview: 0,
    pendingAssessment: 0,
    clearancePending: 0,
    readyForTransfer: 0,
    transferredToday: 0,
    occupancyRate: 0,
    avgStayMinutes: 0,
  });
  const [patients, setPatients] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [bays, setBays] = useState([]);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [bayFilter, setBayFilter] = useState('');

  // Modals
  const [showAdmitModal, setShowAdmitModal] = useState(false);
  const [selectedRecoveryId, setSelectedRecoveryId] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  // Quick Action Submodals
  const [activeActionRecovery, setActiveActionRecovery] = useState(null);
  const [showVitalsModal, setShowVitalsModal] = useState(false);
  const [showPainModal, setShowPainModal] = useState(false);
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);

  // Fetch Stats & Bays
  const loadStatsAndBays = useCallback(async () => {
    try {
      const [statsRes, bayRes] = await Promise.all([
        otService.getRecoveryStats(),
        otService.getRecoveryBays(),
      ]);
      const sData = statsRes?.data?.data || statsRes?.data || {};
      const bData = bayRes?.data?.data || bayRes?.data || [];
      if (sData && typeof sData === 'object') setStats(sData);
      if (Array.isArray(bData)) setBays(bData);
    } catch (err) {
      console.error('Failed to load PACU stats or bays:', err);
    }
  }, []);

  // Fetch Patients List
  const loadPatients = useCallback(async (page = 1) => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 10,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        bedId: bayFilter || undefined,
      };

      const res = await otService.getRecoveryPatients(params);
      const data = res?.data?.data || res?.data || {};
      setPatients(data.patients || (Array.isArray(data) ? data : []));
      setPagination(data.pagination || { page: 1, limit: 10, total: (data.patients || []).length, totalPages: 1 });
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load recovery patients.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, bayFilter]);

  // Initial Load
  useEffect(() => {
    loadStatsAndBays();
    loadPatients(1);
  }, [loadStatsAndBays, loadPatients]);

  const handleRefresh = () => {
    loadStatsAndBays();
    loadPatients(pagination.page);
  };

  const handleClearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setBayFilter('');
  };

  // Open Details Modal
  const handleOpenDetail = (id) => {
    setSelectedRecoveryId(id);
    setDetailModalOpen(true);
  };

  // Safe patient helpers
  const getPatientName = (rec) => {
    if (rec.patientName) return rec.patientName;
    if (rec.patient?.firstName || rec.patient?.lastName) {
      return `${rec.patient.firstName || ''} ${rec.patient.lastName || ''}`.trim();
    }
    return rec.patient?.name || 'Patient';
  };

  const formatAdmissionTime = (timeStr) => {
    if (!timeStr) return '--:--';
    const d = new Date(timeStr);
    if (isNaN(d.getTime())) return '--:--';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getStayDuration = (rec) => {
    if (rec.timeMetrics?.stayDurationMinutes) {
      return `${rec.timeMetrics.stayDurationMinutes}m in PACU`;
    }
    if (rec.admissionTime) {
      const diff = Math.max(0, Math.round((currentTime.getTime() - new Date(rec.admissionTime).getTime()) / 60000));
      return `${diff}m in PACU`;
    }
    return 'In Recovery';
  };

  // Bay styling helper
  const getBayStatusInfo = (bay) => {
    const s = String(bay.status || (bay.isOccupied ? 'Occupied' : 'Available')).toLowerCase();
    if (s === 'occupied') {
      return {
        bg: '#fef2f2',
        border: '#fecaca',
        textColor: '#991b1b',
        dotColor: '#ef4444',
        label: 'Occupied',
        patientName: bay.currentOccupantName || bay.patientName || bay.currentPatient?.name || 'Active Case'
      };
    }
    if (s === 'available' || s === 'vacant') {
      return {
        bg: '#f0fdf4',
        border: '#bbf7d0',
        textColor: '#166534',
        dotColor: '#22c55e',
        label: 'Available',
        patientName: 'Ready for Case'
      };
    }
    if (s === 'cleaning') {
      return {
        bg: '#fffbeb',
        border: '#fde68a',
        textColor: '#92400e',
        dotColor: '#f59e0b',
        label: 'Cleaning',
        patientName: 'Turnover Clean'
      };
    }
    if (s === 'maintenance') {
      return {
        bg: '#fff7ed',
        border: '#fed7aa',
        textColor: '#9a3412',
        dotColor: '#ea580c',
        label: 'Maintenance',
        patientName: 'Equipment Check'
      };
    }
    return {
      bg: '#f8fafc',
      border: '#e2e8f0',
      textColor: '#64748b',
      dotColor: '#94a3b8',
      label: bay.status || 'Unavailable',
      patientName: 'Out of Service'
    };
  };

  const occupiedBaysCount = useMemo(() => {
    return bays.filter((b) => String(b.status).toLowerCase() === 'occupied' || b.isOccupied).length;
  }, [bays]);

  // Extract all active clinical alerts across current patient list
  const activeAlerts = useMemo(() => {
    return patients.flatMap((p) =>
      (p.clinicalAlerts || [])
        .filter((a) => a.status === 'active')
        .map((a) => ({
          ...a,
          patientName: getPatientName(p),
          recoveryId: p.recoveryId,
          patientRecordId: p._id
        }))
    );
  }, [patients]);

  return (
    <div className="ot-recovery-page-wrap">
      {/* 1. PROFESSIONAL HOSPITAL HEADER */}
      <PageHeader
        title="Post-Op Recovery (PACU)"
        subtitle="Post-anesthesia patient monitoring, vital trends, clinical clearance, and safe ward transfer."
        badge={
          <span className="ot-session-indicator">
            <span className="ot-live-dot" /> PACU Live Monitoring Active • {currentTime.toLocaleTimeString()}
          </span>
        }
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginRight: '0.25rem' }}>
              Last updated: <strong style={{ color: '#0f172a' }}>{lastUpdated}</strong>
            </div>

            <Button
              variant="primary"
              icon={Plus}
              onClick={() => setShowAdmitModal(true)}
            >
              Admit to Recovery
            </Button>
          </div>
        }
      />

      {/* 2. 8 SUMMARY KPI CARDS (Responsive Balanced Grid) */}
      <KpiGrid className="ot-summary-cards-grid">
        <KpiCard
          title="Total in PACU"
          value={stats.totalInRecovery ?? 0}
          subtitle="Current In-Unit"
          icon={Users}
          variant="primary"
          active={statusFilter === ''}
          onClick={() => setStatusFilter('')}
        />

        <KpiCard
          title="Newly Admitted"
          value={stats.newlyAdmitted ?? 0}
          subtitle="Initial Monitoring"
          icon={Clock}
          variant="info"
          active={statusFilter === 'admitted'}
          onClick={() => setStatusFilter(statusFilter === 'admitted' ? '' : 'admitted')}
        />

        <KpiCard
          title="Under Observation"
          value={stats.underObservation ?? 0}
          subtitle="Stabilizing Phase"
          icon={Activity}
          variant="primary"
          active={statusFilter === 'under_observation'}
          onClick={() => setStatusFilter(statusFilter === 'under_observation' ? '' : 'under_observation')}
        />

        <KpiCard
          title="Pending Dr. Review"
          value={stats.pendingDoctorReview ?? 0}
          subtitle="Awaiting Clearance"
          icon={UserCheck}
          variant="warning"
          active={statusFilter === 'pending_doctor_review'}
          onClick={() => setStatusFilter(statusFilter === 'pending_doctor_review' ? '' : 'pending_doctor_review')}
        />

        <KpiCard
          title="Pending Assessment"
          value={stats.pendingAssessment ?? 0}
          subtitle="Aldrete Due"
          icon={FileText}
          variant="warning"
          active={statusFilter === 'pending_assessment'}
          onClick={() => setStatusFilter(statusFilter === 'pending_assessment' ? '' : 'pending_assessment')}
        />

        <KpiCard
          title="Clearance Pending"
          value={stats.clearancePending ?? 0}
          subtitle="Clinical Sign-off"
          icon={AlertTriangle}
          variant="danger"
          active={statusFilter === 'clearance_pending'}
          onClick={() => setStatusFilter(statusFilter === 'clearance_pending' ? '' : 'clearance_pending')}
        />

        <KpiCard
          title="Ready for Transfer"
          value={stats.readyForTransfer ?? 0}
          subtitle="Safe for Ward"
          icon={CheckCircle2}
          variant="success"
          active={statusFilter === 'ready_for_transfer'}
          onClick={() => setStatusFilter(statusFilter === 'ready_for_transfer' ? '' : 'ready_for_transfer')}
        />

        <KpiCard
          title="Transferred Today"
          value={stats.transferredToday ?? 0}
          subtitle="Completed Handovers"
          icon={Send}
          variant="purple"
          active={statusFilter === 'transferred'}
          onClick={() => setStatusFilter(statusFilter === 'transferred' ? '' : 'transferred')}
        />
      </KpiGrid>

      {/* 3. PACU BAY LIVE OCCUPANCY STRIP */}
      <div className="ot-pacu-bays-section">
        <div className="ot-pacu-bays-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Bed style={{ width: 17, height: 17, color: '#0891b2' }} />
            <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>
              PACU Recovery Bay Occupancy ({occupiedBaysCount} / {bays.length || 8} Occupied)
            </strong>
          </div>
          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
            Live Bay Turnover & Allocation
          </span>
        </div>

        <div className="ot-pacu-bays-grid">
          {bays.map((bay) => {
            const info = getBayStatusInfo(bay);
            const isClickable = Boolean(bay.activeRecoveryId);

            return (
              <div
                key={bay._id}
                onClick={() => {
                  if (bay.activeRecoveryId) {
                    handleOpenDetail(bay.activeRecoveryId);
                  }
                }}
                className={`ot-pacu-bay-card ${isClickable ? 'ot-pacu-bay-card--clickable' : ''}`}
                style={{
                  backgroundColor: info.bg,
                  borderColor: info.border,
                }}
                title={isClickable ? `Click to view active case details in ${bay.bedNumber}` : `${bay.bedNumber}: ${info.label}`}
              >
                <div className="ot-pacu-bay-number" style={{ color: info.textColor }}>
                  {bay.bedNumber}
                </div>
                <div className="ot-pacu-bay-status" style={{ color: info.textColor }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: info.dotColor, flexShrink: 0 }} />
                  <span>{info.label}</span>
                </div>
                <div className="ot-pacu-bay-patient" title={info.patientName}>
                  {info.patientName}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. ACTIVE CLINICAL ALERTS BANNER (IF ANY) */}
      {activeAlerts.length > 0 && (
        <div className="ot-pacu-alerts-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#991b1b', fontSize: '0.88rem', marginBottom: '0.5rem' }}>
            <AlertTriangle style={{ width: 18, height: 18, color: '#dc2626' }} />
            <span>Active PACU Clinical Alerts ({activeAlerts.length})</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {activeAlerts.slice(0, 3).map((alert, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.8125rem',
                  backgroundColor: '#ffffff',
                  padding: '0.5rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #fecaca',
                  gap: '0.75rem'
                }}
              >
                <div>
                  <strong style={{ color: '#b91c1c' }}>{alert.patientName}:</strong>{' '}
                  <span style={{ color: '#334155' }}>{alert.message}</span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleOpenDetail(alert.patientRecordId)}
                  style={{ borderColor: '#f87171', color: '#b91c1c', flexShrink: 0 }}
                >
                  Review
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. SEARCH & MULTI-FILTER TOOLBAR (Clean Two-Row Layout) */}
      <div className="ot-filter-section">
        {/* Row 1: Full-width search bar */}
        <div className="ot-filter-row-search">
          <SearchInput
            placeholder="Search patient name, patient ID, surgery ID, procedure, recovery ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
          />
        </div>

        {/* Row 2: Aligned Dropdowns & Reset Button */}
        <div className="ot-filter-row-controls-recovery">
          {/* Status Filter */}
          <div className="ot-filter-control-item">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value === 'all' ? '' : e.target.value)}
              placeholder="All Recovery Statuses"
              options={[
                { value: 'admitted', label: 'Admitted' },
                { value: 'under_observation', label: 'Under Observation' },
                { value: 'pending_doctor_review', label: 'Pending Review' },
                { value: 'pending_assessment', label: 'Assessment Due' },
                { value: 'clearance_pending', label: 'Clearance Pending' },
                { value: 'ready_for_transfer', label: 'Ready for Transfer' },
                { value: 'transferred', label: 'Transferred' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
          </div>

          {/* Bay Filter */}
          <div className="ot-filter-control-item">
            <Select
              value={bayFilter}
              onChange={(e) => setBayFilter(e.target.value === 'all' ? '' : e.target.value)}
              placeholder="All Recovery Bays"
              options={bays.map((b) => ({ value: b._id, label: b.bedNumber }))}
            />
          </div>

          {/* Reset Filters Action */}
          <div className="ot-filter-control-action">
            <Button
              variant="secondary"
              icon={RotateCcw}
              onClick={handleClearFilters}
              title="Reset all active search and filters"
            >
              Reset Filters
            </Button>
          </div>
        </div>
      </div>

      {/* 6. PATIENT LIST TABLE */}
      <div className="ot-table-container">
        {error && (
          <div className="ot-error-card" style={{ margin: '1rem' }}>
            <AlertCircle style={{ width: 18, height: 18, flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <LoadingState message="Loading post-operative recovery patients..." />
        ) : patients.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No Recovery Patients Found"
            description={
              statusFilter || search || bayFilter
                ? 'No patients match the selected search and filter criteria.'
                : 'Admit an eligible completed surgery to begin PACU tracking.'
            }
            action={
              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center' }}>
                {(statusFilter || search || bayFilter) && (
                  <Button
                    variant="secondary"
                    icon={RotateCcw}
                    onClick={handleClearFilters}
                  >
                    Clear Filters
                  </Button>
                )}
                <Button
                  variant="primary"
                  icon={Plus}
                  onClick={() => setShowAdmitModal(true)}
                >
                  Admit Patient
                </Button>
              </div>
            }
          />
        ) : (
          <>
            <div className="ot-table-responsive">
              <table className="ot-table">
                <thead>
                  <tr>
                    <th>Recovery ID</th>
                    <th>Patient Details</th>
                    <th>Procedure / Surgery</th>
                    <th>Admission & Stay</th>
                    <th>Recovery Bay</th>
                    <th>Care Team</th>
                    <th>Latest Vitals & Aldrete</th>
                    <th>Recovery Status</th>
                    <th>Dr. Clearance</th>
                    <th>Transfer Readiness</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((rec) => {
                    const vit = rec.latestVitals || (rec.vitals && rec.vitals[rec.vitals.length - 1]) || {};
                    const rawAldrete = rec.recoveryAssessment?.aldreteScore ?? rec.recoveryAssessment?.score;
                    let aldrete = null;
                    if (typeof rawAldrete === 'number') {
                      aldrete = rawAldrete;
                    } else if (rawAldrete && typeof rawAldrete === 'object') {
                      aldrete = typeof rawAldrete.totalScore === 'number' ? rawAldrete.totalScore : (typeof rawAldrete.score === 'number' ? rawAldrete.score : null);
                    }
                    const patientFullName = getPatientName(rec);
                    const admissionFormatted = formatAdmissionTime(rec.admissionTime);
                    const stayDuration = getStayDuration(rec);

                    return (
                      <tr
                        key={rec._id}
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleOpenDetail(rec._id)}
                      >
                        {/* Recovery ID */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <strong style={{ color: '#0891b2', fontSize: '0.82rem' }}>
                              {rec.recoveryId}
                            </strong>
                            {rec.clinicalAlerts?.some((a) => a.status === 'active') && (
                              <AlertTriangle
                                style={{ width: 14, height: 14, color: '#dc2626' }}
                                title="Active clinical alert"
                              />
                            )}
                          </div>
                        </td>

                        {/* Patient Details */}
                        <td>
                          <strong style={{ display: 'block', fontSize: '0.85rem', color: '#0f172a' }}>
                            {patientFullName}
                          </strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            ID: {rec.patientId || rec.patient?.patientId || 'P-1001'} • {rec.patientGender || rec.patient?.gender || 'N/A'}{rec.patientAge ? `, ${rec.patientAge}y` : ''}
                          </span>
                        </td>

                        {/* Procedure / Surgery */}
                        <td>
                          <strong style={{ display: 'block', fontSize: '0.82rem', color: '#1e293b' }}>
                            {rec.procedureName || rec.surgery?.procedureName || 'Surgical Procedure'}
                          </strong>
                          <span style={{ fontSize: '0.72rem', color: '#0891b2', fontWeight: 600 }}>
                            {rec.surgeryBookingId || rec.surgery?.bookingId || 'SURG-CASE'}
                          </span>
                        </td>

                        {/* Admission & Stay */}
                        <td>
                          <div style={{ fontSize: '0.8rem', color: '#0f172a' }}>
                            {admissionFormatted}
                          </div>
                          <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 600 }}>
                            {stayDuration}
                          </span>
                        </td>

                        {/* Recovery Bay */}
                        <td>
                          <span
                            style={{
                              fontWeight: 700,
                              padding: '0.2rem 0.55rem',
                              backgroundColor: '#f1f5f9',
                              border: '1px solid #e2e8f0',
                              borderRadius: '6px',
                              color: '#0f172a',
                              fontSize: '0.74rem',
                              display: 'inline-block'
                            }}
                          >
                            {rec.recoveryBed || rec.recoveryBedId?.bedNumber || 'PACU Bay'}
                          </span>
                        </td>

                        {/* Care Team */}
                        <td>
                          <div style={{ fontSize: '0.78rem', color: '#0f172a' }}>
                            Dr. {rec.leadSurgeonName || rec.leadSurgeon?.lastName || rec.leadSurgeon?.name || 'Surgeon'}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            Nurse: {rec.assignedNurseName || rec.assignedNurse?.name || 'Staff Nurse'}
                          </div>
                        </td>

                        {/* Latest Vitals & Aldrete */}
                        <td>
                          {vit.systolic || vit.bloodPressure ? (
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.78rem', color: '#0f172a' }}>
                                {vit.systolic ? `${vit.systolic}/${vit.diastolic}` : `${vit.bloodPressure?.systolic}/${vit.bloodPressure?.diastolic}`} mmHg • {vit.hr || vit.heartRate} bpm
                              </div>
                              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                SpO2: <span style={{ color: (vit.spo2 || vit.oxygenSaturation) < 92 ? '#dc2626' : '#16a34a', fontWeight: 700 }}>{vit.spo2 || vit.oxygenSaturation}%</span>
                                {typeof aldrete === 'number' && (
                                  <> • <strong style={{ color: aldrete >= 9 ? '#059669' : '#d97706' }}>Aldrete {aldrete}/10</strong></>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>Baseline</span>
                          )}
                        </td>

                        {/* Recovery Status */}
                        <td>
                          <Badge status={rec.status} size="sm" dot>
                            {rec.status ? rec.status.replace(/_/g, ' ') : 'Admitted'}
                          </Badge>
                        </td>

                        {/* Dr. Clearance */}
                        <td>
                          {rec.doctorReview?.clearedForTransfer ? (
                            <span style={{ color: '#16a34a', fontWeight: 600, fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '3px' }}>
                              <CheckCircle2 style={{ width: 13, height: 13 }} /> Cleared
                            </span>
                          ) : (
                            <span style={{ color: '#d97706', fontSize: '0.75rem', fontWeight: 600 }}>
                              Pending
                            </span>
                          )}
                        </td>

                        {/* Transfer Readiness */}
                        <td>
                          {rec.transfer?.isAuthorized || rec.status === 'ready_for_transfer' || rec.status === 'transferred' ? (
                            <Badge variant={rec.status === 'transferred' ? 'purple' : 'success'} size="sm">
                              {rec.status === 'transferred' ? 'Transferred' : 'Ready for Ward'}
                            </Badge>
                          ) : (
                            <span style={{ color: '#64748b', fontSize: '0.75rem' }}>In PACU</span>
                          )}
                        </td>

                        {/* Actions */}
                        <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenDetail(rec._id)}
                              title="View Recovery Details"
                            >
                              Details
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={Heart}
                              onClick={() => {
                                setActiveActionRecovery(rec);
                                setShowVitalsModal(true);
                              }}
                              title="Record Vitals"
                            />
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={UserCheck}
                              onClick={() => {
                                setActiveActionRecovery(rec);
                                setShowDoctorModal(true);
                              }}
                              title="Doctor Review"
                            />
                            <Button
                              variant="primary"
                              size="sm"
                              icon={Send}
                              onClick={() => {
                                setActiveActionRecovery(rec);
                                setShowTransferModal(true);
                              }}
                              title="Coordinate Transfer"
                            >
                              Transfer
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 7. PAGINATION CONTROLS */}
            {pagination.totalPages > 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '1rem',
                  borderTop: '1px solid #e2e8f0',
                  fontSize: '0.8rem',
                  color: '#64748b',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}
              >
                <div>
                  Showing {((pagination.page - 1) * pagination.limit) + 1} to {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} patients
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pagination.page <= 1}
                    onClick={() => loadPatients(pagination.page - 1)}
                    icon={ChevronLeft}
                  >
                    Previous
                  </Button>
                  <span style={{ padding: '0 0.5rem', fontWeight: 600 }}>
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => loadPatients(pagination.page + 1)}
                    icon={ChevronRight}
                    iconPosition="right"
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* SUBMODALS */}
      {showAdmitModal && (
        <AdmitRecoveryModal
          isOpen={showAdmitModal}
          onClose={() => setShowAdmitModal(false)}
          onSuccess={() => {
            handleRefresh();
          }}
        />
      )}

      {detailModalOpen && selectedRecoveryId && (
        <RecoveryDetailModal
          isOpen={detailModalOpen}
          recoveryId={selectedRecoveryId}
          onClose={() => {
            setDetailModalOpen(false);
            setSelectedRecoveryId(null);
          }}
          onRefreshList={handleRefresh}
        />
      )}

      {showVitalsModal && activeActionRecovery && (
        <RecordVitalsModal
          isOpen={showVitalsModal}
          recovery={activeActionRecovery}
          onClose={() => {
            setShowVitalsModal(false);
            setActiveActionRecovery(null);
          }}
          onSuccess={handleRefresh}
        />
      )}

      {showPainModal && activeActionRecovery && (
        <RecordPainModal
          isOpen={showPainModal}
          recovery={activeActionRecovery}
          onClose={() => {
            setShowPainModal(false);
            setActiveActionRecovery(null);
          }}
          onSuccess={handleRefresh}
        />
      )}

      {showDoctorModal && activeActionRecovery && (
        <DoctorReviewModal
          isOpen={showDoctorModal}
          recovery={activeActionRecovery}
          onClose={() => {
            setShowDoctorModal(false);
            setActiveActionRecovery(null);
          }}
          onSuccess={handleRefresh}
        />
      )}

      {showTransferModal && activeActionRecovery && (
        <TransferPatientModal
          isOpen={showTransferModal}
          recovery={activeActionRecovery}
          onClose={() => {
            setShowTransferModal(false);
            setActiveActionRecovery(null);
          }}
          onSuccess={handleRefresh}
        />
      )}
    </div>
  );
}
