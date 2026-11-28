/**
 * Transfer Patient & PACU Discharge Modal
 * Manages destination allocation, receiving clinical team handover, bed turnover, and transfer authorization.
 */

import React, { useState } from 'react';
import {
  X,
  Send,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Building,
  Bed,
  UserCheck,
  ShieldAlert
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function TransferPatientModal({ isOpen, recovery, onClose, onSuccess }) {
  const isDoctorCleared = recovery?.doctorReview?.clearedForTransfer;
  const aldreteScore = recovery?.recoveryAssessment?.aldreteScore || 0;

  const [destinationWard, setDestinationWard] = useState(
    recovery?.transfer?.destinationWard || recovery?.doctorReview?.recommendedDestination || 'General Ward'
  );
  const [destinationBed, setDestinationBed] = useState(
    recovery?.transfer?.destinationBed || 'BED-GW-204'
  );
  const [receivingNurse, setReceivingNurse] = useState(
    recovery?.transfer?.receivingNurse || 'Ward Staff Nurse'
  );
  const [handoverSummary, setHandoverSummary] = useState(
    recovery?.transfer?.handoverSummary ||
      'Patient awake and hemodynamically stable. Incision clean. IV fluids running. Transfer handover complete.'
  );
  const [escortStaff, setEscortStaff] = useState('Staff Nurse & Ward Porter');
  const [equipmentUsed, setEquipmentUsed] = useState(['Stretcher / Trolley', 'Portable O2 Cylinder']);

  const [actionType, setActionType] = useState('complete'); // 'authorize' or 'complete'
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !recovery) return null;

  const handleToggleEquipment = (item) => {
    setEquipmentUsed((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  };

  const handleAction = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const payload = {
      destinationWard,
      destinationBed,
      receivingNurse,
      handoverSummary,
      escortStaff,
      equipmentUsed,
    };

    try {
      let res;
      if (actionType === 'authorize') {
        res = await otService.authorizeTransfer(recovery._id, payload);
      } else {
        res = await otService.completeTransfer(recovery._id, payload);
      }
      const updated = res?.data?.data || res?.data;
      if (onSuccess) onSuccess(updated);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to process patient transfer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ot-modal-overlay">
      <div className="ot-modal-dialog" style={{ maxWidth: '680px', width: '95%' }}>
        <div className="ot-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Send className="ot-modal-icon" style={{ color: '#0891b2' }} />
            <div>
              <h2 className="ot-modal-title">Coordinate Patient Transfer & Release PACU Bed</h2>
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

        {/* Clinical Clearance Status Banner */}
        <div style={{ margin: '1rem 1.5rem 0' }}>
          {!isDoctorCleared ? (
            <div style={{ padding: '0.75rem', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', fontSize: '0.82rem', color: '#b45309', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle size={18} />
              <div>
                <strong>Doctor Clearance Notice:</strong> Attending physician has not yet recorded formal clearance for transfer. Transfer will enforce clearance validation.
              </div>
            </div>
          ) : (
            <div style={{ padding: '0.75rem', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', fontSize: '0.82rem', color: '#166534', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CheckCircle2 size={18} />
              <div>
                <strong>Clinically Cleared:</strong> Doctor review signed off. Recommended Destination: <strong>{recovery.doctorReview?.recommendedDestination || 'Ward'}</strong>.
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleAction}>
          <div className="ot-modal-body" style={{ maxHeight: 'calc(80vh - 140px)', overflowY: 'auto' }}>
            {/* Transfer Mode Selector */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.2rem', backgroundColor: '#f1f5f9', padding: '0.35rem', borderRadius: '8px' }}>
              <button
                type="button"
                onClick={() => setActionType('complete')}
                style={{
                  flex: 1,
                  padding: '0.5rem',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: actionType === 'complete' ? '#0891b2' : 'transparent',
                  color: actionType === 'complete' ? '#ffffff' : '#475569',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                Execute Direct Transfer & Release PACU Bay
              </button>
              <button
                type="button"
                onClick={() => setActionType('authorize')}
                style={{
                  flex: 1,
                  padding: '0.5rem',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: actionType === 'authorize' ? '#0891b2' : 'transparent',
                  color: actionType === 'authorize' ? '#ffffff' : '#475569',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                Pre-Authorize Transfer (Ready for Transport)
              </button>
            </div>

            {/* Destination & Bed */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div className="ot-form-group">
                <label className="ot-form-label">Destination Ward / Department *</label>
                <select
                  className="ot-form-select"
                  value={destinationWard}
                  onChange={(e) => setDestinationWard(e.target.value)}
                  required
                >
                  <option value="General Ward">General Surgical Ward</option>
                  <option value="Orthopedic Ward">Orthopedic Inpatient Ward</option>
                  <option value="Cardiology Ward">Cardiology Inpatient Ward</option>
                  <option value="High Dependency Unit (HDU)">High Dependency Unit (HDU)</option>
                  <option value="Intensive Care Unit (ICU)">Intensive Care Unit (ICU)</option>
                  <option value="Day Care Unit (Discharge)">Day Surgery Discharge Lounge</option>
                </select>
              </div>

              <div className="ot-form-group">
                <label className="ot-form-label">Destination Bed / Room *</label>
                <input
                  type="text"
                  className="ot-form-input"
                  value={destinationBed}
                  onChange={(e) => setDestinationBed(e.target.value)}
                  placeholder="e.g. Bed 204 or Room 3B"
                  required
                />
              </div>
            </div>

            {/* Receiving Nurse & Escort */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div className="ot-form-group">
                <label className="ot-form-label">Receiving Ward Nurse Name</label>
                <input
                  type="text"
                  className="ot-form-input"
                  value={receivingNurse}
                  onChange={(e) => setReceivingNurse(e.target.value)}
                  placeholder="e.g. Staff Nurse Anitha"
                />
              </div>

              <div className="ot-form-group">
                <label className="ot-form-label">Escorting Personnel</label>
                <input
                  type="text"
                  className="ot-form-input"
                  value={escortStaff}
                  onChange={(e) => setEscortStaff(e.target.value)}
                  placeholder="e.g. Nurse Sunita & Porter Ramesh"
                />
              </div>
            </div>

            {/* Equipment for transport */}
            <div style={{ marginBottom: '1rem' }}>
              <label className="ot-form-label">Transport Equipment / Support</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.4rem', fontSize: '0.8rem' }}>
                {['Stretcher / Trolley', 'Wheelchair', 'Portable O2 Cylinder', 'IV Infusion Pump', 'Cardiac Transport Monitor'].map((eq) => (
                  <label key={eq} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={equipmentUsed.includes(eq)}
                      onChange={() => handleToggleEquipment(eq)}
                    />
                    {eq}
                  </label>
                ))}
              </div>
            </div>

            {/* Handover summary */}
            <div className="ot-form-group">
              <label className="ot-form-label">Ward Handover Clinical Summary</label>
              <textarea
                className="ot-form-textarea"
                rows={3}
                value={handoverSummary}
                onChange={(e) => setHandoverSummary(e.target.value)}
                placeholder="Airway stable, vitals documented, IV line patent, surgical site clean and dry. Handover notes and patient chart passed to receiving team."
              />
            </div>
          </div>

          <div className="ot-modal-footer">
            <button type="button" className="ot-btn ot-btn--outline" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="ot-btn ot-btn--primary" disabled={submitting}>
              {submitting
                ? 'Processing...'
                : actionType === 'complete'
                ? 'Complete Transfer & Release Bay'
                : 'Authorize Transfer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

