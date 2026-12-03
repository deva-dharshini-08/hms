/**
 * PayrollDetailsModal Component
 * 
 * Deep inspection and multi-stage lifecycle control for a Payroll Run:
 * - Summary metrics & financial totals
 * - Workflow transitions (Submit -> Approve -> Finalize -> Disburse)
 * - Anti-self-approval safeguards (Separation of Duties)
 * - Line-item payslip browser with payment disbursement triggers
 */

import { useState, useEffect } from 'react';
import {
  X,
  CreditCard,
  Calendar,
  Building,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Users,
  DollarSign,
  Send,
  Check,
  Lock,
  Eye,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function PayrollDetailsModal({
  isOpen,
  onClose,
  payrollId = null,
  currentUser = null,
  onStatusChanged,
  onViewPayslip,
  onPayPayslip,
}) {
  const [payroll, setPayroll] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
  const [rejectionRemarks, setRejectionRemarks] = useState('');

  const fetchRun = async () => {
    if (!payrollId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await hrService.getPayrollRunById(payrollId);
      setPayroll(res?.data?.data || res?.data || null);
    } catch (err) {
      console.error('Failed to load payroll run:', err);
      setErrorMsg('Failed to load payroll run details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && payrollId) {
      fetchRun();
    }
  }, [isOpen, payrollId]);

  if (!isOpen) return null;

  const isCreator = currentUser?._id && payroll?.processedBy?._id &&
    currentUser._id.toString() === payroll.processedBy._id.toString();

  const handleAction = async (actionFn, ...args) => {
    setActionLoading(true);
    setErrorMsg('');
    try {
      await actionFn(...args);
      await fetchRun();
      if (onStatusChanged) onStatusChanged();
    } catch (err) {
      console.error('Workflow action failed:', err);
      setErrorMsg(err?.response?.data?.message || 'Workflow action failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectionRemarks.trim()) {
      setErrorMsg('Please specify rejection remarks.');
      return;
    }
    setActionLoading(true);
    try {
      await hrService.rejectPayrollRun(payroll._id, { remarks: rejectionRemarks });
      setRejectionModalOpen(false);
      setRejectionRemarks('');
      await fetchRun();
      if (onStatusChanged) onStatusChanged();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to reject payroll run.');
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (st) => {
    switch (st) {
      case 'paid':
        return { bg: '#dcfce7', text: '#15803d', label: 'Disbursed (Paid)' };
      case 'partially_paid':
        return { bg: '#fef3c7', text: '#b45309', label: 'Partially Disbursed' };
      case 'finalized':
        return { bg: '#e0f2fe', text: '#0369a1', label: 'Finalized & Locked' };
      case 'approved':
        return { bg: '#ecfdf5', text: '#059669', label: 'Approved by Management' };
      case 'pending_approval':
        return { bg: '#fffbeb', text: '#d97706', label: 'Pending Approval' };
      case 'rejected':
        return { bg: '#fef2f2', text: '#dc2626', label: 'Rejected' };
      case 'cancelled':
        return { bg: '#f1f5f9', text: '#64748b', label: 'Cancelled' };
      default:
        return { bg: '#f1f5f9', text: '#475569', label: st || 'Draft' };
    }
  };

  const badge = getStatusBadge(payroll?.status);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(4px)',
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
          borderRadius: '14px',
          width: '100%',
          maxWidth: '920px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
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
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <CreditCard size={20} style={{ color: '#0891b2' }} />
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                Payroll Run: {payroll?.payrollId || 'Loading...'}
              </h3>
              <span
                style={{
                  background: badge.bg,
                  color: badge.text,
                  padding: '0.2rem 0.6rem',
                  borderRadius: '4px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                }}
              >
                {badge.label}
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Period: {payroll?.periodName || payroll?.period} • Department: {payroll?.department}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#94a3b8',
              padding: '0.35rem',
              borderRadius: '6px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ overflowY: 'auto', padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {errorMsg && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecdd3',
                color: '#e11d48',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertCircle size={18} />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
              <RefreshCw className="animate-spin" size={24} style={{ margin: '0 auto 0.5rem auto', color: '#0891b2' }} />
              <p style={{ margin: 0 }}>Loading payroll run details...</p>
            </div>
          ) : payroll ? (
            <>
              {/* Financial KPI Summary Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                  gap: '0.75rem',
                }}
              >
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>Staff Processed</span>
                  <strong style={{ fontSize: '1.2rem', color: '#0f172a' }}>{payroll.totalEmployees || 0}</strong>
                </div>
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>Gross Total</span>
                  <strong style={{ fontSize: '1.2rem', color: '#0f172a' }}>${Number(payroll.totalGross || 0).toLocaleString()}</strong>
                </div>
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', color: '#dc2626', display: 'block' }}>Deductions</span>
                  <strong style={{ fontSize: '1.2rem', color: '#dc2626' }}>-${Number(payroll.totalDeductions || 0).toLocaleString()}</strong>
                </div>
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', color: '#0891b2', display: 'block', fontWeight: 600 }}>Total Net Pay</span>
                  <strong style={{ fontSize: '1.25rem', color: '#0891b2' }}>${Number(payroll.totalNet || 0).toLocaleString()}</strong>
                </div>
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', color: '#16a34a', display: 'block' }}>Total Paid</span>
                  <strong style={{ fontSize: '1.2rem', color: '#16a34a' }}>${Number(payroll.totalPaid || 0).toLocaleString()}</strong>
                </div>
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', color: '#b45309', display: 'block' }}>Remaining Balance</span>
                  <strong style={{ fontSize: '1.2rem', color: '#b45309' }}>${Number(payroll.totalRemaining || 0).toLocaleString()}</strong>
                </div>
              </div>

              {/* Workflow Actions Banner */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '1rem 1.25rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                    Workflow Stage: <span style={{ textTransform: 'capitalize', color: '#0891b2' }}>{payroll.status}</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>
                    {payroll.status === 'draft' && 'Payroll batch has been calculated. Submit to management for administrative approval.'}
                    {payroll.status === 'pending_approval' && 'Awaiting management review. Anti-self-approval rule enforced.'}
                    {payroll.status === 'approved' && 'Approved! Finalize this run to lock voucher figures and permit payment disbursements.'}
                    {payroll.status === 'finalized' && 'Run finalized and locked. Ready for salary disbursements.'}
                    {payroll.status === 'paid' && 'All employee salary vouchers have been fully disbursed.'}
                  </div>
                  {isCreator && payroll.status === 'pending_approval' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#b45309', fontSize: '0.75rem', marginTop: '0.35rem' }}>
                      <AlertTriangle size={14} />
                      <span>Separation of Duties: You initiated this payroll run and cannot approve your own submission.</span>
                    </div>
                  )}
                </div>

                {/* Transition Action Buttons */}
                <div style={{ display: 'flex', gap: '0.6rem' }}>
                  {payroll.status === 'draft' && (
                    <button
                      onClick={() => handleAction(hrService.submitPayrollForApproval, payroll._id)}
                      disabled={actionLoading}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        background: '#0891b2',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '6px',
                        padding: '0.5rem 1rem',
                        fontSize: '0.825rem',
                        fontWeight: 600,
                        cursor: actionLoading ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <Send size={15} /> Submit for Approval
                    </button>
                  )}

                  {payroll.status === 'pending_approval' && (
                    <>
                      <button
                        onClick={() => setRejectionModalOpen(true)}
                        disabled={actionLoading}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          background: '#ffffff',
                          color: '#dc2626',
                          border: '1px solid #fecdd3',
                          borderRadius: '6px',
                          padding: '0.5rem 0.85rem',
                          fontSize: '0.825rem',
                          fontWeight: 600,
                          cursor: actionLoading ? 'not-allowed' : 'pointer',
                        }}
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => handleAction(hrService.approvePayrollRun, payroll._id)}
                        disabled={actionLoading || isCreator}
                        title={isCreator ? 'You cannot approve a payroll you initiated' : 'Approve payroll run'}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          background: isCreator ? '#94a3b8' : '#16a34a',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '0.5rem 1rem',
                          fontSize: '0.825rem',
                          fontWeight: 600,
                          cursor: (actionLoading || isCreator) ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <Check size={15} /> Approve Payroll
                      </button>
                    </>
                  )}

                  {payroll.status === 'approved' && (
                    <button
                      onClick={() => handleAction(hrService.finalizePayrollRun, payroll._id)}
                      disabled={actionLoading}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        background: '#0284c7',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '6px',
                        padding: '0.5rem 1.1rem',
                        fontSize: '0.825rem',
                        fontWeight: 600,
                        cursor: actionLoading ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <Lock size={15} /> Finalize & Lock Run
                    </button>
                  )}
                </div>
              </div>

              {/* Line Items Payslips Table */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderBottom: '1px solid #e2e8f0', fontWeight: 700, fontSize: '0.85rem', color: '#334155', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Generated Employee Payslips ({payroll.payslips?.length || 0})</span>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Disbursements enabled when finalized</span>
                </div>
                <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.825rem' }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9', color: '#64748b', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                        <th style={{ padding: '0.6rem 0.8rem' }}>Voucher ID</th>
                        <th style={{ padding: '0.6rem 0.8rem' }}>Employee</th>
                        <th style={{ padding: '0.6rem 0.8rem' }}>Department</th>
                        <th style={{ padding: '0.6rem 0.8rem' }}>Net Payout</th>
                        <th style={{ padding: '0.6rem 0.8rem' }}>Paid</th>
                        <th style={{ padding: '0.6rem 0.8rem' }}>Remaining</th>
                        <th style={{ padding: '0.6rem 0.8rem' }}>Status</th>
                        <th style={{ padding: '0.6rem 0.8rem', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payroll.payslips?.map((p) => {
                        const emp = p.employee || {};
                        const name = emp.firstName ? `${emp.firstName} ${emp.lastName}`.trim() : 'Staff Member';
                        const rem = p.remainingAmount !== undefined ? p.remainingAmount : (p.netSalary || 0) - (p.amountPaid || 0);

                        return (
                          <tr key={p._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '0.6rem 0.8rem', fontWeight: 600, color: '#0891b2' }}>{p.payslipId}</td>
                            <td style={{ padding: '0.6rem 0.8rem', fontWeight: 600, color: '#0f172a' }}>{name}</td>
                            <td style={{ padding: '0.6rem 0.8rem', color: '#64748b' }}>{p.department}</td>
                            <td style={{ padding: '0.6rem 0.8rem', fontWeight: 700, color: '#0f172a' }}>
                              ${Number(p.netSalary || 0).toLocaleString()}
                            </td>
                            <td style={{ padding: '0.6rem 0.8rem', color: '#16a34a' }}>
                              ${Number(p.amountPaid || 0).toLocaleString()}
                            </td>
                            <td style={{ padding: '0.6rem 0.8rem', color: rem > 0 ? '#b45309' : '#16a34a' }}>
                              ${Number(rem || 0).toLocaleString()}
                            </td>
                            <td style={{ padding: '0.6rem 0.8rem' }}>
                              <span
                                style={{
                                  background: p.paymentStatus === 'paid' ? '#dcfce7' : p.paymentStatus === 'partially_paid' ? '#fef3c7' : '#f1f5f9',
                                  color: p.paymentStatus === 'paid' ? '#15803d' : p.paymentStatus === 'partially_paid' ? '#b45309' : '#475569',
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: '4px',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  textTransform: 'capitalize',
                                }}
                              >
                                {p.paymentStatus}
                              </span>
                            </td>
                            <td style={{ padding: '0.6rem 0.8rem', textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                                <button
                                  type="button"
                                  onClick={() => onViewPayslip(p)}
                                  title="View Voucher"
                                  style={{
                                    background: 'transparent',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '4px',
                                    padding: '0.2rem 0.45rem',
                                    fontSize: '0.75rem',
                                    color: '#0891b2',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <Eye size={13} />
                                </button>
                                {['finalized', 'partially_paid'].includes(payroll.status) && rem > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => onPayPayslip(p)}
                                    title="Disburse Salary"
                                    style={{
                                      background: '#0891b2',
                                      border: 'none',
                                      borderRadius: '4px',
                                      padding: '0.2rem 0.45rem',
                                      fontSize: '0.75rem',
                                      color: '#ffffff',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Pay
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '1rem 1.75rem',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'flex-end',
            background: '#f8fafc',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '0.55rem 1.25rem',
              fontSize: '0.85rem',
              fontWeight: 600,
              color: '#475569',
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>

      {/* Rejection Remarks Modal */}
      {rejectionModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10001,
          }}
        >
          <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.5rem', width: '100%', maxWidth: '440px' }}>
            <h4 style={{ margin: '0 0 0.5rem 0', color: '#0f172a', fontSize: '1.1rem' }}>Reject Payroll Run</h4>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#64748b' }}>
              Please provide mandatory remarks explaining why this payroll run is being rejected.
            </p>
            <form onSubmit={handleRejectSubmit}>
              <textarea
                required
                rows={3}
                placeholder="e.g. Unverified shift overtime or missing deduction proration..."
                value={rejectionRemarks}
                onChange={(e) => setRejectionRemarks(e.target.value)}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setRejectionModalOpen(false)}
                  style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.45rem 0.85rem', fontSize: '0.85rem', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  style={{ background: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '0.45rem 1rem', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

