/**
 * Attendance Correction Modal
 * 
 * Supports submitting correction requests and HR review/approval workflow
 * with strict anti-self-approval enforcement.
 */

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  X,
  History,
  ShieldAlert,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function AttendanceCorrectionModal({
  isOpen,
  onClose,
  record,
  mode = 'request', // 'request' | 'review'
  onSuccess,
  currentUser,
}) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Request form fields
  const [requestedCheckIn, setRequestedCheckIn] = useState('');
  const [requestedCheckOut, setRequestedCheckOut] = useState('');
  const [requestedStatus, setRequestedStatus] = useState(record?.status || 'present');
  const [reason, setReason] = useState('');

  // Review form fields
  const [reviewerRemarks, setReviewerRemarks] = useState('');

  if (!isOpen || !record) return null;

  const emp = record.employee || {};
  const isSelfRequested =
    record.correctionRequest?.requestedBy === currentUser?.id ||
    record.correctionRequest?.requestedBy?._id === currentUser?._id ||
    record.correctionRequest?.requestedBy === currentUser?._id;

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (!reason || reason.trim().length < 5) {
      setErrorMsg('Please enter a detailed reason of at least 5 characters.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      // Build ISO timestamps if times entered
      let checkInIso = null;
      let checkOutIso = null;

      if (requestedCheckIn) {
        checkInIso = new Date(`${record.dateStr}T${requestedCheckIn}:00`).toISOString();
      }
      if (requestedCheckOut) {
        checkOutIso = new Date(`${record.dateStr}T${requestedCheckOut}:00`).toISOString();
      }

      await hrService.requestAttendanceCorrection({
        attendanceId: record._id,
        requestedCheckIn: checkInIso,
        requestedCheckOut: checkOutIso,
        requestedStatus,
        reason: reason.trim(),
      });

      onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to submit correction request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewAction = async (action) => {
    if (isSelfRequested) {
      setErrorMsg('Anti-self-approval violation: You cannot approve your own request.');
      return;
    }
    if (action === 'reject' && (!reviewerRemarks || reviewerRemarks.trim().length < 3)) {
      setErrorMsg('Please enter remarks explaining the rejection (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await hrService.reviewAttendanceCorrection(record._id, {
        action,
        reviewerRemarks: reviewerRemarks.trim(),
      });

      onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || `Failed to ${action} correction.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '540px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <History size={20} style={{ color: '#0891b2' }} />
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
              {mode === 'review' ? 'Review Correction Request' : 'Request Attendance Correction'}
            </h3>
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '0.35rem',
              cursor: 'pointer',
              color: '#64748b',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {errorMsg && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: '#fee2e2',
                color: '#b91c1c',
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                fontSize: '0.85rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Record summary card */}
          <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0f172a' }}>
              {emp.firstName ? `${emp.firstName} ${emp.lastName || ''}`.trim() : 'Staff Member'} ({emp.employeeId || 'ID'})
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
              Date: <strong>{record.dateStr}</strong> • Shift: {record.shiftName || 'General Shift'}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
              Current: Check-In: {record.checkIn ? new Date(record.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'None'} • Check-Out: {record.checkOut ? new Date(record.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'None'} • Status: {record.status}
            </div>
          </div>

          {mode === 'request' ? (
            /* SUBMISSION FORM */
            <form onSubmit={handleRequestSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                    Requested Check-In
                  </label>
                  <input
                    type="time"
                    value={requestedCheckIn}
                    onChange={(e) => setRequestedCheckIn(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                    Requested Check-Out
                  </label>
                  <input
                    type="time"
                    value={requestedCheckOut}
                    onChange={(e) => setRequestedCheckOut(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                  Requested Attendance Status
                </label>
                <select
                  value={requestedStatus}
                  onChange={(e) => setRequestedStatus(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                  }}
                >
                  <option value="present">Present (Standard)</option>
                  <option value="late">Late Arrival</option>
                  <option value="half_day">Half-Day</option>
                  <option value="on_leave">On Approved Leave</option>
                  <option value="absent">Absent</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                  Detailed Reason for Correction *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Card reader was offline upon morning arrival; arrived at 08:55 AM verified by charge nurse."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '0.55rem 1rem',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    background: '#0891b2',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.55rem 1.25rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: submitting ? 'not-allowed' : 'pointer',
                  }}
                >
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          ) : (
            /* REVIEW / APPROVAL FORM */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#fefce8', border: '1px solid #fde68a', borderRadius: '8px', padding: '0.85rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#854d0e', marginBottom: '0.2rem' }}>
                  Requested Adjustment:
                </div>
                <div style={{ fontSize: '0.8rem', color: '#713f12' }}>
                  <strong>Reason:</strong> {record.correctionRequest?.reason || 'No reason provided'}
                </div>
                {record.correctionRequest?.requestedCheckIn && (
                  <div style={{ fontSize: '0.8rem', color: '#713f12', marginTop: '0.2rem' }}>
                    Requested Check-In: {new Date(record.correctionRequest.requestedCheckIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                )}
                {record.correctionRequest?.requestedCheckOut && (
                  <div style={{ fontSize: '0.8rem', color: '#713f12' }}>
                    Requested Check-Out: {new Date(record.correctionRequest.requestedCheckOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                )}
              </div>

              {isSelfRequested && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '8px', fontSize: '0.8rem' }}>
                  <ShieldAlert size={16} />
                  <span>
                    Anti-Self-Approval Rule: You submitted this correction request. Another HR supervisor must review and approve it.
                  </span>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                  Reviewer Remarks / Justification
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Verified with shift supervisor log; approved."
                  value={reviewerRemarks}
                  onChange={(e) => setReviewerRemarks(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '0.55rem 1rem',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting || isSelfRequested}
                  onClick={() => handleReviewAction('reject')}
                  style={{
                    background: '#fee2e2',
                    color: '#b91c1c',
                    border: '1px solid #fecaca',
                    borderRadius: '8px',
                    padding: '0.55rem 1rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: submitting || isSelfRequested ? 'not-allowed' : 'pointer',
                  }}
                >
                  Reject Request
                </button>
                <button
                  type="button"
                  disabled={submitting || isSelfRequested}
                  onClick={() => handleReviewAction('approve')}
                  style={{
                    background: '#15803d',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.55rem 1.25rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: submitting || isSelfRequested ? 'not-allowed' : 'pointer',
                  }}
                >
                  Approve Correction
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

