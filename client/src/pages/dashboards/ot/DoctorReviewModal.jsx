/**
 * Doctor Review & Clearance Authorization Modal
 * Allows attending surgeon or anesthetist to document clinical review and grant PACU transfer clearance.
 */

import React, { useState } from 'react';
import {
  X,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  FileCheck,
  ShieldCheck,
  Building
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function DoctorReviewModal({ isOpen, recovery, onClose, onSuccess }) {
  const [observations, setObservations] = useState(
    'Patient is awake, alert, and hemodynamically stable. Normal heart sounds and clear bilateral lung sounds. Incision intact without hematoma or active ooze.'
  );
  const [postOpInstructions, setPostOpInstructions] = useState(
    '1. Continue IV fluids at 100 mL/hr for 4 hours.\n2. Inj. Paracetamol 1g IV Q8H PRN.\n3. Monitor vitals Q1H for next 4 hours in ward.\n4. Sips of water allowed after 2 hours if fully conscious.'
  );
  const [clearedForTransfer, setClearedForTransfer] = useState(true);
  const [recommendedDestination, setRecommendedDestination] = useState('General Ward');
  const [clearanceNotes, setClearanceNotes] = useState(
    'Cleared for transfer to inpatient surgical ward. Aldrete score verified.'
  );

  // Clearance criteria checklist
  const [criteria, setCriteria] = useState({
    hemodynamics: true,
    airway: true,
    painControlled: true,
    noBleeding: true,
    orientation: true,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !recovery) return null;

  const handleToggleCriterion = (key) => {
    setCriteria((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allCriteriaMet = Object.values(criteria).every(Boolean);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!observations.trim()) {
      setError('Please document doctor observations');
      return;
    }

    setSubmitting(true);
    setError(null);

    const payload = {
      observations: observations.trim(),
      postOpInstructions: postOpInstructions.trim(),
      clearedForTransfer,
      recommendedDestination,
      clearanceNotes: clearedForTransfer ? clearanceNotes.trim() : 'Patient requires continued PACU monitoring.',
      dischargeCriteriaMet: criteria,
    };

    try {
      const res = await otService.recordDoctorReview(recovery._id, payload);
      const updated = res?.data?.data || res?.data;
      if (onSuccess) onSuccess(updated);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to record doctor review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ot-modal-overlay">
      <div className="ot-modal-dialog" style={{ maxWidth: '680px', width: '95%' }}>
        <div className="ot-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <UserCheck className="ot-modal-icon" style={{ color: '#0891b2' }} />
            <div>
              <h2 className="ot-modal-title">Doctor Review & Clinical Clearance</h2>
              <p className="ot-modal-sub">
                Patient: <strong>{recovery.patient?.name}</strong> • Procedure: <strong>{recovery.surgery?.procedureName}</strong>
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
            {/* Clinical Observations */}
            <div className="ot-form-group" style={{ marginBottom: '1rem' }}>
              <label className="ot-form-label">Doctor Clinical Observations & Progress *</label>
              <textarea
                className="ot-form-textarea"
                rows={3}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                required
              />
            </div>

            {/* Post-Op Instructions */}
            <div className="ot-form-group" style={{ marginBottom: '1.2rem' }}>
              <label className="ot-form-label">Ward Care Instructions & Medication Orders</label>
              <textarea
                className="ot-form-textarea"
                rows={3}
                value={postOpInstructions}
                onChange={(e) => setPostOpInstructions(e.target.value)}
              />
            </div>

            {/* Clearance Toggle */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
                <div>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1e293b', margin: 0 }}>
                    PACU Transfer / Discharge Clearance
                  </h4>
                  <p style={{ fontSize: '0.78rem', color: '#64748b', margin: 0 }}>
                    Authorize patient transfer out of Post-Op Recovery
                  </p>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}>
                  <input
                    type="checkbox"
                    checked={clearedForTransfer}
                    onChange={(e) => setClearedForTransfer(e.target.checked)}
                  />
                  <span>{clearedForTransfer ? 'CLEAR FOR TRANSFER' : 'KEEP IN PACU'}</span>
                </label>
              </div>

              {clearedForTransfer && (
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '0.85rem' }}>
                  <div style={{ marginBottom: '0.8rem' }}>
                    <label className="ot-form-label">Transfer Destination Recommendation</label>
                    <select
                      className="ot-form-select"
                      value={recommendedDestination}
                      onChange={(e) => setRecommendedDestination(e.target.value)}
                    >
                      <option value="General Ward">General Surgical Ward</option>
                      <option value="Orthopedic Ward">Orthopedic Inpatient Ward</option>
                      <option value="Cardiology Ward">Cardiology / Post-Cath Ward</option>
                      <option value="High Dependency Unit (HDU)">High Dependency Unit (HDU)</option>
                      <option value="Intensive Care Unit (ICU)">Intensive Care Unit (ICU)</option>
                      <option value="Day Surgery Unit (Discharge)">Day Surgery Unit (Same-Day Discharge)</option>
                    </select>
                  </div>

                  {/* Criteria Checklist */}
                  <div style={{ marginBottom: '0.8rem' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.4rem' }}>
                      Clinical Discharge Criteria Verification:
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem', fontSize: '0.78rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={criteria.hemodynamics}
                          onChange={() => handleToggleCriterion('hemodynamics')}
                        />
                        Hemodynamically stable (BP & HR normal)
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={criteria.airway}
                          onChange={() => handleToggleCriterion('airway')}
                        />
                        Airway patent & SpO2 &gt;= 95% on room air/minimal O2
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={criteria.painControlled}
                          onChange={() => handleToggleCriterion('painControlled')}
                        />
                        Pain manageable (NRS &lt;= 3)
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={criteria.noBleeding}
                          onChange={() => handleToggleCriterion('noBleeding')}
                        />
                        No significant bleeding or drain surge
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={criteria.orientation}
                          onChange={() => handleToggleCriterion('orientation')}
                        />
                        Conscious, oriented to person/place
                      </label>
                    </div>
                  </div>

                  <div className="ot-form-group">
                    <label className="ot-form-label">Clearance Rationale & Sign-off Notes</label>
                    <input
                      type="text"
                      className="ot-form-input"
                      value={clearanceNotes}
                      onChange={(e) => setClearanceNotes(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ot-modal-footer">
            <button type="button" className="ot-btn ot-btn--outline" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="ot-btn ot-btn--primary" disabled={submitting}>
              {submitting ? 'Recording Review...' : clearedForTransfer ? 'Sign & Authorize Clearance' : 'Save Clinical Review'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

