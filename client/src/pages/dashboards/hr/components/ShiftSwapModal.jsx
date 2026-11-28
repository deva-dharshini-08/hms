/**
 * Shift Swap & Change Request Modal
 * 
 * Supports:
 * 1. Submitting a new peer swap, shift change, or shift cancellation request.
 * 2. Reviewing (Approving / Rejecting) an existing request with supervisor remarks.
 */

import { useState } from 'react';
import { RefreshCw, X, AlertCircle, CheckCircle, XCircle, ArrowRightLeft, Clock } from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function ShiftSwapModal({
  isOpen,
  onClose,
  assignment = null,
  reviewRequest = null,
  shifts = [],
  colleagues = [],
  isHR = false,
  onSuccess,
}) {
  const [requestType, setRequestType] = useState('swap'); // 'swap' | 'change' | 'cancellation'
  const [targetEmployeeId, setTargetEmployeeId] = useState('');
  const [requestedShiftId, setRequestedShiftId] = useState('');
  const [requestedDateStr, setRequestedDateStr] = useState('');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  // Handle Review (Approve / Reject)
  const handleReview = async (action) => {
    if (!reviewRequest) return;
    setSubmitting(true);
    setErrorMsg('');

    try {
      await hrService.reviewShiftSwapRequest(reviewRequest._id, {
        action,
        remarks: remarks || `Request ${action}d by supervisor.`,
      });
      onSuccess?.();
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to review swap request.');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!assignment) return;
    if (!reason.trim()) {
      setErrorMsg('Please specify a reason for this shift request.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      await hrService.createShiftSwapRequest({
        sourceAssignmentId: assignment._id,
        requestType,
        targetEmployeeId: requestType === 'swap' ? targetEmployeeId || undefined : undefined,
        requestedShiftId: requestType === 'change' ? requestedShiftId || undefined : undefined,
        requestedDateStr: requestType === 'change' ? requestedDateStr || undefined : undefined,
        reason: reason.trim(),
      });
      onSuccess?.();
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to submit shift request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(3px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '540px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: '#e0f2fe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0284c7',
              }}
            >
              <ArrowRightLeft size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                {reviewRequest ? 'Review Shift Swap Request' : 'Request Shift Change / Swap'}
              </h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                {reviewRequest ? `Request ${reviewRequest.swapId}` : 'Peer swap, shift time adjustment, or duty cancellation'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '0.25rem',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {errorMsg && (
            <div
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                background: '#fef2f2',
                border: '1px solid #fee2e2',
                color: '#dc2626',
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                fontSize: '0.85rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Mode 1: Review Mode */}
          {reviewRequest ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div
                style={{
                  padding: '1rem',
                  borderRadius: '10px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  fontSize: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                }}
              >
                <div>
                  <strong style={{ color: '#0f172a' }}>Requesting Staff:</strong>{' '}
                  {reviewRequest.requestingEmployee?.firstName} {reviewRequest.requestingEmployee?.lastName} ({reviewRequest.requestingEmployee?.department})
                </div>
                <div>
                  <strong style={{ color: '#0f172a' }}>Request Type:</strong>{' '}
                  <span style={{ textTransform: 'uppercase', fontWeight: 700, color: '#0891b2' }}>{reviewRequest.requestType}</span>
                </div>
                {reviewRequest.targetEmployee && (
                  <div>
                    <strong style={{ color: '#0f172a' }}>Target Colleague:</strong>{' '}
                    {reviewRequest.targetEmployee?.firstName} {reviewRequest.targetEmployee?.lastName}
                  </div>
                )}
                {reviewRequest.sourceAssignment && (
                  <div>
                    <strong style={{ color: '#0f172a' }}>Current Shift:</strong>{' '}
                    {reviewRequest.sourceAssignment.shiftName} on {reviewRequest.sourceAssignment.dateStr}
                  </div>
                )}
                <div>
                  <strong style={{ color: '#0f172a' }}>Reason:</strong> {reviewRequest.reason}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Supervisor / HR Remarks
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional review remarks"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', paddingTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => handleReview('reject')}
                  disabled={submitting}
                  style={{
                    padding: '0.55rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid #f87171',
                    background: '#fef2f2',
                    color: '#dc2626',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <XCircle size={16} />
                  <span>Reject Request</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReview('approve')}
                  disabled={submitting}
                  style={{
                    padding: '0.55rem 1.25rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#16a34a',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <CheckCircle size={16} />
                  <span>Approve & Swap</span>
                </button>
              </div>
            </div>
          ) : (
            /* Mode 2: Submission Mode */
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {assignment && (
                <div
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '8px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '0.8rem',
                  }}
                >
                  <strong style={{ color: '#0f172a' }}>Current Duty:</strong> {assignment.shiftName} ({assignment.shiftStartTime} – {assignment.shiftEndTime}) on <strong>{assignment.dateStr}</strong>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Request Type
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {['swap', 'change', 'cancellation'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setRequestType(t)}
                      style={{
                        flex: 1,
                        padding: '0.5rem',
                        borderRadius: '6px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        textTransform: 'capitalize',
                        cursor: 'pointer',
                        border: requestType === t ? '1px solid #0891b2' : '1px solid #cbd5e1',
                        background: requestType === t ? '#e0f2fe' : '#ffffff',
                        color: requestType === t ? '#0284c7' : '#475569',
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {requestType === 'swap' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    Select Colleague to Swap With
                  </label>
                  <select
                    value={targetEmployeeId}
                    onChange={(e) => setTargetEmployeeId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      background: '#ffffff',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">-- Choose Colleague --</option>
                    {colleagues.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.firstName} {c.lastName} ({c.department})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {requestType === 'change' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                      Requested Shift
                    </label>
                    <select
                      value={requestedShiftId}
                      onChange={(e) => setRequestedShiftId(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.85rem',
                        background: '#ffffff',
                        boxSizing: 'border-box',
                      }}
                    >
                      <option value="">-- Select Shift --</option>
                      {shifts.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} ({s.startTime}-{s.endTime})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                      Requested Date
                    </label>
                    <input
                      type="date"
                      value={requestedDateStr}
                      onChange={(e) => setRequestedDateStr(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.85rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Reason for Request *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Explain why you are requesting this swap or adjustment..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '0.75rem',
                  paddingTop: '0.75rem',
                  borderTop: '1px solid #e2e8f0',
                }}
              >
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  style={{
                    padding: '0.55rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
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
                    padding: '0.55rem 1.25rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0891b2',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

