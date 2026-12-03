/**
 * Replace Team Member Modal
 * 
 * Supports replacing an individual member on a scheduled surgery:
 * - Select role to replace (Lead Surgeon, Anesthetist, Scrub Nurse, etc.)
 * - Displays currently assigned staff
 * - Dropdown of eligible and available replacement candidates
 * - Mandatory reason field (preserves audit trail in teamAssignmentHistory)
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  RefreshCw
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function ReplaceTeamMemberModal({ isOpen, onClose, onReplaced, surgery, initialRole = 'leadSurgeon' }) {
  const [role, setRole] = useState(initialRole);
  const [replacementStaffId, setReplacementStaffId] = useState('');
  const [reason, setReason] = useState('');
  const [availableStaff, setAvailableStaff] = useState([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const ROLES_MAP = {
    leadSurgeon: { label: 'Primary Lead Surgeon', req: 'DOCTOR' },
    assistantSurgeon: { label: 'Assistant Surgeon', req: 'DOCTOR' },
    anesthetist: { label: 'Consultant Anesthetist', req: 'DOCTOR' },
    scrubNurse: { label: 'Scrub Nurse', req: 'NURSE' },
    circulatingNurse: { label: 'Circulating Nurse', req: 'NURSE' },
    otTechnician: { label: 'OT Technician', req: 'OT_STAFF' },
  };

  useEffect(() => {
    if (!isOpen || !surgery) return;
    setRole(initialRole || 'leadSurgeon');
    setReplacementStaffId('');
    setReason('');
    setError(null);
    loadEligibleStaff(initialRole || 'leadSurgeon');
  }, [isOpen, surgery, initialRole]);

  const loadEligibleStaff = async (targetRole) => {
    setLoadingStaff(true);
    try {
      const res = await otService.getSurgicalStaffDirectory({ limit: 100 });
      const staffData = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && staffData) {
        const staffList = Array.isArray(staffData) ? staffData : (staffData?.staff || []);
        const currentAssignedId = surgery?.[targetRole]?._id || surgery?.[targetRole];
        // Exclude current member
        const candidates = staffList.filter((s) => String(s._id) !== String(currentAssignedId));
        setAvailableStaff(candidates);
      }
    } catch (err) {
      console.error('Failed to load replacement staff:', err);
    } finally {
      setLoadingStaff(false);
    }
  };

  const handleRoleChange = (newRole) => {
    setRole(newRole);
    setReplacementStaffId('');
    loadEligibleStaff(newRole);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!replacementStaffId) {
      setError('Please select a replacement staff member');
      return;
    }
    if (!reason.trim()) {
      setError('A valid replacement reason is mandatory for clinical audit trail');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        surgeryId: surgery._id,
        role,
        newStaffId: replacementStaffId,
        reason: reason.trim(),
      };

      const res = await otService.replaceTeamMember(payload);
      if (res?.success || res?.data?.success) {
        if (onReplaced) onReplaced(res?.data?.data || res?.data);
        onClose();
      } else {
        setError(res?.message || res?.data?.message || 'Failed to replace team member');
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Error executing member replacement');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !surgery) return null;

  const currentMemberName = surgery[`${role}Name`] || 'Unassigned';
  const roleInfo = ROLES_MAP[role] || { label: role };

  return (
    <div className="ot-modal-backdrop">
      <div className="ot-modal-card" style={{ maxWidth: 540, width: '90%' }}>
        <div className="ot-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: '#fef3c7',
                color: '#b45309',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <RefreshCw style={{ width: 18, height: 18 }} />
            </div>
            <div>
              <h3 className="ot-modal-title" style={{ margin: 0 }}>
                Replace Surgical Team Member
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                Case: {surgery.bookingId} ({surgery.procedureName})
              </p>
            </div>
          </div>
          <button onClick={onClose} className="ot-modal-close" title="Close">
            <X style={{ width: 20, height: 20 }} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="ot-modal-body" style={{ padding: '1.25rem' }}>
            {error && (
              <div className="ot-error-card" style={{ marginBottom: '1rem' }}>
                <AlertTriangle style={{ width: 16, height: 16 }} />
                <span>{error}</span>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Role to replace */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Role Assignment Position
                </label>
                <select
                  value={role}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  className="ot-filter-select"
                  style={{ width: '100%' }}
                >
                  {Object.entries(ROLES_MAP).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>

              {/* Current member banner */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '0.65rem 0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '0.78rem',
                }}
              >
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.7rem', display: 'block' }}>Currently Assigned:</span>
                  <strong style={{ color: '#0f172a' }}>{currentMemberName}</strong>
                </div>
                <span className="ot-team-code">{roleInfo.label}</span>
              </div>

              {/* Replacement candidate */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Replacement Staff Candidate *
                </label>
                <select
                  required
                  value={replacementStaffId}
                  onChange={(e) => setReplacementStaffId(e.target.value)}
                  className="ot-filter-select"
                  style={{ width: '100%' }}
                  disabled={loadingStaff}
                >
                  <option value="">-- Select Available Staff Member --</option>
                  {availableStaff.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.roleName} • {s.department} • {s.availability})
                    </option>
                  ))}
                </select>
                {loadingStaff && (
                  <span style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.25rem', display: 'block' }}>
                    Loading eligible staff candidates...
                  </span>
                )}
              </div>

              {/* Mandatory Reason */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Reason for Replacement *
                </label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Mandatory clinical or administrative rationale (e.g. Primary surgeon called for emergency trauma; Anesthetist illness / shift handover)..."
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: '0.8rem',
                    fontFamily: 'inherit',
                  }}
                />
              </div>
            </div>
          </div>

          <div className="ot-modal-footer">
            <button type="button" onClick={onClose} className="ot-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="ot-btn-primary">
              <ShieldCheck style={{ width: 16, height: 16 }} />
              <span>{submitting ? 'Replacing Member...' : 'Confirm Replacement'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

