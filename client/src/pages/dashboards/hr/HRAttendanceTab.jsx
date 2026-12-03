/**
 * Human Resources – Attendance Management Tab
 * 
 * Production-ready attendance tracking, real-time KPI metrics, shift-based
 * lateness/early departure calculation, break accounting, correction requests
 * & approvals, and CSV reporting.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  Calendar,
  Search,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  Edit3,
  LogIn,
  LogOut,
  CalendarCheck,
  Download,
  BarChart3,
  QrCode,
} from 'lucide-react';
import { hrService } from '../../../services/hr.service';
import { triggerBlobDownload, unwrapData } from '../../../utils/apiResponse';
import AttendanceDetailsModal from './components/AttendanceDetailsModal';
import AttendanceCorrectionModal from './components/AttendanceCorrectionModal';
import AttendanceCheckInOutModal from './components/AttendanceCheckInOutModal';
import AttendanceHistoryModal from './components/AttendanceHistoryModal';
import MarkAttendanceModal from './components/MarkAttendanceModal';
import AttendanceQrModal from './components/AttendanceQrModal';

export default function HRAttendanceTab({ user }) {
  // Filters & State
  const [viewMode, setViewMode] = useState('daily'); // 'daily' | 'monthly'
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [department, setDepartment] = useState('all');
  const [branch, setBranch] = useState('all');
  const [shift, setShift] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Data
  const [summary, setSummary] = useState(null);
  const [records, setRecords] = useState([]);
  const [monthlySummary, setMonthlySummary] = useState(null);
  const [shiftsList, setShiftsList] = useState([]);
  const [employeesList, setEmployeesList] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [monthlyLoading, setMonthlyLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [exporting, setExporting] = useState(false);

  // Modals state
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isCorrectionOpen, setIsCorrectionOpen] = useState(false);
  const [correctionMode, setCorrectionMode] = useState('request');
  const [isCheckInOutOpen, setIsCheckInOutOpen] = useState(false);
  const [checkInOutInitialMode, setCheckInOutInitialMode] = useState('check_in');
  const [isMarkOpen, setIsMarkOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [selectedEmployeeForHistory, setSelectedEmployeeForHistory] = useState(null);
  const [isQrGeneratorOpen, setIsQrGeneratorOpen] = useState(false);

  const isHR =
    user?.roleName === 'HR_STAFF' ||
    user?.roleName === 'HOSPITAL_ADMIN' ||
    user?.roleName === 'SUPER_ADMIN' ||
    ['hr_staff', 'hospital_admin', 'super_admin'].includes(user?.role);

  // Fetch Summary KPIs
  const fetchSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await hrService.getAttendanceSummary({
        date,
        department,
        branch,
      });
      setSummary(unwrapData(res, null));
    } catch (err) {
      console.error('Failed to load attendance summary:', err);
    } finally {
      setSummaryLoading(false);
    }
  }, [date, department, branch]);

  // Fetch Attendance Roster
  const fetchAttendance = useCallback(async () => {
    setLoading(true);
    setFetchError('');
    try {
      const res = await hrService.getAttendance({
        date,
        department,
        branch,
        shift,
        status,
        search,
        page,
        limit: 20,
      });
      const data = unwrapData(res, {});
      setRecords(data.attendance || []);
      setPagination(data.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      console.error('Failed to load attendance records:', err);
      setFetchError(err?.response?.data?.message || 'Unable to load attendance records.');
    } finally {
      setLoading(false);
    }
  }, [date, department, branch, shift, status, search, page]);

  const fetchMonthlySummary = useCallback(async () => {
    setMonthlyLoading(true);
    setFetchError('');
    try {
      const res = await hrService.getMonthlyAttendanceSummary({
        month,
        year,
        department,
        branch,
        search,
      });
      setMonthlySummary(unwrapData(res, null));
    } catch (err) {
      console.error('Failed to load monthly attendance summary:', err);
      setFetchError(err?.response?.data?.message || 'Unable to load monthly attendance summary.');
    } finally {
      setMonthlyLoading(false);
    }
  }, [month, year, department, branch, search]);

  // Initial lookup for shifts & employees dropdowns
  useEffect(() => {
    const loadMetadata = async () => {
      try {
        const [shiftRes, empRes] = await Promise.all([
          hrService.getShifts({ limit: 50 }),
          hrService.getEmployees({ limit: 150, status: 'active' }),
        ]);
        const shiftsPayload = unwrapData(shiftRes, []);
        const empsPayload = unwrapData(empRes, {});
        setShiftsList(Array.isArray(shiftsPayload) ? shiftsPayload : (shiftsPayload?.shifts || []));
        setEmployeesList(Array.isArray(empsPayload) ? empsPayload : (empsPayload?.employees || []));
      } catch (err) {
        console.error('Failed to load metadata:', err);
      }
    };
    loadMetadata();
  }, []);

  useEffect(() => {
    fetchSummary();
    if (viewMode === 'daily') {
      fetchAttendance();
    } else {
      fetchMonthlySummary();
    }
  }, [viewMode, fetchSummary, fetchAttendance, fetchMonthlySummary]);

  // Handle CSV Export
  const handleExport = async () => {
    setExporting(true);
    try {
      const monthStr = String(month).padStart(2, '0');
      const lastDay = new Date(year, month, 0).getDate();
      const params =
        viewMode === 'monthly'
          ? {
              startDate: `${year}-${monthStr}-01`,
              endDate: `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`,
              department,
              branch,
              status,
            }
          : { date, department, branch, status };
      const res = await hrService.exportAttendance(params);
      triggerBlobDownload(
        res,
        viewMode === 'monthly' ? `attendance_monthly_${year}-${monthStr}.csv` : `attendance_report_${date}.csv`,
        'text/csv;charset=utf-8;'
      );
    } catch {
      setFetchError('Failed to export attendance report.');
    } finally {
      setExporting(false);
    }
  };

  const getStatusBadge = (recStatus, lateMinutes = 0, _earlyDepartureMinutes = 0) => {
    const map = {
      present: { bg: '#dcfce7', text: '#15803d', label: 'Present' },
      checked_in: { bg: '#e0f2fe', text: '#0369a1', label: 'Checked In' },
      late: { bg: '#fef3c7', text: '#b45309', label: `Late (+${lateMinutes}m)` },
      half_day: { bg: '#ffedd5', text: '#c2410c', label: 'Half-Day' },
      on_leave: { bg: '#e0e7ff', text: '#4338ca', label: 'On Leave' },
      absent: { bg: '#fee2e2', text: '#b91c1c', label: 'Absent' },
      missing_checkout: { bg: '#fef2f2', text: '#dc2626', label: 'Missing Check-Out' },
      weekly_off: { bg: '#f1f5f9', text: '#475569', label: 'Weekly Off' },
      holiday: { bg: '#f3e8ff', text: '#7e22ce', label: 'Holiday' },
      not_checked_in: { bg: '#f8fafc', text: '#64748b', label: 'Not Checked In' },
    };
    const c = map[recStatus] || { bg: '#f1f5f9', text: '#475569', label: recStatus || 'Unknown' };
    return (
      <span
        style={{
          background: c.bg,
          color: c.text,
          padding: '0.2rem 0.55rem',
          borderRadius: '9999px',
          fontSize: '0.72rem',
          fontWeight: 700,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.25rem',
        }}
      >
        {c.label}
      </span>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* 1. Page Header Card */}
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
            <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
              Attendance Management
            </h2>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Real-time daily workforce presence, shift compliance, and automated attendance accounting.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {/* View Mode Switch */}
            <div style={{ display: 'inline-flex', background: '#f1f5f9', borderRadius: '8px', padding: '0.2rem' }}>
              <button
                type="button"
                onClick={() => setViewMode('daily')}
                style={{
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.4rem 0.75rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: viewMode === 'daily' ? '#ffffff' : 'transparent',
                  color: viewMode === 'daily' ? '#0f172a' : '#64748b',
                  boxShadow: viewMode === 'daily' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                Daily Log
              </button>
              <button
                type="button"
                onClick={() => setViewMode('monthly')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.4rem 0.75rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: viewMode === 'monthly' ? '#ffffff' : 'transparent',
                  color: viewMode === 'monthly' ? '#0f172a' : '#64748b',
                  boxShadow: viewMode === 'monthly' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                <BarChart3 size={14} />
                <span>Monthly Summary</span>
              </button>
            </div>

            {isHR && (
              <button
                type="button"
                onClick={() => setIsQrGeneratorOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  background: '#ecfeff',
                  color: '#0e7490',
                  border: '1px solid #a5f3fc',
                  borderRadius: '8px',
                  padding: '0.55rem 0.95rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <QrCode size={15} />
                <span>Attendance QR</span>
              </button>
            )}

            {isHR && (
              <button
                type="button"
                onClick={() => setIsMarkOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  background: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '0.55rem 1rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <CalendarCheck size={15} />
                <span>Mark Attendance</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setCheckInOutInitialMode('check_in');
                setIsCheckInOutOpen(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <LogIn size={15} />
              <span>Record Check-In</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCheckInOutInitialMode('check_out');
                setIsCheckInOutOpen(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#0e7490',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <LogOut size={15} />
              <span>Record Check-Out</span>
            </button>

            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#ffffff',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.55rem 0.9rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: exporting ? 'not-allowed' : 'pointer',
              }}
            >
              <Download size={15} />
              <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {viewMode === 'daily' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.4rem 0.75rem' }}>
              <Calendar size={15} style={{ color: '#0891b2' }} />
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setPage(1);
                }}
                style={{ border: 'none', fontSize: '0.85rem', outline: 'none', color: '#0f172a' }}
              />
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', color: '#334155' }}
              >
                {Array.from({ length: 12 }, (_, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {new Date(2026, idx, 1).toLocaleString('en-US', { month: 'long' })}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={2020}
                max={2035}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                style={{ width: '88px', padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', color: '#334155' }}
              />
            </div>
          )}

          {/* Branch Filter */}
          <select
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value);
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
            <option value="all">All Branches</option>
            <option value="MAIN-01">Main Campus (MAIN-01)</option>
            <option value="NORTH-02">North Wing (NORTH-02)</option>
            <option value="SOUTH-03">South Clinic (SOUTH-03)</option>
          </select>

          {/* Department Filter */}
          <select
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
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
            <option value="General Medicine">General Medicine</option>
            <option value="Cardiology">Cardiology</option>
            <option value="Emergency Medicine">Emergency Medicine</option>
            <option value="General Surgery">General Surgery</option>
            <option value="Nursing Services">Nursing Services</option>
            <option value="Pharmacy Services">Pharmacy Services</option>
            <option value="Pathology & Laboratory">Pathology & Laboratory</option>
            <option value="Radiology & Imaging">Radiology & Imaging</option>
            <option value="Billing & Accounts">Billing & Accounts</option>
          </select>

          {/* Shift Filter */}
          <select
            value={shift}
            onChange={(e) => {
              setShift(e.target.value);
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
            <option value="all">All Shifts</option>
            {shiftsList.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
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
            <option value="present">Present</option>
            <option value="checked_in">Checked In</option>
            <option value="late">Late Arrival</option>
            <option value="half_day">Half-Day</option>
            <option value="on_leave">On Approved Leave</option>
            <option value="absent">Absent</option>
            <option value="missing_checkout">Missing Check-Out</option>
          </select>

          {/* Search box */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.4rem 0.75rem', flex: 1, minWidth: '200px' }}>
            <Search size={15} style={{ color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search by staff name, ID, or email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{ border: 'none', fontSize: '0.85rem', outline: 'none', width: '100%' }}
            />
          </div>
        </div>
      </div>

      {/* 2. Real-time Summary Cards (8 Mandatory KPIs) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '0.85rem',
        }}
      >
        {/* Card 1: Total Active Employees */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Total Active</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary?.totalActiveEmployees ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '0.2rem' }}>Eligible Staff</div>
        </div>

        {/* Card 2: Present */}
        <div style={{ background: '#ffffff', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 600 }}>Present</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#15803d', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary?.presentCount ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#166534', marginTop: '0.2rem' }}>Checked In</div>
        </div>

        {/* Card 3: Absent */}
        <div style={{ background: '#ffffff', border: '1px solid #fecaca', borderRadius: '12px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.75rem', color: '#991b1b', fontWeight: 600 }}>Absent</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#b91c1c', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary?.absentCount ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#991b1b', marginTop: '0.2rem' }}>Unexcused</div>
        </div>

        {/* Card 4: On Leave */}
        <div style={{ background: '#ffffff', border: '1px solid #c7d2fe', borderRadius: '12px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.75rem', color: '#3730a3', fontWeight: 600 }}>On Leave</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#4338ca', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary?.onLeaveCount ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#3730a3', marginTop: '0.2rem' }}>Approved</div>
        </div>

        {/* Card 5: Late Arrivals */}
        <div style={{ background: '#ffffff', border: '1px solid #fde68a', borderRadius: '12px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.75rem', color: '#854d0e', fontWeight: 600 }}>Late Arrivals</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#b45309', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary?.lateArrivalsCount ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#854d0e', marginTop: '0.2rem' }}>Past Grace Window</div>
        </div>

        {/* Card 6: Early Departures */}
        <div style={{ background: '#ffffff', border: '1px solid #fed7aa', borderRadius: '12px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.75rem', color: '#9a3412', fontWeight: 600 }}>Early Departures</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#c2410c', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary?.earlyDeparturesCount ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#9a3412', marginTop: '0.2rem' }}>Before Shift End</div>
        </div>

        {/* Card 7: Not Yet Checked In */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600 }}>Not Checked In</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary?.notCheckedInCount ?? 0}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '0.2rem' }}>Awaiting Arrival</div>
        </div>

        {/* Card 8: Attendance Percentage */}
        <div style={{ background: '#ffffff', border: '1px solid #bae6fd', borderRadius: '12px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.75rem', color: '#0369a1', fontWeight: 600 }}>Attendance Rate</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0891b2', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : `${summary?.attendancePercentage ?? 0}%`}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#0369a1', marginTop: '0.2rem' }}>Eligible Present</div>
        </div>
      </div>

      {fetchError && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.75rem 1rem',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '10px',
            color: '#b91c1c',
            fontSize: '0.85rem',
          }}
        >
          <AlertCircle size={16} />
          <span>{fetchError}</span>
        </div>
      )}

      {/* Actionable Alerts Banner */}
      {summary?.pendingCorrectionsCount > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#fefce8',
            border: '1px solid #fde68a',
            padding: '0.75rem 1.25rem',
            borderRadius: '10px',
            color: '#854d0e',
            fontSize: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={18} />
            <span>
              <strong>{summary.pendingCorrectionsCount}</strong> attendance correction request(s) are awaiting supervisor review.
            </span>
          </div>
          <button
            onClick={() => {
              // Open filter to pending corrections
              setStatus('all');
            }}
            style={{
              background: '#0891b2',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '0.35rem 0.75rem',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Review Pending
          </button>
        </div>
      )}

      {/* 3. Employee Attendance Roster Table */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        {viewMode === 'monthly' ? (
          monthlyLoading ? (
            <div style={{ textAlign: 'center', padding: '3.5rem', color: '#64748b' }}>
              <RefreshCw className="animate-spin" size={26} style={{ margin: '0 auto 0.75rem auto', color: '#0891b2' }} />
              <p style={{ margin: 0, fontSize: '0.9rem' }}>Calculating monthly attendance summary...</p>
            </div>
          ) : (monthlySummary?.staffSummaries || []).length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Employee</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Department</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Present</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Late</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Half Day</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Absent</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Leave</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Hours</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Rate</th>
                    <th style={{ padding: '0.75rem 0.8rem', textAlign: 'right' }}>History</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlySummary.staffSummaries.map((row) => (
                    <tr key={row.employee._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.75rem 0.8rem', fontWeight: 600, color: '#0f172a' }}>
                        {row.employee.firstName} {row.employee.lastName}
                        <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 400 }}>{row.employee.employeeId || row.employee.email}</div>
                      </td>
                      <td style={{ padding: '0.75rem 0.8rem', color: '#475569' }}>{row.employee.department}</td>
                      <td style={{ padding: '0.75rem 0.8rem', color: '#15803d', fontWeight: 600 }}>{row.presentDays}</td>
                      <td style={{ padding: '0.75rem 0.8rem', color: '#b45309' }}>{row.lateDays}</td>
                      <td style={{ padding: '0.75rem 0.8rem', color: '#c2410c' }}>{row.halfDays}</td>
                      <td style={{ padding: '0.75rem 0.8rem', color: '#b91c1c' }}>{row.absentDays}</td>
                      <td style={{ padding: '0.75rem 0.8rem', color: '#4338ca' }}>{row.leaveDays}</td>
                      <td style={{ padding: '0.75rem 0.8rem', color: '#0f172a' }}>{row.totalWorkingHours}h</td>
                      <td style={{ padding: '0.75rem 0.8rem', fontWeight: 700, color: '#0891b2' }}>{row.attendancePercentage}%</td>
                      <td style={{ padding: '0.75rem 0.8rem', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEmployeeForHistory(row.employee);
                            setIsHistoryOpen(true);
                          }}
                          style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.3rem 0.6rem', fontSize: '0.75rem', cursor: 'pointer', color: '#334155' }}
                        >
                          <History size={13} style={{ verticalAlign: 'middle', marginRight: '0.25rem' }} />
                          History
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '3.5rem', color: '#94a3b8' }}>
              <Clock size={36} style={{ margin: '0 auto 0.75rem auto', color: '#cbd5e1' }} />
              <h3 style={{ margin: '0 0 0.25rem 0', color: '#475569', fontSize: '1rem' }}>No Monthly Summary Data</h3>
              <p style={{ margin: 0, fontSize: '0.85rem' }}>No eligible staff or attendance records matched the selected month and filters.</p>
            </div>
          )
        ) : loading ? (
          <div style={{ textAlign: 'center', padding: '3.5rem', color: '#64748b' }}>
            <RefreshCw className="animate-spin" size={26} style={{ margin: '0 auto 0.75rem auto', color: '#0891b2' }} />
            <p style={{ margin: 0, fontSize: '0.9rem' }}>Loading workforce attendance roster...</p>
          </div>
        ) : records.length > 0 ? (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Employee</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Department & Role</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Shift</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Check-In</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Check-Out</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Net Hours</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Deviation</th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Status</th>
                    <th style={{ padding: '0.75rem 0.8rem', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => {
                    const emp = r.employee || {};
                    return (
                      <tr key={r._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        {/* Employee Details */}
                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <div
                              style={{
                                width: '34px',
                                height: '34px',
                                borderRadius: '8px',
                                background: '#f1f5f9',
                                color: '#0891b2',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '0.85rem',
                              }}
                            >
                              {emp.firstName ? emp.firstName.charAt(0) : 'E'}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600, color: '#0f172a' }}>
                                {emp.firstName ? `${emp.firstName} ${emp.lastName || ''}`.trim() : 'Staff Member'}
                              </div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {emp.employeeId || 'EMP'}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Department & Designation */}
                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          <div style={{ color: '#334155', fontWeight: 500 }}>{r.department || emp.department || 'General Medicine'}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{emp.designation || 'Staff'}</div>
                        </td>

                        {/* Shift Info */}
                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          <div style={{ color: '#334155' }}>{r.shiftName || 'General Shift'}</div>
                          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                            {r.shiftStartTime || '09:00 AM'} – {r.shiftEndTime || '05:00 PM'}
                          </div>
                        </td>

                        {/* Check-In */}
                        <td style={{ padding: '0.75rem 0.8rem', color: '#334155' }}>
                          {r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                        </td>

                        {/* Check-Out */}
                        <td style={{ padding: '0.75rem 0.8rem', color: '#334155' }}>
                          {r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                        </td>

                        {/* Working Hours */}
                        <td style={{ padding: '0.75rem 0.8rem', fontWeight: 600, color: '#0f172a' }}>
                          {r.workingHours > 0 ? `${r.workingHours} hrs` : '0.00'}
                          {r.overtimeHours > 0 && (
                            <span style={{ fontSize: '0.7rem', color: '#15803d', display: 'block' }}>
                              (+{r.overtimeHours}h OT)
                            </span>
                          )}
                        </td>

                        {/* Late / Early Deviation */}
                        <td style={{ padding: '0.75rem 0.8rem', fontSize: '0.75rem' }}>
                          {r.lateMinutes > 0 && <span style={{ color: '#b45309', display: 'block' }}>+{r.lateMinutes}m late</span>}
                          {r.earlyDepartureMinutes > 0 && <span style={{ color: '#b91c1c', display: 'block' }}>-{r.earlyDepartureMinutes}m early</span>}
                          {!r.lateMinutes && !r.earlyDepartureMinutes && <span style={{ color: '#94a3b8' }}>On time</span>}
                        </td>

                        {/* Status Badge */}
                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          {getStatusBadge(r.status, r.lateMinutes, r.earlyDepartureMinutes)}
                          {r.correctionStatus === 'pending' && (
                            <span
                              style={{
                                display: 'block',
                                marginTop: '0.2rem',
                                fontSize: '0.68rem',
                                color: '#b45309',
                                fontWeight: 600,
                              }}
                            >
                              Correction Pending
                            </span>
                          )}
                        </td>

                        {/* Row Actions */}
                        <td style={{ padding: '0.75rem 0.8rem', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                            {/* Inspect Details */}
                            <button
                              title="View Details"
                              onClick={() => {
                                setSelectedRecord(r);
                                setIsDetailsOpen(true);
                              }}
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '0.3rem 0.5rem',
                                cursor: 'pointer',
                                color: '#334155',
                              }}
                            >
                              <Eye size={14} />
                            </button>

                            {/* Attendance History */}
                            <button
                              title="Employee Attendance History"
                              onClick={() => {
                                setSelectedEmployeeForHistory(r.employee);
                                setIsHistoryOpen(true);
                              }}
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '0.3rem 0.5rem',
                                cursor: 'pointer',
                                color: '#0891b2',
                              }}
                            >
                              <History size={14} />
                            </button>

                            {/* Correction Actions */}
                            {r.correctionStatus === 'pending' && isHR ? (
                              <button
                                title="Review Correction Request"
                                onClick={() => {
                                  setSelectedRecord(r);
                                  setCorrectionMode('review');
                                  setIsCorrectionOpen(true);
                                }}
                                style={{
                                  background: '#fefce8',
                                  border: '1px solid #fde68a',
                                  borderRadius: '6px',
                                  padding: '0.3rem 0.5rem',
                                  cursor: 'pointer',
                                  color: '#b45309',
                                }}
                              >
                                <Edit3 size={14} />
                              </button>
                            ) : (
                              (isHR || user?.id === emp._id) && (
                                <button
                                  title="Request Correction"
                                  onClick={() => {
                                    setSelectedRecord(r);
                                    setCorrectionMode('request');
                                    setIsCorrectionOpen(true);
                                  }}
                                  style={{
                                    background: '#f8fafc',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '6px',
                                    padding: '0.3rem 0.5rem',
                                    cursor: 'pointer',
                                    color: '#64748b',
                                  }}
                                >
                                  <Edit3 size={14} />
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '1.25rem',
                paddingTop: '1rem',
                borderTop: '1px solid #f1f5f9',
                fontSize: '0.85rem',
              }}
            >
              <span style={{ color: '#64748b' }}>
                Showing page {page} of {pagination.totalPages || 1} ({pagination.total} records)
              </span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '0.35rem 0.65rem',
                    cursor: page <= 1 ? 'not-allowed' : 'pointer',
                    color: page <= 1 ? '#94a3b8' : '#334155',
                  }}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '0.35rem 0.65rem',
                    cursor: page >= pagination.totalPages ? 'not-allowed' : 'pointer',
                    color: page >= pagination.totalPages ? '#94a3b8' : '#334155',
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: '3.5rem', color: '#94a3b8' }}>
            <Clock size={36} style={{ margin: '0 auto 0.75rem auto', color: '#cbd5e1' }} />
            <h3 style={{ margin: '0 0 0.25rem 0', color: '#475569', fontSize: '1rem' }}>No Attendance Events Logged</h3>
            <p style={{ margin: 0, fontSize: '0.85rem' }}>
              No check-in or attendance records found for {date}. Use the actions above to record staff check-in.
            </p>
          </div>
        )}
      </div>

      {/* MODALS */}
      {/* 1. Attendance Details Modal */}
      <AttendanceDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        record={selectedRecord}
        currentUser={user}
        onRequestCorrection={(rec) => {
          setSelectedRecord(rec);
          setCorrectionMode('request');
          setIsCorrectionOpen(true);
        }}
        onReviewCorrection={(rec) => {
          setSelectedRecord(rec);
          setCorrectionMode('review');
          setIsCorrectionOpen(true);
        }}
      />

      {/* 2. Attendance Correction Modal */}
      <AttendanceCorrectionModal
        isOpen={isCorrectionOpen}
        onClose={() => setIsCorrectionOpen(false)}
        record={selectedRecord}
        mode={correctionMode}
        currentUser={user}
        onSuccess={() => {
          fetchSummary();
          fetchAttendance();
        }}
      />

      {/* 3. Check-In / Check-Out Modal */}
      <AttendanceCheckInOutModal
        isOpen={isCheckInOutOpen}
        onClose={() => setIsCheckInOutOpen(false)}
        initialMode={checkInOutInitialMode}
        shifts={shiftsList}
        employees={employeesList}
        currentUser={user}
        onSuccess={() => {
          fetchSummary();
          fetchAttendance();
        }}
      />

      {/* 4. Employee Attendance History Modal */}
      <AttendanceHistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        employee={selectedEmployeeForHistory}
        currentUser={user}
      />

      {/* 5. Mark Staff Attendance Modal */}
      <MarkAttendanceModal
        isOpen={isMarkOpen}
        onClose={() => setIsMarkOpen(false)}
        defaultDate={date}
        employees={employeesList}
        shifts={shiftsList}
        onSuccess={() => {
          fetchSummary();
          if (viewMode === 'daily') fetchAttendance();
          else fetchMonthlySummary();
        }}
      />

      {/* 6. Dynamic Hospital Attendance QR Generator Modal */}
      <AttendanceQrModal
        isOpen={isQrGeneratorOpen}
        onClose={() => setIsQrGeneratorOpen(false)}
        mode="generate"
      />
    </div>
  );
}
