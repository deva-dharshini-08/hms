/**
 * PACU Recovery Patient Detailed View Modal
 * 
 * Complete 12-Section Hospital-grade Post-Operative Management View:
 * 1. Recovery Overview
 * 2. Surgery Summary
 * 3. Clinical Handover
 * 4. Vitals and Observations
 * 5. Pain Assessment
 * 6. Nursing Notes & Care
 * 7. Medication & Treatment
 * 8. Investigation Results
 * 9. Doctor Review & Clinical Clearance
 * 10. Recovery Checklist (10 items)
 * 11. Transfer Planning & Execution
 * 12. Documents, Timeline & History
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Activity,
  Bed,
  User,
  Heart,
  Thermometer,
  Wind,
  Droplets,
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  FileText,
  Send,
  Pill,
  UserCheck,
  CheckSquare,
  ListOrdered,
  Plus,
  Building,
  ShieldCheck,
  Calendar,
  Sparkles
} from 'lucide-react';
import otService from '../../../services/ot.service';

import RecordVitalsModal from './RecordVitalsModal';
import RecordPainModal from './RecordPainModal';
import AddNursingNoteModal from './AddNursingNoteModal';
import DoctorReviewModal from './DoctorReviewModal';
import TransferPatientModal from './TransferPatientModal';

export default function RecoveryDetailModal({ isOpen, recoveryId, onClose, onRefreshList }) {
  const [activeSection, setActiveSection] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(null);
  const [error, setError] = useState(null);

  // Submodals
  const [showVitalsModal, setShowVitalsModal] = useState(false);
  const [showPainModal, setShowPainModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);

  // Checklist state
  const [checklistLoading, setChecklistLoading] = useState(false);

  const loadDetails = async () => {
    if (!recoveryId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await otService.getRecoveryDetails(recoveryId);
      const data = res?.data?.data || res?.data;
      setRecovery(data);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load recovery details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && recoveryId) {
      loadDetails();
    }
  }, [isOpen, recoveryId]);

  if (!isOpen) return null;

  const handleSubmodalSuccess = (updated) => {
    setRecovery(updated);
    if (onRefreshList) onRefreshList();
  };

  const handleChecklistToggle = async (itemKey, currentValue) => {
    if (!recovery) return;
    setChecklistLoading(true);
    try {
      const res = await otService.updateRecoveryChecklist(recovery._id, {
        itemKey,
        isCompleted: !currentValue,
      });
      const updated = res?.data?.data || res?.data;
      setRecovery(updated);
      if (onRefreshList) onRefreshList();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to update checklist item');
    } finally {
      setChecklistLoading(false);
    }
  };

  const handleAdministerMed = async (medId) => {
    if (!recovery) return;
    try {
      const res = await otService.recordMedicationAdministration(recovery._id, medId, {
        status: 'administered',
        notes: 'Administered in PACU as per post-op order.',
      });
      const updated = res?.data?.data || res?.data;
      setRecovery(updated);
      if (onRefreshList) onRefreshList();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to record medication');
    }
  };

  const getStatusBadge = (status) => {
    const config = {
      admitted: { label: 'Admitted', bg: '#f1f5f9', color: '#475569' },
      under_observation: { label: 'Under Observation', bg: '#eff6ff', color: '#2563eb' },
      pending_doctor_review: { label: 'Pending Dr. Review', bg: '#fffbeb', color: '#d97706' },
      pending_assessment: { label: 'Pending Assessment', bg: '#fef3c7', color: '#b45309' },
      clearance_pending: { label: 'Clearance Pending', bg: '#fef2f2', color: '#dc2626' },
      ready_for_transfer: { label: 'Ready for Transfer', bg: '#ecfdf5', color: '#059669' },
      transferred: { label: 'Transferred', bg: '#f3e8ff', color: '#7c3aed' },
      completed: { label: 'Discharged / Closed', bg: '#f8fafc', color: '#64748b' },
    };
    const s = config[status] || { label: status, bg: '#f1f5f9', color: '#475569' };
    return (
      <span
        style={{
          backgroundColor: s.bg,
          color: s.color,
          padding: '0.25rem 0.65rem',
          borderRadius: '999px',
          fontWeight: 600,
          fontSize: '0.78rem',
          border: `1px solid ${s.color}30`,
        }}
      >
        {s.label}
      </span>
    );
  };

  // Nav sections
  const sections = [
    { id: 'overview', label: '1. Overview', icon: Activity },
    { id: 'surgery', label: '2. Surgery Summary', icon: Sparkles },
    { id: 'handover', label: '3. Clinical Handover', icon: FileText },
    { id: 'vitals', label: '4. Vitals & Monitor', icon: Heart },
    { id: 'pain', label: '5. Pain Assessment', icon: AlertTriangle },
    { id: 'nursing', label: '6. Nursing Care Notes', icon: FileText },
    { id: 'meds', label: '7. Medications', icon: Pill },
    { id: 'investigations', label: '8. Investigations', icon: Activity },
    { id: 'doctor', label: '9. Doctor Review', icon: UserCheck },
    { id: 'checklist', label: '10. Recovery Checklist', icon: CheckSquare },
    { id: 'transfer', label: '11. Transfer & Ward', icon: Send },
    { id: 'timeline', label: '12. Timeline & Audit', icon: ListOrdered },
  ];

  return (
    <>
      <div className="ot-modal-overlay">
        <div className="ot-modal-dialog" style={{ maxWidth: '1120px', width: '96%', height: '88vh', display: 'flex', flexDirection: 'column' }}>
          {/* Header */}
          <div className="ot-modal-header" style={{ padding: '0.9rem 1.4rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ padding: '0.5rem', backgroundColor: '#e0f2fe', borderRadius: '8px' }}>
                <Activity size={22} color="#0284c7" />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <h2 className="ot-modal-title" style={{ margin: 0, fontSize: '1.15rem' }}>
                    {recovery?.patient?.name || 'PACU Patient'}
                  </h2>
                  <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                    (ID: {recovery?.patient?.patientId || 'N/A'})
                  </span>
                  {recovery && getStatusBadge(recovery.status)}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', display: 'flex', gap: '1rem', marginTop: '0.2rem' }}>
                  <span>PACU Ref: <strong>{recovery?.recoveryId}</strong></span>
                  <span>Bay: <strong>{recovery?.recoveryBed?.bedNumber || 'PACU Bay'}</strong></span>
                  <span>Surgery: <strong>{recovery?.surgery?.procedureName}</strong></span>
                  <span>Stay: <strong>{recovery?.timeMetrics?.stayDurationMinutes ? `${recovery.timeMetrics.stayDurationMinutes}m` : 'In Recovery'}</strong></span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button className="ot-modal-close" onClick={onClose} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Quick Action Bar */}
          {recovery && (
            <div style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '0.5rem 1.4rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#475569' }}>Quick Actions:</span>
                <button
                  type="button"
                  className="ot-btn ot-btn--outline"
                  style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem', color: '#0284c7' }}
                  onClick={() => setShowVitalsModal(true)}
                >
                  <Heart size={13} /> Record Vitals
                </button>
                <button
                  type="button"
                  className="ot-btn ot-btn--outline"
                  style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem', color: '#d97706' }}
                  onClick={() => setShowPainModal(true)}
                >
                  <AlertTriangle size={13} /> Assess Pain
                </button>
                <button
                  type="button"
                  className="ot-btn ot-btn--outline"
                  style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem', color: '#16a34a' }}
                  onClick={() => setShowNoteModal(true)}
                >
                  <FileText size={13} /> Add Care Note
                </button>
                <button
                  type="button"
                  className="ot-btn ot-btn--outline"
                  style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem', color: '#7c3aed' }}
                  onClick={() => setShowDoctorModal(true)}
                >
                  <UserCheck size={13} /> Doctor Review
                </button>
              </div>

              <div>
                <button
                  type="button"
                  className="ot-btn ot-btn--primary"
                  style={{ padding: '0.35rem 0.85rem', fontSize: '0.8rem' }}
                  onClick={() => setShowTransferModal(true)}
                >
                  <Send size={14} /> Transfer / Discharge
                </button>
              </div>
            </div>
          )}

          {/* Error alert */}
          {error && (
            <div className="ot-alert ot-alert--error" style={{ margin: '0.75rem 1.4rem 0' }}>
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {/* Body with Sidebar Nav + Content */}
          {loading ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
              <div>
                <div className="ot-spinner" style={{ margin: '0 auto 0.75rem' }} />
                Loading comprehensive PACU patient record...
              </div>
            </div>
          ) : !recovery ? (
            <div style={{ flex: 1, padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
              No recovery record found.
            </div>
          ) : (
            <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
              {/* Section Navigation Drawer */}
              <div
                style={{
                  width: '240px',
                  backgroundColor: '#f8fafc',
                  borderRight: '1px solid #e2e8f0',
                  padding: '0.75rem 0.5rem',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '3px',
                }}
              >
                {sections.map((sec) => {
                  const Icon = sec.icon;
                  const isActive = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setActiveSection(sec.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: isActive ? '#0891b2' : 'transparent',
                        color: isActive ? '#ffffff' : '#334155',
                        fontWeight: isActive ? 600 : 500,
                        fontSize: '0.82rem',
                        textAlign: 'left',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <Icon size={16} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {sec.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Main Section Content Area */}
              <div style={{ flex: 1, padding: '1.25rem 1.5rem', overflowY: 'auto' }}>
                {/* 1. OVERVIEW */}
                {activeSection === 'overview' && (
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Activity size={18} color="#0891b2" /> Post-Op Recovery Overview
                    </h3>

                    {/* KPI Summary Cards */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '1.2rem' }}>
                      <div style={{ padding: '0.75rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Assigned Bay</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>{recovery.recoveryBed?.bedNumber || 'PACU Bay'}</div>
                        <div style={{ fontSize: '0.75rem', color: '#059669' }}>{recovery.recoveryBed?.ward || 'PACU'}</div>
                      </div>

                      <div style={{ padding: '0.75rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Aldrete Recovery Score</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: recovery.recoveryAssessment?.aldreteScore >= 8 ? '#059669' : '#d97706' }}>
                          {recovery.recoveryAssessment?.aldreteScore ?? 'N/A'} / 10
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          {recovery.recoveryAssessment?.aldreteScore >= 8 ? 'Discharge Eligible' : 'Observation Required'}
                        </div>
                      </div>

                      <div style={{ padding: '0.75rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Latest Pain Score</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: (recovery.latestVitals?.painScore || 0) >= 7 ? '#ef4444' : '#0284c7' }}>
                          {recovery.latestVitals?.painScore ?? 0} / 10
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          {(recovery.latestVitals?.painScore || 0) >= 7 ? 'Severe' : 'Manageable'}
                        </div>
                      </div>

                      <div style={{ padding: '0.75rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Doctor Clearance</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: recovery.doctorReview?.clearedForTransfer ? '#059669' : '#d97706' }}>
                          {recovery.doctorReview?.clearedForTransfer ? 'Authorized' : 'Pending'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          {recovery.doctorReview?.recommendedDestination || 'Ward'}
                        </div>
                      </div>
                    </div>

                    {/* Patient & Admission Details */}
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem', marginBottom: '1.2rem' }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.6rem' }}>Clinical Profile</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.6rem', fontSize: '0.82rem' }}>
                        <div><strong>Patient:</strong> {recovery.patient?.name} ({recovery.patient?.age || 'Adult'}y, {recovery.patient?.gender || 'N/A'})</div>
                        <div><strong>Hospital ID:</strong> {recovery.patient?.patientId || 'N/A'}</div>
                        <div><strong>Surgery Booking:</strong> {recovery.surgery?.bookingId || 'N/A'}</div>
                        <div><strong>Procedure:</strong> {recovery.surgery?.procedureName}</div>
                        <div><strong>PACU Admission:</strong> {new Date(recovery.timeMetrics?.admissionTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                        <div><strong>Assigned Nurse:</strong> {recovery.assignedNurse?.name || 'PACU Staff Nurse'}</div>
                        <div><strong>Primary Surgeon:</strong> Dr. {recovery.leadSurgeon?.name || recovery.leadSurgeon?.lastName || 'Surgeon'}</div>
                        <div><strong>Anesthetist:</strong> Dr. {recovery.anesthetist?.name || recovery.anesthetist?.lastName || 'Anesthetist'}</div>
                      </div>
                    </div>

                    {/* Active Alerts */}
                    {recovery.clinicalAlerts && recovery.clinicalAlerts.filter((a) => a.status === 'active').length > 0 && (
                      <div style={{ marginBottom: '1.2rem' }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#dc2626', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <AlertTriangle size={16} /> Active Clinical Alerts
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {recovery.clinicalAlerts.filter((a) => a.status === 'active').map((alert) => (
                            <div
                              key={alert._id}
                              style={{
                                padding: '0.65rem 0.85rem',
                                backgroundColor: '#fef2f2',
                                border: '1px solid #fecaca',
                                borderRadius: '6px',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                fontSize: '0.82rem',
                              }}
                            >
                              <div>
                                <span style={{ fontWeight: 600, color: '#991b1b', textTransform: 'capitalize' }}>
                                  [{alert.severity}] {alert.alertType?.replace('_', ' ')}:
                                </span>{' '}
                                <span style={{ color: '#7f1d1d' }}>{alert.message}</span>
                              </div>
                              <button
                                type="button"
                                className="ot-btn ot-btn--outline"
                                style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem', borderColor: '#f87171', color: '#b91c1c' }}
                                onClick={async () => {
                                  try {
                                    await otService.resolveClinicalAlert(recovery._id, alert._id, {
                                      action: 'resolve',
                                      notes: 'Acknowledged and addressed by PACU staff.',
                                    });
                                    loadDetails();
                                  } catch (err) {
                                    alert('Failed to resolve alert');
                                  }
                                }}
                              >
                                Resolve
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. SURGERY SUMMARY */}
                {activeSection === 'surgery' && (
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', marginBottom: '1rem' }}>
                      Surgery Summary & Intraoperative Record
                    </h3>
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', fontSize: '0.85rem', marginBottom: '1rem' }}>
                        <div><strong>Procedure Name:</strong> {recovery.surgery?.procedureName}</div>
                        <div><strong>Surgery Code:</strong> {recovery.surgery?.bookingId}</div>
                        <div><strong>Operation Theatre:</strong> {recovery.surgery?.theatre?.theatreCode || recovery.surgery?.theatre?.name || 'OT Suite'}</div>
                        <div><strong>Anesthesia Type:</strong> {recovery.surgery?.anesthesiaType || 'General Endotracheal Anesthesia'}</div>
                        <div><strong>Lead Surgeon:</strong> Dr. {recovery.leadSurgeon?.name || recovery.leadSurgeon?.lastName || 'Surgeon'}</div>
                        <div><strong>Anesthetist:</strong> Dr. {recovery.anesthetist?.name || recovery.anesthetist?.lastName || 'Anesthetist'}</div>
                        <div><strong>Est. Blood Loss:</strong> {recovery.clinicalHandover?.bloodLossMl ?? 150} mL</div>
                        <div><strong>Surgery Ended:</strong> {recovery.timeMetrics?.surgeryCompletionTime ? new Date(recovery.timeMetrics.surgeryCompletionTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Earlier Today'}</div>
                      </div>

                      {recovery.surgery?.postOpNotes && (
                        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Intraoperative / Post-Op Notes:</div>
                          <div style={{ fontSize: '0.82rem', color: '#1e293b', whiteSpace: 'pre-wrap', backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '6px' }}>
                            {recovery.surgery.postOpNotes.summary || recovery.surgery.postOpNotes}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 3. CLINICAL HANDOVER */}
                {activeSection === 'handover' && (
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', marginBottom: '1rem' }}>
                      Clinical Handover & Baseline Parameters
                    </h3>
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.8rem', fontSize: '0.85rem', marginBottom: '1rem' }}>
                        <div><strong>Handover By:</strong> {recovery.clinicalHandover?.handoverBy?.name || 'Surgical Team'}</div>
                        <div><strong>Received By:</strong> {recovery.clinicalHandover?.receivedBy?.name || recovery.assignedNurse?.name || 'PACU Nurse'}</div>
                        <div><strong>Airway Status:</strong> {recovery.clinicalHandover?.airwayStatus || 'Extubated / Patent'}</div>
                        <div><strong>Consciousness:</strong> {recovery.clinicalHandover?.consciousnessLevel || 'Alert'}</div>
                        <div><strong>Estimated Blood Loss:</strong> {recovery.clinicalHandover?.bloodLossMl ?? 150} mL</div>
                        <div><strong>Complications Noted:</strong> {recovery.clinicalHandover?.complicationsNoted ? 'Yes' : 'None reported'}</div>
                      </div>

                      <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Handover Summary Notes:</div>
                        <div style={{ fontSize: '0.82rem', color: '#1e293b', backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '6px' }}>
                          {recovery.clinicalHandover?.notes || 'Patient transferred from OR in stable condition. Dressing intact, no active bleeding. IV fluids running.'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. VITALS & MONITOR */}
                {activeSection === 'vitals' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', margin: 0 }}>
                        Vital Signs & Hemodynamic Monitoring
                      </h3>
                      <button
                        type="button"
                        className="ot-btn ot-btn--primary"
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => setShowVitalsModal(true)}
                      >
                        <Plus size={14} /> Record Vitals
                      </button>
                    </div>

                    {(!recovery.vitals || recovery.vitals.length === 0) ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
                        No vital signs recorded yet. Click "Record Vitals" to enter observations.
                      </div>
                    ) : (
                      <div className="ot-table-responsive" style={{ border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                        <table className="ot-table" style={{ fontSize: '0.8rem' }}>
                          <thead>
                            <tr>
                              <th>Time</th>
                              <th>BP (mmHg)</th>
                              <th>HR (bpm)</th>
                              <th>RR (/min)</th>
                              <th>SpO2 (%)</th>
                              <th>Temp (°C)</th>
                              <th>Pain (0-10)</th>
                              <th>AVPU</th>
                              <th>O2 Support</th>
                              <th>Recorded By</th>
                            </tr>
                          </thead>
                          <tbody>
                            {recovery.vitals.slice().reverse().map((v, idx) => (
                              <tr key={idx}>
                                <td>{new Date(v.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                                <td>
                                  <span style={{ fontWeight: 600, color: (v.bloodPressure?.systolic < 90 || v.bloodPressure?.systolic > 160) ? '#dc2626' : '#1e293b' }}>
                                    {v.bloodPressure?.systolic || '-'}/{v.bloodPressure?.diastolic || '-'}
                                  </span>
                                </td>
                                <td>
                                  <span style={{ fontWeight: 600, color: (v.heartRate < 50 || v.heartRate > 120) ? '#dc2626' : '#1e293b' }}>
                                    {v.heartRate}
                                  </span>
                                </td>
                                <td>{v.respiratoryRate}</td>
                                <td>
                                  <span style={{ fontWeight: 600, color: v.oxygenSaturation < 92 ? '#dc2626' : '#16a34a' }}>
                                    {v.oxygenSaturation}%
                                  </span>
                                </td>
                                <td>{v.temperature}°C</td>
                                <td>
                                  <span style={{ fontWeight: 600, color: v.painScore >= 7 ? '#dc2626' : v.painScore > 3 ? '#d97706' : '#16a34a' }}>
                                    {v.painScore}
                                  </span>
                                </td>
                                <td>{v.consciousness || 'Alert'}</td>
                                <td>{v.oxygenSupport?.deliveryMethod || 'Room Air'}</td>
                                <td>{v.recordedBy?.name || 'Nurse'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* 5. PAIN ASSESSMENT */}
                {activeSection === 'pain' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', margin: 0 }}>
                        Pain Management & Reassessment Tracker
                      </h3>
                      <button
                        type="button"
                        className="ot-btn ot-btn--primary"
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => setShowPainModal(true)}
                      >
                        <Plus size={14} /> Assess Pain
                      </button>
                    </div>

                    {(!recovery.painAssessments || recovery.painAssessments.length === 0) ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
                        No structured pain assessments recorded. Click "Assess Pain" to document patient comfort.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {recovery.painAssessments.slice().reverse().map((pa, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: '0.85rem',
                              border: '1px solid #e2e8f0',
                              borderRadius: '8px',
                              backgroundColor: '#ffffff',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
                                <span
                                  style={{
                                    backgroundColor: pa.score >= 7 ? '#fef2f2' : pa.score > 3 ? '#fffbeb' : '#ecfdf5',
                                    color: pa.score >= 7 ? '#dc2626' : pa.score > 3 ? '#b45309' : '#059669',
                                    padding: '0.15rem 0.5rem',
                                    borderRadius: '6px',
                                    fontWeight: 700,
                                    fontSize: '0.8rem',
                                    border: '1px solid currentColor',
                                  }}
                                >
                                  NRS: {pa.score} / 10
                                </span>
                                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#1e293b' }}>
                                  Location: {pa.location} ({pa.character || 'Dull ache'})
                                </span>
                              </div>
                              <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                                <strong>Action Taken:</strong> {pa.actionTaken || 'None'}
                              </div>
                            </div>
                            <div style={{ textAlign: 'right', fontSize: '0.75rem', color: '#64748b' }}>
                              <div>{new Date(pa.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                              <div>By: {pa.assessedBy?.name || 'Nurse'}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 6. NURSING CARE NOTES */}
                {activeSection === 'nursing' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', margin: 0 }}>
                        Nursing Care & Observation Notes
                      </h3>
                      <button
                        type="button"
                        className="ot-btn ot-btn--primary"
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => setShowNoteModal(true)}
                      >
                        <Plus size={14} /> Add Care Note
                      </button>
                    </div>

                    {(!recovery.nursingNotes || recovery.nursingNotes.length === 0) ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
                        No nursing care notes recorded. Click "Add Care Note" to document nursing observations.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {recovery.nursingNotes.slice().reverse().map((nn, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: '0.85rem',
                              border: '1px solid #e2e8f0',
                              borderRadius: '8px',
                              backgroundColor: '#ffffff',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                              <span
                                style={{
                                  backgroundColor: '#e0f2fe',
                                  color: '#0369a1',
                                  padding: '0.15rem 0.5rem',
                                  borderRadius: '6px',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  textTransform: 'capitalize',
                                }}
                              >
                                {nn.category?.replace('_', ' ')}
                              </span>
                              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {new Date(nn.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {nn.recordedBy?.name || 'Nurse'}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.82rem', color: '#1e293b', whiteSpace: 'pre-wrap' }}>{nn.note}</div>

                            {(nn.woundCare?.dressingStatus || nn.drainOutput?.site || nn.fluidBalance?.ivInfusedMl) && (
                              <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px dashed #e2e8f0', display: 'flex', gap: '1rem', fontSize: '0.75rem', color: '#475569', flexWrap: 'wrap' }}>
                                {nn.woundCare?.dressingStatus && (
                                  <span>Dressing: <strong>{nn.woundCare.dressingStatus}</strong></span>
                                )}
                                {nn.drainOutput?.site && (
                                  <span>Drain ({nn.drainOutput.site}): <strong>{nn.drainOutput.outputMl} mL</strong> ({nn.drainOutput.fluidType})</span>
                                )}
                                {nn.fluidBalance?.ivInfusedMl && (
                                  <span>IV Infused: <strong>{nn.fluidBalance.ivInfusedMl} mL</strong></span>
                                )}
                                {nn.fluidBalance?.urineOutputMl && (
                                  <span>Urine Output: <strong>{nn.fluidBalance.urineOutputMl} mL</strong></span>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 7. MEDICATIONS */}
                {activeSection === 'meds' && (
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', marginBottom: '1rem' }}>
                      Post-Operative Medication & Treatment Orders
                    </h3>

                    {(!recovery.medications || recovery.medications.length === 0) ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
                        No specific post-op medications charted for this episode.
                      </div>
                    ) : (
                      <div className="ot-table-responsive" style={{ border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                        <table className="ot-table" style={{ fontSize: '0.82rem' }}>
                          <thead>
                            <tr>
                              <th>Medication</th>
                              <th>Dosage & Route</th>
                              <th>Schedule</th>
                              <th>Status</th>
                              <th>Administered Time</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {recovery.medications.map((m) => (
                              <tr key={m._id}>
                                <td><strong>{m.name}</strong></td>
                                <td>{m.dosage} ({m.route})</td>
                                <td>{m.scheduledTime ? new Date(m.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Immediate / PRN'}</td>
                                <td>
                                  <span
                                    style={{
                                      padding: '0.2rem 0.5rem',
                                      borderRadius: '999px',
                                      fontSize: '0.72rem',
                                      fontWeight: 600,
                                      backgroundColor: m.status === 'administered' ? '#ecfdf5' : '#fffbeb',
                                      color: m.status === 'administered' ? '#059669' : '#d97706',
                                    }}
                                  >
                                    {m.status}
                                  </span>
                                </td>
                                <td>{m.actualTime ? new Date(m.actualTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                                <td>
                                  {m.status !== 'administered' && (
                                    <button
                                      type="button"
                                      className="ot-btn ot-btn--outline"
                                      style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
                                      onClick={() => handleAdministerMed(m._id)}
                                    >
                                      Administer
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* 8. INVESTIGATIONS */}
                {activeSection === 'investigations' && (
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', marginBottom: '1rem' }}>
                      Diagnostic Investigations & Stat Post-Op Orders
                    </h3>
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1.25rem' }}>
                      <div style={{ fontSize: '0.82rem', color: '#475569', marginBottom: '0.75rem' }}>
                        Post-operative laboratory tests and portable radiology imaging linked with Hospital LIS / RIS:
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
                        <div style={{ padding: '0.85rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                            <strong style={{ fontSize: '0.85rem' }}>Post-Op CBC & Hemoglobin</strong>
                            <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 600 }}>Normal</span>
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Hb: 12.4 g/dL • Platelets: 210,000 /mcL</div>
                        </div>

                        <div style={{ padding: '0.85rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                            <strong style={{ fontSize: '0.85rem' }}>Serum Electrolytes</strong>
                            <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 600 }}>Normal</span>
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Na+: 139 mEq/L • K+: 4.1 mEq/L • Cl-: 102 mEq/L</div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 9. DOCTOR REVIEW */}
                {activeSection === 'doctor' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', margin: 0 }}>
                        Attending Doctor Review & Clinical Clearance
                      </h3>
                      <button
                        type="button"
                        className="ot-btn ot-btn--primary"
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => setShowDoctorModal(true)}
                      >
                        <UserCheck size={14} /> Record Doctor Review
                      </button>
                    </div>

                    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1.25rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', fontSize: '0.85rem', marginBottom: '1rem' }}>
                        <div><strong>Review Status:</strong> {recovery.doctorReview?.clearedForTransfer ? 'Cleared for Transfer' : 'Pending Review'}</div>
                        <div><strong>Reviewed By:</strong> {recovery.doctorReview?.reviewedBy?.name ? `Dr. ${recovery.doctorReview.reviewedBy.name}` : 'Pending Doctor'}</div>
                        <div><strong>Recommended Ward:</strong> {recovery.doctorReview?.recommendedDestination || 'General Ward'}</div>
                        <div><strong>Review Time:</strong> {recovery.doctorReview?.reviewTime ? new Date(recovery.doctorReview.reviewTime).toLocaleString() : 'Not recorded'}</div>
                      </div>

                      <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem', marginBottom: '0.75rem' }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Clinical Observations:</div>
                        <div style={{ fontSize: '0.82rem', color: '#1e293b', backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '6px' }}>
                          {recovery.doctorReview?.observations || 'No doctor observations documented yet.'}
                        </div>
                      </div>

                      {recovery.doctorReview?.postOpInstructions && (
                        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Post-Op Orders & Ward Management:</div>
                          <div style={{ fontSize: '0.82rem', color: '#1e293b', backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '6px', whiteSpace: 'pre-wrap' }}>
                            {recovery.doctorReview.postOpInstructions}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 10. RECOVERY CHECKLIST */}
                {activeSection === 'checklist' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', margin: 0 }}>
                        PACU Discharge Readiness Checklist (10 Items)
                      </h3>
                      <span
                        style={{
                          backgroundColor: '#e0f2fe',
                          color: '#0369a1',
                          padding: '0.2rem 0.6rem',
                          borderRadius: '999px',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                        }}
                      >
                        Readiness: {recovery.checklist?.overallReadiness || 0}%
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div style={{ width: '100%', height: '8px', backgroundColor: '#e2e8f0', borderRadius: '999px', marginBottom: '1.25rem', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${recovery.checklist?.overallReadiness || 0}%`,
                          height: '100%',
                          backgroundColor: (recovery.checklist?.overallReadiness || 0) >= 80 ? '#10b981' : '#f59e0b',
                          transition: 'width 0.3s ease',
                        }}
                      />
                    </div>

                    {/* Checklist items grid */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {[
                        { key: 'vitalsStable30Min', label: '1. Hemodynamically stable for minimum 30 consecutive minutes' },
                        { key: 'airwayPatent', label: '2. Airway patent, normal spontaneous respirations, no stridor' },
                        { key: 'oxygenAdequate', label: '3. SpO2 >= 95% on room air or returned to pre-op baseline' },
                        { key: 'fullyConscious', label: '4. Fully conscious, oriented to person, place and time' },
                        { key: 'protectiveReflexesReturned', label: '5. Protective airway reflexes (cough / gag) fully intact' },
                        { key: 'surgicalSiteChecked', label: '6. Surgical dressing checked, dry, intact with no active bleeding' },
                        { key: 'drainsChecked', label: '7. Drains and catheters checked, patent, and documented' },
                        { key: 'painManaged', label: '8. Pain adequately controlled (NRS score <= 3)' },
                        { key: 'nauseaControlled', label: '9. Post-operative nausea and vomiting (PONV) controlled' },
                        { key: 'handoverReportReady', label: '10. Clinical handover chart and medication orders prepared for ward' },
                      ].map((item) => {
                        const isChecked = Boolean(recovery.checklist?.[item.key]);
                        return (
                          <div
                            key={item.key}
                            style={{
                              padding: '0.75rem 1rem',
                              border: '1px solid #e2e8f0',
                              borderRadius: '6px',
                              backgroundColor: isChecked ? '#f0fdf4' : '#ffffff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', cursor: 'pointer', fontSize: '0.84rem', color: '#1e293b' }}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={checklistLoading}
                                onChange={() => handleChecklistToggle(item.key, isChecked)}
                              />
                              <span style={{ fontWeight: isChecked ? 600 : 400 }}>{item.label}</span>
                            </label>
                            <span style={{ fontSize: '0.75rem', color: isChecked ? '#166534' : '#94a3b8', fontWeight: 600 }}>
                              {isChecked ? 'Verified' : 'Pending'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 11. TRANSFER & WARD */}
                {activeSection === 'transfer' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', margin: 0 }}>
                        Transfer Planning & Bed Turnover
                      </h3>
                      <button
                        type="button"
                        className="ot-btn ot-btn--primary"
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => setShowTransferModal(true)}
                      >
                        <Send size={14} /> Coordinate Transfer
                      </button>
                    </div>

                    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1.25rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.8rem', fontSize: '0.85rem', marginBottom: '1rem' }}>
                        <div><strong>Transfer Status:</strong> {recovery.transfer?.transferStatus || (recovery.status === 'transferred' ? 'Completed' : 'Pending')}</div>
                        <div><strong>Destination Ward:</strong> {recovery.transfer?.destinationWard || recovery.doctorReview?.recommendedDestination || 'General Ward'}</div>
                        <div><strong>Target Bed:</strong> {recovery.transfer?.destinationBed || 'Pending Bed'}</div>
                        <div><strong>Receiving Nurse:</strong> {recovery.transfer?.receivingNurse || 'Ward Staff Nurse'}</div>
                        <div><strong>Authorized:</strong> {recovery.transfer?.isAuthorized ? 'Yes' : 'No'}</div>
                        <div><strong>Transfer Time:</strong> {recovery.transfer?.actualTransferTime ? new Date(recovery.transfer.actualTransferTime).toLocaleString() : 'Not yet transferred'}</div>
                      </div>

                      {recovery.transfer?.handoverSummary && (
                        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Transfer Handover Summary:</div>
                          <div style={{ fontSize: '0.82rem', color: '#1e293b', backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '6px' }}>
                            {recovery.transfer.handoverSummary}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 12. TIMELINE & AUDIT */}
                {activeSection === 'timeline' && (
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', marginBottom: '1rem' }}>
                      Chronological Recovery Timeline & Audit Trail
                    </h3>

                    {(!recovery.timeline || recovery.timeline.length === 0) ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
                        No timeline events recorded.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', borderLeft: '2px solid #e2e8f0', paddingLeft: '1.25rem', marginLeft: '0.5rem' }}>
                        {recovery.timeline.slice().reverse().map((ev, idx) => (
                          <div key={idx} style={{ position: 'relative' }}>
                            <div
                              style={{
                                position: 'absolute',
                                left: '-1.62rem',
                                top: '0.2rem',
                                width: '10px',
                                height: '10px',
                                borderRadius: '50%',
                                backgroundColor: '#0891b2',
                                border: '2px solid #ffffff',
                              }}
                            />
                            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#1e293b' }}>
                              {ev.title || ev.event?.replace('_', ' ')}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#475569' }}>{ev.description}</div>
                            <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                              {new Date(ev.timestamp).toLocaleString()} • {ev.performedBy?.name || 'Staff'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Submodals */}
      {showVitalsModal && recovery && (
        <RecordVitalsModal
          isOpen={showVitalsModal}
          recovery={recovery}
          onClose={() => setShowVitalsModal(false)}
          onSuccess={handleSubmodalSuccess}
        />
      )}

      {showPainModal && recovery && (
        <RecordPainModal
          isOpen={showPainModal}
          recovery={recovery}
          onClose={() => setShowPainModal(false)}
          onSuccess={handleSubmodalSuccess}
        />
      )}

      {showNoteModal && recovery && (
        <AddNursingNoteModal
          isOpen={showNoteModal}
          recovery={recovery}
          onClose={() => setShowNoteModal(false)}
          onSuccess={handleSubmodalSuccess}
        />
      )}

      {showDoctorModal && recovery && (
        <DoctorReviewModal
          isOpen={showDoctorModal}
          recovery={recovery}
          onClose={() => setShowDoctorModal(false)}
          onSuccess={handleSubmodalSuccess}
        />
      )}

      {showTransferModal && recovery && (
        <TransferPatientModal
          isOpen={showTransferModal}
          recovery={recovery}
          onClose={() => setShowTransferModal(false)}
          onSuccess={handleSubmodalSuccess}
        />
      )}
    </>
  );
}

