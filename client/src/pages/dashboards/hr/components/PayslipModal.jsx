/**
 * PayslipModal Component
 * 
 * Comprehensive institutional salary voucher modal:
 * - Hospital branding and official disbursement header
 * - Detailed employee profile and bank information
 * - Shift & attendance performance summary (present days, paid/unpaid leaves, OT hours)
 * - Two-column itemized financial breakdown (earnings vs deductions)
 * - Employer contributions separated from net pay
 * - Transaction reference / UTR audit trail
 * - Print-ready styling
 */

import {
  X,
  Printer,
  Building,
  Calendar,
  CreditCard,
  CheckCircle2,
  Clock,
  ShieldCheck,
  DollarSign,
  AlertCircle,
} from 'lucide-react';

export default function PayslipModal({
  isOpen,
  onClose,
  payslip = null,
}) {
  if (!isOpen || !payslip) return null;

  const employee = payslip.employee || {};
  const employeeName = employee.firstName ? `${employee.firstName} ${employee.lastName}`.trim() : 'Hospital Staff Member';
  const attendance = payslip.attendanceSummary || {};
  const bank = payslip.bankAccount || {};

  const baseSalary = Number(payslip.baseSalary || 0);
  const allowances = payslip.allowances || [];
  const totalAllowances = Number(payslip.totalAllowances || 0);
  const overtimePay = Number(payslip.overtimePay || 0);
  const grossSalary = Number(payslip.grossSalary || 0);

  const deductions = payslip.deductions || [];
  const unpaidLeaveDeduction = Number(attendance.unpaidLeaveDeduction || 0);
  const totalDeductions = Number(payslip.totalDeductions || 0);
  const netSalary = Number(payslip.netSalary || 0);

  const amountPaid = Number(payslip.amountPaid || 0);
  const remainingAmount = payslip.remainingAmount !== undefined ? Number(payslip.remainingAmount) : Math.max(0, netSalary - amountPaid);
  const isPaid = payslip.paymentStatus === 'paid';
  const isPartiallyPaid = payslip.paymentStatus === 'partially_paid';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '1rem',
      }}
    >
      <div
        id="printable-payslip"
        style={{
          background: '#ffffff',
          borderRadius: '14px',
          width: '100%',
          maxWidth: '780px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        {/* Modal Top Bar (Hidden on print) */}
        <div
          className="no-print"
          style={{
            padding: '1rem 1.75rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0891b2' }}>
              VOUCHER #{payslip.payslipId}
            </span>
            <span
              style={{
                background: isPaid ? '#dcfce7' : isPartiallyPaid ? '#fef3c7' : '#f1f5f9',
                color: isPaid ? '#15803d' : isPartiallyPaid ? '#b45309' : '#475569',
                padding: '0.15rem 0.5rem',
                borderRadius: '4px',
                fontSize: '0.75rem',
                fontWeight: 600,
                textTransform: 'capitalize',
              }}
            >
              {payslip.paymentStatus}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={handlePrint}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '0.4rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              <Printer size={15} /> Print Voucher
            </button>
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
        </div>

        {/* Printable Body Content */}
        <div style={{ overflowY: 'auto', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Institutional Branding Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0891b2', paddingBottom: '1.25rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Building size={22} style={{ color: '#0891b2' }} />
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  HOLY CROSS HOSPITAL & RESEARCH INSTITUTE
                </h2>
              </div>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                Department of Human Resources & Institutional Finance • Official Salary Voucher
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 600 }}>Period</div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: '#0891b2' }}>{payslip.periodName || payslip.payroll?.period || 'Monthly'}</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                Generated: {payslip.generatedAt ? new Date(payslip.generatedAt).toLocaleDateString() : new Date().toLocaleDateString()}
              </div>
            </div>
          </div>

          {/* Employee & Bank Summary Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1.3fr 1fr',
              gap: '1.25rem',
              background: '#f8fafc',
              borderRadius: '10px',
              padding: '1.25rem',
              border: '1px solid #e2e8f0',
              fontSize: '0.85rem',
            }}
          >
            <div>
              <div style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase' }}>Employee Profile</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginTop: '0.2rem' }}>{employeeName}</div>
              <div style={{ color: '#334155', marginTop: '0.2rem' }}>
                ID: <strong>{employee.employeeId || 'STAFF'}</strong> • {payslip.designation || employee.designation || 'Specialist'}
              </div>
              <div style={{ color: '#64748b', marginTop: '0.2rem' }}>Department: {payslip.department}</div>
            </div>

            <div>
              <div style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase' }}>Disbursement Details</div>
              <div style={{ color: '#0f172a', fontWeight: 600, marginTop: '0.2rem' }}>
                Bank: {bank.bankName || 'Direct Institutional Account'}
              </div>
              <div style={{ color: '#334155', marginTop: '0.2rem' }}>
                Account: <strong>{bank.accountNumber || '••••••••'}</strong>
              </div>
              <div style={{ color: '#64748b', marginTop: '0.2rem' }}>
                Mode: <span style={{ textTransform: 'capitalize' }}>{bank.paymentPreference?.replace('_', ' ') || 'Bank Transfer'}</span>
              </div>
            </div>
          </div>

          {/* Attendance & Service Snapshot */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem', background: '#ffffff' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
              Attendance & Shift Service Record
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.75rem', fontSize: '0.8rem' }}>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Working Days</span>
                <strong style={{ color: '#0f172a' }}>{attendance.workingDays || 0} days</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Present Days</span>
                <strong style={{ color: '#16a34a' }}>{attendance.presentDays || 0} days</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Paid Leaves</span>
                <strong style={{ color: '#0284c7' }}>{attendance.paidLeaveDays || 0} days</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Unpaid Leaves</span>
                <strong style={{ color: attendance.unpaidLeaveDays > 0 ? '#ef4444' : '#64748b' }}>
                  {attendance.unpaidLeaveDays || 0} days
                </strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Weekly Offs</span>
                <strong style={{ color: '#334155' }}>{attendance.weeklyOffDays || 0} days</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Overtime Hours</span>
                <strong style={{ color: '#0891b2' }}>{attendance.overtimeHours || 0} hrs</strong>
              </div>
            </div>
          </div>

          {/* Two-Column Financial Breakdown: Earnings vs Deductions */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
            {/* Left: Earnings */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
              <div style={{ background: '#f0fdf4', padding: '0.65rem 1rem', borderBottom: '1px solid #bbf7d0', fontWeight: 700, fontSize: '0.85rem', color: '#166534' }}>
                Earnings (+)
              </div>
              <div style={{ padding: '0.85rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.825rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#334155' }}>Basic Salary</span>
                  <span style={{ fontWeight: 600, color: '#0f172a' }}>${baseSalary.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                {allowances.map((al, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', color: '#15803d' }}>
                    <span>{al.name}</span>
                    <span style={{ fontWeight: 600 }}>+${Number(al.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                ))}
                {overtimePay > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0284c7' }}>
                    <span>Overtime Compensation</span>
                    <span style={{ fontWeight: 600 }}>+${overtimePay.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem', marginTop: '0.25rem', display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#0f172a' }}>
                  <span>Total Gross Earnings</span>
                  <span>${grossSalary.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>

            {/* Right: Deductions */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
              <div style={{ background: '#fef2f2', padding: '0.65rem 1rem', borderBottom: '1px solid #fecdd3', fontWeight: 700, fontSize: '0.85rem', color: '#991b1b' }}>
                Deductions (-)
              </div>
              <div style={{ padding: '0.85rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.825rem' }}>
                {deductions.map((de, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626' }}>
                    <span>{de.name}</span>
                    <span style={{ fontWeight: 600 }}>-${Number(de.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                ))}
                {unpaidLeaveDeduction > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626' }}>
                    <span>Unpaid Absence Proration</span>
                    <span style={{ fontWeight: 600 }}>-${unpaidLeaveDeduction.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem', marginTop: '0.25rem', display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#0f172a' }}>
                  <span>Total Deductions</span>
                  <span style={{ color: '#dc2626' }}>-${totalDeductions.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Employer Contributions Note (Part of CTC, excluded from Net Pay) */}
          {payslip.totalEmployerContributions > 0 && (
            <div style={{ background: '#f8fafc', borderRadius: '8px', padding: '0.75rem 1rem', border: '1px solid #e2e8f0', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
              <span>Employer Institutional Benefits (CTC non-deductible):</span>
              <strong style={{ color: '#0f172a' }}>${Number(payslip.totalEmployerContributions || 0).toLocaleString()}</strong>
            </div>
          )}

          {/* Net Take-Home Pay Highlight Card */}
          <div
            style={{
              background: '#0f172a',
              color: '#ffffff',
              borderRadius: '10px',
              padding: '1.25rem 1.5rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <span style={{ fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Net Salary Take-Home Payout
              </span>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Disbursed to verified institutional salary account
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#38bdf8' }}>
                ${netSalary.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div style={{ fontSize: '0.78rem', color: isPaid ? '#4ade80' : isPartiallyPaid ? '#fbbf24' : '#94a3b8', marginTop: '0.2rem' }}>
                Paid: ${amountPaid.toLocaleString()} • Remaining: ${remainingAmount.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Audit Reference & Signatures Footer */}
          <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: '0.75rem', color: '#64748b' }}>
            <div>
              <div>Transaction Reference: <strong>{payslip.paymentReference || 'PENDING DISBURSEMENT'}</strong></div>
              <div>Disbursement Date: {payslip.paymentDate ? new Date(payslip.paymentDate).toLocaleDateString() : 'Pending'}</div>
              <div style={{ marginTop: '0.2rem', color: '#94a3b8' }}>
                System Generated Digital Record • Hospital Financial Audit Trail Validated
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ width: '150px', borderBottom: '1px solid #94a3b8', marginBottom: '0.35rem' }}></div>
              <div>Authorized Finance Officer</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

