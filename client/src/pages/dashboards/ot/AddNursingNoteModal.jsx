/**
 * Add PACU Nursing Note Modal
 * Supports comprehensive clinical documentation including wound checks, drains, fluids, and respiratory notes.
 */

import React, { useState } from 'react';
import {
  X,
  FileText,
  AlertCircle,
  Droplets,
  Activity,
  Wind
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function AddNursingNoteModal({ isOpen, recovery, onClose, onSuccess }) {
  const [category, setCategory] = useState('general_observation');
  const [note, setNote] = useState('');

  // Structured observations
  const [dressingStatus, setDressingStatus] = useState('Dry & Intact');
  const [woundCondition, setWoundCondition] = useState('Surgical incision intact, no active bleeding');
  const [hasDrain, setHasDrain] = useState(false);
  const [drainSite, setDrainSite] = useState('Surgical Bed Hemovac');
  const [drainOutputMl, setDrainOutputMl] = useState('20');
  const [drainFluidType, setDrainFluidType] = useState('Serosanguinous');

  const [hasFluids, setHasFluids] = useState(false);
  const [ivInfusedMl, setIvInfusedMl] = useState('250');
  const [urineOutputMl, setUrineOutputMl] = useState('100');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !recovery) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!note.trim()) {
      setError('Please enter clinical note observations');
      return;
    }

    setSubmitting(true);
    setError(null);

    const payload = {
      category,
      note: note.trim(),
      woundCare: {
        dressingStatus,
        woundCondition,
      },
      drainOutput: hasDrain
        ? {
            site: drainSite,
            outputMl: Number(drainOutputMl) || 0,
            fluidType: drainFluidType,
          }
        : undefined,
      fluidBalance: hasFluids
        ? {
            ivInfusedMl: Number(ivInfusedMl) || 0,
            urineOutputMl: Number(urineOutputMl) || 0,
          }
        : undefined,
    };

    try {
      const res = await otService.addNursingNote(recovery._id, payload);
      const updated = res?.data?.data || res?.data;
      if (onSuccess) onSuccess(updated);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save nursing note.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ot-modal-overlay">
      <div className="ot-modal-dialog" style={{ maxWidth: '640px', width: '95%' }}>
        <div className="ot-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <FileText className="ot-modal-icon" style={{ color: '#0891b2' }} />
            <div>
              <h2 className="ot-modal-title">Add PACU Nursing Note</h2>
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
            {/* Category */}
            <div className="ot-form-group" style={{ marginBottom: '1rem' }}>
              <label className="ot-form-label">Note Category</label>
              <select
                className="ot-form-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="general_observation">General Clinical Observation</option>
                <option value="wound_dressing">Wound & Surgical Site Care</option>
                <option value="drain_output">Drain & Catheter Output</option>
                <option value="fluid_balance">Fluid Intake & Output Balance</option>
                <option value="respiratory_support">Airway & Respiratory Support</option>
                <option value="pain_comfort">Pain, Sedation & Patient Comfort</option>
                <option value="complication">PACU Complication / Event</option>
              </select>
            </div>

            {/* Note text */}
            <div className="ot-form-group" style={{ marginBottom: '1rem' }}>
              <label className="ot-form-label">Clinical Observations & Actions Taken *</label>
              <textarea
                className="ot-form-textarea"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Patient resting comfortably in recovery bay. Warm blanket applied, IV infusion running smoothly, surgical dressing clean and dry."
                required
              />
            </div>

            {/* Wound dressing section */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.85rem', marginBottom: '1rem' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#1e293b', marginBottom: '0.6rem' }}>
                Wound & Dressing Status
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="ot-form-group">
                  <label className="ot-form-label">Dressing Condition</label>
                  <select
                    className="ot-form-select"
                    value={dressingStatus}
                    onChange={(e) => setDressingStatus(e.target.value)}
                  >
                    <option value="Dry & Intact">Dry & Intact</option>
                    <option value="Slight Strike-through">Slight Strike-through (Reinforced)</option>
                    <option value="Dressing Replaced">Dressing Changed / Replaced</option>
                    <option value="Compression Dressing">Compression Dressing In Situ</option>
                  </select>
                </div>
                <div className="ot-form-group">
                  <label className="ot-form-label">Incision Condition</label>
                  <input
                    type="text"
                    className="ot-form-input"
                    value={woundCondition}
                    onChange={(e) => setWoundCondition(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Surgical Drain check */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.85rem', marginBottom: '1rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: '#1e293b' }}>
                <input
                  type="checkbox"
                  checked={hasDrain}
                  onChange={(e) => setHasDrain(e.target.checked)}
                />
                Document Surgical Drain / Catheter Output
              </label>

              {hasDrain && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginTop: '0.6rem' }}>
                  <div className="ot-form-group">
                    <label className="ot-form-label">Drain Site</label>
                    <input
                      type="text"
                      className="ot-form-input"
                      value={drainSite}
                      onChange={(e) => setDrainSite(e.target.value)}
                    />
                  </div>
                  <div className="ot-form-group">
                    <label className="ot-form-label">Volume (mL)</label>
                    <input
                      type="number"
                      className="ot-form-input"
                      value={drainOutputMl}
                      onChange={(e) => setDrainOutputMl(e.target.value)}
                    />
                  </div>
                  <div className="ot-form-group">
                    <label className="ot-form-label">Fluid Nature</label>
                    <select
                      className="ot-form-select"
                      value={drainFluidType}
                      onChange={(e) => setDrainFluidType(e.target.value)}
                    >
                      <option value="Serous">Serous (Clear yellow)</option>
                      <option value="Serosanguinous">Serosanguinous (Pinkish)</option>
                      <option value="Sanguinous">Sanguinous (Bloody)</option>
                      <option value="Purulent">Purulent</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Fluid Intake & Output check */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.85rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: '#1e293b' }}>
                <input
                  type="checkbox"
                  checked={hasFluids}
                  onChange={(e) => setHasFluids(e.target.checked)}
                />
                Document Fluid Balance (IV Infused / Urine Output)
              </label>

              {hasFluids && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '0.6rem' }}>
                  <div className="ot-form-group">
                    <label className="ot-form-label">IV Fluid Infused in PACU (mL)</label>
                    <input
                      type="number"
                      className="ot-form-input"
                      value={ivInfusedMl}
                      onChange={(e) => setIvInfusedMl(e.target.value)}
                    />
                  </div>
                  <div className="ot-form-group">
                    <label className="ot-form-label">Urine Output (mL)</label>
                    <input
                      type="number"
                      className="ot-form-input"
                      value={urineOutputMl}
                      onChange={(e) => setUrineOutputMl(e.target.value)}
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
              {submitting ? 'Saving Note...' : 'Save Nursing Note'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

