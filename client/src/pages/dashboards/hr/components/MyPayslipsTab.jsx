/**
 * Reusable Employee "My Payslips" Tab
 *
 * Allows Doctors and eligible hospital staff to:
 * - View their own monthly payslips (strictly scoped by authenticated user)
 * - Filter by month and year
 * - Inspect salary breakdown, allowances, deductions, net salary, and attendance/leave adjustments
 * - Open full payslip voucher & download/print PDF via PayslipModal
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Receipt,
  Calendar,
  RefreshCw,
  AlertCircle,
  Eye,
  Printer,
  CheckCircle2,
  Clock,
  DollarSign,
} from 'lucide-react';
import { useAuth } from '../../../../context/useAuth';
import { hrService } from '../../../../services/hr.service';
import { unwrapData } from '../../../../utils/apiResponse';
import PayslipModal from './PayslipModal';

const MONTH_OPTIONS = [
  { value: '', label: 'All Months' },
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export default function MyPayslipsTab() {
  const { user } = useAuth();
  const roleName = (user?.roleName || user?.role?.name || user?.role || '').toString().toUpperCase();
  const isPatient = roleName === 'PATIENT';

  const currentYear = new Date().getFullYear();
  const [month, setMonth] = useState('');
  const [year, setYear] = useState(String(currentYear));
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const loadMyPayslips = useCallback(async () => {
    if (isPatient) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (year) params.year = year;
      if (month && year) params.month = month;
      const res = await hrService.getMyPayslips(params);
      const data = unwrapData(res, {});
      setPayslips(Array.isArray(data?.payslips) ? data.payslips : []);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to load your payslips.');
    } finally {
      setLoading(false);
    }
  }, [isPatient, month, year]);

  useEffect(() => {
    loadMyPayslips();
  }, [loadMyPayslips]);

  if (isPatient) {
    return (
      <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '1.25rem', color: '#b91c1c' }}>
        Payslips are only available for hospital staff and doctors.
      </div>
    );
  }

  const totalNetEarned = payslips.reduce((sum, p) => sum + Number(p.netSalary || 0), 0);
  const paidCount = payslips.filter((p) => p.paymentStatus === 'paid').length;
  const latestPayslip = payslips[0] || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* Header & Filters */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem 1.5rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Receipt size={20} style={{ color: '#0891b2' }} />
              <span>My Payslips</span>
            </h2>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              View your monthly salary breakdown, allowances, deductions, payment status, and download PDF vouchers.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              aria-label="Filter by month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              style={{ padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem', background: '#ffffff' }}
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value || 'all'} value={m.value}>{m.label}</option>
              ))}
            </select>

            <select
              aria-label="Filter by year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              style={{ padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem', background: '#ffffff' }}
            >
              <option value="">All Years</option>
              {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={loadMyPayslips}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                fontSize: '0.84rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div
          style={{
            marginTop: '1rem',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>TOTAL PAYSLIPS</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0f172a', marginTop: '0.25rem' }}>{payslips.length}</div>
          </div>
          <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>PAID VOUCHERS</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#15803d', marginTop: '0.25rem' }}>{paidCount}</div>
          </div>
          <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>CUMULATIVE NET PAY</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0891b2', marginTop: '0.25rem' }}>
              ${totalNetEarned.toLocaleString()}
            </div>
          </div>
          <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>LATEST PERIOD</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', marginTop: '0.35rem' }}>
              {latestPayslip?.periodName || latestPayslip?.period || '—'}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', color: '#b91c1c', fontSize: '0.85rem' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Payslips Table */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        {loading ? (
          <div style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
            Loading your payslips...
          </div>
        ) : payslips.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.65rem 0.5rem' }}>Payslip ID</th>
                  <th style={{ padding: '0.65rem 0.5rem' }}>Period</th>
                  <th style={{ padding: '0.65rem 0.5rem' }}>Basic</th>
                  <th style={{ padding: '0.65rem 0.5rem' }}>Gross</th>
                  <th style={{ padding: '0.65rem 0.5rem' }}>Deductions</th>
                  <th style={{ padding: '0.65rem 0.5rem' }}>Net Salary</th>
                  <th style={{ padding: '0.65rem 0.5rem' }}>Status</th>
                  <th style={{ padding: '0.65rem 0.5rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {payslips.map((p) => {
                  const totalDed = Number(p.grossSalary || 0) - Number(p.netSalary || 0);
                  const isPaid = p.paymentStatus === 'paid';
                  return (
                    <tr key={p._id || p.payslipId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: 700, color: '#0f172a' }}>{p.payslipId}</td>
                      <td style={{ padding: '0.75rem 0.5rem', color: '#334155' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Calendar size={13} color="#64748b" />
                          {p.periodName || p.period}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>${Number(p.baseSalary || 0).toLocaleString()}</td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>${Number(p.grossSalary || 0).toLocaleString()}</td>
                      <td style={{ padding: '0.75rem 0.5rem', color: '#dc2626' }}>
                        -${Math.max(0, totalDed).toLocaleString()}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: 700, color: '#0891b2' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                          <DollarSign size={13} />
                          {Number(p.netSalary || 0).toLocaleString()}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            padding: '0.2rem 0.6rem',
                            borderRadius: '9999px',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            background: isPaid ? '#dcfce7' : '#fef3c7',
                            color: isPaid ? '#15803d' : '#b45309',
                          }}
                        >
                          {isPaid ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                          {isPaid ? 'Paid' : (p.paymentStatus || 'Pending').replace('_', ' ')}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPayslip(p);
                            setIsModalOpen(true);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.35rem 0.7rem',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          <Eye size={13} />
                          <span>View / PDF</span>
                          <Printer size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
            <Receipt size={34} style={{ margin: '0 auto 0.6rem auto', color: '#cbd5e1' }} />
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', fontWeight: 600 }}>No Payslips Found</p>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem' }}>
              No payslips have been generated for the selected month and year.
            </p>
          </div>
        )}
      </div>

      <PayslipModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        payslip={selectedPayslip}
      />
    </div>
  );
}
