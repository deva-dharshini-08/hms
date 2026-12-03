/**
 * PayrollProcessModal Component
 * 
 * Interactive payroll execution modal:
 * - Select target period (YYYY-MM) and department scope
 * - Live preview calculation with attendance & leave integration
 * - Itemized employee payout preview
 * - Unpaid leave deduction & overtime compensation breakdown
 * - Authoritative backend calculation trigger
 */

import { useState } from 'react';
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
  TrendingUp,
  Clock,
  Eye,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function PayrollProcessModal({
  isOpen,
  onClose,
  onProcessed,
}) {
  const [period, setPeriod] = useState(new Date().toISOString().substring(0, 7)); // 'YYYY-MM'
  const [department, setDepartment] = useState('All Departments');
  const [notes, setNotes] = useState('');

  // Preview State
  const [previewData, setPreviewData] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  // Fetch Preview from Backend
  const handleFetchPreview = async () => {
    setLoadingPreview(true);
    setErrorMsg('');
    try {
      const res = await hrService.previewPayrollRun({ period, department });
      setPreviewData(res?.data?.data || res?.data || null);
    } catch (err) {
      console.error('Failed to preview payroll:', err);
      setErrorMsg(err?.response?.data?.message || 'Failed to generate payroll preview.');
    } finally {
      setLoadingPreview(false);
    }
  };

  // Execute Payroll Run
  const handleExecuteRun = async (e) => {
    e.preventDefault();
    setProcessing(true);
    setErrorMsg('');
    try {
      await hrService.processPayrollRun({
        period,
        department,
        notes: notes || `Hospital monthly payroll run for ${period}`,
      });
      if (onProcessed) onProcessed();
      onClose();
    } catch (err) {
      console.error('Failed to process payroll run:', err);
      setErrorMsg(err?.response?.data?.message || 'Failed to execute payroll run.');
    } finally {
      setProcessing(false);
    }
  };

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
          maxWidth: '880px',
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CreditCard size={20} style={{ color: '#0891b2' }} />
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                Process Monthly Hospital Payroll
              </h3>
            </div>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Execute monthly institutional salary calculation with attendance and leave integration.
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

        {/* Scrollable Form Body */}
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

          {/* Scope Selection Controls */}
          <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', alignItems: 'flex-end' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Payroll Period (YYYY-MM) *
                </label>
                <input
                  type="month"
                  required
                  value={period}
                  onChange={(e) => {
                    setPeriod(e.target.value);
                    setPreviewData(null);
                  }}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Department Scope
                </label>
                <select
                  value={department}
                  onChange={(e) => {
                    setDepartment(e.target.value);
                    setPreviewData(null);
                  }}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="All Departments">All Hospital Departments</option>
                  <option value="General Medicine">General Medicine</option>
                  <option value="Emergency Medicine">Emergency Medicine</option>
                  <option value="Nursing Services">Nursing Services</option>
                  <option value="General Surgery">General Surgery</option>
                  <option value="Pediatrics">Pediatrics</option>
                  <option value="Radiology">Radiology</option>
                  <option value="Laboratory">Laboratory</option>
                </select>
              </div>

              <div>
                <button
                  type="button"
                  onClick={handleFetchPreview}
                  disabled={loadingPreview}
                  style={{
                    width: '100%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.45rem',
                    background: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.6rem 1rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: loadingPreview ? 'not-allowed' : 'pointer',
                  }}
                >
                  {loadingPreview ? (
                    <>
                      <RefreshCw className="animate-spin" size={15} /> Calculating...
                    </>
                  ) : (
                    <>
                      <Eye size={15} /> Preview Calculation
                    </>
                  )}
                </button>
              </div>
            </div>

            <div style={{ marginTop: '0.85rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Batch Notes & Remarks
              </label>
              <input
                type="text"
                placeholder="e.g. Regular monthly payroll run with shift overtime"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          {/* Calculation Preview Output */}
          {previewData ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Preview KPI Cards */}
              <div
                style={{
                  background: '#0f172a',
                  color: '#ffffff',
                  borderRadius: '10px',
                  padding: '1.25rem',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                  gap: '1rem',
                }}
              >
                <div>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block' }}>Eligible Staff</span>
                  <strong style={{ fontSize: '1.2rem' }}>{previewData.totalEmployees || 0}</strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block' }}>Total Gross</span>
                  <strong style={{ fontSize: '1.2rem' }}>${Number(previewData.totalGross || 0).toLocaleString()}</strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', color: '#4ade80', display: 'block' }}>Overtime Pay</span>
                  <strong style={{ fontSize: '1.2rem', color: '#4ade80' }}>+${Number(previewData.totalOvertimePay || 0).toLocaleString()}</strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', color: '#f87171', display: 'block' }}>Total Deductions</span>
                  <strong style={{ fontSize: '1.2rem', color: '#f87171' }}>-${Number(previewData.totalDeductions || 0).toLocaleString()}</strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', color: '#38bdf8', display: 'block', fontWeight: 600 }}>Total Net Pay</span>
                  <strong style={{ fontSize: '1.3rem', color: '#38bdf8' }}>${Number(previewData.totalNet || 0).toLocaleString()}</strong>
                </div>
              </div>

              {/* Line Items Table */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                <div style={{ background: '#f8fafc', padding: '0.65rem 1rem', borderBottom: '1px solid #e2e8f0', fontWeight: 600, fontSize: '0.85rem', color: '#334155' }}>
                  Calculation Breakdown by Employee ({previewData.items?.length || 0})
                </div>
                <div style={{ maxHeight: '240px', overflowY: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9', color: '#64748b', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Staff Member</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Dept</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Present</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Unpaid Leaves</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>OT Hours</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Gross</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Deductions</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Net Pay</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.items?.map((it, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.5rem 0.75rem', fontWeight: 600, color: '#0f172a' }}>
                            {it.employeeName}
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem', color: '#64748b' }}>{it.department}</td>
                          <td style={{ padding: '0.5rem 0.75rem', color: '#16a34a', fontWeight: 600 }}>{it.presentDays} d</td>
                          <td style={{ padding: '0.5rem 0.75rem', color: it.unpaidLeaveDays > 0 ? '#ef4444' : '#64748b' }}>
                            {it.unpaidLeaveDays} d {it.unpaidLeaveDeduction > 0 && `(-$${it.unpaidLeaveDeduction})`}
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem', color: '#0284c7' }}>{it.overtimeHours} h</td>
                          <td style={{ padding: '0.5rem 0.75rem' }}>${Number(it.grossSalary || 0).toLocaleString()}</td>
                          <td style={{ padding: '0.5rem 0.75rem', color: '#dc2626' }}>-${Number(it.totalDeductions || 0).toLocaleString()}</td>
                          <td style={{ padding: '0.5rem 0.75rem', fontWeight: 700, color: '#0891b2' }}>
                            ${Number(it.netSalary || 0).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '2rem', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1' }}>
              <Clock size={28} style={{ color: '#94a3b8', margin: '0 auto 0.5rem auto' }} />
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                Select period and department, then click <strong>"Preview Calculation"</strong> to inspect attendance adjustments and net pay before executing.
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '1rem 1.75rem',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#f8fafc',
          }}
        >
          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
            {previewData ? `Ready to disburse ${previewData.totalEmployees} employees` : 'Calculation preview optional but recommended'}
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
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
              Cancel
            </button>
            <button
              type="button"
              onClick={handleExecuteRun}
              disabled={processing}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.5rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: processing ? 'not-allowed' : 'pointer',
                boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
              }}
            >
              {processing ? (
                <>
                  <RefreshCw className="animate-spin" size={15} /> Executing Run...
                </>
              ) : (
                <>
                  <CreditCard size={15} /> Process & Create Run
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

