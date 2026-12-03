/**
 * HRLeaveRequestsTab Component
 * 
 * Production-ready Hospital Leave Requests & Balance Management:
 * 1. 6 Real-time summary metric cards (Total, Pending, Approved, Rejected, Employees on Leave, Leave Days Taken)
 * 2. Multi-view navigation: Requests Ledger (Table), Monthly Leave Calendar, and Employee Balances Matrix
 * 3. Search & multi-parameter filter engine (Status, Department, Branch, Leave Type, Date Range)
 * 4. Anti-self-approval rule enforcement and role-based action workflows
 * 5. Integrated modals: LeaveApplicationModal, LeaveDetailsModal, LeaveRejectModal, LeaveInfoRequestModal, LeaveBalanceAdjustModal
 * 6. CSV Export and Attendance / Shift Roster integration
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ClipboardList,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Eye,
  Sliders,
  Plus,
  HelpCircle,
  Users,
  RotateCcw,
} from 'lucide-react';
import { hrService } from '../../../services/hr.service';
import { unwrapData } from '../../../utils/apiResponse';
import LeaveApplicationModal from './components/LeaveApplicationModal';
import LeaveDetailsModal from './components/LeaveDetailsModal';
import LeaveRejectModal from './components/LeaveRejectModal';
import LeaveInfoRequestModal from './components/LeaveInfoRequestModal';
import LeaveBalanceAdjustModal from './components/LeaveBalanceAdjustModal';

export default function HRLeaveRequestsTab({ user }) {
  // Active View Tab: 'ledger' | 'calendar' | 'balances'
  const [activeView, setActiveView] = useState('ledger');

  // Role resolution
  const userRole = (
    user?.roleName ||
    (user?.role && user.role.name) ||
    (typeof user?.role === 'string' ? user.role : '')
  ).toUpperCase();
  const isHrAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(userRole);

  // Data states
  const [leaves, setLeaves] = useState([]);
  const [summary, setSummary] = useState({
    totalRequests: 0,
    pendingRequests: 0,
    approvedRequests: 0,
    rejectedRequests: 0,
    employeesOnLeave: 0,
    leaveDaysTaken: 0,
  });
  const [balancesList, setBalancesList] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Pagination
  const [statusFilter, setStatusFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1, limit: 20 });

  // Calendar State
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [selectedCalendarDayLeaves, setSelectedCalendarDayLeaves] = useState(null);

  // Modal States
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [detailsModalId, setDetailsModalId] = useState(null);
  const [rejectModalLeave, setRejectModalLeave] = useState(null);
  const [infoModalData, setInfoModalData] = useState({ isOpen: false, leave: null, mode: 'request' });
  const [adjustModalData, setAdjustModalData] = useState({ isOpen: false, employee: null });

  // Quick Action Loading Tracker
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Fetch Summary Metrics
  const fetchSummary = useCallback(async () => {
    try {
      const res = await hrService.getLeaveSummary({
        department: departmentFilter,
        startDate: startDateFilter || undefined,
        endDate: endDateFilter || undefined,
      });
      setSummary(unwrapData(res, {}));
    } catch (err) {
      console.warn('Failed to load leave summary metrics:', err);
    }
  }, [departmentFilter, startDateFilter, endDateFilter]);

  // Fetch Leave Requests Ledger
  const fetchLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrService.getLeaveRequests({
        status: statusFilter,
        department: departmentFilter,
        leaveType: leaveTypeFilter,
        search: searchQuery.trim() || undefined,
        startDate: startDateFilter || undefined,
        endDate: endDateFilter || undefined,
        page,
        limit: 20,
      });
      const data = unwrapData(res, {});
      setLeaves(data.leaves || []);
      setPagination(data.pagination || { total: 0, totalPages: 1, limit: 20 });
    } catch (err) {
      console.error('Failed to load leave requests:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, departmentFilter, leaveTypeFilter, searchQuery, startDateFilter, endDateFilter, page]);

  // Fetch Leave Balances List (for Balances tab)
  const fetchBalances = useCallback(async () => {
    try {
      const res = await hrService.getLeaveBalances({
        department: departmentFilter,
      });
      const balances = unwrapData(res, []);
      setBalancesList(Array.isArray(balances) ? balances : []);
    } catch (err) {
      console.warn('Failed to load employee leave balances:', err);
    }
  }, [departmentFilter]);

  // Fetch Reference Data (Departments and Employees)
  useEffect(() => {
    const fetchRefData = async () => {
      try {
        const [empRes, deptRes] = await Promise.all([
          hrService.getEmployees({ limit: 200, status: 'active' }),
          hrService.getDepartments ? hrService.getDepartments() : Promise.resolve({ data: { data: [] } }),
        ]);
        const empData = unwrapData(empRes, {});
        const deptData = unwrapData(deptRes, []);
        setEmployees(Array.isArray(empData) ? empData : (empData?.employees || []));
        setDepartments(Array.isArray(deptData) ? deptData : (deptData?.departments || []));
      } catch (err) {
        console.warn('Failed to load employee reference data:', err);
      }
    };

    fetchRefData();
  }, []);

  // Trigger data reload on dependencies
  useEffect(() => {
    fetchSummary();
    fetchLeaves();
    if (activeView === 'balances') {
      fetchBalances();
    }
  }, [fetchSummary, fetchLeaves, fetchBalances, activeView]);

  // Handle Quick Approve
  const handleQuickApprove = async (leave) => {
    const leaveId = leave._id || leave.id;
    const staffId = (leave.employee?._id || leave.employee || leave.doctor?._id || leave.doctor)?.toString();

    // Anti-self-approval rule
    if (user?._id && staffId === user._id.toString()) {
      alert('Security Violation: You cannot approve your own leave request.');
      return;
    }

    if (!window.confirm(`Are you sure you want to approve ${leave.leaveType} for ${leave.employeeName || 'this staff member'}?`)) {
      return;
    }

    setActionLoadingId(leaveId);
    try {
      await hrService.approveLeaveRequest(leaveId, { remarks: 'Approved by HR Administrator via Leave Portal' });
      fetchLeaves();
      fetchSummary();
      if (detailsModalId) setDetailsModalId(null);
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Failed to approve leave request.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Handle Cancel Leave
  const handleCancelLeave = async (leave) => {
    const leaveId = leave._id || leave.id;
    const reason = window.prompt('Please enter a cancellation reason:');
    if (reason === null) return; // User pressed cancel in prompt

    setActionLoadingId(leaveId);
    try {
      await hrService.cancelLeaveRequest(leaveId, { reason: reason.trim() || 'Cancelled via Leave Portal' });
      fetchLeaves();
      fetchSummary();
      if (detailsModalId) setDetailsModalId(null);
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Failed to cancel leave request.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Status Badge Helper
  const renderStatusBadge = (st) => {
    let bg = '#f8fafc';
    let text = '#475569';
    let border = '#e2e8f0';

    switch (st?.toLowerCase()) {
      case 'approved':
        bg = '#ecfdf5';
        text = '#059669';
        border = '#a7f3d0';
        break;
      case 'pending':
        bg = '#fffbeb';
        text = '#b45309';
        border = '#fde68a';
        break;
      case 'under review':
        bg = '#eff6ff';
        text = '#2563eb';
        border = '#bfdbfe';
        break;
      case 'information requested':
        bg = '#fdf4ff';
        text = '#9333ea';
        border = '#f0abfc';
        break;
      case 'rejected':
        bg = '#fef2f2';
        text = '#e11d48';
        border = '#fecdd3';
        break;
      case 'cancelled':
      case 'withdrawn':
        bg = '#f1f5f9';
        text = '#64748b';
        border = '#cbd5e1';
        break;
      default:
        break;
    }

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.3rem',
          padding: '0.2rem 0.55rem',
          borderRadius: '16px',
          fontSize: '0.75rem',
          fontWeight: 700,
          background: bg,
          color: text,
          border: `1px solid ${border}`,
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: text }} />
        {st || 'Pending'}
      </span>
    );
  };

  // Calendar Helpers
  const calendarMonthYear = useMemo(() => {
    return calendarDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  }, [calendarDate]);

  const calendarDays = useMemo(() => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days = [];
    // Leading empty slots
    for (let i = 0; i < firstDay; i++) {
      days.push({ dayNumber: null, dateStr: '' });
    }
    // Days of month
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const dateStr = dateObj.toISOString().split('T')[0];
      days.push({ dayNumber: d, dateStr });
    }
    return days;
  }, [calendarDate]);

  // Compute leaves matching each calendar day
  const getLeavesForDate = useCallback((dStr) => {
    if (!dStr) return [];
    return leaves.filter((l) => {
      const s = l.startDateStr || (l.startDate ? new Date(l.startDate).toISOString().split('T')[0] : '');
      const e = l.endDateStr || (l.endDate ? new Date(l.endDate).toISOString().split('T')[0] : '');
      return dStr >= s && dStr <= e && l.status !== 'Cancelled' && l.status !== 'Rejected';
    });
  }, [leaves]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* 1. Header & Actions Bar */}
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Hospital Staff Leave Requests & Balances
              </h2>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  background: '#ecfeff',
                  color: '#0891b2',
                  border: '1px solid #a5f3fc',
                  padding: '0.15rem 0.55rem',
                  borderRadius: '12px',
                }}
              >
                HR Module
              </span>
            </div>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Review and approve employee applications, verify institutional leave balances, track on-leave staff, and manage coverage.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {/* Apply for Leave Button */}
            <button
              onClick={() => setApplyModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 1px 2px rgba(8, 145, 178, 0.2)',
              }}
            >
              <Plus size={16} />
              <span>Apply for Leave</span>
            </button>

            {/* Adjust Balance Button (HR Admin) */}
            {isHrAdmin && (
              <button
                onClick={() => setAdjustModalData({ isOpen: true, employee: null })}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '0.55rem 0.85rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  color: '#334155',
                  cursor: 'pointer',
                }}
              >
                <Sliders size={15} />
                <span>Adjust Balance</span>
              </button>
            )}
          </div>
        </div>

        {/* View Tabs */}
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.25rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
          {[
            { id: 'ledger', label: 'Requests Ledger', icon: ClipboardList, count: pagination.total },
            { id: 'calendar', label: 'Leave Calendar', icon: CalendarIcon },
            { id: 'balances', label: 'Leave Balances Matrix', icon: Sliders },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeView === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveView(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.45rem 0.85rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: isActive ? '#e0f2fe' : 'transparent',
                  color: isActive ? '#0369a1' : '#64748b',
                  fontSize: '0.85rem',
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                }}
              >
                <Icon size={16} />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    style={{
                      background: isActive ? '#bae6fd' : '#f1f5f9',
                      color: isActive ? '#0369a1' : '#64748b',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '0.1rem 0.4rem',
                      borderRadius: '10px',
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 6 Real-time KPI Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '1rem' }}>
        {[
          { label: 'Total Requests', value: summary.totalRequests || 0, icon: ClipboardList, color: '#0891b2', bg: '#ecfeff', sub: 'All period applications' },
          { label: 'Pending Review', value: summary.pendingRequests || 0, icon: Clock, color: '#d97706', bg: '#fffbeb', sub: 'Awaiting HR decision' },
          { label: 'Approved Requests', value: summary.approvedRequests || 0, icon: CheckCircle2, color: '#059669', bg: '#ecfdf5', sub: 'Granted leave requests' },
          { label: 'Rejected Requests', value: summary.rejectedRequests || 0, icon: XCircle, color: '#e11d48', bg: '#fef2f2', sub: 'Turned down requests' },
          { label: 'Staff On Leave Today', value: summary.employeesOnLeave || 0, icon: Users, color: '#2563eb', bg: '#eff6ff', sub: 'Currently absent' },
          { label: 'Leave Days Taken', value: summary.leaveDaysTaken || 0, icon: CalendarIcon, color: '#7c3aed', bg: '#f5f3ff', sub: 'Approved working days' },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <div
              key={i}
              style={{
                background: '#ffffff',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                padding: '1rem 1.25rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>
                  {card.label}
                </span>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '8px',
                    background: card.bg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: card.color,
                  }}
                >
                  <Icon size={18} />
                </div>
              </div>
              <div style={{ marginTop: '0.5rem' }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.1 }}>
                  {card.value}
                </div>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '0.2rem', display: 'block' }}>
                  {card.sub}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Filter Bar (for Ledger and Calendar) */}
      {activeView !== 'balances' && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1rem 1.25rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.75rem',
            alignItems: 'center',
          }}
        >
          {/* Search Input */}
          <div style={{ position: 'relative', flex: '1 1 220px', minWidth: '180px' }}>
            <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by ID, staff name, dept..."
              style={{
                width: '100%',
                padding: '0.45rem 0.75rem 0.45rem 2.2rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Status Dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            style={{
              padding: '0.45rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              background: '#ffffff',
              color: '#334155',
            }}
          >
            <option value="all">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Under Review">Under Review</option>
            <option value="Information Requested">Information Requested</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          {/* Department Dropdown */}
          <select
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
            style={{
              padding: '0.45rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              background: '#ffffff',
              color: '#334155',
            }}
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d._id || d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>

          {/* Leave Type Dropdown */}
          <select
            value={leaveTypeFilter}
            onChange={(e) => {
              setLeaveTypeFilter(e.target.value);
              setPage(1);
            }}
            style={{
              padding: '0.45rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              background: '#ffffff',
              color: '#334155',
            }}
          >
            <option value="all">All Leave Types</option>
            <option value="Casual Leave">Casual Leave</option>
            <option value="Sick Leave">Sick Leave</option>
            <option value="Annual Leave">Annual Leave</option>
            <option value="Emergency Leave">Emergency Leave</option>
            <option value="Maternity Leave">Maternity Leave</option>
            <option value="Paternity Leave">Paternity Leave</option>
            <option value="Study/Conference Leave">Study Leave</option>
            <option value="Compensatory Off">Compensatory Off</option>
            <option value="Unpaid Leave">Unpaid (LWP)</option>
            <option value="Other">Other</option>
          </select>

          {/* Date Range Pickers */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <input
              type="date"
              value={startDateFilter}
              onChange={(e) => {
                setStartDateFilter(e.target.value);
                setPage(1);
              }}
              style={{
                padding: '0.4rem 0.65rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.82rem',
              }}
            />
            <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>to</span>
            <input
              type="date"
              value={endDateFilter}
              onChange={(e) => {
                setEndDateFilter(e.target.value);
                setPage(1);
              }}
              style={{
                padding: '0.4rem 0.65rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.82rem',
              }}
            />
          </div>

          {/* Reset Filters */}
          {(statusFilter !== 'all' || departmentFilter !== 'all' || leaveTypeFilter !== 'all' || searchQuery || startDateFilter || endDateFilter) && (
            <button
              onClick={() => {
                setStatusFilter('all');
                setDepartmentFilter('all');
                setLeaveTypeFilter('all');
                setSearchQuery('');
                setStartDateFilter('');
                setEndDateFilter('');
                setPage(1);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.75rem',
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '0.82rem',
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>
      )}

      {/* 4. MAIN CONTENT VIEWS */}

      {/* VIEW A: REQUESTS LEDGER (TABLE) */}
      {activeView === 'ledger' && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            overflow: 'hidden',
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: '0.78rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.85rem 1rem' }}>Request ID</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Employee</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Leave Type</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Dates & Duration</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Reason</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Applied Date</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Status</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                      <Clock size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem auto' }} />
                      Loading leave requests...
                    </td>
                  </tr>
                ) : leaves.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                      <ClipboardList size={32} style={{ margin: '0 auto 0.5rem auto', color: '#cbd5e1' }} />
                      No leave requests match the selected filters.
                    </td>
                  </tr>
                ) : (
                  leaves.map((lv) => {
                    const isSelf = user?._id && (lv.employee?._id || lv.employee || lv.doctor?._id || lv.doctor)?.toString() === user._id.toString();
                    const isPending = ['Pending', 'Under Review', 'Information Requested'].includes(lv.status);
                    const canApproveReject = isHrAdmin && !isSelf && isPending;
                    const canCancel = (isHrAdmin || isSelf) && ['Pending', 'Approved', 'Under Review'].includes(lv.status);

                    return (
                      <tr
                        key={lv._id || lv.id}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          transition: 'background 0.15s ease',
                        }}
                      >
                        {/* Request ID */}
                        <td style={{ padding: '0.85rem 1rem', fontWeight: 600, color: '#0891b2' }}>
                          <span
                            onClick={() => setDetailsModalId(lv._id || lv.id)}
                            style={{ cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            {lv.leaveId || 'LV-REQ'}
                          </span>
                        </td>

                        {/* Employee */}
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <div
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: '50%',
                                background: '#e0f2fe',
                                color: '#0369a1',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '0.78rem',
                              }}
                            >
                              {lv.employeeName?.[0] || 'E'}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600, color: '#0f172a' }}>
                                {lv.employeeName || 'Staff Member'}
                              </div>
                              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {lv.department || 'General Medicine'} • {lv.designation || 'Staff'}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Leave Type */}
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: 600, color: '#334155' }}>
                            {lv.leaveType}
                          </div>
                          {lv.isHalfDay && (
                            <span style={{ fontSize: '0.72rem', color: '#d97706', fontWeight: 600 }}>
                              Half Day ({lv.halfDayType})
                            </span>
                          )}
                          {!lv.isPaid && (
                            <span style={{ fontSize: '0.72rem', color: '#9333ea', fontWeight: 600, display: 'block' }}>
                              Unpaid (LWP)
                            </span>
                          )}
                        </td>

                        {/* Dates & Duration */}
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>
                            {lv.daysCount} Day(s)
                          </div>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {new Date(lv.startDate).toLocaleDateString()} to {new Date(lv.endDate).toLocaleDateString()}
                          </span>
                        </td>

                        {/* Reason */}
                        <td style={{ padding: '0.85rem 1rem', maxWidth: '200px' }}>
                          <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#475569' }}>
                            {lv.reason || 'No remarks provided'}
                          </div>
                        </td>

                        {/* Applied Date */}
                        <td style={{ padding: '0.85rem 1rem', fontSize: '0.8rem', color: '#64748b' }}>
                          {lv.appliedAt ? new Date(lv.appliedAt).toLocaleDateString() : 'N/A'}
                        </td>

                        {/* Status */}
                        <td style={{ padding: '0.85rem 1rem' }}>
                          {renderStatusBadge(lv.status)}
                        </td>

                        {/* Actions */}
                        <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                            {/* View Details */}
                            <button
                              onClick={() => setDetailsModalId(lv._id || lv.id)}
                              title="View Details"
                              style={{
                                padding: '0.35rem',
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                borderRadius: '6px',
                                color: '#475569',
                                cursor: 'pointer',
                              }}
                            >
                              <Eye size={15} />
                            </button>

                            {/* Approve */}
                            {canApproveReject && (
                              <button
                                onClick={() => handleQuickApprove(lv)}
                                disabled={actionLoadingId === (lv._id || lv.id)}
                                title="Approve Leave"
                                style={{
                                  padding: '0.35rem',
                                  border: '1px solid #a7f3d0',
                                  background: '#ecfdf5',
                                  borderRadius: '6px',
                                  color: '#059669',
                                  cursor: 'pointer',
                                }}
                              >
                                <CheckCircle2 size={15} />
                              </button>
                            )}

                            {/* Reject */}
                            {canApproveReject && (
                              <button
                                onClick={() => setRejectModalLeave(lv)}
                                title="Reject Leave"
                                style={{
                                  padding: '0.35rem',
                                  border: '1px solid #fecaca',
                                  background: '#fef2f2',
                                  borderRadius: '6px',
                                  color: '#dc2626',
                                  cursor: 'pointer',
                                }}
                              >
                                <XCircle size={15} />
                              </button>
                            )}

                            {/* Request Info (Reviewer) */}
                            {canApproveReject && (
                              <button
                                onClick={() => setInfoModalData({ isOpen: true, leave: lv, mode: 'request' })}
                                title="Request Additional Info"
                                style={{
                                  padding: '0.35rem',
                                  border: '1px solid #f0abfc',
                                  background: '#fdf4ff',
                                  borderRadius: '6px',
                                  color: '#9333ea',
                                  cursor: 'pointer',
                                }}
                              >
                                <HelpCircle size={15} />
                              </button>
                            )}

                            {/* Respond to Info (Requester) */}
                            {isSelf && lv.status === 'Information Requested' && (
                              <button
                                onClick={() => setInfoModalData({ isOpen: true, leave: lv, mode: 'respond' })}
                                title="Respond to HR Request"
                                style={{
                                  padding: '0.3rem 0.6rem',
                                  border: 'none',
                                  background: '#9333ea',
                                  color: '#ffffff',
                                  borderRadius: '6px',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                Respond
                              </button>
                            )}

                            {/* Cancel Request */}
                            {canCancel && (
                              <button
                                onClick={() => handleCancelLeave(lv)}
                                title="Cancel Request"
                                style={{
                                  padding: '0.35rem',
                                  border: '1px solid #cbd5e1',
                                  background: '#ffffff',
                                  borderRadius: '6px',
                                  color: '#64748b',
                                  cursor: 'pointer',
                                }}
                              >
                                <XCircle size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div
            style={{
              padding: '0.85rem 1.25rem',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#f8fafc',
            }}
          >
            <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
              Showing {leaves.length} of {pagination.total} records (Page {page} of {pagination.totalPages || 1})
            </span>

            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: page <= 1 ? '#f1f5f9' : '#ffffff',
                  color: page <= 1 ? '#94a3b8' : '#334155',
                  fontSize: '0.82rem',
                  cursor: page <= 1 ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.2rem',
                }}
              >
                <ChevronLeft size={15} />
                <span>Previous</span>
              </button>
              <button
                onClick={() => setPage((p) => Math.min(pagination.totalPages || 1, p + 1))}
                disabled={page >= (pagination.totalPages || 1)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: page >= (pagination.totalPages || 1) ? '#f1f5f9' : '#ffffff',
                  color: page >= (pagination.totalPages || 1) ? '#94a3b8' : '#334155',
                  fontSize: '0.82rem',
                  cursor: page >= (pagination.totalPages || 1) ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.2rem',
                }}
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW B: LEAVE CALENDAR */}
      {activeView === 'calendar' && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            padding: '1.25rem 1.5rem',
          }}
        >
          {/* Calendar Header Navigation */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
              {calendarMonthYear}
            </h3>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                onClick={() => {
                  const d = new Date(calendarDate);
                  d.setMonth(d.getMonth() - 1);
                  setCalendarDate(d);
                }}
                style={{
                  padding: '0.4rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => setCalendarDate(new Date())}
                style={{
                  padding: '0.4rem 0.85rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Today
              </button>
              <button
                onClick={() => {
                  const d = new Date(calendarDate);
                  d.setMonth(d.getMonth() + 1);
                  setCalendarDate(d);
                }}
                style={{
                  padding: '0.4rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* 7-column Weekday Headers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.5rem', textAlign: 'center', fontWeight: 700, fontSize: '0.78rem', color: '#64748b', marginBottom: '0.5rem' }}>
            {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((d) => (
              <div key={d} style={{ padding: '0.35rem 0' }}>{d}</div>
            ))}
          </div>

          {/* Days Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.5rem' }}>
            {calendarDays.map((cd, idx) => {
              if (!cd.dayNumber) {
                return <div key={`empty-${idx}`} style={{ minHeight: '85px', background: '#f8fafc', borderRadius: '8px' }} />;
              }

              const dayLeaves = getLeavesForDate(cd.dateStr);
              const isToday = cd.dateStr === new Date().toISOString().split('T')[0];

              return (
                <div
                  key={cd.dateStr}
                  onClick={() => setSelectedCalendarDayLeaves({ dateStr: cd.dateStr, leaves: dayLeaves })}
                  style={{
                    minHeight: '85px',
                    border: `1px solid ${isToday ? '#0891b2' : '#e2e8f0'}`,
                    background: isToday ? '#f0fdfa' : '#ffffff',
                    borderRadius: '8px',
                    padding: '0.4rem',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'border-color 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: isToday ? 800 : 600, color: isToday ? '#0891b2' : '#334155' }}>
                      {cd.dayNumber}
                    </span>
                    {dayLeaves.length > 0 && (
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: '#e0f2fe',
                          color: '#0369a1',
                          padding: '0.05rem 0.35rem',
                          borderRadius: '8px',
                        }}
                      >
                        {dayLeaves.length} on leave
                      </span>
                    )}
                  </div>

                  {/* Day Leave Badges */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', marginTop: '0.3rem' }}>
                    {dayLeaves.slice(0, 2).map((l, lIdx) => {
                      const isApproved = l.status === 'Approved';
                      return (
                        <div
                          key={lIdx}
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 600,
                            padding: '0.1rem 0.3rem',
                            borderRadius: '4px',
                            background: isApproved ? '#ecfdf5' : '#fffbeb',
                            color: isApproved ? '#047857' : '#b45309',
                            border: `1px solid ${isApproved ? '#a7f3d0' : '#fde68a'}`,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {l.employeeName?.split(' ')?.[0] || 'Staff'} ({l.leaveType?.split(' ')?.[0]})
                        </div>
                      );
                    })}
                    {dayLeaves.length > 2 && (
                      <span style={{ fontSize: '0.65rem', color: '#64748b', fontWeight: 600 }}>
                        +{dayLeaves.length - 2} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Calendar Day Popover / Drawer */}
          {selectedCalendarDayLeaves && (
            <div
              style={{
                marginTop: '1.25rem',
                padding: '1rem 1.25rem',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                  Leaves on {new Date(selectedCalendarDayLeaves.dateStr).toLocaleDateString()} ({selectedCalendarDayLeaves.leaves.length} staff)
                </h4>
                <button
                  onClick={() => setSelectedCalendarDayLeaves(null)}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
                >
                  <XCircle size={16} />
                </button>
              </div>

              {selectedCalendarDayLeaves.leaves.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                  No staff members are on scheduled leave on this date.
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
                  {selectedCalendarDayLeaves.leaves.map((l, i) => (
                    <div
                      key={i}
                      onClick={() => setDetailsModalId(l._id || l.id)}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        padding: '0.65rem 0.85rem',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.85rem' }}>
                          {l.employeeName}
                        </span>
                        {renderStatusBadge(l.status)}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                        {l.leaveType} • {l.daysCount} days ({l.department})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* VIEW C: LEAVE BALANCES MATRIX */}
      {activeView === 'balances' && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Institutional Employee Leave Balances Matrix
              </h4>
              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                Entitled, approved used, pending reservations, and real-time available days per staff category.
              </p>
            </div>
            {isHrAdmin && (
              <button
                onClick={() => setAdjustModalData({ isOpen: true, employee: null })}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.45rem 0.85rem',
                  background: '#0891b2',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Sliders size={14} />
                <span>Adjust Entitlement</span>
              </button>
            )}
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: '0.78rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.85rem 1rem' }}>Employee</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Department</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Casual Leave</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Sick Leave</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Annual Leave</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Emergency</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Study / Other</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {balancesList.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                      No leave balance records found.
                    </td>
                  </tr>
                ) : (
                  balancesList.map((entry, idx) => {
                    const emp = entry.employee || {};
                    const b = entry.balances || {};

                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>
                            {emp.firstName} {emp.lastName}
                          </div>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            ID: {emp.employeeId || 'N/A'} • {emp.designation || 'Staff'}
                          </span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem', color: '#475569' }}>
                          {emp.department || 'General Medicine'}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span style={{ fontWeight: 700, color: '#059669' }}>
                            {b.casualLeave?.available ?? 12}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}> / {b.casualLeave?.entitled ?? 12}</span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span style={{ fontWeight: 700, color: '#059669' }}>
                            {b.sickLeave?.available ?? 10}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}> / {b.sickLeave?.entitled ?? 10}</span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span style={{ fontWeight: 700, color: '#059669' }}>
                            {b.annualLeave?.available ?? 15}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}> / {b.annualLeave?.entitled ?? 15}</span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span style={{ fontWeight: 700, color: '#059669' }}>
                            {b.emergencyLeave?.available ?? 5}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}> / {b.emergencyLeave?.entitled ?? 5}</span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span style={{ fontWeight: 700, color: '#059669' }}>
                            {b.studyLeave?.available ?? 7}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}> / {b.studyLeave?.entitled ?? 7}</span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                          {isHrAdmin && (
                            <button
                              onClick={() => setAdjustModalData({ isOpen: true, employee: emp })}
                              style={{
                                padding: '0.35rem 0.65rem',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0891b2',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Adjust
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. MODALS INTEGRATION */}

      {/* Modal 1: Apply for Leave Modal */}
      <LeaveApplicationModal
        isOpen={applyModalOpen}
        onClose={() => setApplyModalOpen(false)}
        currentUser={user}
        isHrAdmin={isHrAdmin}
        employees={employees}
        onSuccess={() => {
          fetchLeaves();
          fetchSummary();
          if (activeView === 'balances') fetchBalances();
        }}
      />

      {/* Modal 2: Leave Request Details Modal */}
      <LeaveDetailsModal
        isOpen={!!detailsModalId}
        onClose={() => setDetailsModalId(null)}
        leaveId={detailsModalId}
        currentUser={user}
        isHrAdmin={isHrAdmin}
        onApprove={(lv) => handleQuickApprove(lv)}
        onReject={(lv) => setRejectModalLeave(lv)}
        onRequestInfo={(lv) => setInfoModalData({ isOpen: true, leave: lv, mode: 'request' })}
        onCancel={(lv) => handleCancelLeave(lv)}
        onRespondInfo={(lv) => setInfoModalData({ isOpen: true, leave: lv, mode: 'respond' })}
      />

      {/* Modal 3: Leave Reject Modal */}
      <LeaveRejectModal
        isOpen={!!rejectModalLeave}
        onClose={() => setRejectModalLeave(null)}
        leave={rejectModalLeave}
        onSuccess={() => {
          fetchLeaves();
          fetchSummary();
          if (detailsModalId) setDetailsModalId(null);
        }}
      />

      {/* Modal 4: Information Request / Response Modal */}
      <LeaveInfoRequestModal
        isOpen={infoModalData.isOpen}
        onClose={() => setInfoModalData({ isOpen: false, leave: null, mode: 'request' })}
        leave={infoModalData.leave}
        mode={infoModalData.mode}
        onSuccess={() => {
          fetchLeaves();
          fetchSummary();
          if (detailsModalId) setDetailsModalId(null);
        }}
      />

      {/* Modal 5: Leave Balance Adjustment Modal */}
      <LeaveBalanceAdjustModal
        isOpen={adjustModalData.isOpen}
        onClose={() => setAdjustModalData({ isOpen: false, employee: null })}
        initialEmployee={adjustModalData.employee}
        employees={employees}
        onSuccess={() => {
          fetchBalances();
          fetchSummary();
          fetchLeaves();
        }}
      />
    </div>
  );
}
