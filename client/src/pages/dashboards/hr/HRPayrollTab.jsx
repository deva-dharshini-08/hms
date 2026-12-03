/**
 * Human Resources – Payroll & Compensation Management
 * 
 * Complete, production-grade end-to-end payroll management module:
 * - 7 Sub-views: Dashboard, Salary Structures, Payroll Runs, Payslips, Salary Payments, Reports, Settings
 * - 8 Authoritative KPI summary cards
 * - Real-time calculations with attendance & approved leave integration
 * - Anti-self-approval rule enforcement (Separation of Duties)
 * - Bank account number masking & strict role-based access control
 */

import { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  DollarSign,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  Eye,
  ShieldAlert,
  FileText,
  ChevronRight,
  TrendingUp,
  Plus,
  Users,
  Receipt,
  History,
  Edit3,
} from 'lucide-react';
import { hrService } from '../../../services/hr.service';
import { unwrapData, triggerBlobDownload } from '../../../utils/apiResponse';
import SalaryStructureModal from './components/SalaryStructureModal';
import PayrollProcessModal from './components/PayrollProcessModal';
import SalaryPaymentModal from './components/SalaryPaymentModal';
import PayslipModal from './components/PayslipModal';
import PayrollDetailsModal from './components/PayrollDetailsModal';
import SalaryRevisionsModal from './components/SalaryRevisionsModal';

