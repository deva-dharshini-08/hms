/**
 * HR Dashboard Tab Component
 * 
 * Central Command Center for Hospital Human Resources:
 * - Workforce KPIs: Employees, Attendance, Shifts, Leaves & Payroll
 * - Interactive Workforce Analytics & Attendance Trends
 * - Department Breakdown & Role Distribution
 * - Recent Staff Directory & Profile Inspector
 * - Today's Live Attendance & Shift Coverage
 * - Pending Leave Review & Direct Approval Workflow
 * - Permission-Gated Payroll Overview
 * - Actionable HR Alerts & Role-Based Quick Actions
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  UserPlus,
  Clock,
  Calendar,
  ClipboardList,
  CreditCard,
  Building2,
  Filter,
  RefreshCw,
  Download,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Eye,
  FileText,
  DollarSign,
  TrendingUp,
  ChevronRight,
  ShieldAlert,
  Search,
  Sparkles,
  Briefcase,
  Layers,
  ArrowUpRight,
  CalendarCheck,
  FileSpreadsheet,
} from 'lucide-react';
import { hrService } from '../../../services/hr.service';
import StaffProvisioningModal from '../StaffProvisioningModal';

export default function HRDashboardTab({ user, onNavigateTab }) {
  // Filters State
  const [branchFilter, setBranchFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dateRange, setDateRange] = useState('month');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [searchTerm, setSearchTerm] = useState('');

  // Data State
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);

  // Modals & Action States
  const [isProvisionModalOpen, setIsProvisionModalOpen] = useState(false);
  const [selectedEmployeeForModal, setSelectedEmployeeForModal] = useState(null);
  const [leaveActionLoading, setLeaveActionLoading] = useState(null);
  const [rejectModalLeave, setRejectModalLeave] = useState(null);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [reportExporting, setReportExporting] = useState(false);

  // Fetch Dashboard Metrics from live backend
  const fetchDashboardData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const params = {
        branch: branchFilter,
        department: deptFilter,
        date: selectedDate,
        dateRange,
      };
      const res = await hrService.getDashboardMetrics(params);
      setData(res?.data?.data || res?.data || null);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load HR Dashboard metrics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [branchFilter, deptFilter, dateRange, selectedDate]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Handle Leave Approval
  const handleApproveLeave = async (leaveId) => {
    setLeaveActionLoading(leaveId);
    try {
      await hrService.approveLeaveRequest(leaveId, { remarks: 'Approved by HR Administrator via HR Dashboard' });
      await fetchDashboardData(true);
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to approve leave request.');
    } finally {
      setLeaveActionLoading(null);
    }
  };

  // Handle Leave Rejection
  const handleRejectLeave = async () => {
    if (!rejectModalLeave) return;
    if (!rejectRemarks.trim()) {
      alert('Please enter a rejection reason.');
      return;
    }
    setLeaveActionLoading(rejectModalLeave.id || rejectModalLeave._id);
    try {
      await hrService.rejectLeaveRequest(rejectModalLeave.id || rejectModalLeave._id, { remarks: rejectRemarks.trim() });
      setRejectModalLeave(null);
      setRejectRemarks('');
      await fetchDashboardData(true);
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to reject leave request.');
    } finally {
      setLeaveActionLoading(null);
    }
  };

  // Export Summary Report
  const handleExportReport = async () => {
    setReportExporting(true);
    try {
      const res = await hrService.getHRReports({
        reportType: 'employee_directory',
        branch: branchFilter,
        department: deptFilter,
      });
      const rep = res?.data?.data || res?.data || {};
      const rows = rep.records || [];
      if (rows.length === 0) {
        alert('No employee records available for the selected filters.');
        return;
      }

      // Convert to CSV
      const headers = ['Employee ID', 'Name', 'Email', 'Phone', 'Department', 'Designation', 'Role', 'Status', 'Branch', 'Joining Date'];
      const csvContent = [
        headers.join(','),
        ...rows.map((r) =>
          [
            `"${r.employeeId || ''}"`,
            `"${r.name || ''}"`,
            `"${r.email || ''}"`,
            `"${r.phone || ''}"`,
            `"${r.department || ''}"`,
            `"${r.designation || ''}"`,
            `"${r.role || ''}"`,
            `"${r.status || ''}"`,
            `"${r.branch || ''}"`,
            `"${r.joiningDate ? new Date(r.joiningDate).toLocaleDateString() : ''}"`,
          ].join(',')
        ),
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `HR_Workforce_Report_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to export HR report.');
    } finally {
      setReportExporting(false);
    }
  };

  // Filtered Recent Employees by local search
  const filteredEmployees = useMemo(() => {
    const list = data?.recentEmployees || [];
    if (!searchTerm.trim()) return list;
    const q = searchTerm.toLowerCase();
    return list.filter(
      (e) =>
        (e.name && e.name.toLowerCase().includes(q)) ||
        (e.email && e.email.toLowerCase().includes(q)) ||
        (e.employeeId && e.employeeId.toLowerCase().includes(q)) ||
        (e.department && e.department.toLowerCase().includes(q)) ||
        (e.designation && e.designation.toLowerCase().includes(q))
    );
  }, [data?.recentEmployees, searchTerm]);

  const wf = data?.workforce || {};
  const att = data?.attendance || {};
  const sft = data?.shifts || {};
  const lvs = data?.leaves || {};
  const pay = data?.payroll || {};
  const alerts = data?.alerts || [];
  const departments = data?.departments || [];
  const branches = data?.availableBranches || [];

  return (
    <div className="hr-dashboard" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
      {/* 1. Header & Filters Toolbar */}
      <div
        className="hr-dashboard__header-card"
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem 1.5rem',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'rgba(8, 145, 178, 0.1)',
                  color: '#0891b2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Briefcase size={22} />
              </div>
              <div>
                <h1 style={{ fontSize: '1.45rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  Human Resources Dashboard
                </h1>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.875rem', color: '#64748b' }}>
                  Monitor workforce, attendance, leave, and payroll activities.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Actions in Header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => setIsProvisionModalOpen(true)}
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
                boxShadow: '0 1px 2px rgba(8, 145, 178, 0.2)',
              }}
            >
              <UserPlus size={16} />
              <span>Add Employee</span>
            </button>

            </div>
        </div>

        {/* Filter Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
            marginTop: '1.25rem',
            paddingTop: '1rem',
            borderTop: '1px solid #f1f5f9',
          }}
        >
          {/* Branch Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Building2 size={16} style={{ color: '#64748b' }} />
            <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>Branch:</span>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              style={{
                padding: '0.4rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                background: '#ffffff',
                color: '#1e293b',
              }}
            >
              <option value="all">All Authorized Branches</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          {/* Department Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Layers size={16} style={{ color: '#64748b' }} />
            <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>Department:</span>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              style={{
                padding: '0.4rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                background: '#ffffff',
                color: '#1e293b',
              }}
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d._id || d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Target Selected Date Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Calendar size={16} style={{ color: '#64748b' }} />
            <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                background: '#ffffff',
                color: '#1e293b',
              }}
            />
          </div>

          {/* Date Range Filter for Trends */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Filter size={16} style={{ color: '#64748b' }} />
            <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>Trend Range:</span>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              style={{
                padding: '0.4rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                background: '#ffffff',
                color: '#1e293b',
              }}
            >
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="quarter">This Quarter</option>
              <option value="year">This Year</option>
            </select>
          </div>

          {/* Last Updated Timestamp */}
          {data?.lastUpdated && (
            <div style={{ marginLeft: 'auto', fontSize: '0.75rem', color: '#94a3b8' }}>
              Last updated: {new Date(data.lastUpdated).toLocaleTimeString()}
            </div>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            borderRadius: '10px',
            padding: '0.9rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            fontSize: '0.875rem',
          }}
        >
          <AlertCircle size={20} />
          <span>{error}</span>
          <button
            onClick={() => fetchDashboardData()}
            style={{
              marginLeft: 'auto',
              background: '#b91c1c',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '0.35rem 0.75rem',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Actionable Alerts Section */}
      {alerts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {alerts.map((al) => (
            <div
              key={al.id}
              style={{
                background: al.type === 'warning' ? '#fffbeb' : '#f0f9ff',
                border: `1px solid ${al.type === 'warning' ? '#fde68a' : '#bae6fd'}`,
                color: al.type === 'warning' ? '#92400e' : '#0369a1',
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <AlertTriangle size={18} />
                <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{al.title}:</span>
                <span style={{ fontSize: '0.85rem' }}>{al.message}</span>
              </div>
              {al.actionTab && (
                <button
                  onClick={() => onNavigateTab && onNavigateTab(al.actionTab)}
                  style={{
                    background: 'transparent',
                    border: `1px solid ${al.type === 'warning' ? '#d97706' : '#0284c7'}`,
                    color: al.type === 'warning' ? '#b45309' : '#0284c7',
                    borderRadius: '6px',
                    padding: '0.25rem 0.65rem',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  <span>{al.actionLabel || 'View'}</span>
                  <ChevronRight size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 2. Workforce KPI Cards (Company Mandatory Metrics) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
        }}
      >
        {/* Total Employees */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1.1rem',
            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
              Total Employees
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#e0f2fe', color: '#0369a1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Users size={17} />
            </div>
          </div>
          <div style={{ marginTop: '0.75rem' }}>
            <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#0f172a' }}>
              {loading ? '...' : (wf.totalEmployees ?? 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#16a34a', marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <span>{wf.activeEmployees ?? 0} Active</span>
              <span style={{ color: '#94a3b8' }}>•</span>
              <span style={{ color: '#dc2626' }}>{wf.inactiveEmployees ?? 0} Inactive</span>
            </div>
          </div>
        </div>

        {/* Present Today */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1.1rem',
            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
              Present Today
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#dcfce7', color: '#15803d', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <UserCheck size={17} />
            </div>
          </div>
          <div style={{ marginTop: '0.75rem' }}>
            <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#0f172a' }}>
              {loading ? '...' : (att.present ?? 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#15803d', marginTop: '0.25rem' }}>
              {att.attendancePercentage ?? 0}% Attendance Rate ({att.late ?? 0} late)
            </div>
          </div>
        </div>

        {/* On Leave Today */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1.1rem',
            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
              On Leave Today
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CalendarCheck size={17} />
            </div>
          </div>
          <div style={{ marginTop: '0.75rem' }}>
            <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#0f172a' }}>
              {loading ? '...' : (att.onLeave ?? wf.onLeaveToday ?? 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#b45309', marginTop: '0.25rem' }}>
              {lvs.pendingRequests ?? 0} Pending Leave Requests
            </div>
          </div>
        </div>

        {/* Shift Coverage Status */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1.1rem',
            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
              Shift Coverage
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#f3e8ff', color: '#7e22ce', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Clock size={17} />
            </div>
          </div>
          <div style={{ marginTop: '0.75rem' }}>
            <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#0f172a' }}>
              {loading ? '...' : `${sft.coverageStatus ?? 100}%`}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
              {sft.activeShifts ?? 0} active • {sft.totalScheduledShifts ?? 0} scheduled shifts
            </div>
          </div>
        </div>

        {/* Payroll Total (Permission Guarded) */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1.1rem',
            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
              Monthly Payroll
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#ecfdf5', color: '#047857', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CreditCard size={17} />
            </div>
          </div>
          <div style={{ marginTop: '0.75rem' }}>
            {pay?.isAuthorized !== false ? (
              <>
                <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#0f172a' }}>
                  {loading
                    ? '...'
                    : `${pay.currencySymbol || '$'}${Number(pay.totalPayrollAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#047857', marginTop: '0.25rem' }}>
                  {pay.payslipsGenerated ?? 0} Payslips ({pay.payslipsPending ?? 0} pending)
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#64748b', fontSize: '0.8rem', marginTop: '0.5rem' }}>
                <ShieldAlert size={16} />
                <span>Restricted Access</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Analytics Section: Attendance Trends & Department Distribution */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem' }}>
        {/* Attendance Trends */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Attendance Trends
              </h2>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Workforce presence over {dateRange}</span>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.75rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#0891b2' }}></span> Present
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f59e0b' }}></span> Late
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444' }}></span> Absent
              </span>
            </div>
          </div>

          {/* Simple Visual Trend Bars */}
          {att.trends && att.trends.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '220px', overflowY: 'auto' }}>
              {att.trends.slice(-7).map((t) => {
                const total = Math.max(1, t.present + t.absent + t.onLeave);
                const pPct = Math.round((t.present / total) * 100);
                const aPct = Math.round((t.absent / total) * 100);
                const lPct = Math.round((t.onLeave / total) * 100);
                return (
                  <div key={t.date} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.8rem' }}>
                    <span style={{ width: '80px', color: '#475569', fontWeight: 500 }}>
                      {new Date(t.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </span>
                    <div style={{ flex: 1, height: '14px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden', display: 'flex' }}>
                      <div style={{ width: `${pPct}%`, background: '#0891b2' }} title={`Present: ${t.present}`} />
                      <div style={{ width: `${lPct}%`, background: '#f59e0b' }} title={`On Leave: ${t.onLeave}`} />
                      <div style={{ width: `${aPct}%`, background: '#ef4444' }} title={`Absent: ${t.absent}`} />
                    </div>
                    <span style={{ width: '45px', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                      {t.present}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '0.875rem' }}>
              No attendance logs recorded in this period.
            </div>
          )}
        </div>

        {/* Department Workforce Breakdown */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Department Distribution
              </h2>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Workforce allocation across departments</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '220px', overflowY: 'auto' }}>
            {wf.byDepartment && wf.byDepartment.length > 0 ? (
              wf.byDepartment.map((d) => {
                const totalAll = wf.totalEmployees || 1;
                const pct = Math.round((d.count / totalAll) * 100);
                return (
                  <div key={d.department} style={{ fontSize: '0.825rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                      <span style={{ fontWeight: 600, color: '#334155' }}>{d.department}</span>
                      <span style={{ color: '#64748b' }}>
                        {d.count} staff ({d.activeCount || d.count} active)
                      </span>
                    </div>
                    <div style={{ height: '8px', width: '100%', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: '#0891b2', borderRadius: '4px' }} />
                    </div>
                  </div>
                );
              })
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '0.875rem' }}>
                No department records available.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Quick Actions Toolbar */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
          boxShadow: '0 1px 2px rgba(0,0,0,0.02)',
        }}
      >
        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569', marginRight: '0.5rem' }}>
          Quick Actions:
        </span>
        <button
          onClick={() => onNavigateTab && onNavigateTab('staff')}
          style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            padding: '0.45rem 0.8rem',
            fontSize: '0.8rem',
            fontWeight: 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
          }}
        >
          <Users size={14} style={{ color: '#0891b2' }} />
          <span>Staff Directory</span>
        </button>

        <button
          onClick={() => onNavigateTab && onNavigateTab('attendance')}
          style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            padding: '0.45rem 0.8rem',
            fontSize: '0.8rem',
            fontWeight: 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
          }}
        >
          <Clock size={14} style={{ color: '#10b981' }} />
          <span>Manage Attendance</span>
        </button>

        <button
          onClick={() => onNavigateTab && onNavigateTab('rosters')}
          style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            padding: '0.45rem 0.8rem',
            fontSize: '0.8rem',
            fontWeight: 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
          }}
        >
          <Calendar size={14} style={{ color: '#8b5cf6' }} />
          <span>Manage Shifts</span>
        </button>

        <button
          onClick={() => onNavigateTab && onNavigateTab('leaves')}
          style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            padding: '0.45rem 0.8rem',
            fontSize: '0.8rem',
            fontWeight: 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
          }}
        >
          <ClipboardList size={14} style={{ color: '#f59e0b' }} />
          <span>Review Leaves</span>
        </button>

        {pay?.isAuthorized !== false && (
          <button
            onClick={() => onNavigateTab && onNavigateTab('payroll')}
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              padding: '0.45rem 0.8rem',
              fontSize: '0.8rem',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <CreditCard size={14} style={{ color: '#059669' }} />
            <span>Process Payroll</span>
          </button>
        )}

        <button
          onClick={() => onNavigateTab && onNavigateTab('reports')}
          style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            padding: '0.45rem 0.8rem',
            fontSize: '0.8rem',
            fontWeight: 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
          }}
        >
          <FileSpreadsheet size={14} style={{ color: '#0284c7' }} />
          <span>HR Reports</span>
        </button>
      </div>

      {/* 5. Pending Leave Requests Section (Actionable Review Queue) */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
              Pending Leave Requests
            </h2>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Requires review and administrative decision
            </span>
          </div>
          <button
            onClick={() => onNavigateTab && onNavigateTab('leaves')}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#0891b2',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <span>View All Leaves</span>
            <ChevronRight size={14} />
          </button>
        </div>

        {lvs.pendingList && lvs.pendingList.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Leave ID</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Employee</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Department</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Type</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Dates</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Duration</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Reason</th>
                  <th style={{ padding: '0.6rem 0.8rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {lvs.pendingList.map((req) => (
                  <tr key={req.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.65rem 0.8rem', fontWeight: 600, color: '#0891b2' }}>
                      {req.leaveId}
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem' }}>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{req.employeeName}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{req.employeeId}</div>
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem', color: '#334155' }}>{req.department}</td>
                    <td style={{ padding: '0.65rem 0.8rem' }}>
                      <span
                        style={{
                          background: '#fef3c7',
                          color: '#b45309',
                          padding: '0.2rem 0.5rem',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 500,
                        }}
                      >
                        {req.leaveType}
                      </span>
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem', color: '#334155' }}>
                      {new Date(req.startDate).toLocaleDateString()} – {new Date(req.endDate).toLocaleDateString()}
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem', fontWeight: 600, color: '#0f172a' }}>
                      {req.daysCount} {req.daysCount === 1 ? 'day' : 'days'}
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem', color: '#64748b', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {req.reason}
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                        <button
                          onClick={() => handleApproveLeave(req.id)}
                          disabled={leaveActionLoading === req.id}
                          style={{
                            background: '#16a34a',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '0.3rem 0.6rem',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          {leaveActionLoading === req.id ? '...' : 'Approve'}
                        </button>
                        <button
                          onClick={() => setRejectModalLeave(req)}
                          disabled={leaveActionLoading === req.id}
                          style={{
                            background: '#ef4444',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '0.3rem 0.6rem',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '0.875rem' }}>
            No pending leave requests awaiting approval.
          </div>
        )}
      </div>

      {/* 6. Today's Attendance & Shift Overview */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem' }}>
        {/* Today's Attendance Log */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Today's Attendance Roster
              </h2>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Recent check-in events for {selectedDate}</span>
            </div>
            <button
              onClick={() => onNavigateTab && onNavigateTab('attendance')}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#0891b2',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <span>Full Attendance</span>
              <ChevronRight size={14} />
            </button>
          </div>

          {data?.todayAttendance && data.todayAttendance.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.825rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                    <th style={{ padding: '0.5rem' }}>Employee</th>
                    <th style={{ padding: '0.5rem' }}>Department</th>
                    <th style={{ padding: '0.5rem' }}>Check-in</th>
                    <th style={{ padding: '0.5rem' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.todayAttendance.map((a) => (
                    <tr key={a.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.55rem 0.5rem', fontWeight: 600, color: '#0f172a' }}>
                        {a.employeeName}
                      </td>
                      <td style={{ padding: '0.55rem 0.5rem', color: '#475569' }}>{a.department}</td>
                      <td style={{ padding: '0.55rem 0.5rem', color: '#475569' }}>
                        {a.checkIn ? new Date(a.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td style={{ padding: '0.55rem 0.5rem' }}>
                        <span
                          style={{
                            background:
                              a.status === 'present'
                                ? '#dcfce7'
                                : a.status === 'late'
                                ? '#fef3c7'
                                : a.status === 'on_leave'
                                ? '#e0e7ff'
                                : '#fee2e2',
                            color:
                              a.status === 'present'
                                ? '#15803d'
                                : a.status === 'late'
                                ? '#b45309'
                                : a.status === 'on_leave'
                                ? '#4338ca'
                                : '#b91c1c',
                            padding: '0.15rem 0.45rem',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            textTransform: 'capitalize',
                          }}
                        >
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '0.875rem' }}>
              No check-ins recorded for {selectedDate}.
            </div>
          )}
        </div>

        {/* Hospital Shift Overview */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Shift Coverage Overview
              </h2>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Scheduled hospital shifts and staff allocation</span>
            </div>
            <button
              onClick={() => onNavigateTab && onNavigateTab('rosters')}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#0891b2',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <span>Manage Shifts</span>
              <ChevronRight size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {sft.list && sft.list.length > 0 ? (
              sft.list.map((s) => (
                <div
                  key={s.id}
                  style={{
                    border: '1px solid #f1f5f9',
                    borderRadius: '8px',
                    padding: '0.75rem',
                    background: '#f8fafc',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                    <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.875rem' }}>
                      {s.name} ({s.code})
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#0891b2' }}>
                      {s.startTime} – {s.endTime}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b', marginBottom: '0.4rem' }}>
                    <span>{s.department}</span>
                    <span>
                      {s.assignedCount} of {s.requiredStaffCount} Staff Assigned
                    </span>
                  </div>
                  <div style={{ height: '6px', width: '100%', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.min(100, s.coverage)}%`,
                        height: '100%',
                        background: s.coverage >= 100 ? '#10b981' : s.coverage >= 70 ? '#f59e0b' : '#ef4444',
                        borderRadius: '3px',
                      }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '0.875rem' }}>
                No active shifts configured.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 7. Employee Management Overview (Recent Employees) */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
              Recent Employees
            </h2>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Recently joined or active staff members
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search employees..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  padding: '0.4rem 0.75rem 0.4rem 2rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.825rem',
                  width: '200px',
                }}
              />
            </div>

            <button
              onClick={() => onNavigateTab && onNavigateTab('staff')}
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '0.4rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#0891b2',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <span>View All</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {filteredEmployees.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Employee ID</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Name</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Department</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Designation / Role</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Branch</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Status</th>
                  <th style={{ padding: '0.6rem 0.8rem' }}>Joining Date</th>
                  <th style={{ padding: '0.6rem 0.8rem', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((e) => (
                  <tr key={e.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.65rem 0.8rem', fontWeight: 600, color: '#0891b2' }}>
                      {e.employeeId}
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem' }}>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{e.name}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{e.email}</div>
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem', color: '#334155' }}>{e.department}</td>
                    <td style={{ padding: '0.65rem 0.8rem', color: '#334155' }}>
                      <div>{e.designation}</div>
                      <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{e.roleName}</div>
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem', color: '#64748b' }}>{e.branch}</td>
                    <td style={{ padding: '0.65rem 0.8rem' }}>
                      <span
                        style={{
                          background: e.status === 'active' ? '#dcfce7' : '#fee2e2',
                          color: e.status === 'active' ? '#16a34a' : '#b91c1c',
                          padding: '0.15rem 0.5rem',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          textTransform: 'capitalize',
                        }}
                      >
                        {e.status}
                      </span>
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem', color: '#64748b' }}>
                      {e.joiningDate ? new Date(e.joiningDate).toLocaleDateString() : '—'}
                    </td>
                    <td style={{ padding: '0.65rem 0.8rem', textAlign: 'right' }}>
                      <button
                        onClick={() => setSelectedEmployeeForModal(e)}
                        style={{
                          background: 'transparent',
                          border: '1px solid #cbd5e1',
                          borderRadius: '6px',
                          padding: '0.25rem 0.55rem',
                          fontSize: '0.75rem',
                          fontWeight: 500,
                          color: '#475569',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                        }}
                      >
                        <Eye size={13} />
                        <span>Profile</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '0.875rem' }}>
            No employee records match the selected filter.
          </div>
        )}
      </div>

      {/* 8. Rejection Reason Modal */}
      {rejectModalLeave && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 999,
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              padding: '1.5rem',
              width: '100%',
              maxWidth: '450px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            }}
          >
            <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
              Reject Leave Request ({rejectModalLeave.leaveId})
            </h3>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#64748b' }}>
              Please provide a valid administrative reason for rejecting {rejectModalLeave.employeeName}'s {rejectModalLeave.leaveType} application.
            </p>

            <textarea
              rows={4}
              value={rejectRemarks}
              onChange={(e) => setRejectRemarks(e.target.value)}
              placeholder="e.g. Inadequate shift coverage during clinical rounds; please reschedule."
              style={{
                width: '100%',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                padding: '0.75rem',
                fontSize: '0.85rem',
                marginBottom: '1rem',
                boxSizing: 'border-box',
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                onClick={() => {
                  setRejectModalLeave(null);
                  setRejectRemarks('');
                }}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '0.5rem 0.9rem',
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleRejectLeave}
                disabled={leaveActionLoading === rejectModalLeave.id}
                style={{
                  background: '#ef4444',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.5rem 0.9rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {leaveActionLoading === rejectModalLeave.id ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. Employee Quick Profile Drawer Modal */}
      {selectedEmployeeForModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 999,
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              padding: '1.75rem',
              width: '100%',
              maxWidth: '520px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: '#0891b2', fontWeight: 700, textTransform: 'uppercase' }}>
                  {selectedEmployeeForModal.employeeId}
                </span>
                <h3 style={{ margin: '0.2rem 0', fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                  {selectedEmployeeForModal.name}
                </h3>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                  {selectedEmployeeForModal.designation} • {selectedEmployeeForModal.department}
                </p>
              </div>
              <button
                onClick={() => setSelectedEmployeeForModal(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: '1.25rem',
                  color: '#94a3b8',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.825rem', marginBottom: '1.25rem' }}>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Email:</span>
                <strong style={{ color: '#0f172a' }}>{selectedEmployeeForModal.email}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Phone:</span>
                <strong style={{ color: '#0f172a' }}>{selectedEmployeeForModal.phone || '—'}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>System Role:</span>
                <strong style={{ color: '#0f172a' }}>{selectedEmployeeForModal.roleName}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Branch Campus:</span>
                <strong style={{ color: '#0f172a' }}>{selectedEmployeeForModal.branch}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Status:</span>
                <strong style={{ color: selectedEmployeeForModal.status === 'active' ? '#16a34a' : '#b91c1c', textTransform: 'capitalize' }}>
                  {selectedEmployeeForModal.status}
                </strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Joining Date:</span>
                <strong style={{ color: '#0f172a' }}>
                  {selectedEmployeeForModal.joiningDate ? new Date(selectedEmployeeForModal.joiningDate).toLocaleDateString() : '—'}
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                onClick={() => {
                  setSelectedEmployeeForModal(null);
                  if (onNavigateTab) onNavigateTab('staff');
                }}
                style={{
                  background: '#0891b2',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.5rem 1rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Open Full Directory
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10. Staff Provisioning Modal Integration */}
      {isProvisionModalOpen && (
        <StaffProvisioningModal
          isOpen={isProvisionModalOpen}
          onClose={() => setIsProvisionModalOpen(false)}
          onSuccess={() => {
            setIsProvisionModalOpen(false);
            fetchDashboardData(true);
          }}
          mode="staff_only"
        />
      )}
    </div>
  );
}

