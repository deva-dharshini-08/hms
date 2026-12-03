/**
 * Employee Bulk Modal
 * 
 * Supports batch operations on selected employees:
 * - Bulk status update
 * - Bulk department reassignment
 * - Bulk branch reassignment
 * Reports successes and failures independently with audit logs.
 */

import { useState } from 'react';
import {
  X,
  Layers,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Building2,
  ShieldAlert,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

const DEPARTMENTS = [
  'General Medicine',
  'Cardiology',
  'Neurology',
  'Orthopedics',
  'General Surgery',
  'Emergency Medicine',
  'Nursing Services',
  'Pharmacy Services',
  'Pathology & Laboratory',
  'Radiology & Imaging',
  'Front Desk & Patient Services',
  'Billing & Accounts',
  'Human Resources',
  'Administration',
];

export default function EmployeeBulkModal({
  isOpen,
  selectedEmployees = [],
  onClose,
  onSuccess,
}) {
  const [actionType, setActionType] = useState('status_change');
  const [status, setStatus] = useState('active');
  const [reason, setReason] = useState('');
  const [department, setDepartment] = useState('General Medicine');
  const [branch, setBranch] = useState('MAIN-01');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  if (!isOpen || selectedEmployees.length === 0) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);

    try {
      const payload = {};
      if (actionType === 'status_change') {
        payload.status = status;
        payload.reason = reason.trim() || 'Bulk administrative status update';
      } else if (actionType === 'department_change') {
        payload.department = department;
      } else if (actionType === 'branch_change') {
        payload.branch = branch;
      }

      const res = await hrService.bulkEmployeeAction({
        action: actionType,
        employeeIds: selectedEmployees.map((e) => e.id || e._id),
        payload,
      });

      const data = res?.data?.data || res?.data || {};
      setResult(data);
      if (data.successfulCount > 0) {
        onSuccess();
      }
    } catch (err) {
      console.error('Bulk action failed:', err);
      setError(err?.response?.data?.message || 'Failed to process bulk operation.');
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
          maxWidth: '520px',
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
                background: '#ecfeff',
                color: '#0891b2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Layers size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                Bulk Staff Action
              </h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                Applying update to {selectedEmployees.length} selected employee(s)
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

        {/* Content */}
        <div style={{ padding: '1.5rem' }}>
          {result ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div
                style={{
                  padding: '1rem',
                  borderRadius: '10px',
                  background: result.failedCount === 0 ? '#f0fdf4' : '#fffbeb',
                  border: `1px solid ${result.failedCount === 0 ? '#bbf7d0' : '#fef08a'}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                  <CheckCircle2 size={18} style={{ color: '#16a34a' }} />
                  <strong style={{ color: '#166534', fontSize: '0.9rem' }}>Bulk Action Completed</strong>
                </div>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#374151' }}>
                  Successfully processed: <strong>{result.successfulCount}</strong> staff member(s).
                  {result.failedCount > 0 && ` Failed: ${result.failedCount}.`}
                </p>
              </div>

              {result.failed && result.failed.length > 0 && (
                <div style={{ maxHeight: '150px', overflowY: 'auto', fontSize: '0.75rem', color: '#b91c1c', background: '#fef2f2', padding: '0.75rem', borderRadius: '8px' }}>
                  <strong>Errors encountered:</strong>
                  <ul style={{ margin: '0.4rem 0 0 1rem', padding: 0 }}>
                    {result.failed.map((f, idx) => (
                      <li key={idx}>ID {f.id}: {f.error}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    background: '#0891b2',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.5rem 1.25rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {error && (
                <div style={{ padding: '0.65rem 0.85rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#b91c1c', fontSize: '0.8rem' }}>
                  {error}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Select Bulk Operation *
                </label>
                <select
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value)}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                >
                  <option value="status_change">Bulk Employment Status Change</option>
                  <option value="department_change">Bulk Department Reassignment</option>
                  <option value="branch_change">Bulk Hospital Branch Reassignment</option>
                </select>
              </div>

              {actionType === 'status_change' && (
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                      New Status *
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                    >
                      <option value="active">Active</option>
                      <option value="on_probation">On Probation</option>
                      <option value="on_notice">On Notice Period</option>
                      <option value="inactive">Inactive</option>
                      <option value="resigned">Resigned</option>
                      <option value="terminated">Terminated</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                      Reason for Bulk Status Update
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Annual department restructuring / probation review"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </>
              )}

              {actionType === 'department_change' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    New Department *
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              )}

              {actionType === 'branch_change' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    New Hospital Branch *
                  </label>
                  <select
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    <option value="MAIN-01">Main Hospital Campus (MAIN-01)</option>
                    <option value="NORTH-02">North Wing / Annex (NORTH-02)</option>
                    <option value="SOUTH-03">South Specialty Center (SOUTH-03)</option>
                  </select>
                </div>
              )}

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '0.75rem',
                  fontSize: '0.75rem',
                  color: '#64748b',
                }}
              >
                Each selected employee will be updated independently with individual audit logs recorded.
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.5rem 1rem', fontSize: '0.85rem', fontWeight: 600, color: '#475569', cursor: 'pointer' }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    background: '#0891b2',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.5rem 1.25rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: loading ? 'not-allowed' : 'pointer',
                  }}
                >
                  {loading ? 'Processing...' : 'Apply Bulk Action'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

