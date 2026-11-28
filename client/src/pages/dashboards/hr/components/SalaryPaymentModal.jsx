/**
 * SalaryPaymentModal Component
 * 
 * Records salary disbursements for employee payslips:
 * - Supports full or partial disbursements
 * - Mandatory payment reference / UTR / cheque number for auditing
 * - Updates payslip status to paid / partially_paid
 * - Synchronizes overall payroll run totals
 */

import { useState, useEffect } from 'react';
import {
  X,
  CreditCard,
  DollarSign,
  Calendar,
  AlertCircle,
  CheckCircle2,
  FileText,
  Building,
  User,
  ShieldCheck,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function SalaryPaymentModal({
  isOpen,
  onClose,
  payslip = null,
  onPaymentRecorded,
}) {
  const [amount, setAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().substring(0, 10));
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen || !payslip) return;

    // Remaining balance
    const rem = payslip.remainingAmount !== undefined
      ? payslip.remainingAmount
      : (payslip.netSalary || 0) - (payslip.amountPaid || 0);

    setAmount(Math.max(0, rem));
    setPaymentMethod('bank_transfer');
    setPaymentReference('');
    setPaymentDate(new Date().toISOString().substring(0, 10));
    setRemarks('');
    setErrorMsg('');
  }, [isOpen, payslip]);

  if (!isOpen || !payslip) return null;

  const netSalary = Number(payslip.netSalary || 0);
  const amountPaid = Number(payslip.amountPaid || 0);
  const remainingAmount = payslip.remainingAmount !== undefined ? Number(payslip.remainingAmount) : Math.max(0, netSalary - amountPaid);
  const employeeName = payslip.employee ? `${payslip.employee.firstName} ${payslip.employee.lastName}`.trim() : 'Staff Member';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const payAmount = Number(amount);
    if (isNaN(payAmount) || payAmount <= 0) {
      setErrorMsg('Payment amount must be greater than zero.');
      return;
    }

    if (payAmount > remainingAmount + 0.01) {
      setErrorMsg(`Payment amount ($${payAmount}) cannot exceed remaining balance of $${remainingAmount}.`);
      return;
    }

    if (!paymentReference.trim()) {
      setErrorMsg('Transaction reference, UTR, or cheque number is strictly required for financial auditing.');
      return;
    }

    setSaving(true);
    try {
      await hrService.recordSalaryPayment(payslip._id, {
        amount: payAmount,
        paymentMethod,
        paymentReference: paymentReference.trim(),
        paymentDate,
        remarks: remarks.trim(),
      });

      if (onPaymentRecorded) onPaymentRecorded();
      onClose();
    } catch (err) {
      console.error('Failed to record payment:', err);
      setErrorMsg(err?.response?.data?.message || 'Failed to record salary payment.');
    } finally {
      setSaving(false);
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
          maxWidth: '560px',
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
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                Disburse Employee Salary
              </h3>
            </div>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.825rem', color: '#64748b' }}>
              Voucher: {payslip.payslipId} • {payslip.periodName}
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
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

          {/* Employee & Payout Summary Card */}
          <div
            style={{
              background: '#f8fafc',
              borderRadius: '10px',
              padding: '1rem',
              border: '1px solid #e2e8f0',
              display: 'grid',
              gridTemplateColumns: '1.2fr 1fr',
              gap: '0.75rem',
              fontSize: '0.85rem',
            }}
          >
            <div>
              <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Employee / Beneficiary</span>
              <strong style={{ display: 'block', color: '#0f172a', fontSize: '0.95rem' }}>{employeeName}</strong>
              <span style={{ color: '#64748b', fontSize: '0.78rem' }}>{payslip.department}</span>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Disbursement Status</span>
              <div style={{ marginTop: '0.2rem' }}>
                <span
                  style={{
                    background: payslip.paymentStatus === 'paid' ? '#dcfce7' : '#fef3c7',
                    color: payslip.paymentStatus === 'paid' ? '#15803d' : '#b45309',
                    padding: '0.2rem 0.55rem',
                    borderRadius: '4px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    textTransform: 'capitalize',
                  }}
                >
                  {payslip.paymentStatus}
                </span>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem' }}>
              <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Total Net Due</span>
              <strong style={{ display: 'block', color: '#0f172a' }}>${netSalary.toLocaleString()}</strong>
            </div>
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem' }}>
              <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Remaining Balance</span>
              <strong style={{ display: 'block', color: remainingAmount > 0 ? '#0891b2' : '#16a34a', fontSize: '1.05rem' }}>
                ${remainingAmount.toLocaleString()}
              </strong>
            </div>
          </div>

          {/* Inputs */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Payment Amount ($) *
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                max={remainingAmount}
                required
                value={amount}
                onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Payment Method *
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
              >
                <option value="bank_transfer">Direct Bank Transfer / Wire</option>
                <option value="direct_deposit">Direct Deposit (ACH)</option>
                <option value="cheque">Institutional Cheque</option>
                <option value="cash">Hospital Cash Voucher</option>
                <option value="neft">NEFT / RTGS</option>
                <option value="upi">UPI / Instant Pay</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Reference / UTR / Cheque No. *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. UTR-982341209 / CHQ-00129"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Disbursement Date *
              </label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Disbursement Notes / Audit Remarks
            </label>
            <input
              type="text"
              placeholder="e.g. Cleared via Institutional Payroll Account"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
            />
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', paddingTop: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.6rem 1.25rem',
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
              disabled={saving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.6rem 1.4rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: saving ? 'not-allowed' : 'pointer',
                boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
              }}
            >
              {saving ? 'Recording Payment...' : 'Confirm & Disburse'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

