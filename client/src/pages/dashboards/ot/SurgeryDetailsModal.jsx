/**
 * Surgery Details Modal
 * 
 * Comprehensive 7-tab surgical case overview:
 * 1. Overview & Key Metrics
 * 2. Patient Demographics & Clinical Alerts
 * 3. Procedure & Speciality Info
 * 4. Operating Theatre & Equipment
 * 5. Surgical Team Roster
 * 6. WHO Pre-operative Readiness Checklist
 * 7. Activity History, Rescheduling Logs & Audit Trail
 */

import React, { useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  User,
  ShieldCheck,
  Scissors,
  Bed,
  Users,
  CheckCircle2,
  AlertTriangle,
  History,
  FileText,
  RotateCcw,
  Sparkles,
  Layers,
  HeartPulse
} from 'lucide-react';

export default function SurgeryDetailsModal({
  isOpen,
  surgery,
  onClose,
  onReschedule,
  onChecklist,
  onStatusChange,
  onCancel,
  onPostpone
}) {
  const [activeTab, setActiveTab] = useState('overview');

  if (!isOpen || !surgery) return null;

  const pt = surgery.patient || {};
  const chk = surgery.preOpChecklist || {};
  const isCancelled = surgery.status === 'cancelled';
  const isCompleted = surgery.status === 'completed' || surgery.status === 'closed';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.7)',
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
          width: '100%',
          maxWidth: '850px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1.25rem 1.75rem',
            borderBottom: '1px solid #f1f5f9',
            background: '#fafafa',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: '10px',
                background: '#e0f2fe',
                color: '#0891b2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <HeartPulse size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.9rem', color: '#0f172a' }}>
                  {surgery.bookingId || surgery.bookingCode}
                </span>
                <span className={`ot-badge ot-badge--${surgery.status}`}>
                  {surgery.status?.replace('_', ' ')}
                </span>
                <span className={`ot-badge-priority ot-priority--${surgery.priority}`}>
                  {surgery.priority}
                </span>
              </div>
              <h2 style={{ margin: '0.15rem 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                {surgery.procedureName}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid #e2e8f0',
            background: '#ffffff',
            overflowX: 'auto',
          }}
        >
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'patient', label: 'Patient Information' },
            { id: 'procedure', label: 'Procedure & OT' },
            { id: 'team', label: 'Surgical Team' },
            { id: 'checklist', label: `Checklist (${chk.completionPercentage || 0}%)` },
            { id: 'history', label: 'History & Timeline' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              style={{
                padding: '0.75rem 1.15rem',
                fontSize: '0.8rem',
                fontWeight: activeTab === t.id ? 700 : 500,
                color: activeTab === t.id ? '#0891b2' : '#64748b',
                borderBottom: activeTab === t.id ? '2px solid #0891b2' : '2px solid transparent',
                background: 'transparent',
                borderTop: 'none',
                borderLeft: 'none',
                borderRight: 'none',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content Body */}
        <div style={{ overflowY: 'auto', padding: '1.5rem 1.75rem', flex: 1, fontSize: '0.82rem' }}>
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.85rem' }}>
                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Scheduled Slot</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                    {surgery.scheduledStartTime} - {surgery.scheduledEndTime}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>📅 {surgery.scheduledDateStr}</div>
                </div>

                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Operating Suite</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0891b2', marginTop: '0.2rem' }}>
                    {surgery.theatreCode || 'OT-01'}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>{surgery.theatreName || surgery.operationTheatre?.name}</div>
                </div>

                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Duration</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                    {surgery.expectedDurationMinutes || 120} mins
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>Estimated</div>
                </div>

                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Pre-op Status</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: chk.overallReadiness === 'ready' ? '#059669' : '#d97706', marginTop: '0.2rem' }}>
                    {chk.completionPercentage || 0}% Complete
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>{chk.overallReadiness === 'ready' ? 'WHO Ready' : 'Incomplete'}</div>
                </div>
              </div>

              {/* Patient and Procedure Quick Preview */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#ffffff' }}>
                  <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>Patient Highlights</h4>
                  <div>Name: <strong>{surgery.patientName || `${pt.firstName} ${pt.lastName}`}</strong></div>
                  <div>MRN: <span style={{ fontFamily: 'monospace' }}>{pt.mrn || surgery.patientId}</span></div>
                  <div>Demographics: {surgery.patientGender || pt.gender}, {surgery.patientAge || pt.age || 'N/A'} years</div>
                  {pt.allergies?.length > 0 && (
                    <div style={{ marginTop: '0.35rem', color: '#b91c1c', fontWeight: 700 }}>
                      ⚠️ Allergies: {pt.allergies.join(', ')}
                    </div>
                  )}
                </div>

                <div style={{ padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#ffffff' }}>
                  <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>Surgical Lead & Specialty</h4>
                  <div>Lead Surgeon: <strong>Dr. {surgery.leadSurgeonName || surgery.leadSurgeon?.lastName}</strong></div>
                  <div>Specialty: <strong>{surgery.department || surgery.specialty || 'General Surgery'}</strong></div>
                  <div>Anesthesia: <strong>{surgery.anesthesiaType}</strong></div>
                  <div>Anesthetist: <strong>{surgery.anesthetistName || 'Pending'}</strong></div>
                </div>
              </div>

              {/* Cancellation / Postponement reason if applicable */}
              {(surgery.cancellationReason || surgery.postponementReason) && (
                <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>
                  <strong>{surgery.status === 'cancelled' ? 'Cancellation Reason' : 'Postponement Reason'}: </strong>
                  {surgery.cancellationReason || surgery.postponementReason}
                </div>
              )}

              {/* Notes */}
              {surgery.notes && (
                <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <strong style={{ display: 'block', color: '#0f172a', marginBottom: '0.2rem' }}>Scheduling Notes:</strong>
                  <span style={{ color: '#475569', whiteSpace: 'pre-wrap' }}>{surgery.notes}</span>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PATIENT INFORMATION */}
          {activeTab === 'patient' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
                <div style={{ padding: '1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.88rem', color: '#0f172a' }}>Personal Demographics</h4>
                  <p style={{ margin: '0.25rem 0' }}>Full Name: <strong>{surgery.patientName || `${pt.firstName} ${pt.lastName}`}</strong></p>
                  <p style={{ margin: '0.25rem 0' }}>MRN / Patient ID: <strong>{pt.mrn || surgery.patientId}</strong></p>
                  <p style={{ margin: '0.25rem 0' }}>Gender / Age: <strong>{surgery.patientGender || pt.gender}, {surgery.patientAge || pt.age} years</strong></p>
                  <p style={{ margin: '0.25rem 0' }}>Blood Group: <strong>{pt.bloodGroup || 'Not typed'}</strong></p>
                  <p style={{ margin: '0.25rem 0' }}>Phone: <strong>{pt.phone || 'N/A'}</strong></p>
                  <p style={{ margin: '0.25rem 0' }}>Email: <strong>{pt.email || 'N/A'}</strong></p>
                </div>

                <div style={{ padding: '1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.88rem', color: '#0f172a' }}>Admission / IPD Status</h4>
                  {surgery.admission ? (
                    <div>
                      <p style={{ margin: '0.25rem 0' }}>Status: <span style={{ color: '#059669', fontWeight: 700 }}>Active Inpatient</span></p>
                      <p style={{ margin: '0.25rem 0' }}>Admission Code: <strong>{surgery.admission.admissionNumber || surgery.admissionId}</strong></p>
                      <p style={{ margin: '0.25rem 0' }}>Ward / Bed: <strong>{surgery.admission.ward || 'Surgical Ward'}, Bed {surgery.admission.bed || 'Assigned'}</strong></p>
                      <p style={{ margin: '0.25rem 0' }}>Primary Diagnosis: <strong>{surgery.admission.diagnosis || 'Surgical Admission'}</strong></p>
                    </div>
                  ) : (
                    <div>
                      <p style={{ margin: '0.25rem 0' }}>Status: <strong>Outpatient / Day Care Surgery</strong></p>
                      <p style={{ margin: '0.25rem 0', color: '#64748b' }}>Patient is arriving on day of surgery.</p>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ padding: '1rem', borderRadius: '10px', background: '#fff1f2', border: '1px solid #fecdd3' }}>
                <h4 style={{ margin: '0 0 0.35rem 0', fontSize: '0.85rem', color: '#9f1239' }}>Clinical Allergy & Safety Alerts</h4>
                {pt.allergies?.length > 0 ? (
                  <div style={{ color: '#be123c', fontWeight: 600 }}>
                    Patient has reported severe allergies: {pt.allergies.join(', ')}
                  </div>
                ) : (
                  <div style={{ color: '#475569' }}>No known adverse drug or latex allergies recorded.</div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PROCEDURE & OT */}
          {activeTab === 'procedure' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ padding: '1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.88rem', color: '#0f172a' }}>Procedure Details</h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
                  <div>Procedure Name: <strong>{surgery.procedureName}</strong></div>
                  <div>Category: <strong>{surgery.procedureCategory || 'Elective'}</strong></div>
                  <div>Specialty / Department: <strong>{surgery.department || surgery.specialty}</strong></div>
                  <div>Priority: <strong style={{ textTransform: 'capitalize' }}>{surgery.priority}</strong></div>
                  <div>Anesthesia: <strong>{surgery.anesthesiaType}</strong></div>
                  <div>Expected Duration: <strong>{surgery.expectedDurationMinutes} mins</strong></div>
                </div>
              </div>

              <div style={{ padding: '1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.88rem', color: '#0f172a' }}>Operating Suite Assignment</h4>
                <div>Suite Name: <strong>{surgery.theatreName || surgery.operationTheatre?.name} ({surgery.theatreCode})</strong></div>
                <div>Location: <strong>{surgery.operationTheatre?.floor || '2nd Floor, Surgical Block'}, Room {surgery.operationTheatre?.roomNumber || 'Suite 201'}</strong></div>
                <div>Turnaround Buffer: <strong>{surgery.operationTheatre?.turnaroundTimeMinutes || 30} minutes</strong></div>
              </div>

              {surgery.equipmentRequired?.length > 0 && (
                <div style={{ padding: '1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.88rem', color: '#0f172a' }}>Required Equipment & Towers</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                    {surgery.equipmentRequired.map((eq, idx) => (
                      <span key={idx} className="ot-suite-tag">{eq}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SURGICAL TEAM */}
          {activeTab === 'team' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
              <div style={{ padding: '1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: '0.72rem', color: '#0891b2', fontWeight: 700, textTransform: 'uppercase' }}>Primary Lead Surgeon</span>
                <h4 style={{ margin: '0.2rem 0', fontSize: '1rem', color: '#0f172a' }}>Dr. {surgery.leadSurgeonName || surgery.leadSurgeon?.lastName}</h4>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Specialty: {surgery.leadSurgeon?.specialization || surgery.department}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Phone: {surgery.leadSurgeon?.phone || 'On File'}</div>
              </div>

              <div style={{ padding: '1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: '0.72rem', color: '#7e22ce', fontWeight: 700, textTransform: 'uppercase' }}>Assigned Anesthetist</span>
                <h4 style={{ margin: '0.2rem 0', fontSize: '1rem', color: '#0f172a' }}>
                  {surgery.anesthetistName ? `Dr. ${surgery.anesthetistName}` : 'Pending Assignment'}
                </h4>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Role: Anesthesiologist</div>
              </div>

              <div style={{ padding: '1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 700, textTransform: 'uppercase' }}>Assistant Surgeon</span>
                <h4 style={{ margin: '0.2rem 0', fontSize: '0.95rem', color: '#0f172a' }}>
                  {surgery.assistantSurgeonName ? `Dr. ${surgery.assistantSurgeonName}` : 'None Assigned'}
                </h4>
              </div>

              <div style={{ padding: '1rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: '0.72rem', color: '#d97706', fontWeight: 700, textTransform: 'uppercase' }}>Nursing & Tech Staff</span>
                <div style={{ marginTop: '0.35rem', fontSize: '0.78rem', color: '#334155' }}>
                  <div>Scrub Nurse: <strong>{surgery.scrubNurseName || 'Assigned on shift'}</strong></div>
                  <div>Circulating: <strong>{surgery.circulatingNurseName || 'Assigned on shift'}</strong></div>
                  <div>OT Tech: <strong>{surgery.otTechnicianName || 'Assigned on shift'}</strong></div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: PRE-OP CHECKLIST */}
          {activeTab === 'checklist' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.95rem', color: '#0f172a' }}>WHO Surgical Safety Checklist</h4>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Verification rate: {chk.completionPercentage || 0}% • Status: <strong>{chk.overallReadiness || 'Incomplete'}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChecklist(surgery)}
                  className="ot-btn-primary"
                  style={{ fontSize: '0.75rem', padding: '0.45rem 0.85rem' }}
                >
                  Update Checklist
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.65rem' }}>
                {[
                  { key: 'patientIdentityConfirmed', label: 'Patient Identity & Wristband Verified' },
                  { key: 'procedureAndSiteConfirmed', label: 'Surgical Site Marked & Confirmed' },
                  { key: 'surgicalConsentSigned', label: 'Surgical Consent Form Signed' },
                  { key: 'anesthesiaConsentSigned', label: 'Anesthesia Consent Form Signed' },
                  { key: 'allergiesReviewed', label: 'Allergies Reviewed & Tagged' },
                  { key: 'clinicalDocumentationReady', label: 'Chart & Clinical Records Ready' },
                  { key: 'preOpAssessmentComplete', label: 'Pre-op Medical Assessment Done' },
                  { key: 'investigationsAvailable', label: 'Lab & Imaging Results Available' },
                  { key: 'anesthesiaAssessmentClear', label: 'Anesthesia Pre-assessment Clear' },
                  { key: 'bloodCrossmatchDone', label: 'Blood Cross-match & Reserve Ready' },
                  { key: 'theatrePrepared', label: 'OT Suite Sanitized & Prepped' },
                  { key: 'equipmentVerified', label: 'Equipment & Implants Verified' },
                  { key: 'consumablesReserved', label: 'Sterile Packs & Consumables Set' },
                  { key: 'surgicalTeamAssembled', label: 'Full Surgical Team Assembled' },
                ].map((item) => {
                  const done = Boolean(chk[item.key]?.isComplete);
                  return (
                    <div
                      key={item.key}
                      style={{
                        padding: '0.65rem 0.85rem',
                        borderRadius: '8px',
                        border: done ? '1px solid #bbf7d0' : '1px solid #e2e8f0',
                        background: done ? '#f0fdf4' : '#fafafa',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span style={{ fontSize: '0.78rem', color: done ? '#166534' : '#64748b', fontWeight: done ? 600 : 500 }}>
                        {item.label}
                      </span>
                      {done ? <CheckCircle2 size={16} color="#16a34a" /> : <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Pending</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 6: HISTORY & TIMELINE */}
          {activeTab === 'history' && (
            <div>
              <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', color: '#0f172a' }}>
                Reschedule Logs & Status Lifecycle Timeline
              </h4>

              {/* Rescheduled History */}
              {surgery.rescheduledHistory?.length > 0 && (
                <div style={{ marginBottom: '1.25rem' }}>
                  <strong style={{ fontSize: '0.82rem', color: '#d97706', display: 'block', marginBottom: '0.5rem' }}>
                    📅 Rescheduling History ({surgery.rescheduledHistory.length} event):
                  </strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {surgery.rescheduledHistory.map((rh, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '0.75rem',
                          borderRadius: '8px',
                          border: '1px solid #fde68a',
                          background: '#fffbeb',
                          fontSize: '0.75rem',
                          color: '#92400e',
                        }}
                      >
                        <div>
                          Previous: <strong>{rh.previousDateStr} ({rh.previousStartTime} - {rh.previousEndTime})</strong> in <strong>{rh.previousTheatreName || 'OT'}</strong>
                        </div>
                        <div>
                          Moved to: <strong>{rh.newDateStr} ({rh.newStartTime} - {rh.newEndTime})</strong> in <strong>{rh.newTheatreName || 'OT'}</strong>
                        </div>
                        <div style={{ marginTop: '0.2rem' }}>
                          Reason: <em>"{rh.reason}"</em> — by <strong>{rh.rescheduledByName}</strong> on {new Date(rh.rescheduledAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Status History Timeline */}
              <div className="ot-timeline-list">
                {(surgery.statusHistory || []).map((sh, idx) => (
                  <div key={idx} className="ot-timeline-item">
                    <div className="ot-timeline-marker" />
                    <div className="ot-timeline-content">
                      <div className="ot-timeline-title">
                        Stage transitioned to <span style={{ textTransform: 'capitalize', color: '#0891b2' }}>{sh.status?.replace('_', ' ')}</span>
                      </div>
                      <div className="ot-timeline-meta">
                        By {sh.changerName || 'System'} • {new Date(sh.changedAt).toLocaleString()}
                      </div>
                      {sh.notes && (
                        <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: '0.2rem' }}>
                          Notes: {sh.notes}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Contextual Action Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1rem 1.75rem',
            borderTop: '1px solid #f1f5f9',
            background: '#fafafa',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {!isCancelled && !isCompleted && (
              <>
                <button
                  type="button"
                  onClick={() => { onClose(); onReschedule(surgery); }}
                  className="ot-btn-primary"
                  style={{ background: '#fef3c7', color: '#92400e', boxShadow: 'none' }}
                >
                  Reschedule
                </button>
                <button
                  type="button"
                  onClick={() => { onClose(); onChecklist(surgery); }}
                  className="ot-btn-primary"
                  style={{ background: '#ecfdf5', color: '#047857', boxShadow: 'none' }}
                >
                  Pre-op Checklist
                </button>
                <button
                  type="button"
                  onClick={() => { onClose(); onStatusChange(surgery); }}
                  className="ot-btn-primary"
                >
                  Update Stage
                </button>
              </>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {!isCancelled && !isCompleted && (
              <>
                <button
                  type="button"
                  onClick={() => { onClose(); onPostpone(surgery); }}
                  style={{
                    padding: '0.55rem 0.95rem',
                    borderRadius: '8px',
                    border: '1px solid #fed7aa',
                    background: '#fff7ed',
                    color: '#c2410c',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Postpone
                </button>
                <button
                  type="button"
                  onClick={() => { onClose(); onCancel(surgery); }}
                  style={{
                    padding: '0.55rem 0.95rem',
                    borderRadius: '8px',
                    border: '1px solid #fecaca',
                    background: '#fef2f2',
                    color: '#b91c1c',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel Surgery
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.55rem 1.15rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

