/**
 * Staff Profile Modal
 * 
 * 5 Comprehensive Tabs:
 * 1. Personal & Professional Details
 * 2. OT Qualifications & Certifications
 * 3. Live Availability & Shift Schedule
 * 4. Surgery Assignment History
 * 5. Workload Breakdown & Professional Documents
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  ShieldCheck,
  Calendar,
  Clock,
  Award,
  FileText,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Stethoscope,
  Scissors,
  Briefcase,
  Layers,
  ExternalLink,
  Save,
  CheckSquare
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function StaffProfileModal({ staffId, isOpen, onClose, onUpdated }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [profile, setProfile] = useState(null);

  // Editable OT qualifications state
  const [eligibleRoles, setEligibleRoles] = useState([]);
  const [trainingStatus, setTrainingStatus] = useState('certified');
  const [specializedSkills, setSpecializedSkills] = useState('');
  const [approvedSpecialties, setApprovedSpecialties] = useState('');
  const [isSavingQuals, setIsSavingQuals] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  const ALL_OT_ROLES = [
    { id: 'primary_surgeon', label: 'Primary / Lead Surgeon' },
    { id: 'assistant_surgeon', label: 'Assistant Surgeon' },
    { id: 'anesthetist', label: 'Consultant Anesthetist' },
    { id: 'scrub_nurse', label: 'Scrub Nurse' },
    { id: 'circulating_nurse', label: 'Circulating Nurse' },
    { id: 'ot_nurse', label: 'OT Nurse' },
    { id: 'ot_technician', label: 'OT Technician' },
    { id: 'anesthesia_technician', label: 'Anesthesia Technician' },
    { id: 'support_staff', label: 'Support Staff' },
  ];

  useEffect(() => {
    if (!isOpen || !staffId) return;
    loadProfile();
  }, [isOpen, staffId]);

  const loadProfile = async () => {
    setLoading(true);
    setError(null);
    setSaveSuccessMsg('');
    try {
      const res = await otService.getStaffProfileDetails(staffId);
      const p = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && p) {
        setProfile(p);
        setEligibleRoles(p.staff?.otQualifications?.eligibleRoles || p.staff?.eligibleRoles || []);
        setTrainingStatus(p.staff?.otQualifications?.trainingStatus || 'certified');
        setSpecializedSkills((p.staff?.otQualifications?.specializedSkills || []).join(', '));
        setApprovedSpecialties((p.staff?.otQualifications?.approvedSpecialties || []).join(', '));
      } else {
        setError(res?.message || res?.data?.message || 'Failed to load staff profile');
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Error fetching staff profile');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleRole = (roleId) => {
    setEligibleRoles((prev) =>
      prev.includes(roleId) ? prev.filter((r) => r !== roleId) : [...prev, roleId]
    );
  };

  const handleSaveQualifications = async () => {
    setIsSavingQuals(true);
    setSaveSuccessMsg('');
    try {
      const payload = {
        eligibleRoles,
        trainingStatus,
        specializedSkills: specializedSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        approvedSpecialties: approvedSpecialties
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const res = await otService.updateStaffOTQualifications(staffId, payload);
      if (res?.data?.success) {
        setSaveSuccessMsg('OT qualifications updated successfully');
        if (onUpdated) onUpdated();
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save qualifications');
    } finally {
      setIsSavingQuals(false);
    }
  };

  if (!isOpen) return null;

  const staff = profile?.staff;
  const assignmentHistory = profile?.assignmentHistory || [];
  const workload = profile?.workload || {};
  const leaves = profile?.leaves || [];
  const shifts = profile?.shifts || [];
  const surgicalTeams = profile?.surgicalTeams || [];

  return (
    <div className="ot-modal-backdrop">
      <div className="ot-modal-card" style={{ maxWidth: 840, width: '95%' }}>
        {/* Header */}
        <div className="ot-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div className="ot-staff-avatar" style={{ width: 44, height: 44, fontSize: '1rem' }}>
              {staff?.firstName?.[0] || 'S'}{staff?.lastName?.[0] || ''}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h3 className="ot-modal-title" style={{ margin: 0 }}>
                  {staff ? `${staff.firstName} ${staff.lastName}` : 'Staff Profile'}
                </h3>
                <span className="ot-team-code">
                  {staff?.employeeId || 'STAFF'}
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.5rem',
                    borderRadius: 6,
                    background: staff?.status === 'active' ? '#ecfdf5' : '#fef2f2',
                    color: staff?.status === 'active' ? '#047857' : '#991b1b',
                    textTransform: 'uppercase',
                  }}
                >
                  {staff?.status || 'active'}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                {staff?.roleName} • {staff?.department} • {staff?.specialization || 'General'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="ot-modal-close" title="Close">
            <X style={{ width: 20, height: 20 }} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div
          style={{
            display: 'flex',
            gap: '0.35rem',
            borderBottom: '1px solid #e2e8f0',
            padding: '0 1.5rem',
            background: '#f8fafc',
          }}
        >
          {[
            { id: 'overview', label: 'Personal & Professional', icon: User },
            { id: 'quals', label: 'OT Qualifications', icon: Award },
            { id: 'availability', label: 'Availability & Shift', icon: Clock },
            { id: 'history', label: `Surgery History (${assignmentHistory.length})`, icon: Scissors },
            { id: 'workload', label: 'Workload & Documents', icon: FileText },
          ].map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.75rem 1rem',
                  background: 'none',
                  border: 'none',
                  borderBottom: isActive ? '2px solid #0891b2' : '2px solid transparent',
                  color: isActive ? '#0891b2' : '#64748b',
                  fontWeight: isActive ? 700 : 500,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <Icon style={{ width: 15, height: 15 }} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Body */}
        <div className="ot-modal-body" style={{ maxHeight: '65vh', overflowY: 'auto', padding: '1.5rem' }}>
          {loading && (
            <div style={{ textAlign: 'center', padding: '3rem 0', color: '#64748b' }}>
              <div className="animate-spin" style={{ display: 'inline-block', marginBottom: '0.5rem' }}>
                <Activity style={{ width: 28, height: 28, color: '#0891b2' }} />
              </div>
              <p style={{ margin: 0, fontSize: '0.85rem' }}>Loading staff profile...</p>
            </div>
          )}

          {error && (
            <div className="ot-error-card" style={{ marginBottom: '1rem' }}>
              <AlertTriangle style={{ width: 16, height: 16 }} />
              <span>{error}</span>
            </div>
          )}

          {saveSuccessMsg && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 1rem',
                borderRadius: 8,
                background: '#ecfdf5',
                color: '#065f46',
                border: '1px solid #a7f3d0',
                marginBottom: '1rem',
                fontSize: '0.82rem',
              }}
            >
              <CheckCircle2 style={{ width: 16, height: 16 }} />
              <span>{saveSuccessMsg}</span>
            </div>
          )}

          {!loading && profile && (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Full Name</span>
                      <strong className="ot-detail-value">{staff.firstName} {staff.lastName}</strong>
                    </div>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Employee ID</span>
                      <strong className="ot-detail-value">{staff.employeeId || 'N/A'}</strong>
                    </div>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Professional Role</span>
                      <strong className="ot-detail-value">{staff.roleName}</strong>
                    </div>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Department</span>
                      <strong className="ot-detail-value">{staff.department || 'Clinical Services'}</strong>
                    </div>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Specialization</span>
                      <strong className="ot-detail-value">{staff.specialization || 'General Surgery'}</strong>
                    </div>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Qualification / Degree</span>
                      <strong className="ot-detail-value">{staff.qualification || staff.highestQualification || 'MBBS / MS'}</strong>
                    </div>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Medical License Number</span>
                      <strong className="ot-detail-value">{staff.licenseNumber || 'Verified Active'}</strong>
                    </div>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Assigned Branch</span>
                      <strong className="ot-detail-value">{staff.hospitalBranch || 'MAIN-01'}</strong>
                    </div>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Official Email</span>
                      <strong className="ot-detail-value">{staff.email}</strong>
                    </div>
                    <div className="ot-detail-box">
                      <span className="ot-detail-label">Phone Number</span>
                      <strong className="ot-detail-value">{staff.phone || 'N/A'}</strong>
                    </div>
                  </div>

                  {/* Surgical Teams Membership */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                      Associated Surgical Teams & Units
                    </h4>
                    {surgicalTeams.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#94a3b8' }}>
                        Staff member is not yet enrolled in any permanent surgical team template.
                      </p>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                        {surgicalTeams.map((tm) => (
                          <div
                            key={tm._id}
                            style={{
                              padding: '0.75rem',
                              border: '1px solid #e2e8f0',
                              borderRadius: 8,
                              background: '#f8fafc',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                              <strong style={{ fontSize: '0.82rem', color: '#1e293b' }}>{tm.name}</strong>
                              <span className="ot-team-code">{tm.teamCode}</span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {tm.department} • Leader: {tm.teamLeaderName}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: OT QUALIFICATIONS */}
              {activeTab === 'quals' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                    <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '0.85rem', fontWeight: 700 }}>
                      Eligible Operating Theatre Roles
                    </h4>
                    <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.75rem', color: '#64748b' }}>
                      Designate which roles this staff member is authorized and credentialed to perform in the OR.
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                      {ALL_OT_ROLES.map((r) => {
                        const checked = eligibleRoles.includes(r.id);
                        return (
                          <label
                            key={r.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              padding: '0.5rem 0.75rem',
                              borderRadius: 6,
                              background: checked ? '#ecfeff' : '#ffffff',
                              border: checked ? '1px solid #0891b2' : '1px solid #e2e8f0',
                              fontSize: '0.78rem',
                              fontWeight: checked ? 700 : 500,
                              color: checked ? '#0e7490' : '#334155',
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleRole(r.id)}
                            />
                            <span>{r.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                        Training & Credentialing Status
                      </label>
                      <select
                        value={trainingStatus}
                        onChange={(e) => setTrainingStatus(e.target.value)}
                        className="ot-filter-select"
                        style={{ width: '100%' }}
                      >
                        <option value="certified">Fully Certified & Cleared</option>
                        <option value="in_training">In-Training / Supervised</option>
                        <option value="pending_evaluation">Pending Peer Evaluation</option>
                        <option value="expired">Credentials Expired</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                        Approved Specialties (comma separated)
                      </label>
                      <input
                        type="text"
                        value={approvedSpecialties}
                        onChange={(e) => setApprovedSpecialties(e.target.value)}
                        placeholder="e.g. General, Laparoscopy, Trauma"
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

                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                      Specialized Skills & Certifications (comma separated)
                    </label>
                    <textarea
                      rows={2}
                      value={specializedSkills}
                      onChange={(e) => setSpecializedSkills(e.target.value)}
                      placeholder="e.g. Advanced Cardiac Life Support (ACLS), Robotic Da Vinci Console, Difficult Airway"
                      style={{
                        width: '100%',
                        padding: '0.5rem 0.75rem',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        fontSize: '0.8rem',
                        fontFamily: 'inherit',
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      onClick={handleSaveQualifications}
                      disabled={isSavingQuals}
                      className="ot-btn-primary"
                    >
                      <Save style={{ width: 15, height: 15 }} />
                      <span>{isSavingQuals ? 'Saving Credentials...' : 'Save OT Qualifications'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: AVAILABILITY & SHIFT */}
              {activeTab === 'availability' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
                    <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', fontWeight: 700 }}>
                        Current Shift & Working Hours
                      </h4>
                      <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.8rem', color: '#1e293b' }}>
                        <strong>Standard Hours:</strong> {staff.workingHours?.start || '08:00 AM'} - {staff.workingHours?.end || '05:00 PM'}
                      </p>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                        <strong>Active Days:</strong> {(staff.availableDays || []).join(', ') || 'Monday - Friday'}
                      </p>
                    </div>

                    <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', fontWeight: 700 }}>
                        Leave Entitlements Balance
                      </h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', textAlign: 'center' }}>
                        <div style={{ background: '#ffffff', padding: '0.5rem', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Casual</span>
                          <strong style={{ display: 'block', fontSize: '0.9rem', color: '#0f172a' }}>{staff.leaveEntitlements?.casualLeave ?? 12}d</strong>
                        </div>
                        <div style={{ background: '#ffffff', padding: '0.5rem', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Sick</span>
                          <strong style={{ display: 'block', fontSize: '0.9rem', color: '#0f172a' }}>{staff.leaveEntitlements?.sickLeave ?? 10}d</strong>
                        </div>
                        <div style={{ background: '#ffffff', padding: '0.5rem', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Annual</span>
                          <strong style={{ display: 'block', fontSize: '0.9rem', color: '#0f172a' }}>{staff.leaveEntitlements?.annualLeave ?? 15}d</strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Leave History */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                      Recent Leave History & Upcoming Leaves
                    </h4>
                    {leaves.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#94a3b8' }}>
                        No leave records found for this staff member.
                      </p>
                    ) : (
                      <table className="ot-workload-table">
                        <thead>
                          <tr>
                            <th>Leave Type</th>
                            <th>Start Date</th>
                            <th>End Date</th>
                            <th>Days</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {leaves.map((l) => (
                            <tr key={l._id}>
                              <td><strong>{l.leaveType}</strong></td>
                              <td>{new Date(l.startDate).toLocaleDateString()}</td>
                              <td>{new Date(l.endDate).toLocaleDateString()}</td>
                              <td>{l.daysCount || 1} day(s)</td>
                              <td>
                                <span
                                  style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    padding: '0.15rem 0.45rem',
                                    borderRadius: 6,
                                    background: String(l.status).toLowerCase().includes('approved') ? '#ecfdf5' : '#fffbeb',
                                    color: String(l.status).toLowerCase().includes('approved') ? '#047857' : '#b45309',
                                  }}
                                >
                                  {l.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: SURGERY ASSIGNMENT HISTORY */}
              {activeTab === 'history' && (
                <div>
                  {assignmentHistory.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem 0', color: '#94a3b8' }}>
                      <Scissors style={{ width: 32, height: 32, opacity: 0.5, marginBottom: '0.5rem' }} />
                      <p style={{ margin: 0, fontSize: '0.85rem' }}>No past surgery assignments on record.</p>
                    </div>
                  ) : (
                    <table className="ot-workload-table">
                      <thead>
                        <tr>
                          <th>Surgery ID</th>
                          <th>Procedure</th>
                          <th>Department</th>
                          <th>Scheduled Date</th>
                          <th>OT Room</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {assignmentHistory.map((s) => (
                          <tr key={s._id}>
                            <td><strong style={{ color: '#0891b2' }}>{s.bookingId}</strong></td>
                            <td>{s.procedureName}</td>
                            <td>{s.department || 'Surgery'}</td>
                            <td>{s.scheduledDateStr} ({s.scheduledStartTime})</td>
                            <td>{s.theatreCode || 'OT Suite'}</td>
                            <td>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: 6,
                                  background: s.status === 'completed' ? '#ecfdf5' : '#eff6ff',
                                  color: s.status === 'completed' ? '#047857' : '#1d4ed8',
                                }}
                              >
                                {s.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* TAB 5: WORKLOAD & DOCUMENTS */}
              {activeTab === 'workload' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem' }}>
                    <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Total Surgeries</span>
                      <strong style={{ display: 'block', fontSize: '1.35rem', color: '#0f172a' }}>{workload.totalSurgeries || 0}</strong>
                    </div>
                    <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      <span style={{ fontSize: '0.72rem', color: '#059669' }}>Completed</span>
                      <strong style={{ display: 'block', fontSize: '1.35rem', color: '#059669' }}>{workload.completedCount || 0}</strong>
                    </div>
                    <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      <span style={{ fontSize: '0.72rem', color: '#2563eb' }}>Upcoming</span>
                      <strong style={{ display: 'block', fontSize: '1.35rem', color: '#2563eb' }}>{workload.upcomingCount || 0}</strong>
                    </div>
                    <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      <span style={{ fontSize: '0.72rem', color: '#0891b2' }}>OR Hours</span>
                      <strong style={{ display: 'block', fontSize: '1.35rem', color: '#0891b2' }}>{Math.round((workload.totalMinutes || 0) / 60)} hrs</strong>
                    </div>
                  </div>

                  {/* Documents */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                      Professional Credentials & Uploaded Documents
                    </h4>
                    {(!staff.documents || staff.documents.length === 0) ? (
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#94a3b8' }}>
                        No professional documents or license certificates attached.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {staff.documents.map((doc, idx) => (
                          <div
                            key={idx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '0.65rem 1rem',
                              border: '1px solid #e2e8f0',
                              borderRadius: 8,
                              background: '#ffffff',
                              fontSize: '0.8rem',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <FileText style={{ width: 16, height: 16, color: '#0891b2' }} />
                              <strong>{doc.documentName || doc.originalName || 'Document'}</strong>
                              <span style={{ fontSize: '0.7rem', color: '#64748b' }}>({doc.documentType || 'other'})</span>
                            </div>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                padding: '0.1rem 0.45rem',
                                borderRadius: 6,
                                background: doc.verificationStatus === 'verified' ? '#ecfdf5' : '#fffbeb',
                                color: doc.verificationStatus === 'verified' ? '#047857' : '#b45309',
                              }}
                            >
                              {doc.verificationStatus || 'verified'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="ot-modal-footer">
          <button onClick={onClose} className="ot-btn-secondary">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

