/**
 * Hospital Admin Portal — Leave Approvals Tab
 *
 * Provides hospital administrators and HR with approval management for doctor and staff leaves.
 *
 * Features:
 * - Lists all leave applications across the hospital with status filters, search, and pagination
 * - Displays doctor details, requested dates, duration, reason, and conflict detection
 * - Detail inspection modal showing all affected patient appointments
 * - Approval action: validates status, records reviewer, sets remarks, synchronizes doctor blocked dates, and notifies doctor
 * - Rejection action: requires remarks, records reviewer, and notifies doctor
 * - Prevents self-approval: doctor cannot approve their own leave request
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Search,
  Filter,
  Eye,
  Check,
  X,
  User,
  Building2,
  Phone,
  FileText,
  RotateCcw,
} from 'lucide-react';
import { hospitalAdminService } from '../../../services/hospitalAdmin.service';

const formatDateDisplay = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export default function HospitalLeaveApprovalsTab() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');

  const [leaves, setLeaves] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);

  const [remarks, setRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchLeaves = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await hospitalAdminService.getLeaves({
        page,
        limit,
        status: statusFilter,
        search: searchQuery,
      });
      const data = res?.data?.data || res?.data || {};
      setLeaves(data.leaves || []);
      setTotalCount(data.pagination?.total || 0);
    } catch (err) {
      console.error('Error fetching admin leaves:', err);
      setError(err.response?.data?.message || 'Failed to load leave applications.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter, searchQuery]);

  useEffect(() => {
    fetchLeaves();
  }, [fetchLeaves]);

  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  const handleOpenDetailModal = (leave) => {
    setSelectedLeave(leave);
    setIsDetailModalOpen(true);
  };

  const handleOpenApproveModal = (leave) => {
    setSelectedLeave(leave);
    setRemarks('');
    setIsApproveModalOpen(true);
  };

  const handleOpenRejectModal = (leave) => {
    setSelectedLeave(leave);
    setRemarks('');
    setIsRejectModalOpen(true);
  };

  const handleApproveSubmit = async (e) => {
    e.preventDefault();
    if (!selectedLeave) return;

    try {
      setActionLoading(true);
      await hospitalAdminService.approveLeave(selectedLeave._id || selectedLeave.leaveId, {
        remarks: remarks.trim(),
      });
      setSuccessMessage(`Leave request ${selectedLeave.leaveId} approved successfully.`);
      setIsApproveModalOpen(false);
      if (isDetailModalOpen) setIsDetailModalOpen(false);
      fetchLeaves();
    } catch (err) {
      console.error('Approval failed:', err);
      alert(err.response?.data?.message || 'Failed to approve leave request.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!selectedLeave || !remarks.trim()) {
      alert('Rejection reason/remarks are mandatory.');
      return;
    }

    try {
      setActionLoading(true);
      await hospitalAdminService.rejectLeave(selectedLeave._id || selectedLeave.leaveId, {
        remarks: remarks.trim(),
      });
      setSuccessMessage(`Leave request ${selectedLeave.leaveId} rejected.`);
      setIsRejectModalOpen(false);
      if (isDetailModalOpen) setIsDetailModalOpen(false);
      fetchLeaves();
    } catch (err) {
      console.error('Rejection failed:', err);
      alert(err.response?.data?.message || 'Failed to reject leave request.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Top Header */}
      <div className="ha-panel" style={{ margin: 0, padding: '1rem 1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
              Doctor & Staff Leave Approvals
            </h1>
            <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0.2rem 0 0' }}>
              Review clinical leave requests, inspect schedule conflicts, and manage approval status.
            </p>
          </div>
                  </div>
      </div>

      {/* Success Notification */}
      {successMessage && (
        <div className="alert alert--success" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle2 size={16} />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Error Notification */}
      {error && (
        <div className="alert alert--danger" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <XCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="ha-panel" style={{ margin: 0, padding: '0.75rem 1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '240px', maxWidth: '380px' }}>
            <Search size={15} style={{ color: '#94a3b8' }} />
            <input
              type="text"
              className="ha-input"
              style={{ fontSize: '0.825rem', padding: '0.4rem 0.6rem' }}
              placeholder="Search by Leave ID or reason..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <select
              className="ha-select"
              style={{ fontSize: '0.8rem', padding: '0.4rem 0.6rem' }}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Statuses</option>
              <option value="Pending">Pending Approval</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {/* Leaves Table */}
      <div className="ha-table-container">
        {loading && leaves.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem', color: '#0891b2' }} />
            <p>Loading leave applications...</p>
          </div>
        ) : leaves.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
            <CheckCircle2 size={32} style={{ margin: '0 auto 0.5rem', color: '#10b981' }} />
            <h4 style={{ margin: 0, color: '#0f172a' }}>No Leave Requests</h4>
            <p style={{ fontSize: '0.8rem', margin: '0.25rem 0 0' }}>
              {statusFilter === 'Pending' ? 'All pending leave requests have been reviewed.' : 'No leave records match the selected filters.'}
            </p>
          </div>
        ) : (
          <table className="ha-table">
            <thead>
              <tr>
                <th>Reference ID</th>
                <th>Doctor</th>
                <th>Department</th>
                <th>Leave Type</th>
                <th>Dates</th>
                <th>Days</th>
                <th>Conflicts</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {leaves.map((leave) => {
                const doc = leave.doctor || {};
                const conflictCount = leave.conflictingAppointmentsCount || (leave.conflictDetails || []).length;
                const isPending = leave.status === 'Pending';

                return (
                  <tr key={leave._id || leave.leaveId}>
                    <td>
                      <span
                        style={{ fontWeight: 700, color: '#0891b2', cursor: 'pointer' }}
                        onClick={() => handleOpenDetailModal(leave)}
                      >
                        {leave.leaveId}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>
                        Dr. {doc.firstName || ''} {doc.lastName || ''}
                      </div>
                      <div style={{ fontSize: '0.725rem', color: '#64748b' }}>
                        {doc.email || '—'}
                      </div>
                    </td>
                    <td>{leave.department || doc.department || 'General Medicine'}</td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{leave.leaveType}</span>
                      {leave.isHalfDay && (
                        <span style={{ fontSize: '0.7rem', color: '#0891b2', marginLeft: '0.3rem' }}>
                          ({leave.halfDayType})
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8rem' }}>
                        {formatDateDisplay(leave.startDate)} → {formatDateDisplay(leave.endDate)}
                      </div>
                    </td>
                    <td>
                      <strong>{leave.daysCount}</strong> {leave.daysCount === 1 ? 'day' : 'days'}
                    </td>
                    <td>
                      {conflictCount > 0 ? (
                        <span
                          style={{
                            background: '#fee2e2',
                            color: '#b91c1c',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            fontSize: '0.725rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <AlertTriangle size={12} />
                          {conflictCount} Conflict{conflictCount > 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span style={{ color: '#059669', fontSize: '0.75rem', fontWeight: 600 }}>
                          0 Conflicts
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '9999px',
                          fontSize: '0.725rem',
                          fontWeight: 600,
                          background:
                            leave.status === 'Approved'
                              ? '#dcfce7'
                              : leave.status === 'Pending'
                              ? '#fef3c7'
                              : leave.status === 'Rejected'
                              ? '#fee2e2'
                              : '#f1f5f9',
                          color:
                            leave.status === 'Approved'
                              ? '#15803d'
                              : leave.status === 'Pending'
                              ? '#b45309'
                              : leave.status === 'Rejected'
                              ? '#b91c1c'
                              : '#475569',
                        }}
                      >
                        {leave.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="ha-btn ha-btn--secondary ha-btn--sm"
                          onClick={() => handleOpenDetailModal(leave)}
                          title="View Details"
                        >
                          <Eye size={13} />
                        </button>
                        {isPending && (
                          <>
                            <button
                              type="button"
                              className="ha-btn ha-btn--primary ha-btn--sm"
                              style={{ background: '#059669', borderColor: '#059669' }}
                              onClick={() => handleOpenApproveModal(leave)}
                              title="Approve Leave"
                            >
                              <Check size={13} /> Approve
                            </button>
                            <button
                              type="button"
                              className="ha-btn ha-btn--danger ha-btn--sm"
                              onClick={() => handleOpenRejectModal(leave)}
                              title="Reject Leave"
                            >
                              <X size={13} /> Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Details Modal */}
      {isDetailModalOpen && selectedLeave && (
        <div className="doc-leave-modal-overlay" onClick={() => setIsDetailModalOpen(false)}>
          <div className="doc-leave-modal" onClick={(e) => e.stopPropagation()}>
            <div className="doc-leave-modal__header">
              <h2 className="doc-leave-modal__title">
                <FileText size={18} style={{ color: '#0891b2' }} />
                Leave Request Review ({selectedLeave.leaveId})
              </h2>
              <button
                type="button"
                className="doc-leave-modal__close"
                onClick={() => setIsDetailModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="doc-leave-modal__body">
              <div className="doc-leave-detail-grid">
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Doctor</span>
                  <span className="doc-leave-detail-item__value">
                    Dr. {selectedLeave.doctor?.firstName || ''} {selectedLeave.doctor?.lastName || ''}
                  </span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Department</span>
                  <span className="doc-leave-detail-item__value">
                    {selectedLeave.department || selectedLeave.doctor?.department || 'General Medicine'}
                  </span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Leave Type</span>
                  <span className="doc-leave-detail-item__value">{selectedLeave.leaveType}</span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Duration</span>
                  <span className="doc-leave-detail-item__value">
                    {selectedLeave.daysCount} {selectedLeave.daysCount === 1 ? 'day' : 'days'}
                  </span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Dates</span>
                  <span className="doc-leave-detail-item__value">
                    {formatDateDisplay(selectedLeave.startDate)} to {formatDateDisplay(selectedLeave.endDate)}
                  </span>
                </div>
                <div className="doc-leave-detail-item">
                  <span className="doc-leave-detail-item__label">Status</span>
                  <span className="doc-leave-detail-item__value">{selectedLeave.status}</span>
                </div>
                <div className="doc-leave-detail-item" style={{ gridColumn: '1 / -1' }}>
                  <span className="doc-leave-detail-item__label">Doctor's Stated Reason</span>
                  <span className="doc-leave-detail-item__value" style={{ fontWeight: 400, marginTop: '0.25rem' }}>
                    {selectedLeave.reason}
                  </span>
                </div>
              </div>

              {/* Conflict details */}
              {selectedLeave.conflictDetails && selectedLeave.conflictDetails.length > 0 && (
                <div className="doc-leave-conflict-box">
                  <div className="doc-leave-conflict-box__header">
                    <AlertTriangle size={15} />
                    {selectedLeave.conflictDetails.length} Conflicting Patient Appointments
                  </div>
                  <p style={{ fontSize: '0.725rem', color: '#9f1239', margin: 0 }}>
                    Approving this leave will mark the doctor as unavailable. Reception/OPD should coordinate rescheduling for these patients.
                  </p>
                  <div className="doc-leave-conflict-box__list">
                    {selectedLeave.conflictDetails.map((apt, idx) => (
                      <div key={idx} className="doc-leave-conflict-box__item">
                        <span>
                          <strong>{apt.patientName}</strong> ({apt.patientId})
                        </span>
                        <span>
                          {formatDateDisplay(apt.appointmentDate)} at {apt.appointmentTime} • {apt.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="doc-leave-modal__footer">
              {selectedLeave.status === 'Pending' && (
                <>
                  <button
                    type="button"
                    className="btn btn--primary"
                    style={{ background: '#059669', borderColor: '#059669' }}
                    onClick={() => {
                      setIsDetailModalOpen(false);
                      handleOpenApproveModal(selectedLeave);
                    }}
                  >
                    <Check size={14} /> Approve Request
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger btn--outline"
                    onClick={() => {
                      setIsDetailModalOpen(false);
                      handleOpenRejectModal(selectedLeave);
                    }}
                  >
                    <X size={14} /> Reject Request
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => setIsDetailModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approve Modal */}
      {isApproveModalOpen && selectedLeave && (
        <div className="doc-leave-modal-overlay" onClick={() => setIsApproveModalOpen(false)}>
          <div className="doc-leave-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="doc-leave-modal__header">
              <h2 className="doc-leave-modal__title" style={{ color: '#059669' }}>
                <CheckCircle2 size={18} />
                Approve Leave Request
              </h2>
              <button
                type="button"
                className="doc-leave-modal__close"
                onClick={() => setIsApproveModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleApproveSubmit}>
              <div className="doc-leave-modal__body">
                <p style={{ fontSize: '0.85rem', color: '#334155', margin: 0 }}>
                  Confirm approval for <strong>Dr. {selectedLeave.doctor?.firstName} {selectedLeave.doctor?.lastName}</strong>'s {selectedLeave.leaveType} ({formatDateDisplay(selectedLeave.startDate)} to {formatDateDisplay(selectedLeave.endDate)})?
                </p>
                <div className="alert alert--info" style={{ fontSize: '0.775rem', margin: 0 }}>
                  This will synchronize the doctor's blocked dates in <strong>My Schedule</strong> and prevent new appointments from being scheduled.
                </div>

                <div className="doc-leave-form-group">
                  <label className="doc-leave-form-label">Approver Remarks (Optional)</label>
                  <textarea
                    rows={2}
                    className="doc-leave-form-textarea"
                    placeholder="Add approval comments or administrative remarks..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </div>
              </div>

              <div className="doc-leave-modal__footer">
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => setIsApproveModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn--primary"
                  style={{ background: '#059669', borderColor: '#059669' }}
                  disabled={actionLoading}
                >
                  {actionLoading ? 'Approving...' : 'Confirm Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {isRejectModalOpen && selectedLeave && (
        <div className="doc-leave-modal-overlay" onClick={() => setIsRejectModalOpen(false)}>
          <div className="doc-leave-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="doc-leave-modal__header">
              <h2 className="doc-leave-modal__title" style={{ color: '#dc2626' }}>
                <XCircle size={18} />
                Reject Leave Request
              </h2>
              <button
                type="button"
                className="doc-leave-modal__close"
                onClick={() => setIsRejectModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRejectSubmit}>
              <div className="doc-leave-modal__body">
                <p style={{ fontSize: '0.85rem', color: '#334155', margin: 0 }}>
                  You are rejecting leave application <strong>{selectedLeave.leaveId}</strong> for Dr. {selectedLeave.doctor?.firstName} {selectedLeave.doctor?.lastName}.
                </p>

                <div className="doc-leave-form-group">
                  <label className="doc-leave-form-label doc-leave-form-label--required">
                    Rejection Reason
                  </label>
                  <textarea
                    rows={3}
                    required
                    className="doc-leave-form-textarea"
                    placeholder="Specify the reason for rejection (required)..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </div>
              </div>

              <div className="doc-leave-modal__footer">
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => setIsRejectModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn--danger"
                  disabled={actionLoading || !remarks.trim()}
                >
                  {actionLoading ? 'Rejecting...' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
