/**
 * Nurse Handover Tab (Shift Handover / SBAR Clinical Continuity Tool)
 * 
 * Aligned with official HMS Feature Specification v1.1:
 * - Real MongoDB persistence via /api/v1/nurse/handover
 * - Live clinical EHR compilation: Vitals, eMAR Medications, Physician Orders, Care Tasks, Emergency Alerts, SOAP Notes
 * - Formal SBAR protocol: Situation, Background, Assessment, Recommendation
 * - Full lifecycle: Draft -> Submitted (Awaiting Review) -> Acknowledged (Signed) / Cancelled
 * - Post-handover auditable addenda / amendments without mutating signed history
 * - Inpatient filtering, multi-field search, acuity tagging
 * - Connected cross-navigation to Vitals, Medications, Orders, Tasks, Alerts, Notes
 * - Printable bedside handover sheet (Ctrl+P / Print Sheet)
 * - Responsive from 390px mobile up to 1920px desktop
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Printer,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  Plus,
  FileText,
  Users,
  ChevronDown,
  ChevronUp,
  History,
  FileCheck,
  Send,
  Eye,
  Activity,
  Pill,
  Stethoscope,
  Bell,
  Edit3,
  Ban,
  ShieldCheck,
  CheckSquare,
  Square,
} from 'lucide-react';
import { nurseService } from '../../../services/nurse.service';

export default function NurseHandoverTab({ user, onNavigateTab }) {
  // Current active / selected handover
  const [handover, setHandover] = useState(null);
  const [historyList, setHistoryList] = useState([]);
  const [liveSummary, setLiveSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [acuityFilter, setAcuityFilter] = useState('All');
  const [quickFilter, setQuickFilter] = useState('all'); // 'all' | 'due-meds' | 'pending-tasks' | 'active-orders' | 'alerts'

  // Expanded SBAR cards (accordion toggle)
  const [expandedPatients, setExpandedPatients] = useState({});
  const [expandOverallSbar, setExpandOverallSbar] = useState(true);

  // Modals
  const [showWizardModal, setShowWizardModal] = useState(false);
  const [showAcknowledgeModal, setShowAcknowledgeModal] = useState(false);
  const [showAddendumModal, setShowAddendumModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedPatientDetail, setSelectedPatientDetail] = useState(null);

  // Form states
  const [submittingAction, setSubmittingAction] = useState(false);
  const [ackNotes, setAckNotes] = useState('');
  const [ackConfirmed, setAckConfirmed] = useState(false);
  const [amendmentNote, setAmendmentNote] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  // Wizard / Draft Form State
  const [wizardStep, setWizardStep] = useState(1); // 1: Setup, 2: Patients, 3: SBAR Narrative, 4: Review
  const [draftForm, setDraftForm] = useState({
    id: null,
    shift: 'Morning Shift',
    shiftTimeRange: '07:00 AM - 03:00 PM',
    ward: 'Ward 3A - Medical',
    date: new Date().toISOString().split('T')[0],
    incomingNurseName: 'Nurse Sarah Connor, RN',
    summary: 'Bedside shift transition report completed for all inpatients.',
    sbar: {
      situation: 'All inpatients stable under continuous floor monitoring in Ward 3A.',
      background: 'Scheduled routine care and morning medication rounds executed.',
      assessment: 'One patient with transient elevated blood pressure under active observation.',
      recommendation: 'Continue strict telemetry rhythm checks and follow up on pending physician directives.',
    },
    selectedPatientIds: [],
    customPatientNotes: {},
  });

  // Load Current Handover & Live Clinical EHR Context
  const loadData = useCallback(async (targetHandoverId = null) => {
    setLoading(true);
    setError(null);
    try {
      // 1. Fetch current or requested handover
      let hoRes;
      if (targetHandoverId) {
        hoRes = await nurseService.getHandoverById(targetHandoverId);
      } else {
        hoRes = await nurseService.getHandover();
      }

      // 2. Fetch history list
      const histRes = await nurseService.getHandover({ history: 'true', limit: 20 });

      // 3. Fetch live summary for station
      const liveRes = await nurseService.getLiveHandoverSummary({ ward: 'Ward 3A - Medical' });

      const currentHo = hoRes.data || null;
      setHandover(currentHo);
      setHistoryList(histRes.data?.handovers || []);
      setLiveSummary(liveRes.data || null);

      // Expand all patients by default if <= 5
      if (currentHo?.patients) {
        const initialExpand = {};
        currentHo.patients.forEach((p, idx) => {
          initialExpand[p._id || p.patientId || idx] = true;
        });
        setExpandedPatients(initialExpand);
      }
    } catch (err) {
      console.error('Failed to load shift handover data:', err);
      setError(err.response?.data?.message || err.message || 'Unable to retrieve shift handover report.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle Print
  const handlePrint = () => {
    window.print();
  };

  // Toggle Single Patient Accordion
  const togglePatientAccordion = (key) => {
    setExpandedPatients((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Toggle All Patients Accordion
  const toggleAllPatients = (expandAll) => {
    if (!handover?.patients) return;
    const updated = {};
    handover.patients.forEach((p, idx) => {
      updated[p._id || p.patientId || idx] = expandAll;
    });
    setExpandedPatients(updated);
  };

  // Open Handover Creation / Edit Wizard
  const handleOpenWizard = (isEditingDraft = false) => {
    const livePatients = liveSummary?.patients || handover?.patients || [];
    const allIds = livePatients.map((p) => p.patientId);

    if (isEditingDraft && handover && handover.status === 'Draft') {
      setDraftForm({
        id: handover._id || handover.id,
        shift: handover.shift || 'Morning Shift',
        shiftTimeRange: handover.shiftTimeRange || '07:00 AM - 03:00 PM',
        ward: handover.ward || 'Ward 3A - Medical',
        date: handover.date || new Date().toISOString().split('T')[0],
        incomingNurseName: handover.incomingNurseName || 'Nurse Sarah Connor, RN',
        summary: handover.summary || '',
        sbar: handover.sbar || {
          situation: '',
          background: '',
          assessment: '',
          recommendation: '',
        },
        selectedPatientIds: handover.patients?.map((p) => p.patientId) || allIds,
        customPatientNotes: {},
      });
    } else {
      // New handover defaults
      setDraftForm({
        id: null,
        shift: 'Morning Shift',
        shiftTimeRange: '07:00 AM - 03:00 PM',
        ward: 'Ward 3A - Medical',
        date: new Date().toISOString().split('T')[0],
        incomingNurseName: 'Nurse Sarah Connor, RN',
        summary: 'Bedside shift transition report completed for all inpatients.',
        sbar: {
          situation: 'All inpatients stable under continuous floor monitoring in Ward 3A.',
          background: 'Scheduled routine care and morning medication rounds executed.',
          assessment: 'One patient with transient elevated blood pressure under active observation.',
          recommendation: 'Continue strict telemetry rhythm checks and follow up on pending physician directives.',
        },
        selectedPatientIds: allIds,
        customPatientNotes: {},
      });
    }
    setWizardStep(1);
    setShowWizardModal(true);
  };

  // Submit / Save Handover from Wizard
  const handleSaveHandoverSubmit = async (targetStatus = 'Submitted') => {
    setSubmittingAction(true);
    setFeedback(null);
    try {
      const sourcePatients = liveSummary?.patients || handover?.patients || [];
      const includedPatients = sourcePatients.filter((p) => draftForm.selectedPatientIds.includes(p.patientId));

      const payload = {
        id: draftForm.id || undefined,
        shift: draftForm.shift,
        shiftTimeRange: draftForm.shiftTimeRange,
        ward: draftForm.ward,
        date: draftForm.date,
        incomingNurseName: draftForm.incomingNurseName,
        status: targetStatus,
        summary: draftForm.summary,
        sbar: draftForm.sbar,
        patients: includedPatients,
      };

      await nurseService.saveHandover(payload);
      setFeedback({
        type: 'success',
        text: targetStatus === 'Submitted'
          ? `Shift handover submitted successfully for ${draftForm.shift}. Awaiting incoming nurse receipt.`
          : 'Handover draft saved successfully. You may continue editing at any time.',
      });
      setShowWizardModal(false);
      await loadData();
    } catch (err) {
      console.error('Error saving handover:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to persist shift handover.',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  // Acknowledge & Sign Handover
  const handleConfirmAcknowledge = async () => {
    if (!handover?._id && !handover?.id) return;
    setSubmittingAction(true);
    setFeedback(null);
    try {
      const targetId = handover._id || handover.id;
      await nurseService.acknowledgeHandover(targetId, ackNotes);
      setFeedback({
        type: 'success',
        text: `Shift handover formally signed and acknowledged. Care continuity transferred.`,
      });
      setShowAcknowledgeModal(false);
      setAckNotes('');
      setAckConfirmed(false);
      await loadData(targetId);
    } catch (err) {
      console.error('Error acknowledging handover:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to acknowledge shift handover.',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  // Add Addendum / Amendment
  const handleSaveAddendum = async () => {
    if (!amendmentNote.trim()) {
      setFeedback({ type: 'error', text: 'Addendum note text cannot be blank.' });
      return;
    }
    setSubmittingAction(true);
    setFeedback(null);
    try {
      const targetId = handover._id || handover.id;
      await nurseService.amendHandover(targetId, amendmentNote);
      setFeedback({
        type: 'success',
        text: 'Post-handover addendum recorded without altering signed historical records.',
      });
      setShowAddendumModal(false);
      setAmendmentNote('');
      await loadData(targetId);
    } catch (err) {
      console.error('Error adding amendment:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to append addendum.',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  // Cancel Handover
  const handleCancelHandover = async () => {
    if (!cancelReason.trim()) {
      setFeedback({ type: 'error', text: 'Cancellation reason is required.' });
      return;
    }
    setSubmittingAction(true);
    setFeedback(null);
    try {
      const targetId = handover._id || handover.id;
      await nurseService.cancelHandover(targetId, cancelReason);
      setFeedback({
        type: 'success',
        text: 'Shift handover marked as cancelled.',
      });
      setShowCancelModal(false);
      setCancelReason('');
      await loadData(targetId);
    } catch (err) {
      console.error('Error cancelling handover:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to cancel shift handover.',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  // Filtered Patients List
  const handoverPatients = handover?.patients;
  const displayedPatients = useMemo(() => {
    if (!handoverPatients) return [];

    return handoverPatients.filter((p) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = (p.patientName || '').toLowerCase().includes(q);
        const matchesId = (p.patientId || '').toLowerCase().includes(q);
        const matchesRoom = (p.room || '').toLowerCase().includes(q);
        const matchesBed = (p.bed || '').toLowerCase().includes(q);
        const matchesDiag = (p.diagnosis || '').toLowerCase().includes(q);
        const matchesDoc = (p.attendingDoctor || '').toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesRoom && !matchesBed && !matchesDiag && !matchesDoc) {
          return false;
        }
      }

      // Acuity Filter
      if (acuityFilter !== 'All') {
        if ((p.acuity || '').toLowerCase() !== acuityFilter.toLowerCase()) {
          return false;
        }
      }

      // Quick Filter Pills
      if (quickFilter === 'due-meds' && (!p.pendingMeds || p.pendingMeds.length === 0)) {
        return false;
      }
      if (quickFilter === 'pending-tasks' && (!p.pendingTasks || p.pendingTasks.length === 0)) {
        return false;
      }
      if (quickFilter === 'active-orders' && (!p.activeInstructions || p.activeInstructions.length === 0)) {
        return false;
      }
      if (quickFilter === 'alerts' && (!p.activeAlerts || p.activeAlerts.length === 0)) {
        return false;
      }

      return true;
    });
  }, [handoverPatients, searchQuery, acuityFilter, quickFilter]);

  // Deriving real authorized counts
  const totalPatientsCount = handover?.patientsCount || handover?.patients?.length || 0;
  const criticalPatientsCount = handover?.criticalCount || handover?.patients?.filter((p) => ['Critical', 'Monitoring'].includes(p.acuity)).length || 0;
  const pendingTasksTotal = handover?.pendingTasksCount || handover?.patients?.reduce((acc, p) => acc + (p.pendingTasks?.length || 0), 0) || 0;
  const pendingMedsTotal = handover?.pendingMedsCount || handover?.patients?.reduce((acc, p) => acc + (p.pendingMeds?.length || 0), 0) || 0;
  const activeOrdersTotal = handover?.unacknowledgedInstructionsCount || handover?.patients?.reduce((acc, p) => acc + (p.activeInstructions?.length || 0), 0) || 0;
  const activeAlertsTotal = handover?.activeAlertsCount || handover?.patients?.reduce((acc, p) => acc + (p.activeAlerts?.length || 0), 0) || 0;

  // Status mapping
  const statusColor = {
    Draft: { bg: '#fef3c7', text: '#b45309', border: '#fde68a', label: '● Handover Draft' },
    Submitted: { bg: '#e0f2fe', text: '#0284c7', border: '#bae6fd', label: '● Awaiting Incoming Receipt' },
    Acknowledged: { bg: '#dcfce7', text: '#15803d', border: '#bbf7d0', label: '✓ Formal Handover Complete' },
    Cancelled: { bg: '#fee2e2', text: '#b91c1c', border: '#fecaca', label: '✕ Handover Cancelled' },
  }[handover?.status || 'Submitted'] || { bg: '#f1f5f9', text: '#475569', border: '#e2e8f0', label: handover?.status || 'Active' };

  return (
    <div className="nurse-container" style={{ width: '100%', boxSizing: 'border-box' }}>
      {/* ── Page Header ── */}
      <div className="rec-header">
        <div className="rec-header-left">
          <div className="nurse-status-badge">
            <span className="nurse-status-pulse-dot" />
            <span>SHIFT TRANSITION PROTOCOL</span>
          </div>
          <h1 className="rec-header-title">Shift Handover Report (SBAR)</h1>
          <p className="rec-header-subtitle">
            Structured Situation, Background, Assessment & Recommendation bedside reporting and verified clinical transfer of care.
          </p>
        </div>
        <div className="rec-header-actions" style={{ flexWrap: 'wrap', gap: '0.6rem' }}>
          <button
            onClick={() => setShowHistoryModal(true)}
            className="rec-btn rec-btn--secondary"
            title="Browse previous shift handover reports"
          >
            <History size={15} />
            <span>Handover History</span>
          </button>
          <button
            onClick={handlePrint}
            className="rec-btn rec-btn--secondary"
            title="Print printable bedside handover sheet"
          >
            <Printer size={15} />
            <span>Print Sheet</span>
          </button>
          {/* Primary Action Button */}
          {handover?.status === 'Submitted' ? (
            <button
              onClick={() => {
                setAckNotes('');
                setAckConfirmed(false);
                setShowAcknowledgeModal(true);
              }}
              className="rec-btn rec-btn--primary"
              style={{ background: '#16a34a' }}
            >
              <CheckCircle2 size={15} />
              <span>Review & Acknowledge Handover</span>
            </button>
          ) : handover?.status === 'Draft' ? (
            <button
              onClick={() => handleOpenWizard(true)}
              className="rec-btn rec-btn--primary"
            >
              <Edit3 size={15} />
              <span>Continue Draft & Submit</span>
            </button>
          ) : (
            <button
              onClick={() => handleOpenWizard(false)}
              className="rec-btn rec-btn--primary"
            >
              <Plus size={15} />
              <span>+ Prepare New Handover</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Feedback Alert ── */}
      {feedback && (
        <div
          className={`rec-alert ${feedback.type === 'error' ? 'rec-alert--error' : 'rec-alert--success'}`}
          style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}
        >
          {feedback.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span style={{ flex: 1, fontSize: '0.85rem' }}>{feedback.text}</span>
          <button
            onClick={() => setFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1rem', color: 'inherit' }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Error Banner ── */}
      {error && (
        <div className="rec-alert rec-alert--error" style={{ marginBottom: '1.25rem' }}>
          <AlertTriangle size={18} />
          <span style={{ flex: 1, fontSize: '0.85rem' }}>{error}</span>
          <button onClick={() => loadData()} className="rec-btn rec-btn--sm rec-btn--secondary" style={{ marginLeft: '1rem' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── Station Overview KPI Cards (5 Cards) ── */}
      <div
        className="rec-kpi-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        {/* 1. Total Inpatients in Handover */}
        <div
          className="rec-kpi-card"
          onClick={() => onNavigateTab && onNavigateTab('patients')}
          style={{ cursor: onNavigateTab ? 'pointer' : 'default' }}
        >
          <div className="rec-kpi-card-header">
            <span className="rec-kpi-card-title">Inpatients in Handover</span>
            <Users size={18} color="#0284c7" />
          </div>
          <div className="rec-kpi-card-value">{totalPatientsCount}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontWeight: 700, color: criticalPatientsCount > 0 ? '#dc2626' : '#16a34a' }}>
              {criticalPatientsCount} Critical / Acuity
            </span>
            <span>• Active Ward Census</span>
          </div>
        </div>

        {/* 2. Pending Care Tasks */}
        <div
          className="rec-kpi-card"
          onClick={() => onNavigateTab && onNavigateTab('tasks')}
          style={{ cursor: onNavigateTab ? 'pointer' : 'default' }}
        >
          <div className="rec-kpi-card-header">
            <span className="rec-kpi-card-title">Pending Care Tasks</span>
            <Activity size={18} color="#d97706" />
          </div>
          <div className="rec-kpi-card-value" style={{ color: pendingTasksTotal > 0 ? '#d97706' : '#16a34a' }}>
            {pendingTasksTotal}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
            <span>Shift checklist items requiring follow-up</span>
          </div>
        </div>

        {/* 3. Due / Pending eMAR Medications */}
        <div
          className="rec-kpi-card"
          onClick={() => onNavigateTab && onNavigateTab('medications')}
          style={{ cursor: onNavigateTab ? 'pointer' : 'default' }}
        >
          <div className="rec-kpi-card-header">
            <span className="rec-kpi-card-title">Scheduled eMAR Doses</span>
            <Pill size={18} color="#0891b2" />
          </div>
          <div className="rec-kpi-card-value" style={{ color: pendingMedsTotal > 0 ? '#0891b2' : '#16a34a' }}>
            {pendingMedsTotal}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
            <span>Due or held medication administrations</span>
          </div>
        </div>

        {/* 4. Active Physician Orders */}
        <div
          className="rec-kpi-card"
          onClick={() => onNavigateTab && onNavigateTab('instructions')}
          style={{ cursor: onNavigateTab ? 'pointer' : 'default' }}
        >
          <div className="rec-kpi-card-header">
            <span className="rec-kpi-card-title">Physician Orders</span>
            <Stethoscope size={18} color="#7c3aed" />
          </div>
          <div className="rec-kpi-card-value" style={{ color: activeOrdersTotal > 0 ? '#7c3aed' : '#16a34a' }}>
            {activeOrdersTotal}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
            <span>Active or unacknowledged directives</span>
          </div>
        </div>

        {/* 5. Active Call Lights / Emergency Alerts */}
        <div
          className="rec-kpi-card"
          onClick={() => onNavigateTab && onNavigateTab('alerts')}
          style={{
            cursor: onNavigateTab ? 'pointer' : 'default',
            borderColor: activeAlertsTotal > 0 ? 'rgba(239, 68, 68, 0.4)' : undefined,
            background: activeAlertsTotal > 0 ? 'rgba(254, 242, 242, 0.4)' : undefined,
          }}
        >
          <div className="rec-kpi-card-header">
            <span className="rec-kpi-card-title">Active Emergency Signals</span>
            <Bell size={18} color={activeAlertsTotal > 0 ? '#dc2626' : '#16a34a'} />
          </div>
          <div className="rec-kpi-card-value" style={{ color: activeAlertsTotal > 0 ? '#dc2626' : '#16a34a' }}>
            {activeAlertsTotal}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
            {activeAlertsTotal > 0 ? (
              <span style={{ color: '#dc2626', fontWeight: 700 }}>● Room call lights requiring response</span>
            ) : (
              <span style={{ color: '#16a34a' }}>✓ All call signals clear</span>
            )}
          </div>
        </div>
      </div>

      {/* ── Active Handover Metadata Banner ── */}
      {handover && (
        <div
          className="nurse-card"
          style={{
            padding: '1.25rem 1.5rem',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            marginBottom: '1.5rem',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem',
              paddingBottom: '0.85rem',
              borderBottom: '1px solid #f1f5f9',
              marginBottom: '1rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span
                style={{
                  background: '#0f172a',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  padding: '0.25rem 0.65rem',
                  borderRadius: '6px',
                  letterSpacing: '0.04em',
                }}
              >
                {handover.handoverCode || 'HO-CURRENT'}
              </span>
              <span style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a' }}>
                {handover.shift} • {handover.ward}
              </span>
              <span
                style={{
                  background: statusColor.bg,
                  color: statusColor.text,
                  border: `1px solid ${statusColor.border}`,
                  padding: '0.2rem 0.6rem',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                }}
              >
                {statusColor.label}
              </span>
            </div>

            {/* Banner Quick Actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {handover.status === 'Draft' && (
                <button
                  onClick={() => handleOpenWizard(true)}
                  className="rec-btn rec-btn--sm rec-btn--primary"
                >
                  <Edit3 size={13} />
                  <span>Edit Draft</span>
                </button>
              )}
              {handover.status === 'Submitted' && (
                <button
                  onClick={() => {
                    setAckNotes('');
                    setAckConfirmed(false);
                    setShowAcknowledgeModal(true);
                  }}
                  className="rec-btn rec-btn--sm rec-btn--primary"
                  style={{ background: '#16a34a' }}
                >
                  <CheckCircle2 size={13} />
                  <span>Acknowledge Receipt</span>
                </button>
              )}
              {handover.status !== 'Cancelled' && (
                <button
                  onClick={() => setShowAddendumModal(true)}
                  className="rec-btn rec-btn--sm rec-btn--secondary"
                  title="Append auditable addendum note"
                >
                  <Plus size={13} />
                  <span>Add Addendum</span>
                </button>
              )}
              {handover.status !== 'Acknowledged' && handover.status !== 'Cancelled' && (
                <button
                  onClick={() => setShowCancelModal(true)}
                  className="rec-btn rec-btn--sm"
                  style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca' }}
                  title="Cancel handover record"
                >
                  <Ban size={13} />
                  <span>Cancel</span>
                </button>
              )}
            </div>
          </div>

          {/* Details Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '1rem',
              fontSize: '0.85rem',
            }}
          >
            <div>
              <span style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>
                Shift Period & Date
              </span>
              <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.2rem' }}>
                {handover.date} • {handover.shiftTimeRange || '07:00 AM - 03:00 PM'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>
                Outgoing Nurse (Reporting)
              </span>
              <div style={{ fontWeight: 700, color: '#0284c7', marginTop: '0.2rem' }}>
                {handover.nurseName || 'Deva Chitturi, RN'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>
                Incoming Nurse (Receiving)
              </span>
              <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.2rem' }}>
                {handover.incomingNurseName || 'Nurse Sarah Connor, RN'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>
                Submission Status
              </span>
              <div style={{ fontWeight: 600, color: '#334155', marginTop: '0.2rem' }}>
                {handover.submittedAt ? (
                  <>Submitted: {new Date(handover.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</>
                ) : (
                  <>Draft Mode (Unsubmitted)</>
                )}
              </div>
            </div>

            {handover.acknowledgedAt && (
              <div>
                <span style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>
                  Handover Signed By
                </span>
                <div style={{ fontWeight: 700, color: '#16a34a', marginTop: '0.2rem' }}>
                  ✓ {handover.acknowledgedByName || 'Incoming Nurse'} ({new Date(handover.acknowledgedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                </div>
              </div>
            )}
          </div>

          {/* Addenda / Amendments List if present */}
          {handover.amendments && handover.amendments.length > 0 && (
            <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px dashed #cbd5e1' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                Post-Handover Addenda & Amendments ({handover.amendments.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {handover.amendments.map((am, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: '#f8fafc',
                      borderLeft: '3px solid #0284c7',
                      padding: '0.4rem 0.65rem',
                      borderRadius: '0 6px 6px 0',
                      fontSize: '0.8rem',
                    }}
                  >
                    <span style={{ fontWeight: 700, color: '#0f172a' }}>{am.authorName}</span>
                    <span style={{ color: '#64748b', marginLeft: '0.5rem', fontSize: '0.72rem' }}>
                      {new Date(am.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    : <span style={{ color: '#334155' }}>{am.note}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Overall Shift SBAR Summary Box (Collapsible) ── */}
      {handover && (
        <div
          className="nurse-card"
          style={{
            padding: '1.25rem 1.5rem',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            marginBottom: '1.5rem',
          }}
        >
          <div
            onClick={() => setExpandOverallSbar(!expandOverallSbar)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <FileCheck size={18} color="#0284c7" />
              <h2 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                Overall Floor Situation, Background, Assessment & Recommendation (SBAR)
              </h2>
            </div>
            <button
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex', alignItems: 'center' }}
            >
              {expandOverallSbar ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
          </div>

          {expandOverallSbar && (
            <div style={{ marginTop: '1rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.9rem' }}>
              {/* Situation */}
              <div style={{ background: '#f0f9ff', borderLeft: '4px solid #0284c7', padding: '0.75rem', borderRadius: '0 8px 8px 0' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                  (S) Situation
                </div>
                <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5 }}>
                  {handover.sbar?.situation || 'All inpatients stable in Ward 3A under continuous observation.'}
                </div>
              </div>

              {/* Background */}
              <div style={{ background: '#fffbeb', borderLeft: '4px solid #d97706', padding: '0.75rem', borderRadius: '0 8px 8px 0' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                  (B) Background
                </div>
                <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5 }}>
                  {handover.sbar?.background || 'Scheduled medications administered. Vitals checked and recorded.'}
                </div>
              </div>

              {/* Assessment */}
              <div style={{ background: '#ecfdf5', borderLeft: '4px solid #10b981', padding: '0.75rem', borderRadius: '0 8px 8px 0' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                  (A) Assessment
                </div>
                <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5 }}>
                  {handover.sbar?.assessment || 'One patient on tele monitoring with transient elevated BP.'}
                </div>
              </div>

              {/* Recommendation */}
              <div style={{ background: '#f5f3ff', borderLeft: '4px solid #7c3aed', padding: '0.75rem', borderRadius: '0 8px 8px 0' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#7c3aed', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                  (R) Recommendation
                </div>
                <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5 }}>
                  {handover.sbar?.recommendation || 'Repeat Q2H neuro checks and monitor Troponin lab result at 11:00 AM.'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Patient Search, Filter Toolbar & Accordion Toggles ── */}
      <div
        className="rec-filter-card"
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '1rem 1.25rem',
          marginBottom: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* Search Box */}
          <div style={{ position: 'relative', flex: '1 1 280px' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search patients by name, UHID, room, bed, diagnosis..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rec-form-input"
              style={{ paddingLeft: '2rem', height: '36px', fontSize: '0.85rem' }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Acuity Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569' }}>Acuity:</span>
            <select
              value={acuityFilter}
              onChange={(e) => setAcuityFilter(e.target.value)}
              className="rec-form-select"
              style={{ height: '36px', fontSize: '0.85rem' }}
            >
              <option value="All">All Acuity Levels</option>
              <option value="Critical">Critical</option>
              <option value="Monitoring">Monitoring</option>
              <option value="Post-Op">Post-Op</option>
              <option value="Stable">Stable</option>
            </select>
          </div>

          {/* Accordion Expand/Collapse All Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={() => toggleAllPatients(true)}
              className="rec-btn rec-btn--sm rec-btn--secondary"
              title="Expand all patient cards"
            >
              Expand All
            </button>
            <button
              onClick={() => toggleAllPatients(false)}
              className="rec-btn rec-btn--sm rec-btn--secondary"
              title="Collapse all patient cards"
            >
              Collapse All
            </button>
          </div>
        </div>

        {/* Quick Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '0.25rem' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Focus:</span>
          {[
            { id: 'all', label: `All Patients (${handover?.patients?.length || 0})` },
            { id: 'due-meds', label: `With Due Meds (${handover?.patients?.filter((p) => p.pendingMeds?.length > 0).length || 0})` },
            { id: 'pending-tasks', label: `With Pending Tasks (${handover?.patients?.filter((p) => p.pendingTasks?.length > 0).length || 0})` },
            { id: 'active-orders', label: `With Active Orders (${handover?.patients?.filter((p) => p.activeInstructions?.length > 0).length || 0})` },
            { id: 'alerts', label: `With Call Signals (${handover?.patients?.filter((p) => p.activeAlerts?.length > 0).length || 0})` },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setQuickFilter(pill.id)}
              style={{
                background: quickFilter === pill.id ? '#0284c7' : '#f1f5f9',
                color: quickFilter === pill.id ? '#ffffff' : '#475569',
                border: 'none',
                borderRadius: '9999px',
                padding: '0.25rem 0.65rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {pill.label}
            </button>
          ))}
          {(searchQuery || acuityFilter !== 'All' || quickFilter !== 'all') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setAcuityFilter('All');
                setQuickFilter('all');
              }}
              style={{
                background: 'none',
                border: 'none',
                color: '#dc2626',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
                marginLeft: 'auto',
              }}
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* ── Patient SBAR Handover Cards ── */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '4rem 1rem', color: '#64748b' }}>
          <RefreshCw size={24} className="rec-spin" style={{ marginBottom: '0.75rem', color: '#0284c7' }} />
          <div style={{ fontWeight: 600 }}>Compiling live SBAR Handover Records from EHR...</div>
        </div>
      ) : displayedPatients.length === 0 ? (
        <div
          className="nurse-card"
          style={{
            textAlign: 'center',
            padding: '3rem 1.5rem',
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px dashed #cbd5e1',
          }}
        >
          <Users size={36} color="#94a3b8" style={{ marginBottom: '0.75rem' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.35rem 0' }}>
            No Patients Found Matching Criteria
          </h3>
          <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '0 0 1rem 0' }}>
            Adjust your search keywords or filter settings to view handover patients.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setAcuityFilter('All');
              setQuickFilter('all');
            }}
            className="rec-btn rec-btn--secondary"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {displayedPatients.map((p, idx) => {
            const cardKey = p._id || p.patientId || idx;
            const isExpanded = expandedPatients[cardKey] !== false;
            const vitals = p.latestVitals || null;
            const patientName = p.patientName || 'Inpatient';
            const acuity = p.acuity || 'Stable';
            const acuityClass = acuity.toLowerCase().replace(/[^a-z]/g, '') || 'stable';
            const genderInitial = (p.gender || 'U')[0]?.toUpperCase() || 'U';
            const admissionDateFormatted = p.admissionDate ? new Date(p.admissionDate).toLocaleDateString() : 'Recent';

            // Counts for this specific patient
            const patientPendingMeds = p.pendingMeds?.length || 0;
            const patientPendingTasks = p.pendingTasks?.length || 0;
            const patientActiveOrders = p.activeInstructions?.length || 0;
            const patientActiveAlerts = p.activeAlerts?.length || 0;

            return (
              <div
                key={cardKey}
                className="nurse-card"
                style={{
                  margin: 0,
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
                  overflow: 'hidden',
                }}
              >
                {/* ── Patient Card Header ── */}
                <div
                  onClick={() => togglePatientAccordion(cardKey)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '1rem 1.25rem',
                    background: isExpanded ? '#f8fafc' : '#ffffff',
                    borderBottom: isExpanded ? '1px solid #e2e8f0' : 'none',
                    cursor: 'pointer',
                    userSelect: 'none',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    transition: 'background 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        background: '#0284c7',
                        color: '#ffffff',
                        fontWeight: 800,
                        padding: '0.25rem 0.65rem',
                        borderRadius: '6px',
                        fontSize: '0.82rem',
                        letterSpacing: '0.02em',
                      }}
                    >
                      {p.bed || 'Bed'} ({p.room || 'Room'})
                    </span>
                    <span style={{ fontWeight: 800, fontSize: '1.1rem', color: '#0f172a' }}>
                      {patientName}
                    </span>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      {p.patientId} • {p.age}y {genderInitial} {p.bloodGroup ? `• ${p.bloodGroup}` : ''} • Code:{' '}
                      <strong style={{ color: p.codeStatus?.includes('DNR') ? '#dc2626' : '#0f172a' }}>
                        {p.codeStatus || 'Full Code'}
                      </strong>
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <span className={`nurse-badge nurse-badge--${acuityClass}`}>
                      {acuity}
                    </span>

                    {/* Quick indicator badges in header */}
                    {patientActiveAlerts > 0 && (
                      <span
                        style={{
                          background: '#fee2e2',
                          color: '#b91c1c',
                          padding: '0.2rem 0.5rem',
                          borderRadius: '9999px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                        }}
                      >
                        <Bell size={11} /> {patientActiveAlerts} Alert
                      </span>
                    )}

                    {patientPendingMeds > 0 && (
                      <span
                        style={{
                          background: '#e0f2fe',
                          color: '#0284c7',
                          padding: '0.2rem 0.5rem',
                          borderRadius: '9999px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                        }}
                      >
                        {patientPendingMeds} Med Due
                      </span>
                    )}

                    <button
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: '#64748b',
                        padding: '0.2rem',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                  </div>
                </div>

                {/* ── Collapsible Body ── */}
                {isExpanded && (
                  <div style={{ padding: '1.25rem' }}>
                    {/* Continuity Summary Bar */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                        gap: '0.75rem',
                        padding: '0.65rem 0.85rem',
                        background: '#f8fafc',
                        border: '1px solid #f1f5f9',
                        borderRadius: '8px',
                        marginBottom: '1rem',
                        fontSize: '0.78rem',
                      }}
                    >
                      <div>
                        <span style={{ color: '#64748b', fontWeight: 600 }}>Doctor: </span>
                        <strong style={{ color: '#0f172a' }}>{p.attendingDoctor || 'Attending Physician'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', fontWeight: 600 }}>Diagnosis: </span>
                        <strong style={{ color: '#0f172a' }}>{p.diagnosis || 'Clinical evaluation'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', fontWeight: 600 }}>Allergies: </span>
                        <strong style={{ color: p.allergies && p.allergies !== 'NKDA' ? '#dc2626' : '#16a34a' }}>
                          {p.allergies || 'NKDA'}
                        </strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', fontWeight: 600 }}>Diet: </span>
                        <strong style={{ color: '#0f172a' }}>{p.diet || 'Regular'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', fontWeight: 600 }}>Lines/O2: </span>
                        <strong style={{ color: '#0f172a' }}>
                          {p.ivAccess || 'Saline Lock'} • {p.oxygen || 'Room Air'}
                        </strong>
                      </div>
                    </div>

                    {/* SBAR 4-Column Grid */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                        gap: '1rem',
                        width: '100%',
                        marginBottom: '1rem',
                      }}
                    >
                      {/* Situation */}
                      <div className="nurse-sbar-section" style={{ borderLeft: '4px solid #0284c7', margin: 0, padding: '0.85rem' }}>
                        <div className="nurse-sbar-header" style={{ color: '#0284c7', fontWeight: 800, marginBottom: '0.35rem', fontSize: '0.78rem' }}>
                          <span>(S) Situation & Clinical Context</span>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5 }}>
                          {p.sbar?.situation || (
                            <>
                              Admitted on <strong>{admissionDateFormatted}</strong> under care of <strong>{p.attendingDoctor || 'Attending Physician'}</strong>.
                              Current Primary Diagnosis: <strong>{p.diagnosis || 'Clinical evaluation'}</strong>. Acuity rating: <strong>{acuity}</strong>.
                            </>
                          )}
                        </div>
                      </div>

                      {/* Background */}
                      <div className="nurse-sbar-section" style={{ borderLeft: '4px solid #d97706', margin: 0, padding: '0.85rem' }}>
                        <div className="nurse-sbar-header" style={{ color: '#d97706', fontWeight: 800, marginBottom: '0.35rem', fontSize: '0.78rem' }}>
                          <span>(B) Background & Precautions</span>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5 }}>
                          {p.sbar?.background || (
                            <>
                              Diet: <strong>{p.diet || 'Regular'}</strong> | Allergies: <strong style={{ color: '#dc2626' }}>{p.allergies || 'NKDA'}</strong> | Lines: <strong>{p.ivAccess || 'Saline Lock'}</strong> | O2: <strong>{p.oxygen || 'Room Air'}</strong> | Foley: <strong>{p.foley || 'None'}</strong>.
                            </>
                          )}
                        </div>
                      </div>

                      {/* Assessment */}
                      <div className="nurse-sbar-section" style={{ borderLeft: '4px solid #10b981', margin: 0, padding: '0.85rem' }}>
                        <div className="nurse-sbar-header" style={{ color: '#059669', fontWeight: 800, marginBottom: '0.35rem', fontSize: '0.78rem' }}>
                          <span>(A) Shift Assessment & Latest Vitals</span>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5 }}>
                          {vitals ? (
                            <>
                              Last recorded at {vitals.time || 'Recent'}: BP <strong>{vitals.bp || '—'}</strong>, HR <strong>{vitals.hr || '—'}</strong> bpm, SpO2 <strong>{vitals.spo2 ? `${vitals.spo2}%` : '—'}</strong>, Temp <strong>{vitals.temp || '—'}</strong>, RR <strong>{vitals.rr || '—'}</strong>, Glucose <strong>{vitals.glucose ? `${vitals.glucose} mg/dL` : '—'}</strong>. Alert & oriented.
                            </>
                          ) : (
                            <>No recent vitals recorded for this shift period. Alert, oriented.</>
                          )}
                        </div>
                      </div>

                      {/* Recommendation */}
                      <div className="nurse-sbar-section" style={{ borderLeft: '4px solid #7c3aed', margin: 0, padding: '0.85rem' }}>
                        <div className="nurse-sbar-header" style={{ color: '#7c3aed', fontWeight: 800, marginBottom: '0.35rem', fontSize: '0.78rem' }}>
                          <span>(R) Recommendation & Action Items</span>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5 }}>
                          {p.sbar?.recommendation || (
                            <>
                              Administer scheduled routine evening medications. Recheck blood glucose before meal. Continue strict Q4H vital sign observation and telemetry monitoring.
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* ── Connected Clinical Submodules Row ── */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                        paddingTop: '0.75rem',
                        borderTop: '1px solid #f1f5f9',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {/* Due Meds Button */}
                        <button
                          onClick={() => {
                            if (onNavigateTab) onNavigateTab('medications');
                            else setSelectedPatientDetail(p);
                          }}
                          className="rec-btn rec-btn--sm"
                          style={{
                            background: patientPendingMeds > 0 ? '#e0f2fe' : '#f8fafc',
                            color: patientPendingMeds > 0 ? '#0284c7' : '#64748b',
                            border: `1px solid ${patientPendingMeds > 0 ? '#bae6fd' : '#e2e8f0'}`,
                            fontSize: '0.75rem',
                            fontWeight: 700,
                          }}
                          title="Open eMAR Medication Administration"
                        >
                          <Pill size={12} />
                          <span>eMAR: {patientPendingMeds} Due</span>
                        </button>

                        {/* Pending Tasks Button */}
                        <button
                          onClick={() => {
                            if (onNavigateTab) onNavigateTab('tasks');
                            else setSelectedPatientDetail(p);
                          }}
                          className="rec-btn rec-btn--sm"
                          style={{
                            background: patientPendingTasks > 0 ? '#fef3c7' : '#f8fafc',
                            color: patientPendingTasks > 0 ? '#b45309' : '#64748b',
                            border: `1px solid ${patientPendingTasks > 0 ? '#fde68a' : '#e2e8f0'}`,
                            fontSize: '0.75rem',
                            fontWeight: 700,
                          }}
                          title="Open Shift Care Tasks"
                        >
                          <Activity size={12} />
                          <span>Tasks: {patientPendingTasks} Pending</span>
                        </button>

                        {/* Physician Orders Button */}
                        <button
                          onClick={() => {
                            if (onNavigateTab) onNavigateTab('instructions');
                            else setSelectedPatientDetail(p);
                          }}
                          className="rec-btn rec-btn--sm"
                          style={{
                            background: patientActiveOrders > 0 ? '#f5f3ff' : '#f8fafc',
                            color: patientActiveOrders > 0 ? '#7c3aed' : '#64748b',
                            border: `1px solid ${patientActiveOrders > 0 ? '#ddd6fe' : '#e2e8f0'}`,
                            fontSize: '0.75rem',
                            fontWeight: 700,
                          }}
                          title="Open Doctor Instructions"
                        >
                          <Stethoscope size={12} />
                          <span>Orders: {patientActiveOrders} Active</span>
                        </button>

                        {/* Call Light Alert Button */}
                        {patientActiveAlerts > 0 && (
                          <button
                            onClick={() => {
                              if (onNavigateTab) onNavigateTab('alerts');
                              else setSelectedPatientDetail(p);
                            }}
                            className="rec-btn rec-btn--sm"
                            style={{
                              background: '#fee2e2',
                              color: '#b91c1c',
                              border: '1px solid #fecaca',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                            }}
                            title="Open Emergency Call Signals"
                          >
                            <Bell size={12} />
                            <span>Room Alert: {patientActiveAlerts}</span>
                          </button>
                        )}

                        {/* Notes Button */}
                        <button
                          onClick={() => {
                            if (onNavigateTab) onNavigateTab('notes');
                            else setSelectedPatientDetail(p);
                          }}
                          className="rec-btn rec-btn--sm"
                          style={{
                            background: '#f8fafc',
                            color: '#475569',
                            border: '1px solid #e2e8f0',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                          }}
                          title="Open Nursing SOAP Notes"
                        >
                          <FileText size={12} />
                          <span>SOAP Notes</span>
                        </button>
                      </div>

                      {/* View Full Summary Action */}
                      <button
                        onClick={() => setSelectedPatientDetail(p)}
                        className="rec-btn rec-btn--sm rec-btn--secondary"
                        style={{ fontSize: '0.75rem' }}
                      >
                        <Eye size={12} />
                        <span>View Clinical Snapshot</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          MODAL 1: Prepare / Continue Handover Wizard Modal
      ════════════════════════════════════════════════════════════════ */}
      {showWizardModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '750px',
              width: '100%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
              overflow: 'hidden',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#f8fafc',
              }}
            >
              <div>
                <span
                  style={{
                    background: '#0284c7',
                    color: '#ffffff',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    padding: '0.2rem 0.5rem',
                    borderRadius: '4px',
                    textTransform: 'uppercase',
                  }}
                >
                  Step {wizardStep} of 3
                </span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0.35rem 0 0 0', color: '#0f172a' }}>
                  {draftForm.id ? 'Continue Shift Handover Draft' : 'Prepare Shift Handover Report (SBAR)'}
                </h3>
              </div>
              <button
                onClick={() => setShowWizardModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '1.25rem' }}
              >
                ✕
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Step Tabs Indicator */}
              <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.5rem', gap: '1.5rem' }}>
                <span
                  onClick={() => setWizardStep(1)}
                  style={{
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    color: wizardStep === 1 ? '#0284c7' : '#94a3b8',
                    borderBottom: wizardStep === 1 ? '2px solid #0284c7' : 'none',
                    paddingBottom: '0.5rem',
                  }}
                >
                  1. Shift & Ward Setup
                </span>
                <span
                  onClick={() => setWizardStep(2)}
                  style={{
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    color: wizardStep === 2 ? '#0284c7' : '#94a3b8',
                    borderBottom: wizardStep === 2 ? '2px solid #0284c7' : 'none',
                    paddingBottom: '0.5rem',
                  }}
                >
                  2. Patient Selection ({draftForm.selectedPatientIds.length})
                </span>
                <span
                  onClick={() => setWizardStep(3)}
                  style={{
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    color: wizardStep === 3 ? '#0284c7' : '#94a3b8',
                    borderBottom: wizardStep === 3 ? '2px solid #0284c7' : 'none',
                    paddingBottom: '0.5rem',
                  }}
                >
                  3. Overall SBAR & Review
                </span>
              </div>

              {/* STEP 1: Shift & Ward Setup */}
              {wizardStep === 1 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                        Shift Transition Period *
                      </label>
                      <select
                        value={draftForm.shift}
                        onChange={(e) => {
                          const val = e.target.value;
                          let range = '07:00 AM - 03:00 PM';
                          if (val === 'Evening Shift') range = '03:00 PM - 11:00 PM';
                          if (val === 'Night Shift') range = '11:00 PM - 07:00 AM';
                          setDraftForm((prev) => ({ ...prev, shift: val, shiftTimeRange: range }));
                        }}
                        className="rec-form-select"
                        style={{ width: '100%' }}
                      >
                        <option value="Morning Shift">Morning Shift (07:00 - 15:00)</option>
                        <option value="Evening Shift">Evening Shift (15:00 - 23:00)</option>
                        <option value="Night Shift">Night Shift (23:00 - 07:00)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                        Handover Date *
                      </label>
                      <input
                        type="date"
                        value={draftForm.date}
                        onChange={(e) => setDraftForm((prev) => ({ ...prev, date: e.target.value }))}
                        className="rec-form-input"
                        style={{ width: '100%' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                        Ward / Nursing Unit *
                      </label>
                      <select
                        value={draftForm.ward}
                        onChange={(e) => setDraftForm((prev) => ({ ...prev, ward: e.target.value }))}
                        className="rec-form-select"
                        style={{ width: '100%' }}
                      >
                        <option value="Ward 3A - Medical">Ward 3A - Medical Floor</option>
                        <option value="Ward 3B - Surgical">Ward 3B - Surgical Floor</option>
                        <option value="ICU - Intensive Care">ICU - Intensive Care Unit</option>
                        <option value="Emergency Department">Emergency / Acute Care</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                        Incoming Nurse / Receiving Team *
                      </label>
                      <input
                        type="text"
                        placeholder="e.g., Nurse Sarah Connor, RN"
                        value={draftForm.incomingNurseName}
                        onChange={(e) => setDraftForm((prev) => ({ ...prev, incomingNurseName: e.target.value }))}
                        className="rec-form-input"
                        style={{ width: '100%' }}
                      />
                    </div>
                  </div>

                  <div style={{ background: '#f0f9ff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #bae6fd' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0369a1', marginBottom: '0.2rem' }}>
                      Outgoing Nurse (Authenticated)
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#0c4a6e' }}>
                      {user?.fullName || `${user?.firstName} ${user?.lastName}`} (Staff Nurse, RN) • Floor Assignment Verified
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Patient Selection */}
              {wizardStep === 2 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>
                      Select Inpatients to Include in this Handover ({draftForm.selectedPatientIds.length} selected):
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const allSource = liveSummary?.patients || handover?.patients || [];
                        const allIds = allSource.map((p) => p.patientId);
                        const isAllSelected = draftForm.selectedPatientIds.length === allIds.length;
                        setDraftForm((prev) => ({
                          ...prev,
                          selectedPatientIds: isAllSelected ? [] : allIds,
                        }));
                      }}
                      className="rec-btn rec-btn--sm rec-btn--secondary"
                    >
                      {draftForm.selectedPatientIds.length === (liveSummary?.patients?.length || handover?.patients?.length || 0)
                        ? 'Deselect All'
                        : 'Select All'}
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '350px', overflowY: 'auto' }}>
                    {(liveSummary?.patients || handover?.patients || []).map((p) => {
                      const isSelected = draftForm.selectedPatientIds.includes(p.patientId);
                      return (
                        <div
                          key={p.patientId}
                          onClick={() => {
                            setDraftForm((prev) => {
                              const exists = prev.selectedPatientIds.includes(p.patientId);
                              return {
                                ...prev,
                                selectedPatientIds: exists
                                  ? prev.selectedPatientIds.filter((id) => id !== p.patientId)
                                  : [...prev.selectedPatientIds, p.patientId],
                              };
                            });
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.75rem 1rem',
                            borderRadius: '8px',
                            border: `1px solid ${isSelected ? '#0284c7' : '#e2e8f0'}`,
                            background: isSelected ? '#f0f9ff' : '#ffffff',
                            cursor: 'pointer',
                            userSelect: 'none',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            {isSelected ? <CheckSquare size={18} color="#0284c7" /> : <Square size={18} color="#94a3b8" />}
                            <div>
                              <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.9rem' }}>
                                {p.bed} • {p.patientName} ({p.patientId})
                              </div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {p.diagnosis} • Acuity: <strong>{p.acuity}</strong> • {p.allergies ? `Allergies: ${p.allergies}` : 'NKDA'}
                              </div>
                            </div>
                          </div>
                          <span className={`nurse-badge nurse-badge--${p.acuity?.toLowerCase() || 'stable'}`}>
                            {p.acuity}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* STEP 3: Overall SBAR & Review */}
              {wizardStep === 3 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                      Shift Summary Narrative
                    </label>
                    <textarea
                      rows={2}
                      value={draftForm.summary}
                      onChange={(e) => setDraftForm((prev) => ({ ...prev, summary: e.target.value }))}
                      className="rec-form-input"
                      style={{ width: '100%', height: 'auto', padding: '0.5rem', fontSize: '0.85rem' }}
                    />
                  </div>

                  {/* SBAR Fields */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7', display: 'block', marginBottom: '0.25rem' }}>
                        (S) Situation *
                      </label>
                      <textarea
                        rows={2}
                        value={draftForm.sbar.situation}
                        onChange={(e) => setDraftForm((prev) => ({ ...prev, sbar: { ...prev.sbar, situation: e.target.value } }))}
                        className="rec-form-input"
                        style={{ width: '100%', height: 'auto', fontSize: '0.8rem' }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d97706', display: 'block', marginBottom: '0.25rem' }}>
                        (B) Background *
                      </label>
                      <textarea
                        rows={2}
                        value={draftForm.sbar.background}
                        onChange={(e) => setDraftForm((prev) => ({ ...prev, sbar: { ...prev.sbar, background: e.target.value } }))}
                        className="rec-form-input"
                        style={{ width: '100%', height: 'auto', fontSize: '0.8rem' }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#059669', display: 'block', marginBottom: '0.25rem' }}>
                        (A) Assessment *
                      </label>
                      <textarea
                        rows={2}
                        value={draftForm.sbar.assessment}
                        onChange={(e) => setDraftForm((prev) => ({ ...prev, sbar: { ...prev.sbar, assessment: e.target.value } }))}
                        className="rec-form-input"
                        style={{ width: '100%', height: 'auto', fontSize: '0.8rem' }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#7c3aed', display: 'block', marginBottom: '0.25rem' }}>
                        (R) Recommendation *
                      </label>
                      <textarea
                        rows={2}
                        value={draftForm.sbar.recommendation}
                        onChange={(e) => setDraftForm((prev) => ({ ...prev, sbar: { ...prev.sbar, recommendation: e.target.value } }))}
                        className="rec-form-input"
                        style={{ width: '100%', height: 'auto', fontSize: '0.8rem' }}
                      />
                    </div>
                  </div>

                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', fontSize: '0.8rem', color: '#475569' }}>
                    <strong>Transfer Summary:</strong> Handover includes {draftForm.selectedPatientIds.length} admitted inpatients with live vitals, pending medication schedules, physician orders, care tasks, and alert status attached.
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div
              style={{
                padding: '1rem 1.5rem',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#f8fafc',
              }}
            >
              <div>
                {wizardStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setWizardStep((prev) => prev - 1)}
                    className="rec-btn rec-btn--secondary"
                  >
                    Previous
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <button
                  type="button"
                  onClick={() => setShowWizardModal(false)}
                  className="rec-btn rec-btn--secondary"
                >
                  Cancel
                </button>

                {/* Save Draft Action */}
                <button
                  type="button"
                  onClick={() => handleSaveHandoverSubmit('Draft')}
                  disabled={submittingAction}
                  className="rec-btn rec-btn--secondary"
                  title="Save handover as draft without submitting"
                >
                  <span>Save as Draft</span>
                </button>

                {wizardStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => setWizardStep((prev) => prev + 1)}
                    className="rec-btn rec-btn--primary"
                  >
                    <span>Next Step →</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSaveHandoverSubmit('Submitted')}
                    disabled={submittingAction || draftForm.selectedPatientIds.length === 0}
                    className="rec-btn rec-btn--primary"
                    style={{ background: '#16a34a' }}
                  >
                    <Send size={14} />
                    <span>{submittingAction ? 'Submitting...' : 'Submit Handover Report'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          MODAL 2: Acknowledge & Sign Handover Modal
      ════════════════════════════════════════════════════════════════ */}
      {showAcknowledgeModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '560px',
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#f8fafc',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <ShieldCheck size={20} color="#16a34a" />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                  Acknowledge & Sign Shift Handover
                </h3>
              </div>
              <button
                onClick={() => setShowAcknowledgeModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '1.25rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '0.85rem', borderRadius: '8px', fontSize: '0.85rem', color: '#166534' }}>
                You are acknowledging receipt of <strong>{handover?.shift}</strong> handover for <strong>{handover?.ward}</strong> from <strong>{handover?.nurseName}</strong> covering <strong>{totalPatientsCount} patients</strong>.
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                  Receiving Nurse Remarks / Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g., Bedside report received. Walk-through completed with outgoing nurse."
                  value={ackNotes}
                  onChange={(e) => setAckNotes(e.target.value)}
                  className="rec-form-input"
                  style={{ width: '100%', height: 'auto', fontSize: '0.85rem', padding: '0.5rem' }}
                />
              </div>

              <div
                onClick={() => setAckConfirmed(!ackConfirmed)}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.6rem',
                  padding: '0.75rem',
                  background: '#f8fafc',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
              >
                {ackConfirmed ? <CheckSquare size={18} color="#16a34a" /> : <Square size={18} color="#94a3b8" />}
                <span style={{ fontSize: '0.8rem', color: '#334155', lineHeight: 1.4 }}>
                  I confirm that I have reviewed the SBAR clinical summaries, pending medications, outstanding physician orders, and call light signals for all admitted patients.
                </span>
              </div>
            </div>

            <div
              style={{
                padding: '1rem 1.5rem',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '0.75rem',
                background: '#f8fafc',
              }}
            >
              <button
                type="button"
                onClick={() => setShowAcknowledgeModal(false)}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAcknowledge}
                disabled={!ackConfirmed || submittingAction}
                className="rec-btn rec-btn--primary"
                style={{ background: '#16a34a' }}
              >
                <CheckCircle2 size={15} />
                <span>{submittingAction ? 'Signing...' : 'Sign & Complete Transfer'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          MODAL 3: Add Addendum / Amendment Modal
      ════════════════════════════════════════════════════════════════ */}
      {showAddendumModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '520px',
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#f8fafc',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Edit3 size={18} color="#0284c7" />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                  Append Post-Handover Addendum
                </h3>
              </div>
              <button
                onClick={() => setShowAddendumModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '1.25rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Post-handover addenda allow outgoing or incoming nurses to record additional clinical observations, late entries, or updates without modifying signed historical reports.
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                  Addendum Text *
                </label>
                <textarea
                  rows={4}
                  placeholder="e.g., Bed 305-A voided 350ml clear urine post-op at shift change."
                  value={amendmentNote}
                  onChange={(e) => setAmendmentNote(e.target.value)}
                  className="rec-form-input"
                  style={{ width: '100%', height: 'auto', fontSize: '0.85rem', padding: '0.5rem' }}
                />
              </div>
            </div>

            <div
              style={{
                padding: '1rem 1.5rem',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '0.75rem',
                background: '#f8fafc',
              }}
            >
              <button
                type="button"
                onClick={() => setShowAddendumModal(false)}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAddendum}
                disabled={!amendmentNote.trim() || submittingAction}
                className="rec-btn rec-btn--primary"
              >
                <span>{submittingAction ? 'Recording...' : 'Record Addendum'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          MODAL 4: Cancel Handover Modal
      ════════════════════════════════════════════════════════════════ */}
      {showCancelModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '500px',
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#fef2f2',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Ban size={20} color="#dc2626" />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: '#991b1b' }}>
                  Cancel Shift Handover
                </h3>
              </div>
              <button
                onClick={() => setShowCancelModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '1.25rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ fontSize: '0.85rem', color: '#7f1d1d' }}>
                Please provide a mandatory clinical or administrative reason for cancelling this shift handover record.
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                  Cancellation Reason *
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g., Created under incorrect ward; re-filing under Ward 3B."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="rec-form-input"
                  style={{ width: '100%', height: 'auto', fontSize: '0.85rem', padding: '0.5rem' }}
                />
              </div>
            </div>

            <div
              style={{
                padding: '1rem 1.5rem',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '0.75rem',
                background: '#f8fafc',
              }}
            >
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCancelHandover}
                disabled={!cancelReason.trim() || submittingAction}
                className="rec-btn rec-btn--primary"
                style={{ background: '#dc2626' }}
              >
                <span>{submittingAction ? 'Cancelling...' : 'Confirm Cancellation'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          MODAL 5: Historical Handovers Drawer / Modal
      ════════════════════════════════════════════════════════════════ */}
      {showHistoryModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '720px',
              width: '100%',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#f8fafc',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <History size={20} color="#0284c7" />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                  Shift Handover Archives & History
                </h3>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '1.25rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1.25rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {historyList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                  No historical handover records found.
                </div>
              ) : (
                historyList.map((ho) => {
                  const isCurrent = (handover?._id || handover?.id) === (ho._id || ho.id);
                  return (
                    <div
                      key={ho._id || ho.id}
                      style={{
                        padding: '0.85rem 1rem',
                        borderRadius: '8px',
                        border: `1px solid ${isCurrent ? '#0284c7' : '#e2e8f0'}`,
                        background: isCurrent ? '#f0f9ff' : '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <strong style={{ color: '#0f172a' }}>{ho.handoverCode || 'HO-RECORD'}</strong>
                          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                            {ho.date} • {ho.shift} ({ho.ward})
                          </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                          Reporting: {ho.nurseName} → Receiving: {ho.incomingNurseName || 'Unassigned'} • {ho.patientsCount || 0} Patients
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '0.2rem 0.5rem',
                            borderRadius: '9999px',
                            background: ho.status === 'Acknowledged' ? '#dcfce7' : ho.status === 'Submitted' ? '#e0f2fe' : '#fef3c7',
                            color: ho.status === 'Acknowledged' ? '#15803d' : ho.status === 'Submitted' ? '#0284c7' : '#b45309',
                          }}
                        >
                          {ho.status}
                        </span>

                        <button
                          onClick={() => {
                            loadData(ho._id || ho.id);
                            setShowHistoryModal(false);
                          }}
                          className="rec-btn rec-btn--sm rec-btn--secondary"
                        >
                          View Report
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          MODAL 6: Patient Clinical Snapshot Modal
      ════════════════════════════════════════════════════════════════ */}
      {selectedPatientDetail && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '650px',
              width: '100%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#f8fafc',
              }}
            >
              <div>
                <span
                  style={{
                    background: '#0284c7',
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    padding: '0.2rem 0.5rem',
                    borderRadius: '4px',
                  }}
                >
                  {selectedPatientDetail.bed} ({selectedPatientDetail.room})
                </span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0.35rem 0 0 0', color: '#0f172a' }}>
                  {selectedPatientDetail.patientName} ({selectedPatientDetail.patientId})
                </h3>
              </div>
              <button
                onClick={() => setSelectedPatientDetail(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '1.25rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Vitals Snapshot */}
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                  Latest Vital Signs Observation
                </div>
                {selectedPatientDetail.latestVitals ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.5rem', background: '#f8fafc', padding: '0.75rem', borderRadius: '8px' }}>
                    <div><span style={{ color: '#64748b', fontSize: '0.7rem' }}>BP:</span> <strong style={{ display: 'block', color: '#0f172a' }}>{selectedPatientDetail.latestVitals.bp}</strong></div>
                    <div><span style={{ color: '#64748b', fontSize: '0.7rem' }}>HR:</span> <strong style={{ display: 'block', color: '#0f172a' }}>{selectedPatientDetail.latestVitals.hr} bpm</strong></div>
                    <div><span style={{ color: '#64748b', fontSize: '0.7rem' }}>SpO2:</span> <strong style={{ display: 'block', color: '#0f172a' }}>{selectedPatientDetail.latestVitals.spo2}%</strong></div>
                    <div><span style={{ color: '#64748b', fontSize: '0.7rem' }}>Temp:</span> <strong style={{ display: 'block', color: '#0f172a' }}>{selectedPatientDetail.latestVitals.temp}</strong></div>
                    <div><span style={{ color: '#64748b', fontSize: '0.7rem' }}>Pain:</span> <strong style={{ display: 'block', color: '#0f172a' }}>{selectedPatientDetail.latestVitals.painScore || '0/10'}</strong></div>
                  </div>
                ) : (
                  <div style={{ fontSize: '0.85rem', color: '#64748b' }}>No recent vitals on file.</div>
                )}
              </div>

              {/* Scheduled Meds */}
              {selectedPatientDetail.pendingMeds?.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0284c7', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                    Due / Held eMAR Medications ({selectedPatientDetail.pendingMeds.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {selectedPatientDetail.pendingMeds.map((m, idx) => (
                      <div key={idx} style={{ background: '#f0f9ff', padding: '0.4rem 0.65rem', borderRadius: '6px', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between' }}>
                        <span><strong>{m.drugName}</strong> {m.dosage} ({m.route})</span>
                        <span style={{ fontWeight: 700, color: '#0284c7' }}>Due: {m.dueTime}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pending Care Tasks */}
              {selectedPatientDetail.pendingTasks?.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#d97706', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                    Outstanding Shift Care Tasks ({selectedPatientDetail.pendingTasks.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {selectedPatientDetail.pendingTasks.map((t, idx) => (
                      <div key={idx} style={{ background: '#fffbeb', padding: '0.4rem 0.65rem', borderRadius: '6px', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between' }}>
                        <span>{t.task} ({t.category})</span>
                        <span style={{ fontWeight: 700, color: '#d97706' }}>{t.dueTime}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Orders */}
              {selectedPatientDetail.activeInstructions?.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                    Physician Clinical Orders ({selectedPatientDetail.activeInstructions.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {selectedPatientDetail.activeInstructions.map((o, idx) => (
                      <div key={idx} style={{ background: '#f5f3ff', padding: '0.4rem 0.65rem', borderRadius: '6px', fontSize: '0.8rem' }}>
                        <div style={{ fontWeight: 700, color: '#6d28d9' }}>{o.doctorName} • {o.priority}</div>
                        <div style={{ color: '#334155' }}>{o.instruction}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div
              style={{
                padding: '1rem 1.5rem',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                background: '#f8fafc',
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedPatientDetail(null)}
                className="rec-btn rec-btn--primary"
              >
                Close Snapshot
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Print Stylesheet Optimization ── */}
      <style>{`
        @media print {
          body {
            background: #ffffff !important;
            color: #000000 !important;
          }
          .rec-header,
          .rec-header-actions,
          .rec-filter-card,
          .rec-btn,
          .nurse-status-badge,
          header,
          nav,
          aside {
            display: none !important;
          }
          .nurse-container {
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .nurse-card {
            box-shadow: none !important;
            border: 1px solid #cccccc !important;
            page-break-inside: avoid !important;
            margin-bottom: 1.5rem !important;
          }
        }
      `}</style>
    </div>
  );
}
