/**
 * HR Shift Rosters Tab – Complete End-to-End Implementation
 * 
 * Provides comprehensive hospital workforce shift management:
 * 1.  8 Real-time Roster Summary Cards
 * 2.  Weekly, Daily, Monthly, List, Department Coverage, Shifts, and Swap views
 * 3.  Shift conflict detection (duplicate assignments, leave conflicts, overlaps)
 * 4.  Shift creation & editing (timings, breaks, grace periods, overnight, quotas)
 * 5.  Roster period lifecycle (draft -> published -> archived)
 * 6.  Recurring schedule generation & bulk duty assignment
 * 7.  Shift swap / change request workflow and supervisor approvals
 * 8.  CSV export and department staffing coverage analysis
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  Clock,
  PlusCircle,
  RefreshCw,
  Users,
  AlertCircle,
  Layers,
  Edit2,
  UserPlus,
  ArrowRightLeft,
  Search,
  ChevronLeft,
  ChevronRight,
  Trash2,
  ShieldAlert,
  Sun,
  Sunset,
  Moon,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import { hrService } from '../../../services/hr.service';
import { unwrapData, triggerBlobDownload } from '../../../utils/apiResponse';
import ShiftConfigModal from './components/ShiftConfigModal';
import RosterCreateModal from './components/RosterCreateModal';
import ShiftAssignmentModal from './components/ShiftAssignmentModal';
import RecurringScheduleModal from './components/RecurringScheduleModal';
import ShiftSwapModal from './components/ShiftSwapModal';

export default function HRShiftRostersTab({ user }) {
  // Check HR administrative privileges
  const isHR = useMemo(() => {
    const r = (
      user?.roleName ||
      (user?.role && user.role.name) ||
      (typeof user?.role === 'string' ? user.role : '')
    ).toUpperCase();
    return ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'HR_STAFF'].includes(r);
  }, [user]);

  // View state
  const [viewMode, setViewMode] = useState('weekly'); // 'weekly' | 'daily' | 'monthly' | 'list' | 'coverage' | 'shifts' | 'swaps'
  const [loading, setLoading] = useState(true);

  // Date selection state
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [dateRange, setDateRange] = useState(() => {
    const today = new Date();
    const startOfWeek = new Date(today);
    const day = today.getDay();
    const diff = today.getDate() - day + (day === 0 ? -6 : 1); // Monday start
    startOfWeek.setDate(diff);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 6);
    return {
      startDateStr: startOfWeek.toISOString().split('T')[0],
      endDateStr: endOfWeek.toISOString().split('T')[0],
    };
  });

  // Filter state
  const [department, setDepartment] = useState('all');
  const [branch, _setBranch] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, _setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Data state
  const [summary, setSummary] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [_rosters, setRosters] = useState([]);
  const [activeRoster, setActiveRoster] = useState(null);
  const [coverageData, setCoverageData] = useState([]);
  const [swapRequests, setSwapRequests] = useState([]);
  const [employees, setEmployees] = useState([]);

  // Modals state
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);

  const [isRosterModalOpen, setIsRosterModalOpen] = useState(false);

  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignInitialShiftId, setAssignInitialShiftId] = useState('');
  const [assignInitialDateStr, setAssignInitialDateStr] = useState('');

  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);

  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false);
  const [swapTargetAssignment, setSwapTargetAssignment] = useState(null);
  const [reviewingSwapRequest, setReviewingSwapRequest] = useState(null);

  // Fetch Summary Cards
  const fetchSummary = useCallback(async () => {
    try {
      const res = await hrService.getRosterSummary({
        startDateStr: dateRange.startDateStr,
        endDateStr: dateRange.endDateStr,
        department,
        branch,
      });
      setSummary(unwrapData(res, null));
    } catch (err) {
      console.error('Failed to load roster summary:', err);
    }
  }, [dateRange, department, branch]);

  // Fetch Shifts
  const fetchShifts = useCallback(async () => {
    try {
      const res = await hrService.getShifts({ department, branch });
      const sData = unwrapData(res, []);
      setShifts(Array.isArray(sData) ? sData : (sData?.shifts || []));
    } catch (err) {
      console.error('Failed to load shifts:', err);
    }
  }, [department, branch]);

  // Fetch Rosters
  const fetchRosters = useCallback(async () => {
    try {
      const res = await hrService.getRosters({ department, branch });
      const rData = unwrapData(res, {});
      const rList = Array.isArray(rData) ? rData : (rData?.rosters || []);
      setRosters(rList);
      // Pick first matching or published roster as active
      if (rList.length > 0 && !activeRoster) {
        const found = rList.find((r) => r.status === 'published') || rList[0];
        setActiveRoster(found);
      }
    } catch (err) {
      console.error('Failed to load rosters:', err);
    }
  }, [department, branch, activeRoster]);

  // Fetch Assignments
  const fetchAssignments = useCallback(async () => {
    try {
      const params = {
        department,
        branch,
        shiftCategory: categoryFilter,
        status: statusFilter,
      };

      if (viewMode === 'daily') {
        params.dateStr = selectedDate.toISOString().split('T')[0];
      } else {
        params.startDateStr = dateRange.startDateStr;
        params.endDateStr = dateRange.endDateStr;
      }

      if (!isHR) {
        params.mySchedule = 'true';
      }

      const res = await hrService.getShiftAssignments(params);
      const aData = unwrapData(res, []);
      setAssignments(Array.isArray(aData) ? aData : (aData?.assignments || []));
    } catch (err) {
      console.error('Failed to load shift assignments:', err);
    }
  }, [department, branch, categoryFilter, statusFilter, viewMode, selectedDate, dateRange, isHR]);

  // Fetch Coverage
  const fetchCoverage = useCallback(async () => {
    try {
      const targetDate = selectedDate.toISOString().split('T')[0];
      const res = await hrService.getDepartmentCoverage({
        dateStr: targetDate,
        department,
        branch,
      });
      const cData = unwrapData(res, {});
      setCoverageData(Array.isArray(cData) ? cData : (cData?.coverage || []));
    } catch (err) {
      console.error('Failed to load department coverage:', err);
    }
  }, [selectedDate, department, branch]);

  // Fetch Swap Requests
  const fetchSwapRequests = useCallback(async () => {
    try {
      const res = await hrService.getShiftSwapRequests({});
      const swData = unwrapData(res, []);
      setSwapRequests(Array.isArray(swData) ? swData : (swData?.requests || []));
    } catch (err) {
      console.error('Failed to load swap requests:', err);
    }
  }, []);

  // Fetch Employees for assignment modals
  const fetchEmployees = useCallback(async () => {
    try {
      const res = await hrService.getEmployees({ limit: 100, status: 'active' });
      const eData = unwrapData(res, {});
      setEmployees(Array.isArray(eData) ? eData : (eData?.employees || []));
    } catch (err) {
      console.error('Failed to load employees:', err);
    }
  }, []);

  // Combined Refresh
  const refreshAll = useCallback(async () => {
    setLoading(true);
    await Promise.all([
      fetchSummary(),
      fetchShifts(),
      fetchRosters(),
      fetchAssignments(),
      fetchCoverage(),
      fetchSwapRequests(),
      fetchEmployees(),
    ]);
    setLoading(false);
  }, [fetchSummary, fetchShifts, fetchRosters, fetchAssignments, fetchCoverage, fetchSwapRequests, fetchEmployees]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Navigate date range
  const handlePrevRange = () => {
    const cur = new Date(selectedDate);
    if (viewMode === 'daily') {
      cur.setDate(cur.getDate() - 1);
    } else if (viewMode === 'monthly') {
      cur.setMonth(cur.getMonth() - 1);
    } else {
      cur.setDate(cur.getDate() - 7);
    }
    updateDateContext(cur);
  };

  const handleNextRange = () => {
    const cur = new Date(selectedDate);
    if (viewMode === 'daily') {
      cur.setDate(cur.getDate() + 1);
    } else if (viewMode === 'monthly') {
      cur.setMonth(cur.getMonth() + 1);
    } else {
      cur.setDate(cur.getDate() + 7);
    }
    updateDateContext(cur);
  };

  const handleToday = () => {
    updateDateContext(new Date());
  };

  const updateDateContext = (dateObj) => {
    setSelectedDate(dateObj);
    const startOfWeek = new Date(dateObj);
    const day = dateObj.getDay();
    const diff = dateObj.getDate() - day + (day === 0 ? -6 : 1);
    startOfWeek.setDate(diff);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 6);

    setDateRange({
      startDateStr: startOfWeek.toISOString().split('T')[0],
      endDateStr: endOfWeek.toISOString().split('T')[0],
    });
  };

  // Publish Active Roster
  const handlePublishActiveRoster = async () => {
    if (!activeRoster) return;
    if (!window.confirm(`Publish roster "${activeRoster.title}" and notify scheduled staff?`)) return;
    try {
      await hrService.publishRoster(activeRoster._id);
      alert('Roster published successfully! Staff members have been notified.');
      refreshAll();
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to publish roster.');
    }
  };

  // Delete / Cancel Assignment
  const handleDeleteAssignment = async (asgId) => {
    if (!window.confirm('Are you sure you want to cancel this shift duty assignment?')) return;
    try {
      await hrService.deleteShiftAssignment(asgId);
      refreshAll();
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to cancel shift assignment.');
    }
  };

  // Export CSV
  const _handleExportCSV = async () => {
    try {
      const res = await hrService.exportRoster({
        startDateStr: dateRange.startDateStr,
        endDateStr: dateRange.endDateStr,
        department,
        branch,
      });
      triggerBlobDownload(
        res,
        `shift_roster_${dateRange.startDateStr}_to_${dateRange.endDateStr}.csv`,
        'text/csv;charset=utf-8;'
      );
    } catch {
      alert('Failed to export shift roster.');
    }
  };

  // Open Swap Modal for employee assignment
  const handleOpenSwapModal = (asg) => {
    setSwapTargetAssignment(asg);
    setReviewingSwapRequest(null);
    setIsSwapModalOpen(true);
  };

  // Open Swap Review Modal for HR
  const handleOpenSwapReview = (req) => {
    setReviewingSwapRequest(req);
    setSwapTargetAssignment(null);
    setIsSwapModalOpen(true);
  };

  // Filtered assignments by search input
  const filteredAssignments = useMemo(() => {
    if (!searchQuery.trim()) return assignments;
    const q = searchQuery.toLowerCase();
    return assignments.filter((a) => {
      const name = a.employee ? `${a.employee.firstName} ${a.employee.lastName}`.toLowerCase() : '';
      const empId = (a.employee?.employeeId || '').toLowerCase();
      const sName = (a.shiftName || '').toLowerCase();
      const sCode = (a.shiftCode || '').toLowerCase();
      return name.includes(q) || empId.includes(q) || sName.includes(q) || sCode.includes(q);
    });
  }, [assignments, searchQuery]);

  // Days array for current week
  const weekDays = useMemo(() => {
    const list = [];
    const cur = new Date(dateRange.startDateStr + 'T00:00:00');
    for (let i = 0; i < 7; i++) {
      const dStr = cur.toISOString().split('T')[0];
      const dayName = cur.toLocaleDateString('en-US', { weekday: 'short' });
      const dateNum = cur.getDate();
      list.push({ dateStr: dStr, dayName, dateNum, isToday: dStr === new Date().toISOString().split('T')[0] });
      cur.setDate(cur.getDate() + 1);
    }
    return list;
  }, [dateRange]);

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
                Hospital Shift Rosters & Scheduling
              </h2>
              {activeRoster && (
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '0.2rem 0.55rem',
                    borderRadius: '20px',
                    textTransform: 'uppercase',
                    background: activeRoster.status === 'published' ? '#dcfce7' : '#fef3c7',
                    color: activeRoster.status === 'published' ? '#15803d' : '#b45309',
                    border: activeRoster.status === 'published' ? '1px solid #bbf7d0' : '1px solid #fde68a',
                  }}
                >
                  {activeRoster.status} Roster
                </span>
              )}
            </div>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Manage clinical 24/7 department staffing, doctor/nurse shift rotations, conflict-safe duty assignments, and peer swaps.
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isHR && (
              <>
                <button
                  onClick={() => setIsRosterModalOpen(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    background: '#0891b2',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.5rem 0.85rem',
                    fontSize: '0.825rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Calendar size={15} />
                  <span>Create Roster</span>
                </button>

                <button
                  onClick={() => {
                    setAssignInitialShiftId('');
                    setAssignInitialDateStr('');
                    setIsAssignModalOpen(true);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    background: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.5rem 0.85rem',
                    fontSize: '0.825rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <UserPlus size={15} />
                  <span>Assign Shift</span>
                </button>

                <button
                  onClick={() => setIsRecurringModalOpen(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '0.5rem 0.85rem',
                    fontSize: '0.825rem',
                    fontWeight: 600,
                    color: '#334155',
                    cursor: 'pointer',
                  }}
                >
                  <RefreshCw size={14} />
                  <span>Recurring Schedule</span>
                </button>
              </>
            )}

            </div>
        </div>

        {/* Draft Banner if active roster is in draft */}
        {activeRoster && activeRoster.status === 'draft' && isHR && (
          <div
            style={{
              marginTop: '1rem',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              background: '#fffbeb',
              border: '1px solid #fef3c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <AlertTriangle size={18} style={{ color: '#d97706' }} />
              <span style={{ fontSize: '0.85rem', color: '#92400e' }}>
                Roster <strong>"{activeRoster.title}"</strong> ({activeRoster.startDateStr} – {activeRoster.endDateStr}) is in Draft. Scheduled staff cannot view changes until published.
              </span>
            </div>
            <button
              onClick={handlePublishActiveRoster}
              style={{
                padding: '0.4rem 0.85rem',
                borderRadius: '6px',
                background: '#d97706',
                color: '#ffffff',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Publish Roster Now
            </button>
          </div>
        )}

        {/* View Mode Switcher Pills */}
        <div style={{ display: 'flex', gap: '0.4rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
          {[
            { id: 'weekly', label: 'Weekly Calendar', icon: Calendar },
            { id: 'daily', label: 'Daily Duty Roster', icon: Clock },
            { id: 'list', label: 'Duty Assignments List', icon: Layers },
            { id: 'coverage', label: 'Department Coverage Matrix', icon: TrendingUp },
            { id: 'shifts', label: 'Shift Configurations', icon: Sun },
            { id: 'swaps', label: `Swap Requests (${swapRequests.filter((r) => r.status === 'pending').length})`, icon: ArrowRightLeft },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setViewMode(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.5rem 0.85rem',
                  borderRadius: '8px',
                  fontSize: '0.825rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: isActive ? '1px solid #0891b2' : '1px solid #e2e8f0',
                  background: isActive ? '#0891b2' : '#ffffff',
                  color: isActive ? '#ffffff' : '#64748b',
                  transition: 'all 0.15s ease',
                }}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Secondary Filters Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginTop: '1rem',
            paddingTop: '0.85rem',
            borderTop: '1px solid #f1f5f9',
          }}
        >
          {/* Date Navigator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <button
              onClick={handlePrevRange}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '0.35rem 0.5rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={handleToday}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '0.35rem 0.65rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                color: '#334155',
              }}
            >
              Today
            </button>
            <button
              onClick={handleNextRange}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '0.35rem 0.5rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <ChevronRight size={16} />
            </button>

            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0f172a', marginLeft: '0.4rem' }}>
              {viewMode === 'daily'
                ? selectedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                : `${dateRange.startDateStr} – ${dateRange.endDateStr}`}
            </span>
          </div>

          {/* Department, Category, Status, & Search */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search staff / shift..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  padding: '0.35rem 0.65rem 0.35rem 1.8rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.8rem',
                  width: '160px',
                }}
              />
            </div>

            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.8rem',
                background: '#ffffff',
              }}
            >
              <option value="all">All Departments</option>
              <option value="Nursing Services">Nursing Services</option>
              <option value="General Medicine">General Medicine</option>
              <option value="Emergency Medicine">Emergency Medicine</option>
              <option value="General Surgery">General Surgery</option>
              <option value="Cardiology">Cardiology</option>
              <option value="Pathology & Laboratory">Pathology & Laboratory</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.8rem',
                background: '#ffffff',
              }}
            >
              <option value="all">All Categories</option>
              <option value="morning">Morning Shift</option>
              <option value="afternoon">Afternoon Shift</option>
              <option value="evening">Evening Shift</option>
              <option value="night">Night Shift</option>
            </select>
          </div>
        </div>
      </div>

      {/* 2. Eight Real-Time Roster Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '1rem',
        }}
      >
        {/* Card 1: Total Scheduled Employees */}
        <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Scheduled Staff</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7' }}>
              <Users size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', marginTop: '0.35rem' }}>
            {summary?.totalScheduledEmployees ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
            Distinct employees on active duty
          </div>
        </div>

        {/* Card 2: Total Shift Assignments */}
        <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Total Duty Slots</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
              <Calendar size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', marginTop: '0.35rem' }}>
            {summary?.totalShiftAssignments ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
            Across {summary?.period?.days ?? 7} schedule days
          </div>
        </div>

        {/* Card 3: Morning Shift Assignments */}
        <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Morning Shifts</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706' }}>
              <Sun size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', marginTop: '0.35rem' }}>
            {summary?.morningShiftAssignments ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
            05:00 AM – 12:00 PM starts
          </div>
        </div>

        {/* Card 4: Evening Shift Assignments */}
        <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Evening Shifts</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#ffedd5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ea580c' }}>
              <Sunset size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', marginTop: '0.35rem' }}>
            {summary?.eveningShiftAssignments ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
            04:00 PM – 09:00 PM starts
          </div>
        </div>

        {/* Card 5: Night Shift Assignments */}
        <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Night Shifts</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#ede9fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#7c3aed' }}>
              <Moon size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', marginTop: '0.35rem' }}>
            {summary?.nightShiftAssignments ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
            Overnight & emergency coverage
          </div>
        </div>

        {/* Card 6: Unassigned Shift Slots */}
        <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Unassigned Slots</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
              <AlertCircle size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: (summary?.unassignedShiftSlots || 0) > 0 ? '#dc2626' : '#15803d', marginTop: '0.35rem' }}>
            {summary?.unassignedShiftSlots ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
            Below required hospital quotas
          </div>
        </div>

        {/* Card 7: Employees on Leave */}
        <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Staff on Leave</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569' }}>
              <ShieldAlert size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', marginTop: '0.35rem' }}>
            {summary?.employeesOnLeave ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
            Approved leave requests in period
          </div>
        </div>

        {/* Card 8: Pending Shift Swap Requests */}
        <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Pending Swaps</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#e0e7ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4f46e5' }}>
              <ArrowRightLeft size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#4f46e5', marginTop: '0.35rem' }}>
            {summary?.pendingShiftChangeRequests ?? swapRequests.filter((r) => r.status === 'pending').length}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
            Awaiting supervisor review
          </div>
        </div>
      </div>

      {/* 3. Primary View Content */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: '#64748b', background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          <RefreshCw className="animate-spin" size={28} style={{ margin: '0 auto 0.75rem auto', color: '#0891b2' }} />
          <p style={{ margin: 0, fontSize: '0.9rem' }}>Loading shift rosters and duty schedule...</p>
        </div>
      ) : (
        <>
          {/* VIEW 1: WEEKLY CALENDAR */}
          {viewMode === 'weekly' && (
            <div
              style={{
                background: '#ffffff',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                padding: '1.25rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                overflowX: 'auto',
              }}
            >
              <div style={{ minWidth: '980px' }}>
                {/* Days Header */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
                  {weekDays.map((day) => (
                    <div
                      key={day.dateStr}
                      style={{
                        padding: '0.65rem 0.5rem',
                        borderRadius: '8px',
                        background: day.isToday ? '#e0f2fe' : '#f8fafc',
                        border: day.isToday ? '1px solid #0284c7' : '1px solid #e2e8f0',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: day.isToday ? '#0284c7' : '#64748b', textTransform: 'uppercase' }}>
                        {day.dayName}
                      </div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                        {day.dateNum}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Day Columns Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.75rem' }}>
                  {weekDays.map((day) => {
                    const dayAssignments = filteredAssignments.filter((a) => a.dateStr === day.dateStr);
                    return (
                      <div
                        key={`col-${day.dateStr}`}
                        style={{
                          background: '#f8fafc',
                          borderRadius: '8px',
                          border: '1px solid #f1f5f9',
                          padding: '0.5rem',
                          minHeight: '380px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.5rem',
                        }}
                      >
                        {dayAssignments.length === 0 ? (
                          <div style={{ textAlign: 'center', padding: '2rem 0.5rem', color: '#94a3b8', fontSize: '0.75rem' }}>
                            No staff assigned
                          </div>
                        ) : (
                          dayAssignments.map((asg) => {
                            const emp = asg.employee;
                            const shift = asg.shift;
                            return (
                              <div
                                key={asg._id}
                                style={{
                                  background: '#ffffff',
                                  borderRadius: '8px',
                                  border: '1px solid #e2e8f0',
                                  padding: '0.6rem',
                                  boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                                  borderLeft: `4px solid ${shift?.color || '#0891b2'}`,
                                  fontSize: '0.75rem',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '0.3rem',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                  <strong style={{ color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {emp ? `${emp.firstName} ${emp.lastName}` : 'Unassigned'}
                                  </strong>
                                  <span
                                    style={{
                                      fontSize: '0.65rem',
                                      fontWeight: 700,
                                      padding: '1px 5px',
                                      borderRadius: '4px',
                                      background: '#f1f5f9',
                                      color: '#475569',
                                    }}
                                  >
                                    {asg.shiftCode}
                                  </span>
                                </div>

                                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>
                                  {emp?.designation || emp?.department || 'Staff'}
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: '#0f172a', fontWeight: 600 }}>
                                  <Clock size={12} style={{ color: shift?.color || '#0891b2' }} />
                                  <span>{asg.shiftStartTime}–{asg.shiftEndTime}</span>
                                </div>

                                {asg.isOvernight && (
                                  <span style={{ fontSize: '0.65rem', color: '#7c3aed', fontWeight: 600 }}>
                                    🌙 Overnight
                                  </span>
                                )}

                                {asg.conflictWarning && (
                                  <div
                                    title={asg.conflictWarning}
                                    style={{
                                      fontSize: '0.65rem',
                                      color: '#b45309',
                                      background: '#fffbeb',
                                      padding: '2px 4px',
                                      borderRadius: '4px',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    ⚠️ {asg.conflictWarning}
                                  </div>
                                )}

                                {/* Action Buttons */}
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem', marginTop: '0.2rem', paddingTop: '0.3rem', borderTop: '1px solid #f8fafc' }}>
                                  <button
                                    onClick={() => handleOpenSwapModal(asg)}
                                    title="Request Shift Swap / Change"
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: '#0284c7',
                                      cursor: 'pointer',
                                      padding: '2px',
                                    }}
                                  >
                                    <ArrowRightLeft size={13} />
                                  </button>
                                  {isHR && (
                                    <button
                                      onClick={() => handleDeleteAssignment(asg._id)}
                                      title="Cancel Shift Assignment"
                                      style={{
                                        background: 'none',
                                        border: 'none',
                                        color: '#ef4444',
                                        cursor: 'pointer',
                                        padding: '2px',
                                      }}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: DAILY DUTY ROSTER */}
          {viewMode === 'daily' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {shifts.map((s) => {
                const sDate = selectedDate.toISOString().split('T')[0];
                const shiftAssignments = filteredAssignments.filter((a) => a.shift?._id === s._id || a.shift === s._id);
                const reqCount = s.requiredStaffCount || 5;
                const covPct = reqCount > 0 ? Math.round((shiftAssignments.length / reqCount) * 100) : 100;
                const isUnderstaffed = shiftAssignments.length < reqCount;

                return (
                  <div
                    key={s._id}
                    style={{
                      background: '#ffffff',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      padding: '1.25rem',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: s.color || '#0891b2',
                              background: '#f1f5f9',
                              padding: '0.2rem 0.5rem',
                              borderRadius: '6px',
                            }}
                          >
                            {s.code}
                          </span>
                          <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                            {s.name}
                          </h3>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.3rem', fontSize: '0.8rem', color: '#64748b' }}>
                          <span>🕒 {s.startTime} – {s.endTime}</span>
                          <span>🏢 {s.department}</span>
                          <span>Grace: {s.gracePeriodMinutes ?? 15}m</span>
                          <span>Break: {s.breakDurationMinutes ?? 30}m</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: isUnderstaffed ? '#dc2626' : '#15803d' }}>
                            {shiftAssignments.length} / {reqCount} Staff Assigned ({covPct}%)
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                            {isUnderstaffed ? '⚠️ Understaffed Quota' : '✅ Quota Met'}
                          </div>
                        </div>

                        {isHR && (
                          <button
                            onClick={() => {
                              setAssignInitialShiftId(s._id);
                              setAssignInitialDateStr(sDate);
                              setIsAssignModalOpen(true);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              background: '#0891b2',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '6px',
                              padding: '0.45rem 0.75rem',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            <PlusCircle size={14} />
                            <span>Add Staff</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginBottom: '1rem' }}>
                      <div
                        style={{
                          width: `${Math.min(100, covPct)}%`,
                          height: '100%',
                          background: isUnderstaffed ? '#ef4444' : '#10b981',
                        }}
                      />
                    </div>

                    {/* Assigned Personnel Chips */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                      {shiftAssignments.length === 0 ? (
                        <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic' }}>
                          No clinical staff assigned to this shift for today. Click "Add Staff" to schedule.
                        </div>
                      ) : (
                        shiftAssignments.map((asg) => (
                          <div
                            key={asg._id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              background: '#f8fafc',
                              border: '1px solid #cbd5e1',
                              borderRadius: '8px',
                              padding: '0.4rem 0.75rem',
                              fontSize: '0.8rem',
                            }}
                          >
                            <div
                              style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '50%',
                                background: '#e0f2fe',
                                color: '#0284c7',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '0.7rem',
                              }}
                            >
                              {asg.employee?.firstName?.[0] || 'U'}
                            </div>
                            <div>
                              <strong style={{ color: '#0f172a' }}>
                                {asg.employee ? `${asg.employee.firstName} ${asg.employee.lastName}` : 'Unassigned'}
                              </strong>
                              <span style={{ color: '#64748b', marginLeft: '0.4rem', fontSize: '0.75rem' }}>
                                ({asg.employee?.designation || asg.employee?.roleName || 'Staff'})
                              </span>
                            </div>
                            <button
                              onClick={() => handleOpenSwapModal(asg)}
                              title="Request Swap"
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#0284c7',
                                cursor: 'pointer',
                                padding: '0 2px',
                              }}
                            >
                              <ArrowRightLeft size={13} />
                            </button>
                            {isHR && (
                              <button
                                onClick={() => handleDeleteAssignment(asg._id)}
                                title="Remove Staff"
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: '#ef4444',
                                  cursor: 'pointer',
                                  padding: '0 2px',
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW 3: DUTY ASSIGNMENTS LIST VIEW */}
          {viewMode === 'list' && (
            <div
              style={{
                background: '#ffffff',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                padding: '1.25rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                overflowX: 'auto',
              }}
            >
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Assignment ID</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Date</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Employee</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Department</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Shift / Code</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Timings</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Category</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Status</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAssignments.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
                        No shift assignments found matching the criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredAssignments.map((a) => (
                      <tr key={a._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0891b2' }}>
                          {a.assignmentId || a._id.slice(-6)}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                          {a.dateStr}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <strong style={{ color: '#0f172a' }}>
                            {a.employee ? `${a.employee.firstName} ${a.employee.lastName}` : 'Unassigned'}
                          </strong>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {a.employee?.employeeId || a.employee?.designation}
                          </div>
                        </td>
                        <td style={{ padding: '0.75rem 1rem', color: '#475569' }}>
                          {a.department}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span style={{ fontWeight: 600, color: '#0f172a' }}>{a.shiftName}</span>
                          <span style={{ fontSize: '0.7rem', color: '#64748b', marginLeft: '0.35rem' }}>({a.shiftCode})</span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 600 }}>
                          {a.shiftStartTime} – {a.shiftEndTime}
                          {a.isOvernight && <span style={{ color: '#7c3aed', marginLeft: '0.3rem', fontSize: '0.7rem' }}>🌙</span>}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span
                            style={{
                              textTransform: 'capitalize',
                              padding: '0.2rem 0.5rem',
                              borderRadius: '4px',
                              background: '#f1f5f9',
                              fontSize: '0.75rem',
                              color: '#334155',
                            }}
                          >
                            {a.shiftCategory}
                          </span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span
                            style={{
                              textTransform: 'capitalize',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '12px',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              background: a.status === 'scheduled' ? '#dcfce7' : '#f1f5f9',
                              color: a.status === 'scheduled' ? '#15803d' : '#475569',
                            }}
                          >
                            {a.status}
                          </span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                            <button
                              onClick={() => handleOpenSwapModal(a)}
                              title="Request Swap"
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '0.3rem 0.5rem',
                                color: '#0284c7',
                                cursor: 'pointer',
                              }}
                            >
                              <ArrowRightLeft size={13} />
                            </button>
                            {isHR && (
                              <button
                                onClick={() => handleDeleteAssignment(a._id)}
                                title="Delete Assignment"
                                style={{
                                  background: '#fef2f2',
                                  border: '1px solid #fecaca',
                                  borderRadius: '6px',
                                  padding: '0.3rem 0.5rem',
                                  color: '#dc2626',
                                  cursor: 'pointer',
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* VIEW 4: DEPARTMENT STAFFING COVERAGE MATRIX */}
          {viewMode === 'coverage' && (
            <div
              style={{
                background: '#ffffff',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                padding: '1.25rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              }}
            >
              <div style={{ marginBottom: '1rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                  24/7 Department Staffing Quota Coverage
                </h3>
                <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Target date: {selectedDate.toISOString().split('T')[0]}. Ensures clinical departments maintain safety standards.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
                {coverageData.map((cov) => {
                  const isUnder = cov.coverageStatus === 'understaffed';
                  const isSurplus = cov.coverageStatus === 'surplus';
                  return (
                    <div
                      key={cov.shiftId}
                      style={{
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        padding: '1rem',
                        background: '#ffffff',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem' }}>
                          <div>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0891b2' }}>
                              {cov.shiftCode} • {cov.department}
                            </span>
                            <h4 style={{ margin: '0.2rem 0', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                              {cov.shiftName}
                            </h4>
                          </div>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              padding: '0.2rem 0.55rem',
                              borderRadius: '12px',
                              textTransform: 'uppercase',
                              background: isUnder ? '#fee2e2' : isSurplus ? '#e0e7ff' : '#dcfce7',
                              color: isUnder ? '#dc2626' : isSurplus ? '#4f46e5' : '#15803d',
                            }}
                          >
                            {cov.coverageStatus}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: '#475569', marginBottom: '0.75rem' }}>
                          <Clock size={14} style={{ color: '#0891b2' }} />
                          <span>{cov.startTime} – {cov.endTime}</span>
                        </div>

                        {/* Quota Numbers */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.35rem' }}>
                          <span style={{ color: '#64748b' }}>Assigned vs Required Quota:</span>
                          <strong>{cov.assignedStaffCount} / {cov.requiredStaffCount} staff</strong>
                        </div>

                        {/* Progress Bar */}
                        <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginBottom: '0.75rem' }}>
                          <div
                            style={{
                              width: `${Math.min(100, cov.coveragePercentage)}%`,
                              height: '100%',
                              background: isUnder ? '#ef4444' : '#10b981',
                            }}
                          />
                        </div>
                      </div>

                      {/* Staff Avatars */}
                      <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.65rem' }}>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.35rem' }}>
                          Assigned Staff ({cov.assignedEmployees?.length || 0}):
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                          {(cov.assignedEmployees || []).map((emp) => (
                            <span
                              key={emp._id}
                              style={{
                                fontSize: '0.7rem',
                                background: '#f1f5f9',
                                padding: '0.2rem 0.5rem',
                                borderRadius: '4px',
                                color: '#334155',
                              }}
                            >
                              {emp.firstName} {emp.lastName}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 5: SHIFT DEFINITIONS PANEL */}
          {viewMode === 'shifts' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                    Institutional Shift Configurations
                  </h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Master shift templates, operating hours, grace periods, and quota baselines.
                  </p>
                </div>
                {isHR && (
                  <button
                    onClick={() => {
                      setEditingShift(null);
                      setIsShiftModalOpen(true);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: '#0891b2',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '0.5rem 0.85rem',
                      fontSize: '0.825rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <PlusCircle size={15} />
                    <span>Create Shift Template</span>
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
                {shifts.map((s) => (
                  <div
                    key={s._id}
                    style={{
                      background: '#ffffff',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      padding: '1.25rem',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: s.color || '#0891b2' }}>
                            {s.code} • {s.department}
                          </span>
                          <h4 style={{ margin: '0.2rem 0', fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                            {s.name}
                          </h4>
                        </div>
                        {isHR && (
                          <button
                            onClick={() => {
                              setEditingShift(s);
                              setIsShiftModalOpen(true);
                            }}
                            style={{
                              background: '#f8fafc',
                              border: '1px solid #cbd5e1',
                              borderRadius: '6px',
                              padding: '0.3rem 0.55rem',
                              fontSize: '0.75rem',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              color: '#475569',
                            }}
                          >
                            <Edit2 size={13} />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: '#0f172a', fontWeight: 600, margin: '0.6rem 0' }}>
                        <Clock size={15} style={{ color: s.color || '#0891b2' }} />
                        <span>{s.startTime} – {s.endTime}</span>
                        {s.isOvernight && <span style={{ color: '#7c3aed', fontSize: '0.75rem' }}>🌙 Overnight</span>}
                      </div>

                      {s.description && (
                        <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.8rem', color: '#64748b' }}>
                          {s.description}
                        </p>
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', background: '#f8fafc', padding: '0.6rem', borderRadius: '8px', fontSize: '0.75rem', textAlign: 'center' }}>
                        <div>
                          <span style={{ color: '#64748b', display: 'block' }}>Quota</span>
                          <strong style={{ color: '#0f172a' }}>{s.requiredStaffCount} staff</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b', display: 'block' }}>Grace</span>
                          <strong style={{ color: '#0f172a' }}>{s.gracePeriodMinutes ?? 15}m</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b', display: 'block' }}>Break</span>
                          <strong style={{ color: '#0f172a' }}>{s.breakDurationMinutes ?? 30}m</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VIEW 6: SHIFT SWAP & CHANGE REQUESTS */}
          {viewMode === 'swaps' && (
            <div
              style={{
                background: '#ffffff',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                padding: '1.25rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              }}
            >
              <div style={{ marginBottom: '1rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                  Shift Swap & Change Requests Ledger
                </h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Peer swap submissions, duty adjustment appeals, and supervisor approvals.
                </p>
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Swap ID</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Type</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Requesting Staff</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Target Colleague</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Reason</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>Status</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 600, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {swapRequests.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
                        No shift swap requests recorded.
                      </td>
                    </tr>
                  ) : (
                    swapRequests.map((req) => (
                      <tr key={req._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0891b2' }}>
                          {req.swapId}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textTransform: 'uppercase', fontWeight: 700, fontSize: '0.75rem', color: '#475569' }}>
                          {req.requestType}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <strong style={{ color: '#0f172a' }}>
                            {req.requestingEmployee ? `${req.requestingEmployee.firstName} ${req.requestingEmployee.lastName}` : 'Unknown'}
                          </strong>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {req.requestingEmployee?.department}
                          </div>
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          {req.targetEmployee ? (
                            <>
                              <strong style={{ color: '#0f172a' }}>
                                {req.targetEmployee.firstName} {req.targetEmployee.lastName}
                              </strong>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {req.targetEmployee.department}
                              </div>
                            </>
                          ) : (
                            <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>None (Direct change)</span>
                          )}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', color: '#334155', maxWidth: '240px' }}>
                          {req.reason}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span
                            style={{
                              textTransform: 'capitalize',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '12px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              background:
                                req.status === 'approved' ? '#dcfce7' : req.status === 'rejected' ? '#fee2e2' : '#fef3c7',
                              color:
                                req.status === 'approved' ? '#15803d' : req.status === 'rejected' ? '#dc2626' : '#b45309',
                            }}
                          >
                            {req.status}
                          </span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                          {req.status === 'pending' && isHR ? (
                            <button
                              onClick={() => handleOpenSwapReview(req)}
                              style={{
                                padding: '0.35rem 0.65rem',
                                borderRadius: '6px',
                                background: '#0891b2',
                                color: '#ffffff',
                                border: 'none',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Review
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Completed</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Modals */}
      <ShiftConfigModal
        isOpen={isShiftModalOpen}
        onClose={() => setIsShiftModalOpen(false)}
        editingShift={editingShift}
        allEmployees={employees}
        onSuccess={refreshAll}
      />

      <RosterCreateModal
        isOpen={isRosterModalOpen}
        onClose={() => setIsRosterModalOpen(false)}
        onSuccess={refreshAll}
      />

      <ShiftAssignmentModal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        shifts={shifts}
        employees={employees}
        rosterId={activeRoster?._id}
        initialDateStr={assignInitialDateStr}
        initialShiftId={assignInitialShiftId}
        onSuccess={refreshAll}
      />

      <RecurringScheduleModal
        isOpen={isRecurringModalOpen}
        onClose={() => setIsRecurringModalOpen(false)}
        shifts={shifts}
        employees={employees}
        rosterId={activeRoster?._id}
        onSuccess={refreshAll}
      />

      <ShiftSwapModal
        isOpen={isSwapModalOpen}
        onClose={() => setIsSwapModalOpen(false)}
        assignment={swapTargetAssignment}
        reviewRequest={reviewingSwapRequest}
        shifts={shifts}
        colleagues={employees}
        isHR={isHR}
        onSuccess={refreshAll}
      />
    </div>
  );
}
