/**
 * LeaveBalanceAdjustModal Component
 * 
 * Production modal for HR Administrators to manually adjust employee leave entitlements
 * or balances with mandatory reason, audit trail, and projected balance calculations.
 */

import { useState, useEffect } from 'react';
import { X, Sliders, AlertCircle, CheckCircle2, User, ArrowRight } from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

const LEAVE_TYPES = [
  { id: 'Casual Leave', name: 'Casual Leave (CL)', key: 'casualLeave' },
  { id: 'Sick Leave', name: 'Sick Leave (SL)', key: 'sickLeave' },
  { id: 'Annual Leave', name: 'Annual Leave (AL)', key: 'annualLeave' },
  { id: 'Emergency Leave', name: 'Emergency Leave (EL)', key: 'emergencyLeave' },
  { id: 'Maternity Leave', name: 'Maternity Leave (ML)', key: 'maternityLeave' },
  { id: 'Paternity Leave', name: 'Paternity Leave (PL)', key: 'paternityLeave' },
  { id: 'Study/Conference Leave', name: 'Study / Conference Leave', key: 'studyLeave' },
  { id: 'Compensatory Off', name: 'Compensatory Off (Comp Off)', key: 'compensatoryOff' },
  { id: 'Other', name: 'Other Special Leave', key: 'other' },
];

export default function LeaveBalanceAdjustModal({
  isOpen,
  onClose,
  initialEmployee = null,
  employees = [],
  onSuccess,
}) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(initialEmployee?._id || '');
  const [leaveType, setLeaveType] = useState('Casual Leave');
  const [amount, setAmount] = useState(1);
  const [reason, setReason] = useState('');
  const [balance, setBalance] = useState(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSelectedEmployeeId(initialEmployee?._id || (employees[0]?._id || ''));
      setLeaveType('Casual Leave');
      setAmount(1);
      setReason('');
      setErrorMsg('');
    }
  }, [isOpen, initialEmployee, employees]);

  useEffect(() => {
    if (!isOpen || !selectedEmployeeId) return;

    const fetchBalance = async () => {
      setLoadingBalance(true);
      try {
        const res = await hrService.getEmployeeLeaveBalance(selectedEmployeeId);
        const payload = res?.data?.data || res?.data || {};
        setBalance(payload?.balances || null);
      } catch (err) {
        console.warn('Failed to load employee balance:', err);
        setBalance(null);
      } finally {
        setLoadingBalance(false);
      }
    };

    fetchBalance();
  }, [isOpen, selectedEmployeeId]);

  if (!isOpen) return null;

  const selectedTypeObj = LEAVE_TYPES.find((t) => t.id === leaveType) || LEAVE_TYPES[0];
  const typeKey = selectedTypeObj.key;
  const currentCategory = balance ? balance[typeKey] : null;
  const currentAvailable = currentCategory ? currentCategory.available : 0;
  const numAmount = Number(amount) || 0;
  const projectedAvailable = Math.max(0, currentAvailable + numAmount);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEmployeeId) {
      setErrorMsg('Please select an employee.');
      return;
    }
    if (numAmount === 0) {
      setErrorMsg('Adjustment amount cannot be zero.');
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('A detailed reason is mandatory for audit compliance.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await hrService.adjustLeaveBalance({
        employeeId: selectedEmployeeId,
        leaveType,
        amount: numAmount,
        reason: reason.trim(),
      });

      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err.message || 'Failed to adjust balance.');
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
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '560px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          animation: 'fadeIn 0.2s ease-out',
        }}
      >
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#0891b2' }}>
            <Sliders size={22} />
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
              Adjust Employee Leave Balance
            </h3>
          </div>
          <button
            onClick={onClose}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: '#64748b',
              padding: '0.35rem',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {errorMsg && (
            <div
              style={{
                padding: '0.75rem',
                borderRadius: '8px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Employee Selector */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Employee *
            </label>
            <select
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.88rem',
                color: '#0f172a',
                background: '#ffffff',
              }}
              required
            >
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.firstName} {emp.lastName} ({emp.employeeId || 'ID'}) — {emp.department || 'General'}
                </option>
              ))}
            </select>
          </div>

          {/* Leave Type & Amount */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Leave Category *
              </label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  color: '#0f172a',
                  background: '#ffffff',
                }}
              >
                {LEAVE_TYPES.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Adjustment Days *
              </label>
              <input
                type="number"
                step="0.5"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="+2 or -1"
                style={{
                  width: '100%',
                  padding: '0.55rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  boxSizing: 'border-box',
                }}
                required
              />
            </div>
          </div>

          {/* Projected Balance Card */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '0.85rem 1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                Current Available
              </span>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                {loadingBalance ? '...' : `${currentAvailable} Days`}
              </div>
            </div>

            <ArrowRight size={20} color="#0891b2" />

            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                Projected Available
              </span>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#059669' }}>
                {projectedAvailable} Days
              </div>
            </div>
          </div>

          {/* Reason */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Reason for Adjustment * (Audit Logged)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Annual compensation credit for weekend medical camp, special conference grant, policy entitlement correction..."
              rows={3}
              style={{
                width: '100%',
                padding: '0.6rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.88rem',
                boxSizing: 'border-box',
              }}
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', paddingTop: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '0.55rem 1.15rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontSize: '0.85rem',
                fontWeight: 600,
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
                cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <CheckCircle2 size={15} />
              <span>{submitting ? 'Applying...' : 'Apply Adjustment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

