/**
 * Assign Surgery Team Modal
 * 
 * Direct integration with Scheduled Surgeries:
 * - Load surgery details (MRN, Procedure, Date, Time, OT Room)
 * - Option to apply an existing Surgical Team template
 * - Individual role assignment (Lead Surgeon, Assistant Surgeon, Anesthetist, Scrub Nurse, Circulating Nurse, OT Technician)
 * - Live real-time conflict detection (leave, overlap, role eligibility)
 * - Saves assignment with audit log and in-app notifications
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Users,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  Layers,
  Sparkles,
  Stethoscope,
  Scissors
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function AssignSurgeryTeamModal({ isOpen, onClose, onAssigned, initialSurgery = null }) {
  const [selectedSurgeryId, setSelectedSurgeryId] = useState('');
  const [surgeriesList, setSurgeriesList] = useState([]);
  const [currentSurgery, setCurrentSurgery] = useState(null);

  // Teams templates
  const [teamsTemplates, setTeamsTemplates] = useState([]);
  const [selectedTeamTemplateId, setSelectedTeamTemplateId] = useState('');

  // Role selections
  const [leadSurgeon, setLeadSurgeon] = useState('');
  const [assistantSurgeon, setAssistantSurgeon] = useState('');
  const [anesthetist, setAnesthetist] = useState('');
  const [scrubNurse, setScrubNurse] = useState('');
  const [circulatingNurse, setCirculatingNurse] = useState('');
  const [otTechnician, setOtTechnician] = useState('');
  const [assignmentReason, setAssignmentReason] = useState('Standard surgical team assignment');

  // Staff list & validation
  const [allStaff, setAllStaff] = useState([]);
  const [validationResult, setValidationResult] = useState({ isValid: true, conflicts: [] });
  const [isValidating, setIsValidating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    loadSurgeriesAndTeams();
  }, [isOpen]);

  useEffect(() => {
    if (initialSurgery) {
      setSelectedSurgeryId(initialSurgery._id);
      setCurrentSurgery(initialSurgery);
      populateFromSurgery(initialSurgery);
    }
  }, [initialSurgery]);

  const loadSurgeriesAndTeams = async () => {
    try {
      const [surgRes, teamRes, staffRes] = await Promise.all([
        otService.getSurgeries({ limit: 50 }),
        otService.getSurgicalTeamsList({ status: 'active' }),
        otService.getSurgicalStaffDirectory({ limit: 100 }),
      ]);

      const surgPayload = surgRes?.data?.data || surgRes?.data;
      if ((surgRes?.success || surgRes?.data?.success) && surgPayload) {
        const list = surgPayload?.surgeries || (Array.isArray(surgPayload) ? surgPayload : []);
        setSurgeriesList(list.filter((s) => !['cancelled', 'completed'].includes(s.status)));
      }

      const teamPayload = teamRes?.data?.data || teamRes?.data;
      if ((teamRes?.success || teamRes?.data?.success) && teamPayload) {
        setTeamsTemplates(Array.isArray(teamPayload) ? teamPayload : (teamPayload?.teams || []));
      }

      const staffPayload = staffRes?.data?.data || staffRes?.data;
      if ((staffRes?.success || staffRes?.data?.success) && staffPayload) {
        setAllStaff(Array.isArray(staffPayload) ? staffPayload : (staffPayload?.staff || []));
      }
    } catch (err) {
      console.error('Failed to load team assignment prerequisites:', err);
    }
  };

  const populateFromSurgery = (surg) => {
    setLeadSurgeon(surg.leadSurgeon?._id || surg.leadSurgeon || '');
    setAssistantSurgeon(surg.assistantSurgeon?._id || surg.assistantSurgeon || '');
    setAnesthetist(surg.anesthetist?._id || surg.anesthetist || '');
    setScrubNurse(surg.scrubNurse?._id || surg.scrubNurse || '');
    setCirculatingNurse(surg.circulatingNurse?._id || surg.circulatingNurse || '');
    setOtTechnician(surg.otTechnician?._id || surg.otTechnician || '');
    setSelectedTeamTemplateId(surg.surgicalTeam || '');
  };

  const handleSurgeryChange = (surgId) => {
    setSelectedSurgeryId(surgId);
    const found = surgeriesList.find((s) => String(s._id) === String(surgId));
    setCurrentSurgery(found || null);
    if (found) {
      populateFromSurgery(found);
    }
  };

  // Quick Apply Team Template
  const handleApplyTemplate = (teamId) => {
    setSelectedTeamTemplateId(teamId);
    if (!teamId) return;

    const team = teamsTemplates.find((t) => String(t._id) === String(teamId));
    if (!team) return;

    // Map template roles
    setLeadSurgeon(team.teamLeader?._id || team.teamLeader || '');

    for (const m of team.members || []) {
      const staffId = m.staff?._id || m.staff;
      if (m.role === 'assistant_surgeon') setAssistantSurgeon(staffId);
      if (m.role === 'anesthetist') setAnesthetist(staffId);
      if (m.role === 'scrub_nurse') setScrubNurse(staffId);
      if (m.role === 'circulating_nurse') setCirculatingNurse(staffId);
      if (m.role === 'ot_technician') setOtTechnician(staffId);
    }
  };

  // Real-time conflict validation
  useEffect(() => {
    if (!selectedSurgeryId || !leadSurgeon) return;

    const checkTimeout = setTimeout(async () => {
      setIsValidating(true);
      try {
        const payload = {
          surgeryId: selectedSurgeryId,
          leadSurgeon,
          assistantSurgeon: assistantSurgeon || undefined,
          anesthetist: anesthetist || undefined,
          scrubNurse: scrubNurse || undefined,
          circulatingNurse: circulatingNurse || undefined,
          otTechnician: otTechnician || undefined,
        };
        const res = await otService.validateTeamAssignment(payload);
        const valData = res?.data?.data || res?.data;
        if ((res?.success || res?.data?.success) && valData) {
          setValidationResult(valData);
        }
      } catch (err) {
        console.error('Validation error:', err);
      } finally {
        setIsValidating(false);
      }
    }, 300);

    return () => clearTimeout(checkTimeout);
  }, [selectedSurgeryId, leadSurgeon, assistantSurgeon, anesthetist, scrubNurse, circulatingNurse, otTechnician]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!selectedSurgeryId) {
      setError('Please select a surgery');
      return;
    }
    if (!leadSurgeon) {
      setError('Lead Primary Surgeon is mandatory');
      return;
    }
    if (!validationResult.isValid && validationResult.conflicts.length > 0) {
      setError(`Cannot assign team with active conflicts: ${validationResult.conflicts.map((c) => c.reason).join('; ')}`);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        surgeryId: selectedSurgeryId,
        surgicalTeamId: selectedTeamTemplateId || undefined,
        leadSurgeon,
        assistantSurgeon: assistantSurgeon || null,
        anesthetist: anesthetist || null,
        scrubNurse: scrubNurse || null,
        circulatingNurse: circulatingNurse || null,
        otTechnician: otTechnician || null,
        reason: assignmentReason,
      };

      const res = await otService.assignSurgeryTeam(payload);
      if (res?.success || res?.data?.success) {
        if (onAssigned) onAssigned(res?.data?.data || res?.data);
        onClose();
      } else {
        setError(res?.message || res?.data?.message || 'Failed to assign surgical team');
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Error saving team assignment');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  // Filter staff by category for cleaner dropdowns
  const surgeonsList = allStaff.filter((s) => s.roleName === 'DOCTOR');
  const anesthetistsList = allStaff.filter(
    (s) => s.roleName === 'DOCTOR' || (s.eligibleRoles || []).includes('anesthetist')
  );
  const nursesList = allStaff.filter((s) => s.roleName === 'NURSE');
  const techsList = allStaff.filter((s) => s.roleName === 'OT_STAFF');

  return (
    <div className="ot-modal-backdrop">
      <div className="ot-modal-card" style={{ maxWidth: 720, width: '95%' }}>
        <div className="ot-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: '#ecfeff',
                color: '#0891b2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Scissors style={{ width: 20, height: 20 }} />
            </div>
            <div>
              <h3 className="ot-modal-title" style={{ margin: 0 }}>
                Assign Surgical Team to Procedure
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                Verify staff availability, role eligibility, and assign complete surgical workforce.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="ot-modal-close" title="Close">
            <X style={{ width: 20, height: 20 }} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="ot-modal-body" style={{ maxHeight: '68vh', overflowY: 'auto', padding: '1.5rem' }}>
            {error && (
              <div className="ot-error-card" style={{ marginBottom: '1rem' }}>
                <AlertTriangle style={{ width: 16, height: 16 }} />
                <span>{error}</span>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              {/* Step 1: Select Surgery */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Target Scheduled Surgery *
                </label>
                <select
                  required
                  value={selectedSurgeryId}
                  onChange={(e) => handleSurgeryChange(e.target.value)}
                  className="ot-filter-select"
                  style={{ width: '100%' }}
                >
                  <option value="">-- Select Scheduled Surgery --</option>
                  {surgeriesList.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.bookingId} • {s.procedureName} ({s.patientName || 'Patient'}) • {s.scheduledDateStr} {s.scheduledStartTime} ({s.theatreCode})
                    </option>
                  ))}
                </select>
              </div>

              {/* Surgery Info Banner */}
              {currentSurgery && (
                <div
                  style={{
                    background: '#f8fafc',
                    padding: '0.75rem 1rem',
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: '0.5rem',
                    fontSize: '0.78rem',
                  }}
                >
                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.7rem' }}>Patient</span>
                    <strong>{currentSurgery.patientName || 'Patient'}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.7rem' }}>Theatre</span>
                    <strong style={{ color: '#0891b2' }}>{currentSurgery.theatreCode || 'OT-01'}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.7rem' }}>Date & Time</span>
                    <strong>{currentSurgery.scheduledDateStr} {currentSurgery.scheduledStartTime}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.7rem' }}>Status</span>
                    <span className={`ot-status-pill ot-status-pill--${currentSurgery.status || 'scheduled'}`}>
                      {currentSurgery.status}
                    </span>
                  </div>
                </div>
              )}

              {/* Step 2: Option to Apply Team Template */}
              <div
                style={{
                  background: '#f0fdfa',
                  border: '1px solid #ccfbf1',
                  borderRadius: 8,
                  padding: '0.85rem 1rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Sparkles style={{ width: 16, height: 16, color: '#0f766e' }} />
                    <strong style={{ fontSize: '0.82rem', color: '#0f766e' }}>
                      Quick Apply Reusable Surgical Team Template
                    </strong>
                  </div>
                  <span style={{ fontSize: '0.7rem', color: '#0f766e' }}>Optional</span>
                </div>
                <select
                  value={selectedTeamTemplateId}
                  onChange={(e) => handleApplyTemplate(e.target.value)}
                  className="ot-filter-select"
                  style={{ width: '100%', background: '#ffffff' }}
                >
                  <option value="">-- Custom Team (or select template to auto-populate) --</option>
                  {teamsTemplates.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name} ({t.teamCode}) • Leader: {t.teamLeaderName} • {t.members?.length || 0} members
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 3: Role Dropdowns */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Lead Primary Surgeon *
                  </label>
                  <select
                    required
                    value={leadSurgeon}
                    onChange={(e) => setLeadSurgeon(e.target.value)}
                    className="ot-filter-select"
                    style={{ width: '100%' }}
                  >
                    <option value="">-- Select Lead Surgeon --</option>
                    {surgeonsList.map((s) => (
                      <option key={s._id} value={s._id}>
                        Dr. {s.name} ({s.department} • {s.specialization})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Assistant Surgeon
                  </label>
                  <select
                    value={assistantSurgeon}
                    onChange={(e) => setAssistantSurgeon(e.target.value)}
                    className="ot-filter-select"
                    style={{ width: '100%' }}
                  >
                    <option value="">-- None / Select Assistant --</option>
                    {surgeonsList.map((s) => (
                      <option key={s._id} value={s._id}>
                        Dr. {s.name} ({s.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Consultant Anesthetist
                  </label>
                  <select
                    value={anesthetist}
                    onChange={(e) => setAnesthetist(e.target.value)}
                    className="ot-filter-select"
                    style={{ width: '100%' }}
                  >
                    <option value="">-- Select Anesthetist --</option>
                    {anesthetistsList.map((s) => (
                      <option key={s._id} value={s._id}>
                        Dr. {s.name} ({s.specialization || 'Anesthesia'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Lead Scrub Nurse
                  </label>
                  <select
                    value={scrubNurse}
                    onChange={(e) => setScrubNurse(e.target.value)}
                    className="ot-filter-select"
                    style={{ width: '100%' }}
                  >
                    <option value="">-- Select Scrub Nurse --</option>
                    {nursesList.map((s) => (
                      <option key={s._id} value={s._id}>
                        Nurse {s.name} ({s.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Circulating Nurse
                  </label>
                  <select
                    value={circulatingNurse}
                    onChange={(e) => setCirculatingNurse(e.target.value)}
                    className="ot-filter-select"
                    style={{ width: '100%' }}
                  >
                    <option value="">-- Select Circulating Nurse --</option>
                    {nursesList.map((s) => (
                      <option key={s._id} value={s._id}>
                        Nurse {s.name} ({s.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    OT Technician
                  </label>
                  <select
                    value={otTechnician}
                    onChange={(e) => setOtTechnician(e.target.value)}
                    className="ot-filter-select"
                    style={{ width: '100%' }}
                  >
                    <option value="">-- Select OT Technician --</option>
                    {techsList.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} ({s.designation || 'Technician'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Step 4: Live Conflict Feedback Alert */}
              {isValidating && (
                <div style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Clock style={{ width: 14, height: 14 }} className="animate-spin" />
                  <span>Verifying staff availability and checking schedule conflicts...</span>
                </div>
              )}

              {!isValidating && validationResult.conflicts.length > 0 && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 8,
                    padding: '0.75rem 1rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#991b1b', marginBottom: '0.35rem' }}>
                    <AlertTriangle style={{ width: 16, height: 16 }} />
                    <strong style={{ fontSize: '0.8rem' }}>Assignment Conflicts Detected:</strong>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.75rem', color: '#b91c1c' }}>
                    {validationResult.conflicts.map((c, i) => (
                      <li key={i}>{c.reason}</li>
                    ))}
                  </ul>
                </div>
              )}

              {!isValidating && validationResult.isValid && leadSurgeon && (
                <div
                  style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: 8,
                    padding: '0.65rem 1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    color: '#15803d',
                    fontSize: '0.8rem',
                  }}
                >
                  <CheckCircle2 style={{ width: 16, height: 16 }} />
                  <span>All selected staff members are verified available with no scheduling or leave conflicts.</span>
                </div>
              )}

              {/* Step 5: Reason */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Assignment Note / Reason
                </label>
                <input
                  type="text"
                  value={assignmentReason}
                  onChange={(e) => setAssignmentReason(e.target.value)}
                  placeholder="e.g. Assigned standard surgical unit roster"
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: '0.8rem',
                  }}
                />
              </div>
            </div>
          </div>

          <div className="ot-modal-footer">
            <button type="button" onClick={onClose} className="ot-btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (validationResult.conflicts.length > 0 && !isValidating)}
              className="ot-btn-primary"
            >
              <ShieldCheck style={{ width: 16, height: 16 }} />
              <span>{submitting ? 'Confirming Assignment...' : 'Confirm Team Assignment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

