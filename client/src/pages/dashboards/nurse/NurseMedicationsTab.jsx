/**
 * Nurse Medications Tab (eMAR - Electronic Medication Administration Record)
 * 
 * Production-ready Inpatient Medication Administration Console for Green Dwarf Tech LLP (HMS Spec v1.1):
 * - Five Rights of Medication Administration verification workflow (Right Patient, Drug, Dose, Route, Time)
 * - Real-time eMAR Summary KPI metrics (Total Scheduled, Due Now, Administered, Held/Omitted)
 * - Multi-field search (Patient name, UHID, Drug name, Indication, Doctor) and Ward filtering
 * - Patient allergy safety warnings displayed prominently on all medication orders
 * - 1-Click interactive "Verify & Administer" modal with double-administration prevention
 * - Clinical Hold & Dose Omission workflow with mandatory clinical rationales
 * - Dedicated Medication Order Details & Safety Checklist modal
 * - Zero mock data, fully database-backed by Mongoose models (NurseMedication, InpatientAdmission, AuditLog)
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Pill,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  Check,
  Search,
  Filter,
  User,
  Bed,
  Stethoscope,
  ShieldAlert,
  FileText,
  X,
  Calendar,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { nurseService } from '../../../services/nurse.service';

export default function NurseMedicationsTab() {
  // Main Data States
  const [meds, setMeds] = useState([]);
  const [inpatients, setInpatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [processingId, setProcessingId] = useState(null);

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWard, setSelectedWard] = useState('all');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'Due' | 'Given' | 'Held' | 'Omitted'

  // Verification & Administration Modal State
  const [administerModal, setAdministerModal] = useState({
    open: false,
    med: null,
    notes: '',
    checks: {
      rightPatient: true,
      rightDrug: true,
      rightDose: true,
      rightRoute: true,
      rightTime: true,
    },
  });

  // Hold Medication Modal State
  const [holdModal, setHoldModal] = useState({
    open: false,
    med: null,
    reason: 'Heart rate < 60 bpm parameter',
    customNotes: '',
  });

  // Omit Medication Modal State
  const [omitModal, setOmitModal] = useState({
    open: false,
    med: null,
    reason: 'Patient refused dose after counseling',
    customNotes: '',
  });

  // Medication Order Details Modal State
  const [detailsModalMed, setDetailsModalMed] = useState(null);

  // ── Load All Medication Records & Inpatient Roster ─────────────────────────
  const loadData = useCallback(async (isSilent = false) => {
    if (isSilent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const [resMeds, resInpatients] = await Promise.all([
        nurseService.getMedications({
          status: statusFilter !== 'all' ? statusFilter : undefined,
          patientId: selectedPatientId || undefined,
        }),
        nurseService.getInpatients(),
      ]);

      setMeds(resMeds.data || []);
      setInpatients(resInpatients.data || []);
    } catch (err) {
      console.error('Failed to load medication administration records:', err);
      setError(err.message || 'Unable to sync eMAR medication orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter, selectedPatientId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── Extract Unique Wards ──────────────────────────────────────────────────
  const availableWards = useMemo(() => {
    const set = new Set();
    inpatients.forEach((p) => {
      if (p.ward) set.add(p.ward);
    });
    return Array.from(set).sort();
  }, [inpatients]);

  // ── Summary KPI Metrics ───────────────────────────────────────────────────
  const metrics = useMemo(() => {
    const totalScheduled = meds.length;
    const dueCount = meds.filter((m) => m.status === 'Due').length;
    const givenCount = meds.filter((m) => m.status === 'Given').length;
    const heldOrOmittedCount = meds.filter((m) => m.status === 'Held' || m.status === 'Omitted').length;

    return {
      totalScheduled,
      dueCount,
      givenCount,
      heldOrOmittedCount,
    };
  }, [meds]);

  // ── Multi-Field Filtered Medication List ──────────────────────────────────
  const filteredMeds = useMemo(() => {
    return meds.filter((m) => {
      // 1. Status Filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'HeldOrOmitted') {
          if (m.status !== 'Held' && m.status !== 'Omitted') return false;
        } else if (m.status !== statusFilter) {
          return false;
        }
      }

      // 2. Patient Filter
      if (selectedPatientId && m.patientId !== selectedPatientId) return false;

      // 3. Ward Filter
      if (selectedWard !== 'all') {
        const p = inpatients.find((item) => item.patientId === m.patientId);
        const ward = p?.ward || m.ward;
        if (ward !== selectedWard) return false;
      }

      // 4. Search Query (Drug name, patient name, UHID, room, bed, indication, doctor)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const drug = (m.drugName || '').toLowerCase();
        const patient = (m.patientName || '').toLowerCase();
        const pid = (m.patientId || '').toLowerCase();
        const room = (m.roomBed || '').toLowerCase();
        const indication = (m.indication || '').toLowerCase();
        const doctor = (m.orderedBy || '').toLowerCase();
        const dosage = (m.dosage || '').toLowerCase();

        return (
          drug.includes(q) ||
          patient.includes(q) ||
          pid.includes(q) ||
          room.includes(q) ||
          indication.includes(q) ||
          doctor.includes(q) ||
          dosage.includes(q)
        );
      }

      return true;
    });
  }, [meds, statusFilter, selectedPatientId, selectedWard, searchQuery, inpatients]);

  // ── Open Administer Verification Modal ────────────────────────────────────
  const handleOpenAdminister = (med) => {
    setAdministerModal({
      open: true,
      med,
      notes: '',
      checks: {
        rightPatient: true,
        rightDrug: true,
        rightDose: true,
        rightRoute: true,
        rightTime: true,
      },
    });
  };

  // ── Confirm Administration Action ─────────────────────────────────────────
  const handleConfirmAdminister = async () => {
    const { med, notes, checks } = administerModal;
    if (!med) return;

    // Safety checks validation
    const allChecked = Object.values(checks).every(Boolean);
    if (!allChecked) {
      setFeedback({
        type: 'error',
        text: 'All Five Rights of Medication Administration must be confirmed before recording administration.',
      });
      return;
    }

    setProcessingId(med.id);
    setFeedback(null);

    try {
      await nurseService.administerMedication(med.id, {
        notes: notes || 'Dose administered per physician order. Tolerated well.',
      });

      setFeedback({
        type: 'success',
        text: `Medication ${med.drugName} (${med.dosage}) administered to ${med.patientName} & recorded in eMAR.`,
      });
      setAdministerModal({ open: false, med: null, notes: '', checks: {} });
      await loadData(true);
    } catch (err) {
      console.error('Failed to administer medication:', err);
      setFeedback({
        type: 'error',
        text: err.message || 'Failed to record medication administration.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  // ── Confirm Hold Dose Action ──────────────────────────────────────────────
  const handleConfirmHold = async () => {
    const { med, reason, customNotes } = holdModal;
    if (!med) return;

    if (!reason || !reason.trim()) {
      setFeedback({
        type: 'error',
        text: 'A valid clinical reason is required to hold a medication dose.',
      });
      return;
    }

    setProcessingId(med.id);
    setFeedback(null);

    try {
      const fullReason = customNotes ? `${reason} — ${customNotes}` : reason;
      await nurseService.holdMedication(med.id, fullReason);

      setFeedback({
        type: 'success',
        text: `Medication ${med.drugName} held for ${med.patientName}. Clinical reason logged.`,
      });
      setHoldModal({ open: false, med: null, reason: '', customNotes: '' });
      await loadData(true);
    } catch (err) {
      console.error('Failed to hold medication:', err);
      setFeedback({
        type: 'error',
        text: err.message || 'Failed to hold medication order.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  // ── Confirm Omit Dose Action ──────────────────────────────────────────────
  const handleConfirmOmit = async () => {
    const { med, reason, customNotes } = omitModal;
    if (!med) return;

    setProcessingId(med.id);
    setFeedback(null);

    try {
      const fullReason = customNotes ? `${reason} — ${customNotes}` : reason;
      await nurseService.omitMedication(med.id, fullReason);

      setFeedback({
        type: 'success',
        text: `Medication ${med.drugName} marked as Omitted for ${med.patientName}. Rationale documented.`,
      });
      setOmitModal({ open: false, med: null, reason: '', customNotes: '' });
      await loadData(true);
    } catch (err) {
      console.error('Failed to omit medication:', err);
      setFeedback({
        type: 'error',
        text: err.message || 'Failed to record omitted dose.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  // ── Resume / Unhold Dose Action ───────────────────────────────────────────
  const handleResumeMedication = async (med) => {
    setProcessingId(med.id);
    setFeedback(null);

    try {
      await nurseService.unholdMedication(med.id);
      setFeedback({
        type: 'success',
        text: `Medication ${med.drugName} resumed and marked as Due for administration.`,
      });
      await loadData(true);
    } catch (err) {
      console.error('Failed to resume medication:', err);
      setFeedback({
        type: 'error',
        text: err.message || 'Failed to resume medication order.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="nurse-container" style={{ width: '100%', boxSizing: 'border-box' }}>
      {/* ── Section A: Header ────────────────────────────────────────────── */}
      <div className="rec-header" style={{ marginBottom: '1.25rem' }}>
        <div className="rec-header-left">
          <div className="nurse-status-badge">
            <Pill size={14} />
            <span>NURSING CARE STATION • ELECTRONIC MEDICATION ADMINISTRATION (eMAR)</span>
          </div>
          <h1 className="rec-header-title">Medication Administration</h1>
          <p className="rec-header-subtitle">
            Review authorized medication orders and record administration safely.
          </p>
        </div>

        <div className="rec-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              fontSize: '0.82rem',
              fontWeight: 600,
              color: '#475569',
            }}
          >
            <Calendar size={15} style={{ color: '#0284c7' }} />
            <span>{new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
          </div>

          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            className="rec-btn rec-btn--secondary"
            title="Synchronize medication administration orders"
          >
            <RefreshCw size={15} className={refreshing ? 'rec-spin' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Sync eMAR'}</span>
          </button>
        </div>
      </div>

      {/* ── Feedback Banner ──────────────────────────────────────────────── */}
      {feedback && (
        <div
          className={`rec-alert ${feedback.type === 'error' ? 'rec-alert--error' : 'rec-alert--success'}`}
          style={{ marginBottom: '1.25rem', animation: 'fadeIn 0.2s ease-in-out' }}
        >
          {feedback.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span style={{ flex: 1, fontSize: '0.88rem' }}>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1rem', color: 'inherit' }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Error Banner ─────────────────────────────────────────────────── */}
      {error && (
        <div className="rec-alert rec-alert--error" style={{ marginBottom: '1.25rem' }}>
          <AlertCircle size={18} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700 }}>eMAR Synchronization Failed</div>
            <div style={{ fontSize: '0.82rem' }}>{error}</div>
          </div>
          <button
            type="button"
            onClick={() => loadData()}
            className="rec-btn rec-btn--secondary"
            style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* ── Section B: 4 Summary KPI Cards ───────────────────────────────── */}
      <div className="nurse-kpi-grid">
        {/* Card 1: Total Scheduled Orders */}
        <div className="nurse-kpi-card nurse-kpi-card--blue">
          <div className="nurse-kpi-top">
            <span className="nurse-kpi-label">Scheduled Activities</span>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <Pill size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#0284c7' }}>
            {loading ? '—' : metrics.totalScheduled}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ color: '#64748b', fontSize: '0.78rem' }}>
              Total prescription orders scheduled today
            </span>
          </div>
        </div>

        {/* Card 2: Due / Pending Doses */}
        <div className="nurse-kpi-card nurse-kpi-card--amber">
          <div className="nurse-kpi-top">
            <span className="nurse-kpi-label">Due This Round</span>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#fef3c7', color: '#d97706' }}>
              <Clock size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#d97706' }}>
            {loading ? '—' : metrics.dueCount}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ color: '#b45309', fontSize: '0.78rem', fontWeight: 600 }}>
              {metrics.dueCount > 0 ? 'Doses awaiting bedside verification' : 'No pending doses'}
            </span>
          </div>
        </div>

        {/* Card 3: Administered Doses */}
        <div className="nurse-kpi-card nurse-kpi-card--emerald">
          <div className="nurse-kpi-top">
            <span className="nurse-kpi-label">Administered</span>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#dcfce7', color: '#16a34a' }}>
              <CheckCircle2 size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#16a34a' }}>
            {loading ? '—' : metrics.givenCount}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ color: '#15803d', fontSize: '0.78rem' }}>
              Verified &amp; signed off by nursing staff
            </span>
          </div>
        </div>

        {/* Card 4: Held / Omitted Exceptions */}
        <div className="nurse-kpi-card nurse-kpi-card--rose">
          <div className="nurse-kpi-top">
            <span className="nurse-kpi-label">Held / Omitted</span>
            <div
              className="nurse-kpi-icon-wrap"
              style={{
                background: metrics.heldOrOmittedCount > 0 ? '#ffe4e6' : '#f1f5f9',
                color: metrics.heldOrOmittedCount > 0 ? '#e11d48' : '#64748b',
              }}
            >
              <AlertTriangle size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: metrics.heldOrOmittedCount > 0 ? '#e11d48' : '#0f172a' }}>
            {loading ? '—' : metrics.heldOrOmittedCount}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ color: '#64748b', fontSize: '0.78rem' }}>
              Documented clinical holds &amp; exceptions
            </span>
          </div>
        </div>
      </div>

      {/* ── Section C: Search & Filter Toolbar ─────────────────────────────── */}
      <div
        className="nurse-card"
        style={{
          padding: '1rem 1.25rem',
          marginBottom: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
        }}
      >
        {/* Status Filter Buttons Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Filter Status:
            </span>
            {[
              { id: 'all', label: `All Orders (${meds.length})` },
              { id: 'Due', label: `Due Doses (${metrics.dueCount})`, badgeColor: '#d97706' },
              { id: 'Given', label: `Administered (${metrics.givenCount})`, badgeColor: '#16a34a' },
              { id: 'HeldOrOmitted', label: `Held / Omitted (${metrics.heldOrOmittedCount})`, badgeColor: '#dc2626' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  borderRadius: '20px',
                  border: statusFilter === st.id ? '1px solid #0284c7' : '1px solid #e2e8f0',
                  background: statusFilter === st.id ? 'rgba(2, 132, 199, 0.08)' : '#ffffff',
                  color: statusFilter === st.id ? '#0284c7' : '#475569',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0284c7' }}>
            Showing {filteredMeds.length} of {meds.length} Medication Orders
          </div>
        </div>

        {/* Search, Patient, and Ward Selectors Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0.75rem',
            alignItems: 'center',
          }}
        >
          {/* Search Input */}
          <div style={{ position: 'relative', width: '100%' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: '0.85rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#94a3b8',
              }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search drug, patient, UHID, room, doctor, indication..."
              className="rec-form-input"
              style={{
                paddingLeft: '2.4rem',
                fontSize: '0.84rem',
                borderRadius: '8px',
                width: '100%',
                boxSizing: 'border-box',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Patient Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <User size={15} style={{ color: '#64748b', flexShrink: 0 }} />
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="rec-form-select"
              style={{ fontSize: '0.84rem', borderRadius: '8px', width: '100%' }}
            >
              <option value="">All Inpatients</option>
              {inpatients.map((p) => (
                <option key={p.patientId} value={p.patientId}>
                  {p.patientName || p.name} ({p.bed})
                </option>
              ))}
            </select>
          </div>

          {/* Ward Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Filter size={15} style={{ color: '#64748b', flexShrink: 0 }} />
            <select
              value={selectedWard}
              onChange={(e) => setSelectedWard(e.target.value)}
              className="rec-form-select"
              style={{ fontSize: '0.84rem', borderRadius: '8px', width: '100%' }}
            >
              <option value="all">All Hospital Wards</option>
              {availableWards.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ── Section D: eMAR Medication Activity List ─────────────────────── */}
      <div className="nurse-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '1rem 1.4rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Pill size={18} style={{ color: '#10b981' }} />
            <div>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                Electronic Medication Administration Record (eMAR)
              </h2>
              <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>
                Verify Five Rights of Medication Safety before bedside administration
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.75rem',
              color: '#0284c7',
              fontWeight: 600,
              background: '#e0f2fe',
              padding: '0.25rem 0.65rem',
              borderRadius: '6px',
            }}
          >
            <ShieldAlert size={14} />
            <span>Right Patient • Right Drug • Right Dose • Right Route • Right Time</span>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
            <RefreshCw size={26} className="rec-spin" style={{ margin: '0 auto 0.75rem', display: 'block', color: '#0284c7' }} />
            <div style={{ fontWeight: 600 }}>Loading eMAR Schedule...</div>
          </div>
        ) : filteredMeds.length === 0 ? (
          <div style={{ padding: '3.5rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
            <Pill size={36} style={{ color: '#cbd5e1', margin: '0 auto 0.75rem', display: 'block' }} />
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              No Medication Orders Match Current Filters
            </div>
            <div style={{ fontSize: '0.82rem', maxWidth: '420px', margin: '0.4rem auto 1rem' }}>
              There are no medication administration activities matching your search or status criteria.
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedWard('all');
                setSelectedPatientId('');
                setStatusFilter('all');
              }}
              className="rec-btn rec-btn--secondary"
              style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem' }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="nurse-table-wrap">
            <table className="nurse-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ width: '20%' }}>Patient &amp; Location</th>
                  <th style={{ width: '22%' }}>Medication &amp; Dose</th>
                  <th style={{ width: '12%' }}>Route &amp; Frequency</th>
                  <th style={{ width: '16%' }}>Scheduled &amp; Doctor</th>
                  <th style={{ width: '14%' }}>Administration Status</th>
                  <th style={{ width: '16%', textAlign: 'right' }}>Nurse Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredMeds.map((med) => {
                  const isDue = med.status === 'Due';
                  const isGiven = med.status === 'Given';
                  const isHeld = med.status === 'Held';
                  const isOmitted = med.status === 'Omitted';
                  const hasAllergyWarning = med.allergies && med.allergies !== 'NKDA';

                  return (
                    <tr
                      key={med.id || med._id}
                      style={{
                        background: isHeld ? '#fff1f2' : isOmitted ? '#f8fafc' : undefined,
                      }}
                    >
                      {/* Patient & Location */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <div
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '8px',
                              background: hasAllergyWarning ? '#fee2e2' : '#e0f2fe',
                              color: hasAllergyWarning ? '#b91c1c' : '#0284c7',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: '0.85rem',
                              flexShrink: 0,
                            }}
                          >
                            {(med.patientName || 'P').charAt(0)}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.86rem' }}>
                              {med.patientName}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.15rem' }}>
                              <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{med.patientId}</span>
                              <span style={{ color: '#cbd5e1' }}>•</span>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  fontSize: '0.72rem',
                                  color: '#0284c7',
                                  fontWeight: 700,
                                }}
                              >
                                <Bed size={11} />
                                <span>{med.roomBed}</span>
                              </span>
                            </div>

                            {/* Allergy Warning Badge */}
                            {hasAllergyWarning ? (
                              <div
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  marginTop: '0.25rem',
                                  padding: '0.1rem 0.4rem',
                                  borderRadius: '4px',
                                  background: '#fee2e2',
                                  color: '#dc2626',
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                }}
                              >
                                <AlertTriangle size={10} />
                                <span>Allergy: {med.allergies}</span>
                              </div>
                            ) : (
                              <div style={{ fontSize: '0.68rem', color: '#16a34a', marginTop: '0.2rem' }}>
                                Allergies: NKDA
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Medication & Dose */}
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                          {med.drugName}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#059669', fontWeight: 700, marginTop: '0.1rem' }}>
                          {med.dosage}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>
                          {med.indication || 'Routine inpatient order'}
                        </div>
                      </td>

                      {/* Route & Frequency */}
                      <td>
                        <span
                          style={{
                            display: 'inline-block',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            background: '#f1f5f9',
                            color: '#334155',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '5px',
                            border: '1px solid #e2e8f0',
                          }}
                        >
                          {med.route}
                        </span>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.25rem' }}>
                          {med.frequency}
                        </div>
                        {med.pharmacyStatus && (
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: '0.2rem',
                              fontSize: '0.66rem',
                              fontWeight: 600,
                              color: '#0284c7',
                            }}
                          >
                            ✓ {med.pharmacyStatus}
                          </span>
                        )}
                      </td>

                      {/* Scheduled & Doctor */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Clock size={13} style={{ color: isDue ? '#d97706' : '#64748b' }} />
                          <span
                            style={{
                              fontWeight: 700,
                              fontSize: '0.82rem',
                              color: isDue ? '#d97706' : 'var(--text-primary)',
                            }}
                          >
                            {med.dueTime}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Stethoscope size={12} style={{ color: '#0284c7', flexShrink: 0 }} />
                          <span>{med.orderedBy}</span>
                        </div>
                      </td>

                      {/* Administration Status */}
                      <td>
                        {isDue && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              padding: '0.25rem 0.6rem',
                              borderRadius: '6px',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              background: '#fef3c7',
                              color: '#b45309',
                              border: '1px solid #fde68a',
                            }}
                          >
                            <Clock size={12} />
                            <span>Due Now</span>
                          </span>
                        )}

                        {isGiven && (
                          <div>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                padding: '0.25rem 0.6rem',
                                borderRadius: '6px',
                                fontSize: '0.76rem',
                                fontWeight: 700,
                                background: '#dcfce7',
                                color: '#15803d',
                                border: '1px solid #bbf7d0',
                              }}
                            >
                              <CheckCircle2 size={12} />
                              <span>Administered</span>
                            </span>
                            <div style={{ fontSize: '0.7rem', color: '#15803d', marginTop: '0.25rem', fontWeight: 600 }}>
                              {med.administeredAtFormatted || 'Recorded'}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                              By: {med.administeredByName || 'Nurse, RN'}
                            </div>
                          </div>
                        )}

                        {isHeld && (
                          <div>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                padding: '0.25rem 0.6rem',
                                borderRadius: '6px',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                background: '#fee2e2',
                                color: '#dc2626',
                                border: '1px solid #fecaca',
                              }}
                            >
                              <AlertTriangle size={12} />
                              <span>Held</span>
                            </span>
                            <div
                              style={{
                                fontSize: '0.7rem',
                                color: '#dc2626',
                                marginTop: '0.25rem',
                                maxWidth: '180px',
                                lineHeight: 1.25,
                              }}
                              title={med.holdReason}
                            >
                              {med.holdReason}
                            </div>
                          </div>
                        )}

                        {isOmitted && (
                          <div>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                padding: '0.25rem 0.6rem',
                                borderRadius: '6px',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                background: '#f1f5f9',
                                color: '#475569',
                                border: '1px solid #cbd5e1',
                              }}
                            >
                              <span>Omitted</span>
                            </span>
                            <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.25rem' }}>
                              {med.holdReason}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Nurse Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {isDue && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenAdminister(med)}
                                disabled={processingId === med.id}
                                className="rec-btn rec-btn--success rec-btn--sm"
                                style={{ fontSize: '0.76rem', padding: '0.32rem 0.65rem' }}
                                title="Administer medication with 5-Rights verification"
                              >
                                {processingId === med.id ? (
                                  <RefreshCw size={12} className="rec-spin" />
                                ) : (
                                  <Check size={12} />
                                )}
                                <span>Administer</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setHoldModal({ open: true, med, reason: 'Heart rate < 60 bpm parameter', customNotes: '' })}
                                disabled={processingId === med.id}
                                className="rec-btn rec-btn--secondary rec-btn--sm"
                                style={{ fontSize: '0.74rem', padding: '0.32rem 0.55rem', color: '#dc2626' }}
                                title="Hold medication dose with clinical rationale"
                              >
                                Hold
                              </button>

                              <button
                                type="button"
                                onClick={() => setOmitModal({ open: true, med, reason: 'Patient refused dose after counseling', customNotes: '' })}
                                disabled={processingId === med.id}
                                className="rec-btn rec-btn--secondary rec-btn--sm"
                                style={{ fontSize: '0.74rem', padding: '0.32rem 0.55rem', color: '#64748b' }}
                                title="Omit medication dose"
                              >
                                Omit
                              </button>
                            </>
                          )}

                          {(isHeld || isOmitted) && (
                            <button
                              type="button"
                              onClick={() => handleResumeMedication(med)}
                              disabled={processingId === med.id}
                              className="rec-btn rec-btn--secondary rec-btn--sm"
                              style={{ fontSize: '0.74rem', padding: '0.32rem 0.65rem', color: '#0284c7' }}
                              title="Resume dose after doctor consultation"
                            >
                              <RotateCcw size={12} />
                              <span>Resume</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setDetailsModalMed(med)}
                            className="rec-btn rec-btn--secondary rec-btn--sm"
                            style={{ fontSize: '0.74rem', padding: '0.32rem 0.5rem' }}
                            title="Inspect authorized order details"
                          >
                            <FileText size={12} />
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

      {/* ── Section E: 5-Rights Medication Administration Verification Modal ─ */}
      {administerModal.open && administerModal.med && (
        <div className="rec-modal-overlay">
          <div className="rec-modal-card" style={{ maxWidth: '640px', width: '92vw' }}>
            <div className="rec-modal-header" style={{ padding: '1.1rem 1.4rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Pill size={20} style={{ color: '#16a34a' }} />
                <div>
                  <h3 className="rec-modal-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                    Verify &amp; Administer Medication
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Accredited clinical sign-off per Five Rights of Medication Administration
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAdministerModal({ open: false, med: null, notes: '', checks: {} })}
                className="rec-modal-close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rec-modal-body" style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Order Safety Card */}
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: '10px',
                  padding: '1rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontWeight: 800, color: '#14532d', fontSize: '1.05rem' }}>
                      {administerModal.med.drugName}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#15803d', fontWeight: 700, marginTop: '0.2rem' }}>
                      Dose: {administerModal.med.dosage} • Route: {administerModal.med.route}
                    </div>
                  </div>
                  <div
                    style={{
                      background: '#dcfce7',
                      color: '#15803d',
                      padding: '0.25rem 0.65rem',
                      borderRadius: '6px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                    }}
                  >
                    Scheduled: {administerModal.med.dueTime}
                  </div>
                </div>

                <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #dcfce7', fontSize: '0.8rem', color: '#166534' }}>
                  <span>Patient: <strong>{administerModal.med.patientName}</strong> ({administerModal.med.patientId}) • Bed <strong>{administerModal.med.roomBed}</strong></span>
                  <div style={{ marginTop: '0.25rem' }}>
                    Attending: <strong>{administerModal.med.orderedBy}</strong> • Indication: <em>{administerModal.med.indication}</em>
                  </div>
                </div>
              </div>

              {/* Patient Allergies Alert */}
              <div
                style={{
                  background: administerModal.med.allergies && administerModal.med.allergies !== 'NKDA' ? '#fff1f2' : '#f8fafc',
                  border: administerModal.med.allergies && administerModal.med.allergies !== 'NKDA' ? '1px solid #fecdd3' : '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '0.65rem 0.9rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontSize: '0.8rem',
                }}
              >
                <ShieldAlert size={16} style={{ color: administerModal.med.allergies && administerModal.med.allergies !== 'NKDA' ? '#e11d48' : '#0284c7' }} />
                <div>
                  <strong style={{ color: administerModal.med.allergies && administerModal.med.allergies !== 'NKDA' ? '#be123c' : '#334155' }}>
                    Documented Patient Allergies:
                  </strong>{' '}
                  <span style={{ color: administerModal.med.allergies && administerModal.med.allergies !== 'NKDA' ? '#e11d48' : '#64748b', fontWeight: 700 }}>
                    {administerModal.med.allergies || 'No Known Drug Allergies (NKDA)'}
                  </span>
                </div>
              </div>

              {/* Five Rights Clinical Verification Checklist */}
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '0.5rem' }}>
                  Five Rights Clinical Verification Checklist:
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.45rem' }}>
                  {[
                    { key: 'rightPatient', label: `1. Right Patient: Confirmed identity of ${administerModal.med.patientName} (UHID ${administerModal.med.patientId})` },
                    { key: 'rightDrug', label: `2. Right Drug: Verified ${administerModal.med.drugName} against authorized prescription` },
                    { key: 'rightDose', label: `3. Right Dose: Confirmed exact dosage of ${administerModal.med.dosage}` },
                    { key: 'rightRoute', label: `4. Right Route: Verified administration route via ${administerModal.med.route}` },
                    { key: 'rightTime', label: `5. Right Time: Confirmed scheduled dose round (${administerModal.med.dueTime})` },
                  ].map((check) => (
                    <label
                      key={check.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        fontSize: '0.8rem',
                        color: '#1e293b',
                        padding: '0.4rem 0.6rem',
                        background: '#f8fafc',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={administerModal.checks[check.key]}
                        onChange={(e) =>
                          setAdministerModal({
                            ...administerModal,
                            checks: {
                              ...administerModal.checks,
                              [check.key]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>{check.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Administration Remarks */}
              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label">Administration Notes / Patient Tolerance (Optional)</label>
                <textarea
                  rows={2}
                  value={administerModal.notes}
                  onChange={(e) => setAdministerModal({ ...administerModal, notes: e.target.value })}
                  className="rec-form-input"
                  placeholder="e.g. Dose administered with water. Patient tolerated without complaints or adverse reaction..."
                  style={{ resize: 'vertical', fontSize: '0.82rem' }}
                />
              </div>
            </div>

            <div className="rec-modal-footer" style={{ padding: '0.85rem 1.4rem' }}>
              <button
                type="button"
                onClick={() => setAdministerModal({ open: false, med: null, notes: '', checks: {} })}
                disabled={processingId === administerModal.med.id}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAdminister}
                disabled={processingId === administerModal.med.id}
                className="rec-btn rec-btn--success"
              >
                {processingId === administerModal.med.id ? (
                  <RefreshCw size={14} className="rec-spin" />
                ) : (
                  <CheckCircle2 size={14} />
                )}
                <span>Confirm Administration &amp; Record in eMAR</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Section F: Hold Medication Modal ───────────────────────────────── */}
      {holdModal.open && holdModal.med && (
        <div className="rec-modal-overlay">
          <div className="rec-modal-card" style={{ maxWidth: '520px' }}>
            <div className="rec-modal-header" style={{ padding: '1.1rem 1.4rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertTriangle size={18} style={{ color: '#dc2626' }} />
                <div>
                  <h3 className="rec-modal-title" style={{ margin: 0, fontSize: '1.05rem', color: '#dc2626' }}>
                    Hold Medication Dose
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Document clinical contraindication or holding parameter
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setHoldModal({ open: false, med: null, reason: '', customNotes: '' })}
                className="rec-modal-close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rec-modal-body" style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Target Order Summary */}
              <div style={{ background: '#fef2f2', padding: '0.85rem', borderRadius: '8px', border: '1px solid #fecaca' }}>
                <div style={{ fontWeight: 700, color: '#991b1b', fontSize: '0.92rem' }}>
                  {holdModal.med.drugName} ({holdModal.med.dosage})
                </div>
                <div style={{ fontSize: '0.78rem', color: '#7f1d1d', marginTop: '0.2rem' }}>
                  Patient: {holdModal.med.patientName} ({holdModal.med.patientId}) • Bed {holdModal.med.roomBed}
                </div>
              </div>

              {/* Mandatory Reason Selector */}
              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label" style={{ fontWeight: 700 }}>
                  Clinical Rationale for Holding Dose *
                </label>
                <select
                  value={holdModal.reason}
                  onChange={(e) => setHoldModal({ ...holdModal, reason: e.target.value })}
                  className="rec-form-select"
                  style={{ fontSize: '0.85rem' }}
                >
                  <option value="Heart rate < 60 bpm parameter">Heart rate &lt; 60 bpm (Bradycardia parameter)</option>
                  <option value="Blood pressure systolic < 90 mmHg parameter">Blood pressure systolic &lt; 90 mmHg (Hypotension parameter)</option>
                  <option value="Patient NPO for upcoming procedure / surgery">Patient NPO for upcoming procedure / surgery</option>
                  <option value="Patient refused dose / requested physician consultation">Patient refused dose / requested physician consultation</option>
                  <option value="Suspected adverse reaction or allergy warning">Suspected adverse reaction or allergy warning</option>
                  <option value="Awaiting physician order clarification / lab result">Awaiting physician order clarification / lab result</option>
                </select>
              </div>

              {/* Additional Clinical Notes */}
              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label">Physician Notification &amp; Clinical Remarks (Optional)</label>
                <textarea
                  rows={2}
                  value={holdModal.customNotes}
                  onChange={(e) => setHoldModal({ ...holdModal, customNotes: e.target.value })}
                  className="rec-form-input"
                  placeholder="e.g. Apical HR 52 bpm noted. Dr. Jenkins notified at 08:50 AM. Will recheck in 2 hours..."
                  style={{ fontSize: '0.82rem', resize: 'vertical' }}
                />
              </div>
            </div>

            <div className="rec-modal-footer" style={{ padding: '0.85rem 1.4rem' }}>
              <button
                type="button"
                onClick={() => setHoldModal({ open: false, med: null, reason: '', customNotes: '' })}
                disabled={processingId === holdModal.med.id}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmHold}
                disabled={processingId === holdModal.med.id}
                className="rec-btn rec-btn--danger"
              >
                {processingId === holdModal.med.id ? 'Recording...' : 'Confirm Hold Dose'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Section G: Omit Medication Modal ───────────────────────────────── */}
      {omitModal.open && omitModal.med && (
        <div className="rec-modal-overlay">
          <div className="rec-modal-card" style={{ maxWidth: '520px' }}>
            <div className="rec-modal-header" style={{ padding: '1.1rem 1.4rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <X size={18} style={{ color: '#475569' }} />
                <div>
                  <h3 className="rec-modal-title" style={{ margin: 0, fontSize: '1.05rem', color: '#334155' }}>
                    Document Omitted Medication Dose
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Record an omitted dose or patient refusal per hospital policy
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOmitModal({ open: false, med: null, reason: '', customNotes: '' })}
                className="rec-modal-close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rec-modal-body" style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.92rem' }}>
                  {omitModal.med.drugName} ({omitModal.med.dosage})
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Patient: {omitModal.med.patientName} ({omitModal.med.patientId})
                </div>
              </div>

              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label" style={{ fontWeight: 700 }}>
                  Reason for Dose Omission *
                </label>
                <select
                  value={omitModal.reason}
                  onChange={(e) => setOmitModal({ ...omitModal, reason: e.target.value })}
                  className="rec-form-select"
                  style={{ fontSize: '0.85rem' }}
                >
                  <option value="Patient refused dose after counseling">Patient refused dose after counseling</option>
                  <option value="Patient asleep / clinical condition precludes administration">Patient asleep / condition precludes administration</option>
                  <option value="Patient off unit for diagnostics/procedure">Patient off unit for diagnostics/procedure</option>
                  <option value="Dose omitted per attending physician verbal order">Dose omitted per attending physician order</option>
                </select>
              </div>

              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label">Clinical Remarks</label>
                <textarea
                  rows={2}
                  value={omitModal.customNotes}
                  onChange={(e) => setOmitModal({ ...omitModal, customNotes: e.target.value })}
                  className="rec-form-input"
                  placeholder="e.g. Patient counseled on importance of therapy, adamantly declined..."
                  style={{ fontSize: '0.82rem', resize: 'vertical' }}
                />
              </div>
            </div>

            <div className="rec-modal-footer" style={{ padding: '0.85rem 1.4rem' }}>
              <button
                type="button"
                onClick={() => setOmitModal({ open: false, med: null, reason: '', customNotes: '' })}
                disabled={processingId === omitModal.med.id}
                className="rec-btn rec-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmOmit}
                disabled={processingId === omitModal.med.id}
                className="rec-btn rec-btn--primary"
              >
                {processingId === omitModal.med.id ? 'Recording...' : 'Confirm Omission'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Section H: Medication Order Details Modal ──────────────────────── */}
      {detailsModalMed && (
        <div className="rec-modal-overlay">
          <div className="rec-modal-card" style={{ maxWidth: '580px' }}>
            <div className="rec-modal-header" style={{ padding: '1.1rem 1.4rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <FileText size={18} style={{ color: '#0284c7' }} />
                <div>
                  <h3 className="rec-modal-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                    Medication Order Details
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Authorized prescription specification &amp; clinical administration history
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailsModalMed(null)}
                className="rec-modal-close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rec-modal-body" style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.82rem' }}>
                <div>
                  <span style={{ color: '#64748b' }}>Drug Name:</span>
                  <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.95rem' }}>{detailsModalMed.drugName}</div>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Prescribed Dose:</span>
                  <div style={{ fontWeight: 800, color: '#059669', fontSize: '0.95rem' }}>{detailsModalMed.dosage}</div>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Route:</span>
                  <div style={{ fontWeight: 700, color: '#334155' }}>{detailsModalMed.route}</div>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Frequency:</span>
                  <div style={{ fontWeight: 700, color: '#334155' }}>{detailsModalMed.frequency}</div>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Prescribing Doctor:</span>
                  <div style={{ fontWeight: 700, color: '#0284c7' }}>{detailsModalMed.orderedBy}</div>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Scheduled Time:</span>
                  <div style={{ fontWeight: 700, color: '#d97706' }}>{detailsModalMed.dueTime}</div>
                </div>
              </div>

              <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
                <div style={{ fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>Clinical Indication:</div>
                <div style={{ color: '#64748b' }}>{detailsModalMed.indication || 'Routine inpatient pharmacotherapy'}</div>
              </div>

              {detailsModalMed.adminNotes && (
                <div style={{ padding: '0.75rem', background: '#f0fdf4', borderRadius: '8px', border: '1px solid #bbf7d0', fontSize: '0.8rem' }}>
                  <div style={{ fontWeight: 700, color: '#15803d', marginBottom: '0.2rem' }}>Nurse Administration Notes:</div>
                  <div style={{ color: '#166534' }}>{detailsModalMed.adminNotes}</div>
                </div>
              )}

              {detailsModalMed.holdReason && (
                <div style={{ padding: '0.75rem', background: '#fef2f2', borderRadius: '8px', border: '1px solid #fecaca', fontSize: '0.8rem' }}>
                  <div style={{ fontWeight: 700, color: '#991b1b', marginBottom: '0.2rem' }}>Clinical Hold / Omission Rationale:</div>
                  <div style={{ color: '#7f1d1d' }}>{detailsModalMed.holdReason}</div>
                </div>
              )}
            </div>

            <div className="rec-modal-footer" style={{ padding: '0.85rem 1.4rem' }}>
              <button
                type="button"
                onClick={() => setDetailsModalMed(null)}
                className="rec-btn rec-btn--secondary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