export default function HRPayrollTab({ user }) {
  // Primary subtab navigation: 'dashboard' | 'structures' | 'processing' | 'payslips' | 'payments' | 'reports' | 'settings'
  const [subtab, setSubtab] = useState('dashboard');

  // Authoritative Data States
  const [summary, setSummary] = useState(null);
  const [payrollRuns, setPayrollRuns] = useState([]);
  const [salaryStructures, setSalaryStructures] = useState([]);
  const [payslips, setPayslips] = useState([]);
  const [reportsData, setReportsData] = useState(null);
  const [settingsData, setSettingsData] = useState(null);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [periodFilter, setPeriodFilter] = useState('');
  const [dashMonth, setDashMonth] = useState('');
  const [dashYear, setDashYear] = useState(String(new Date().getFullYear()));
  const [dashDesignation, setDashDesignation] = useState('all');
  const [dashRole, setDashRole] = useState('all');

  // UI States
  const [loading, setLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');

  // Modals
  const [isStructureModalOpen, setIsStructureModalOpen] = useState(false);
  const [selectedStructure, setSelectedStructure] = useState(null);
  const [isProcessModalOpen, setIsProcessModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedPayslipForPayment, setSelectedPayslipForPayment] = useState(null);
  const [isPayslipModalOpen, setIsPayslipModalOpen] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [isPayrollDetailsOpen, setIsPayrollDetailsOpen] = useState(false);
  const [selectedPayrollId, setSelectedPayrollId] = useState(null);
  const [isRevisionsModalOpen, setIsRevisionsModalOpen] = useState(false);
  const [revisionsStructureId, setRevisionsStructureId] = useState(null);

  // Fetch Data according to subtab
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      if (subtab === 'dashboard') {
        const sumParams = {};
        if (dashYear) sumParams.year = dashYear;
        if (dashMonth && dashYear) sumParams.month = dashMonth;
        if (deptFilter !== 'All') sumParams.department = deptFilter;
        if (dashDesignation !== 'all') sumParams.designation = dashDesignation;
        if (dashRole !== 'all') sumParams.role = dashRole;
        if (statusFilter !== 'All') sumParams.status = statusFilter.toLowerCase();

        const [sumRes, runsRes] = await Promise.all([
          hrService.getPayrollSummary(sumParams),
          hrService.getPayrollRuns({ limit: 5, ...(sumParams.status ? { status: sumParams.status } : {}) }),
        ]);
        setSummary(unwrapData(sumRes, null));
        const runs = unwrapData(runsRes, []);
        setPayrollRuns(Array.isArray(runs) ? runs : (runs?.payrolls || runs?.runs || []));
      } else if (subtab === 'structures') {
        const params = { limit: 100 };
        if (deptFilter !== 'All') params.department = deptFilter;
        if (statusFilter !== 'All') params.isActive = statusFilter === 'Active';
        if (searchTerm) params.search = searchTerm;
        const res = await hrService.getSalaryStructures(params);
        const sData = unwrapData(res, {});
        setSalaryStructures(Array.isArray(sData) ? sData : (sData?.structures || []));
      } else if (subtab === 'processing') {
        const params = { limit: 100 };
        if (deptFilter !== 'All') params.department = deptFilter;
        if (periodFilter) params.period = periodFilter;
        const res = await hrService.getPayrollRuns(params);
        const runs = unwrapData(res, []);
        setPayrollRuns(Array.isArray(runs) ? runs : (runs?.payrolls || runs?.runs || []));
      } else if (subtab === 'payslips') {
        const params = { limit: 100 };
        if (deptFilter !== 'All') params.department = deptFilter;
        if (periodFilter) params.period = periodFilter;
        if (statusFilter !== 'All') params.paymentStatus = statusFilter.toLowerCase();
        if (searchTerm) params.search = searchTerm;
        const res = await hrService.getPayslips(params);
        const pData = unwrapData(res, {});
        setPayslips(Array.isArray(pData) ? pData : (pData?.payslips || []));
      } else if (subtab === 'payments') {
        const params = { limit: 100 };
        if (deptFilter !== 'All') params.department = deptFilter;
        if (statusFilter !== 'All') params.paymentStatus = statusFilter.toLowerCase();
        const res = await hrService.getPayslips(params);
        const pData = unwrapData(res, {});
        setPayslips(Array.isArray(pData) ? pData : (pData?.payslips || []));
      } else if (subtab === 'reports') {
        const res = await hrService.getPayrollReports();
        setReportsData(unwrapData(res, null));
      } else if (subtab === 'settings') {
        const res = await hrService.getPayrollSettings();
        setSettingsData(unwrapData(res, {}));
      }
      setIsAuthorized(true);
    } catch (err) {
      if (err?.response?.status === 403) {
        setIsAuthorized(false);
      } else {
        console.error('Payroll fetch error:', err);
      }
    } finally {
      setLoading(false);
    }
  }, [subtab, deptFilter, statusFilter, periodFilter, searchTerm, dashMonth, dashYear, dashDesignation, dashRole]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Toggle Salary Structure Status
  const handleToggleStructure = async (structureId) => {
    try {
      await hrService.toggleSalaryStructure(structureId);
      fetchData();
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to toggle status.');
    }
  };

  // CSV Export
  const _handleExportCSV = async () => {
    try {
      const res = await hrService.exportPayrollCSV();
      triggerBlobDownload(
        res,
        `Hospital_Payroll_Report_${new Date().toISOString().substring(0, 10)}.csv`,
        'text/csv;charset=utf-8;'
      );
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to export CSV.');
    }
  };

  // Settings Save
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSettingsSaving(true);
    setSettingsMessage('');
    try {
      await hrService.updatePayrollSettings(settingsData);
      setSettingsMessage('Payroll settings successfully updated.');
      setTimeout(() => setSettingsMessage(''), 4000);
    } catch (err) {
      setSettingsMessage(err?.response?.data?.message || 'Failed to update settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  if (!isAuthorized) {
    return (
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '4rem 2rem',
          textAlign: 'center',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <ShieldAlert size={48} style={{ color: '#ef4444', margin: '0 auto 1rem auto' }} />
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.5rem 0' }}>
          Access Restricted: Confidential Payroll & Compensation
        </h2>
        <p style={{ margin: 0, fontSize: '0.9rem', color: '#64748b', maxWidth: '500px', marginInline: 'auto' }}>
          You do not have administrative or financial clearance to access institutional salary packages, compensation formulas, or payroll runs. Please contact the Hospital Administrator.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* Top Header Card */}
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CreditCard size={22} style={{ color: '#0891b2' }} />
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Human Resources – Payroll & Compensation
              </h2>
            </div>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Institutional salary structures, automated attendance adjustments, approval governance, and disbursements.
            </p>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button
              onClick={() => setIsProcessModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 0.95rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
              }}
            >
              <CreditCard size={15} />
              <span>Process Payroll</span>
            </button>

            <button
              onClick={() => {
                setSelectedStructure(null);
                setIsStructureModalOpen(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#0f172a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 0.95rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Plus size={15} />
              <span>New Salary Package</span>
            </button>

            </div>
        </div>

        {/* 7 Subtab Navigation Pills */}
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.25rem', borderTop: '1px solid #f1f5f9', paddingTop: '1rem', overflowX: 'auto' }}>
          {[
            { id: 'dashboard', label: 'Payroll Dashboard' },
            { id: 'structures', label: 'Salary Structures' },
            { id: 'processing', label: 'Payroll Runs' },
            { id: 'payslips', label: 'Generated Payslips' },
            { id: 'payments', label: 'Salary Payments' },
            { id: 'reports', label: 'Compensation Reports' },
            { id: 'settings', label: 'Payroll Settings' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSubtab(tab.id)}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '6px',
                border: 'none',
                background: subtab === tab.id ? '#0891b2' : '#f1f5f9',
                color: subtab === tab.id ? '#ffffff' : '#475569',
                fontWeight: 600,
                fontSize: '0.825rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Area */}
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
          <div style={{ textAlign: 'center', padding: '3.5rem', color: '#64748b' }}>
            <RefreshCw className="animate-spin" size={26} style={{ margin: '0 auto 0.5rem auto', color: '#0891b2' }} />
            <p style={{ margin: 0, fontSize: '0.9rem' }}>Loading payroll records & figures...</p>
          </div>
        ) : subtab === 'dashboard' ? (
          /* ========================================================================= */
          /* 1. PAYROLL DASHBOARD VIEW (8 Authoritative KPI Cards + Charts & Recent)  */
          /* ========================================================================= */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Dashboard Filters */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center', background: '#f8fafc', padding: '0.8rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
              <select aria-label="Payroll Month" value={dashMonth} onChange={(e) => setDashMonth(e.target.value)} style={{ padding: '0.4rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', background: '#ffffff' }}>
                <option value="">All Months</option>
                {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m, idx) => (
                  <option key={m} value={String(idx + 1)}>{m}</option>
                ))}
              </select>
              <select aria-label="Payroll Year" value={dashYear} onChange={(e) => setDashYear(e.target.value)} style={{ padding: '0.4rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', background: '#ffffff' }}>
                <option value="">All Years</option>
                {[2026, 2025, 2024].map((y) => <option key={y} value={String(y)}>{y}</option>)}
              </select>
              <select aria-label="Department" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} style={{ padding: '0.4rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', background: '#ffffff' }}>
                <option value="All">All Departments</option>
                {['General Medicine','Cardiology','Dermatology','Nursing','Laboratory','Pharmacy','Radiology','HR','Administration'].map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select aria-label="Employee Role" value={dashRole} onChange={(e) => setDashRole(e.target.value)} style={{ padding: '0.4rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', background: '#ffffff' }}>
                <option value="all">All Roles</option>
                {['DOCTOR','NURSE','RECEPTIONIST','LAB_TECHNICIAN','PHARMACIST','RADIOLOGIST','HR_STAFF'].map((r) => (
                  <option key={r} value={r}>{r.replace('_', ' ')}</option>
                ))}
              </select>
              <select aria-label="Payroll Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '0.4rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', background: '#ffffff' }}>
                <option value="All">All Statuses</option>
                {['draft','pending_approval','approved','finalized','paid','rejected','cancelled'].map((s) => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Designation"
                placeholder="Designation..."
                value={dashDesignation === 'all' ? '' : dashDesignation}
                onChange={(e) => setDashDesignation(e.target.value || 'all')}
                style={{ padding: '0.4rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', background: '#ffffff', minWidth: '140px' }}
              />
              <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                Paid: <strong style={{ color: '#15803d' }}>{summary?.paidEmployees ?? 0}</strong> • Unpaid: <strong style={{ color: '#b45309' }}>{summary?.unpaidEmployees ?? 0}</strong>
              </span>
            </div>

            {/* 8 Mandatory KPI Summary Cards */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: '1rem',
              }}
            >
              {/* KPI 1 */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Total Employees</span>
                  <Users size={16} style={{ color: '#0891b2' }} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', marginTop: '0.4rem' }}>
                  {summary?.totalEmployees || 0}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Total registered hospital staff</div>
              </div>

              {/* KPI 2 */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Eligible Employees</span>
                  <CheckCircle2 size={16} style={{ color: '#16a34a' }} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#16a34a', marginTop: '0.4rem' }}>
                  {summary?.eligibleEmployees || 0}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>With active salary structure</div>
              </div>

              {/* KPI 3 */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Total Gross Payroll</span>
                  <DollarSign size={16} style={{ color: '#0891b2' }} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', marginTop: '0.4rem' }}>
                  ${Number(summary?.totalGross || 0).toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Aggregate basic + allowances</div>
              </div>

              {/* KPI 4 */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Total Deductions</span>
                  <TrendingUp size={16} style={{ color: '#ef4444' }} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#ef4444', marginTop: '0.4rem' }}>
                  -${Number(summary?.totalDeductions || 0).toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>TDS, PF, & attendance proration</div>
              </div>

              {/* KPI 5 */}
              <div style={{ background: '#0f172a', color: '#ffffff', padding: '1.1rem', borderRadius: '10px', border: '1px solid #0f172a' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase' }}>Total Net Payroll</span>
                  <Receipt size={16} style={{ color: '#38bdf8' }} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#38bdf8', marginTop: '0.4rem' }}>
                  ${Number(summary?.totalNet || 0).toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.2rem' }}>Institutional net take-home due</div>
              </div>

              {/* KPI 6 */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Pending Approvals</span>
                  <Clock size={16} style={{ color: '#f59e0b' }} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#f59e0b', marginTop: '0.4rem' }}>
                  {summary?.pendingApprovalRuns || 0}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Awaiting management review</div>
              </div>

              {/* KPI 7 */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Finalized Runs</span>
                  <CheckCircle2 size={16} style={{ color: '#0284c7' }} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0284c7', marginTop: '0.4rem' }}>
                  {summary?.processedRuns || 0}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Approved and locked runs</div>
              </div>

              {/* KPI 8 */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Payments Pending</span>
                  <CreditCard size={16} style={{ color: '#8b5cf6' }} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#8b5cf6', marginTop: '0.4rem' }}>
                  {summary?.salaryPaymentsPending || 0}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Vouchers awaiting disbursement</div>
              </div>
            </div>

            {/* Visual Gauges: Gross vs Net and Paid vs Remaining */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
              {/* Disbursement Status Breakdown */}
              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
                <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                  Disbursement Completion & Balance
                </h4>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.85rem' }}>
                  <span style={{ color: '#16a34a', fontWeight: 600 }}>Total Paid: ${Number(summary?.totalPaid || 0).toLocaleString()}</span>
                  <span style={{ color: '#b45309', fontWeight: 600 }}>Remaining: ${Number(summary?.totalRemaining || 0).toLocaleString()}</span>
                </div>
                {/* Progress Bar */}
                {(() => {
                  const net = Number(summary?.totalNet || 0);
                  const paid = Number(summary?.totalPaid || 0);
                  const pct = net > 0 ? Math.min(100, Math.round((paid / net) * 100)) : 0;
                  return (
                    <div>
                      <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '6px', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: '#10b981', transition: 'width 0.4s ease' }}></div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.75rem', color: '#64748b' }}>
                        <span>Progress: {pct}% Disbursed</span>
                        <span>Total Obligation: ${net.toLocaleString()}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Run Status Breakdown */}
              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
                <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                  Payroll Run Status Distribution
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: '0.75rem', textAlign: 'center' }}>
                  {summary?.statusBreakdown && Object.entries(summary.statusBreakdown).map(([st, cnt]) => (
                    <div key={st} style={{ background: '#ffffff', padding: '0.65rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0891b2' }}>{cnt}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'capitalize', marginTop: '0.15rem' }}>{st.replace('_', ' ')}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Recent Payroll Runs Table */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                  Recent Institutional Payroll Runs
                </h4>
                <button
                  onClick={() => setSubtab('processing')}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#0891b2',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.2rem',
                  }}
                >
                  View All Runs <ChevronRight size={14} />
                </button>
              </div>

              {payrollRuns.length > 0 ? (
                <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                        <th style={{ padding: '0.65rem 0.8rem' }}>Run ID</th>
                        <th style={{ padding: '0.65rem 0.8rem' }}>Period</th>
                        <th style={{ padding: '0.65rem 0.8rem' }}>Staff</th>
                        <th style={{ padding: '0.65rem 0.8rem' }}>Gross Pay</th>
                        <th style={{ padding: '0.65rem 0.8rem' }}>Deductions</th>
                        <th style={{ padding: '0.65rem 0.8rem' }}>Net Payout</th>
                        <th style={{ padding: '0.65rem 0.8rem' }}>Status</th>
                        <th style={{ padding: '0.65rem 0.8rem', textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payrollRuns.map((r) => (
                        <tr key={r._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.7rem 0.8rem', fontWeight: 600, color: '#0891b2' }}>{r.payrollId}</td>
                          <td style={{ padding: '0.7rem 0.8rem', fontWeight: 600, color: '#0f172a' }}>{r.periodName || r.period}</td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#64748b' }}>{r.totalEmployees} staff</td>
                          <td style={{ padding: '0.7rem 0.8rem' }}>${Number(r.totalGross || 0).toLocaleString()}</td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#dc2626' }}>-${Number(r.totalDeductions || 0).toLocaleString()}</td>
                          <td style={{ padding: '0.7rem 0.8rem', fontWeight: 700, color: '#0891b2' }}>
                            ${Number(r.totalNet || 0).toLocaleString()}
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem' }}>
                            <span
                              style={{
                                background: ['paid', 'processed'].includes(r.status)
                                  ? '#dcfce7'
                                  : r.status === 'approved'
                                  ? '#e0f2fe'
                                  : r.status === 'pending_approval'
                                  ? '#fffbeb'
                                  : '#f1f5f9',
                                color: ['paid', 'processed'].includes(r.status)
                                  ? '#15803d'
                                  : r.status === 'approved'
                                  ? '#0369a1'
                                  : r.status === 'pending_approval'
                                  ? '#b45309'
                                  : '#475569',
                                padding: '0.2rem 0.5rem',
                                borderRadius: '4px',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                textTransform: 'capitalize',
                              }}
                            >
                              {r.status?.replace('_', ' ')}
                            </span>
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem', textAlign: 'right' }}>
                            <button
                              onClick={() => {
                                setSelectedPayrollId(r._id);
                                setIsPayrollDetailsOpen(true);
                              }}
                              style={{
                                background: 'transparent',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '0.25rem 0.55rem',
                                fontSize: '0.75rem',
                                color: '#0891b2',
                                cursor: 'pointer',
                              }}
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '2rem', background: '#f8fafc', borderRadius: '8px' }}>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No recent payroll runs recorded.</p>
                </div>
              )}
            </div>
          </div>
        ) : subtab === 'structures' ? (
          /* ========================================================================= */
          /* 2. SALARY STRUCTURES VIEW                                                 */
          /* ========================================================================= */
          <div>
            {/* Filter Controls Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', flex: 1 }}>
                <div style={{ position: 'relative', minWidth: '220px', flex: 1 }}>
                  <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder="Search by staff name or designation..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem 0.5rem 2.25rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="All">All Departments</option>
                  <option value="General Medicine">General Medicine</option>
                  <option value="Emergency Medicine">Emergency Medicine</option>
                  <option value="Nursing Services">Nursing Services</option>
                  <option value="General Surgery">General Surgery</option>
                  <option value="Pediatrics">Pediatrics</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="All">All Statuses</option>
                  <option value="Active">Active Only</option>
                  <option value="Inactive">Inactive Only</option>
                </select>
              </div>

              <button
                onClick={() => {
                  setSelectedStructure(null);
                  setIsStructureModalOpen(true);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: '#0891b2',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.5rem 0.85rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Plus size={15} /> Add Structure
              </button>
            </div>

            {salaryStructures.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Employee</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Department / Role</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Effective Date</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Base Salary</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Allowances</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Deductions</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Net Take-Home</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Employer Cost (CTC)</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Bank Account</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Status</th>
                      <th style={{ padding: '0.65rem 0.8rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salaryStructures.map((s) => (
                      <tr key={s._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.7rem 0.8rem' }}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>
                            {s.employee ? `${s.employee.firstName} ${s.employee.lastName}`.trim() : 'Staff Member'}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{s.employee?.employeeId || s.employee?.email}</div>
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem' }}>
                          <div style={{ color: '#0f172a' }}>{s.department}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{s.designation}</div>
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#64748b' }}>
                          {s.effectiveFrom ? new Date(s.effectiveFrom).toLocaleDateString() : 'N/A'}
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', fontWeight: 600, color: '#0f172a' }}>
                          ${Number(s.baseSalary || 0).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#16a34a' }}>
                          +${Number(s.totalAllowances || 0).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#dc2626' }}>
                          -${Number(s.totalDeductions || 0).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', fontWeight: 700, color: '#0891b2' }}>
                          ${Number(s.netSalary || 0).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#334155' }}>
                          ${Number(s.totalEmployerCost || (s.grossSalary || s.baseSalary)).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem' }}>
                          <div style={{ fontSize: '0.78rem', color: '#334155', fontWeight: 600 }}>
                            {s.bankAccount?.accountNumber ? s.bankAccount.accountNumber : '••••••••'}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            {s.bankAccount?.bankName || 'Direct Account'}
                          </div>
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem' }}>
                          <button
                            type="button"
                            onClick={() => handleToggleStructure(s._id)}
                            style={{
                              background: s.isActive ? '#dcfce7' : '#f1f5f9',
                              color: s.isActive ? '#15803d' : '#64748b',
                              border: 'none',
                              borderRadius: '4px',
                              padding: '0.2rem 0.5rem',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            {s.isActive ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setRevisionsStructureId(s._id);
                                setIsRevisionsModalOpen(true);
                              }}
                              title="View Revision History"
                              style={{
                                background: 'transparent',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                                padding: '0.25rem 0.5rem',
                                fontSize: '0.75rem',
                                color: '#475569',
                                cursor: 'pointer',
                              }}
                            >
                              <History size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStructure(s);
                                setIsStructureModalOpen(true);
                              }}
                              title="Edit Structure"
                              style={{
                                background: 'transparent',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                                padding: '0.25rem 0.5rem',
                                fontSize: '0.75rem',
                                color: '#0891b2',
                                cursor: 'pointer',
                              }}
                            >
                              <Edit3 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '3.5rem', color: '#94a3b8' }}>
                <DollarSign size={40} style={{ margin: '0 auto 0.75rem auto', color: '#cbd5e1' }} />
                <h3 style={{ margin: '0 0 0.25rem 0', color: '#475569', fontSize: '1rem' }}>No salary structures found</h3>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>Click "New Salary Package" to assign compensation structures to employees.</p>
              </div>
            )}
          </div>
        ) : subtab === 'processing' ? (
          /* ========================================================================= */
          /* 3. PAYROLL RUNS (PROCESSING) VIEW                                         */
          /* ========================================================================= */
          <div>
            {/* Filter Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', flex: 1 }}>
                <input
                  type="month"
                  value={periodFilter}
                  onChange={(e) => setPeriodFilter(e.target.value)}
                  style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                />

                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="All">All Departments</option>
                  <option value="General Medicine">General Medicine</option>
                  <option value="Emergency Medicine">Emergency Medicine</option>
                  <option value="Nursing Services">Nursing Services</option>
                  <option value="General Surgery">General Surgery</option>
                </select>
              </div>

              <button
                onClick={() => setIsProcessModalOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: '#0891b2',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.5rem 0.95rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <CreditCard size={15} /> Run Monthly Payroll
              </button>
            </div>

            {payrollRuns.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Payroll ID</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Period</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Scope</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Staff Count</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Gross Total</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Deductions</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Net Payout</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Disbursed</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Status</th>
                      <th style={{ padding: '0.65rem 0.8rem', textAlign: 'right' }}>Workflow</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payrollRuns.map((r) => (
                      <tr key={r._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.7rem 0.8rem', fontWeight: 600, color: '#0891b2' }}>{r.payrollId}</td>
                        <td style={{ padding: '0.7rem 0.8rem', fontWeight: 600, color: '#0f172a' }}>{r.periodName || r.period}</td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#64748b' }}>{r.department}</td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#334155' }}>{r.totalEmployees} employees</td>
                        <td style={{ padding: '0.7rem 0.8rem' }}>${Number(r.totalGross || 0).toLocaleString()}</td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#dc2626' }}>-${Number(r.totalDeductions || 0).toLocaleString()}</td>
                        <td style={{ padding: '0.7rem 0.8rem', fontWeight: 700, color: '#0891b2' }}>
                          ${Number(r.totalNet || 0).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#16a34a' }}>
                          ${Number(r.totalPaid || 0).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem' }}>
                          <span
                            style={{
                              background: ['paid', 'processed'].includes(r.status)
                                ? '#dcfce7'
                                : r.status === 'approved'
                                ? '#e0f2fe'
                                : r.status === 'pending_approval'
                                ? '#fffbeb'
                                : '#f1f5f9',
                              color: ['paid', 'processed'].includes(r.status)
                                ? '#15803d'
                                : r.status === 'approved'
                                ? '#0369a1'
                                : r.status === 'pending_approval'
                                ? '#b45309'
                                : '#475569',
                              padding: '0.2rem 0.5rem',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              textTransform: 'capitalize',
                            }}
                          >
                            {r.status?.replace('_', ' ')}
                          </span>
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPayrollId(r._id);
                              setIsPayrollDetailsOpen(true);
                            }}
                            style={{
                              background: '#0891b2',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '6px',
                              padding: '0.3rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Manage Run
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '3.5rem', color: '#94a3b8' }}>
                <CreditCard size={40} style={{ margin: '0 auto 0.75rem auto', color: '#cbd5e1' }} />
                <h3 style={{ margin: '0 0 0.25rem 0', color: '#475569', fontSize: '1rem' }}>No payroll runs processed</h3>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>Click "Run Monthly Payroll" to execute employee calculations.</p>
              </div>
            )}
          </div>
        ) : subtab === 'payslips' ? (
          /* ========================================================================= */
          /* 4. GENERATED PAYSLIPS VIEW                                                */
          /* ========================================================================= */
          <div>
            {/* Filter Bar */}
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
              <div style={{ position: 'relative', minWidth: '220px', flex: 1 }}>
                <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Search by staff name or voucher ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ width: '100%', padding: '0.5rem 0.75rem 0.5rem 2.25rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>

              <input
                type="month"
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
              />

              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
              >
                <option value="All">All Departments</option>
                <option value="General Medicine">General Medicine</option>
                <option value="Emergency Medicine">Emergency Medicine</option>
                <option value="Nursing Services">Nursing Services</option>
                <option value="General Surgery">General Surgery</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
              >
                <option value="All">All Payment Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Partially_paid">Partially Paid</option>
                <option value="Paid">Paid</option>
              </select>
            </div>

            {payslips.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Voucher ID</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Employee</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Department</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Period</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Gross Earnings</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Deductions</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Net Take-Home</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Paid</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Remaining</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Status</th>
                      <th style={{ padding: '0.65rem 0.8rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payslips.map((p) => {
                      const emp = p.employee || {};
                      const name = emp.firstName ? `${emp.firstName} ${emp.lastName}`.trim() : 'Staff Member';
                      const rem = p.remainingAmount !== undefined ? p.remainingAmount : (p.netSalary || 0) - (p.amountPaid || 0);

                      return (
                        <tr key={p._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.7rem 0.8rem', fontWeight: 600, color: '#0891b2' }}>{p.payslipId}</td>
                          <td style={{ padding: '0.7rem 0.8rem' }}>
                            <div style={{ fontWeight: 600, color: '#0f172a' }}>{name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{emp.employeeId}</div>
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#334155' }}>{p.department}</td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#64748b' }}>{p.periodName}</td>
                          <td style={{ padding: '0.7rem 0.8rem' }}>${Number(p.grossSalary || 0).toLocaleString()}</td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#dc2626' }}>-${Number(p.totalDeductions || 0).toLocaleString()}</td>
                          <td style={{ padding: '0.7rem 0.8rem', fontWeight: 700, color: '#0891b2' }}>
                            ${Number(p.netSalary || 0).toLocaleString()}
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#16a34a' }}>
                            ${Number(p.amountPaid || 0).toLocaleString()}
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem', color: rem > 0 ? '#b45309' : '#16a34a' }}>
                            ${Number(rem || 0).toLocaleString()}
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem' }}>
                            <span
                              style={{
                                background: p.paymentStatus === 'paid' ? '#dcfce7' : p.paymentStatus === 'partially_paid' ? '#fef3c7' : '#f1f5f9',
                                color: p.paymentStatus === 'paid' ? '#15803d' : p.paymentStatus === 'partially_paid' ? '#b45309' : '#475569',
                                padding: '0.2rem 0.5rem',
                                borderRadius: '4px',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                textTransform: 'capitalize',
                              }}
                            >
                              {p.paymentStatus}
                            </span>
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPayslip(p);
                                  setIsPayslipModalOpen(true);
                                }}
                                title="View Printable Voucher"
                                style={{
                                  background: 'transparent',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '6px',
                                  padding: '0.25rem 0.55rem',
                                  fontSize: '0.75rem',
                                  color: '#0891b2',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                }}
                              >
                                <Eye size={13} />
                                <span>Voucher</span>
                              </button>
                              {rem > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPayslipForPayment(p);
                                    setIsPaymentModalOpen(true);
                                  }}
                                  title="Disburse Salary"
                                  style={{
                                    background: '#0891b2',
                                    border: 'none',
                                    borderRadius: '6px',
                                    padding: '0.25rem 0.55rem',
                                    fontSize: '0.75rem',
                                    color: '#ffffff',
                                    cursor: 'pointer',
                                    fontWeight: 600,
                                  }}
                                >
                                  Disburse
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
            ) : (
              <div style={{ textAlign: 'center', padding: '3.5rem', color: '#94a3b8' }}>
                <FileText size={40} style={{ margin: '0 auto 0.75rem auto', color: '#cbd5e1' }} />
                <h3 style={{ margin: '0 0 0.25rem 0', color: '#475569', fontSize: '1rem' }}>No payslips generated</h3>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>Payslips will appear once a monthly payroll run is executed.</p>
              </div>
            )}
          </div>
        ) : subtab === 'payments' ? (
          /* ========================================================================= */
          /* 5. SALARY PAYMENTS & DISBURSEMENTS VIEW                                   */
          /* ========================================================================= */
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="All">All Disbursement Statuses</option>
                  <option value="Pending">Pending Only</option>
                  <option value="Partially_paid">Partially Paid</option>
                  <option value="Paid">Fully Disbursed (Paid)</option>
                </select>

                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="All">All Departments</option>
                  <option value="General Medicine">General Medicine</option>
                  <option value="Emergency Medicine">Emergency Medicine</option>
                  <option value="Nursing Services">Nursing Services</option>
                  <option value="General Surgery">General Surgery</option>
                </select>
              </div>

              <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                Disbursements require transaction references for financial auditing.
              </div>
            </div>

            {payslips.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Voucher</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Beneficiary</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Department</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Period</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Net Payout Due</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Amount Disbursed</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Balance Due</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Last Ref / UTR</th>
                      <th style={{ padding: '0.65rem 0.8rem' }}>Status</th>
                      <th style={{ padding: '0.65rem 0.8rem', textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payslips.map((p) => {
                      const emp = p.employee || {};
                      const name = emp.firstName ? `${emp.firstName} ${emp.lastName}`.trim() : 'Staff Member';
                      const rem = p.remainingAmount !== undefined ? p.remainingAmount : (p.netSalary || 0) - (p.amountPaid || 0);

                      return (
                        <tr key={p._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.7rem 0.8rem', fontWeight: 600, color: '#0891b2' }}>{p.payslipId}</td>
                          <td style={{ padding: '0.7rem 0.8rem', fontWeight: 600, color: '#0f172a' }}>{name}</td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#64748b' }}>{p.department}</td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#64748b' }}>{p.periodName}</td>
                          <td style={{ padding: '0.7rem 0.8rem', fontWeight: 700, color: '#0f172a' }}>
                            ${Number(p.netSalary || 0).toLocaleString()}
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#16a34a', fontWeight: 600 }}>
                            ${Number(p.amountPaid || 0).toLocaleString()}
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem', color: rem > 0 ? '#b45309' : '#16a34a', fontWeight: 600 }}>
                            ${Number(rem || 0).toLocaleString()}
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem', color: '#64748b', fontSize: '0.78rem' }}>
                            {p.paymentReference || '—'}
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem' }}>
                            <span
                              style={{
                                background: p.paymentStatus === 'paid' ? '#dcfce7' : p.paymentStatus === 'partially_paid' ? '#fef3c7' : '#f1f5f9',
                                color: p.paymentStatus === 'paid' ? '#15803d' : p.paymentStatus === 'partially_paid' ? '#b45309' : '#475569',
                                padding: '0.2rem 0.5rem',
                                borderRadius: '4px',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                textTransform: 'capitalize',
                              }}
                            >
                              {p.paymentStatus}
                            </span>
                          </td>
                          <td style={{ padding: '0.7rem 0.8rem', textAlign: 'right' }}>
                            {rem > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPayslipForPayment(p);
                                  setIsPaymentModalOpen(true);
                                }}
                                style={{
                                  background: '#0891b2',
                                  color: '#ffffff',
                                  border: 'none',
                                  borderRadius: '6px',
                                  padding: '0.35rem 0.75rem',
                                  fontSize: '0.78rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                Disburse
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 600 }}>Completed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '3.5rem', color: '#94a3b8' }}>
                <CreditCard size={40} style={{ margin: '0 auto 0.75rem auto', color: '#cbd5e1' }} />
                <h3 style={{ margin: '0 0 0.25rem 0', color: '#475569', fontSize: '1rem' }}>No pending disbursements</h3>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>All employee compensation records are up to date.</p>
              </div>
            )}
          </div>
        ) : subtab === 'reports' ? (
          /* ========================================================================= */
          /* 6. COMPENSATION REPORTS & ANALYTICS VIEW                                  */
          /* ========================================================================= */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                  Institutional Compensation & Departmental Expenditure
                </h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                  Analytical overview of workforce expenditure, allowances, and statutory contributions.
                </p>
              </div>
              </div>

            {/* Department Breakdown Table */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
              <div style={{ background: '#f8fafc', padding: '0.75rem 1.25rem', borderBottom: '1px solid #e2e8f0', fontWeight: 700, fontSize: '0.9rem', color: '#334155' }}>
                Expenditure by Department
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', color: '#64748b', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ padding: '0.65rem 0.8rem' }}>Department</th>
                    <th style={{ padding: '0.65rem 0.8rem' }}>Staff Count</th>
                    <th style={{ padding: '0.65rem 0.8rem' }}>Gross Total</th>
                    <th style={{ padding: '0.65rem 0.8rem' }}>Allowances</th>
                    <th style={{ padding: '0.65rem 0.8rem' }}>Deductions</th>
                    <th style={{ padding: '0.65rem 0.8rem' }}>Net Expenditure</th>
                    <th style={{ padding: '0.65rem 0.8rem' }}>Disbursed</th>
                    <th style={{ padding: '0.65rem 0.8rem' }}>Remaining</th>
                  </tr>
                </thead>
                <tbody>
                  {reportsData?.deptBreakdown && Object.entries(reportsData.deptBreakdown).length > 0 ? (
                    Object.entries(reportsData.deptBreakdown).map(([dept, d]) => (
                      <tr key={dept} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.7rem 0.8rem', fontWeight: 600, color: '#0f172a' }}>{dept}</td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#64748b' }}>{d.count || 0}</td>
                        <td style={{ padding: '0.7rem 0.8rem' }}>${Number(d.gross || 0).toLocaleString()}</td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#16a34a' }}>+${Number(d.allowances || 0).toLocaleString()}</td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#dc2626' }}>-${Number(d.deductions || 0).toLocaleString()}</td>
                        <td style={{ padding: '0.7rem 0.8rem', fontWeight: 700, color: '#0891b2' }}>
                          ${Number(d.net || 0).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#16a34a' }}>${Number(d.paid || 0).toLocaleString()}</td>
                        <td style={{ padding: '0.7rem 0.8rem', color: '#b45309' }}>${Number(d.remaining || 0).toLocaleString()}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="8" style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                        No department expenditure data recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* ========================================================================= */
          /* 7. PAYROLL SETTINGS VIEW                                                  */
          /* ========================================================================= */
          <div style={{ maxWidth: '640px' }}>
            <div style={{ marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                Institutional Payroll Configuration
              </h3>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                Operational parameters for monthly payroll cycles and statutory tax defaults.
              </p>
            </div>

            {settingsMessage && (
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <CheckCircle2 size={16} />
                <span>{settingsMessage}</span>
              </div>
            )}

            <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Payroll Frequency
                </label>
                <select
                  value={settingsData?.payrollFrequency || 'monthly'}
                  onChange={(e) => setSettingsData({ ...settingsData, payrollFrequency: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="monthly">Monthly Disbursement</option>
                  <option value="bi_weekly">Bi-Weekly Disbursement</option>
                  <option value="weekly">Weekly Disbursement</option>
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    Scheduled Pay Day (of Month)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={settingsData?.payDay || 28}
                    onChange={(e) => setSettingsData({ ...settingsData, payDay: parseInt(e.target.value, 10) || 28 })}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    Default Currency
                  </label>
                  <select
                    value={settingsData?.defaultCurrency || 'USD'}
                    onChange={(e) => setSettingsData({ ...settingsData, defaultCurrency: e.target.value })}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="INR">INR (₹)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    Standard Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={settingsData?.taxDeductionRate || 10}
                    onChange={(e) => setSettingsData({ ...settingsData, taxDeductionRate: parseFloat(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    Overtime Multiplier
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="3"
                    step="0.1"
                    value={settingsData?.overtimeMultiplier || 1.5}
                    onChange={(e) => setSettingsData({ ...settingsData, overtimeMultiplier: parseFloat(e.target.value) || 1.5 })}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '0.5rem' }}>
                <input
                  type="checkbox"
                  id="autoPayslipToggle"
                  checked={settingsData?.autoGeneratePayslips !== false}
                  onChange={(e) => setSettingsData({ ...settingsData, autoGeneratePayslips: e.target.checked })}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <label htmlFor="autoPayslipToggle" style={{ fontSize: '0.85rem', color: '#334155', cursor: 'pointer' }}>
                  Automatically generate voucher records upon payroll batch execution
                </label>
              </div>

              <div style={{ marginTop: '0.5rem' }}>
                <button
                  type="submit"
                  disabled={settingsSaving}
                  style={{
                    background: '#0891b2',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.6rem 1.4rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: settingsSaving ? 'not-allowed' : 'pointer',
                  }}
                >
                  {settingsSaving ? 'Saving Settings...' : 'Save Configuration'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Salary Structure Modal */}
      <SalaryStructureModal
        isOpen={isStructureModalOpen}
        onClose={() => setIsStructureModalOpen(false)}
        structure={selectedStructure}
        onSaved={fetchData}
      />

      {/* Payroll Run Execution & Preview Modal */}
      <PayrollProcessModal
        isOpen={isProcessModalOpen}
        onClose={() => setIsProcessModalOpen(false)}
        onProcessed={fetchData}
      />

      {/* Salary Payment Disbursement Modal */}
      <SalaryPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        payslip={selectedPayslipForPayment}
        onPaymentRecorded={fetchData}
      />

      {/* Printable Payslip Voucher Modal */}
      <PayslipModal
        isOpen={isPayslipModalOpen}
        onClose={() => setIsPayslipModalOpen(false)}
        payslip={selectedPayslip}
      />

      {/* Deep Payroll Run Inspection & Workflow Modal */}
      <PayrollDetailsModal
        isOpen={isPayrollDetailsOpen}
        onClose={() => setIsPayrollDetailsOpen(false)}
        payrollId={selectedPayrollId}
        currentUser={user}
        onStatusChanged={fetchData}
        onViewPayslip={(p) => {
          setSelectedPayslip(p);
          setIsPayslipModalOpen(true);
        }}
        onPayPayslip={(p) => {
          setSelectedPayslipForPayment(p);
          setIsPaymentModalOpen(true);
        }}
      />

      {/* Salary Revisions History Modal */}
      <SalaryRevisionsModal
        isOpen={isRevisionsModalOpen}
        onClose={() => setIsRevisionsModalOpen(false)}
        structureId={revisionsStructureId}
      />
    </div>
  );
}
