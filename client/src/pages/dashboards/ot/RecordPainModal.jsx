/**
 * Record Pain Assessment Modal
 * Provides visual 0-10 pain scale, intervention logging, and scheduled reassessment.
 */

import React, { useState } from 'react';
import {
  X,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldAlert
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function RecordPainModal({ isOpen, recovery, onClose, onSuccess }) {
  const [score, setScore] = useState(3);
  const [location, setLocation] = useState('Surgical Site');
  const [character, setCharacter] = useState('Dull ache');
  const [actionTaken, setActionTaken] = useState('Analgesic Administered');
  const [actionNotes, setActionNotes] = useState('');
  const [reassessmentMin, setReassessmentMin] = useState('30');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !recovery) return null;

  const getPainLevel = (val) => {
    if (val === 0) return { label: 'No Pain', color: '#10b981', bg: '#ecfdf5' };
    if (val <= 3) return { label: 'Mild Pain', color: '#0ea5e9', bg: '#f0f9ff' };
    if (val <= 6) return { label: 'Moderate Pain', color: '#f59e0b', bg: '#fffbeb' };
    return { label: 'Severe Pain', color: '#ef4444', bg: '#fef2f2' };
  };

  const painLevel = getPainLevel(score);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const reassessmentTime = new Date(Date.now() + Number(reassessmentMin) * 60 * 1000).toISOString();

    const payload = {
      score: Number(score),
      location,
      character,
      actionTaken: `${actionTaken}${actionNotes ? ': ' + actionNotes : ''}`,
      reassessmentScheduled: reassessmentTime,
    };

    try {
      const res = await otService.recordPainAssessment(recovery._id, payload);
      const updated = res?.data?.data || res?.data;
      if (onSuccess) onSuccess(updated);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to record pain assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ot-modal-overlay">
      <div className="ot-modal-dialog" style={{ maxWidth: '620px', width: '95%' }}>
        <div className="ot-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <AlertTriangle className="ot-modal-icon" style={{ color: '#f59e0b' }} />
            <div>
              <h2 className="ot-modal-title">Record Pain Assessment</h2>
              <p className="ot-modal-sub">
                Patient: <strong>{recovery.patient?.name}</strong> • Bay: <strong>{recovery.recoveryBed?.bedNumber || 'PACU Bay'}</strong>
              </p>
            </div>
          </div>
          <button className="ot-modal-close" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="ot-alert ot-alert--error" style={{ margin: '1rem 1.5rem 0' }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="ot-modal-body" style={{ maxHeight: 'calc(80vh - 140px)', overflowY: 'auto' }}>
            {/* Visual Pain Scale */}
            <div style={{ marginBottom: '1.2rem', textAlign: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>Numeric Rating Scale (NRS)</span>
                <span
                  style={{
                    backgroundColor: painLevel.bg,
                    color: painLevel.color,
                    padding: '0.2rem 0.6rem',
                    borderRadius: '999px',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    border: `1px solid ${painLevel.color}40`,
                  }}
                >
                  Score: {score} / 10 — {painLevel.label}
                </span>
              </div>

              {/* 0 to 10 Button Strip */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(11, 1fr)', gap: '4px' }}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
                  const isSelected = score === num;
                  let btnColor = '#10b981';
                  if (num > 3) btnColor = '#f59e0b';
                  if (num > 6) btnColor = '#ef4444';

                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setScore(num)}
                      style={{
                        padding: '0.6rem 0',
                        borderRadius: '6px',
                        border: isSelected ? `2px solid ${btnColor}` : '1px solid #cbd5e1',
                        backgroundColor: isSelected ? btnColor : '#f8fafc',
                        color: isSelected ? '#ffffff' : '#334155',
                        fontWeight: isSelected ? 700 : 500,
                        fontSize: '0.9rem',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b', marginTop: '0.35rem' }}>
                <span>0 = No Pain</span>
                <span>5 = Moderate</span>
                <span>10 = Worst Possible</span>
              </div>
            </div>

            {score >= 7 && (
              <div style={{ padding: '0.75rem', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', marginBottom: '1rem', color: '#991b1b', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ShieldAlert size={18} />
                <span>
                  <strong>High Pain Alert:</strong> Score of {score} qualifies as severe. Immediate analgesia and notification to attending anesthetist is recommended.
                </span>
              </div>
            )}

            {/* Location & Character */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div className="ot-form-group">
                <label className="ot-form-label">Pain Anatomical Location</label>
                <select
                  className="ot-form-select"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                >
                  <option value="Surgical Site">Surgical Incision / Site</option>
                  <option value="Abdomen / Pelvis">Abdomen / Pelvis</option>
                  <option value="Chest / Thoracic">Chest / Thoracic</option>
                  <option value="Lower Extremity">Lower Extremity</option>
                  <option value="Upper Extremity">Upper Extremity</option>
                  <option value="Head / Neck">Head / Neck</option>
                  <option value="Generalized / Musculoskeletal">Generalized / Musculoskeletal</option>
                </select>
              </div>

              <div className="ot-form-group">
                <label className="ot-form-label">Pain Character</label>
                <select
                  className="ot-form-select"
                  value={character}
                  onChange={(e) => setCharacter(e.target.value)}
                >
                  <option value="Dull ache">Dull ache</option>
                  <option value="Sharp / Stabbing">Sharp / Stabbing</option>
                  <option value="Throbbing / Pulsatile">Throbbing / Pulsatile</option>
                  <option value="Burning / Stinging">Burning / Stinging</option>
                  <option value="Cramping">Cramping / Spasm</option>
                  <option value="Pressure / Tightness">Pressure / Tightness</option>
                </select>
              </div>
            </div>

            {/* Action Taken */}
            <div className="ot-form-group" style={{ marginBottom: '1rem' }}>
              <label className="ot-form-label">Management Action / Intervention</label>
              <select
                className="ot-form-select"
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
              >
                <option value="Analgesic Administered">Analgesic Administered (IV/IM/Oral)</option>
                <option value="Patient Repositioned">Patient Repositioned & Pillows Supported</option>
                <option value="Ice Pack / Cold Compress">Cold Compress / Ice Pack Applied</option>
                <option value="PCA Bolus Administered">PCA Demand Bolus Triggered</option>
                <option value="Deep Breathing & Reassurance">Deep Breathing Exercise & Reassurance</option>
                <option value="Anesthetist Consult Requested">Attending Anesthetist Consult Requested</option>
                <option value="No Intervention (Tolerating)">No Intervention Required (Patient Comfortable)</option>
              </select>
            </div>

            <div className="ot-form-group" style={{ marginBottom: '1rem' }}>
              <label className="ot-form-label">Intervention Details & Medication Administered</label>
              <input
                type="text"
                className="ot-form-input"
                placeholder="e.g. IV Paracetamol 1g given slow infusion, warm blanket provided"
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
              />
            </div>

            {/* Reassessment Interval */}
            <div className="ot-form-group">
              <label className="ot-form-label">Schedule Reassessment In</label>
              <select
                className="ot-form-select"
                value={reassessmentMin}
                onChange={(e) => setReassessmentMin(e.target.value)}
              >
                <option value="15">15 minutes (Severe pain reassessment)</option>
                <option value="30">30 minutes (Standard post-analgesic)</option>
                <option value="45">45 minutes</option>
                <option value="60">60 minutes (Routine PACU monitoring)</option>
              </select>
            </div>
          </div>

          <div className="ot-modal-footer">
            <button type="button" className="ot-btn ot-btn--outline" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="ot-btn ot-btn--primary" disabled={submitting}>
              {submitting ? 'Recording...' : 'Save Pain Assessment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

