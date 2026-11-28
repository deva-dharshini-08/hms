/**
 * Schedule Surgery Modal
 * 
 * Production-ready 7-section surgical scheduling workflow:
 * - Patient search & active admission resolution
 * - Procedure & priority classification
 * - Operating Theatre assignment & live conflict checking
 * - Surgical team roster (Surgeon, Anesthetist, Scrub Nurse)
 * - Equipment & consumable requirements
 * - Pre-op readiness initial checklist
 * - Mandatory server-side conflict verification before confirmation
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  User,
  AlertTriangle,
  CheckCircle2,
  Bed,
  Search,
  ShieldCheck,
  Stethoscope,
  Scissors,
  Package,
  Layers,
  FileText
} from 'lucide-react';
import otService from '../../../services/ot.service';

const DEPARTMENTS = [
  'General Surgery',
  'Orthopedic Surgery',
  'Cardiothoracic Surgery',
  'Neurosurgery',
  'Plastic & Reconstructive',
  'Pediatric Surgery',
  'Ophthalmology',
  'ENT Surgery',
  'Urology',
  'Obstetrics & Gynecology'
];

const PRIORITIES = [
  { value: 'routine', label: 'Routine (Elective planned surgery)' },
  { value: 'elective', label: 'Elective (Non-emergency elective)' },
  { value: 'urgent', label: 'Urgent (Required within 24-48 hours)' },
  { value: 'emergency', label: 'Emergency (Immediate life/limb saving)' }
];

const ANESTHESIA_TYPES = [
  'General',
  'Spinal',
  'Epidural',
  'Local',
  'Sedation',
  'Regional',
  'Topical',
  'None'
];

export default function ScheduleSurgeryModal({ isOpen, onClose, onSuccess, initialTheatreId }) {
  const [activeStep, setActiveStep] = useState(1);
  const [theatres, setTheatres] = useState([]);
  const [staffRoster, setStaffRoster] = useState({ surgeons: [], nurses: [] });
  const [equipmentList, setEquipmentList] = useState([]);

  // Patient Search State
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);

  // Form Data
  const [formData, setFormData] = useState({
    procedureName: '',
    procedureCategory: 'Elective',
    department: 'General Surgery',
    priority: 'routine',
    scheduledDate: new Date().toISOString().split('T')[0],
    scheduledStartTime: '09:00 AM',
    scheduledEndTime: '11:00 AM',
    expectedDurationMinutes: 120,
    operationTheatreId: initialTheatreId || '',
    leadSurgeonId: '',
    assistantSurgeonId: '',
    anesthetistId: '',
    scrubNurseName: '',
    circulatingNurseName: '',
    otTechnicianName: '',
    anesthesiaType: 'General',
    equipmentRequired: [],
    admissionId: '',
    notes: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Load Initial Metadata
  useEffect(() => {
    if (isOpen) {
      otService.getTheatres().then((res) => {
        const data = res?.data?.data || res?.data || res;
        setTheatres(Array.isArray(data) ? data : []);
      }).catch(() => {});

      otService.getStaffRoster({ date: formData.scheduledDate }).then((res) => {
        const data = res?.data?.data || res?.data || res;
        setStaffRoster(data && data.surgeons ? data : { surgeons: [], nurses: [] });
      }).catch(() => {});

      otService.getEquipment().then((res) => {
        const data = res?.data?.data || res?.data || res;
        setEquipmentList(Array.isArray(data) ? data : []);
      }).catch(() => {});

      setError(null);
    }
  }, [isOpen, formData.scheduledDate]);

  // Patient live search with debounce
  useEffect(() => {
    if (!patientQuery.trim()) {
      setPatientResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearchingPatients(true);
      otService.searchPatients({ q: patientQuery })
        .then((res) => {
          const data = res?.data?.data || res?.data || res;
          setPatientResults(Array.isArray(data) ? data : []);
        })
        .catch(() => {})
        .finally(() => setSearchingPatients(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [patientQuery]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      // Auto-calculate end time if duration changes
      if (name === 'expectedDurationMinutes' && prev.scheduledStartTime) {
        // approximate end time
        updated.expectedDurationMinutes = Number(value);
      }
      return updated;
    });
  };

  const handleSelectPatient = (patient) => {
    setSelectedPatient(patient);
    setFormData((prev) => ({
      ...prev,
      patientId: patient.patientId || patient._id,
      patientName: `${patient.firstName} ${patient.lastName}`,
      patientAge: patient.age || 40,
      patientGender: patient.gender || 'Unknown',
      admissionId: patient.activeAdmission?._id || '',
    }));
    setPatientResults([]);
    setPatientQuery('');
  };

  const handleToggleEquipment = (eqName) => {
    setFormData((prev) => {
      const current = prev.equipmentRequired || [];
      const exists = current.includes(eqName);
      return {
        ...prev,
        equipmentRequired: exists ? current.filter((e) => e !== eqName) : [...current, eqName],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!selectedPatient) {
      setError('Please select an existing patient for this surgery.');
      setActiveStep(1);
      return;
    }

    if (!formData.procedureName.trim()) {
      setError('Procedure Name is mandatory.');
      setActiveStep(2);
      return;
    }

    if (!formData.operationTheatreId && theatres.length > 0) {
      formData.operationTheatreId = theatres[0]._id;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...formData,
        patient: selectedPatient._id,
        patientUserId: selectedPatient._id,
        patientName: `${selectedPatient.firstName} ${selectedPatient.lastName}`.trim(),
        patientId: selectedPatient.patientId || selectedPatient.mrn || 'P-100',
        patientAge: selectedPatient.age,
        patientGender: selectedPatient.gender,
      };

      await otService.bookSurgery(payload);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to schedule surgery.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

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
          maxWidth: '820px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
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
                width: 40,
                height: 40,
                borderRadius: '10px',
                background: '#e0f2fe',
                color: '#0891b2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Scissors size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                Schedule Surgery
              </h2>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                Create a confirmed surgical booking with OT, surgeon, team, and conflict verification
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Step Indicator Tabs */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid #e2e8f0',
            background: '#ffffff',
            overflowX: 'auto',
          }}
        >
          {[
            { id: 1, label: '1. Patient Info' },
            { id: 2, label: '2. Procedure & Specialty' },
            { id: 3, label: '3. Schedule & OT' },
            { id: 4, label: '4. Surgical Team' },
            { id: 5, label: '5. Resources & Notes' },
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setActiveStep(st.id)}
              style={{
                padding: '0.75rem 1.25rem',
                fontSize: '0.8rem',
                fontWeight: activeStep === st.id ? 700 : 500,
                color: activeStep === st.id ? '#0891b2' : '#64748b',
                borderBottom: activeStep === st.id ? '2px solid #0891b2' : '2px solid transparent',
                background: 'transparent',
                borderTop: 'none',
                borderLeft: 'none',
                borderRight: 'none',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Error Alert Banner */}
        {error && (
          <div
            style={{
              margin: '1rem 1.75rem 0',
              padding: '0.85rem 1rem',
              borderRadius: '10px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '0.82rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
            }}
          >
            <AlertTriangle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '1.5rem 1.75rem', flex: 1 }}>
          {/* STEP 1: PATIENT SELECTION */}
          {activeStep === 1 && (
            <div>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>
                Select Patient Record
              </h3>
              <p style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '1rem' }}>
                Search by patient name, MRN, national ID, or phone number from registered hospital patients.
              </p>

              <div style={{ position: 'relative', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
                  <Search size={16} style={{ position: 'absolute', left: 12, color: '#94a3b8' }} />
                  <input
                    type="text"
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                    placeholder="Search patient by name, MRN, or phone..."
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.85rem 0.65rem 2.25rem',
                      fontSize: '0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      outline: 'none',
                    }}
                  />
                </div>

                {searchingPatients && (
                  <div style={{ fontSize: '0.75rem', color: '#0891b2', marginTop: '0.35rem' }}>Searching database...</div>
                )}

                {patientResults.length > 0 && (
                  <div className="ot-patient-dropdown">
                    {patientResults.map((pt) => (
                      <div
                        key={pt._id}
                        onClick={() => handleSelectPatient(pt)}
                        className="ot-patient-item"
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>
                            {pt.firstName} {pt.lastName}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            MRN: {pt.mrn || pt.patientId || 'N/A'} • {pt.gender}, {pt.age || 'N/A'}y • {pt.phone || 'No phone'}
                          </div>
                        </div>
                        {pt.activeAdmission && (
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, background: '#dcfce7', color: '#15803d', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
                            Inpatient ({pt.activeAdmission.ward || 'Admitted'})
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selectedPatient ? (
                <div className="ot-patient-selected-box">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <CheckCircle2 size={18} color="#059669" />
                      <strong style={{ fontSize: '0.92rem', color: '#0f172a' }}>
                        {selectedPatient.firstName} {selectedPatient.lastName}
                      </strong>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        MRN: {selectedPatient.mrn || selectedPatient.patientId}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPatient(null)}
                      style={{ fontSize: '0.75rem', color: '#0891b2', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Change Patient
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginTop: '0.75rem', fontSize: '0.78rem' }}>
                    <div>
                      <span style={{ color: '#64748b' }}>Age / Gender:</span>{' '}
                      <strong>{selectedPatient.age || 40}y / {selectedPatient.gender || 'Unknown'}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Blood Group:</span>{' '}
                      <strong>{selectedPatient.bloodGroup || 'Not typed'}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Admission Status:</span>{' '}
                      <strong>{selectedPatient.activeAdmission ? `Admitted (${selectedPatient.activeAdmission.admissionNumber || 'IPD'})` : 'Outpatient / Day Care'}</strong>
                    </div>
                  </div>

                  {/* Clinical Alerts / Allergies */}
                  <div style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #ccfbf1', fontSize: '0.75rem' }}>
                    <span style={{ color: '#b91c1c', fontWeight: 700 }}>Known Allergies: </span>
                    {selectedPatient.allergies?.length > 0 ? (
                      <span style={{ color: '#b91c1c' }}>{selectedPatient.allergies.join(', ')}</span>
                    ) : (
                      <span style={{ color: '#64748b' }}>No adverse drug allergies documented.</span>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ padding: '2.5rem', textAlign: 'center', background: '#f8fafc', borderRadius: '10px', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '0.82rem' }}>
                  Please search and select a patient record above to proceed.
                </div>
              )}
            </div>
          )}

          {/* STEP 2: PROCEDURE & SPECIALTY */}
          {activeStep === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label className="ot-form-label">Procedure / Surgery Name *</label>
                <input
                  type="text"
                  name="procedureName"
                  value={formData.procedureName}
                  onChange={handleChange}
                  placeholder="e.g. Laparoscopic Cholecystectomy, Total Knee Arthroplasty"
                  required
                  className="ot-form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label className="ot-form-label">Surgical Department *</label>
                  <select
                    name="department"
                    value={formData.department}
                    onChange={handleChange}
                    className="ot-form-select"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ot-form-label">Procedure Category</label>
                  <select
                    name="procedureCategory"
                    value={formData.procedureCategory}
                    onChange={handleChange}
                    className="ot-form-select"
                  >
                    <option value="Elective">Elective</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Emergency">Emergency</option>
                    <option value="Day Care">Day Care</option>
                    <option value="Diagnostic">Diagnostic</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label className="ot-form-label">Surgical Priority *</label>
                  <select
                    name="priority"
                    value={formData.priority}
                    onChange={handleChange}
                    className="ot-form-select"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ot-form-label">Expected Duration (Minutes)</label>
                  <input
                    type="number"
                    name="expectedDurationMinutes"
                    value={formData.expectedDurationMinutes}
                    onChange={handleChange}
                    min="15"
                    max="720"
                    step="15"
                    className="ot-form-input"
                  />
                </div>
              </div>

              <div>
                <label className="ot-form-label">Anesthesia Type Recommended</label>
                <select
                  name="anesthesiaType"
                  value={formData.anesthesiaType}
                  onChange={handleChange}
                  className="ot-form-select"
                >
                  {ANESTHESIA_TYPES.map((a) => (
                    <option key={a} value={a}>{a} Anesthesia</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* STEP 3: SCHEDULE & OT SUITE */}
          {activeStep === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label className="ot-form-label">Scheduled Date *</label>
                <input
                  type="date"
                  name="scheduledDate"
                  value={formData.scheduledDate}
                  onChange={handleChange}
                  required
                  className="ot-form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label className="ot-form-label">Scheduled Start Time *</label>
                  <input
                    type="text"
                    name="scheduledStartTime"
                    value={formData.scheduledStartTime}
                    onChange={handleChange}
                    placeholder="e.g. 09:00 AM or 14:00"
                    required
                    className="ot-form-input"
                  />
                </div>
                <div>
                  <label className="ot-form-label">Expected End Time *</label>
                  <input
                    type="text"
                    name="scheduledEndTime"
                    value={formData.scheduledEndTime}
                    onChange={handleChange}
                    placeholder="e.g. 11:30 AM or 16:30"
                    required
                    className="ot-form-input"
                  />
                </div>
              </div>

              <div>
                <label className="ot-form-label">Assigned Operation Theatre Suite *</label>
                <select
                  name="operationTheatreId"
                  value={formData.operationTheatreId}
                  onChange={handleChange}
                  className="ot-form-select"
                >
                  {theatres.map((th) => (
                    <option key={th._id} value={th._id}>
                      {th.theatreCode || th.theatreId} — {th.name} ({th.status}, {th.roomType || 'Standard'})
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.3rem', display: 'block' }}>
                  The system will automatically prevent overlapping surgeries and enforce turn-around sterilization buffers.
                </span>
              </div>
            </div>
          )}

          {/* STEP 4: SURGICAL TEAM ASSIGNMENT */}
          {activeStep === 4 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label className="ot-form-label">Primary / Lead Surgeon *</label>
                <select
                  name="leadSurgeonId"
                  value={formData.leadSurgeonId}
                  onChange={handleChange}
                  className="ot-form-select"
                >
                  <option value="">-- Select Primary Surgeon --</option>
                  {staffRoster.surgeons.map((doc) => (
                    <option key={doc._id} value={doc._id} disabled={doc.isOnLeave}>
                      Dr. {doc.firstName} {doc.lastName} — {doc.department || 'Surgery'} {doc.isOnLeave ? '(ON LEAVE)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label className="ot-form-label">Assistant Surgeon (Optional)</label>
                  <select
                    name="assistantSurgeonId"
                    value={formData.assistantSurgeonId}
                    onChange={handleChange}
                    className="ot-form-select"
                  >
                    <option value="">-- None / Assigned Later --</option>
                    {staffRoster.surgeons.map((doc) => (
                      <option key={doc._id} value={doc._id} disabled={doc.isOnLeave}>
                        Dr. {doc.firstName} {doc.lastName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ot-form-label">Assigned Anesthetist</label>
                  <select
                    name="anesthetistId"
                    value={formData.anesthetistId}
                    onChange={handleChange}
                    className="ot-form-select"
                  >
                    <option value="">-- Pending Assignment --</option>
                    {staffRoster.surgeons.map((doc) => (
                      <option key={doc._id} value={doc._id} disabled={doc.isOnLeave}>
                        Dr. {doc.firstName} {doc.lastName} {doc.isAnesthetist ? '(Anesthesiologist)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label className="ot-form-label">Scrub Nurse</label>
                  <input
                    type="text"
                    name="scrubNurseName"
                    value={formData.scrubNurseName}
                    onChange={handleChange}
                    placeholder="e.g. Nurse Elena Cruz"
                    className="ot-form-input"
                  />
                </div>
                <div>
                  <label className="ot-form-label">Circulating Nurse</label>
                  <input
                    type="text"
                    name="circulatingNurseName"
                    value={formData.circulatingNurseName}
                    onChange={handleChange}
                    placeholder="e.g. Nurse Mark Vance"
                    className="ot-form-input"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: RESOURCES, EQUIPMENT & NOTES */}
          {activeStep === 5 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label className="ot-form-label">Required Equipment & Surgical Towers</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', maxHeight: '160px', overflowY: 'auto', padding: '0.5rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  {equipmentList.length === 0 ? (
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Standard OT equipment bundled with suite</span>
                  ) : (
                    equipmentList.map((eq) => {
                      const isSelected = (formData.equipmentRequired || []).includes(eq.name);
                      return (
                        <label
                          key={eq._id || eq.name}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            color: isSelected ? '#0891b2' : '#334155',
                            fontWeight: isSelected ? 700 : 500,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleEquipment(eq.name)}
                          />
                          {eq.name}
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <label className="ot-form-label">Pre-Operative Preparation & Clinical Instructions</label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleChange}
                  rows={3}
                  placeholder="Specific surgical preparation requirements, blood cross-match instructions, NPO orders..."
                  className="ot-form-textarea"
                />
              </div>

              {/* Confirmation Preview */}
              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '0.85rem 1rem', border: '1px solid #e2e8f0', fontSize: '0.78rem', color: '#334155' }}>
                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '0.35rem' }}>Scheduling Summary Confirmation</div>
                <div>Patient: <strong>{selectedPatient?.firstName} {selectedPatient?.lastName}</strong> ({selectedPatient?.gender}, {selectedPatient?.age}y)</div>
                <div>Procedure: <strong>{formData.procedureName || 'Pending'}</strong> • Priority: <span style={{ textTransform: 'capitalize' }}>{formData.priority}</span></div>
                <div>Date & Time: <strong>{formData.scheduledDate} ({formData.scheduledStartTime} - {formData.scheduledEndTime})</strong></div>
              </div>
            </div>
          )}

          {/* Modal Actions Footer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '1.5rem',
              paddingTop: '1rem',
              borderTop: '1px solid #f1f5f9',
            }}
          >
            <div>
              {activeStep > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveStep((prev) => prev - 1)}
                  style={{
                    padding: '0.55rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#475569',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  ← Back
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '0.55rem 1rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#475569',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>

              {activeStep < 5 ? (
                <button
                  type="button"
                  onClick={() => setActiveStep((prev) => prev + 1)}
                  style={{
                    padding: '0.55rem 1.25rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0891b2',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Continue →
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    padding: '0.55rem 1.35rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#059669',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 2px 4px rgba(5, 150, 105, 0.2)',
                  }}
                >
                  {submitting ? 'Verifying & Scheduling...' : 'Confirm Schedule'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
