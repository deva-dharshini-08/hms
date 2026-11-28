/**
 * Pre-Operative Readiness Checklist Modal
 * 
 * Clinical & operational safety verification before transferring patient to the OT.
 * Conforms to WHO Surgical Safety Checklist standards.
 */

import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, ShieldCheck, AlertCircle, FileCheck, Check } from 'lucide-react';
import { otService } from '../../../services/ot.service';

export default function PreOpChecklistModal({ isOpen, surgery, onClose, onSuccess }) {
  const [checklist, setChecklist] = useState({
    patientIdentityConfirmed: false,
    procedureAndSiteConfirmed: false,
    surgicalConsentSigned: false,
    anesthesiaConsentSigned: false,
    allergiesReviewed: false,
    clinicalDocumentationReady: false,
    preOpAssessmentComplete: false,
    investigationsAvailable: false,
    anesthesiaAssessmentClear: false,
    bloodCrossmatchDone: false,
    theatrePrepared: false,
    equipmentVerified: false,
    consumablesReserved: false,
    surgicalTeamAssembled: false,
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (surgery && surgery.preOpChecklist) {
      const chk = surgery.preOpChecklist || {};
      setChecklist({
        patientIdentityConfirmed: Boolean(chk.patientIdentityConfirmed?.isComplete),
        procedureAndSiteConfirmed: Boolean(chk.procedureAndSiteConfirmed?.isComplete),
        surgicalConsentSigned: Boolean(chk.surgicalConsentSigned?.isComplete),
        anesthesiaConsentSigned: Boolean(chk.anesthesiaConsentSigned?.isComplete),
        allergiesReviewed: Boolean(chk.allergiesReviewed?.isComplete),
        clinicalDocumentationReady: Boolean(chk.clinicalDocumentationReady?.isComplete),
        preOpAssessmentComplete: Boolean(chk.preOpAssessmentComplete?.isComplete),
        investigationsAvailable: Boolean(chk.investigationsAvailable?.isComplete),
        anesthesiaAssessmentClear: Boolean(chk.anesthesiaAssessmentClear?.isComplete),
        bloodCrossmatchDone: Boolean(chk.bloodCrossmatchDone?.isComplete),
        theatrePrepared: Boolean(chk.theatrePrepared?.isComplete),
        equipmentVerified: Boolean(chk.equipmentVerified?.isComplete),
        consumablesReserved: Boolean(chk.consumablesReserved?.isComplete),
        surgicalTeamAssembled: Boolean(chk.surgicalTeamAssembled?.isComplete),
      });
      setError(null);
    }
  }, [surgery, isOpen]);

  if (!isOpen || !surgery) return null;

  const toggleItem = (key) => {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await otService.updatePreOpChecklist(surgery._id, { checklistItems: checklist });
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to update checklist.');
    } finally {
      setSaving(false);
    }
  };

  const total = Object.keys(checklist).length;
  const completed = Object.values(checklist).filter(Boolean).length;
  const pct = Math.round((completed / total) * 100);

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(15, 23, 42, 0.65)',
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
          borderRadius: '14px',
          width: '100%',
          maxWidth: '680px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
          border: '1px solid #e2e8f0',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldCheck size={18} color="#0891b2" />
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                Pre-Operative Readiness Checklist
              </h3>
            </div>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              {surgery.bookingId || surgery.bookingCode} • {surgery.patientName || `${surgery.patient?.firstName || ''} ${surgery.patient?.lastName || ''}`} • {surgery.procedureName} ({surgery.theatreCode || surgery.operationTheatre?.name || 'OT Suite'})
            </span>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Completion Progress Bar */}
        <div style={{ padding: '1rem 1.5rem', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem', fontSize: '0.8rem' }}>
            <span style={{ fontWeight: 600, color: '#334155' }}>Verification Progress: {pct}%</span>
            <span
              style={{
                fontWeight: 600,
                color: pct === 100 ? '#10b981' : '#f59e0b',
                background: pct === 100 ? '#dcfce7' : '#fef3c7',
                padding: '0.15rem 0.5rem',
                borderRadius: '9999px',
                fontSize: '0.72rem',
              }}
            >
              {pct === 100 ? 'READY FOR OT' : 'INCOMPLETE'}
            </span>
          </div>
          <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${pct}%`,
                height: '100%',
                background: pct === 100 ? '#10b981' : '#0891b2',
                transition: 'width 0.2s ease',
              }}
            />
          </div>
        </div>

        {/* Checklist Content */}
        <div style={{ padding: '1.25rem 1.5rem' }}>
          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                padding: '0.65rem 0.85rem',
                borderRadius: '8px',
                fontSize: '0.825rem',
                marginBottom: '1rem',
              }}
            >
              {error}
            </div>
          )}

          {/* Section 1: Patient and Documentation */}
          <div style={{ marginBottom: '1.25rem' }}>
            <h4 style={sectionHeaderStyle}>1. Patient Identification & Legal Documentation</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <CheckItem
                label="Patient Identity & Surgical Wristband Verified"
                checked={checklist.patientIdentityConfirmed}
                onChange={() => toggleItem('patientIdentityConfirmed')}
              />
              <CheckItem
                label="Surgical Procedure & Anatomical Site Confirmed & Marked"
                checked={checklist.procedureAndSiteConfirmed}
                onChange={() => toggleItem('procedureAndSiteConfirmed')}
              />
              <CheckItem
                label="Informed Surgical Consent Form Signed & Witnessed"
                checked={checklist.surgicalConsentSigned}
                onChange={() => toggleItem('surgicalConsentSigned')}
              />
              <CheckItem
                label="Informed Anesthesia Consent Form Signed"
                checked={checklist.anesthesiaConsentSigned}
                onChange={() => toggleItem('anesthesiaConsentSigned')}
              />
              <CheckItem
                label="Known Drug / Latex Allergies Reviewed & Documented"
                checked={checklist.allergiesReviewed}
                onChange={() => toggleItem('allergiesReviewed')}
              />
              <CheckItem
                label="Medical History & Diagnostic Clinical Dossier Ready"
                checked={checklist.clinicalDocumentationReady}
                onChange={() => toggleItem('clinicalDocumentationReady')}
              />
            </div>
          </div>

          {/* Section 2: Clinical Preparation */}
          <div style={{ marginBottom: '1.25rem' }}>
            <h4 style={sectionHeaderStyle}>2. Clinical & Anesthetic Preparation</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <CheckItem
                label="Pre-operative Surgeon Evaluation & History Complete"
                checked={checklist.preOpAssessmentComplete}
                onChange={() => toggleItem('preOpAssessmentComplete')}
              />
              <CheckItem
                label="Diagnostic Reports (ECG, Chest X-Ray, Blood Work) Accessible"
                checked={checklist.investigationsAvailable}
                onChange={() => toggleItem('investigationsAvailable')}
              />
              <CheckItem
                label="Pre-Anesthesia Assessment & Airway Risk Clearance Confirmed"
                checked={checklist.anesthesiaAssessmentClear}
                onChange={() => toggleItem('anesthesiaAssessmentClear')}
              />
              <CheckItem
                label="Blood Crossmatching & Required Units Reserved at Blood Bank"
                checked={checklist.bloodCrossmatchDone}
                onChange={() => toggleItem('bloodCrossmatchDone')}
              />
            </div>
          </div>

          {/* Section 3: Operational Preparation */}
          <div style={{ marginBottom: '1.25rem' }}>
            <h4 style={sectionHeaderStyle}>3. Operational & Theatre Preparation</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <CheckItem
                label="Operation Theatre Cleaned, Sterilized & Prepared"
                checked={checklist.theatrePrepared}
                onChange={() => toggleItem('theatrePrepared')}
              />
              <CheckItem
                label="Required Surgical Equipment & Video Towers Inspected & Tested"
                checked={checklist.equipmentVerified}
                onChange={() => toggleItem('equipmentVerified')}
              />
              <CheckItem
                label="Sterile Consumables, Sutures & Packs Reserved & Available"
                checked={checklist.consumablesReserved}
                onChange={() => toggleItem('consumablesReserved')}
              />
              <CheckItem
                label="Full Surgical Team (Surgeon, Anesthetist, Scrub Nurse, Tech) Briefed"
                checked={checklist.surgicalTeamAssembled}
                onChange={() => toggleItem('surgicalTeamAssembled')}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', borderTop: '1px solid #f1f5f9', paddingTop: '1rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              style={{
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.25rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: saving ? 'not-allowed' : 'pointer',
              }}
            >
              {saving ? 'Saving...' : 'Save Verification Checklist'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CheckItem({ label, checked, onChange }) {
  return (
    <label
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.65rem',
        padding: '0.45rem 0.65rem',
        borderRadius: '6px',
        border: checked ? '1px solid #a7f3d0' : '1px solid #e2e8f0',
        background: checked ? '#f0fdf4' : '#ffffff',
        cursor: 'pointer',
        fontSize: '0.8rem',
        color: checked ? '#065f46' : '#334155',
        transition: 'all 0.15s ease',
      }}
    >
      <input type="checkbox" checked={checked} onChange={onChange} style={{ cursor: 'pointer' }} />
      <span style={{ fontWeight: checked ? 600 : 400 }}>{label}</span>
    </label>
  );
}

const sectionHeaderStyle = {
  margin: '0 0 0.5rem 0',
  fontSize: '0.85rem',
  fontWeight: 700,
  color: '#0f172a',
  textTransform: 'uppercase',
  letterSpacing: '0.025em',
};
