/**
 * SalaryRevisionsModal Component
 * 
 * Audit log and historical versions of an employee's salary structure:
 * - Chronological revision list
 * - Base salary, allowances, deductions, and employer cost history
 * - Modification reason and timestamp
 * - Changed by user attribution
 */

import { useState, useEffect } from 'react';
import {
  X,
  History,
  Calendar,
  User,
  DollarSign,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function SalaryRevisionsModal({
  isOpen,
  onClose,
  structureId = null,
}) {
  const [revisions, setRevisions] = useState([]);
  const [current, setCurrent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen || !structureId) return;

    const fetchRevisions = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await hrService.getSalaryStructureRevisions(structureId);
        const payload = res?.data?.data || res?.data || {};
        setRevisions(payload?.revisions || []);
        setCurrent(payload?.currentStructure || null);
      } catch (err) {
        console.error('Failed to load salary revisions:', err);
        setErrorMsg('Failed to load salary revisions history.');
      } finally {
        setLoading(false);
      }
    };

    fetchRevisions();
  }, [isOpen, structureId]);

  if (!isOpen) return null;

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
          maxWidth: '680px',
          maxHeight: '85vh',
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <History size={20} style={{ color: '#0891b2' }} />
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                Salary Revision History
              </h3>
            </div>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.825rem', color: '#64748b' }}>
              Preserved financial compensation changes and audit trail.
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
        <div style={{ overflowY: 'auto', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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
            <div style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
              <RefreshCw className="animate-spin" size={24} style={{ margin: '0 auto 0.5rem auto', color: '#0891b2' }} />
              <p style={{ margin: 0 }}>Loading revision records...</p>
            </div>
          ) : revisions.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {revisions.map((rev, idx) => (
                <div
                  key={idx}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '1rem 1.25rem',
                    position: 'relative',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <div>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                        Revision #{revisions.length - idx}
                      </span>
                      <h4 style={{ margin: '0.15rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        Base Salary: ${Number(rev.baseSalary || 0).toLocaleString()} • Net: ${Number(rev.netSalary || 0).toLocaleString()}
                      </h4>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      {rev.effectiveDate ? new Date(rev.effectiveDate).toLocaleDateString() : 'N/A'}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.5rem', fontSize: '0.78rem', color: '#475569', marginBottom: '0.5rem' }}>
                    <div>Allowances: +${Number(rev.totalAllowances || 0).toLocaleString()}</div>
                    <div>Deductions: -${Number(rev.totalDeductions || 0).toLocaleString()}</div>
                    <div>Employer Cost: ${Number(rev.totalEmployerCost || 0).toLocaleString()}</div>
                  </div>

                  {rev.changeReason && (
                    <div style={{ fontSize: '0.8rem', color: '#334155', background: '#ffffff', padding: '0.45rem 0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                      <strong>Reason:</strong> {rev.changeReason}
                    </div>
                  )}

                  {rev.changedBy && (
                    <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '0.4rem' }}>
                      Updated by: {rev.changedBy.name || rev.changedBy.email || 'Admin'}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
              <History size={36} style={{ color: '#cbd5e1', margin: '0 auto 0.75rem auto' }} />
              <h4 style={{ margin: '0 0 0.25rem 0', color: '#475569', fontSize: '0.95rem' }}>No historical revisions recorded</h4>
              <p style={{ margin: 0, fontSize: '0.825rem' }}>This salary package is on its initial version.</p>
            </div>
          )}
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
    </div>
  );
}

