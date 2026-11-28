/**
 * Admit Patient to Post-Op Recovery (PACU) Modal
 * Links surgery, patient, and available PACU bay with baseline handover vitals.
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
  AlertCircle,
  CheckCircle2,
  FileText,
  Clock
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function AdmitRecoveryModal({ isOpen, onClose, onSuccess, initialSurgeryId }) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Options
  const [eligibleSurgeries, setEligibleSurgeries] = useState([]);
  const [bays, setBays] = useState([]);

  // Form State
  const [selectedSurgeryId, setSelectedSurgeryId] = useState(initialSurgeryId || '');
  const [selectedBedId, setSelectedBedId] = useState('');
  const [assignedNurseName, setAssignedNurseName] = useState('');
  const [consciousnessLevel, setConsciousnessLevel] = useState('Responds to Voice');
  const [airwayStatus, setAirwayStatus] = useState('Extubated / Patent');
  const [bloodLossMl, setBloodLossMl] = useState('150');
  const [handoverNotes, setHandoverNotes] = useState('');

  // Initial Vitals
  const [systolic, setSystolic] = useState('120');
  const [diastolic, setDiastolic] = useState('80');
  const [heartRate, setHeartRate] = useState('78');
  const [respiratoryRate, setRespiratoryRate] = useState('16');
  const [oxygenSaturation, setOxygenSaturation] = useState('98');
  const [temperature, setTemperature] = useState('36.8');
  const [painScore, setPainScore] = useState('2');

  useEffect(() => {
    if (isOpen) {
      loadInitialData();
    }
  }, [isOpen]);

  const loadInitialData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [surgRes, bayRes] = await Promise.all([
        otService.getEligibleSurgeriesForRecovery(),
        otService.getRecoveryBays(),
      ]);

      const surgList = surgRes?.data?.data || surgRes?.data || [];
      const bayList = bayRes?.data?.data || bayRes?.data || [];

      setEligibleSurgeries(surgList);
      setBays(bayList);

      if (initialSurgeryId) {
        setSelectedSurgeryId(initialSurgeryId);
      } else if (surgList.length > 0) {
        setSelectedSurgeryId(surgList[0]._id);
      }

      const availableBay = bayList.find((b) => b.status === 'Available');
      if (availableBay) {
        setSelectedBedId(availableBay._id);
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load eligible surgeries or recovery bays.');
    } finally {
      setLoading(false);
    }
  };

  const selectedSurgery = eligibleSurgeries.find((s) => s._id === selectedSurgeryId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedSurgeryId) {
      setError('Please select an eligible surgery');
      return;
    }
    if (!selectedBedId) {
      setError('Please select a recovery bed/bay');
      return;
    }

    setSubmitting(true);
    setError(null);

    const payload = {
      surgeryId: selectedSurgeryId,
      bedId: selectedBedId,
      assignedNurse: assignedNurseName || 'PACU Staff Nurse',
      consciousnessLevel,
      airwayStatus,
      bloodLossMl: Number(bloodLossMl) || 0,
      handoverNotes: handoverNotes || 'Patient transferred from OR in stable condition. Vital signs stable.',
      initialVitals: {
        bloodPressure: {
          systolic: Number(systolic),
          diastolic: Number(diastolic),
        },
        heartRate: Number(heartRate),
        respiratoryRate: Number(respiratoryRate),
        oxygenSaturation: Number(oxygenSaturation),
        temperature: Number(temperature),
        painScore: Number(painScore),
        consciousness: consciousnessLevel,
      },
    };

    try {
      const res = await otService.admitPatientToRecovery(payload);
      const admitted = res?.data?.data || res?.data;
      if (onSuccess) onSuccess(admitted);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to admit patient to recovery.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="ot-modal-overlay">
      <div className="ot-modal-dialog" style={{ maxWidth: '780px', width: '95%' }}>
        <div className="ot-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Activity className="ot-modal-icon" style={{ color: '#0891b2' }} />
            <div>
              <h2 className="ot-modal-title">Admit Patient to Post-Op Recovery (PACU)</h2>
              <p className="ot-modal-sub">Document clinical handover and register PACU bay occupancy</p>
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

        {loading ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
            <div className="ot-spinner" style={{ margin: '0 auto 0.75rem' }} />
            Loading eligible surgeries and available recovery bays...
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="ot-modal-body" style={{ maxHeight: 'calc(80vh - 140px)', overflowY: 'auto' }}>
              {/* Surgery Selection */}
              <div className="ot-form-group">
                <label className="ot-form-label">
                  Select Completed / In-Recovery Surgery <span style={{ color: '#ef4444' }}>*</span>
                </label>
                {eligibleSurgeries.length === 0 ? (
                  <div style={{ padding: '0.8rem', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#991b1b', fontSize: '0.85rem' }}>
                    No completed surgeries currently pending PACU admission. You can complete a surgery from the Scheduled Surgeries view first.
                  </div>
                ) : (
                  <select
                    className="ot-form-select"
                    value={selectedSurgeryId}
                    onChange={(e) => setSelectedSurgeryId(e.target.value)}
                    required
                  >
                    {eligibleSurgeries.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.bookingId || s._id.slice(-6)} — {s.patient?.name || 'Patient'} ({s.procedureName}) — OR: {s.theatre?.theatreCode || 'OT'}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Selected Surgery Summary Badge */}
              {selectedSurgery && (
                <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', padding: '0.85rem', marginBottom: '1.2rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem', fontSize: '0.82rem' }}>
                  <div><strong>Patient:</strong> {selectedSurgery.patient?.name} ({selectedSurgery.patient?.patientId || 'N/A'})</div>
                  <div><strong>Procedure:</strong> {selectedSurgery.procedureName}</div>
                  <div><strong>Lead Surgeon:</strong> Dr. {selectedSurgery.leadSurgeon?.name || selectedSurgery.leadSurgeon?.lastName || 'Surgeon'}</div>
                  <div><strong>Anesthetist:</strong> Dr. {selectedSurgery.anesthetist?.name || selectedSurgery.anesthetist?.lastName || 'Anesthetist'}</div>
                  <div><strong>OR Suite:</strong> {selectedSurgery.theatre?.theatreCode || selectedSurgery.theatre?.name || 'OT Suite'}</div>
                  <div><strong>Current Status:</strong> <span className="ot-badge ot-badge--pacu_recovery">{selectedSurgery.status}</span></div>
                </div>
              )}

              {/* Recovery Bed Allocation & Nurse */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.2rem' }}>
                <div className="ot-form-group">
                  <label className="ot-form-label">
                    Assigned Recovery Bay / Bed <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <select
                    className="ot-form-select"
                    value={selectedBedId}
                    onChange={(e) => setSelectedBedId(e.target.value)}
                    required
                  >
                    <option value="">-- Select Bay --</option>
                    {bays.map((bay) => (
                      <option
                        key={bay._id}
                        value={bay._id}
                        disabled={bay.status === 'Occupied'}
                      >
                        {bay.bedNumber} ({bay.ward || 'PACU'}) — {bay.status === 'Occupied' ? `Occupied (${bay.currentOccupantName || 'Patient'})` : 'Available'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ot-form-group">
                  <label className="ot-form-label">Assigned PACU Nurse</label>
                  <input
                    type="text"
                    className="ot-form-input"
                    placeholder="e.g. Staff Nurse Priya R."
                    value={assignedNurseName}
                    onChange={(e) => setAssignedNurseName(e.target.value)}
                  />
                </div>
              </div>

              {/* Clinical Handover Baseline */}
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem', marginBottom: '1.2rem' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1e293b', marginBottom: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <FileText size={16} color="#0891b2" /> Clinical Handover Parameters
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.8rem' }}>
                  <div className="ot-form-group">
                    <label className="ot-form-label">Consciousness / AVPU</label>
                    <select
                      className="ot-form-select"
                      value={consciousnessLevel}
                      onChange={(e) => setConsciousnessLevel(e.target.value)}
                    >
                      <option value="Alert">Alert (Fully conscious)</option>
                      <option value="Responds to Voice">Responds to Voice</option>
                      <option value="Responds to Pain">Responds to Pain</option>
                      <option value="Unresponsive">Unresponsive</option>
                    </select>
                  </div>

                  <div className="ot-form-group">
                    <label className="ot-form-label">Airway Status</label>
                    <select
                      className="ot-form-select"
                      value={airwayStatus}
                      onChange={(e) => setAirwayStatus(e.target.value)}
                    >
                      <option value="Extubated / Patent">Extubated / Patent</option>
                      <option value="Endotracheal Tube">Endotracheal Tube (Intubated)</option>
                      <option value="Laryngeal Mask Airway">Laryngeal Mask Airway (LMA)</option>
                      <option value="Tracheostomy">Tracheostomy</option>
                    </select>
                  </div>

                  <div className="ot-form-group">
                    <label className="ot-form-label">Est. Blood Loss (mL)</label>
                    <input
                      type="number"
                      className="ot-form-input"
                      value={bloodLossMl}
                      onChange={(e) => setBloodLossMl(e.target.value)}
                      placeholder="e.g. 150"
                    />
                  </div>
                </div>

                <div className="ot-form-group" style={{ marginTop: '0.75rem' }}>
                  <label className="ot-form-label">Handover Summary & Clinical Notes</label>
                  <textarea
                    className="ot-form-textarea"
                    rows={2}
                    value={handoverNotes}
                    onChange={(e) => setHandoverNotes(e.target.value)}
                    placeholder="Patient received from OR in stable condition. Dressing intact, no active ooze. Normal saline running at 100ml/hr."
                  />
                </div>
              </div>

              {/* Baseline Admission Vitals */}
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1e293b', marginBottom: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Heart size={16} color="#ef4444" /> Baseline PACU Admission Vitals
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
                  <div className="ot-form-group">
                    <label className="ot-form-label">Systolic BP</label>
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
                    <label className="ot-form-label">Diastolic BP</label>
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
                    <label className="ot-form-label">Heart Rate (bpm)</label>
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
                  <div className="ot-form-group">
                    <label className="ot-form-label">Resp Rate (/min)</label>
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
                    <label className="ot-form-label">SpO2 (%)</label>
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
                    <label className="ot-form-label">Temp (°C)</label>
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
                  <div className="ot-form-group">
                    <label className="ot-form-label">Pain (0-10)</label>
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
              </div>
            </div>

            <div className="ot-modal-footer">
              <button type="button" className="ot-btn ot-btn--outline" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button
                type="submit"
                className="ot-btn ot-btn--primary"
                disabled={submitting || eligibleSurgeries.length === 0 || !selectedBedId}
              >
                {submitting ? 'Admitting Patient...' : 'Confirm Admission to PACU'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

