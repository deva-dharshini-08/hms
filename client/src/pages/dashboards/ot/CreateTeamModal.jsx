/**
 * Create / Edit Surgical Team Modal
 * 
 * Supports defining reusable surgical units:
 * - Team Name & Code
 * - Department / Specialty
 * - Description & Branch
 * - Team Leader (Primary Surgeon)
 * - Roster of Members (Assistant Surgeon, Anesthetist, Scrub Nurse, Circulating Nurse, Technician)
 * - Real-time role validation
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Users,
  Plus,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  Award
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function CreateTeamModal({ isOpen, onClose, onCreated, teamToEdit = null }) {
  const [name, setName] = useState('');
  const [teamCode, setTeamCode] = useState('');
  const [department, setDepartment] = useState('General Surgery');
  const [specialty, setSpecialty] = useState('');
  const [description, setDescription] = useState('');
  const [teamLeader, setTeamLeader] = useState('');
  const [members, setMembers] = useState([]);
  const [status, setStatus] = useState('active');

  const [availableStaff, setAvailableStaff] = useState([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const DEPARTMENTS = [
    'General Surgery',
    'Orthopedics',
    'Cardiology',
    'Neurology',
    'Obstetrics & Gynecology',
    'Emergency Medicine',
    'Pediatrics',
    'Oncology',
  ];

  const OT_ROLES = [
    { value: 'primary_surgeon', label: 'Primary Surgeon' },
    { value: 'assistant_surgeon', label: 'Assistant Surgeon' },
    { value: 'anesthetist', label: 'Anesthetist' },
    { value: 'scrub_nurse', label: 'Scrub Nurse' },
    { value: 'circulating_nurse', label: 'Circulating Nurse' },
    { value: 'ot_nurse', label: 'OT Nurse' },
    { value: 'ot_technician', label: 'OT Technician' },
    { value: 'anesthesia_technician', label: 'Anesthesia Technician' },
    { value: 'support_staff', label: 'Support Staff' },
  ];

  useEffect(() => {
    if (!isOpen) return;
    loadStaff();

    if (teamToEdit) {
      setName(teamToEdit.name || '');
      setTeamCode(teamToEdit.teamCode || '');
      setDepartment(teamToEdit.department || 'General Surgery');
      setSpecialty(teamToEdit.specialty || '');
      setDescription(teamToEdit.description || '');
      setTeamLeader(teamToEdit.teamLeader?._id || teamToEdit.teamLeader || '');
      setMembers(
        (teamToEdit.members || []).map((m) => ({
          staff: m.staff?._id || m.staff,
          staffName: m.staffName || '',
          role: m.role || 'support_staff',
          roleDisplayName: m.roleDisplayName || m.role,
        }))
      );
      setStatus(teamToEdit.status || 'active');
    } else {
      setName('');
      setTeamCode('');
      setDepartment('General Surgery');
      setSpecialty('');
      setDescription('');
      setTeamLeader('');
      setMembers([]);
      setStatus('active');
    }
  }, [isOpen, teamToEdit]);

  const loadStaff = async () => {
    setLoadingStaff(true);
    try {
      const res = await otService.getSurgicalStaffDirectory({ limit: 100 });
      const staffData = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && staffData) {
        setAvailableStaff(Array.isArray(staffData) ? staffData : (staffData?.staff || []));
      }
    } catch (err) {
      console.error('Failed to load staff for team modal:', err);
    } finally {
      setLoadingStaff(false);
    }
  };

  const handleAddMember = () => {
    setMembers((prev) => [
      ...prev,
      {
        staff: '',
        staffName: '',
        role: 'scrub_nurse',
        roleDisplayName: 'Scrub Nurse',
      },
    ]);
  };

  const handleRemoveMember = (index) => {
    setMembers((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleMemberChange = (index, field, value) => {
    setMembers((prev) => {
      const updated = [...prev];
      if (field === 'staff') {
        const found = availableStaff.find((s) => String(s._id) === String(value));
        updated[index].staff = value;
        updated[index].staffName = found ? `${found.firstName} ${found.lastName}` : '';
      } else if (field === 'role') {
        const foundRole = OT_ROLES.find((r) => r.value === value);
        updated[index].role = value;
        updated[index].roleDisplayName = foundRole ? foundRole.label : value;
      }
      return updated;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Team name is required');
      return;
    }
    if (!department) {
      setError('Department is required');
      return;
    }
    if (!teamLeader) {
      setError('Please select a Primary Surgeon / Team Leader');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        teamCode: teamCode.trim().toUpperCase() || undefined,
        department,
        specialty: specialty.trim(),
        description: description.trim(),
        teamLeader,
        members: members.filter((m) => !!m.staff),
        status,
      };

      let res;
      if (teamToEdit?._id) {
        res = await otService.updateSurgicalTeam(teamToEdit._id, payload);
      } else {
        res = await otService.createSurgicalTeam(payload);
      }

      if (res?.success || res?.data?.success) {
        if (onCreated) onCreated(res?.data?.data || res?.data);
        onClose();
      } else {
        setError(res?.message || res?.data?.message || 'Failed to save surgical team');
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save team');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  // Filter doctors for team leader dropdown
  const eligibleLeaders = availableStaff.filter((s) => s.roleName === 'DOCTOR');

  return (
    <div className="ot-modal-backdrop">
      <div className="ot-modal-card" style={{ maxWidth: 680, width: '95%' }}>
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
              <Users style={{ width: 20, height: 20 }} />
            </div>
            <div>
              <h3 className="ot-modal-title" style={{ margin: 0 }}>
                {teamToEdit ? 'Edit Surgical Team' : 'Create Reusable Surgical Team'}
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                Define surgical unit templates, leaders, and standard operating rosters.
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

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Row 1: Name and Code */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Team Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. General Surgery Alpha"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Team Code
                  </label>
                  <input
                    type="text"
                    value={teamCode}
                    onChange={(e) => setTeamCode(e.target.value)}
                    placeholder="AUTO"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                      textTransform: 'uppercase',
                    }}
                  />
                </div>
              </div>

              {/* Row 2: Department and Specialty */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Department *
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="ot-filter-select"
                    style={{ width: '100%' }}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Sub-Specialty / Scope
                  </label>
                  <input
                    type="text"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    placeholder="e.g. Laparoscopic, Trauma, Joint Replacement"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>
              </div>

              {/* Row 3: Team Leader */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Team Leader (Primary Surgeon) *
                </label>
                <select
                  required
                  value={teamLeader}
                  onChange={(e) => setTeamLeader(e.target.value)}
                  className="ot-filter-select"
                  style={{ width: '100%' }}
                >
                  <option value="">-- Select Primary Lead Surgeon --</option>
                  {eligibleLeaders.map((d) => (
                    <option key={d._id} value={d._id}>
                      Dr. {d.firstName} {d.lastName} ({d.department} • {d.specialization || 'Surgeon'})
                    </option>
                  ))}
                </select>
              </div>

              {/* Row 4: Description */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Description / Operational Role
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Operational scope, call shifts, or case types handled by this team..."
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: '0.82rem',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              {/* Row 5: Members List */}
              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
                      Roster Members ({members.length})
                    </h4>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                      Add assistant surgeons, anesthetists, nurses, and technicians to this team.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddMember}
                    className="ot-btn-secondary"
                    style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem' }}
                  >
                    <Plus style={{ width: 14, height: 14 }} />
                    <span>Add Member</span>
                  </button>
                </div>

                {members.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8', fontStyle: 'italic', textAlign: 'center', padding: '0.75rem 0' }}>
                    No additional team members added. Click "Add Member" to assign scrub nurses, anesthetists, or technicians.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {members.map((m, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1.5fr 1fr 32px',
                          gap: '0.5rem',
                          alignItems: 'center',
                          background: '#ffffff',
                          padding: '0.5rem 0.75rem',
                          borderRadius: 6,
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <select
                          required
                          value={m.staff}
                          onChange={(e) => handleMemberChange(idx, 'staff', e.target.value)}
                          className="ot-filter-select"
                          style={{ fontSize: '0.78rem' }}
                        >
                          <option value="">-- Select Staff Member --</option>
                          {availableStaff.map((s) => (
                            <option key={s._id} value={s._id}>
                              {s.name} ({s.roleName} • {s.department})
                            </option>
                          ))}
                        </select>

                        <select
                          value={m.role}
                          onChange={(e) => handleMemberChange(idx, 'role', e.target.value)}
                          className="ot-filter-select"
                          style={{ fontSize: '0.78rem' }}
                        >
                          {OT_ROLES.map((r) => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => handleRemoveMember(idx)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#ef4444',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          title="Remove Member"
                        >
                          <Trash2 style={{ width: 16, height: 16 }} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="ot-modal-footer">
            <button type="button" onClick={onClose} className="ot-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="ot-btn-primary">
              <ShieldCheck style={{ width: 16, height: 16 }} />
              <span>{submitting ? 'Saving Team...' : (teamToEdit ? 'Save Changes' : 'Create Team')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

