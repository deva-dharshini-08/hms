/**
 * LeaveDetailsModal Component
 * 
 * Comprehensive modal displaying leave request specifics:
 * - Employee identity, department, branch, designation
 * - Leave type, duration, dates, half-day information
 * - Real-time leave balance snapshot (opening, used, pending, available)
 * - Supporting documentation link/metadata
 * - Chronological status/review history timeline
 * - Integrated decision action triggers (Approve, Reject, Request Info, Cancel)
 */

import { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  User,
  Building,
  FileText,
  CheckCircle2,
  XCircle,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  Download,
  Phone,
  MessageSquare,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function LeaveDetailsModal({
  isOpen,
  onClose,
  leaveId,
  currentUser,
  isHrAdmin = false,
  onApprove,
  onReject,
  onRequestInfo,
  onCancel,
  onRespondInfo,
}) {
  const [leave, setLeave] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen || !leaveId) return;

    const fetchDetails = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await hrService.getLeaveRequestById(leaveId);
        setLeave(res?.data?.data || res?.data || null);
      } catch (err) {
        console.error('Failed to load leave details:', err);
        setErrorMsg('Failed to load leave request details.');
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [isOpen, leaveId]);

  if (!isOpen) return null;

  const staff = leave?.employee || leave?.doctor || {};
  const isSelf = currentUser?._id && staff?._id && currentUser._id.toString() === staff._id.toString();
  const currentStatus = leave?.status || 'Pending';
  const balance = leave?.currentBalance || leave?.balanceSnapshot;

  const getStatusColor = (st) => {
    switch (st?.toLowerCase()) {
      case 'approved':
        return { bg: '#ecfdf5', text: '#059669', border: '#a7f3d0' };
      case 'pending':
        return { bg: '#fffbeb', text: '#b45309', border: '#fde68a' };
      case 'under review':
        return { bg: '#eff6ff', text: '#2563eb', border: '#bfdbfe' };
      case 'information requested':
        return { bg: '#fdf4ff', text: '#9333ea', border: '#f0abfc' };
      case 'rejected':
        return { bg: '#fef2f2', text: '#e11d48', border: '#fecdd3' };
      case 'cancelled':
      case 'withdrawn':
        return { bg: '#f1f5f9', text: '#64748b', border: '#cbd5e1' };
      default:
        return { bg: '#f8fafc', text: '#475569', border: '#e2e8f0' };
    }
  };

  const statusStyle = getStatusColor(currentStatus);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(3px)',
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
          maxWidth: '750px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          animation: 'fadeIn 0.2s ease-out',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.75rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: '10px',
                background: '#e0f2fe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0284c7',
              }}
            >
              <FileText size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                  Leave Request {leave?.leaveId || ''}
                </h3>
                <span
                  style={{
                    padding: '0.2rem 0.6rem',
                    borderRadius: '20px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    background: statusStyle.bg,
                    color: statusStyle.text,
                    border: `1px solid ${statusStyle.border}`,
                  }}
                >
                  {currentStatus}
                </span>
              </div>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Applied on {leave?.appliedAt ? new Date(leave.appliedAt).toLocaleDateString() : 'N/A'}
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: '#64748b',
              padding: '0.4rem',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ overflowY: 'auto', padding: '1.5rem 1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '3rem 0', color: '#64748b' }}>
              <Clock size={28} className="animate-spin" style={{ margin: '0 auto 0.5rem auto' }} />
              <p style={{ margin: 0 }}>Loading request details and balance history...</p>
            </div>
          ) : errorMsg ? (
            <div style={{ padding: '1rem', background: '#fef2f2', color: '#b91c1c', borderRadius: '8px', textAlign: 'center' }}>
              {errorMsg}
            </div>
          ) : (
            <>
              {/* Employee Information Card */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '1rem 1.25rem',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: '50%',
                      background: '#0891b2',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: '1.1rem',
                    }}
                  >
                    {staff.firstName?.[0] || 'E'}
                    {staff.lastName?.[0] || 'M'}
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                      {staff.firstName} {staff.lastName}
                    </h4>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                      {staff.designation || 'Staff'} • {staff.department || 'General Medicine'} • ID: {staff.employeeId || 'N/A'}
                    </p>
                  </div>
                </div>

                <div style={{ fontSize: '0.82rem', color: '#64748b', textAlign: 'right' }}>
                  <div>Branch: <strong>{leave.hospitalBranch || 'MAIN-01'}</strong></div>
                  <div>Email: <strong>{staff.email || 'N/A'}</strong></div>
                </div>
              </div>

              {/* Leave Details Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                    Leave Category
                  </span>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', marginTop: '0.25rem' }}>
                    {leave.leaveType}
                  </div>
                  <span style={{ fontSize: '0.75rem', color: leave.isPaid ? '#059669' : '#d97706', fontWeight: 600 }}>
                    {leave.isPaid ? '● Paid Leave' : '○ Unpaid (LWP)'}
                  </span>
                </div>

                <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                    Duration & Dates
                  </span>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', marginTop: '0.25rem' }}>
                    {leave.daysCount} Day(s) {leave.isHalfDay ? `(${leave.halfDayType})` : ''}
                  </div>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {new Date(leave.startDate).toLocaleDateString()} to {new Date(leave.endDate).toLocaleDateString()}
                  </span>
                </div>

                {balance && (
                  <div style={{ background: '#f0fdf4', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid #bbf7d0' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#166534', textTransform: 'uppercase' }}>
                      Current Balance Snapshot
                    </span>
                    <div style={{ fontSize: '1rem', fontWeight: 700, color: '#15803d', marginTop: '0.25rem' }}>
                      {balance.available ?? balance.opening ?? 0} Days Available
                    </div>
                    <span style={{ fontSize: '0.75rem', color: '#166534' }}>
                      Entitled: {balance.entitled || balance.opening || 0} • Used: {balance.used || 0} • Reserved: {balance.pending || 0}
                    </span>
                  </div>
                )}
              </div>

              {/* Reason for Leave */}
              <div>
                <h5 style={{ margin: '0 0 0.4rem 0', fontSize: '0.85rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase' }}>
                  Reason for Absence
                </h5>
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    padding: '0.85rem 1rem',
                    fontSize: '0.9rem',
                    color: '#1e293b',
                    lineHeight: 1.5,
                  }}
                >
                  {leave.reason || 'No detailed reason specified.'}
                </div>
              </div>

              {/* Emergency Contact & Attachment Row */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Phone size={14} /> Contact During Leave
                  </span>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0f172a', marginTop: '0.3rem' }}>
                    {leave.contactDuringLeave?.phone || 'No phone provided'}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {leave.contactDuringLeave?.emergencyContactName ? `Contact: ${leave.contactDuringLeave.emergencyContactName}` : ''}
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <FileText size={14} /> Supporting Documents
                  </span>
                  <div style={{ fontSize: '0.85rem', marginTop: '0.3rem' }}>
                    {leave.attachmentUrl || leave.documentName ? (
                      <a
                        href={leave.attachmentUrl || '#'}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: '#0891b2', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <Download size={14} />
                        <span>{leave.documentName || 'Download Document'}</span>
                      </a>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>No document attached</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Additional Information Request Box (if active) */}
              {leave.additionalInfo && leave.additionalInfo.requestPrompt && (
                <div
                  style={{
                    background: '#fdf4ff',
                    border: '1px solid #f0abfc',
                    borderRadius: '10px',
                    padding: '1rem 1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#9333ea', fontWeight: 700, fontSize: '0.88rem' }}>
                    <HelpCircle size={18} />
                    <span>Reviewer Information Request</span>
                  </div>
                  <p style={{ margin: '0.4rem 0 0 0', fontSize: '0.88rem', color: '#4a044e', lineHeight: 1.4 }}>
                    "{leave.additionalInfo.requestPrompt}"
                  </p>
                  <div style={{ fontSize: '0.75rem', color: '#a855f7', marginTop: '0.3rem' }}>
                    Requested on {new Date(leave.additionalInfo.requestedAt).toLocaleString()}
                  </div>

                  {leave.additionalInfo.response ? (
                    <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #fae8ff' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#15803d' }}>Employee Response:</span>
                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#1e293b' }}>
                        {leave.additionalInfo.response}
                      </p>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Responded on {new Date(leave.additionalInfo.respondedAt).toLocaleString()}
                      </span>
                    </div>
                  ) : (
                    isSelf && (
                      <div style={{ marginTop: '0.75rem' }}>
                        <button
                          type="button"
                          onClick={() => {
                            if (onRespondInfo) onRespondInfo(leave);
                          }}
                          style={{
                            padding: '0.45rem 0.85rem',
                            background: '#9333ea',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '6px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                          }}
                        >
                          <MessageSquare size={14} />
                          <span>Respond to HR Prompt</span>
                        </button>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Status History Timeline */}
              <div>
                <h5 style={{ margin: '0 0 0.75rem 0', fontSize: '0.85rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase' }}>
                  Status & Approval History Timeline
                </h5>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', borderLeft: '2px solid #e2e8f0', marginLeft: '0.5rem', paddingLeft: '1.25rem' }}>
                  {leave.statusHistory && leave.statusHistory.length > 0 ? (
                    leave.statusHistory.map((item, idx) => (
                      <div key={idx} style={{ position: 'relative' }}>
                        <div
                          style={{
                            position: 'absolute',
                            left: '-1.65rem',
                            top: '0.25rem',
                            width: 12,
                            height: 12,
                            borderRadius: '50%',
                            background: '#0891b2',
                            border: '2px solid #ffffff',
                          }}
                        />
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                            {item.status}
                          </span>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {new Date(item.actionAt).toLocaleString()}
                          </span>
                          {item.actionBy && (
                            <span style={{ fontSize: '0.75rem', color: '#0891b2', fontWeight: 600 }}>
                              by {item.actionBy.firstName} {item.actionBy.lastName} ({item.actionBy.roleName || 'HR'})
                            </span>
                          )}
                        </div>
                        {item.remarks && (
                          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#475569' }}>
                            {item.remarks}
                          </p>
                        )}
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                      Initial submission history recorded.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '1.25rem 1.75rem',
            borderTop: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          {/* Left side actions (Cancel) */}
          <div>
            {(isHrAdmin || isSelf) && ['Pending', 'Approved', 'Under Review'].includes(currentStatus) && (
              <button
                type="button"
                onClick={() => {
                  if (onCancel) onCancel(leave);
                }}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#64748b',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <XCircle size={15} />
                <span>Cancel Request</span>
              </button>
            )}
          </div>

          {/* Right side actions (Approve, Reject, Request Info) */}
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.5rem 1rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Close
            </button>

            {/* HR Reviewer Actions: Anti-self-approval rule enforced */}
            {isHrAdmin && !isSelf && ['Pending', 'Under Review', 'Information Requested'].includes(currentStatus) && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (onRequestInfo) onRequestInfo(leave);
                  }}
                  style={{
                    padding: '0.5rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid #f0abfc',
                    background: '#fdf4ff',
                    color: '#9333ea',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <HelpCircle size={15} />
                  <span>Request Info</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onReject) onReject(leave);
                  }}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid #fecaca',
                    background: '#fef2f2',
                    color: '#dc2626',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <XCircle size={15} />
                  <span>Reject</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onApprove) onApprove(leave);
                  }}
                  style={{
                    padding: '0.5rem 1.25rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#059669',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <CheckCircle2 size={15} />
                  <span>Approve Leave</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

