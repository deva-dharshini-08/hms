/**
 * Record PACU Vitals Modal
 * Validates clinical ranges and highlights abnormal physiological thresholds.
 */

import React, { useState } from 'react';
import {
  X,
  Heart,
  Activity,
  Wind,
  Thermometer,
  AlertTriangle,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function RecordVitalsModal({ isOpen, recovery, onClose, onSuccess }) {
  const [systolic, setSystolic] = useState('120');
  const [diastolic, setDiastolic] = useState('80');
  const [heartRate, setHeartRate] = useState('76');
  const [respiratoryRate, setRespiratoryRate] = useState('16');
  const [oxygenSaturation, setOxygenSaturation] = useState('98');
  const [temperature, setTemperature] = useState('36.8');
  const [painScore, setPainScore] = useState('2');
  const [consciousness, setConsciousness] = useState('Alert');
  const [deliveryMethod, setDeliveryMethod] = useState('Nasal Cannula');
  const [flowRateLpm, setFlowRateLpm] = useState('2');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !recovery) return null;

  // Real-time threshold warnings
  const warnings = [];
  const sysNum = Number(systolic);
  const diaNum = Number(diastolic);
  const hrNum = Number(heartRate);
  const rrNum = Number(respiratoryRate);
  const spo2Num = Number(oxygenSaturation);
  const tempNum = Number(temperature);
  const painNum = Number(painScore);

  if (sysNum && sysNum < 90) warnings.push('Hypotension: Systolic BP < 90 mmHg');
  if (sysNum && sysNum > 160) warnings.push('Hypertension: Systolic BP > 160 mmHg');
  if (hrNum && hrNum < 50) warnings.push('Bradycardia: Heart Rate < 50 bpm');
  if (hrNum && hrNum > 120) warnings.push('Tachycardia: Heart Rate > 120 bpm');
  if (spo2Num && spo2Num < 92) warnings.push('Critical Hypoxia: SpO2 < 92% (Trigger alert)');
  if (rrNum && (rrNum < 10 || rrNum > 28)) warnings.push('Abnormal Respiratory Rate (10-28 bpm expected)');
  if (tempNum && tempNum >= 38.5) warnings.push('High Pyrexia: Temp >= 38.5°C');
  if (painNum && painNum >= 7) warnings.push('Severe Pain: Score >= 7 requires clinical intervention');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const payload = {
      bloodPressure: {
        systolic: sysNum,
        diastolic: diaNum,
      },
      heartRate: hrNum,
      respiratoryRate: rrNum,
      oxygenSaturation: spo2Num,
      temperature: tempNum,
      painScore: painNum,
      consciousness,
      oxygenSupport: {
        deliveryMethod,
        flowRateLpm: Number(flowRateLpm) || 0,
      },
      notes: notes || 'Vitals checked and verified by PACU nurse.',
    };

    try {
      const res = await otService.recordRecoveryVitals(recovery._id, payload);
      const updated = res?.data?.data || res?.data;
      if (onSuccess) onSuccess(updated);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to record recovery vitals.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ot-modal-overlay">
      <div className="ot-modal-dialog" style={{ maxWidth: '640px', width: '95%' }}>
        <div className="ot-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Activity className="ot-modal-icon" style={{ color: '#0891b2' }} />
            <div>
              <h2 className="ot-modal-title">Record PACU Vital Signs</h2>
              <p className="ot-modal-sub">
                Patient: <strong>{recovery.patient?.name}</strong> ({recovery.patient?.patientId || recovery.recoveryId}) • Bay: <strong>{recovery.recoveryBed?.bedNumber || 'PACU Bay'}</strong>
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

        {warnings.length > 0 && (
          <div style={{ margin: '1rem 1.5rem 0', padding: '0.75rem', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', fontSize: '0.82rem', color: '#b45309' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              <AlertTriangle size={16} /> Clinical Parameter Warning
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
              {warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="ot-modal-body" style={{ maxHeight: 'calc(80vh - 140px)', overflowY: 'auto' }}>
            {/* Blood Pressure & Heart Rate */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
              <div className="ot-form-group">
                <label className="ot-form-label">Systolic (mmHg) *</label>
                <input
                  type="number"
                  className="ot-form-input"
                  value={systolic}
                  onChange={(e) => setSystolic(e.target.value)}
                  min="50"
                  max="250"
                  required
                />
              </div>
              <div className="ot-form-group">
                <label className="ot-form-label">Diastolic (mmHg) *</label>
                <input
                  type="number"
                  className="ot-form-input"
                  value={diastolic}
                  onChange={(e) => setDiastolic(e.target.value)}
                  min="30"
                  max="150"
                  required
                />
              </div>
              <div className="ot-form-group">
                <label className="ot-form-label">Heart Rate (bpm) *</label>
                <input
                  type="number"
                  className="ot-form-input"
                  value={heartRate}
                  onChange={(e) => setHeartRate(e.target.value)}
                  min="30"
                  max="220"
                  required
                />
              </div>
            </div>

            {/* Respiration, SpO2 & Temp */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
              <div className="ot-form-group">
                <label className="ot-form-label">Resp Rate (/min) *</label>
                <input
                  type="number"
                  className="ot-form-input"
                  value={respiratoryRate}
                  onChange={(e) => setRespiratoryRate(e.target.value)}
                  min="6"
                  max="50"
                  required
                />
              </div>
              <div className="ot-form-group">
                <label className="ot-form-label">SpO2 (%) *</label>
                <input
                  type="number"
                  className="ot-form-input"
                  value={oxygenSaturation}
                  onChange={(e) => setOxygenSaturation(e.target.value)}
                  min="50"
                  max="100"
                  required
                />
              </div>
              <div className="ot-form-group">
                <label className="ot-form-label">Temperature (°C) *</label>
                <input
                  type="number"
                  step="0.1"
                  className="ot-form-input"
                  value={temperature}
                  onChange={(e) => setTemperature(e.target.value)}
                  min="32"
                  max="43"
                  required
                />
              </div>
            </div>

            {/* Consciousness & Pain */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
              <div className="ot-form-group">
                <label className="ot-form-label">Consciousness (AVPU)</label>
                <select
                  className="ot-form-select"
                  value={consciousness}
                  onChange={(e) => setConsciousness(e.target.value)}
                >
                  <option value="Alert">Alert (Spontaneous eye opening)</option>
                  <option value="Voice">Responds to Verbal Stimuli</option>
                  <option value="Pain">Responds to Painful Stimuli</option>
                  <option value="Unresponsive">Unresponsive</option>
                </select>
              </div>
              <div className="ot-form-group">
                <label className="ot-form-label">Pain Score (0 - 10)</label>
                <input
                  type="number"
                  className="ot-form-input"
                  value={painScore}
                  onChange={(e) => setPainScore(e.target.value)}
                  min="0"
                  max="10"
                  required
                />
              </div>
            </div>

            {/* Oxygen Support */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
              <div className="ot-form-group">
                <label className="ot-form-label">O2 Delivery Method</label>
                <select
                  className="ot-form-select"
                  value={deliveryMethod}
                  onChange={(e) => setDeliveryMethod(e.target.value)}
                >
                  <option value="Room Air">Room Air (No oxygen)</option>
                  <option value="Nasal Cannula">Nasal Cannula</option>
                  <option value="Face Mask">Simple Face Mask</option>
                  <option value="Venturi">Venturi Mask</option>
                  <option value="High Flow">High-Flow Nasal Cannula</option>
                  <option value="Endotracheal Tube">Endotracheal Tube / Ventilator</option>
                </select>
              </div>
              <div className="ot-form-group">
                <label className="ot-form-label">Flow Rate (L/min)</label>
                <input
                  type="number"
                  step="0.5"
                  className="ot-form-input"
                  value={flowRateLpm}
                  onChange={(e) => setFlowRateLpm(e.target.value)}
                  placeholder="e.g. 2"
                />
              </div>
            </div>

            {/* Clinical Observations */}
            <div className="ot-form-group">
              <label className="ot-form-label">Observation Notes</label>
              <textarea
                className="ot-form-textarea"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Airway maintainable, peripheral pulses palpable, regular rhythm, no distress."
              />
            </div>
          </div>

          <div className="ot-modal-footer">
            <button type="button" className="ot-btn ot-btn--outline" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="ot-btn ot-btn--primary" disabled={submitting}>
              {submitting ? 'Saving Vitals...' : 'Record Vital Signs'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

