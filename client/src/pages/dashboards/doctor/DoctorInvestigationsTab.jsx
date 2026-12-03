/**
 * Doctor Clinical Workspace — Investigations Tab
 *
 * Full end-to-end investigations workspace for attending physicians.
 * Covers Laboratory and Radiology/Imaging investigations ordered by
 * the authenticated doctor.
 *
 * Backed exclusively by real /api/v1/doctor/investigations/* endpoints.
 * Zero mock data.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Microscope,
  Search,
  RefreshCw,
  Plus,
  Eye,
  X,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Activity,
  FileText,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Check,
  Ban,
  Filter,
  FlaskConical,
} from 'lucide-react';
import { doctorService } from '../../../services/doctor.service';

// ── Constants ─────────────────────────────────────────────────────

const LAB_CATEGORIES = ['Hematology', 'Biochemistry', 'Microbiology', 'Immunology', 'Pathology', 'Urinalysis', 'General'];
const RADIOLOGY_MODALITIES = ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'Mammography', 'PET Scan'];
const PRIORITIES = ['Routine', 'Urgent', 'STAT'];

const LAB_STATUS_LIST = [
  'Pending', 'Accepted', 'Sample Pending', 'Sample Collected',
  'Received', 'Processing', 'Result Pending', 'Verified', 'Completed', 'Cancelled', 'Rejected',
];
const RAD_STATUS_LIST = [
  'Pending', 'Accepted', 'Scheduled', 'Patient Ready', 'In Queue',
  'In Progress', 'Completed', 'Report Draft', 'Report Pending Verification',
  'Verified', 'Cancelled', 'Rejected',
];

// ── Helpers ───────────────────────────────────────────────────────

const fmtDate = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};
const fmtDateTime = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const statusColor = (status) => {
  const s = (status || '').toLowerCase();
  if (['verified', 'completed'].includes(s)) return { bg: 'rgba(5,150,105,0.1)', color: '#059669', border: 'rgba(5,150,105,0.25)' };
  if (['cancelled', 'rejected'].includes(s)) return { bg: 'rgba(220,38,38,0.1)', color: '#dc2626', border: 'rgba(220,38,38,0.25)' };
  if (['processing', 'in progress', 'result pending', 'report draft'].includes(s)) return { bg: 'rgba(37,99,235,0.1)', color: '#2563eb', border: 'rgba(37,99,235,0.25)' };
  if (['sample collected', 'received', 'accepted', 'scheduled', 'patient ready'].includes(s)) return { bg: 'rgba(8,145,178,0.1)', color: '#0891b2', border: 'rgba(8,145,178,0.25)' };
  if (s === 'report pending verification') return { bg: 'rgba(124,58,237,0.1)', color: '#7c3aed', border: 'rgba(124,58,237,0.25)' };
  return { bg: 'rgba(245,158,11,0.1)', color: '#d97706', border: 'rgba(245,158,11,0.25)' };
};

const priorityColor = (p) => {
  if (p === 'STAT') return { bg: 'rgba(220,38,38,0.1)', color: '#dc2626' };
  if (p === 'Urgent') return { bg: 'rgba(245,158,11,0.1)', color: '#d97706' };
  return { bg: 'rgba(100,116,139,0.1)', color: '#64748b' };
};

const flagColor = (flag) => {
  if (flag === 'Critical') return '#dc2626';
  if (['Abnormal', 'High', 'Low'].includes(flag)) return '#d97706';
  return '#059669';
};

// ── Sub-components ────────────────────────────────────────────────

function StatusBadge({ status }) {
  const { bg, color, border } = statusColor(status);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '0.2rem 0.55rem', borderRadius: 20, fontSize: '0.7rem', fontWeight: 600, background: bg, color, border: `1px solid ${border}`, whiteSpace: 'nowrap' }}>
      {status}
    </span>
  );
}

function PriorityBadge({ priority }) {
  const { bg, color } = priorityColor(priority);
  return (
    <span style={{ display: 'inline-block', padding: '0.15rem 0.45rem', borderRadius: 12, fontSize: '0.68rem', fontWeight: 700, background: bg, color }}>
      {priority}
    </span>
  );
}

function KpiCard({ label, value, icon: Icon, iconBg, iconColor, onClick, highlight }) {
  return (
    <div onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}
      style={{
        background: highlight ? 'rgba(220,38,38,0.06)' : 'var(--bg-card)',
        border: highlight ? '1px solid rgba(220,38,38,0.3)' : '1px solid var(--border-color)',
        borderRadius: 10, padding: '0.95rem 1.05rem', display: 'flex', alignItems: 'center', gap: '0.85rem',
        cursor: onClick ? 'pointer' : 'default', boxShadow: 'var(--shadow-sm)', minHeight: 78, boxSizing: 'border-box',
      }}>
      <div style={{ width: 40, height: 40, borderRadius: 8, background: iconBg, color: iconColor, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon size={19} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: '1.4rem', fontWeight: 700, color: highlight ? '#dc2626' : 'var(--text-primary)', lineHeight: 1.1 }}>{value ?? '—'}</div>
        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.25rem', lineHeight: 1.25 }}>{label}</div>
      </div>
    </div>
  );
}

function ErrorBanner({ msg }) {
  return (
    <div style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.25)', borderRadius: 8, padding: '0.65rem 0.9rem', color: '#dc2626', fontSize: '0.82rem', display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
      <AlertCircle size={15} /> {msg}
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div>
      <div style={{ color: 'var(--text-secondary)', fontSize: '0.7rem', marginBottom: '0.1rem' }}>{label}</div>
      <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{value || '—'}</div>
    </div>
  );
}

function WorkflowRow({ label, ts, by }) {
  if (!ts && !by) return null;
  const name = by ? `${by.firstName || ''} ${by.lastName || ''}`.trim() : null;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem' }}>
      <span style={{ color: 'var(--text-secondary)' }}>{label}:</span>
      <span style={{ fontWeight: 500 }}>{ts ? fmtDateTime(ts) : '—'}{name ? ` (${name})` : ''}</span>
    </div>
  );
}

const labelStyle = { display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' };
const cancelBtnStyle = { background: 'none', border: '1px solid var(--border-color)', borderRadius: 7, padding: '0.4rem 0.9rem', fontSize: '0.82rem', cursor: 'pointer', color: 'var(--text-secondary)' };
const submitBtnStyle = { background: '#0891b2', color: '#fff', border: 'none', borderRadius: 7, padding: '0.4rem 1rem', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' };

function ModalOverlay({ onClose, title, icon, children }) {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 600, background: 'var(--bg-card)', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,0.22)', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>{icon}<h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>{title}</h3></div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={18} /></button>
        </div>
        <div style={{ padding: '1.25rem' }}>{children}</div>
      </div>
    </div>
  );
}

// ── Detail Drawer ─────────────────────────────────────────────────

function InvestigationDetailPanel({ id, onClose, onAcknowledgeCritical, onCancel, onOpenPatientRecord }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);
  const [ackNotes, setAckNotes] = useState('');
  const [showAckForm, setShowAckForm] = useState(false);
  const [actionMsg, setActionMsg] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await doctorService.getInvestigationById(id);
      setData(res.data?.data || res.data || null);
    } catch (err) { setError(err.message || 'Failed to load details.'); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await doctorService.cancelInvestigation(id, { reason: cancelReason });
      setActionMsg('Investigation cancelled successfully.');
      setShowCancelForm(false);
      onCancel?.();
      load();
    } catch (err) { setActionMsg('Error: ' + (err.message || 'Failed to cancel.')); }
    finally { setCancelling(false); }
  };

  const handleAcknowledge = async () => {
    setAcknowledging(true);
    try {
      await doctorService.acknowledgeCriticalResult(id, { notes: ackNotes });
      setActionMsg('Critical result acknowledged.');
      setShowAckForm(false);
      onAcknowledgeCritical?.();
      load();
    } catch (err) { setActionMsg('Error: ' + (err.message || 'Failed.')); }
    finally { setAcknowledging(false); }
  };

  const report = data?.report;
  const patient = data?.patient;
  const iLab = data?.investigationType === 'lab';
  const canCancel = report && !['Verified', 'Completed', 'Cancelled', 'Processing', 'Result Pending', 'In Progress'].includes(report.status);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.45)', display: 'flex', justifyContent: 'flex-end' }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 580, background: 'var(--bg-card)', height: '100%', overflowY: 'auto', boxShadow: '-4px 0 24px rgba(0,0,0,0.18)', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-card)', position: 'sticky', top: 0, zIndex: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FlaskConical size={18} style={{ color: iLab ? '#0891b2' : '#7c3aed' }} />
            <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>{iLab ? 'Lab' : 'Radiology'} Investigation Details</h3>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={18} /></button>
        </div>

        <div style={{ flex: 1, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {loading && <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Loading...</div>}
          {error && <ErrorBanner msg={error} />}
          {actionMsg && (
            <div style={{ padding: '0.65rem 1rem', borderRadius: 8, fontSize: '0.82rem', fontWeight: 500, background: actionMsg.startsWith('Error') ? 'rgba(220,38,38,0.08)' : 'rgba(5,150,105,0.08)', color: actionMsg.startsWith('Error') ? '#dc2626' : '#059669', border: `1px solid ${actionMsg.startsWith('Error') ? 'rgba(220,38,38,0.2)' : 'rgba(5,150,105,0.2)'}` }}>
              {actionMsg}
            </div>
          )}

          {!loading && report && (
            <>
              {/* Critical Banner */}
              {report.isCritical && !report.criticalAcknowledged && (
                <div style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.4)', borderRadius: 8, padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertTriangle size={16} style={{ color: '#dc2626', flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, color: '#dc2626', fontSize: '0.83rem' }}>Critical Result — Immediate Attention Required</div>
                    {report.criticalNotes && <div style={{ fontSize: '0.75rem', color: '#b91c1c', marginTop: '0.2rem' }}>{report.criticalNotes}</div>}
                  </div>
                  {!showAckForm && <button onClick={() => setShowAckForm(true)} style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: 6, padding: '0.3rem 0.7rem', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}>Acknowledge</button>}
                </div>
              )}

              {showAckForm && (
                <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '0.85rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.5rem' }}>Acknowledge Critical Result</div>
                  <textarea rows={2} value={ackNotes} onChange={(e) => setAckNotes(e.target.value)} placeholder="Clinical notes or action taken (optional)..." style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-color)', borderRadius: 6, fontSize: '0.8rem', resize: 'vertical', background: 'var(--bg-card)', color: 'var(--text-primary)', boxSizing: 'border-box' }} />
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', justifyContent: 'flex-end' }}>
                    <button onClick={() => setShowAckForm(false)} style={cancelBtnStyle}>Cancel</button>
                    <button onClick={handleAcknowledge} disabled={acknowledging} style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: 6, padding: '0.3rem 0.8rem', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>{acknowledging ? 'Confirming...' : 'Confirm'}</button>
                  </div>
                </div>
              )}

              {/* Request + Status */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '0.15rem' }}>Request ID</div>
                  <div style={{ fontWeight: 700, color: '#0891b2', fontSize: '0.88rem' }}>{report.requestId || '#' + String(report.id).slice(-6).toUpperCase()}</div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <PriorityBadge priority={report.priority} />
                  <StatusBadge status={report.status} />
                </div>
              </div>

              {/* Patient */}
              {patient && (
                <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '0.75rem 0.9rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.4px' }}>Patient</div>
                    {onOpenPatientRecord && (patient.id || patient.patientMongoId) && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenPatientRecord(patient.id || patient.patientMongoId);
                          onClose();
                        }}
                        className="btn btn--outline btn--sm"
                        style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem' }}
                      >
                        Open Medical Record
                      </button>
                    )}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.3rem' }}>{patient.name}</div>
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    <span style={{ color: '#0891b2', fontWeight: 600 }}>{patient.patientId}</span>
                    <span>{patient.gender}</span>
                    {patient.bloodGroup && patient.bloodGroup !== '—' && <span>Blood: {patient.bloodGroup}</span>}
                  </div>
                  {patient.allergies?.length > 0 && <div style={{ marginTop: '0.4rem', fontSize: '0.75rem', color: '#d97706' }}>⚠ Allergies: {patient.allergies.join(', ')}</div>}
                </div>
              )}

              {/* Test Info */}
              <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '0.75rem 0.9rem' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{iLab ? 'Test Information' : 'Examination Information'}</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', fontSize: '0.8rem' }}>
                  {iLab ? (
                    <>
                      <InfoRow label="Test Name" value={report.testName} />
                      <InfoRow label="Category" value={report.category} />
                      <InfoRow label="Test Code" value={report.testCode} />
                      <InfoRow label="Request Date" value={fmtDate(report.testDate)} />
                      <InfoRow label="Sample Type" value={report.sampleType} />
                      <InfoRow label="Container" value={report.sampleContainer} />
                    </>
                  ) : (
                    <>
                      <InfoRow label="Examination" value={report.examinationName} />
                      <InfoRow label="Modality" value={report.modality} />
                      <InfoRow label="Body Part" value={report.bodyPart} />
                      <InfoRow label="Request Date" value={fmtDate(report.examinationDate)} />
                      {report.scheduledDate && <InfoRow label="Scheduled" value={fmtDate(report.scheduledDate) + (report.scheduledTime ? ' ' + report.scheduledTime : '')} />}
                      {report.scheduledRoom && <InfoRow label="Room" value={report.scheduledRoom} />}
                    </>
                  )}
                </div>
                {(report.clinicalNotes || report.clinicalIndication) && (
                  <div style={{ marginTop: '0.5rem', fontSize: '0.8rem' }}><span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Clinical Indication: </span><span>{report.clinicalNotes || report.clinicalIndication}</span></div>
                )}
              </div>

              {/* Sample Workflow (Lab) */}
              {iLab && (report.sampleCollectedAt || report.sampleReceivedAt || report.processingStartedAt) && (
                <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '0.75rem 0.9rem' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Sample & Processing</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.79rem' }}>
                    <WorkflowRow label="Sample Collected" ts={report.sampleCollectedAt} by={report.collectedBy} />
                    <WorkflowRow label="Sample Received" ts={report.sampleReceivedAt} />
                    <WorkflowRow label="Processing Started" ts={report.processingStartedAt} by={report.processedBy} />
                    <WorkflowRow label="Processing Completed" ts={report.processingCompletedAt} />
                    {report.rejectionReason && <div style={{ color: '#dc2626', fontSize: '0.75rem' }}>Rejection reason: {report.rejectionReason}</div>}
                  </div>
                </div>
              )}

              {/* Lab Results */}
              {iLab && Array.isArray(report.results) && report.results.length > 0 && (
                <div style={{ border: '1px solid var(--border-color)', borderRadius: 8, overflow: 'hidden' }}>
                  <div style={{ padding: '0.6rem 0.9rem', background: 'var(--bg-surface)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px', color: 'var(--text-secondary)' }}>Test Results</div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-hover)' }}>
                        {['Parameter', 'Result', 'Unit', 'Ref Range', 'Flag'].map((h) => (
                          <th key={h} style={{ padding: '0.4rem 0.75rem', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.71rem' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {report.results.map((r, i) => (
                        <tr key={r._id || i} style={{ borderTop: '1px solid var(--border-color)', background: r.flag !== 'Normal' ? 'rgba(245,158,11,0.04)' : undefined }}>
                          <td style={{ padding: '0.45rem 0.75rem', fontWeight: 500 }}>{r.parameter}</td>
                          <td style={{ padding: '0.45rem 0.75rem', fontWeight: 700, color: flagColor(r.flag) }}>{r.result}</td>
                          <td style={{ padding: '0.45rem 0.75rem', color: 'var(--text-secondary)' }}>{r.unit || '—'}</td>
                          <td style={{ padding: '0.45rem 0.75rem', color: 'var(--text-secondary)' }}>{r.referenceRange || '—'}</td>
                          <td style={{ padding: '0.45rem 0.75rem', color: flagColor(r.flag), fontWeight: 600, fontSize: '0.7rem' }}>{r.flag || 'Normal'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {report.technicianNotes && <div style={{ padding: '0.5rem 0.9rem', borderTop: '1px solid var(--border-color)', fontSize: '0.75rem', color: 'var(--text-secondary)' }}><strong>Lab Notes:</strong> {report.technicianNotes}</div>}
                </div>
              )}

              {/* Radiology Report */}
              {!iLab && (report.findings || report.impression) && (
                <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '0.75rem 0.9rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.4px' }}>Radiology Report</div>
                  {report.findings && <div style={{ fontSize: '0.8rem' }}><div style={{ fontWeight: 600, marginBottom: '0.2rem' }}>Findings</div><div style={{ color: 'var(--text-secondary)', lineHeight: 1.55 }}>{report.findings}</div></div>}
                  {report.impression && <div style={{ fontSize: '0.8rem' }}><div style={{ fontWeight: 600, marginBottom: '0.2rem' }}>Impression</div><div style={{ lineHeight: 1.55 }}>{report.impression}</div></div>}
                </div>
              )}

              {/* Verified */}
              {report.verifiedAt && (
                <div style={{ background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.2)', borderRadius: 8, padding: '0.65rem 0.9rem', fontSize: '0.79rem' }}>
                  <CheckCircle2 size={14} style={{ color: '#059669', marginRight: 5, verticalAlign: 'middle' }} />
                  <strong style={{ color: '#059669' }}>Verified</strong> on {fmtDateTime(report.verifiedAt)}
                  {report.verifiedBy && ` by ${report.verifiedBy.firstName || ''} ${report.verifiedBy.lastName || ''}`}
                </div>
              )}

              {/* Document */}
              {report.documentUrl && (
                <a href={report.documentUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: '#0891b2', fontSize: '0.82rem', fontWeight: 600, textDecoration: 'none' }}>
                  <FileText size={15} /> View Attached Document
                </a>
              )}

              {/* Timestamps */}
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border-color)', paddingTop: '0.5rem', display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
                <span>Created: {fmtDateTime(report.createdAt)}</span>
                <span>Updated: {fmtDateTime(report.updatedAt)}</span>
              </div>

              {/* Cancel */}
              {canCancel && !showCancelForm && (
                <button onClick={() => setShowCancelForm(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', background: 'none', border: '1px solid rgba(220,38,38,0.35)', color: '#dc2626', borderRadius: 6, padding: '0.35rem 0.8rem', fontSize: '0.78rem', cursor: 'pointer' }}>
                  <Ban size={14} /> Cancel Investigation Request
                </button>
              )}
              {showCancelForm && (
                <div style={{ background: 'rgba(220,38,38,0.05)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, padding: '0.85rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.5rem', color: '#dc2626' }}>Confirm Cancellation</div>
                  <textarea rows={2} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Reason for cancellation..." style={{ width: '100%', padding: '0.5rem', border: '1px solid rgba(220,38,38,0.25)', borderRadius: 6, fontSize: '0.8rem', resize: 'vertical', background: 'var(--bg-card)', color: 'var(--text-primary)', boxSizing: 'border-box' }} />
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', justifyContent: 'flex-end' }}>
                    <button onClick={() => setShowCancelForm(false)} style={cancelBtnStyle}>Go Back</button>
                    <button onClick={handleCancel} disabled={cancelling} style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: 6, padding: '0.3rem 0.8rem', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>{cancelling ? 'Cancelling...' : 'Confirm Cancel'}</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Create Lab Modal ──────────────────────────────────────────────

function CreateLabModal({ onClose, onCreated }) {
  const [patients, setPatients] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [loadingPrereqs, setLoadingPrereqs] = useState(true);
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [catSearch, setCatSearch] = useState('');
  const [form, setForm] = useState({ testName: '', testCode: '', category: 'General', priority: 'Routine', clinicalNotes: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([
      doctorService.getPatients({ limit: 200 }).catch(() => ({ data: { data: { patients: [] } } })),
      doctorService.getLabTestCatalog({}).catch(() => ({ data: { data: { tests: [] } } })),
    ]).then(([patRes, catRes]) => {
      setPatients(patRes.data?.data?.patients || patRes.data?.patients || []);
      setCatalog(catRes.data?.data?.tests || catRes.data?.tests || []);
    }).finally(() => setLoadingPrereqs(false));
  }, []);

  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients.slice(0, 30);
    const q = patientSearch.toLowerCase();
    return patients.filter((p) => (p.name || '').toLowerCase().includes(q) || (p.patientId || '').toLowerCase().includes(q)).slice(0, 30);
  }, [patients, patientSearch]);

  const filteredCatalog = useMemo(() => {
    if (!catSearch.trim()) return [];
    const q = catSearch.toLowerCase();
    return catalog.filter((t) => t.testName.toLowerCase().includes(q) || (t.testCode || '').toLowerCase().includes(q)).slice(0, 40);
  }, [catalog, catSearch]);

  const handleSelectCatalogTest = (t) => {
    setForm((f) => ({ ...f, testName: t.testName, testCode: t.testCode || '', category: t.category || 'General' }));
    setCatSearch('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(null);
    if (!selectedPatient) { setError('Please select a patient.'); return; }
    if (!form.testName.trim()) { setError('Test name is required.'); return; }
    setSubmitting(true);
    try {
      await doctorService.createLabInvestigation({
        patientId: selectedPatient.id || selectedPatient._id || selectedPatient.patientMongoId,
        testName: form.testName.trim(), testCode: form.testCode.trim(),
        category: form.category, priority: form.priority, clinicalNotes: form.clinicalNotes.trim(),
      });
      onCreated?.(); onClose();
    } catch (err) { setError(err.message || 'Failed to submit request.'); }
    finally { setSubmitting(false); }
  };

  return (
    <ModalOverlay onClose={onClose} title="New Laboratory Investigation Request" icon={<FlaskConical size={17} style={{ color: '#0891b2' }} />}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {loadingPrereqs ? <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>Loading prerequisites...</div> : (
          <>
            {error && <ErrorBanner msg={error} />}
            {/* Patient */}
            <div>
              <label style={labelStyle}>Patient *</label>
              {selectedPatient ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.55rem 0.8rem', border: '1px solid rgba(8,145,178,0.4)', borderRadius: 7, background: 'rgba(8,145,178,0.05)' }}>
                  <div style={{ fontSize: '0.83rem' }}><strong>{selectedPatient.name}</strong><span style={{ marginLeft: 8, color: '#0891b2', fontSize: '0.78rem' }}>{selectedPatient.patientId}</span></div>
                  <button type="button" onClick={() => setSelectedPatient(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={15} /></button>
                </div>
              ) : (
                <div>
                  <input type="text" placeholder="Search patient..." value={patientSearch} onChange={(e) => setPatientSearch(e.target.value)} className="form-input" style={{ fontSize: '0.82rem' }} />
                  {filteredPatients.length > 0 && (
                    <div style={{ border: '1px solid var(--border-color)', borderRadius: 7, overflow: 'hidden', maxHeight: 150, overflowY: 'auto', marginTop: 4 }}>
                      {filteredPatients.map((p) => (
                        <button key={p.id || p._id} type="button" onClick={() => { setSelectedPatient(p); setPatientSearch(''); }} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '0.45rem 0.75rem', fontSize: '0.8rem', background: 'var(--bg-card)', border: 'none', cursor: 'pointer', borderBottom: '1px solid var(--border-color)' }}>
                          <strong>{p.name}</strong><span style={{ color: '#0891b2', marginLeft: 6 }}>{p.patientId}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {patients.length === 0 && <p style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', margin: '0.3rem 0 0' }}>No patients found. Patients appear after at least one appointment or consultation.</p>}
                </div>
              )}
            </div>
            {/* Catalog Search */}
            <div>
              <label style={labelStyle}>Search Test Catalog</label>
              <input type="text" placeholder="Search test name or code..." value={catSearch} onChange={(e) => setCatSearch(e.target.value)} className="form-input" style={{ fontSize: '0.82rem' }} />
              {catSearch.trim() && filteredCatalog.length > 0 && (
                <div style={{ border: '1px solid var(--border-color)', borderRadius: 7, overflow: 'hidden', maxHeight: 140, overflowY: 'auto', marginTop: 4 }}>
                  {filteredCatalog.map((t) => (
                    <button key={t._id || t.testCode} type="button" onClick={() => handleSelectCatalogTest(t)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '0.4rem 0.75rem', fontSize: '0.79rem', background: 'var(--bg-card)', border: 'none', cursor: 'pointer', borderBottom: '1px solid var(--border-color)' }}>
                      <strong>{t.testName}</strong>{t.testCode && <span style={{ color: '#0891b2', marginLeft: 6 }}>[{t.testCode}]</span>}<span style={{ color: 'var(--text-secondary)', marginLeft: 8, fontSize: '0.73rem' }}>{t.category}</span>
                    </button>
                  ))}
                </div>
              )}
              {catSearch.trim() && filteredCatalog.length === 0 && <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0' }}>No tests found. Enter test name manually below.</p>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={labelStyle}>Test Name *</label>
                <input type="text" required value={form.testName} onChange={(e) => setForm((f) => ({ ...f, testName: e.target.value }))} placeholder="e.g. Complete Blood Count" className="form-input" style={{ fontSize: '0.82rem' }} />
              </div>
              <div>
                <label style={labelStyle}>Test Code</label>
                <input type="text" value={form.testCode} onChange={(e) => setForm((f) => ({ ...f, testCode: e.target.value }))} placeholder="e.g. CBC" className="form-input" style={{ fontSize: '0.82rem' }} />
              </div>
              <div>
                <label style={labelStyle}>Category</label>
                <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="form-input" style={{ fontSize: '0.82rem' }}>
                  {LAB_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Priority</label>
                <select value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))} className="form-input" style={{ fontSize: '0.82rem' }}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label style={labelStyle}>Clinical Indication / Notes</label>
              <textarea rows={2} value={form.clinicalNotes} onChange={(e) => setForm((f) => ({ ...f, clinicalNotes: e.target.value }))} placeholder="Reason for test, clinical context..." className="form-input" style={{ resize: 'vertical', fontSize: '0.82rem' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" onClick={onClose} style={cancelBtnStyle}>Cancel</button>
              <button type="submit" disabled={submitting} style={submitBtnStyle}>{submitting ? 'Submitting...' : 'Submit Lab Request'}</button>
            </div>
          </>
        )}
      </form>
    </ModalOverlay>
  );
}

// ── Create Radiology Modal ────────────────────────────────────────

function CreateRadiologyModal({ onClose, onCreated }) {
  const [patients, setPatients] = useState([]);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [form, setForm] = useState({ examinationName: '', modality: 'X-Ray', bodyPart: '', clinicalIndication: '', priority: 'Routine' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    doctorService.getPatients({ limit: 200 }).then((res) => {
      setPatients(res.data?.data?.patients || res.data?.patients || []);
    }).catch(() => setPatients([])).finally(() => setLoadingPatients(false));
  }, []);

  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients.slice(0, 30);
    const q = patientSearch.toLowerCase();
    return patients.filter((p) => (p.name || '').toLowerCase().includes(q) || (p.patientId || '').toLowerCase().includes(q)).slice(0, 30);
  }, [patients, patientSearch]);

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(null);
    if (!selectedPatient) { setError('Please select a patient.'); return; }
    if (!form.examinationName.trim()) { setError('Examination name is required.'); return; }
    setSubmitting(true);
    try {
      await doctorService.createRadiologyInvestigation({
        patientId: selectedPatient.id || selectedPatient._id || selectedPatient.patientMongoId,
        examinationName: form.examinationName.trim(), modality: form.modality,
        bodyPart: form.bodyPart.trim(), clinicalIndication: form.clinicalIndication.trim(), priority: form.priority,
      });
      onCreated?.(); onClose();
    } catch (err) { setError(err.message || 'Failed to submit request.'); }
    finally { setSubmitting(false); }
  };

  return (
    <ModalOverlay onClose={onClose} title="New Radiology / Imaging Request" icon={<Activity size={17} style={{ color: '#7c3aed' }} />}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {error && <ErrorBanner msg={error} />}
        <div>
          <label style={labelStyle}>Patient *</label>
          {loadingPatients && <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Loading patients...</p>}
          {selectedPatient ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.55rem 0.8rem', border: '1px solid rgba(124,58,237,0.4)', borderRadius: 7, background: 'rgba(124,58,237,0.05)' }}>
              <div style={{ fontSize: '0.83rem' }}><strong>{selectedPatient.name}</strong><span style={{ marginLeft: 8, color: '#7c3aed', fontSize: '0.78rem' }}>{selectedPatient.patientId}</span></div>
              <button type="button" onClick={() => setSelectedPatient(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={15} /></button>
            </div>
          ) : (
            <div>
              <input type="text" placeholder="Search patient..." value={patientSearch} onChange={(e) => setPatientSearch(e.target.value)} className="form-input" style={{ fontSize: '0.82rem' }} />
              {filteredPatients.length > 0 && (
                <div style={{ border: '1px solid var(--border-color)', borderRadius: 7, overflow: 'hidden', maxHeight: 140, overflowY: 'auto', marginTop: 4 }}>
                  {filteredPatients.map((p) => (
                    <button key={p.id || p._id} type="button" onClick={() => { setSelectedPatient(p); setPatientSearch(''); }} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '0.45rem 0.75rem', fontSize: '0.8rem', background: 'var(--bg-card)', border: 'none', cursor: 'pointer', borderBottom: '1px solid var(--border-color)' }}>
                      <strong>{p.name}</strong><span style={{ color: '#7c3aed', marginLeft: 6 }}>{p.patientId}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div>
            <label style={labelStyle}>Examination Name *</label>
            <input type="text" required value={form.examinationName} onChange={(e) => setForm((f) => ({ ...f, examinationName: e.target.value }))} placeholder="e.g. Chest X-Ray PA View" className="form-input" style={{ fontSize: '0.82rem' }} />
          </div>
          <div>
            <label style={labelStyle}>Modality</label>
            <select value={form.modality} onChange={(e) => setForm((f) => ({ ...f, modality: e.target.value }))} className="form-input" style={{ fontSize: '0.82rem' }}>
              {RADIOLOGY_MODALITIES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Body Part</label>
            <input type="text" value={form.bodyPart} onChange={(e) => setForm((f) => ({ ...f, bodyPart: e.target.value }))} placeholder="e.g. Chest, Abdomen, Knee" className="form-input" style={{ fontSize: '0.82rem' }} />
          </div>
          <div>
            <label style={labelStyle}>Priority</label>
            <select value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))} className="form-input" style={{ fontSize: '0.82rem' }}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label style={labelStyle}>Clinical Indication</label>
          <textarea rows={2} value={form.clinicalIndication} onChange={(e) => setForm((f) => ({ ...f, clinicalIndication: e.target.value }))} placeholder="Reason for imaging, relevant clinical history..." className="form-input" style={{ resize: 'vertical', fontSize: '0.82rem' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" onClick={onClose} style={cancelBtnStyle}>Cancel</button>
          <button type="submit" disabled={submitting} style={{ ...submitBtnStyle, background: '#7c3aed' }}>{submitting ? 'Submitting...' : 'Submit Imaging Request'}</button>
        </div>
      </form>
    </ModalOverlay>
  );
}

// ── Main Investigations Tab ───────────────────────────────────────

export default function DoctorInvestigationsTab({ onNavigateTab, onOpenPatientRecord }) {
  const [investigations, setInvestigations] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, pages: 1 });

  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [showNewLabModal, setShowNewLabModal] = useState(false);
  const [showNewRadModal, setShowNewRadModal] = useState(false);
  const [detailId, setDetailId] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 320);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchSummary = useCallback(async () => {
    try {
      const res = await doctorService.getInvestigationsSummary();
      setSummary(res.data?.data || res.data || null);
    } catch { /* non-blocking */ }
  }, []);

  const fetchInvestigations = useCallback(async (page = 1, isSilent = false) => {
    if (!isSilent) setLoading(true);
    setError(null);
    try {
      const params = { page, limit: 20 };
      if (typeFilter !== 'all') params.type = typeFilter;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (priorityFilter !== 'all') params.priority = priorityFilter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;

      const res = await doctorService.getInvestigations(params);
      const d = res.data?.data || res.data || {};
      setInvestigations(d.investigations || []);
      if (d.pagination) setPagination(d.pagination);
    } catch (err) {
      setError(err.message || 'Unable to load investigations.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [typeFilter, statusFilter, priorityFilter, debouncedSearch, dateFrom, dateTo]);

  useEffect(() => { fetchInvestigations(1); }, [fetchInvestigations]);
  useEffect(() => { fetchSummary(); }, [fetchSummary]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchInvestigations(pagination.page, true);
    fetchSummary();
  };

  const handleClearFilters = () => {
    setTypeFilter('all'); setStatusFilter('all'); setPriorityFilter('all');
    setSearchQuery(''); setDateFrom(''); setDateTo('');
  };

  const hasActiveFilters = typeFilter !== 'all' || statusFilter !== 'all' || priorityFilter !== 'all' || debouncedSearch || dateFrom || dateTo;
  const statusOptions = typeFilter === 'radiology' ? RAD_STATUS_LIST : LAB_STATUS_LIST;
  const criticalCount = summary?.combined?.criticalUnacknowledged ?? 0;

  return (
    <div className="doctor-workspace" style={{ paddingTop: 0 }}>
      {/* Breadcrumb */}
      <nav style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <button type="button" onClick={() => onNavigateTab?.('dashboard')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#0891b2', fontSize: '0.78rem', padding: 0 }}>
          Clinical Workspace
        </button>
        <ChevronRight size={13} />
        <span>Investigations</span>
      </nav>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Microscope size={22} style={{ color: '#0891b2' }} /> Investigations
          </h1>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Laboratory and radiology investigations ordered by you — request, track, and review results.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" onClick={() => setShowNewLabModal(true)} className="btn btn--outline btn--sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', borderColor: 'rgba(8,145,178,0.4)', color: '#0891b2' }}>
            <Plus size={14} /> Lab Request
          </button>
          <button type="button" onClick={() => setShowNewRadModal(true)} className="btn btn--outline btn--sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', borderColor: 'rgba(124,58,237,0.4)', color: '#7c3aed' }}>
            <Plus size={14} /> Imaging Request
          </button>
        </div>
      </div>

      {/* Critical Banner */}
      {criticalCount > 0 && (
        <div style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.35)', borderRadius: 10, padding: '0.8rem 1.1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <AlertTriangle size={18} style={{ color: '#dc2626', flexShrink: 0 }} />
          <div>
            <strong style={{ color: '#dc2626', fontSize: '0.875rem' }}>{criticalCount} Critical Result{criticalCount !== 1 ? 's' : ''} Require Immediate Acknowledgement</strong>
            <div style={{ fontSize: '0.78rem', color: '#b91c1c', marginTop: '0.1rem' }}>Open each critical investigation to review and acknowledge the result.</div>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
        <KpiCard label="Total" value={summary?.combined?.total} icon={Microscope} iconBg="rgba(8,145,178,0.1)" iconColor="#0891b2" />
        <KpiCard label="Pending" value={summary?.combined?.pending} icon={Clock} iconBg="rgba(245,158,11,0.1)" iconColor="#d97706" onClick={() => { setStatusFilter('Pending'); setTypeFilter('all'); }} />
        <KpiCard label="In Progress" value={summary?.combined?.inProgress} icon={Activity} iconBg="rgba(37,99,235,0.1)" iconColor="#2563eb" />
        <KpiCard label="Results Ready" value={summary?.combined?.resultsReady} icon={CheckCircle2} iconBg="rgba(5,150,105,0.1)" iconColor="#059669" onClick={() => { setStatusFilter('Verified'); setTypeFilter('all'); }} />
        <KpiCard label="Completed" value={summary?.combined?.completed} icon={Check} iconBg="rgba(5,150,105,0.08)" iconColor="#059669" />
        <KpiCard label="Critical Unacknowledged" value={criticalCount} icon={AlertTriangle} iconBg="rgba(220,38,38,0.1)" iconColor="#dc2626" highlight={criticalCount > 0} />
      </section>

      {/* Filters */}
      <div className="doc-panel" style={{ padding: '0.85rem 1rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 180 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search patient, test name, request ID..." style={{ width: '100%', padding: '0.42rem 0.6rem 0.42rem 2rem', border: '1px solid var(--border-color)', borderRadius: 7, fontSize: '0.8rem', background: 'var(--bg-card)', color: 'var(--text-primary)', boxSizing: 'border-box' }} />
          </div>
          <div style={{ display: 'flex', gap: '0.35rem' }}>
            {[['all', 'All'], ['lab', 'Laboratory'], ['radiology', 'Imaging']].map(([val, lbl]) => (
              <button key={val} onClick={() => { setTypeFilter(val); setStatusFilter('all'); }}
                style={{ padding: '0.32rem 0.75rem', borderRadius: 20, fontSize: '0.77rem', fontWeight: 600, border: typeFilter === val ? '1px solid #0891b2' : '1px solid var(--border-color)', background: typeFilter === val ? 'rgba(8,145,178,0.1)' : 'var(--bg-card)', color: typeFilter === val ? '#0891b2' : 'var(--text-secondary)', cursor: 'pointer' }}>
                {lbl}
              </button>
            ))}
          </div>
          <button onClick={() => setShowFilters((v) => !v)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.35rem 0.75rem', borderRadius: 7, fontSize: '0.78rem', cursor: 'pointer', border: '1px solid var(--border-color)', background: showFilters ? 'rgba(8,145,178,0.06)' : 'var(--bg-card)', color: showFilters ? '#0891b2' : 'var(--text-secondary)' }}>
            <Filter size={13} /> Filters {hasActiveFilters && <span style={{ background: '#0891b2', color: '#fff', borderRadius: 10, padding: '0 5px', fontSize: '0.65rem' }}>ON</span>}
          </button>
          {hasActiveFilters && <button onClick={handleClearFilters} style={{ fontSize: '0.77rem', color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', padding: '0.35rem 0.5rem' }}>Clear filters</button>}
        </div>
        {showFilters && (
          <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', paddingTop: '0.75rem', borderTop: '1px solid var(--border-color)' }}>
            <div style={{ flex: '1 1 140px' }}>
              <label style={labelStyle}>Status</label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="form-input" style={{ fontSize: '0.8rem', padding: '0.35rem' }}>
                <option value="all">All statuses</option>
                {statusOptions.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div style={{ flex: '1 1 120px' }}>
              <label style={labelStyle}>Priority</label>
              <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="form-input" style={{ fontSize: '0.8rem', padding: '0.35rem' }}>
                <option value="all">All priorities</option>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div style={{ flex: '1 1 130px' }}>
              <label style={labelStyle}>From Date</label>
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="form-input" style={{ fontSize: '0.8rem', padding: '0.35rem' }} />
            </div>
            <div style={{ flex: '1 1 130px' }}>
              <label style={labelStyle}>To Date</label>
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="form-input" style={{ fontSize: '0.8rem', padding: '0.35rem' }} />
            </div>
          </div>
        )}
      </div>

      {/* Table Panel */}
      <div className="doc-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={16} style={{ color: '#0891b2' }} />
            <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>Investigations</span>
            <span style={{ background: 'rgba(8,145,178,0.1)', color: '#0891b2', borderRadius: 12, padding: '0.1rem 0.5rem', fontSize: '0.75rem', fontWeight: 600 }}>{pagination.total}</span>
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Page {pagination.page} of {pagination.pages}</span>
        </div>

        {error && (
          <div style={{ padding: '1rem', display: 'flex', gap: '0.5rem', alignItems: 'center', color: '#dc2626', fontSize: '0.83rem', background: 'rgba(220,38,38,0.04)' }}>
            <AlertCircle size={16} /> {error}
            <button onClick={() => fetchInvestigations(1)} style={{ marginLeft: 'auto', background: 'none', border: '1px solid rgba(220,38,38,0.3)', borderRadius: 6, color: '#dc2626', padding: '0.2rem 0.55rem', fontSize: '0.75rem', cursor: 'pointer' }}>Retry</button>
          </div>
        )}

        {loading && (
          <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--text-secondary)' }}>
            <div className="spinner" style={{ margin: '0 auto 0.75rem' }} />
            <p style={{ margin: 0, fontSize: '0.85rem' }}>Loading investigations...</p>
          </div>
        )}

        {!loading && !error && investigations.length === 0 && (
          <div className="doc-empty-state" style={{ padding: '3rem 1.5rem' }}>
            <Microscope size={38} />
            <h4>No Investigations Found</h4>
            <p>{hasActiveFilters ? 'No investigations match the current filters.' : 'No investigation orders found. Use the buttons above to create a new lab or imaging request.'}</p>
            {hasActiveFilters && <button onClick={handleClearFilters} className="btn btn--outline btn--sm" style={{ marginTop: '0.75rem' }}>Clear Filters</button>}
          </div>
        )}

        {!loading && investigations.length > 0 && (
          <div className="doc-table-container">
            <table className="doc-table">
              <thead>
                <tr>
                  <th style={{ minWidth: 125 }}>Request ID</th>
                  <th>Patient</th>
                  <th>Test / Examination</th>
                  <th style={{ minWidth: 85 }}>Type</th>
                  <th style={{ minWidth: 80 }}>Priority</th>
                  <th style={{ minWidth: 100 }}>Status</th>
                  <th style={{ minWidth: 95 }}>Date</th>
                  <th style={{ minWidth: 75 }}>Results</th>
                  <th style={{ textAlign: 'right', minWidth: 80 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {investigations.map((inv) => (
                  <tr key={inv.id} style={{ background: inv.isCritical && !inv.criticalAcknowledged ? 'rgba(220,38,38,0.03)' : undefined }}>
                    <td>
                      <span style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: '#0891b2', fontWeight: 600, whiteSpace: 'nowrap', display: 'inline-block', lineHeight: 1.4 }}>
                        {inv.requestId || '#' + String(inv.id).slice(-6).toUpperCase()}
                      </span>
                      {inv.isCritical && !inv.criticalAcknowledged && (
                        <div style={{ marginTop: 2 }}>
                          <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#dc2626', background: 'rgba(220,38,38,0.1)', borderRadius: 10, padding: '0 4px' }}>CRITICAL</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <div
                        onClick={() => {
                          if (onOpenPatientRecord && inv.patientMongoId) {
                            onOpenPatientRecord(inv.patientMongoId);
                          }
                        }}
                        style={{
                          fontWeight: 600,
                          fontSize: '0.83rem',
                          cursor: onOpenPatientRecord && inv.patientMongoId ? 'pointer' : 'default',
                          color: onOpenPatientRecord && inv.patientMongoId ? 'var(--color-primary, #0284c7)' : 'inherit',
                        }}
                        title={onOpenPatientRecord && inv.patientMongoId ? 'Open patient clinical record' : undefined}
                      >
                        {inv.patientName}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{inv.patientId} • {inv.patientGender}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500, fontSize: '0.82rem' }}>{inv.testName}</div>
                      <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>{inv.category}</div>
                    </td>
                    <td>
                      <span style={{ display: 'inline-block', padding: '0.15rem 0.5rem', borderRadius: 12, fontSize: '0.7rem', fontWeight: 600, background: inv.investigationType === 'lab' ? 'rgba(8,145,178,0.1)' : 'rgba(124,58,237,0.1)', color: inv.investigationType === 'lab' ? '#0891b2' : '#7c3aed' }}>
                        {inv.investigationType === 'lab' ? 'Lab' : 'Imaging'}
                      </span>
                    </td>
                    <td><PriorityBadge priority={inv.priority} /></td>
                    <td><StatusBadge status={inv.status} /></td>
                    <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{fmtDate(inv.requestDate)}</td>
                    <td>
                      {inv.resultsAvailable
                        ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', fontWeight: 600, color: '#059669' }}><CheckCircle2 size={13} /> Ready</span>
                        : <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Pending</span>}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button type="button" onClick={() => setDetailId(inv.id)} className="btn btn--outline btn--sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.74rem', padding: '0.25rem 0.55rem' }}>
                        <Eye size={13} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && pagination.pages > 1 && (
          <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Showing {Math.min((pagination.page - 1) * pagination.limit + 1, pagination.total)}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
            </span>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <button onClick={() => fetchInvestigations(pagination.page - 1)} disabled={pagination.page <= 1} className="btn btn--outline btn--sm" style={{ padding: '0.25rem 0.5rem' }}><ChevronLeft size={15} /></button>
              {Array.from({ length: pagination.pages }, (_, i) => i + 1).filter((p) => Math.abs(p - pagination.page) <= 2).map((p) => (
                <button key={p} onClick={() => fetchInvestigations(p)} className="btn btn--sm" style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem', background: p === pagination.page ? '#0891b2' : 'var(--bg-card)', color: p === pagination.page ? '#fff' : 'var(--text-secondary)', border: '1px solid var(--border-color)' }}>{p}</button>
              ))}
              <button onClick={() => fetchInvestigations(pagination.page + 1)} disabled={pagination.page >= pagination.pages} className="btn btn--outline btn--sm" style={{ padding: '0.25rem 0.5rem' }}><ChevronRight size={15} /></button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {showNewLabModal && <CreateLabModal onClose={() => setShowNewLabModal(false)} onCreated={() => { fetchInvestigations(1, true); fetchSummary(); }} />}
      {showNewRadModal && <CreateRadiologyModal onClose={() => setShowNewRadModal(false)} onCreated={() => { fetchInvestigations(1, true); fetchSummary(); }} />}
      {detailId && (
        <InvestigationDetailPanel
          id={detailId}
          onClose={() => setDetailId(null)}
          onOpenPatientRecord={onOpenPatientRecord}
          onAcknowledgeCritical={() => { fetchInvestigations(pagination.page, true); fetchSummary(); }}
          onCancel={() => { fetchInvestigations(pagination.page, true); fetchSummary(); }}
        />
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
