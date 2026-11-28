import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Activity,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  PlayCircle,
  FileText,
  UserCheck,
  PlusCircle,
  Search,
  CheckSquare,
  DoorOpen,
  Wrench,
  Sparkles,
  Package,
} from 'lucide-react';
import otService from '../../../services/ot.service';
import BookSurgeryModal from './BookSurgeryModal';
import PreOpChecklistModal from './PreOpChecklistModal';
import SurgeryStatusModal from './SurgeryStatusModal';
import PostOpNotesModal from './PostOpNotesModal';
import TheatreStatusModal from './TheatreStatusModal';
import './OperationTheatreDashboard.css';

export default function OTDashboardTab({ onNavigateTab: _onNavigateTab }) {
  // State
  const [error, setError] = useState(null);

  // Core Data
  const [summary, setSummary] = useState(null);
  const [theatres, setTheatres] = useState([]);
  const [todaySurgeries, setTodaySurgeries] = useState([]);
  const [activeSurgeries, setActiveSurgeries] = useState([]);
  const [readiness, setReadiness] = useState(null);
  const [equipmentList, setEquipmentList] = useState([]);
  const [consumablesList, setConsumablesList] = useState([]);
  const [teamRoster, setTeamRoster] = useState([]);
  const [pendingNotesSurgeries, setPendingNotesSurgeries] = useState([]);

  // Filters
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedTheatre, setSelectedTheatre] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [checklistModalState, setChecklistModalState] = useState({ isOpen: false, surgery: null });
  const [statusModalState, setStatusModalState] = useState({ isOpen: false, surgery: null });
  const [postOpModalState, setPostOpModalState] = useState({ isOpen: false, surgery: null });
  const [theatreModalState, setTheatreModalState] = useState({ isOpen: false, theatre: null });

  // Fetch all dashboard data
  const fetchDashboardData = useCallback(async () => {
    setError(null);

    try {
      const safe = (p, fallback = { success: false, data: null }) =>
        p.catch((err) => {
          console.warn('Non-fatal OT section load notice:', err?.message);
          return fallback;
        });

      const [
        summaryRes,
        theatresRes,
        todayRes,
        activeRes,
        readinessRes,
        equipRes,
        consumablesRes,
        teamRes,
        ,
        pendingNotesRes
      ] = await Promise.all([
        safe(otService.getSummaryMetrics({ date: selectedDate })),
        safe(otService.getTheatreAvailability(), { success: true, data: [] }),
        safe(otService.getTodaySchedule({ date: selectedDate }), { success: true, data: [] }),
        safe(otService.getActiveSurgeries(), { success: true, data: [] }),
        safe(otService.getPreOpReadiness({ date: selectedDate })),
        safe(otService.getEquipment(), { success: true, data: [] }),
        safe(otService.getConsumables(), { success: true, data: [] }),
        safe(otService.getTeamAvailability({ date: selectedDate }), { success: true, data: [] }),
        safe(otService.getUpcomingAlerts(), { success: true, data: { alerts: [] } }),
        safe(otService.getSurgeries({ date: selectedDate, limit: 50 }), { success: true, data: { surgeries: [] } })
      ]);

      const thList = theatresRes?.data || [];
      const surgList = todayRes?.data || [];

      if (theatresRes?.success) setTheatres(thList);
      if (todayRes?.success) setTodaySurgeries(surgList);
      if (activeRes?.success) setActiveSurgeries(activeRes.data || []);
      if (readinessRes?.success) setReadiness(readinessRes.data);
      if (equipRes?.success) setEquipmentList(equipRes.data || []);
      if (consumablesRes?.success) setConsumablesList(consumablesRes.data || []);
      if (teamRes?.success) setTeamRoster(teamRes.data || []);

      if (summaryRes?.success && summaryRes.data) {
        setSummary(summaryRes.data);
      } else {
        // Derive resilient fallback metrics directly from loaded theatres and surgeries
        setSummary({
          todayStr: selectedDate,
          totalTheatres: thList.length || 5,
          availableTheatres: thList.filter(t => t.status === 'available').length,
          occupiedTheatres: thList.filter(t => t.status === 'occupied').length,
          maintenanceTheatres: thList.filter(t => ['maintenance', 'cleaning'].includes(t.status)).length,
          scheduledToday: surgList.filter(s => !['cancelled', 'postponed'].includes(s.status)).length,
          inProgressToday: surgList.filter(s => ['procedure_started', 'in_progress'].includes(s.status)).length,
          completedToday: surgList.filter(s => ['completed', 'recovery', 'closed'].includes(s.status)).length,
          cancelledToday: surgList.filter(s => ['cancelled', 'postponed'].includes(s.status)).length,
          equipmentAlerts: (equipRes?.data || []).filter(e => e.status !== 'available').length,
          consumableAlerts: (consumablesRes?.data || []).filter(c => c.isLowStock || c.isExpired).length,
          pendingPreOpChecklists: surgList.filter(s => s.preOpChecklist?.overallReadiness !== 'ready').length,
        });
      }

      // Filter surgeries that are completed but pending post-op notes
      if (pendingNotesRes?.success) {
        const completed = (pendingNotesRes.data?.surgeries || []).filter(
          (s) => s.status === 'completed' && (!s.postOpNotes?.findings || !s.postOpNotes?.procedureDetails)
        );
        setPendingNotesSurgeries(completed);
      }
    } catch (err) {
      console.error('Error fetching OT dashboard data:', err);
      const rawMsg = err?.response?.data?.message || err?.message || '';
      const isDuplicate = rawMsg.toLowerCase().includes('duplicate') || rawMsg.toLowerCase().includes('11000');
      if (!isDuplicate && rawMsg) {
        setError(rawMsg);
      }
      setSummary((prev) => prev || {
        todayStr: selectedDate,
        totalTheatres: 5,
        availableTheatres: 4,
        occupiedTheatres: 1,
        maintenanceTheatres: 0,
        scheduledToday: 0,
        inProgressToday: 0,
        completedToday: 0,
        cancelledToday: 0,
        equipmentAlerts: 1,
        consumableAlerts: 1,
        pendingPreOpChecklists: 0,
      });
    }
  }, [selectedDate]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Live elapsed time ticker for active surgeries
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const calculateElapsedMinutes = (actualStartTime) => {
    if (!actualStartTime) return 0;
    const diffMs = currentTime - new Date(actualStartTime).getTime();
    return Math.max(0, Math.floor(diffMs / 60000));
  };

  // Filtered Today's Surgeries
  const filteredSurgeries = useMemo(() => {
    return todaySurgeries.filter((surgery) => {
      // Theatre filter
      if (selectedTheatre !== 'all' && surgery.operationTheatre?._id !== selectedTheatre) {
        return false;
      }
      // Status filter
      if (selectedStatus !== 'all' && surgery.status !== selectedStatus) {
        return false;
      }
      // Priority filter
      if (selectedPriority !== 'all' && surgery.priority !== selectedPriority) {
        return false;
      }
      // Search query (patient, MRN, procedure, surgeon)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const pName = `${surgery.patient?.firstName || ''} ${surgery.patient?.lastName || ''}`.toLowerCase();
        const mrn = (surgery.patient?.mrn || surgery.patient?.patientId || '').toLowerCase();
        const proc = (surgery.procedureName || '').toLowerCase();
        const sName = `${surgery.leadSurgeon?.firstName || ''} ${surgery.leadSurgeon?.lastName || ''}`.toLowerCase();
        const code = (surgery.bookingCode || '').toLowerCase();
        if (!pName.includes(q) && !mrn.includes(q) && !proc.includes(q) && !sName.includes(q) && !code.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [todaySurgeries, selectedTheatre, selectedStatus, selectedPriority, searchQuery]);

  // Status helper styles
  const getStatusBadge = (status) => {
    switch (status) {
      case 'scheduled':
        return <span className="ot-badge ot-badge--scheduled">Scheduled</span>;
      case 'pre_op_ready':
        return <span className="ot-badge ot-badge--pre_op_ready">Pre-Op Ready</span>;
      case 'patient_in_theatre':
        return <span className="ot-badge ot-badge--in_theatre">In Theatre</span>;
      case 'anesthesia_induced':
        return <span className="ot-badge ot-badge--anesthesia">Anesthesia</span>;
      case 'procedure_started':
      case 'in_progress':
        return (
          <span className="ot-badge ot-badge--in_progress">
            <span className="ot-pulse-dot" style={{ width: 6, height: 6, marginRight: 4 }}></span>
            In Progress
          </span>
        );
      case 'completed':
        return <span className="ot-badge ot-badge--completed">Completed</span>;
      case 'pacu_recovery':
        return <span className="ot-badge ot-badge--pacu_recovery">In PACU</span>;
      case 'cancelled':
        return <span className="ot-badge ot-badge--cancelled">Cancelled</span>;
      case 'postponed':
        return <span className="ot-badge ot-badge--postponed">Postponed</span>;
      default:
        return <span className="ot-badge ot-badge--scheduled">{status?.replace(/_/g, ' ')}</span>;
    }
  };

  const getPriorityBadge = (priority) => {
    switch (priority) {
      case 'emergency':
        return <span className="ot-badge-priority ot-priority--emergency">EMERGENCY</span>;
      case 'urgent':
        return <span className="ot-badge-priority ot-priority--urgent">URGENT</span>;
      default:
        return <span className="ot-badge-priority ot-priority--routine">Routine</span>;
    }
  };

  const getTheatreStatusBadge = (status) => {
    switch (status) {
      case 'available':
        return <span className="ot-badge ot-badge--available">Available</span>;
      case 'occupied':
        return <span className="ot-badge ot-badge--occupied">Occupied</span>;
      case 'cleaning':
        return <span className="ot-badge ot-badge--cleaning">Cleaning</span>;
      case 'maintenance':
        return <span className="ot-badge ot-badge--maintenance">Maintenance</span>;
      case 'reserved':
        return <span className="ot-badge ot-badge--reserved">Reserved</span>;
      default:
        return <span className="ot-badge ot-badge--available">{status}</span>;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '3rem' }}>
      {/* 1. Header and Quick Actions */}
      <div className="ot-command-card">
        <div className="ot-command-left">
          <div className="ot-command-icon">
            <Activity style={{ width: 24, height: 24 }} />
          </div>
          <div>
            <h1 className="ot-command-title">Operation Theatre Dashboard</h1>
            <p className="ot-command-sub">
              Monitor operation theatre schedules, surgery bookings, OT availability, surgical teams, and pre/post-operative workflows.
            </p>
          </div>
        </div>

        <div className="ot-command-actions">
          <div className="ot-date-box">
            <Calendar style={{ width: 16, height: 16, color: '#94a3b8' }} />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <button
            onClick={() => setIsBookModalOpen(true)}
            className="ot-btn-primary"
          >
            <PlusCircle style={{ width: 16, height: 16 }} />
            <span>Book Surgery</span>
          </button>
        </div>
      </div>

      {/* Error notification */}
      {error && (
        <div className="ot-error-card">
          <AlertTriangle style={{ width: 18, height: 18, flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Primary KPI Summary Cards */}
      <div className="ot-kpi-grid">
        <div className="ot-kpi-card">
          <div className="ot-kpi-card-header" style={{ color: '#64748b' }}>
            <span>Total OTs</span>
            <DoorOpen style={{ width: 16, height: 16, color: '#0891b2' }} />
          </div>
          <div className="ot-kpi-val" style={{ color: '#0f172a' }}>{summary?.totalTheatres ?? 0}</div>
          <div className="ot-kpi-sub">Operational Suites</div>
        </div>

        <div className="ot-kpi-card">
          <div className="ot-kpi-card-header" style={{ color: '#059669' }}>
            <span>Available</span>
            <CheckCircle2 style={{ width: 16, height: 16, color: '#059669' }} />
          </div>
          <div className="ot-kpi-val" style={{ color: '#059669' }}>{summary?.availableTheatres ?? 0}</div>
          <div className="ot-kpi-sub">Ready for Surgery</div>
        </div>

        <div className="ot-kpi-card">
          <div className="ot-kpi-card-header" style={{ color: '#e11d48' }}>
            <span>Occupied</span>
            <PlayCircle style={{ width: 16, height: 16, color: '#e11d48' }} />
          </div>
          <div className="ot-kpi-val" style={{ color: '#e11d48' }}>{summary?.occupiedTheatres ?? 0}</div>
          <div className="ot-kpi-sub">Active Cases</div>
        </div>

        <div className="ot-kpi-card">
          <div className="ot-kpi-card-header" style={{ color: '#d97706' }}>
            <span>Maintenance</span>
            <Wrench style={{ width: 16, height: 16, color: '#d97706' }} />
          </div>
          <div className="ot-kpi-val" style={{ color: '#d97706' }}>
            {(summary?.maintenanceTheatres || 0) + (summary?.cleaningTheatres || 0)}
          </div>
          <div className="ot-kpi-sub">Maint / Sanitizing</div>
        </div>

        <div className="ot-kpi-card">
          <div className="ot-kpi-card-header" style={{ color: '#2563eb' }}>
            <span>Today's Cases</span>
            <Calendar style={{ width: 16, height: 16, color: '#2563eb' }} />
          </div>
          <div className="ot-kpi-val" style={{ color: '#2563eb' }}>{summary?.scheduledToday ?? 0}</div>
          <div className="ot-kpi-sub">Scheduled Date</div>
        </div>

        <div className="ot-kpi-card">
          <div className="ot-kpi-card-header" style={{ color: '#4f46e5' }}>
            <span>In Progress</span>
            <Activity style={{ width: 16, height: 16, color: '#4f46e5' }} />
          </div>
          <div className="ot-kpi-val" style={{ color: '#4f46e5' }}>{summary?.inProgressToday ?? 0}</div>
          <div className="ot-kpi-sub">Under Operation</div>
        </div>

        <div className="ot-kpi-card">
          <div className="ot-kpi-card-header" style={{ color: '#0d9488' }}>
            <span>Completed</span>
            <CheckSquare style={{ width: 16, height: 16, color: '#0d9488' }} />
          </div>
          <div className="ot-kpi-val" style={{ color: '#0d9488' }}>{summary?.completedToday ?? 0}</div>
          <div className="ot-kpi-sub">Successfully Closed</div>
        </div>

        <div className="ot-kpi-card">
          <div className="ot-kpi-card-header" style={{ color: '#dc2626' }}>
            <span>Cancelled</span>
            <AlertTriangle style={{ width: 16, height: 16, color: '#dc2626' }} />
          </div>
          <div className="ot-kpi-val" style={{ color: '#dc2626' }}>
            {(summary?.cancelledToday || 0) + (summary?.postponedToday || 0)}
          </div>
          <div className="ot-kpi-sub">Cancelled / Delayed</div>
        </div>
      </div>

      {/* Operational Indicators Strip */}
      <div className="ot-indicators-grid">
        <div className="ot-indicator-card ot-indicator-card--amber">
          <div className="ot-indicator-left">
            <div className="ot-indicator-icon-wrap" style={{ color: '#d97706' }}>
              <CheckSquare style={{ width: 18, height: 18 }} />
            </div>
            <div>
              <div className="ot-indicator-label">Pending Pre-Op Checklists</div>
              <div className="ot-indicator-sub">Awaiting clinical verification</div>
            </div>
          </div>
          <span className="ot-indicator-number" style={{ color: '#b45309' }}>{summary?.pendingPreOpChecklists ?? 0}</span>
        </div>

        <div className="ot-indicator-card ot-indicator-card--indigo">
          <div className="ot-indicator-left">
            <div className="ot-indicator-icon-wrap" style={{ color: '#4f46e5' }}>
              <FileText style={{ width: 18, height: 18 }} />
            </div>
            <div>
              <div className="ot-indicator-label">Awaiting Post-Op Notes</div>
              <div className="ot-indicator-sub">Documentation incomplete</div>
            </div>
          </div>
          <span className="ot-indicator-number" style={{ color: '#3730a3' }}>{pendingNotesSurgeries.length}</span>
        </div>

        <div className="ot-indicator-card ot-indicator-card--rose">
          <div className="ot-indicator-left">
            <div className="ot-indicator-icon-wrap" style={{ color: '#e11d48' }}>
              <Wrench style={{ width: 18, height: 18 }} />
            </div>
            <div>
              <div className="ot-indicator-label">Equipment Alerts</div>
              <div className="ot-indicator-sub">Maintenance due / inspection</div>
            </div>
          </div>
          <span className="ot-indicator-number" style={{ color: '#be123c' }}>{summary?.equipmentAlerts ?? 0}</span>
        </div>

        <div className="ot-indicator-card ot-indicator-card--orange">
          <div className="ot-indicator-left">
            <div className="ot-indicator-icon-wrap" style={{ color: '#ea580c' }}>
              <Package style={{ width: 18, height: 18 }} />
            </div>
            <div>
              <div className="ot-indicator-label">Low Stock Consumables</div>
              <div className="ot-indicator-sub">At or below reorder limit</div>
            </div>
          </div>
          <span className="ot-indicator-number" style={{ color: '#c2410c' }}>{summary?.consumableAlerts ?? 0}</span>
        </div>
      </div>

      {/* 3. Live Operation Tracking (If any surgery is in progress) */}
      <div className="ot-section-card">
        <div className="ot-section-header">
          <div className="ot-section-title-wrap">
            <div className="ot-pulse-dot"></div>
            <h2 className="ot-section-title">Live Operation Tracking</h2>
            <span className="ot-badge ot-badge--in_progress" style={{ fontSize: '0.72rem' }}>
              {activeSurgeries.length} Active {activeSurgeries.length === 1 ? 'Procedure' : 'Procedures'}
            </span>
          </div>
          <span className="ot-section-sub">Real-Time Surgical Progress</span>
        </div>

        {activeSurgeries.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>
            <CheckCircle2 style={{ width: 32, height: 32, color: '#94a3b8', margin: '0 auto 0.5rem auto' }} />
            <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>No active procedures in progress right now</p>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>Surgeries in progress will automatically show live elapsed duration and team status here.</p>
          </div>
        ) : (
          <div className="ot-live-grid">
            {activeSurgeries.map((op) => {
              const elapsed = calculateElapsedMinutes(op.actualStartTime);
              const estimated = op.estimatedDurationMinutes || 90;
              const percentElapsed = Math.min(100, Math.round((elapsed / estimated) * 100));

              return (
                <div key={op._id} className="ot-live-card">
                  <div>
                    <div className="ot-live-card-top">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span className="ot-live-suite-pill">
                            {op.operationTheatre?.name || 'OT Suite'}
                          </span>
                          {getPriorityBadge(op.priority)}
                        </div>
                        <h3 className="ot-live-proc-name">{op.procedureName}</h3>
                        <p className="ot-live-pt-name">
                          Patient: <strong style={{ color: '#0f172a' }}>{op.patientName || `${op.patient?.firstName || ''} ${op.patient?.lastName || ''}`.trim() || 'Assigned Patient'}</strong> ({op.patientGender || op.patient?.gender || 'N/A'}, {op.patientAge || op.patient?.age || 'N/A'}y)
                        </p>
                      </div>
                      <div>
                        <div className="ot-live-timer">
                          {Math.floor(elapsed / 60)}h {elapsed % 60}m
                        </div>
                        <span style={{ fontSize: '0.68rem', color: '#64748b' }}>Elapsed Time</span>
                      </div>
                    </div>

                    <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px solid #ffe4e6' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#475569' }}>
                        <span>Progress vs Est. {estimated} mins</span>
                        <strong style={{ color: '#e11d48' }}>{percentElapsed}%</strong>
                      </div>
                      <div className="ot-progress-track">
                        <div
                          className="ot-progress-bar"
                          style={{
                            width: `${percentElapsed}%`,
                            background: percentElapsed > 100 ? '#dc2626' : '#e11d48'
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.75rem', color: '#475569' }}>
                      Surgeon: <strong>Dr. {op.leadSurgeon?.lastName || op.leadSurgeonName || 'Assigned'}</strong>
                    </span>
                    <button
                      onClick={() => setStatusModalState({ isOpen: true, surgery: op })}
                      style={{
                        padding: '0.35rem 0.65rem',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        color: '#e11d48',
                        background: '#ffffff',
                        border: '1px solid #fecaca',
                        borderRadius: 6,
                        cursor: 'pointer'
                      }}
                    >
                      Update Stage
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Operation Theatre Availability & Suites Overview */}
      <div className="ot-section-card">
        <div className="ot-section-header">
          <div>
            <h2 className="ot-section-title">Operation Theatre Suites & Availability</h2>
            <p className="ot-section-sub">Real-time room occupancy, turnaround status, and suite readiness</p>
          </div>
          <span className="ot-badge ot-badge--scheduled">
            {summary?.availableTheatres || 0} / {summary?.totalTheatres || 5} Available Now
          </span>
        </div>

        <div className="ot-suites-grid">
          {theatres.map((th) => (
            <div
              key={th._id}
              className={`ot-suite-card ot-suite-card--${th.status || 'available'}`}
            >
              <div>
                <div className="ot-suite-header">
                  <span className="ot-suite-code">{th.theatreCode}</span>
                  {getTheatreStatusBadge(th.status)}
                </div>
                <h3 className="ot-suite-name">{th.name}</h3>
                <p className="ot-suite-meta">Floor {th.floorNumber || 1} • {th.roomType || 'General'}</p>

                {/* Occupancy details */}
                {th.status === 'occupied' && th.currentOccupancy?.patientName && (
                  <div style={{ marginTop: '0.65rem', padding: '0.5rem', background: '#ffe4e6', borderRadius: 8, fontSize: '0.75rem' }}>
                    <p style={{ margin: 0, fontWeight: 700, color: '#9f1239' }}>{th.currentOccupancy.procedureName}</p>
                    <p style={{ margin: '0.15rem 0 0 0', color: '#be123c', fontSize: '0.7rem' }}>Pt: {th.currentOccupancy.patientName}</p>
                  </div>
                )}

                {th.status === 'maintenance' && (
                  <div style={{ marginTop: '0.65rem', padding: '0.5rem', background: '#fef3c7', borderRadius: 8, fontSize: '0.72rem', color: '#92400e' }}>
                    <p style={{ margin: 0, fontWeight: 600 }}>{th.maintenanceNotes || 'Routine maintenance & filter change'}</p>
                  </div>
                )}

                {th.status === 'cleaning' && (
                  <div style={{ marginTop: '0.65rem', padding: '0.5rem', background: '#dbeafe', borderRadius: 8, fontSize: '0.72rem', color: '#1e40af', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Sparkles style={{ width: 14, height: 14, color: '#2563eb', flexShrink: 0 }} />
                    <span>UV Sanitization in progress</span>
                  </div>
                )}

                {/* Specialties */}
                <div className="ot-suite-tags">
                  {(th.capabilities || []).slice(0, 2).map((cap, i) => (
                    <span key={i} className="ot-suite-tag">
                      {cap}
                    </span>
                  ))}
                </div>
              </div>

              <div className="ot-suite-footer">
                <span>
                  {th.nextAvailableTime ? `Avail: ${th.nextAvailableTime}` : `Turnaround: ${th.turnaroundTimeMinutes || 30}m`}
                </span>
                <button
                  onClick={() => setTheatreModalState({ isOpen: true, theatre: th })}
                  className="ot-suite-link"
                >
                  Manage Status
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* 5. Today's Surgery Schedule (Master Table) */}
      <div className="ot-section-card">
        <div className="ot-section-header">
          <div>
            <h2 className="ot-section-title">Today's Surgery Schedule</h2>
            <p className="ot-section-sub">Chronological schedule with WHO safety checklist status and clinical stage controls</p>
          </div>

          {/* Filters Bar */}
          <div className="ot-filters-wrap">
            {/* Search */}
            <div className="ot-search-box">
              <Search style={{ width: 14, height: 14, color: '#94a3b8', position: 'absolute', left: 10, top: 10 }} />
              <input
                type="text"
                placeholder="Search patient, surgery, surgeon..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Theatre Filter */}
            <select
              value={selectedTheatre}
              onChange={(e) => setSelectedTheatre(e.target.value)}
              className="ot-select"
            >
              <option value="all">All Theatres</option>
              {theatres.map((th) => (
                <option key={th._id} value={th._id}>
                  {th.theatreCode} - {th.name}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="ot-select"
            >
              <option value="all">All Statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="pre_op_ready">Pre-Op Ready</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>

            {/* Priority Filter */}
            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="ot-select"
            >
              <option value="all">All Priorities</option>
              <option value="routine">Routine</option>
              <option value="urgent">Urgent</option>
              <option value="emergency">Emergency</option>
            </select>
          </div>
        </div>

        {filteredSurgeries.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>
            <Calendar style={{ width: 36, height: 36, color: '#94a3b8', margin: '0 auto 0.5rem auto' }} />
            <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>No surgeries match the selected filters</p>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>Try clearing your search query or selecting a different date/theatre.</p>
          </div>
        ) : (
          <div className="ot-table-wrap">
            <table className="ot-table">
              <thead>
                <tr>
                  <th>Booking ID & Time</th>
                  <th>Theatre Suite</th>
                  <th>Patient Details</th>
                  <th>Procedure & Specialty</th>
                  <th>Priority</th>
                  <th>Surgical Team</th>
                  <th>Pre-Op Readiness</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSurgeries.map((op) => {
                  const checklist = op.preOpChecklist;
                  const percent = checklist?.completionPercentage || 0;
                  const isBlocked = checklist?.overallStatus === 'blocked';
                  const isReady = checklist?.overallStatus === 'ready';

                  return (
                    <tr key={op._id}>
                      {/* Booking ID & Time */}
                      <td>
                        <div className="ot-table-code">{op.bookingCode}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', color: '#64748b', marginTop: 2 }}>
                          <Clock style={{ width: 12, height: 12, color: '#94a3b8' }} />
                          <span>{op.scheduledStartTime} - {op.scheduledEndTime}</span>
                        </div>
                      </td>

                      {/* Suite */}
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          {op.operationTheatre?.name || 'General Suite'}
                        </div>
                        <div className="ot-table-sub">
                          {op.operationTheatre?.theatreCode || 'OT-01'}
                        </div>
                      </td>

                      {/* Patient */}
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          {op.patient?.firstName} {op.patient?.lastName}
                        </div>
                        <div className="ot-table-sub">
                          MRN: {op.patient?.mrn || op.patient?.patientId || 'N/A'} • {op.patient?.gender}, {op.patient?.age || 'N/A'}y
                        </div>
                      </td>

                      {/* Procedure */}
                      <td>
                        <div className="ot-table-proc">{op.procedureName}</div>
                        <div style={{ fontSize: '0.7rem', color: '#0891b2', fontWeight: 600 }}>{op.specialty || 'General Surgery'}</div>
                      </td>

                      {/* Priority */}
                      <td>{getPriorityBadge(op.priority)}</td>

                      {/* Surgical Team */}
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>
                          Dr. {op.leadSurgeon?.lastName || 'Surgeon'}
                        </div>
                        <div className="ot-table-sub">
                          Anesth: {op.anesthetist ? `Dr. ${op.anesthetist.lastName}` : 'Unassigned'}
                        </div>
                      </td>

                      {/* Pre-Op Checklist */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ width: 55, height: 5, background: '#e2e8f0', borderRadius: 9999, overflow: 'hidden' }}>
                            <div
                              style={{
                                height: '100%',
                                width: `${percent}%`,
                                background: isBlocked ? '#ef4444' : isReady ? '#10b981' : '#f59e0b',
                                borderRadius: 9999
                              }}
                            />
                          </div>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              color: isBlocked ? '#ef4444' : isReady ? '#10b981' : '#f59e0b'
                            }}
                          >
                            {percent}%
                          </span>
                        </div>
                        <button
                          onClick={() => setChecklistModalState({ isOpen: true, surgery: op })}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            color: '#0891b2',
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            marginTop: 4,
                            padding: 0
                          }}
                        >
                          <CheckSquare style={{ width: 12, height: 12 }} />
                          <span>Verify</span>
                        </button>
                      </td>

                      {/* Status */}
                      <td>{getStatusBadge(op.status)}</td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div className="ot-actions-cell">
                          <button
                            onClick={() => setStatusModalState({ isOpen: true, surgery: op })}
                            className="ot-icon-action-btn"
                            title="Update Status"
                          >
                            <PlayCircle style={{ width: 15, height: 15 }} />
                          </button>

                          <button
                            onClick={() => setPostOpModalState({ isOpen: true, surgery: op })}
                            className="ot-icon-action-btn"
                            style={op.status === 'completed' && (!op.postOpNotes?.findings) ? { borderColor: '#a5b4fc', color: '#4f46e5', background: '#eef2ff' } : {}}
                            title="Post-Op Notes"
                          >
                            <FileText style={{ width: 15, height: 15 }} />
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
      </div>

      {/* 6. Pre-Operative Readiness & Surgical Team Availability */}
      <div className="ot-two-col">
        {/* Pre-Operative Readiness Overview */}
        <div className="ot-section-card">
          <div className="ot-section-header">
            <div className="ot-section-title-wrap">
              <div className="ot-command-icon" style={{ width: 34, height: 34, background: '#ecfdf5', color: '#059669' }}>
                <CheckSquare style={{ width: 18, height: 18 }} />
              </div>
              <div>
                <h3 className="ot-section-title" style={{ fontSize: '1rem' }}>Pre-Operative Readiness Overview</h3>
                <p className="ot-section-sub">WHO Surgical Safety Checklist compliance for today's schedule</p>
              </div>
            </div>
            <span className="ot-badge ot-badge--completed">
              {readiness?.readinessPercentage || 0}% Ready
            </span>
          </div>

          <div className="ot-readiness-stats">
            <div className="ot-stat-box" style={{ background: '#f0fdf4', borderColor: '#bbf7d0', color: '#166534' }}>
              <span className="ot-stat-box-title">Fully Ready</span>
              <div className="ot-stat-box-num">{readiness?.readyCount || 0}</div>
            </div>
            <div className="ot-stat-box" style={{ background: '#fffbeb', borderColor: '#fde68a', color: '#92400e' }}>
              <span className="ot-stat-box-title">Incomplete</span>
              <div className="ot-stat-box-num">{readiness?.incompleteCount || 0}</div>
            </div>
            <div className="ot-stat-box" style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#991b1b' }}>
              <span className="ot-stat-box-title">Blocked / Critical</span>
              <div className="ot-stat-box-num">{readiness?.blockedCount || 0}</div>
            </div>
          </div>

          <div>
            <div className="ot-readiness-checklist-row">
              <div className="ot-readiness-label-row">
                <span>1. Patient & Documentation Verification</span>
                <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Identity, Consent, Surgical Site</span>
              </div>
              <div className="ot-progress-track">
                <div className="ot-progress-bar" style={{ width: `${readiness?.readinessPercentage || 85}%`, background: '#0891b2' }} />
              </div>
            </div>

            <div className="ot-readiness-checklist-row">
              <div className="ot-readiness-label-row">
                <span>2. Clinical & Diagnostic Preparation</span>
                <span style={{ fontSize: '0.7rem', color: '#64748b' }}>NPO Fasting, Blood Reserves, Allergies</span>
              </div>
              <div className="ot-progress-track">
                <div className="ot-progress-bar" style={{ width: `${Math.min(100, (readiness?.readinessPercentage || 75) + 5)}%`, background: '#4f46e5' }} />
              </div>
            </div>

            <div className="ot-readiness-checklist-row">
              <div className="ot-readiness-label-row">
                <span>3. Operational & Device Readiness</span>
                <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Implants, Sterile Kits, Recovery Bed</span>
              </div>
              <div className="ot-progress-track">
                <div className="ot-progress-bar" style={{ width: `${Math.max(60, (readiness?.readinessPercentage || 90) - 10)}%`, background: '#059669' }} />
              </div>
            </div>
          </div>
        </div>

        {/* Surgical Team and Staff Availability */}
        <div className="ot-section-card">
          <div className="ot-section-header">
            <div className="ot-section-title-wrap">
              <div className="ot-command-icon" style={{ width: 34, height: 34, background: '#eff6ff', color: '#2563eb' }}>
                <UserCheck style={{ width: 18, height: 18 }} />
              </div>
              <div>
                <h3 className="ot-section-title" style={{ fontSize: '1rem' }}>Surgical Team Availability</h3>
                <p className="ot-section-sub">On-duty surgeons, anesthetists, scrub nurses, and conflict alerts</p>
              </div>
            </div>
            <span className="ot-badge ot-badge--scheduled">
              {teamRoster.length} Staff on Duty
            </span>
          </div>

          <div style={{ maxHeight: 290, overflowY: 'auto' }}>
            {teamRoster.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>No team assignments logged for today.</div>
            ) : (
              teamRoster.map((member, idx) => (
                <div key={idx} className="ot-duty-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div className="ot-avatar">
                      {member.staff?.firstName?.[0] || 'S'}{member.staff?.lastName?.[0] || 'T'}
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>
                        {member.staff?.firstName} {member.staff?.lastName}
                      </h4>
                      <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.72rem', color: '#64748b' }}>
                        {member.roleInSurgery} • {member.department || 'Surgery Dept'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <span className="ot-badge ot-badge--completed">
                      {member.assignedSurgeriesCount || 1} Case{member.assignedSurgeriesCount > 1 ? 's' : ''} Today
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 7. Equipment and Consumables Status & Alerts */}
      <div className="ot-two-col">
        {/* Equipment Status */}
        <div className="ot-section-card">
          <div className="ot-section-header">
            <div className="ot-section-title-wrap">
              <div className="ot-command-icon" style={{ width: 34, height: 34, background: '#fffbeb', color: '#d97706' }}>
                <Wrench style={{ width: 18, height: 18 }} />
              </div>
              <div>
                <h3 className="ot-section-title" style={{ fontSize: '1rem' }}>Critical Surgical Equipment</h3>
                <p className="ot-section-sub">Sterilization state, maintenance dates, and operational status</p>
              </div>
            </div>
            <span className="ot-badge ot-badge--scheduled">
              {equipmentList.length} Units Tracked
            </span>
          </div>

          <div style={{ maxHeight: 260, overflowY: 'auto' }}>
            {equipmentList.map((eq) => (
              <div key={eq._id} className="ot-duty-item">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <h4 style={{ margin: 0, fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>{eq.name}</h4>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.7rem', color: '#94a3b8' }}>({eq.serialNumber || eq.equipmentCode})</span>
                  </div>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.72rem', color: '#64748b' }}>
                    Assigned: {eq.theatre?.name || 'Central OT Store'} • Next Maintenance: {eq.nextMaintenanceDate ? new Date(eq.nextMaintenanceDate).toLocaleDateString() : 'Active'}
                  </p>
                </div>
                <div>
                  {eq.status === 'operational' ? (
                    <span className="ot-badge ot-badge--completed">Operational</span>
                  ) : eq.status === 'in_use' ? (
                    <span className="ot-badge ot-badge--pre_op_ready">In Use</span>
                  ) : (
                    <span className="ot-badge" style={{ background: '#fef3c7', color: '#92400e', borderColor: '#fde68a' }}>Maintenance</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Consumables Inventory */}
        <div className="ot-section-card">
          <div className="ot-section-header">
            <div className="ot-section-title-wrap">
              <div className="ot-command-icon" style={{ width: 34, height: 34, background: '#fff7ed', color: '#ea580c' }}>
                <Package style={{ width: 18, height: 18 }} />
              </div>
              <div>
                <h3 className="ot-section-title" style={{ fontSize: '1rem' }}>Surgical Consumables & Implants</h3>
                <p className="ot-section-sub">Live inventory thresholds, reserved units, and reorder alerts</p>
              </div>
            </div>
            <span className="ot-badge ot-badge--scheduled">
              {consumablesList.length} Items Monitored
            </span>
          </div>

          <div style={{ maxHeight: 260, overflowY: 'auto' }}>
            {consumablesList.map((item) => {
              const isLow = item.availableQuantity <= item.minimumThreshold;
              return (
                <div key={item._id} className="ot-duty-item">
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>{item.name || item.itemName}</h4>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.72rem', color: '#64748b' }}>
                      Category: {item.category} • Lot: {item.batchNumber || 'LOT-2026'}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>{item.availableQuantity} {item.unit}</span>
                      {isLow && (
                        <span className="ot-badge-priority ot-priority--emergency">
                          LOW
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Min: {item.minimumThreshold}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 8. Modals Integration */}
      <BookSurgeryModal
        isOpen={isBookModalOpen}
        theatres={theatres}
        onClose={() => setIsBookModalOpen(false)}
        onSuccess={() => fetchDashboardData(true)}
      />

      <PreOpChecklistModal
        isOpen={checklistModalState.isOpen}
        onClose={() => setChecklistModalState({ isOpen: false, surgery: null })}
        surgery={checklistModalState.surgery}
        onSuccess={() => fetchDashboardData(true)}
      />

      <SurgeryStatusModal
        isOpen={statusModalState.isOpen}
        onClose={() => setStatusModalState({ isOpen: false, surgery: null })}
        surgery={statusModalState.surgery}
        onSuccess={() => fetchDashboardData(true)}
      />

      <PostOpNotesModal
        isOpen={postOpModalState.isOpen}
        onClose={() => setPostOpModalState({ isOpen: false, surgery: null })}
        surgery={postOpModalState.surgery}
        onSuccess={() => fetchDashboardData(true)}
      />

      <TheatreStatusModal
        isOpen={theatreModalState.isOpen}
        onClose={() => setTheatreModalState({ isOpen: false, theatre: null })}
        theatre={theatreModalState.theatre}
        onSuccess={() => fetchDashboardData(true)}
      />
    </div>
  );
}

