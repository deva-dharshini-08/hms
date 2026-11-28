/**
 * Attendance Details Modal
 * 
 * Inspects complete employee attendance records, shift schedules,
 * check-in/out timestamps, recorded breaks, lateness, overtime,
 * and immutable correction history.
 */

import {
  Clock,
  Calendar,
  User,
  Building,
  CheckCircle2,
  AlertCircle,
  Coffee,
  History,
  FileText,
  X,
  ShieldCheck,
  Edit3,
} from 'lucide-react';

export default function AttendanceDetailsModal({
  isOpen,
  onClose,
  record,
  onRequestCorrection,
  onReviewCorrection,
  currentUser,
}) {
  if (!isOpen || !record) return null;

  const emp = record.employee || {};
  const isHR =
    currentUser?.roleName === 'HR_STAFF' ||
    currentUser?.roleName === 'HOSPITAL_ADMIN' ||
    currentUser?.roleName === 'SUPER_ADMIN' ||
    ['hr_staff', 'hospital_admin', 'super_admin'].includes(currentUser?.role);

  const isOwnRecord = currentUser?.id === emp._id || currentUser?._id === emp._id;
  const isPendingCorrection = record.correctionStatus === 'pending';
  const isSelfRequested =
    record.correctionRequest?.requestedBy === currentUser?.id ||
    record.correctionRequest?.requestedBy?._id === currentUser?._id ||
    record.correctionRequest?.requestedBy === currentUser?._id;

  const formatDateTime = (dateVal) => {
    if (!dateVal) return '—';
    try {
      const d = new Date(dateVal);
      return `${d.toLocaleDateString()} at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
      return '—';
    }
  };

  const formatTimeOnly = (dateVal) => {
    if (!dateVal) return '—';
    try {
      return new Date(dateVal).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '—';
    }
  };

  const getStatusBadge = (status) => {
    const config = {
      present: { bg: '#dcfce7', text: '#15803d', label: 'Present' },
      checked_in: { bg: '#e0f2fe', text: '#0369a1', label: 'Checked In / Active' },
      late: { bg: '#fef3c7', text: '#b45309', label: 'Late Arrival' },
      half_day: { bg: '#ffedd5', text: '#c2410c', label: 'Half-Day' },
      on_leave: { bg: '#e0e7ff', text: '#4338ca', label: 'On Approved Leave' },
      absent: { bg: '#fee2e2', text: '#b91c1c', label: 'Absent' },
      missing_checkout: { bg: '#fef2f2', text: '#dc2626', label: 'Missing Check-Out' },
      weekly_off: { bg: '#f1f5f9', text: '#475569', label: 'Weekly Off' },
      holiday: { bg: '#f3e8ff', text: '#7e22ce', label: 'Hospital Holiday' },
    };
    const c = config[status] || { bg: '#f1f5f9', text: '#475569', label: status || 'Unknown' };
    return (
      <span
        style={{
          background: c.bg,
          color: c.text,
          padding: '0.25rem 0.65rem',
          borderRadius: '9999px',
          fontSize: '0.75rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.03em',
        }}
      >
        {c.label}
      </span>
    );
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
          maxWidth: '720px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '10px',
                background: '#0891b2',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '1.1rem',
              }}
            >
              {emp.firstName ? emp.firstName.charAt(0) : 'E'}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                  {emp.firstName ? `${emp.firstName} ${emp.lastName || ''}`.trim() : 'Staff Member'}
                </h3>
                {getStatusBadge(record.status)}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                ID: <span style={{ fontWeight: 600, color: '#334155' }}>{emp.employeeId || 'N/A'}</span> • {emp.department || record.department || 'General Medicine'} • {emp.designation || 'Staff'}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '0.4rem',
              cursor: 'pointer',
              color: '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Shift & Work Date Banner */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '0.75rem',
              background: '#f1f5f9',
              padding: '1rem',
              borderRadius: '10px',
            }}
          >
            <div>
              <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>Work Date</span>
              <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0f172a' }}>
                {record.dateStr}
              </span>
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>Assigned Shift</span>
              <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0f172a' }}>
                {record.shiftName || 'General Shift'}
              </span>
              <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>
                {record.shiftStartTime || '09:00 AM'} – {record.shiftEndTime || '05:00 PM'}
                {record.isOvernight && ' (Overnight Shift)'}
              </span>
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>Branch Location</span>
              <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0f172a' }}>
                {record.hospitalBranch || emp.hospitalBranch || 'MAIN-01'}
              </span>
            </div>
          </div>

          {/* Timestamps & Hours Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            {/* Check-In Card */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#0891b2', marginBottom: '0.5rem' }}>
                <Clock size={16} />
                <span style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase' }}>Check-In</span>
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                {formatTimeOnly(record.checkIn)}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                {record.checkIn ? formatDateTime(record.checkIn) : 'Not recorded'}
              </div>
              {record.lateMinutes > 0 && (
                <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: '#fef3c7', color: '#b45309', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                  <AlertCircle size={12} />
                  <span>Late by {record.lateMinutes} mins</span>
                </div>
              )}
            </div>

            {/* Check-Out Card */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#64748b', marginBottom: '0.5rem' }}>
                <Clock size={16} />
                <span style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase' }}>Check-Out</span>
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                {formatTimeOnly(record.checkOut)}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                {record.checkOut ? formatDateTime(record.checkOut) : 'Shift in progress / Not checked out'}
              </div>
              {record.earlyDepartureMinutes > 0 && (
                <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: '#fee2e2', color: '#b91c1c', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                  <AlertCircle size={12} />
                  <span>Early by {record.earlyDepartureMinutes} mins</span>
                </div>
              )}
            </div>

            {/* Working Duration Card */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#15803d', marginBottom: '0.5rem' }}>
                <CheckCircle2 size={16} />
                <span style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase' }}>Net Working Hours</span>
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                {record.workingHours ? `${record.workingHours} hrs` : '0.00 hrs'}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                Breaks: {record.totalBreakMinutes || 0} mins deducted
              </div>
              {record.overtimeHours > 0 && (
                <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: '#dcfce7', color: '#15803d', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                  <span>Overtime: +{record.overtimeHours} hrs</span>
                </div>
              )}
            </div>
          </div>

          {/* Breaks Section */}
          {record.breaks && record.breaks.length > 0 && (
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#334155', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                <Coffee size={16} style={{ color: '#0891b2' }} />
                <span>Recorded Breaks ({record.breaks.length})</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {record.breaks.map((b, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: '#f8fafc',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      fontSize: '0.8rem',
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600, color: '#0f172a' }}>{b.reason || 'Rest Break'}</span>
                      <span style={{ color: '#64748b', marginLeft: '0.5rem' }}>
                        {formatTimeOnly(b.startTime)} – {b.endTime ? formatTimeOnly(b.endTime) : 'In Progress'}
                      </span>
                    </div>
                    <span style={{ fontWeight: 600, color: '#0891b2' }}>
                      {b.durationMinutes ? `${b.durationMinutes} mins` : 'Active'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pending Correction Banner */}
          {record.correctionStatus && record.correctionStatus !== 'none' && (
            <div
              style={{
                border: '1px solid',
                borderColor:
                  record.correctionStatus === 'pending'
                    ? '#fde68a'
                    : record.correctionStatus === 'approved'
                    ? '#bbf7d0'
                    : '#fecaca',
                background:
                  record.correctionStatus === 'pending'
                    ? '#fefce8'
                    : record.correctionStatus === 'approved'
                    ? '#f0fdf4'
                    : '#fef2f2',
                borderRadius: '10px',
                padding: '1rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.85rem' }}>
                  <History size={16} />
                  <span style={{ textTransform: 'capitalize' }}>
                    Correction Status: {record.correctionStatus}
                  </span>
                </div>
                {isPendingCorrection && isHR && !isSelfRequested && (
                  <button
                    onClick={() => {
                      onClose();
                      onReviewCorrection(record);
                    }}
                    style={{
                      background: '#0891b2',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '0.35rem 0.75rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Review Request
                  </button>
                )}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                <strong>Reason:</strong> {record.correctionRequest?.reason || 'No reason provided'}
              </div>
              {record.correctionRequest?.requestedCheckIn && (
                <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                  Requested Check-In: {formatDateTime(record.correctionRequest.requestedCheckIn)}
                </div>
              )}
              {record.correctionRequest?.requestedCheckOut && (
                <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                  Requested Check-Out: {formatDateTime(record.correctionRequest.requestedCheckOut)}
                </div>
              )}
              {record.correctionRequest?.reviewerRemarks && (
                <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                  <strong>Reviewer Remarks:</strong> {record.correctionRequest.reviewerRemarks}
                </div>
              )}
              {isPendingCorrection && isSelfRequested && (
                <div style={{ fontSize: '0.75rem', color: '#b45309', marginTop: '0.4rem', fontStyle: 'italic' }}>
                  * Anti-self-approval rule applies: You submitted this correction and cannot approve it yourself.
                </div>
              )}
            </div>
          )}

          {/* Historical Corrections Timeline */}
          {record.correctionHistory && record.correctionHistory.length > 0 && (
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#334155', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                <History size={16} style={{ color: '#0891b2' }} />
                <span>Audit Trail & Historical Changes ({record.correctionHistory.length})</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {record.correctionHistory.map((h, i) => (
                  <div
                    key={i}
                    style={{
                      background: '#f8fafc',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '6px',
                      fontSize: '0.75rem',
                      borderLeft: '3px solid #0891b2',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b', marginBottom: '0.2rem' }}>
                      <span>Changed on {formatDateTime(h.changedAt)}</span>
                      <span>By: {h.changedBy?.firstName ? `${h.changedBy.firstName} ${h.changedBy.lastName || ''}` : 'Administrator'}</span>
                    </div>
                    <div style={{ color: '#334155' }}>
                      <strong>Reason:</strong> {h.reason || 'Correction applied'}
                    </div>
                    <div style={{ color: '#64748b', marginTop: '0.2rem' }}>
                      Status changed from <em>{h.previousStatus || 'N/A'}</em> to <em>{h.correctedStatus || 'N/A'}</em> • Hours: {h.previousWorkingHours || 0} hrs → {h.correctedWorkingHours || 0} hrs
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notes / Remarks */}
          {record.notes && (
            <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.2rem' }}>
                Administrative Notes
              </span>
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#334155' }}>{record.notes}</p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.75rem',
          }}
        >
          <button
            onClick={onClose}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '0.55rem 1rem',
              fontSize: '0.85rem',
              fontWeight: 600,
              color: '#475569',
              cursor: 'pointer',
            }}
          >
            Close
          </button>

          {/* Request Correction Button */}
          {record.correctionStatus !== 'pending' && (isHR || isOwnRecord) && (
            <button
              onClick={() => {
                onClose();
                onRequestCorrection(record);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Edit3 size={15} />
              <span>Request Correction</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

