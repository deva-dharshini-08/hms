/**
 * Doctor Clinical Workspace — Follow-ups Tab
 *
 * Full production-grade follow-up workspace for attending physicians.
 * Features:
 * - Real summary KPI cards derived from backend queries (mutually exclusive counts)
 * - Timeline-based filtering (Due Today, Upcoming, Overdue, Completed, Missed)
 * - Overdue patient review alert banner with 1-click filtering
 * - Server-side filterable, searchable, and sortable follow-up list
 * - Schedule new follow-up modal with patient search, slot validation, and notification dispatch
 * - Reschedule modal with slot conflict prevention and reason auditing
 * - Cancel modal with reason auditing
 * - Direct status transitions (Mark Completed, Mark No Show)
 * - On-demand patient reminder and overdue notification dispatch
 * - Deep integration with Patient Medical Record modal (onOpenPatientRecord)
 * - Strict doctor data isolation with zero mock data.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  History,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  RefreshCw,
  Plus,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  Filter,
  CalendarClock,
  RotateCcw,
  Bell,
  Send,
  User,
  FileText,
  AlertCircle,
  Ban,
  Video,
  Home,
} from 'lucide-react';
import { doctorService } from '../../../services/doctor.service';

// ── Helpers & Formatting ──────────────────────────────────────────

const fmtDate = (d) => {
  if (!d) return '—';
  const parsed = new Date(d);
  if (isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const getRelativeDueBadge = (followUpDate, status) => {
  if (status === 'Completed') {
    return { text: 'Completed', bg: 'rgba(5,150,105,0.1)', color: '#059669' };
  }
  if (status === 'Cancelled') {
    return { text: 'Cancelled', bg: 'rgba(100,116,139,0.1)', color: '#64748b' };
  }
  if (status === 'No Show') {
    return { text: 'Missed', bg: 'rgba(220,38,38,0.1)', color: '#dc2626' };
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const target = new Date(followUpDate);

  if (target >= todayStart && target <= todayEnd) {
    return { text: 'Due Today', bg: 'rgba(245,158,11,0.12)', color: '#b45309', bold: true };
  }

  const diffDays = Math.round((target - todayStart) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    const daysAgo = Math.abs(diffDays);
    return {
      text: `${daysAgo} day${daysAgo !== 1 ? 's' : ''} overdue`,
      bg: 'rgba(220,38,38,0.12)',
      color: '#dc2626',
      bold: true,
    };
  }

  if (diffDays === 1) {
    return { text: 'Tomorrow', bg: 'rgba(99,102,241,0.1)', color: '#6366f1' };
  }
  return {
    text: `In ${diffDays} days`,
    bg: 'rgba(8,145,178,0.08)',
    color: '#0891b2',
  };
};

function StatusBadge({ status }) {
  const styles = {
    Confirmed: { bg: 'rgba(5,150,105,0.1)', color: '#059669', border: 'rgba(5,150,105,0.25)' },
    Scheduled: { bg: 'rgba(8,145,178,0.1)', color: '#0891b2', border: 'rgba(8,145,178,0.25)' },
    'In-Progress': { bg: 'rgba(99,102,241,0.1)', color: '#6366f1', border: 'rgba(99,102,241,0.25)' },
    Waiting: { bg: 'rgba(245,158,11,0.1)', color: '#d97706', border: 'rgba(245,158,11,0.25)' },
    Completed: { bg: 'rgba(16,185,129,0.12)', color: '#047857', border: 'rgba(16,185,129,0.3)' },
    Rescheduled: { bg: 'rgba(124,58,237,0.1)', color: '#7c3aed', border: 'rgba(124,58,237,0.25)' },
    'No Show': { bg: 'rgba(220,38,38,0.1)', color: '#dc2626', border: 'rgba(220,38,38,0.25)' },
    Cancelled: { bg: 'rgba(100,116,139,0.1)', color: '#64748b', border: 'rgba(100,116,139,0.25)' },
    Pending: { bg: 'rgba(245,158,11,0.1)', color: '#d97706', border: 'rgba(245,158,11,0.25)' },
  };

  const s = styles[status] || { bg: 'rgba(100,116,139,0.1)', color: '#64748b', border: 'transparent' };

  return (
    <span
      style={{
        display: 'inline-block',
        padding: '0.15rem 0.55rem',
        borderRadius: 20,
        fontSize: '0.72rem',
        fontWeight: 600,
        background: s.bg,
        color: s.color,
        border: `1px solid ${s.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      {status === 'No Show' ? 'Missed' : status}
    </span>
  );
}

function PriorityBadge({ priority }) {
  if (priority === 'High' || priority === 'Urgent') {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.2rem',
          padding: '0.12rem 0.45rem',
          borderRadius: 12,
          fontSize: '0.68rem',
          fontWeight: 700,
          background: 'rgba(220,38,38,0.1)',
          color: '#dc2626',
        }}
      >
        <AlertTriangle size={11} /> {priority}
      </span>
    );
  }
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '0.12rem 0.45rem',
        borderRadius: 12,
        fontSize: '0.68rem',
        fontWeight: 500,
        color: 'var(--text-secondary)',
      }}
    >
      Normal
    </span>
  );
}

function TypeBadge({ type }) {
  const icon = type === 'Teleconsultation' ? <Video size={11} /> : type === 'Home Visit' ? <Home size={11} /> : <User size={11} />;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.25rem',
        fontSize: '0.72rem',
        color: 'var(--text-secondary)',
        fontWeight: 500,
      }}
    >
      {icon} {type || 'In-Person'}
    </span>
  );
}

function SummaryCard({ label, value, icon: Icon, iconBg, iconColor, highlight, onClick, active }) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      style={{
        background: active ? 'rgba(8,145,178,0.06)' : 'var(--bg-card, #ffffff)',
        border: active ? '2px solid #0891b2' : highlight ? '1px solid rgba(220,38,38,0.35)' : '1px solid var(--border-color)',
        borderRadius: 10,
        padding: '0.85rem 1rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.85rem',
        cursor: onClick ? 'pointer' : 'default',
        boxShadow: 'var(--shadow-sm)',
        transition: 'all 0.15s ease',
      }}
    >
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: 8,
          background: iconBg,
          color: iconColor,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Icon size={18} />
      </div>
      <div>
        <div
          style={{
            fontSize: '1.35rem',
            fontWeight: 700,
            color: highlight ? '#dc2626' : 'var(--text-primary)',
            lineHeight: 1.1,
          }}
        >
          {value ?? '—'}
        </div>
        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
          {label}
        </div>
      </div>
    </div>
  );
}

function ModalOverlay({ onClose, title, icon, children, maxWidth = '560px' }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.5)',
        backdropFilter: 'blur(3px)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--bg-card, #ffffff)',
          border: '1px solid var(--border-color)',
          borderRadius: 12,
          width: '100%',
          maxWidth,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-xl, 0 20px 25px -5px rgba(0,0,0,0.1))',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {icon}
            <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>{title}</h3>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
              padding: '0.2rem',
            }}
          >
            <X size={18} />
          </button>
        </div>
        <div style={{ padding: '1.25rem', overflowY: 'auto', flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}

function ErrorBanner({ msg }) {
  return (
    <div
      style={{
        background: 'rgba(220,38,38,0.08)',
        border: '1px solid rgba(220,38,38,0.25)',
        borderRadius: 8,
        padding: '0.65rem 0.9rem',
        color: '#dc2626',
        fontSize: '0.82rem',
        display: 'flex',
        gap: '0.4rem',
        alignItems: 'center',
      }}
    >
      <AlertCircle size={15} /> {msg}
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div>
      <div style={{ color: 'var(--text-secondary)', fontSize: '0.7rem', marginBottom: '0.1rem' }}>
        {label}
      </div>
      <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{value || '—'}</div>
    </div>
  );
}

// ── Modals: Create Follow-up ──────────────────────────────────────

function CreateFollowUpModal({ onClose, onCreated }) {
  const [patients, setPatients] = useState([]);
  const [loadingPatients, setLoadingPatients] = useState(false);
  const [patientSearch, setPatientSearch] = useState('');

  const [form, setForm] = useState(() => ({
    patientId: '',
    followUpDate: new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10), // 1 week out default
    followUpTime: '10:00 AM',
    followUpType: 'In-Person',
    priority: 'Normal',
    reason: '',
    notes: '',
    sendNotification: true,
  }));

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Fetch doctors patients
  useEffect(() => {
    let cancelled = false;
    async function loadPatients() {
      setLoadingPatients(true);
      try {
        const res = await doctorService.getPatients({ limit: 100 });
        if (!cancelled) {
          const list = res.data?.data?.patients || res.data?.patients || [];
          setPatients(list);
          if (list.length > 0) {
            setForm((prev) => (prev.patientId ? prev : { ...prev, patientId: list[0].id || list[0].patientMongoId }));
          }
        }
      } catch {
        /* non-blocking */
      } finally {
        if (!cancelled) setLoadingPatients(false);
      }
    }
    loadPatients();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients;
    const q = patientSearch.trim().toLowerCase();
    return patients.filter((p) => {
      const name = p.name || `${p.firstName || ''} ${p.lastName || ''}`;
      return name.toLowerCase().includes(q) || (p.patientId || '').toLowerCase().includes(q);
    });
  }, [patients, patientSearch]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.patientId) {
      setError('Please select a patient.');
      return;
    }
    if (!form.followUpDate) {
      setError('Please select a follow-up date.');
      return;
    }
    if (!form.reason.trim()) {
      setError('Please provide a clinical reason for the follow-up.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await doctorService.createFollowUp({
        patientId: form.patientId,
        followUpDate: form.followUpDate,
        followUpTime: form.followUpTime,
        followUpType: form.followUpType,
        priority: form.priority,
        reason: form.reason.trim(),
        notes: form.notes.trim(),
        sendNotification: form.sendNotification,
      });
      onCreated();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to schedule follow-up.');
      setSubmitting(false);
    }
  };

  return (
    <ModalOverlay
      onClose={onClose}
      title="Schedule Patient Follow-up"
      icon={<History size={18} style={{ color: '#0891b2' }} />}
      maxWidth="580px"
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        {error && <ErrorBanner msg={error} />}

        {/* Patient Selection */}
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            Select Patient <span style={{ color: '#dc2626' }}>*</span>
          </label>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.35rem' }}>
            <input
              type="text"
              placeholder="Search patient name or ID..."
              className="form-input"
              value={patientSearch}
              onChange={(e) => setPatientSearch(e.target.value)}
              style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}
            />
          </div>
          <select
            className="form-input"
            value={form.patientId}
            onChange={(e) => setForm({ ...form, patientId: e.target.value })}
            disabled={loadingPatients}
            required
            style={{ fontSize: '0.82rem' }}
          >
            {filteredPatients.length === 0 ? (
              <option value="">No patients found</option>
            ) : (
              filteredPatients.map((p) => {
                const name = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Patient';
                return (
                  <option key={p.id || p.patientMongoId} value={p.id || p.patientMongoId}>
                    {name} ({p.patientId}) {p.gender ? `• ${p.gender}` : ''}
                  </option>
                );
              })
            )}
          </select>
        </div>

        {/* Date and Time */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              Follow-up Date <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              type="date"
              className="form-input"
              value={form.followUpDate}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
              required
            />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              Time Slot
            </label>
            <select
              className="form-input"
              value={form.followUpTime}
              onChange={(e) => setForm({ ...form, followUpTime: e.target.value })}
            >
              {[
                '09:00 AM',
                '09:30 AM',
                '10:00 AM',
                '10:30 AM',
                '11:00 AM',
                '11:30 AM',
                '02:00 PM',
                '02:30 PM',
                '03:00 PM',
                '03:30 PM',
                '04:00 PM',
                '04:30 PM',
              ].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Type and Priority */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              Consultation Mode
            </label>
            <select
              className="form-input"
              value={form.followUpType}
              onChange={(e) => setForm({ ...form, followUpType: e.target.value })}
            >
              <option value="In-Person">In-Person Consultation</option>
              <option value="Teleconsultation">Teleconsultation (Video/Audio)</option>
              <option value="Home Visit">Home Visit</option>
            </select>
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              Clinical Priority
            </label>
            <select
              className="form-input"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option value="Normal">Normal</option>
              <option value="Urgent">Urgent</option>
              <option value="High">High (STAT Review)</option>
            </select>
          </div>
        </div>

        {/* Reason for Follow-up */}
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            Clinical Reason for Follow-up <span style={{ color: '#dc2626' }}>*</span>
          </label>
          <input
            type="text"
            className="form-input"
            placeholder="e.g. Blood pressure review, wound inspection, repeat HbA1c check..."
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            required
          />
        </div>

        {/* Doctor Instructions / Clinical Notes */}
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            Patient Instructions / Clinical Preparation (Optional)
          </label>
          <textarea
            rows={2}
            className="form-input"
            style={{ resize: 'vertical' }}
            placeholder="e.g. Bring fasting lab report, maintain BP log for 7 days, take morning medication as usual..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        {/* Notification toggle */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={form.sendNotification}
            onChange={(e) => setForm({ ...form, sendNotification: e.target.checked })}
          />
          Dispatch automated follow-up reminder to patient portal & email
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
          <button type="button" onClick={onClose} disabled={submitting} className="btn btn--outline btn--sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn btn--primary btn--sm"
            style={{ background: '#0891b2', borderColor: '#0891b2' }}
          >
            {submitting ? 'Scheduling...' : 'Schedule Follow-up'}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

// ── Modals: Reschedule Follow-up ──────────────────────────────────

function RescheduleModal({ followUp, onClose, onRescheduled }) {
  const [newDate, setNewDate] = useState(
    followUp.followUpDate ? new Date(followUp.followUpDate).toISOString().slice(0, 10) : ''
  );
  const [newTime, setNewTime] = useState(followUp.followUpTime || '10:00 AM');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!newDate) {
      setError('Please select a new follow-up date.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await doctorService.rescheduleFollowUp(followUp.id, {
        newDate,
        newTime,
        reason: reason.trim(),
      });
      onRescheduled();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to reschedule follow-up.');
      setSubmitting(false);
    }
  };

  return (
    <ModalOverlay
      onClose={onClose}
      title="Reschedule Follow-up"
      icon={<CalendarClock size={18} style={{ color: '#7c3aed' }} />}
      maxWidth="480px"
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        {error && <ErrorBanner msg={error} />}

        <div
          style={{
            background: 'var(--bg-surface, #f8fafc)',
            border: '1px solid var(--border-color)',
            borderRadius: 8,
            padding: '0.65rem 0.85rem',
            fontSize: '0.8rem',
          }}
        >
          <div>
            <strong>Patient:</strong> {followUp.patient.name} ({followUp.patient.patientId})
          </div>
          <div style={{ color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            <strong>Current Slot:</strong> {fmtDate(followUp.followUpDate)} at {followUp.followUpTime}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              New Date <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              type="date"
              className="form-input"
              value={newDate}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setNewDate(e.target.value)}
              required
            />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              New Time Slot
            </label>
            <select className="form-input" value={newTime} onChange={(e) => setNewTime(e.target.value)}>
              {[
                '09:00 AM',
                '09:30 AM',
                '10:00 AM',
                '10:30 AM',
                '11:00 AM',
                '11:30 AM',
                '02:00 PM',
                '02:30 PM',
                '03:00 PM',
                '03:30 PM',
                '04:00 PM',
                '04:30 PM',
              ].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            Reason for Rescheduling
          </label>
          <input
            type="text"
            className="form-input"
            placeholder="e.g. Patient requested morning slot, clinical schedule change..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
          <button type="button" onClick={onClose} disabled={submitting} className="btn btn--outline btn--sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn btn--primary btn--sm"
            style={{ background: '#7c3aed', borderColor: '#7c3aed' }}
          >
            {submitting ? 'Rescheduling...' : 'Confirm Reschedule'}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

// ── Modals: Cancel Follow-up ──────────────────────────────────────

function CancelModal({ followUp, onClose, onCancelled }) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleCancel = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await doctorService.cancelFollowUp(followUp.id, { reason: reason.trim() });
      onCancelled();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to cancel follow-up.');
      setSubmitting(false);
    }
  };

  return (
    <ModalOverlay
      onClose={onClose}
      title="Cancel Follow-up Appointment"
      icon={<Ban size={18} style={{ color: '#dc2626' }} />}
      maxWidth="460px"
    >
      <form onSubmit={handleCancel} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        {error && <ErrorBanner msg={error} />}

        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          Are you sure you want to cancel the clinical follow-up for{' '}
          <strong>{followUp.patient.name}</strong> scheduled for{' '}
          <strong>{fmtDate(followUp.followUpDate)}</strong>?
        </p>

        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            Cancellation Reason (Required for Medical Audit)
          </label>
          <textarea
            rows={2}
            className="form-input"
            placeholder="e.g. Patient admitted as inpatient, patient condition resolved, requested cancellation..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
          <button type="button" onClick={onClose} disabled={submitting} className="btn btn--outline btn--sm">
            Keep Appointment
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn btn--sm"
            style={{ background: '#dc2626', color: '#ffffff', border: '1px solid #dc2626' }}
          >
            {submitting ? 'Cancelling...' : 'Confirm Cancellation'}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

// ── Modals: Follow-up Detail Drawer ───────────────────────────────

function FollowUpDetailPanel({
  id,
  onClose,
  onOpenPatientRecord,
  onReschedule,
  onCancel,
  onStatusChanged,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [actionMsg, setActionMsg] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await doctorService.getFollowUpById(id);
      setData(res.data?.data?.followUp || res.data?.followUp || null);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to load follow-up details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSendReminder = async () => {
    setSendingReminder(true);
    setActionMsg(null);
    try {
      const res = await doctorService.sendFollowUpReminder(id);
      setActionMsg({ type: 'success', text: res.data?.message || 'Reminder alert dispatched to patient.' });
      load();
    } catch (err) {
      setActionMsg({ type: 'error', text: err.response?.data?.message || err.message || 'Failed to dispatch reminder.' });
    } finally {
      setSendingReminder(false);
    }
  };

  const handleUpdateStatus = async (status) => {
    setActionMsg(null);
    try {
      await doctorService.updateFollowUpStatus(id, { status });
      setActionMsg({ type: 'success', text: `Status successfully updated to "${status}".` });
      onStatusChanged();
      load();
    } catch (err) {
      setActionMsg({ type: 'error', text: err.response?.data?.message || err.message || 'Status update failed.' });
    }
  };

  if (!id) return null;

  const f = data;
  const p = f?.patient || {};
  const rc = f?.relatedConsultation || {};

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.5)',
        backdropFilter: 'blur(3px)',
        zIndex: 1000,
        display: 'flex',
        justifyContent: 'flex-end',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--bg-card, #ffffff)',
          width: '100%',
          maxWidth: '540px',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-2xl, 0 25px 50px -12px rgba(0,0,0,0.25))',
          overflowY: 'auto',
        }}
      >
        {/* Drawer Header */}
        <div
          style={{
            padding: '1.1rem 1.25rem',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'sticky',
            top: 0,
            background: 'var(--bg-card, #ffffff)',
            zIndex: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <History size={18} style={{ color: '#0891b2' }} />
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>Follow-up Review Details</h3>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem', flex: 1 }}>
          {loading && (
            <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Loading follow-up details...
            </div>
          )}

          {error && <ErrorBanner msg={error} />}

          {actionMsg && (
            <div
              style={{
                padding: '0.65rem 0.9rem',
                borderRadius: 8,
                fontSize: '0.8rem',
                fontWeight: 500,
                background: actionMsg.type === 'error' ? 'rgba(220,38,38,0.08)' : 'rgba(5,150,105,0.08)',
                color: actionMsg.type === 'error' ? '#dc2626' : '#059669',
                border: `1px solid ${actionMsg.type === 'error' ? 'rgba(220,38,38,0.2)' : 'rgba(5,150,105,0.2)'}`,
              }}
            >
              {actionMsg.text}
            </div>
          )}

          {!loading && f && (
            <>
              {/* Overdue Alert Banner if applicable */}
              {f.isOverdue && (
                <div
                  style={{
                    background: 'rgba(220,38,38,0.08)',
                    border: '1px solid rgba(220,38,38,0.3)',
                    borderRadius: 8,
                    padding: '0.75rem 1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                  }}
                >
                  <AlertTriangle size={18} style={{ color: '#dc2626', flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, color: '#dc2626', fontSize: '0.84rem' }}>
                      Follow-up is Overdue
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#b91c1c', marginTop: '0.15rem' }}>
                      Scheduled review date ({fmtDate(f.followUpDate)}) has passed without completion.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendReminder}
                    disabled={sendingReminder}
                    className="btn btn--sm"
                    style={{
                      background: '#dc2626',
                      color: '#ffffff',
                      border: 'none',
                      fontSize: '0.72rem',
                      padding: '0.3rem 0.65rem',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <Send size={12} /> {sendingReminder ? 'Sending...' : 'Alert Patient'}
                  </button>
                </div>
              )}

              {/* Patient Card */}
              <div
                style={{
                  background: 'var(--bg-surface, #f8fafc)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 8,
                  padding: '0.85rem 1rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.4rem',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--text-secondary)',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                    }}
                  >
                    Patient Profile
                  </div>
                  {onOpenPatientRecord && (p.id || p.patientMongoId) && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenPatientRecord(p.id || p.patientMongoId);
                        onClose();
                      }}
                      className="btn btn--outline btn--sm"
                      style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                    >
                      Open Medical Record
                    </button>
                  )}
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '0.3rem' }}>
                  {p.name}
                </div>
                <div
                  style={{
                    display: 'flex',
                    gap: '1rem',
                    flexWrap: 'wrap',
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span style={{ color: '#0891b2', fontWeight: 600 }}>{p.patientId}</span>
                  <span>{p.gender}</span>
                  <span>{p.age}</span>
                  {p.phone && p.phone !== '—' && <span>Phone: {p.phone}</span>}
                  {p.bloodGroup && p.bloodGroup !== '—' && <span>Blood: {p.bloodGroup}</span>}
                </div>
                {p.allergies?.length > 0 && (
                  <div style={{ marginTop: '0.45rem', fontSize: '0.75rem', color: '#d97706', fontWeight: 500 }}>
                    ⚠ Allergies: {p.allergies.join(', ')}
                  </div>
                )}
              </div>

              {/* Follow-up Review Specification */}
              <div
                style={{
                  background: 'var(--bg-surface, #f8fafc)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 8,
                  padding: '0.85rem 1rem',
                }}
              >
                <div
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--text-secondary)',
                    fontWeight: 600,
                    marginBottom: '0.6rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.4px',
                  }}
                >
                  Appointment Specification
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '0.75rem',
                    fontSize: '0.82rem',
                  }}
                >
                  <InfoRow label="Scheduled Date" value={fmtDate(f.followUpDate)} />
                  <InfoRow label="Scheduled Time" value={f.followUpTime} />
                  <InfoRow label="Consultation Mode" value={<TypeBadge type={f.followUpType} />} />
                  <InfoRow label="Priority" value={<PriorityBadge priority={f.priority} />} />
                  <InfoRow label="Status" value={<StatusBadge status={f.status} />} />
                  <InfoRow
                    label="Reminder Status"
                    value={
                      f.reminderSent
                        ? `Dispatched on ${fmtDate(f.reminderSentAt)}`
                        : 'No reminder sent yet'
                    }
                  />
                </div>

                <div style={{ marginTop: '0.8rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.65rem' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.72rem', marginBottom: '0.2rem' }}>
                    Clinical Reason for Follow-up:
                  </div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {f.reason}
                  </div>
                </div>

                {f.notes && (
                  <div style={{ marginTop: '0.6rem' }}>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.72rem', marginBottom: '0.2rem' }}>
                      Doctor's Instructions & Preparation:
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)', whiteStyle: 'pre-wrap' }}>
                      {f.notes}
                    </div>
                  </div>
                )}

                {f.cancellationReason && (
                  <div style={{ marginTop: '0.6rem', color: '#dc2626' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 600 }}>Cancellation Reason:</div>
                    <div style={{ fontSize: '0.8rem' }}>{f.cancellationReason}</div>
                  </div>
                )}
              </div>

              {/* Related Consultation Details (if available) */}
              {rc.diagnosis && (
                <div
                  style={{
                    background: 'var(--bg-surface, #f8fafc)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 8,
                    padding: '0.85rem 1rem',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--text-secondary)',
                      fontWeight: 600,
                      marginBottom: '0.5rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <FileText size={13} style={{ color: '#0891b2' }} /> Linked Consultation Findings
                  </div>
                  <div style={{ fontSize: '0.82rem' }}>
                    <div style={{ marginBottom: '0.35rem' }}>
                      <strong>Primary Diagnosis:</strong> {rc.diagnosis}
                    </div>
                    {rc.consultationDate && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                        Seen on: {fmtDate(rc.consultationDate)}
                      </div>
                    )}
                    {rc.treatment && (
                      <div style={{ marginTop: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        <strong>Prescribed Plan:</strong> {rc.treatment}
                      </div>
                    )}
                    {rc.clinicalNotes && (
                      <div style={{ marginTop: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        <strong>Notes:</strong> {rc.clinicalNotes}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Action Toolbar */}
              <div
                style={{
                  marginTop: 'auto',
                  borderTop: '1px solid var(--border-color)',
                  paddingTop: '1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                }}
              >
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {f.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus('Completed')}
                      className="btn btn--sm"
                      style={{
                        background: '#059669',
                        color: '#ffffff',
                        border: 'none',
                        flex: 1,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <CheckCircle2 size={14} /> Mark Completed
                    </button>
                  )}

                  {f.status !== 'Cancelled' && f.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={() => {
                        onReschedule(f);
                        onClose();
                      }}
                      className="btn btn--outline btn--sm"
                      style={{
                        borderColor: '#7c3aed',
                        color: '#7c3aed',
                        flex: 1,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <CalendarClock size={14} /> Reschedule
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {f.status !== 'Cancelled' && f.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={handleSendReminder}
                      disabled={sendingReminder}
                      className="btn btn--outline btn--sm"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.35rem',
                        flex: 1,
                      }}
                    >
                      <Bell size={13} /> {sendingReminder ? 'Dispatching...' : 'Send Reminder Alert'}
                    </button>
                  )}

                  {f.status !== 'No Show' && f.status !== 'Completed' && f.status !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus('No Show')}
                      className="btn btn--outline btn--sm"
                      style={{
                        borderColor: 'rgba(220,38,38,0.3)',
                        color: '#dc2626',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <XCircle size={13} /> Mark Missed
                    </button>
                  )}

                  {f.status !== 'Cancelled' && f.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={() => {
                        onCancel(f);
                        onClose();
                      }}
                      className="btn btn--outline btn--sm"
                      style={{
                        borderColor: 'rgba(220,38,38,0.3)',
                        color: '#dc2626',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <Ban size={13} /> Cancel
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main DoctorFollowUpsTab Component ─────────────────────────────

export default function DoctorFollowUpsTab({ onNavigateTab, onOpenPatientRecord }) {
  const [followUps, setFollowUps] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, pages: 1 });

  // Filter States
  const [timelineFilter, setTimelineFilter] = useState('all'); // 'all' | 'due_today' | 'upcoming' | 'overdue' | 'completed' | 'missed'
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [rescheduleItem, setRescheduleItem] = useState(null);
  const [cancelItem, setCancelItem] = useState(null);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 320);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchSummary = useCallback(async () => {
    try {
      const res = await doctorService.getFollowUpsSummary();
      setSummary(res.data?.data || res.data || null);
    } catch {
      /* non-blocking */
    }
  }, []);

  const fetchFollowUps = useCallback(
    async (page = 1, isSilent = false) => {
      if (!isSilent) setLoading(true);
      setError(null);
      try {
        const params = {
          page,
          limit: 20,
          timeline: timelineFilter !== 'all' ? timelineFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          priority: priorityFilter !== 'all' ? priorityFilter : undefined,
          type: typeFilter !== 'all' ? typeFilter : undefined,
          search: debouncedSearch.trim() || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          sortBy: 'dueDate_asc',
        };
        const res = await doctorService.getFollowUps(params);
        const d = res.data?.data || res.data || {};
        setFollowUps(d.followUps || []);
        if (d.pagination) setPagination(d.pagination);
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Unable to load clinical follow-ups.');
      } finally {
        if (!isSilent) setLoading(false);
        setRefreshing(false);
      }
    },
    [timelineFilter, statusFilter, priorityFilter, typeFilter, debouncedSearch, dateFrom, dateTo]
  );

  useEffect(() => {
    fetchFollowUps(1);
  }, [fetchFollowUps]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchSummary();
    fetchFollowUps(pagination.page, true);
  };

  const handleClearFilters = () => {
    setTimelineFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setTypeFilter('all');
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
  };

  const hasActiveFilters =
    timelineFilter !== 'all' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    typeFilter !== 'all' ||
    searchQuery ||
    dateFrom ||
    dateTo;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── 1. Breadcrumbs ── */}
      <nav
        aria-label="Breadcrumb"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          fontSize: '0.78rem',
          color: 'var(--text-secondary)',
        }}
      >
        <button
          type="button"
          onClick={() => onNavigateTab && onNavigateTab('dashboard')}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            fontSize: '0.78rem',
            padding: 0,
          }}
        >
          Clinical Workspace
        </button>
        <ChevronRight size={13} />
        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Follow-ups</span>
      </nav>

      {/* ── 2. Header & Action Controls ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: '1.3rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <History size={22} style={{ color: '#0891b2' }} /> Clinical Follow-ups
          </h1>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Schedule continuing care, monitor upcoming patient reviews, and track overdue consultations.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="btn btn--primary btn--sm"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              background: '#0891b2',
              borderColor: '#0891b2',
            }}
          >
            <Plus size={14} /> Schedule Follow-up
          </button>
        </div>
      </div>

      {/* ── 3. Overdue Alert Notification Banner ── */}
      {summary && summary.overdue > 0 && (
        <div
          style={{
            background: 'rgba(220,38,38,0.06)',
            border: '1px solid rgba(220,38,38,0.3)',
            borderRadius: 10,
            padding: '0.75rem 1.1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <AlertTriangle size={20} style={{ color: '#dc2626', flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#dc2626' }}>
                Overdue Patient Reviews: {summary.overdue} scheduled follow-up
                {summary.overdue !== 1 ? 's are' : ' is'} past due date
              </div>
              <div style={{ fontSize: '0.76rem', color: '#b91c1c', marginTop: '0.1rem' }}>
                Review overdue cases below to reschedule, dispatch an alert notice, or record status.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setTimelineFilter('overdue');
              setStatusFilter('all');
            }}
            className="btn btn--sm"
            style={{
              background: '#dc2626',
              color: '#ffffff',
              border: 'none',
              fontSize: '0.74rem',
              padding: '0.3rem 0.75rem',
            }}
          >
            Filter Overdue ({summary.overdue})
          </button>
        </div>
      )}

      {/* ── 4. Metric Summary Cards ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '0.75rem',
        }}
      >
        <SummaryCard
          label="Total Follow-ups"
          value={summary?.total}
          icon={Calendar}
          iconBg="rgba(8,145,178,0.1)"
          iconColor="#0891b2"
          onClick={() => setTimelineFilter('all')}
          active={timelineFilter === 'all'}
        />
        <SummaryCard
          label="Due Today"
          value={summary?.dueToday}
          icon={Clock}
          iconBg="rgba(245,158,11,0.12)"
          iconColor="#d97706"
          onClick={() => setTimelineFilter('due_today')}
          active={timelineFilter === 'due_today'}
        />
        <SummaryCard
          label="Upcoming"
          value={summary?.upcoming}
          icon={CalendarClock}
          iconBg="rgba(99,102,241,0.1)"
          iconColor="#6366f1"
          onClick={() => setTimelineFilter('upcoming')}
          active={timelineFilter === 'upcoming'}
        />
        <SummaryCard
          label="Overdue"
          value={summary?.overdue}
          icon={AlertTriangle}
          iconBg="rgba(220,38,38,0.1)"
          iconColor="#dc2626"
          highlight={summary?.overdue > 0}
          onClick={() => setTimelineFilter('overdue')}
          active={timelineFilter === 'overdue'}
        />
        <SummaryCard
          label="Completed"
          value={summary?.completed}
          icon={CheckCircle2}
          iconBg="rgba(5,150,105,0.1)"
          iconColor="#059669"
          onClick={() => setTimelineFilter('completed')}
          active={timelineFilter === 'completed'}
        />
        <SummaryCard
          label="Missed (No Show)"
          value={summary?.missed}
          icon={XCircle}
          iconBg="rgba(100,116,139,0.1)"
          iconColor="#64748b"
          onClick={() => setTimelineFilter('missed')}
          active={timelineFilter === 'missed'}
        />
      </div>

      {/* ── 5. Search & Filters Panel ── */}
      <div
        className="doc-panel"
        style={{
          background: 'var(--bg-card, #ffffff)',
          border: '1px solid var(--border-color)',
          borderRadius: 10,
          padding: '0.85rem 1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          {/* Timeline Pills */}
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All' },
              { id: 'due_today', label: 'Due Today' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'completed', label: 'Completed' },
              { id: 'missed', label: 'Missed' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTimelineFilter(t.id)}
                className={`doc-filter-pill ${timelineFilter === t.id ? 'active' : ''}`}
                style={{ fontSize: '0.75rem', padding: '0.25rem 0.65rem' }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {/* Search Box */}
            <div
              className="doc-search-box"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                border: '1px solid var(--border-color)',
                borderRadius: 8,
                padding: '0.3rem 0.65rem',
                fontSize: '0.8rem',
              }}
            >
              <Search size={14} style={{ color: 'var(--text-secondary)' }} />
              <input
                type="text"
                placeholder="Search patient, ID, reason..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  fontSize: '0.78rem',
                  width: '180px',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className="btn btn--outline btn--sm"
              style={{
                fontSize: '0.75rem',
                padding: '0.3rem 0.6rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <Filter size={13} /> Filters {hasActiveFilters && '•'}
            </button>
          </div>
        </div>

        {/* Extended Filters Drawer */}
        {showFilters && (
          <div
            style={{
              paddingTop: '0.75rem',
              borderTop: '1px solid var(--border-color)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '0.65rem',
              alignItems: 'flex-end',
            }}
          >
            <div>
              <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                Status
              </label>
              <select
                className="form-input"
                style={{ fontSize: '0.78rem', padding: '0.3rem 0.5rem' }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Scheduled">Scheduled</option>
                <option value="In-Progress">In-Progress</option>
                <option value="Completed">Completed</option>
                <option value="Rescheduled">Rescheduled</option>
                <option value="Cancelled">Cancelled</option>
                <option value="No Show">Missed (No Show)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                Priority
              </label>
              <select
                className="form-input"
                style={{ fontSize: '0.78rem', padding: '0.3rem 0.5rem' }}
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <option value="all">All Priorities</option>
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                Mode
              </label>
              <select
                className="form-input"
                style={{ fontSize: '0.78rem', padding: '0.3rem 0.5rem' }}
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="all">All Modes</option>
                <option value="In-Person">In-Person</option>
                <option value="Teleconsultation">Teleconsultation</option>
                <option value="Home Visit">Home Visit</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                Date From
              </label>
              <input
                type="date"
                className="form-input"
                style={{ fontSize: '0.78rem', padding: '0.25rem 0.5rem' }}
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                Date To
              </label>
              <input
                type="date"
                className="form-input"
                style={{ fontSize: '0.78rem', padding: '0.25rem 0.5rem' }}
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>

            {hasActiveFilters && (
              <div>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="btn btn--outline btn--sm"
                  style={{
                    fontSize: '0.75rem',
                    padding: '0.35rem 0.65rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                  }}
                >
                  <RotateCcw size={12} /> Clear Filters
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── 6. Follow-up List & Table ── */}
      <div
        className="doc-panel"
        style={{
          background: 'var(--bg-card, #ffffff)',
          border: '1px solid var(--border-color)',
          borderRadius: 10,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        {/* Table Header Controls */}
        <div
          style={{
            padding: '0.75rem 1rem',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>
            Scheduled Reviews ({pagination.total})
          </span>
          {refreshing && (
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              Updating records...
            </span>
          )}
        </div>

        {/* Loading / Error States */}
        {error && (
          <div style={{ padding: '1.25rem' }}>
            <ErrorBanner msg={error} />
          </div>
        )}

        {loading && (
          <div style={{ textAlign: 'center', padding: '3.5rem 1rem', color: 'var(--text-secondary)' }}>
            <div className="spinner" style={{ margin: '0 auto 0.75rem' }} />
            <p style={{ margin: 0, fontSize: '0.85rem' }}>Loading clinical follow-ups...</p>
          </div>
        )}

        {!loading && !error && followUps.length === 0 && (
          <div style={{ textAlign: 'center', padding: '3.5rem 1.5rem', color: 'var(--text-secondary)' }}>
            <History size={42} style={{ margin: '0 auto 0.75rem', opacity: 0.35 }} />
            <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              No Clinical Follow-ups Found
            </h4>
            <p style={{ margin: '0.35rem auto 1rem', fontSize: '0.82rem', maxWidth: '420px' }}>
              {hasActiveFilters
                ? 'No follow-up appointments matched your search and filter criteria.'
                : 'You have no scheduled patient follow-up appointments recorded yet.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleClearFilters}
                className="btn btn--outline btn--sm"
                style={{ fontSize: '0.78rem' }}
              >
                Clear All Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="btn btn--primary btn--sm"
                style={{ fontSize: '0.78rem', background: '#0891b2', borderColor: '#0891b2' }}
              >
                <Plus size={14} /> Schedule First Follow-up
              </button>
            )}
          </div>
        )}

        {!loading && followUps.length > 0 && (
          <div className="doc-table-container">
            <table className="doc-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th style={{ minWidth: 140 }}>Due Date & Time</th>
                  <th>Clinical Reason & Indication</th>
                  <th style={{ minWidth: 90 }}>Mode</th>
                  <th style={{ minWidth: 80 }}>Priority</th>
                  <th style={{ minWidth: 95 }}>Status</th>
                  <th style={{ minWidth: 100 }}>Reminder</th>
                  <th style={{ textAlign: 'right', minWidth: 140 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {followUps.map((item) => {
                  const relBadge = getRelativeDueBadge(item.followUpDate, item.status);
                  const isItemOverdue = item.isOverdue;

                  return (
                    <tr
                      key={item.id}
                      style={{
                        background: isItemOverdue ? 'rgba(220,38,38,0.025)' : undefined,
                      }}
                    >
                      {/* Patient */}
                      <td>
                        <div
                          onClick={() => {
                            if (onOpenPatientRecord && (item.patient.id || item.patient.patientMongoId)) {
                              onOpenPatientRecord(item.patient.id || item.patient.patientMongoId);
                            }
                          }}
                          style={{
                            fontWeight: 600,
                            fontSize: '0.84rem',
                            cursor: onOpenPatientRecord ? 'pointer' : 'default',
                            color: onOpenPatientRecord ? 'var(--color-primary, #0284c7)' : 'inherit',
                          }}
                          title={onOpenPatientRecord ? 'Open patient medical record' : undefined}
                        >
                          {item.patient.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                          {item.patient.patientId} • {item.patient.gender} • {item.patient.age}
                        </div>
                      </td>

                      {/* Due Date & Time */}
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>
                          {fmtDate(item.followUpDate)}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                          <span>{item.followUpTime}</span>
                          <span>•</span>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: relBadge.bold ? 700 : 500,
                              color: relBadge.color,
                              background: relBadge.bg,
                              borderRadius: 8,
                              padding: '0 4px',
                            }}
                          >
                            {relBadge.text}
                          </span>
                        </div>
                      </td>

                      {/* Reason */}
                      <td>
                        <div style={{ fontWeight: 500, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                          {item.reason}
                        </div>
                        {item.relatedConsultation?.diagnosis && (
                          <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                            Dx: {item.relatedConsultation.diagnosis}
                          </div>
                        )}
                      </td>

                      {/* Mode */}
                      <td>
                        <TypeBadge type={item.followUpType} />
                      </td>

                      {/* Priority */}
                      <td>
                        <PriorityBadge priority={item.priority} />
                      </td>

                      {/* Status */}
                      <td>
                        <StatusBadge status={item.status} />
                      </td>

                      {/* Reminder */}
                      <td>
                        {item.reminderSent ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                              fontSize: '0.71rem',
                              color: '#059669',
                              fontWeight: 600,
                            }}
                          >
                            <CheckCircle2 size={12} /> Sent
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                            Pending
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setDetailId(item.id)}
                            className="btn btn--outline btn--sm"
                            style={{
                              fontSize: '0.73rem',
                              padding: '0.25rem 0.5rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                            title="View Follow-up Details"
                          >
                            <Eye size={13} /> View
                          </button>

                          {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => setRescheduleItem(item)}
                              className="btn btn--outline btn--sm"
                              style={{
                                fontSize: '0.73rem',
                                padding: '0.25rem 0.5rem',
                                color: '#7c3aed',
                                borderColor: 'rgba(124,58,237,0.3)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                              }}
                              title="Reschedule Appointment"
                            >
                              <CalendarClock size={13} /> Reschedule
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── 7. Pagination Controls ── */}
        {!loading && pagination.pages > 1 && (
          <div
            style={{
              padding: '0.75rem 1rem',
              borderTop: '1px solid var(--border-color)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem',
            }}
          >
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Showing {Math.min((pagination.page - 1) * pagination.limit + 1, pagination.total)}–
              {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
            </span>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <button
                type="button"
                onClick={() => fetchFollowUps(pagination.page - 1)}
                disabled={pagination.page <= 1}
                className="btn btn--outline btn--sm"
                style={{ padding: '0.25rem 0.5rem' }}
              >
                <ChevronLeft size={15} />
              </button>
              {Array.from({ length: pagination.pages }, (_, i) => i + 1)
                .filter((p) => Math.abs(p - pagination.page) <= 2)
                .map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => fetchFollowUps(p)}
                    className="btn btn--sm"
                    style={{
                      padding: '0.25rem 0.55rem',
                      fontSize: '0.78rem',
                      background: p === pagination.page ? '#0891b2' : 'var(--bg-card)',
                      color: p === pagination.page ? '#ffffff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    {p}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => fetchFollowUps(pagination.page + 1)}
                disabled={pagination.page >= pagination.pages}
                className="btn btn--outline btn--sm"
                style={{ padding: '0.25rem 0.5rem' }}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── 8. Modals ── */}
      {showCreateModal && (
        <CreateFollowUpModal
          onClose={() => setShowCreateModal(false)}
          onCreated={() => {
            fetchFollowUps(1, true);
            fetchSummary();
          }}
        />
      )}

      {detailId && (
        <FollowUpDetailPanel
          id={detailId}
          onClose={() => setDetailId(null)}
          onOpenPatientRecord={onOpenPatientRecord}
          onReschedule={(item) => setRescheduleItem(item)}
          onCancel={(item) => setCancelItem(item)}
          onStatusChanged={() => {
            fetchFollowUps(pagination.page, true);
            fetchSummary();
          }}
        />
      )}

      {rescheduleItem && (
        <RescheduleModal
          followUp={rescheduleItem}
          onClose={() => setRescheduleItem(null)}
          onRescheduled={() => {
            fetchFollowUps(pagination.page, true);
            fetchSummary();
          }}
        />
      )}

      {cancelItem && (
        <CancelModal
          followUp={cancelItem}
          onClose={() => setCancelItem(null)}
          onCancelled={() => {
            fetchFollowUps(pagination.page, true);
            fetchSummary();
          }}
        />
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
