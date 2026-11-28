/**
 * Nurse Alerts Tab (Emergency Alerts & Clinical Call Station Console)
 * 
 * Production-ready console for the Nursing Care Station:
 * - Real-time monitoring of clinical emergency alerts, abnormal vitals, STAT orders, and room call signals
 * - Real-time elapsed duration counters calculated from persisted timestamps
 * - 5 Interactive Summary KPI cards with dynamic filter navigation (Active Critical, High Priority, Unacknowledged, Assigned to Me, Resolved Today)
 * - Multi-field search and filters (priority, status, category, ward, assigned scope, sort order)
 * - Complete clinical lifecycle transitions: Trigger -> Active -> Acknowledge -> In Progress -> Escalate -> Resolve / Close
 * - Idempotent clinical alert synchronization with abnormal vitals and STAT doctor instructions
 * - Rich alert detail drawer / modal with chronological activityHistory audit trail and cross-navigation to Vitals, Instructions, Medications, and Handover
 * - Validated transitions, server-side attribution, and responsive layout across all viewports
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  RefreshCw,
  Volume2,
  Check,
  Search,
  Clock,
  User,
  MapPin,
  ShieldAlert,
  X,
  Radio,
  Info,
  UserCheck,
  FileText,
  Activity,
  HeartPulse,
  ArrowUpRight,
  Play,
  Share2,
  Eye,
} from 'lucide-react';
import { nurseService } from '../../../services/nurse.service';

export default function NurseAlertsTab({ user: _user, onNavigateTab }) {
  const [alerts, setAlerts] = useState([]);
  const [kpis, setKpis] = useState({
    totalActive: 0,
    activeCritical: 0,
    highPriority: 0,
    unacknowledged: 0,
    assignedToMe: 0,
    resolvedToday: 0,
  });
  const [inpatients, setInpatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [syncLoading, setSyncLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(new Date());

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [wardFilter, setWardFilter] = useState('all');
  const [assignedFilter, setAssignedFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  // Trigger Alert Modal State
  const [showTriggerModal, setShowTriggerModal] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [newCall, setNewCall] = useState({
    room: '',
    bed: '',
    ward: 'Ward 3A - Medical',
    patientName: '',
    patientId: '',
    category: 'Bedside Call Light',
    priority: 'Urgent',
    urgency: 'Urgent',
    type: 'Bedside Call Light',
    details: '',
  });

  // Action Modals State
  const [ackModalAlert, setAckModalAlert] = useState(null);
  const [responderNote, setResponderNote] = useState('');

  const [startModalAlert, setStartModalAlert] = useState(null);
  const [startNotes, setStartNotes] = useState('');

  const [escalateModalAlert, setEscalateModalAlert] = useState(null);
  const [escalationData, setEscalationData] = useState({
    escalatedToRole: 'DOCTOR',
    escalatedTo: 'Attending Physician On Duty',
    escalationReason: '',
  });

  const [resolveModalAlert, setResolveModalAlert] = useState(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  // Detail Drawer / Modal
  const [selectedAlertForDetail, setSelectedAlertForDetail] = useState(null);

  // Live timer tick for real-time elapsed seconds
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const pollIntervalRef = useRef(null);

  // Format Elapsed Waiting Duration from persisted timestamp
  const formatElapsedTime = (dateString) => {
    if (!dateString) return 'Just now';
    const created = new Date(dateString);
    const diffMs = currentTime - created.getTime();
    if (diffMs < 0) return 'Just now';
    const diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ${diffMin % 60}m ago`;
    return created.toLocaleDateString();
  };

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [alertsRes, kpiRes, inpatientsRes] = await Promise.all([
        nurseService.getAlerts({
          status: statusFilter !== 'all' ? statusFilter : undefined,
          priority: priorityFilter !== 'all' ? priorityFilter : undefined,
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
          ward: wardFilter !== 'all' ? wardFilter : undefined,
          assignedTo: assignedFilter === 'me' ? 'me' : undefined,
          search: searchQuery.trim() || undefined,
          sortBy: sortBy,
        }),
        nurseService.getAlertKPIs({
          ward: wardFilter !== 'all' ? wardFilter : undefined,
        }),
        nurseService.getInpatients(),
      ]);

      setAlerts(alertsRes.data || []);
      if (kpiRes.data) {
        setKpis(kpiRes.data);
      }
      setInpatients(inpatientsRes.data || []);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Failed to load emergency alerts:', err);
      if (!silent) {
        setFeedback({
          type: 'error',
          text: err.response?.data?.message || err.message || 'Failed to retrieve emergency alerts from server.',
        });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, priorityFilter, categoryFilter, wardFilter, assignedFilter, searchQuery, sortBy]);

  // Initial fetch and dependency watch
  useEffect(() => {
    loadData();
  }, [loadData]);

  // Periodic polling (every 15s) and timer tick for live elapsed display
  useEffect(() => {
    const timerInterval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 15000);

    pollIntervalRef.current = setInterval(() => {
      loadData(true);
    }, 15000);

    return () => {
      clearInterval(timerInterval);
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [loadData]);

  // Idempotent Clinical Alert Sync (Abnormal vitals & STAT doctor orders)
  const handleSyncClinicalAlerts = async () => {
    setSyncLoading(true);
    setFeedback(null);
    try {
      const res = await nurseService.syncClinicalAlerts();
      const count = res.data?.syncedCount || 0;
      setFeedback({
        type: 'success',
        text: count > 0
          ? `Clinical alert sync completed: ${count} new critical/STAT event(s) ingested into active alerts console.`
          : 'Clinical alert sync completed: All abnormal vitals and STAT directives are already synchronized.',
      });
      loadData(true);
    } catch (err) {
      console.error('Sync clinical alerts error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to synchronize clinical alerts from vitals and doctor instructions.',
      });
    } finally {
      setSyncLoading(false);
    }
  };

  // Handle Admitted Patient Selection in Trigger Modal
  const handleSelectPatient = (pId) => {
    setSelectedPatientId(pId);
    if (!pId) {
      setNewCall((prev) => ({
        ...prev,
        patientName: '',
        patientId: '',
        room: '',
        bed: '',
      }));
      return;
    }

    const patient = inpatients.find((p) => p.patientId === pId);
    if (patient) {
      setNewCall((prev) => ({
        ...prev,
        patientId: patient.patientId,
        patientName: patient.patientName || patient.name || 'Inpatient',
        room: patient.room || 'Room 301',
        bed: patient.bed || 'Bed 301-A',
        ward: patient.ward || 'Ward 3A - Medical',
      }));
    }
  };

  // Submit Trigger Alert (POST /api/v1/nurse/alerts)
  const handleSubmitTrigger = async (e) => {
    e.preventDefault();
    if (!newCall.room.trim() || !newCall.bed.trim()) {
      setFeedback({
        type: 'error',
        text: 'Room number and bed identifier are required.',
      });
      return;
    }

    setActionLoading(true);
    setFeedback(null);
    try {
      await nurseService.triggerAlert({
        room: newCall.room.trim(),
        bed: newCall.bed.trim(),
        ward: newCall.ward.trim(),
        patientName: newCall.patientName.trim(),
        patientId: newCall.patientId.trim(),
        category: newCall.category,
        priority: newCall.priority,
        urgency: newCall.priority,
        type: newCall.type || newCall.category,
        details: newCall.details.trim() || `${newCall.category} activated from clinical console`,
        source: 'Manual Console Trigger',
      });

      setFeedback({
        type: 'success',
        text: `Emergency alert activated for ${newCall.room} (${newCall.bed}). Persisted to clinical emergency log.`,
      });
      setShowTriggerModal(false);
      setSelectedPatientId('');
      setNewCall({
        room: '',
        bed: '',
        ward: 'Ward 3A - Medical',
        patientName: '',
        patientId: '',
        category: 'Bedside Call Light',
        priority: 'Urgent',
        urgency: 'Urgent',
        type: 'Bedside Call Light',
        details: '',
      });
      loadData();
    } catch (err) {
      console.error('Trigger alert error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to trigger emergency alert.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Acknowledge Action (POST /api/v1/nurse/alerts/:id/acknowledge)
  const handleConfirmAcknowledge = async () => {
    if (!ackModalAlert) return;
    setActionLoading(true);
    setFeedback(null);
    try {
      await nurseService.acknowledgeAlert(ackModalAlert._id || ackModalAlert.id, responderNote);
      setFeedback({
        type: 'success',
        text: `Alert ${ackModalAlert.alertCode || ''} acknowledged for ${ackModalAlert.room} (${ackModalAlert.bed}). Nursing response logged.`,
      });
      setAckModalAlert(null);
      setResponderNote('');
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to acknowledge alert.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Start Response Action (POST /api/v1/nurse/alerts/:id/start)
  const handleConfirmStartResponse = async () => {
    if (!startModalAlert) return;
    setActionLoading(true);
    setFeedback(null);
    try {
      await nurseService.startAlertResponse(startModalAlert._id || startModalAlert.id, startNotes);
      setFeedback({
        type: 'success',
        text: `Response started for alert ${startModalAlert.alertCode || ''}. Status updated to In Progress.`,
      });
      setStartModalAlert(null);
      setStartNotes('');
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to start alert response.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Escalate Alert Action (POST /api/v1/nurse/alerts/:id/escalate)
  const handleConfirmEscalate = async () => {
    if (!escalateModalAlert) return;
    if (!escalationData.escalationReason.trim()) {
      setFeedback({
        type: 'error',
        text: 'A clear escalation rationale/clinical reason is required.',
      });
      return;
    }

    setActionLoading(true);
    setFeedback(null);
    try {
      await nurseService.escalateAlert(escalateModalAlert._id || escalateModalAlert.id, {
        escalatedToRole: escalationData.escalatedToRole,
        escalatedTo: escalationData.escalatedTo.trim(),
        escalationReason: escalationData.escalationReason.trim(),
      });
      setFeedback({
        type: 'success',
        text: `Alert ${escalateModalAlert.alertCode || ''} escalated to ${escalationData.escalatedToRole} (${escalationData.escalatedTo}). Priority set to Critical.`,
      });
      setEscalateModalAlert(null);
      setEscalationData({
        escalatedToRole: 'DOCTOR',
        escalatedTo: 'Attending Physician On Duty',
        escalationReason: '',
      });
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to escalate alert.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Resolve Action (POST /api/v1/nurse/alerts/:id/resolve)
  const handleConfirmResolve = async () => {
    if (!resolveModalAlert) return;
    setActionLoading(true);
    setFeedback(null);
    try {
      await nurseService.resolveAlert(resolveModalAlert._id || resolveModalAlert.id, resolutionNotes);
      setFeedback({
        type: 'success',
        text: `Alert ${resolveModalAlert.alertCode || ''} for ${resolveModalAlert.room} (${resolveModalAlert.bed}) resolved and archived to resolved shift history.`,
      });
      setResolveModalAlert(null);
      setResolutionNotes('');
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to resolve and clear alert.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Priority color and badge styling
  const getPriorityStyle = (priority, urgency) => {
    const val = (priority || urgency || 'Normal').toUpperCase();
    if (val === 'CRITICAL') {
      return {
        bg: '#fee2e2',
        color: '#dc2626',
        border: '#ef4444',
        label: 'Critical',
        icon: ShieldAlert,
      };
    }
    if (val === 'HIGH' || val === 'URGENT') {
      return {
        bg: '#ffedd5',
        color: '#ea580c',
        border: '#f97316',
        label: val === 'URGENT' ? 'Urgent' : 'High',
        icon: AlertTriangle,
      };
    }
    if (val === 'MEDIUM') {
      return {
        bg: '#e0f2fe',
        color: '#0284c7',
        border: '#38bdf8',
        label: 'Medium',
        icon: Bell,
      };
    }
    return {
      bg: '#f1f5f9',
      color: '#475569',
      border: '#cbd5e1',
      label: 'Low / Normal',
      icon: Info,
    };
  };

  // Status badge styling
  const getStatusBadge = (status) => {
    switch (status) {
      case 'Active':
        return {
          bg: '#fee2e2',
          color: '#b91c1c',
          border: '#f87171',
          label: 'Active (Unacknowledged)',
          icon: Bell,
        };
      case 'Acknowledged':
        return {
          bg: '#e0f2fe',
          color: '#0369a1',
          border: '#7dd3fc',
          label: 'Acknowledged',
          icon: Check,
        };
      case 'In Progress':
        return {
          bg: '#f3e8ff',
          color: '#7e22ce',
          border: '#d8b4fe',
          label: 'In Progress',
          icon: Play,
        };
      case 'Escalated':
        return {
          bg: '#fff1f2',
          color: '#be123c',
          border: '#fda4af',
          label: 'Escalated',
          icon: ArrowUpRight,
        };
      case 'Resolved':
        return {
          bg: '#ecfdf5',
          color: '#047857',
          border: '#a7f3d0',
          label: 'Resolved',
          icon: CheckCircle2,
        };
      case 'Closed':
        return {
          bg: '#f1f5f9',
          color: '#475569',
          border: '#cbd5e1',
          label: 'Closed',
          icon: CheckCircle2,
        };
      default:
        return {
          bg: '#f8fafc',
          color: '#64748b',
          border: '#e2e8f0',
          label: status || 'Unknown',
          icon: Info,
        };
    }
  };

  // Unique wards for filter dropdown
  const availableWards = Array.from(new Set(alerts.map((a) => a.ward).filter(Boolean)));

  return (
    <div className="nurse-container">
      {/* A. Page Header */}
      <div className="rec-header">
        <div className="rec-header-left">
          <div className="nurse-status-badge">
            <Radio size={13} style={{ color: '#0891b2' }} />
            <span>NURSING CARE STATION • EMERGENCY ALERTS CONSOLE</span>
          </div>
          <h1 className="rec-header-title">Emergency Alerts</h1>
          <p className="rec-header-subtitle">
            Monitor and respond promptly to critical patient alerts, abnormal vitals, STAT physician orders, and bedside call signals across inpatient units.
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginTop: '0.35rem', fontSize: '0.75rem', color: '#64748b' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
              Live Console Monitoring
            </span>
            <span>•</span>
            <span>Last refreshed: {lastUpdated.toLocaleTimeString()}</span>
            <span>•</span>
            <span>Facility: Green Dwarf Hospital</span>
          </div>
        </div>

        <div className="rec-header-actions">
          <button
            onClick={handleSyncClinicalAlerts}
            disabled={syncLoading || loading}
            className="rec-btn rec-btn--secondary"
            title="Scan abnormal vitals and STAT doctor instructions to sync pending clinical alerts"
            style={{ borderColor: '#0891b2', color: '#0891b2' }}
          >
            <Activity size={15} className={syncLoading ? 'rec-spin' : ''} />
            <span>{syncLoading ? 'Syncing...' : 'Sync Clinical Alerts'}</span>
          </button>

          <button
            onClick={() => setShowTriggerModal(true)}
            className="rec-btn rec-btn--danger"
            style={{ background: '#dc2626', borderColor: '#b91c1c' }}
          >
            <AlertTriangle size={15} />
            <span>+ Trigger Emergency Alert</span>
          </button>
        </div>
      </div>

      {/* Operational Notice Banner */}
      <div
        style={{
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '10px',
          padding: '0.75rem 1rem',
          marginBottom: '1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          fontSize: '0.8rem',
          color: '#475569',
        }}
      >
        <Info size={16} style={{ color: '#0891b2', flexShrink: 0 }} />
        <span>
          <strong>Clinical Alert Policy:</strong> Critical and STAT alerts require immediate nursing acknowledgement within 60 seconds. Responses must be documented in the clinical log. For respiratory arrest or cardiac emergencies, initiate Code Blue protocol immediately.
        </span>
      </div>

      {/* Feedback Toast */}
      {feedback && (
        <div
          className={`rec-alert ${feedback.type === 'error' ? 'rec-alert--error' : 'rec-alert--success'}`}
          style={{ marginBottom: '1.25rem' }}
        >
          {feedback.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span style={{ flex: 1 }}>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1rem' }}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* B. Summary Cards (Real Backend Counts) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
          width: '100%',
        }}
      >
        {/* Card 1: Active Critical Alerts */}
        <div
          onClick={() => {
            setStatusFilter('Active');
            setPriorityFilter('Critical');
            setAssignedFilter('all');
          }}
          className="nurse-card"
          style={{
            margin: 0,
            cursor: 'pointer',
            padding: '1.1rem 1.25rem',
            borderTop: '4px solid #dc2626',
            background: statusFilter === 'Active' && priorityFilter === 'Critical' ? '#fef2f2' : 'var(--bg-card)',
            boxShadow: statusFilter === 'Active' && priorityFilter === 'Critical' ? '0 0 0 2px #dc2626' : undefined,
            transition: 'all 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Active Critical Alerts
            </span>
            <ShieldAlert size={18} style={{ color: '#dc2626' }} />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#b91c1c', marginTop: '0.35rem' }}>
            {kpis.activeCritical}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
            Immediate STAT bedside response
          </div>
        </div>

        {/* Card 2: High-Priority Alerts */}
        <div
          onClick={() => {
            setStatusFilter('all');
            setPriorityFilter('High');
            setAssignedFilter('all');
          }}
          className="nurse-card"
          style={{
            margin: 0,
            cursor: 'pointer',
            padding: '1.1rem 1.25rem',
            borderTop: '4px solid #ea580c',
            background: priorityFilter === 'High' ? '#fff7ed' : 'var(--bg-card)',
            boxShadow: priorityFilter === 'High' ? '0 0 0 2px #ea580c' : undefined,
            transition: 'all 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              High-Priority Alerts
            </span>
            <AlertTriangle size={18} style={{ color: '#ea580c' }} />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#c2410c', marginTop: '0.35rem' }}>
            {kpis.highPriority}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
            Urgent attention required
          </div>
        </div>

        {/* Card 3: Unacknowledged Alerts */}
        <div
          onClick={() => {
            setStatusFilter('Active');
            setPriorityFilter('all');
            setAssignedFilter('all');
          }}
          className="nurse-card"
          style={{
            margin: 0,
            cursor: 'pointer',
            padding: '1.1rem 1.25rem',
            borderTop: '4px solid #f59e0b',
            background: statusFilter === 'Active' && priorityFilter === 'all' ? '#fffbeb' : 'var(--bg-card)',
            boxShadow: statusFilter === 'Active' && priorityFilter === 'all' ? '0 0 0 2px #f59e0b' : undefined,
            transition: 'all 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Unacknowledged
            </span>
            <Clock size={18} style={{ color: '#f59e0b' }} />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#d97706', marginTop: '0.35rem' }}>
            {kpis.unacknowledged}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
            Awaiting initial acknowledgement
          </div>
        </div>

        {/* Card 4: Alerts Assigned to Me */}
        <div
          onClick={() => {
            setAssignedFilter(assignedFilter === 'me' ? 'all' : 'me');
            setStatusFilter('all');
            setPriorityFilter('all');
          }}
          className="nurse-card"
          style={{
            margin: 0,
            cursor: 'pointer',
            padding: '1.1rem 1.25rem',
            borderTop: '4px solid #0891b2',
            background: assignedFilter === 'me' ? '#ecfeff' : 'var(--bg-card)',
            boxShadow: assignedFilter === 'me' ? '0 0 0 2px #0891b2' : undefined,
            transition: 'all 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Assigned to Me
            </span>
            <UserCheck size={18} style={{ color: '#0891b2' }} />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#0e7490', marginTop: '0.35rem' }}>
            {kpis.assignedToMe}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
            Directly assigned responder
          </div>
        </div>

        {/* Card 5: Resolved Alerts Today */}
        <div
          onClick={() => {
            setStatusFilter('Resolved');
            setPriorityFilter('all');
            setAssignedFilter('all');
          }}
          className="nurse-card"
          style={{
            margin: 0,
            cursor: 'pointer',
            padding: '1.1rem 1.25rem',
            borderTop: '4px solid #10b981',
            background: statusFilter === 'Resolved' ? '#f0fdf4' : 'var(--bg-card)',
            boxShadow: statusFilter === 'Resolved' ? '0 0 0 2px #10b981' : undefined,
            transition: 'all 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Resolved Today
            </span>
            <CheckCircle2 size={18} style={{ color: '#10b981' }} />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#059669', marginTop: '0.35rem' }}>
            {kpis.resolvedToday}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
            Resolved shift events
          </div>
        </div>
      </div>

      {/* Critical Alert Warning Banner */}
      {kpis.activeCritical > 0 && (
        <div
          style={{
            background: 'linear-gradient(135deg, #be123c 0%, #991b1b 100%)',
            color: '#ffffff',
            borderRadius: '12px',
            padding: '1.15rem 1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1.5rem',
            boxShadow: '0 10px 25px -5px rgba(225, 29, 72, 0.3)',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Volume2 size={24} />
            </div>
            <div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                {kpis.activeCritical} Active Critical Alert{kpis.activeCritical > 1 ? 's' : ''} Requiring Immediate Attendance
              </div>
              <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>
                Bedside response or rapid escalation required under emergency patient safety protocol.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              onClick={() => {
                setStatusFilter('Active');
                setPriorityFilter('Critical');
              }}
              className="rec-btn"
              style={{ background: 'var(--bg-card)', color: '#991b1b', fontWeight: 700 }}
            >
              Filter Critical Calls
            </button>
          </div>
        </div>
      )}

      {/* Filters and Search Bar */}
      <div
        className="nurse-card"
        style={{
          marginBottom: '1.5rem',
          padding: '1.15rem 1.4rem',
        }}
      >
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Search Input */}
          <div style={{ flex: '1 1 240px', position: 'relative' }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: '14px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#94a3b8',
              }}
            />
            <input
              type="text"
              placeholder="Search by patient name, UHID, alert code, room, bed..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rec-form-input"
              style={{ paddingLeft: '40px' }}
            />
          </div>

          {/* Priority Filter */}
          <div style={{ minWidth: '140px' }}>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="rec-form-select"
            >
              <option value="all">All Priorities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          {/* Status Filter */}
          <div style={{ minWidth: '150px' }}>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rec-form-select"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Acknowledged">Acknowledged</option>
              <option value="In Progress">In Progress</option>
              <option value="Escalated">Escalated</option>
              <option value="Resolved">Resolved</option>
            </select>
          </div>

          {/* Category Filter */}
          <div style={{ minWidth: '170px' }}>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rec-form-select"
            >
              <option value="all">All Categories</option>
              <option value="Clinical Vitals">Clinical Vitals</option>
              <option value="Physician Directive">Physician Directive (STAT)</option>
              <option value="Emergency/Casualty">Emergency / Casualty</option>
              <option value="Bedside Call Light">Bedside Call Light</option>
              <option value="Medication Safety">Medication Safety</option>
              <option value="Care Checklist">Care Checklist</option>
              <option value="Security/Staff Assist">Staff Assist / Security</option>
            </select>
          </div>

          {/* Ward Filter */}
          {availableWards.length > 0 && (
            <div style={{ minWidth: '140px' }}>
              <select
                value={wardFilter}
                onChange={(e) => setWardFilter(e.target.value)}
                className="rec-form-select"
              >
                <option value="all">All Wards</option>
                {availableWards.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </div>
          )}

          {/* Scope Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <button
              onClick={() => setAssignedFilter(assignedFilter === 'me' ? 'all' : 'me')}
              className={`rec-btn rec-btn--sm ${assignedFilter === 'me' ? 'rec-btn--primary' : 'rec-btn--secondary'}`}
              style={{ height: '38px', padding: '0 0.85rem' }}
            >
              <UserCheck size={14} />
              <span>Assigned to Me</span>
            </button>
          </div>

          {/* Sort By */}
          <div style={{ minWidth: '140px' }}>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rec-form-select"
            >
              <option value="priority">Priority First</option>
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>

          {/* Reset Filters Button */}
          {(statusFilter !== 'all' || priorityFilter !== 'all' || categoryFilter !== 'all' || wardFilter !== 'all' || assignedFilter !== 'all' || searchQuery) && (
            <button
              onClick={() => {
                setStatusFilter('all');
                setPriorityFilter('all');
                setCategoryFilter('all');
                setWardFilter('all');
                setAssignedFilter('all');
                setSearchQuery('');
                setSortBy('newest');
              }}
              className="rec-btn rec-btn--secondary rec-btn--sm"
              style={{ height: '38px' }}
            >
              <X size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* 4. Emergency Alerts List / Cards */}
      {loading ? (
        <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
          <RefreshCw size={26} className="rec-spin" style={{ margin: '0 auto 0.65rem', display: 'block', color: '#0891b2' }} />
          <span style={{ fontSize: '0.9rem' }}>Monitoring active emergency alerts and clinical signals...</span>
        </div>
      ) : alerts.length === 0 ? (
        <div className="nurse-card rec-empty-state">
          <CheckCircle2 size={44} style={{ color: '#10b981', margin: '0 auto 0.85rem', display: 'block' }} />
          <div className="rec-empty-state-title">No Emergency Alerts Match Filter</div>
          <p className="rec-empty-state-desc">
            {statusFilter === 'Active'
              ? 'All patient emergency alerts and clinical signals on this unit are currently cleared.'
              : 'No alert records match the selected search, priority, status, or category criteria.'}
          </p>
          {(statusFilter !== 'all' || priorityFilter !== 'all' || categoryFilter !== 'all' || wardFilter !== 'all' || assignedFilter !== 'all' || searchQuery) && (
            <button
              onClick={() => {
                setStatusFilter('all');
                setPriorityFilter('all');
                setCategoryFilter('all');
                setWardFilter('all');
                setAssignedFilter('all');
                setSearchQuery('');
              }}
              className="rec-btn rec-btn--primary rec-btn--sm"
            >
              Clear All Filters
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', width: '100%' }}>
          {alerts.map((alt) => {
            const priStyle = getPriorityStyle(alt.priority, alt.urgency);
            const statusStyle = getStatusBadge(alt.status);
            const isCritical = priStyle.label === 'Critical';
            const isActive = alt.status === 'Active';
            const isAcknowledged = alt.status === 'Acknowledged';
            const isInProgress = alt.status === 'In Progress';
            const isEscalated = alt.status === 'Escalated';
            const isResolved = alt.status === 'Resolved';

            const PriorityIcon = priStyle.icon;
            const StatusIcon = statusStyle.icon;

            const cardBorderColor = isCritical ? '#dc2626' : priStyle.border;
            const cardBg = isCritical && (isActive || isEscalated)
              ? '#fff5f5'
              : isActive
              ? '#fffbfa'
              : isInProgress
              ? '#faf5ff'
              : isAcknowledged
              ? '#f0f9ff'
              : isResolved
              ? '#f0fdf4'
              : 'var(--bg-card)';

            return (
              <div
                key={alt._id || alt.id}
                className="nurse-card"
                style={{
                  margin: 0,
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  borderLeft: `5px solid ${cardBorderColor}`,
                  background: cardBg,
                  boxShadow: isCritical && (isActive || isEscalated) ? '0 8px 25px -4px rgba(220, 38, 38, 0.2)' : undefined,
                  transition: 'all 0.2s ease',
                  padding: '1.2rem',
                }}
              >
                {/* Card Top: Code, Priority & Status */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.85rem', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '8px',
                        background: priStyle.bg,
                        color: priStyle.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <PriorityIcon size={20} className={isActive && isCritical ? 'rec-spin' : ''} style={{ animationDuration: '3s' }} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>
                        {alt.alertCode || `#ALT-${(alt._id || alt.id || '').toString().slice(-6).toUpperCase()}`}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        {alt.category || alt.type || 'Clinical Alert'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.55rem',
                        borderRadius: '999px',
                        background: priStyle.bg,
                        color: priStyle.color,
                        border: `1px solid ${priStyle.border}`,
                      }}
                    >
                      <PriorityIcon size={11} />
                      {priStyle.label} Priority
                    </span>

                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        padding: '0.15rem 0.5rem',
                        borderRadius: '999px',
                        background: statusStyle.bg,
                        color: statusStyle.color,
                        border: `1px solid ${statusStyle.border}`,
                      }}
                    >
                      <StatusIcon size={10} />
                      {statusStyle.label}
                    </span>
                  </div>
                </div>

                {/* Patient & Location info */}
                <div
                  style={{
                    background: 'var(--bg-main, #f8fafc)',
                    borderRadius: '8px',
                    padding: '0.75rem 0.85rem',
                    marginBottom: '0.85rem',
                    fontSize: '0.82rem',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <div style={{ fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <User size={14} style={{ color: '#0891b2' }} />
                      <span>{alt.patientName || 'Unassigned Patient'}</span>
                    </div>
                    {alt.patientId && (
                      <span style={{ fontSize: '0.72rem', color: '#64748b', fontFamily: 'monospace' }}>
                        ID: {alt.patientId}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.75rem', color: '#475569' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <MapPin size={12} style={{ color: '#94a3b8' }} />
                      <strong>{alt.room || 'Room ?'}</strong> • {alt.bed || 'Bed ?'}
                    </span>
                    {alt.ward && (
                      <span style={{ color: '#64748b' }}>
                        {alt.ward}
                      </span>
                    )}
                  </div>
                </div>

                {/* Alert Summary / Details */}
                <div style={{ marginBottom: '0.85rem', flex: 1 }}>
                  <div style={{ fontSize: '0.83rem', color: '#1e293b', fontWeight: 600, lineHeight: 1.4 }}>
                    {alt.details || alt.type || 'Emergency alert triggered.'}
                  </div>
                  {alt.source && (
                    <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.25rem' }}>
                      Source: {alt.source}
                      {alt.sourceRecordType && ` (${alt.sourceRecordType})`}
                    </div>
                  )}
                </div>

                {/* Operational Details (Responder, Escalation, Timestamps) */}
                <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.65rem', marginBottom: '0.85rem', fontSize: '0.72rem', color: '#64748b', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Clock size={11} /> Reported:
                    </span>
                    <strong style={{ color: isCritical && isActive ? '#dc2626' : '#475569' }}>
                      {formatElapsedTime(alt.createdAt)}
                    </strong>
                  </div>

                  {isEscalated && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#be123c' }}>
                      <span>Escalated to:</span>
                      <strong>{alt.escalatedToRole || 'DOCTOR'} ({alt.escalatedTo || 'Staff'})</strong>
                    </div>
                  )}

                  {isInProgress && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#7e22ce' }}>
                      <span>Responding:</span>
                      <strong>{alt.inProgressByName || alt.acknowledgedByName || 'Nurse'}</strong>
                    </div>
                  )}

                  {isAcknowledged && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0369a1' }}>
                      <span>Acknowledged by:</span>
                      <strong>{alt.acknowledgedByName || 'Nurse'}</strong>
                    </div>
                  )}

                  {isResolved && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#047857' }}>
                      <span>Resolved by:</span>
                      <strong>{alt.resolvedByName || 'Staff'}</strong>
                    </div>
                  )}
                </div>

                {/* 5. Alert Lifecycle Action Buttons */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', marginTop: 'auto' }}>
                  {/* View Details Button (Always Available) */}
                  <button
                    onClick={() => setSelectedAlertForDetail(alt)}
                    className="rec-btn rec-btn--secondary rec-btn--sm"
                    style={{ flex: 1, minWidth: '70px', padding: '0.35rem 0.6rem' }}
                    title="View complete clinical details and audit timeline"
                  >
                    <Eye size={13} />
                    <span>Details</span>
                  </button>

                  {/* Lifecycle: Active -> Acknowledge */}
                  {isActive && (
                    <button
                      onClick={() => {
                        setAckModalAlert(alt);
                        setResponderNote('');
                      }}
                      className="rec-btn rec-btn--primary rec-btn--sm"
                      style={{ flex: 1, minWidth: '100px', background: '#0284c7', borderColor: '#0284c7' }}
                    >
                      <Check size={13} />
                      <span>Acknowledge</span>
                    </button>
                  )}

                  {/* Lifecycle: Active or Acknowledged -> Start Response */}
                  {(isActive || isAcknowledged) && (
                    <button
                      onClick={() => {
                        setStartModalAlert(alt);
                        setStartNotes('');
                      }}
                      className="rec-btn rec-btn--secondary rec-btn--sm"
                      style={{ flex: 1, minWidth: '95px', color: '#7e22ce', borderColor: '#d8b4fe' }}
                    >
                      <Play size={13} />
                      <span>Respond</span>
                    </button>
                  )}

                  {/* Lifecycle: Escalate (Available if not resolved/closed) */}
                  {!isResolved && alt.status !== 'Closed' && (
                    <button
                      onClick={() => {
                        setEscalateModalAlert(alt);
                        setEscalationData({
                          escalatedToRole: 'DOCTOR',
                          escalatedTo: 'Attending Physician On Duty',
                          escalationReason: '',
                        });
                      }}
                      className="rec-btn rec-btn--secondary rec-btn--sm"
                      style={{ color: '#be123c', borderColor: '#fda4af' }}
                      title="Escalate to attending doctor or emergency team"
                    >
                      <ArrowUpRight size={13} />
                      <span>Escalate</span>
                    </button>
                  )}

                  {/* Lifecycle: Resolve (Available if acknowledged or in progress or escalated) */}
                  {(isAcknowledged || isInProgress || isEscalated) && !isResolved && (
                    <button
                      onClick={() => {
                        setResolveModalAlert(alt);
                        setResolutionNotes('');
                      }}
                      className="rec-btn rec-btn--success rec-btn--sm"
                      style={{ flex: 1, minWidth: '85px' }}
                    >
                      <CheckCircle2 size={13} />
                      <span>Resolve</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 6. Alert Details Drawer / Modal */}
      {selectedAlertForDetail && (
        <div className="rec-modal-overlay" style={{ zIndex: 1050 }}>
          <div className="rec-modal-card" style={{ maxWidth: '680px', width: '94vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div className="rec-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '8px',
                    background: getPriorityStyle(selectedAlertForDetail.priority, selectedAlertForDetail.urgency).bg,
                    color: getPriorityStyle(selectedAlertForDetail.priority, selectedAlertForDetail.urgency).color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ShieldAlert size={18} />
                </div>
                <div>
                  <h3 className="rec-modal-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                    Alert Reference: {selectedAlertForDetail.alertCode || `#ALT-${(selectedAlertForDetail._id || selectedAlertForDetail.id || '').toString().slice(-6).toUpperCase()}`}
                  </h3>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    Category: {selectedAlertForDetail.category || selectedAlertForDetail.type} • Priority: {selectedAlertForDetail.priority || selectedAlertForDetail.urgency}
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedAlertForDetail(null)} className="rec-modal-close">✕</button>
            </div>

            <div className="rec-modal-body" style={{ overflowY: 'auto', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              {/* Patient Identity & Location Box */}
              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>
                      Patient Identity
                    </div>
                    <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', marginTop: '0.15rem' }}>
                      {selectedAlertForDetail.patientName || 'Inpatient (Unlinked)'}
                    </div>
                    {selectedAlertForDetail.patientId && (
                      <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '0.1rem' }}>
                        Medical Record ID: <strong>{selectedAlertForDetail.patientId}</strong>
                      </div>
                    )}
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>
                      Current Inpatient Location
                    </div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0891b2', marginTop: '0.15rem' }}>
                      Room {selectedAlertForDetail.room} • Bed {selectedAlertForDetail.bed}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      {selectedAlertForDetail.ward || 'General Medical Ward'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Alert Content & Source Reference */}
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                  Clinical Trigger Summary
                </div>
                <div style={{ fontSize: '0.88rem', color: '#0f172a', background: 'var(--bg-card)', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', lineHeight: 1.5 }}>
                  {selectedAlertForDetail.details || selectedAlertForDetail.type}
                </div>

                {selectedAlertForDetail.sourceRecordType && (
                  <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Activity size={13} style={{ color: '#0891b2' }} />
                    <span>
                      Triggered by: <strong>{selectedAlertForDetail.sourceRecordType}</strong>
                      {selectedAlertForDetail.sourceRecordId && ` (Ref: #${selectedAlertForDetail.sourceRecordId.toString().slice(-6)})`}
                    </span>
                  </div>
                )}
              </div>

              {/* Escalation Details (if applicable) */}
              {selectedAlertForDetail.status === 'Escalated' && (
                <div style={{ background: '#fff1f2', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #fecdd3', fontSize: '0.82rem' }}>
                  <div style={{ fontWeight: 700, color: '#be123c', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <ArrowUpRight size={15} />
                    <span>Escalation Notice</span>
                  </div>
                  <div><strong>Escalated to:</strong> {selectedAlertForDetail.escalatedToRole || 'DOCTOR'} ({selectedAlertForDetail.escalatedTo || 'Attending Physician'})</div>
                  <div><strong>Escalated by:</strong> {selectedAlertForDetail.escalatedByName || 'Staff Nurse'} at {selectedAlertForDetail.escalatedAt ? new Date(selectedAlertForDetail.escalatedAt).toLocaleTimeString() : 'N/A'}</div>
                  {selectedAlertForDetail.escalationReason && (
                    <div style={{ marginTop: '0.3rem', fontStyle: 'italic', color: '#881337' }}>
                      Reason: "{selectedAlertForDetail.escalationReason}"
                    </div>
                  )}
                </div>
              )}

              {/* Resolution Details (if applicable) */}
              {selectedAlertForDetail.status === 'Resolved' && (
                <div style={{ background: '#f0fdf4', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #bbf7d0', fontSize: '0.82rem' }}>
                  <div style={{ fontWeight: 700, color: '#047857', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <CheckCircle2 size={15} />
                    <span>Resolution Summary</span>
                  </div>
                  <div><strong>Resolved by:</strong> {selectedAlertForDetail.resolvedByName || 'Staff'} at {selectedAlertForDetail.resolvedAt ? new Date(selectedAlertForDetail.resolvedAt).toLocaleString() : 'N/A'}</div>
                  {selectedAlertForDetail.resolutionNotes && (
                    <div style={{ marginTop: '0.3rem', fontStyle: 'italic', color: '#065f46' }}>
                      Notes: "{selectedAlertForDetail.resolutionNotes}"
                    </div>
                  )}
                </div>
              )}

              {/* Chronological Activity History / Audit Trail */}
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Clock size={14} />
                  <span>Chronological Activity & Response Audit History</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {selectedAlertForDetail.activityHistory && selectedAlertForDetail.activityHistory.length > 0 ? (
                    selectedAlertForDetail.activityHistory.map((act, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.65rem',
                          padding: '0.6rem 0.8rem',
                          background: '#f8fafc',
                          borderRadius: '6px',
                          border: '1px solid #e2e8f0',
                          fontSize: '0.78rem',
                        }}
                      >
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#0891b2', marginTop: '5px', flexShrink: 0 }} />
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ color: '#0f172a' }}>{act.action}</strong>
                            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                              {act.timestamp ? new Date(act.timestamp).toLocaleTimeString() : ''}
                            </span>
                          </div>
                          <div style={{ color: '#475569', fontSize: '0.74rem' }}>
                            By: {act.performedByName || 'System'} {act.status && `• Status: ${act.status}`}
                          </div>
                          {act.note && (
                            <div style={{ marginTop: '0.2rem', color: '#64748b', fontStyle: 'italic', fontSize: '0.73rem' }}>
                              Note: {act.note}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: '0.78rem', color: '#64748b', fontStyle: 'italic', padding: '0.5rem' }}>
                      Triggered at {new Date(selectedAlertForDetail.createdAt).toLocaleString()}. No additional activity records logged.
                    </div>
                  )}
                </div>
              </div>

              {/* 7. Module Cross-Navigation Shortcuts */}
              {onNavigateTab && selectedAlertForDetail.patientId && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.85rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                    Related Inpatient Modules
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <button
                      onClick={() => {
                        setSelectedAlertForDetail(null);
                        onNavigateTab('vitals', { patientId: selectedAlertForDetail.patientId });
                      }}
                      className="rec-btn rec-btn--secondary rec-btn--sm"
                      style={{ fontSize: '0.75rem' }}
                    >
                      <HeartPulse size={13} style={{ color: '#ef4444' }} />
                      <span>Patient Vitals History</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedAlertForDetail(null);
                        onNavigateTab('instructions', { patientId: selectedAlertForDetail.patientId });
                      }}
                      className="rec-btn rec-btn--secondary rec-btn--sm"
                      style={{ fontSize: '0.75rem' }}
                    >
                      <FileText size={13} style={{ color: '#0284c7' }} />
                      <span>Doctor Instructions</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedAlertForDetail(null);
                        onNavigateTab('medications', { patientId: selectedAlertForDetail.patientId });
                      }}
                      className="rec-btn rec-btn--secondary rec-btn--sm"
                      style={{ fontSize: '0.75rem' }}
                    >
                      <Activity size={13} style={{ color: '#059669' }} />
                      <span>eMAR Medications</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedAlertForDetail(null);
                        onNavigateTab('handover', { patientId: selectedAlertForDetail.patientId });
                      }}
                      className="rec-btn rec-btn--secondary rec-btn--sm"
                      style={{ fontSize: '0.75rem' }}
                    >
                      <Share2 size={13} style={{ color: '#7e22ce' }} />
                      <span>Shift Handover SBAR</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="rec-modal-footer">
              <button
                type="button"
                onClick={() => setSelectedAlertForDetail(null)}
                className="rec-btn rec-btn--secondary"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. Trigger Emergency Alert Modal */}
      {showTriggerModal && (
        <div className="rec-modal-overlay">
          <div className="rec-modal-card" style={{ maxWidth: '580px', width: '92vw' }}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#dc2626' }}>
                <AlertTriangle size={18} />
                <span>Trigger Emergency Alert / Call Light</span>
              </h3>
              <button onClick={() => setShowTriggerModal(false)} className="rec-modal-close">✕</button>
            </div>

            <form onSubmit={handleSubmitTrigger}>
              <div className="rec-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Auto-populate from Admitted Patient */}
                <div className="rec-form-group">
                  <label className="rec-form-label">Link to Admitted Inpatient (Optional)</label>
                  <select
                    value={selectedPatientId}
                    onChange={(e) => handleSelectPatient(e.target.value)}
                    className="rec-form-select"
                  >
                    <option value="">-- Select Inpatient to Auto-Populate Bed & Ward --</option>
                    {inpatients.map((pat) => (
                      <option key={pat.patientId} value={pat.patientId}>
                        {pat.patientName || pat.name} • Room {pat.room || '?'} ({pat.bed || '?'}) [{pat.patientId}]
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rec-form-row">
                  <div className="rec-form-group">
                    <label className="rec-form-label">Room Number *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Room 302"
                      value={newCall.room}
                      onChange={(e) => setNewCall({ ...newCall, room: e.target.value })}
                      className="rec-form-input"
                    />
                  </div>

                  <div className="rec-form-group">
                    <label className="rec-form-label">Bed Identifier *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bed 302-B"
                      value={newCall.bed}
                      onChange={(e) => setNewCall({ ...newCall, bed: e.target.value })}
                      className="rec-form-input"
                    />
                  </div>
                </div>

                <div className="rec-form-row">
                  <div className="rec-form-group">
                    <label className="rec-form-label">Ward / Department</label>
                    <input
                      type="text"
                      value={newCall.ward}
                      onChange={(e) => setNewCall({ ...newCall, ward: e.target.value })}
                      className="rec-form-input"
                    />
                  </div>

                  <div className="rec-form-group">
                    <label className="rec-form-label">Patient Name (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. John Doe"
                      value={newCall.patientName}
                      onChange={(e) => setNewCall({ ...newCall, patientName: e.target.value })}
                      className="rec-form-input"
                    />
                  </div>
                </div>

                <div className="rec-form-row">
                  <div className="rec-form-group">
                    <label className="rec-form-label">Alert Category *</label>
                    <select
                      value={newCall.category}
                      onChange={(e) => setNewCall({ ...newCall, category: e.target.value, type: e.target.value })}
                      className="rec-form-select"
                    >
                      <option value="Bedside Call Light">Bedside Call Light</option>
                      <option value="Clinical Vitals">Clinical Vitals Alert</option>
                      <option value="Physician Directive">Physician Directive (STAT)</option>
                      <option value="Emergency/Casualty">Emergency / Casualty Alert</option>
                      <option value="Medication Safety">Medication Safety Alert</option>
                      <option value="Security/Staff Assist">Staff Assist Signal</option>
                      <option value="Care Checklist">Urgent Care Task Alert</option>
                    </select>
                  </div>

                  <div className="rec-form-group">
                    <label className="rec-form-label">Priority Level *</label>
                    <select
                      value={newCall.priority}
                      onChange={(e) => setNewCall({ ...newCall, priority: e.target.value, urgency: e.target.value })}
                      className="rec-form-select"
                    >
                      <option value="Critical">Critical (Immediate STAT response)</option>
                      <option value="High">High (Assistance needed promptly)</option>
                      <option value="Medium">Medium (Routine bedside assistance)</option>
                      <option value="Low">Low (Informational / non-urgent)</option>
                    </select>
                  </div>
                </div>

                <div className="rec-form-group" style={{ margin: 0 }}>
                  <label className="rec-form-label">Description / Reason for Alert *</label>
                  <input
                    type="text"
                    required
                    value={newCall.details}
                    onChange={(e) => setNewCall({ ...newCall, details: e.target.value })}
                    className="rec-form-input"
                    placeholder="e.g. Patient reporting sudden acute chest discomfort..."
                  />
                </div>
              </div>

              <div className="rec-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowTriggerModal(false)}
                  disabled={actionLoading}
                  className="rec-btn rec-btn--secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="rec-btn rec-btn--danger"
                  style={{ background: '#dc2626' }}
                >
                  <Bell size={14} />
                  <span>{actionLoading ? 'Activating Alert...' : 'Activate Emergency Alert'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Acknowledge Alert Modal */}
      {ackModalAlert && (
        <div className="rec-modal-overlay">
          <div className="rec-modal-card" style={{ maxWidth: '480px', width: '92vw' }}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#0284c7' }}>
                <Check size={18} />
                <span>Acknowledge Emergency Alert</span>
              </h3>
              <button onClick={() => setAckModalAlert(null)} className="rec-modal-close">✕</button>
            </div>

            <div className="rec-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#f0f9ff', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #bae6fd', fontSize: '0.85rem' }}>
                <div><strong>Alert Ref:</strong> {ackModalAlert.alertCode || ackModalAlert._id}</div>
                <div><strong>Location:</strong> {ackModalAlert.room} • {ackModalAlert.bed} ({ackModalAlert.ward})</div>
                <div><strong>Patient:</strong> {ackModalAlert.patientName || 'Inpatient'}</div>
                <div><strong>Priority:</strong> {ackModalAlert.priority || ackModalAlert.urgency}</div>
              </div>

              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label">Response Note (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Assigned RN en route to patient bedside..."
                  value={responderNote}
                  onChange={(e) => setResponderNote(e.target.value)}
                  className="rec-form-input"
                />
              </div>
            </div>

            <div className="rec-modal-footer">
              <button
                type="button"
                onClick={() => setAckModalAlert(null)}
                disabled={actionLoading}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAcknowledge}
                disabled={actionLoading}
                className="rec-btn rec-btn--primary"
                style={{ background: '#0284c7' }}
              >
                <Check size={14} />
                <span>{actionLoading ? 'Acknowledging...' : 'Confirm Acknowledgment'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Start Response Modal */}
      {startModalAlert && (
        <div className="rec-modal-overlay">
          <div className="rec-modal-card" style={{ maxWidth: '480px', width: '92vw' }}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#7e22ce' }}>
                <Play size={18} />
                <span>Start Bedside Response</span>
              </h3>
              <button onClick={() => setStartModalAlert(null)} className="rec-modal-close">✕</button>
            </div>

            <div className="rec-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#faf5ff', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #e9d5ff', fontSize: '0.85rem' }}>
                <div><strong>Alert Ref:</strong> {startModalAlert.alertCode || startModalAlert._id}</div>
                <div><strong>Patient:</strong> {startModalAlert.patientName || 'Inpatient'} ({startModalAlert.room} • {startModalAlert.bed})</div>
                <div><strong>Details:</strong> {startModalAlert.details}</div>
              </div>

              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Starting response updates the alert status to <strong>In Progress</strong> and sets you as the active responder in the station console.
              </div>

              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label">Clinical Action Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Attending patient at bedside, initiated telemetry monitoring..."
                  value={startNotes}
                  onChange={(e) => setStartNotes(e.target.value)}
                  className="rec-form-input"
                />
              </div>
            </div>

            <div className="rec-modal-footer">
              <button
                type="button"
                onClick={() => setStartModalAlert(null)}
                disabled={actionLoading}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmStartResponse}
                disabled={actionLoading}
                className="rec-btn rec-btn--primary"
                style={{ background: '#7e22ce', borderColor: '#7e22ce' }}
              >
                <Play size={14} />
                <span>{actionLoading ? 'Starting...' : 'Confirm Response Started'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Escalate Alert Modal */}
      {escalateModalAlert && (
        <div className="rec-modal-overlay">
          <div className="rec-modal-card" style={{ maxWidth: '520px', width: '92vw' }}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#be123c' }}>
                <ArrowUpRight size={18} />
                <span>Escalate Clinical Alert</span>
              </h3>
              <button onClick={() => setEscalateModalAlert(null)} className="rec-modal-close">✕</button>
            </div>

            <div className="rec-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#fff1f2', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #fecdd3', fontSize: '0.85rem' }}>
                <div><strong>Alert:</strong> {escalateModalAlert.alertCode || escalateModalAlert._id} ({escalateModalAlert.patientName || 'Inpatient'})</div>
                <div><strong>Current Priority:</strong> {escalateModalAlert.priority || escalateModalAlert.urgency}</div>
                <div style={{ marginTop: '0.2rem', color: '#be123c', fontWeight: 600 }}>
                  Escalation automatically elevates alert priority to Critical.
                </div>
              </div>

              <div className="rec-form-row">
                <div className="rec-form-group">
                  <label className="rec-form-label">Escalate To Role *</label>
                  <select
                    value={escalationData.escalatedToRole}
                    onChange={(e) => setEscalationData({ ...escalationData, escalatedToRole: e.target.value })}
                    className="rec-form-select"
                  >
                    <option value="DOCTOR">Attending / Duty Physician</option>
                    <option value="CODE_BLUE_TEAM">Code Blue Resuscitation Team</option>
                    <option value="RAPID_RESPONSE">Rapid Response Team (RRT)</option>
                    <option value="EMERGENCY_DEPT">Emergency / Casualty Doctor</option>
                    <option value="CHARGE_NURSE">Unit Charge Nurse</option>
                  </select>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Responder / Team Designation</label>
                  <input
                    type="text"
                    value={escalationData.escalatedTo}
                    onChange={(e) => setEscalationData({ ...escalationData, escalatedTo: e.target.value })}
                    className="rec-form-input"
                    placeholder="e.g. Dr. Emily Carter / RRT Team 1"
                  />
                </div>
              </div>

              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label">Reason for Escalation *</label>
                <textarea
                  required
                  rows={2}
                  placeholder="e.g. Patient SpO2 dropped below 88% despite 4L O2 nasal cannula; unresponsive to verbal commands..."
                  value={escalationData.escalationReason}
                  onChange={(e) => setEscalationData({ ...escalationData, escalationReason: e.target.value })}
                  className="rec-form-input"
                  style={{ resize: 'vertical' }}
                />
              </div>
            </div>

            <div className="rec-modal-footer">
              <button
                type="button"
                onClick={() => setEscalateModalAlert(null)}
                disabled={actionLoading}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmEscalate}
                disabled={actionLoading}
                className="rec-btn rec-btn--danger"
                style={{ background: '#be123c', borderColor: '#9f1239' }}
              >
                <ArrowUpRight size={14} />
                <span>{actionLoading ? 'Escalating...' : 'Confirm Escalation'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resolve Alert Confirmation Modal */}
      {resolveModalAlert && (
        <div className="rec-modal-overlay">
          <div className="rec-modal-card" style={{ maxWidth: '480px', width: '92vw' }}>
            <div className="rec-modal-header">
              <h3 className="rec-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#059669' }}>
                <CheckCircle2 size={18} />
                <span>Resolve & Clear Emergency Alert</span>
              </h3>
              <button onClick={() => setResolveModalAlert(null)} className="rec-modal-close">✕</button>
            </div>

            <div className="rec-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#f0fdf4', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #bbf7d0', fontSize: '0.85rem' }}>
                <div><strong>Alert Ref:</strong> {resolveModalAlert.alertCode || resolveModalAlert._id}</div>
                <div><strong>Location:</strong> {resolveModalAlert.room} • {resolveModalAlert.bed}</div>
                <div><strong>Patient:</strong> {resolveModalAlert.patientName || 'Inpatient'}</div>
              </div>

              <div style={{ fontSize: '0.8rem', color: '#64748b', lineHeight: 1.45 }}>
                Resolving marks this alert event as completed and records your identity and timestamp in the permanent clinical audit log.
              </div>

              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label">Clinical Resolution Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Patient stabilized; vitals normalized; physician reviewed at bedside..."
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  className="rec-form-input"
                />
              </div>
            </div>

            <div className="rec-modal-footer">
              <button
                type="button"
                onClick={() => setResolveModalAlert(null)}
                disabled={actionLoading}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmResolve}
                disabled={actionLoading}
                className="rec-btn rec-btn--success"
              >
                <CheckCircle2 size={14} />
                <span>{actionLoading ? 'Resolving...' : 'Confirm & Resolve Alert'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
