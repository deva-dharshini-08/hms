/**
 * Human Resources – HR Reports
 * 
 * Complete end-to-end production-grade HR reporting, analytics, visualizations,
 * and multi-format exports for the Hospital Management System.
 * 
 * Covers 8 Categories:
 * 1. Workforce Reports (Strength, Department, Branch, Joining/Exit Trends)
 * 2. Employee Reports (Directory, Profile Summary, Document Status, Status Distribution)
 * 3. Attendance Reports (Daily, Monthly Summary, Trends, Late/Early Exceptions, Missing Logs)
 * 4. Shift & Roster Reports (Allocation, Shift Coverage, Conflicts, Swaps)
 * 5. Leave Reports (Summary, Type Distribution, Employee-wise, Department-wise, Upcoming, Turnaround)
 * 6. Payroll & Compensation Reports (Monthly, Department, Branch, Employee History, Payments, Revisions)
 * 7. Department & Branch Reports (Comparative Analytics)
 * 8. HR Activity & Audit Reports (Audit Trail with Sensitive Data Masking)
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  CheckCircle2,
  Calendar,
  Clock,
  FileText,
  DollarSign,
  CreditCard,
  Building,
  RefreshCw,
  Download,
  Printer,
  Filter,
  Search,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  ShieldAlert,
  Lock,
  Layers,
  Sliders,
  Check,
  X,
  Eye,
  FileSpreadsheet,
} from 'lucide-react';
import { hrService } from '../../../services/hr.service';

const CATEGORIES = [
  { id: 'workforce', name: 'Workforce', icon: Users, subReports: [
    { id: 'workforce_strength', name: 'Employee Strength' },
    { id: 'workforce_department', name: 'Department Distribution' },
    { id: 'workforce_branch', name: 'Branch Distribution' },
    { id: 'workforce_trends', name: 'Joining & Exit Trends' },
  ]},
  { id: 'employee', name: 'Employees', icon: FileText, subReports: [
    { id: 'employee_directory', name: 'Employee Directory' },
    { id: 'employee_profile', name: 'Profile Summary' },
    { id: 'employee_documents', name: 'Document Status' },
    { id: 'employee_status', name: 'Status Breakdown' },
  ]},
  { id: 'attendance', name: 'Attendance', icon: Clock, subReports: [
    { id: 'attendance_daily', name: 'Daily Attendance' },
    { id: 'attendance_monthly', name: 'Monthly Summary' },
    { id: 'attendance_trends', name: 'Attendance Trends' },
    { id: 'attendance_late_early', name: 'Late & Early Logs' },
    { id: 'attendance_missing', name: 'Missing Records' },
  ]},
  { id: 'roster', name: 'Shift & Rosters', icon: Calendar, subReports: [
    { id: 'roster_allocation', name: 'Shift Allocation' },
    { id: 'roster_coverage', name: 'Shift Coverage' },
    { id: 'roster_conflicts', name: 'Roster Conflicts' },
    { id: 'roster_swaps', name: 'Shift Swaps' },
  ]},
  { id: 'leave', name: 'Leaves', icon: Layers, subReports: [
    { id: 'leave_summary', name: 'Leave Summary' },
    { id: 'leave_type_distribution', name: 'Type Distribution' },
    { id: 'leave_employee', name: 'Employee-wise Leave' },
    { id: 'leave_department', name: 'Department-wise Leave' },
    { id: 'leave_upcoming', name: 'Upcoming Leaves' },
    { id: 'leave_approval_turnaround', name: 'Approval Turnaround' },
  ]},
  { id: 'payroll', name: 'Payroll & Compensation', icon: DollarSign, isProtected: true, subReports: [
    { id: 'payroll_monthly', name: 'Monthly Payroll Summary' },
    { id: 'payroll_department', name: 'Department Payroll' },
    { id: 'payroll_branch', name: 'Branch Payroll' },
    { id: 'payroll_employee_history', name: 'Employee Payroll History' },
    { id: 'payroll_payments', name: 'Salary Payments' },
    { id: 'payroll_revisions', name: 'Compensation Revisions' },
  ]},
  { id: 'department', name: 'Department & Branch', icon: Building, subReports: [
    { id: 'department_comparative', name: 'Department Analytics' },
    { id: 'branch_comparative', name: 'Branch Analytics' },
  ]},
  { id: 'audit', name: 'HR Audit Trail', icon: ShieldAlert, subReports: [
    { id: 'hr_audit_trail', name: 'HR Activity Audit Trail' },
  ]},
];

export default function HRReportsTab({ user, onNavigateTab }) {
  // Navigation & Active Report state
  const [activeCategory, setActiveCategory] = useState('workforce');
  const [activeReport, setActiveReport] = useState('workforce_strength');

  // Global Filter states
  const [period, setPeriod] = useState('2026-11');
  const [department, setDepartment] = useState('all');
  const [branch, setBranch] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);

  // Data states
  const [summaryData, setSummaryData] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  // Custom Report Builder Modal
  const [showBuilder, setShowBuilder] = useState(false);
  const [selectedColumns, setSelectedColumns] = useState([]);

  // Check if current user has payroll access
  const rawRole = (user?.roleName || user?.role || '').toUpperCase();
  const canAccessPayroll = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(rawRole) ||
    Boolean(user?.permissions?.includes('payroll:manage'));

  // 1. Fetch Executive Summary KPIs
  const fetchSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const res = await hrService.getHRReportsSummary({ period, department, branch });
      const summaryPayload = res?.data?.data || res?.data || null;
      if (summaryPayload) {
        setSummaryData(summaryPayload);
      }
    } catch (err) {
      console.error('Failed to load HR reports summary:', err);
    } finally {
      setLoadingSummary(false);
    }
  }, [period, department, branch]);

  // 2. Fetch Active Report Data
  const fetchReport = useCallback(async () => {
    setLoadingReport(true);
    setErrorMessage(null);
    try {
      const params = {
        category: activeCategory,
        reportType: activeReport,
        period,
        department,
        branch,
        search,
        page,
        limit,
      };
      if (selectedColumns.length > 0) {
        params.fields = selectedColumns.join(',');
      }

      const res = await hrService.getHRReports(params);
      const reportPayload = res?.data?.data || res?.data || null;
      if (reportPayload) {
        setReportData(reportPayload);
      }
    } catch (err) {
      console.error('Failed to generate HR report:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to generate report.';
      setErrorMessage(msg);
      setReportData(null);
    } finally {
      setLoadingReport(false);
    }
  }, [activeCategory, activeReport, period, department, branch, search, page, limit, selectedColumns]);

  // Sync sub-report on category change
  const handleSelectCategory = (catId) => {
    setActiveCategory(catId);
    const cat = CATEGORIES.find((c) => c.id === catId);
    if (cat && cat.subReports.length > 0) {
      setActiveReport(cat.subReports[0].id);
    }
    setPage(1);
    setSelectedColumns([]);
  };

  const handleSelectSubReport = (subId) => {
    setActiveReport(subId);
    setPage(1);
    setSelectedColumns([]);
  };

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  // Handle Export CSV
  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const params = {
        category: activeCategory,
        reportType: activeReport,
        period,
        department,
        branch,
        search,
      };
      if (selectedColumns.length > 0) {
        params.fields = selectedColumns.join(',');
      }

      const res = await hrService.exportHRReport(params);
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `HR_Report_${activeReport}_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to export report CSV.');
    } finally {
      setExporting(false);
    }
  };

  // Handle Print-Friendly View
  const handlePrint = () => {
    if (!reportData || !reportData.records || reportData.records.length === 0) {
      alert('No records available to print.');
      return;
    }

    const printWin = window.open('', '_blank', 'width=1000,height=800');
    if (!printWin) {
      alert('Pop-up was blocked. Please allow pop-ups for this site to print reports.');
      return;
    }

    const records = reportData.records;
    const cols = Object.keys(records[0]);

    const tableHeaders = cols
      .map((c) => `<th style="padding: 8px 12px; border: 1px solid #cbd5e1; background: #f1f5f9; text-align: left; font-size: 11px; text-transform: uppercase;">${c.replace(/([A-Z])/g, ' $1')}</th>`)
      .join('');

    const tableRows = records
      .map(
        (r) =>
          `<tr>${cols
            .map(
              (c) =>
                `<td style="padding: 6px 12px; border: 1px solid #e2e8f0; font-size: 11px;">${
                  r[c] !== undefined && r[c] !== null ? String(r[c]) : '—'
                }</td>`
            )
            .join('')}</tr>`
      )
      .join('');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${reportData.title} - HMS HR Reports</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 24px; }
            .header { border-bottom: 2px solid #0891b2; padding-bottom: 12px; margin-bottom: 16px; }
            .title { font-size: 18px; font-weight: bold; color: #0891b2; margin: 0; }
            .subtitle { font-size: 12px; color: #64748b; margin: 4px 0 0 0; }
            .meta { display: flex; justify-content: space-between; font-size: 11px; color: #475569; margin-bottom: 12px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            .footer { margin-top: 24px; font-size: 10px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 8px; }
            @media print {
              body { margin: 10mm; }
              th { background-color: #f1f5f9 !important; -webkit-print-color-adjust: exact; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1 class="title">Hospital Management System — HR Institutional Report</h1>
            <p class="subtitle">${reportData.title}</p>
          </div>
          <div class="meta">
            <span><strong>Reporting Period:</strong> ${reportData.periodLabel || period}</span>
            <span><strong>Department:</strong> ${department.toUpperCase()} | <strong>Branch:</strong> ${branch.toUpperCase()}</span>
            <span><strong>Generated:</strong> ${new Date(reportData.generatedAt).toLocaleString()}</span>
          </div>
          <table>
            <thead><tr>${tableHeaders}</tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
          <div class="footer">
            Confidential Healthcare Personnel Document • Generated via HMS Enterprise Platform • Strictly for Authorized Administrative Use
          </div>
          <script>
            window.onload = function() { window.print(); }
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  // Status Badge Helper
  const renderBadge = (val, key) => {
    if (val === null || val === undefined) return '—';
    const str = String(val);
    const lower = str.toLowerCase();

    let bg = '#f1f5f9';
    let text = '#475569';

    if (['active', 'present', 'approved', 'finalized', 'paid', 'compliant', 'adequate'].includes(lower)) {
      bg = '#dcfce7';
      text = '#15803d';
    } else if (['inactive', 'terminated', 'absent', 'rejected', 'failed', 'understaffed'].includes(lower)) {
      bg = '#fee2e2';
      text = '#b91c1c';
    } else if (['probation', 'late', 'pending', 'partially_paid', 'draft', 'overstaffed', 'pending review'].includes(lower)) {
      bg = '#fef3c7';
      text = '#b45309';
    }

    if (['status', 'paymentStatus', 'assignmentStatus', 'rosterStatus', 'coverageStatus', 'complianceStatus', 'decision'].includes(key)) {
      return (
        <span
          style={{
            display: 'inline-block',
            padding: '0.2rem 0.55rem',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: 600,
            background: bg,
            color: text,
            textTransform: 'capitalize',
          }}
        >
          {str}
        </span>
      );
    }
    return str;
  };

  const currentCategoryObj = CATEGORIES.find((c) => c.id === activeCategory);
  const currentSubReportObj = currentCategoryObj?.subReports.find((s) => s.id === activeReport);

  const availableDepartments = summaryData?.departments || [
    'General Medicine',
    'Cardiology',
    'Emergency Medicine',
    'General Surgery',
    'Nursing Services',
    'Pharmacy Services',
    'Radiology',
    'Pediatrics',
  ];

  const availableBranches = summaryData?.branches || ['MAIN-01', 'NORTH-WING', 'WEST-ANNEX'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%', background: '#f8fafc' }}>
      {/* 1. Header & Actions */}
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
              <h1 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                HR Reports
              </h1>
              <span
                style={{
                  background: '#e0f2fe',
                  color: '#0369a1',
                  padding: '0.2rem 0.55rem',
                  borderRadius: '6px',
                  fontSize: '0.725rem',
                  fontWeight: 600,
                }}
              >
                Analytics & Insights
              </span>
            </div>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Analyze workforce information, attendance, leave, shift coverage, and payroll performance through accurate HR reports.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => setShowBuilder(!showBuilder)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.5rem 0.85rem',
                fontSize: '0.825rem',
                fontWeight: 500,
                cursor: 'pointer',
                color: '#334155',
              }}
            >
              <Sliders size={14} color="#0891b2" />
              <span>Report Builder</span>
            </button>

            <button
              onClick={handlePrint}
              disabled={!reportData || !reportData.records || reportData.records.length === 0}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.5rem 0.85rem',
                fontSize: '0.825rem',
                fontWeight: 500,
                cursor: 'pointer',
                color: '#334155',
              }}
            >
              <Printer size={14} />
              <span>Print / PDF</span>
            </button>

            </div>
        </div>

        {/* Global Filter Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            marginTop: '1.25rem',
            paddingTop: '1rem',
            borderTop: '1px solid #f1f5f9',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#64748b', fontSize: '0.825rem' }}>
            <Filter size={15} />
            <span style={{ fontWeight: 600 }}>Filters:</span>
          </div>

          {/* Period Selector */}
          <div>
            <select
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setPage(1);
              }}
              style={{
                padding: '0.4rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.825rem',
                background: '#ffffff',
                color: '#334155',
              }}
            >
              <option value="2026-11">November 2026</option>
              <option value="2026-10">October 2026</option>
              <option value="2026-09">September 2026</option>
              <option value="2026">Full Year 2026</option>
            </select>
          </div>

          {/* Department Selector */}
          <div>
            <select
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                setPage(1);
              }}
              style={{
                padding: '0.4rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.825rem',
                background: '#ffffff',
                color: '#334155',
              }}
            >
              <option value="all">All Departments</option>
              {availableDepartments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Branch Selector */}
          <div>
            <select
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                setPage(1);
              }}
              style={{
                padding: '0.4rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.825rem',
                background: '#ffffff',
                color: '#334155',
              }}
            >
              <option value="all">All Branches</option>
              {availableBranches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* Search Input */}
          <div style={{ position: 'relative', flexGrow: 1, minWidth: '180px' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
            />
            <input
              type="text"
              placeholder="Search by staff name, ID, or keyword..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{
                width: '100%',
                padding: '0.4rem 0.65rem 0.4rem 2rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.825rem',
                background: '#ffffff',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Clear Filters */}
          {(department !== 'all' || branch !== 'all' || search !== '') && (
            <button
              onClick={() => {
                setDepartment('all');
                setBranch('all');
                setSearch('');
                setPage(1);
              }}
              style={{
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '6px',
                padding: '0.4rem 0.75rem',
                fontSize: '0.8rem',
                color: '#64748b',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <X size={13} />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Top Summary KPI Cards (Authoritative Real Database Records) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '0.85rem',
        }}
      >
        {/* Card 1: Total Employees */}
        <div style={kpiCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={kpiLabelStyle}>Total Employees</span>
              <div style={kpiValueStyle}>
                {loadingSummary ? '...' : summaryData?.metrics?.totalEmployees ?? '0'}
              </div>
            </div>
            <div style={{ ...kpiIconBox, background: '#e0f2fe', color: '#0891b2' }}>
              <Users size={18} />
            </div>
          </div>
          <span style={kpiSubtextStyle}>Active workforce directory</span>
        </div>

        {/* Card 2: Active Employees */}
        <div style={kpiCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={kpiLabelStyle}>Active Employees</span>
              <div style={{ ...kpiValueStyle, color: '#10b981' }}>
                {loadingSummary ? '...' : summaryData?.metrics?.activeEmployees ?? '0'}
              </div>
            </div>
            <div style={{ ...kpiIconBox, background: '#dcfce7', color: '#10b981' }}>
              <CheckCircle2 size={18} />
            </div>
          </div>
          <span style={kpiSubtextStyle}>
            {summaryData?.metrics?.inactiveEmployees ? `${summaryData.metrics.inactiveEmployees} inactive` : 'Fully deployed'}
          </span>
        </div>

        {/* Card 3: Employees on Leave */}
        <div style={kpiCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={kpiLabelStyle}>Employees on Leave</span>
              <div style={{ ...kpiValueStyle, color: '#f59e0b' }}>
                {loadingSummary ? '...' : summaryData?.metrics?.employeesOnLeave ?? '0'}
              </div>
            </div>
            <div style={{ ...kpiIconBox, background: '#fef3c7', color: '#f59e0b' }}>
              <Calendar size={18} />
            </div>
          </div>
          <span style={kpiSubtextStyle}>Approved leaves active</span>
        </div>

        {/* Card 4: Attendance Rate */}
        <div style={kpiCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={kpiLabelStyle}>Attendance Rate</span>
              <div style={{ ...kpiValueStyle, color: '#6366f1' }}>
                {loadingSummary ? '...' : summaryData?.metrics?.attendanceRate?.display ?? '0%'}
              </div>
            </div>
            <div style={{ ...kpiIconBox, background: '#e0e7ff', color: '#6366f1' }}>
              <Clock size={18} />
            </div>
          </div>
          <span style={kpiSubtextStyle}>Formula: Present / Verified Shifts</span>
        </div>

        {/* Card 5: Pending Leave Requests */}
        <div style={kpiCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={kpiLabelStyle}>Pending Leave Requests</span>
              <div style={{ ...kpiValueStyle, color: '#ea580c' }}>
                {loadingSummary ? '...' : summaryData?.metrics?.pendingLeaveRequests ?? '0'}
              </div>
            </div>
            <div style={{ ...kpiIconBox, background: '#ffedd5', color: '#ea580c' }}>
              <FileText size={18} />
            </div>
          </div>
          <span style={kpiSubtextStyle}>Awaiting administrative review</span>
        </div>

        {/* Card 6: Payroll Processed */}
        <div style={kpiCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={kpiLabelStyle}>Payroll Processed</span>
              <div style={{ ...kpiValueStyle, color: '#059669' }}>
                {!canAccessPayroll ? (
                  <span style={{ fontSize: '0.95rem', color: '#94a3b8' }}>Restricted</span>
                ) : loadingSummary ? (
                  '...'
                ) : (
                  `$${Number(summaryData?.metrics?.payrollProcessed || 0).toLocaleString()}`
                )}
              </div>
            </div>
            <div style={{ ...kpiIconBox, background: '#d1fae5', color: '#059669' }}>
              {canAccessPayroll ? <DollarSign size={18} /> : <Lock size={18} />}
            </div>
          </div>
          <span style={kpiSubtextStyle}>Finalized payroll runs</span>
        </div>

        {/* Card 7: Pending Salary Payments */}
        <div style={kpiCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={kpiLabelStyle}>Pending Salary</span>
              <div style={{ ...kpiValueStyle, color: '#dc2626' }}>
                {!canAccessPayroll ? (
                  <span style={{ fontSize: '0.95rem', color: '#94a3b8' }}>Restricted</span>
                ) : loadingSummary ? (
                  '...'
                ) : (
                  `$${Number(summaryData?.metrics?.pendingSalaryPayments?.totalAmount || 0).toLocaleString()}`
                )}
              </div>
            </div>
            <div style={{ ...kpiIconBox, background: '#fee2e2', color: '#dc2626' }}>
              {canAccessPayroll ? <CreditCard size={18} /> : <Lock size={18} />}
            </div>
          </div>
          <span style={kpiSubtextStyle}>
            {canAccessPayroll ? `${summaryData?.metrics?.pendingSalaryPayments?.count || 0} unpaid payslips` : 'Authorized only'}
          </span>
        </div>

        {/* Card 8: Departments */}
        <div style={kpiCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={kpiLabelStyle}>Departments</span>
              <div style={{ ...kpiValueStyle, color: '#8b5cf6' }}>
                {loadingSummary ? '...' : summaryData?.metrics?.departmentsCount ?? '8'}
              </div>
            </div>
            <div style={{ ...kpiIconBox, background: '#ede9fe', color: '#8b5cf6' }}>
              <Building size={18} />
            </div>
          </div>
          <span style={kpiSubtextStyle}>Hospital operational units</span>
        </div>
      </div>

      {/* 3. Category Tabs & Sub-report Navigation */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        {/* Main Category Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '0.4rem',
            overflowX: 'auto',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            const isProtected = cat.isProtected && !canAccessPayroll;

            return (
              <button
                key={cat.id}
                onClick={() => handleSelectCategory(cat.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.55rem 0.95rem',
                  borderRadius: '8px',
                  fontSize: '0.825rem',
                  fontWeight: isActive ? 600 : 500,
                  border: isActive ? '1px solid #0891b2' : '1px solid transparent',
                  background: isActive ? '#f0fdfa' : '#ffffff',
                  color: isActive ? '#0891b2' : '#64748b',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease',
                }}
              >
                <Icon size={15} />
                <span>{cat.name}</span>
                {isProtected && <Lock size={12} color="#94a3b8" />}
              </button>
            );
          })}
        </div>

        {/* Sub-Reports Selector */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginTop: '0.85rem',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase' }}>
            Sub-Reports:
          </span>
          {currentCategoryObj?.subReports.map((sub) => {
            const isSubActive = activeReport === sub.id;
            return (
              <button
                key={sub.id}
                onClick={() => handleSelectSubReport(sub.id)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: isSubActive ? 600 : 500,
                  border: isSubActive ? '1px solid #0891b2' : '1px solid #e2e8f0',
                  background: isSubActive ? '#0891b2' : '#ffffff',
                  color: isSubActive ? '#ffffff' : '#475569',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {sub.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Custom Report Builder Drawer/Panel (Optional) */}
      {showBuilder && reportData?.records && reportData.records.length > 0 && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #0891b2',
            padding: '1.25rem',
            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Sliders size={16} color="#0891b2" />
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600, color: '#0f172a' }}>
                Custom Report Builder — Column Selection
              </h3>
            </div>
            <button
              onClick={() => setShowBuilder(false)}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
            >
              <X size={16} />
            </button>
          </div>
          <p style={{ margin: '0 0 1rem 0', fontSize: '0.8rem', color: '#64748b' }}>
            Select only the specific fields you wish to include in this report view and export. Unauthorized fields are automatically excluded.
          </p>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            {Object.keys(reportData.records[0]).map((col) => {
              const isChecked = selectedColumns.length === 0 || selectedColumns.includes(col);
              return (
                <label
                  key={col}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.3rem 0.6rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: isChecked ? '#f0fdfa' : '#ffffff',
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedColumns([...selectedColumns, col]);
                      } else {
                        const baseCols = selectedColumns.length === 0 ? Object.keys(reportData.records[0]) : selectedColumns;
                        setSelectedColumns(baseCols.filter((c) => c !== col));
                      }
                    }}
                  />
                  <span style={{ textTransform: 'capitalize' }}>{col.replace(/([A-Z])/g, ' $1')}</span>
                </label>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              onClick={() => {
                setSelectedColumns([]);
                fetchReport();
              }}
              style={{
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '6px',
                padding: '0.4rem 0.75rem',
                fontSize: '0.8rem',
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              Reset Columns
            </button>
            <button
              onClick={() => {
                fetchReport();
                setShowBuilder(false);
              }}
              style={{
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                padding: '0.4rem 0.85rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Apply Column Filter
            </button>
          </div>
        </div>
      )}

      {/* 5. Chart / Analytics Visualization Section (if available) */}
      {reportData?.charts && Object.keys(reportData.charts).length > 0 && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <TrendingUp size={16} color="#0891b2" />
            <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600, color: '#0f172a' }}>
              Analytical Visualizations & Distribution
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
            {/* Status Breakdown Bar visualization */}
            {reportData.charts.statusDistribution && (
              <div style={{ border: '1px solid #f1f5f9', borderRadius: '8px', padding: '1rem', background: '#fafafa' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '0.75rem' }}>
                  Workforce Status Breakdown
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {reportData.charts.statusDistribution.map((item) => (
                    <div key={item.name} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}>
                      <span style={{ width: '70px', color: '#64748b' }}>{item.name}:</span>
                      <div style={{ flexGrow: 1, background: '#e2e8f0', height: '8px', borderRadius: '4px', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.min(100, (item.value / Math.max(1, reportData.recordsCount)) * 100)}%`,
                            background: item.color || '#0891b2',
                            height: '100%',
                          }}
                        />
                      </div>
                      <span style={{ width: '35px', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Department Share Chips */}
            {reportData.charts.departmentShare && (
              <div style={{ border: '1px solid #f1f5f9', borderRadius: '8px', padding: '1rem', background: '#fafafa' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '0.75rem' }}>
                  Department Headcount Share
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {reportData.charts.departmentShare.slice(0, 5).map((d) => (
                    <div key={d.name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                      <span style={{ color: '#334155' }}>{d.name}</span>
                      <span style={{ fontWeight: 600, color: '#0891b2' }}>
                        {d.value} ({d.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Daily Timeline */}
            {reportData.charts.dailyTimeline && (
              <div style={{ border: '1px solid #f1f5f9', borderRadius: '8px', padding: '1rem', background: '#fafafa' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '0.75rem' }}>
                  Daily Attendance Volume
                </span>
                <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'flex-end', height: '80px', paddingTop: '10px' }}>
                  {reportData.charts.dailyTimeline.slice(-10).map((d) => (
                    <div
                      key={d.date}
                      title={`${d.date}: ${d.present} present`}
                      style={{
                        flex: 1,
                        background: '#0891b2',
                        height: `${Math.min(100, Math.max(15, d.present * 8))}px`,
                        borderRadius: '3px',
                      }}
                    />
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#94a3b8', marginTop: '0.35rem' }}>
                  <span>Past days</span>
                  <span>Latest</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. Active Report Master Data Table */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              {reportData?.title || currentSubReportObj?.name || 'Report Records'}
            </h2>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
              {reportData?.periodLabel ? `Reporting Period: ${reportData.periodLabel} • ` : ''}
              {reportData?.pagination?.total ?? 0} total records found
            </span>
          </div>

          {/* Page Limit Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: '#64748b' }}>
            <span>Rows per page:</span>
            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              style={{
                padding: '0.25rem 0.5rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.78rem',
                background: '#ffffff',
              }}
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>

        {/* Loading Spinner */}
        {loadingReport ? (
          <div style={{ textAlign: 'center', padding: '3.5rem', color: '#64748b' }}>
            <RefreshCw className="animate-spin" size={26} style={{ margin: '0 auto 0.6rem auto', color: '#0891b2' }} />
            <p style={{ margin: 0, fontSize: '0.875rem' }}>Compiling report data from database...</p>
          </div>
        ) : errorMessage ? (
          <div
            style={{
              padding: '2rem',
              textAlign: 'center',
              color: '#b91c1c',
              background: '#fef2f2',
              borderRadius: '8px',
              border: '1px solid #fecaca',
            }}
          >
            <AlertCircle size={28} style={{ margin: '0 auto 0.5rem auto' }} />
            <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '0.95rem' }}>Report Generation Notice</h4>
            <p style={{ margin: 0, fontSize: '0.825rem' }}>{errorMessage}</p>
          </div>
        ) : reportData?.records && reportData.records.length > 0 ? (
          <div>
            <div style={{ overflowX: 'auto', maxHeight: '550px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.825rem' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#475569', textAlign: 'left', background: '#f8fafc' }}>
                    {Object.keys(reportData.records[0]).map((col) => (
                      <th
                        key={col}
                        style={{
                          padding: '0.65rem 0.75rem',
                          textTransform: 'capitalize',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {col.replace(/([A-Z])/g, ' $1')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reportData.records.map((row, idx) => (
                    <tr
                      key={idx}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: idx % 2 === 0 ? '#ffffff' : '#fafafa',
                      }}
                    >
                      {Object.keys(row).map((k) => (
                        <td
                          key={k}
                          style={{
                            padding: '0.6rem 0.75rem',
                            color: '#334155',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {renderBadge(row[k], k)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {reportData.pagination && reportData.pagination.totalPages > 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '1.25rem',
                  paddingTop: '0.75rem',
                  borderTop: '1px solid #f1f5f9',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Showing {(page - 1) * limit + 1} to{' '}
                  {Math.min(page * limit, reportData.pagination.total)} of {reportData.pagination.total} records
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      padding: '0.35rem 0.65rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      background: page <= 1 ? '#f8fafc' : '#ffffff',
                      color: page <= 1 ? '#94a3b8' : '#334155',
                      cursor: page <= 1 ? 'not-allowed' : 'pointer',
                      fontSize: '0.78rem',
                    }}
                  >
                    <ChevronLeft size={14} />
                    <span>Previous</span>
                  </button>

                  <span style={{ padding: '0 0.5rem', fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                    Page {page} of {reportData.pagination.totalPages}
                  </span>

                  <button
                    onClick={() => setPage((p) => Math.min(reportData.pagination.totalPages, p + 1))}
                    disabled={page >= reportData.pagination.totalPages}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      padding: '0.35rem 0.65rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      background: page >= reportData.pagination.totalPages ? '#f8fafc' : '#ffffff',
                      color: page >= reportData.pagination.totalPages ? '#94a3b8' : '#334155',
                      cursor: page >= reportData.pagination.totalPages ? 'not-allowed' : 'pointer',
                      fontSize: '0.78rem',
                    }}
                  >
                    <span>Next</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '3.5rem', color: '#94a3b8' }}>
            <FileSpreadsheet size={40} style={{ margin: '0 auto 0.75rem auto', color: '#cbd5e1' }} />
            <h3 style={{ margin: '0 0 0.25rem 0', color: '#475569', fontSize: '1rem', fontWeight: 600 }}>
              No Records Found
            </h3>
            <p style={{ margin: 0, fontSize: '0.85rem' }}>
              No data matches your current filter parameters. Try expanding your date range or clearing department filters.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// Styling Constants
const kpiCardStyle = {
  background: '#ffffff',
  borderRadius: '12px',
  border: '1px solid #e2e8f0',
  padding: '1.1rem',
  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
};

const kpiLabelStyle = {
  display: 'block',
  fontSize: '0.75rem',
  fontWeight: 600,
  color: '#64748b',
  textTransform: 'uppercase',
  letterSpacing: '0.025em',
};

const kpiValueStyle = {
  fontSize: '1.45rem',
  fontWeight: 700,
  color: '#0f172a',
  marginTop: '0.2rem',
};

const kpiSubtextStyle = {
  display: 'block',
  fontSize: '0.72rem',
  color: '#94a3b8',
  marginTop: '0.5rem',
};

const kpiIconBox = {
  width: '36px',
  height: '36px',
  borderRadius: '8px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};
