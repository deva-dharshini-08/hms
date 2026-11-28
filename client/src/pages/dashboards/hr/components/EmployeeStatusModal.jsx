/**
 * Employee Status Modal
 * 
 * Manages employment status transitions:
 * Active, Inactive, On Probation, On Notice, Resigned, Terminated.
 * Enforces account deactivation guardrails and audit logging.
 */

import { useState } from 'react';
import {
  X,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  FileText,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function EmployeeStatusModal({
  isOpen,
  employee,
  onClose,
  onSuccess,
}) {
  const [status, setStatus] = useState(employee?.status || 'active');
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().split('T')[0]);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen || !employee) return null;

  const isDeactivating = ['inactive', 'resigned', 'terminated'].includes(status);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isDeactivating && !reason.trim()) {
      setError('Please provide a mandatory reason for deactivating or terminating this staff account.');
      return;
    }

    setLoading(true);
    try {
      await hrService.updateEmployeeStatus(employee.id || employee._id, {
        status,
        reason: reason.trim(),
        effectiveDate,
      });

      onSuccess();
      onClose();
    } catch (err) {
      console.error('Failed to update status:', err);
      setError(err?.response?.data?.message || 'Failed to update employee status.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(4px)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '500px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: isDeactivating ? '#fee2e2' : '#ecfeff',
                color: isDeactivating ? '#dc2626' : '#0891b2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isDeactivating ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                Change Employment Status
              </h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                {employee.fullName || `${employee.firstName} ${employee.lastName}`} ({employee.employeeId})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#64748b',
              padding: '0.35rem',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {error && (
            <div
              style={{
                padding: '0.65rem 0.85rem',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '8px',
                color: '#b91c1c',
                fontSize: '0.8rem',
              }}
            >
              {error}
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Target Employment Status *
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                background: '#ffffff',
                boxSizing: 'border-box',
              }}
            >
              <option value="active">Active (Full operational access)</option>
              <option value="on_probation">On Probation</option>
              <option value="on_notice">On Notice Period</option>
              <option value="inactive">Inactive (Deactivate account)</option>
              <option value="resigned">Resigned (Formal exit)</option>
              <option value="terminated">Terminated (Administrative separation)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Effective Date *
            </label>
            <input
              type="date"
              required
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Reason for Status Transition {isDeactivating ? '*' : '(Optional)'}
            </label>
            <textarea
              rows={3}
              required={isDeactivating}
              placeholder={isDeactivating ? "e.g. Employee resignation tendered and accepted..." : "e.g. Probation review successfully completed..."}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Compliance & Security Guardrail Note */}
          <div
            style={{
              padding: '0.75rem 0.9rem',
              borderRadius: '8px',
              background: isDeactivating ? '#fffbeb' : '#f8fafc',
              border: `1px solid ${isDeactivating ? '#fde68a' : '#e2e8f0'}`,
              fontSize: '0.75rem',
              color: isDeactivating ? '#92400e' : '#475569',
              lineHeight: 1.5,
            }}
          >
            <strong>Hospital Governance Note:</strong>
            {isDeactivating ? (
              <span>
                {' '}Setting this status to <em>{status}</em> will revoke all active login sessions and prevent future access. Historical attendance, leave history, payroll records, and medical audits will remain permanently preserved and intact.
              </span>
            ) : (
              <span>
                {' '}Setting this status will restore standard hospital portal access for this employee according to their assigned system role.
              </span>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.5rem 1rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading}
              style={{
                background: isDeactivating ? '#dc2626' : '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.5rem 1.25rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
            >
              {loading ? 'Updating Status...' : 'Confirm Status Change'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

