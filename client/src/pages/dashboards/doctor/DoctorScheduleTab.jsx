/**
 * Doctor Clinical Workspace — My Schedule Tab
 *
 * Full production-grade scheduling & availability workstation for attending physicians.
 *
 * Features:
 * - Real date navigation: Today, Previous (<), Next (>), Native Date Picker, Refresh
 * - View Modes: Week View (default), Day View (hourly slot timeline), Month View (full grid), Agenda / List View
 * - Real summary KPI cards derived from backend MongoDB queries
 * - Doctor Availability Management:
 *   - Configure weekly working days (Mon-Sun toggles)
 *   - Configure working consultation hours (start & end)
 *   - Configure appointment slot duration (15m, 30m, 45m, 60m) and buffer time
 *   - Previews & blocks conflicting updates if active booked appointments exist on removed days
 * - Blocked Dates & Leave Management:
 *   - Block specific date with clinical / leave reason
 *   - Validates that active appointments are rescheduled or resolved first
 *   - Displays hospital holidays and hospital operating hours
 * - Safe Rescheduling with conflict prevention:
 *   - Queries real-time /available-slots endpoint
 *   - Verifies doctor availability, hospital operating hours, hospital holidays, and existing bookings
 * - Appointment Status Actions:
 *   - View Appointment Details
 *   - Start / Join Consultation (navigates via onStartConsultation)
 *   - Open Patient Record (navigates via onOpenPatientRecord)
 *   - Confirm pending appointment with patient notification
 *   - Cancel appointment with required clinical reason and audit log
 * - Strict doctor tenant isolation: authenticated doctor can only see and mutate their own schedule.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Stethoscope,
  FileText,
  Search,
  RefreshCw,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  CalendarClock,
  RotateCcw,
  Sliders,
  Ban,
  User,
  Plus,
  Trash2,
  Check,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { useAuth } from '../../../context/useAuth';
import { doctorService } from '../../../services/doctor.service';
import './DoctorScheduleTab.css';

// ── Date Formatting Helpers ──────────────────────────────────────────

const toISODate = (date) => {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatDisplayDate = (date) => {
  if (!date) return '—';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export default function DoctorScheduleTab({
  onOpenPatientRecord,
  onStartConsultation,
}) {
  const { user } = useAuth();

  // ── 1. Date Navigation & View State ────────────────────────────────
  const todayISO = useMemo(() => toISODate(new Date()), []);
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [currentView, setCurrentView] = useState('week'); // 'day' | 'week' | 'month' | 'agenda'

  // ── 2. Filters & Search State ──────────────────────────────────────
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'confirmed' | 'waiting' | 'in-progress' | 'completed' | 'cancelled'
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'Consultation' | 'Follow-up' | 'Routine Checkup' | 'Emergency'
  const [searchQuery, setSearchQuery] = useState('');

  // ── 3. Schedule Backend Data State ─────────────────────────────────
  const [scheduleData, setScheduleData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // ── 4. Modals State ────────────────────────────────────────────────
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);

  // Reschedule Modal
  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [availableSlotsData, setAvailableSlotsData] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleError, setRescheduleError] = useState(null);

  // Cancel Modal
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  // Availability Settings Drawer/Modal
  const [availabilityModalOpen, setAvailabilityModalOpen] = useState(false);
  const [availDays, setAvailDays] = useState(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
  const [availHours, setAvailHours] = useState({ start: '09:00 AM', end: '05:00 PM' });
  const [availSlotDur, setAvailSlotDur] = useState(30);
  const [availBuffer, setAvailBuffer] = useState(10);
  const [availBlockedDates, setAvailBlockedDates] = useState([]);
  const [savingAvailability, setSavingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState(null);

  // Quick Block Date Modal
  const [blockDateModalOpen, setBlockDateModalOpen] = useState(false);
  const [blockDateVal, setBlockDateVal] = useState('');
  const [blockReasonVal, setBlockReasonVal] = useState('');
  const [savingBlockDate, setSavingBlockDate] = useState(false);
  const [blockDateError, setBlockDateError] = useState(null);

  // ── 5. Compute Date Boundaries Based on View ────────────────────────
  const dateRange = useMemo(() => {
    const parts = (selectedDate || todayISO).split('-').map(Number);
    const target = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);

    if (currentView === 'day') {
      return {
        startDate: toISODate(target),
        endDate: toISODate(target),
      };
    } else if (currentView === 'month') {
      const start = new Date(target.getFullYear(), target.getMonth(), 1);
      const end = new Date(target.getFullYear(), target.getMonth() + 1, 0);
      return {
        startDate: toISODate(start),
        endDate: toISODate(end),
      };
    } else {
      // Default: Week View (Monday to Sunday)
      const day = target.getDay();
      const diffToMon = day === 0 ? -6 : 1 - day;
      const mon = new Date(target);
      mon.setDate(target.getDate() + diffToMon);

      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);

      return {
        startDate: toISODate(mon),
        endDate: toISODate(sun),
      };
    }
  }, [selectedDate, currentView, todayISO]);

  // ── 6. Fetch Schedule from Backend ─────────────────────────────────
  const fetchSchedule = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        view: currentView,
        date: selectedDate,
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        status: statusFilter,
      };

      const res = await doctorService.getSchedule(params);
      const data = res.data?.data || res.data;
      setScheduleData(data);

      // Populate availability modal fields when loaded
      if (data?.doctorAvailability) {
        const da = data.doctorAvailability;
        if (da.availableDays) setAvailDays(da.availableDays);
        if (da.workingHours) setAvailHours(da.workingHours);
        if (da.slotDurationMinutes) setAvailSlotDur(da.slotDurationMinutes);
        if (da.bufferTimeMinutes) setAvailBuffer(da.bufferTimeMinutes);
        if (da.blockedDates) setAvailBlockedDates(da.blockedDates);
      }
    } catch (err) {
      console.error('Failed to load doctor schedule:', err);
      setError(err.response?.data?.message || 'Failed to load doctor clinical schedule.');
    } finally {
      setLoading(false);
    }
  }, [currentView, selectedDate, dateRange, statusFilter]);

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

  // ── 7. Date Navigation Controls ────────────────────────────────────
  const handleToday = () => {
    setSelectedDate(todayISO);
  };

  const handlePrevDate = () => {
    const parts = selectedDate.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);

    if (currentView === 'day') {
      d.setDate(d.getDate() - 1);
    } else if (currentView === 'month') {
      d.setMonth(d.getMonth() - 1);
    } else {
      // Week
      d.setDate(d.getDate() - 7);
    }
    setSelectedDate(toISODate(d));
  };

  const handleNextDate = () => {
    const parts = selectedDate.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);

    if (currentView === 'day') {
      d.setDate(d.getDate() + 1);
    } else if (currentView === 'month') {
      d.setMonth(d.getMonth() + 1);
    } else {
      // Week
      d.setDate(d.getDate() + 7);
    }
    setSelectedDate(toISODate(d));
  };

  // ── 8. Filtered Appointments (Search & Type) ────────────────────────
  const filteredAppointments = useMemo(() => {
    const list = scheduleData?.appointments || [];
    return list.filter((apt) => {
      // Type Filter
      if (typeFilter !== 'all' && apt.appointmentType !== typeFilter) {
        return false;
      }
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = (apt.patientName || '').toLowerCase().includes(q);
        const matchesId = (apt.patientId || '').toLowerCase().includes(q);
        const matchesToken = (apt.tokenNumber || '').toLowerCase().includes(q);
        const matchesReason = (apt.reason || '').toLowerCase().includes(q);
        return matchesName || matchesId || matchesToken || matchesReason;
      }
      return true;
    });
  }, [scheduleData?.appointments, typeFilter, searchQuery]);

  // ── 9. Fetch Available Slots for Rescheduling ───────────────────────
  const fetchAvailableSlots = useCallback(async (dateStr) => {
    if (!dateStr) return;
    try {
      setLoadingSlots(true);
      setRescheduleError(null);
      const res = await doctorService.getAvailableSlots({ date: dateStr });
      setAvailableSlotsData(res.data?.data || res.data);
    } catch (err) {
      console.error('Failed to fetch available slots:', err);
      setRescheduleError(err.response?.data?.message || 'Failed to check available slots for selected date.');
      setAvailableSlotsData(null);
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  const handleOpenRescheduleModal = (apt) => {
    setSelectedAppointment(apt);
    const initialDate = toISODate(apt.appointmentDate) || todayISO;
    setRescheduleDate(initialDate);
    setRescheduleTime(apt.appointmentTime || '');
    setRescheduleReason('');
    setRescheduleError(null);
    setRescheduleModalOpen(true);
    fetchAvailableSlots(initialDate);
  };

  const handleRescheduleDateChange = (newDateStr) => {
    setRescheduleDate(newDateStr);
    setRescheduleTime('');
    fetchAvailableSlots(newDateStr);
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleDate || !rescheduleTime) {
      setRescheduleError('Please select both a new date and an available time slot.');
      return;
    }
    try {
      setRescheduling(true);
      setRescheduleError(null);

      await doctorService.rescheduleAppointment(selectedAppointment.id, {
        newDate: rescheduleDate,
        newTime: rescheduleTime,
        reason: rescheduleReason,
      });

      setRescheduleModalOpen(false);
      setDetailsModalOpen(false);
      setActionSuccess(`Appointment rescheduled successfully to ${rescheduleDate} at ${rescheduleTime}.`);
      setTimeout(() => setActionSuccess(null), 4000);
      fetchSchedule();
    } catch (err) {
      console.error('Failed to reschedule appointment:', err);
      setRescheduleError(err.response?.data?.message || 'Failed to reschedule appointment.');
    } finally {
      setRescheduling(false);
    }
  };

  // ── 10. Cancellation Handler ───────────────────────────────────────
  const handleOpenCancelModal = (apt) => {
    setSelectedAppointment(apt);
    setCancelReason('');
    setCancelError(null);
    setCancelModalOpen(true);
  };

  const handleConfirmCancel = async () => {
    if (!cancelReason.trim()) {
      setCancelError('Please specify a clinical or administrative reason for cancellation.');
      return;
    }
    try {
      setCancelling(true);
      setCancelError(null);

      await doctorService.cancelAppointment(selectedAppointment.id, {
        reason: cancelReason,
      });

      setCancelModalOpen(false);
      setDetailsModalOpen(false);
      setActionSuccess('Appointment cancelled successfully.');
      setTimeout(() => setActionSuccess(null), 4000);
      fetchSchedule();
    } catch (err) {
      console.error('Failed to cancel appointment:', err);
      setCancelError(err.response?.data?.message || 'Failed to cancel appointment.');
    } finally {
      setCancelling(false);
    }
  };

  // ── 11. Confirm Appointment Handler ────────────────────────────────
  const handleConfirmAppointment = async (aptId) => {
    try {
      await doctorService.confirmAppointment(aptId);
      setActionSuccess('Appointment confirmed successfully.');
      setTimeout(() => setActionSuccess(null), 4000);
      if (detailsModalOpen && selectedAppointment?.id === aptId) {
        setSelectedAppointment((prev) => ({ ...prev, status: 'Confirmed' }));
      }
      fetchSchedule();
    } catch (err) {
      console.error('Failed to confirm appointment:', err);
      alert(err.response?.data?.message || 'Failed to confirm appointment.');
    }
  };

  // ── 12. Save Availability Rules ─────────────────────────────────────
  const handleToggleDay = (dayName) => {
    if (availDays.includes(dayName)) {
      if (availDays.length === 1) {
        alert('You must configure at least one working day.');
        return;
      }
      setAvailDays(availDays.filter((d) => d !== dayName));
    } else {
      setAvailDays([...availDays, dayName]);
    }
  };

  const handleSaveAvailability = async () => {
    try {
      setSavingAvailability(true);
      setAvailabilityError(null);

      // Generate slots based on working hours and slot duration
      const slots = [];
      const [startHourStr, startPeriod] = availHours.start.split(' ');
      const [endHourStr, endPeriod] = availHours.end.split(' ');
      let [sH, sM] = startHourStr.split(':').map(Number);
      let [eH, eM] = endHourStr.split(':').map(Number);
      if (startPeriod === 'PM' && sH < 12) sH += 12;
      if (startPeriod === 'AM' && sH === 12) sH = 0;
      if (endPeriod === 'PM' && eH < 12) eH += 12;
      if (endPeriod === 'AM' && eH === 12) eH = 0;

      let currentMin = sH * 60 + (sM || 0);
      const endMin = eH * 60 + (eM || 0);

      while (currentMin + availSlotDur <= endMin) {
        const h = Math.floor(currentMin / 60);
        const m = currentMin % 60;
        const p = h >= 12 ? 'PM' : 'AM';
        const displayH = h % 12 === 0 ? 12 : h % 12;
        slots.push(`${String(displayH).padStart(2, '0')}:${String(m).padStart(2, '0')} ${p}`);
        currentMin += availSlotDur + availBuffer;
      }

      await doctorService.updateAvailability({
        availableDays: availDays,
        workingHours: availHours,
        slotDurationMinutes: Number(availSlotDur),
        bufferTimeMinutes: Number(availBuffer),
        availableTimeSlots: slots.length > 0 ? slots : scheduleData?.doctorAvailability?.availableTimeSlots,
      });

      setAvailabilityModalOpen(false);
      setActionSuccess('Doctor availability and consultation hours updated successfully.');
      setTimeout(() => setActionSuccess(null), 4000);
      fetchSchedule();
    } catch (err) {
      console.error('Failed to update availability:', err);
      setAvailabilityError(err.response?.data?.message || 'Failed to update availability settings.');
    } finally {
      setSavingAvailability(false);
    }
  };

  // ── 13. Block Date Handler ──────────────────────────────────────────
  const handleSaveBlockDate = async () => {
    if (!blockDateVal) {
      setBlockDateError('Please choose a valid date to block.');
      return;
    }
    try {
      setSavingBlockDate(true);
      setBlockDateError(null);

      await doctorService.blockScheduleDate({
        date: blockDateVal,
        reason: blockReasonVal || 'Doctor unavailable',
      });

      setBlockDateModalOpen(false);
      setBlockDateVal('');
      setBlockReasonVal('');
      setActionSuccess(`Date ${blockDateVal} blocked successfully.`);
      setTimeout(() => setActionSuccess(null), 4000);
      fetchSchedule();
    } catch (err) {
      console.error('Failed to block date:', err);
      setBlockDateError(err.response?.data?.message || 'Failed to block schedule date.');
    } finally {
      setSavingBlockDate(false);
    }
  };

  const handleUnblockDate = async (dateStr) => {
    if (!confirm(`Are you sure you want to unblock ${dateStr}?`)) return;
    try {
      await doctorService.unblockScheduleDate(dateStr);
      setActionSuccess(`Date ${dateStr} unblocked successfully.`);
      setTimeout(() => setActionSuccess(null), 4000);
      fetchSchedule();
    } catch (err) {
      console.error('Failed to unblock date:', err);
      alert(err.response?.data?.message || 'Failed to unblock date.');
    }
  };

  // ── Display Range Title ─────────────────────────────────────────────
  const displayRangeTitle = useMemo(() => {
    if (currentView === 'day') {
      return formatDisplayDate(selectedDate);
    } else if (currentView === 'month') {
      const parts = selectedDate.split('-').map(Number);
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    } else {
      // Week
      return `${formatDisplayDate(dateRange.startDate)} – ${formatDisplayDate(dateRange.endDate)}`;
    }
  }, [currentView, selectedDate, dateRange]);

  const summary = scheduleData?.summary || {
    totalAppointments: 0,
    confirmed: 0,
    waiting: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
    availableSlots: 0,
    blockedPeriods: 0,
  };

  return (
    <div className="doc-schedule-container" aria-label="Doctor Clinical Schedule Workspace">
      {/* ── BREADCRUMB & PAGE HEADER ── */}
      <header className="doc-schedule-header">
        <div className="doc-schedule-header__left">
          <div className="doc-schedule-breadcrumb">
            <span>Doctor Clinical Workspace</span>
            <span>›</span>
            <strong>My Schedule</strong>
          </div>
          <h1 className="doc-schedule-title">
            <Calendar size={22} style={{ color: '#0891b2' }} />
            My Schedule
          </h1>
          <p className="doc-schedule-desc">
            View your consultation calendar, manage working hours and availability, and oversee patient bookings.
          </p>
        </div>

        <div className="doc-schedule-header__right">
          <div className="doc-doctor-badge" title="Authenticated Doctor Profile">
            <User size={15} />
            <span>
              {scheduleData?.doctor?.name || user?.fullName || 'Attending Physician'} •{' '}
              {scheduleData?.doctor?.department || user?.department || 'General Medicine'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setAvailabilityModalOpen(true)}
            className="btn btn--outline btn--sm"
            title="Configure working days and consultation hours"
          >
            <Sliders size={14} style={{ marginRight: '0.35rem' }} />
            Manage Availability
          </button>

          <button
            type="button"
            onClick={() => {
              setBlockDateVal(selectedDate);
              setBlockReasonVal('');
              setBlockDateError(null);
              setBlockDateModalOpen(true);
            }}
            className="btn btn--outline btn--sm"
            title="Block leave or conference day"
          >
            <Ban size={14} style={{ marginRight: '0.35rem' }} />
            Block Date
          </button>

          </div>
      </header>

      {/* ── SUCCESS BANNER ── */}
      {actionSuccess && (
        <div className="alert alert--success" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle2 size={16} />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* ── ERROR ALERT BANNER ── */}
      {error && (
        <div className="alert alert--danger" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
          <button type="button" onClick={fetchSchedule} className="btn btn--outline btn--sm" style={{ background: '#fff', color: '#dc2626' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── KPI SUMMARY CARDS ── */}
      <section className="doc-schedule-kpi-grid" aria-label="Schedule Summary Metrics">
        {/* 1. Today's Appointments */}
        <div
          className={`doc-schedule-kpi-card ${currentView === 'day' && selectedDate === todayISO ? 'is-active' : ''}`}
          onClick={() => {
            setSelectedDate(todayISO);
            setCurrentView('day');
            setStatusFilter('all');
          }}
          title="Click to view today's schedule"
        >
          <div className="doc-schedule-kpi-icon" style={{ background: 'rgba(8, 145, 178, 0.1)', color: '#0891b2' }}>
            <Calendar size={20} />
          </div>
          <div className="doc-schedule-kpi-info">
            <span className="doc-schedule-kpi-num">{summary.totalAppointments}</span>
            <span className="doc-schedule-kpi-label">Appointments in Range</span>
          </div>
        </div>

        {/* 2. Confirmed & Upcoming */}
        <div
          className={`doc-schedule-kpi-card ${statusFilter === 'confirmed' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'confirmed' ? 'all' : 'confirmed')}
          title="Click to filter confirmed appointments"
        >
          <div className="doc-schedule-kpi-icon" style={{ background: 'rgba(5, 150, 105, 0.1)', color: '#059669' }}>
            <CheckCircle2 size={20} />
          </div>
          <div className="doc-schedule-kpi-info">
            <span className="doc-schedule-kpi-num">{summary.confirmed}</span>
            <span className="doc-schedule-kpi-label">Confirmed & Upcoming</span>
          </div>
        </div>

        {/* 3. Available Slots */}
        <div
          className="doc-schedule-kpi-card"
          onClick={() => setCurrentView('day')}
          title="Click to view open consultation slots"
        >
          <div className="doc-schedule-kpi-icon" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb' }}>
            <Clock size={20} />
          </div>
          <div className="doc-schedule-kpi-info">
            <span className="doc-schedule-kpi-num">{summary.availableSlots}</span>
            <span className="doc-schedule-kpi-label">Open Slots in Range</span>
          </div>
        </div>

        {/* 4. Waiting / Checked In */}
        <div
          className={`doc-schedule-kpi-card ${statusFilter === 'waiting' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'waiting' ? 'all' : 'waiting')}
          title="Click to view waiting patients"
        >
          <div className="doc-schedule-kpi-icon" style={{ background: 'rgba(217, 119, 6, 0.1)', color: '#d97706' }}>
            <User size={20} />
          </div>
          <div className="doc-schedule-kpi-info">
            <span className="doc-schedule-kpi-num">{summary.waiting}</span>
            <span className="doc-schedule-kpi-label">Waiting & Checked In</span>
          </div>
        </div>

        {/* 5. Blocked / Holidays */}
        <div
          className="doc-schedule-kpi-card"
          onClick={() => setAvailabilityModalOpen(true)}
          title="Click to manage blocked periods"
        >
          <div className="doc-schedule-kpi-icon" style={{ background: 'rgba(220, 38, 38, 0.1)', color: '#dc2626' }}>
            <Ban size={20} />
          </div>
          <div className="doc-schedule-kpi-info">
            <span className="doc-schedule-kpi-num">{summary.blockedPeriods}</span>
            <span className="doc-schedule-kpi-label">Blocked Days & Holidays</span>
          </div>
        </div>
      </section>

      {/* ── DATE NAVIGATION & VIEW SWITCHER BAR ── */}
      <section className="doc-schedule-nav-bar" aria-label="Schedule Calendar Controls">
        <div className="doc-schedule-nav-left">
          <button
            type="button"
            onClick={handleToday}
            className="doc-schedule-nav-btn"
            title="Jump to Today"
          >
            Today
          </button>

          <button
            type="button"
            onClick={handlePrevDate}
            className="doc-schedule-nav-btn"
            title="Previous period"
            aria-label="Previous Period"
          >
            <ChevronLeft size={16} />
          </button>

          <button
            type="button"
            onClick={handleNextDate}
            className="doc-schedule-nav-btn"
            title="Next period"
            aria-label="Next Period"
          >
            <ChevronRight size={16} />
          </button>

          <span className="doc-schedule-current-range">
            <Calendar size={16} style={{ color: '#0891b2' }} />
            {displayRangeTitle}
          </span>

          <input
            type="date"
            className="doc-schedule-date-input"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(e.target.value);
            }}
            title="Pick a specific date"
          />
        </div>

        {/* View Switcher Pills */}
        <div className="doc-schedule-view-switcher" role="tablist" aria-label="Calendar Views">
          <button
            type="button"
            role="tab"
            aria-selected={currentView === 'day'}
            className={`doc-schedule-view-btn ${currentView === 'day' ? 'is-active' : ''}`}
            onClick={() => setCurrentView('day')}
          >
            Day
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentView === 'week'}
            className={`doc-schedule-view-btn ${currentView === 'week' ? 'is-active' : ''}`}
            onClick={() => setCurrentView('week')}
          >
            Week
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentView === 'month'}
            className={`doc-schedule-view-btn ${currentView === 'month' ? 'is-active' : ''}`}
            onClick={() => setCurrentView('month')}
          >
            Month
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentView === 'agenda'}
            className={`doc-schedule-view-btn ${currentView === 'agenda' ? 'is-active' : ''}`}
            onClick={() => setCurrentView('agenda')}
          >
            Agenda
          </button>
        </div>
      </section>

      {/* ── SEARCH & FILTERS BAR ── */}
      <section className="doc-schedule-filter-bar" aria-label="Schedule Filters">
        <div className="doc-schedule-search-box">
          <Search size={15} className="doc-schedule-search-icon" />
          <input
            type="text"
            className="doc-schedule-search-input"
            placeholder="Search patient, ID, token, reason..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="doc-schedule-filter-controls">
          <select
            className="form-select"
            style={{ fontSize: '0.8rem', padding: '0.35rem 0.65rem', minWidth: '130px' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by appointment status"
          >
            <option value="all">All Statuses</option>
            <option value="confirmed">Confirmed / Scheduled</option>
            <option value="waiting">Waiting / Checked In</option>
            <option value="in-progress">In-Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            className="form-select"
            style={{ fontSize: '0.8rem', padding: '0.35rem 0.65rem', minWidth: '130px' }}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by appointment type"
          >
            <option value="all">All Types</option>
            <option value="Consultation">Consultation</option>
            <option value="Follow-up">Follow-up</option>
            <option value="Routine Checkup">Routine Checkup</option>
            <option value="Emergency">Emergency</option>
          </select>

          {(statusFilter !== 'all' || typeFilter !== 'all' || searchQuery.trim()) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setTypeFilter('all');
                setSearchQuery('');
              }}
              className="btn btn--outline btn--sm"
              title="Reset all filters"
            >
              <RotateCcw size={13} style={{ marginRight: '0.25rem' }} />
              Reset
            </button>
          )}
        </div>
      </section>

      {/* ── LOADING SPINNER ── */}
      {loading && !scheduleData ? (
        <div style={{ textAlign: 'center', padding: '3.5rem 0' }}>
          <div className="spinner" style={{ margin: '0 auto 1rem auto' }} />
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Loading doctor schedule, appointment calendar, and available slots...
          </p>
        </div>
      ) : (
        <>
          {/* ═══════════════════════════════════════════════════════════════
              VIEW 1: WEEK VIEW (DEFAULT)
              ═══════════════════════════════════════════════════════════════ */}
          {currentView === 'week' && (
            <div className="doc-week-grid" aria-label="7-Day Schedule Grid">
              {(scheduleData?.days || []).map((day) => {
                const isSelected = day.date === selectedDate;
                const isToday = day.date === todayISO;

                // Filter appointments by search & type
                const dayApts = (day.appointments || []).filter((apt) => {
                  if (typeFilter !== 'all' && apt.appointmentType !== typeFilter) return false;
                  if (searchQuery.trim()) {
                    const q = searchQuery.toLowerCase();
                    return (
                      (apt.patientName || '').toLowerCase().includes(q) ||
                      (apt.patientId || '').toLowerCase().includes(q) ||
                      (apt.tokenNumber || '').toLowerCase().includes(q) ||
                      (apt.reason || '').toLowerCase().includes(q)
                    );
                  }
                  return true;
                });

                return (
                  <div
                    key={day.date}
                    className={`doc-week-col ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`}
                  >
                    {/* Header */}
                    <div
                      className="doc-week-col__header"
                      onClick={() => {
                        setSelectedDate(day.date);
                        setCurrentView('day');
                      }}
                      style={{ cursor: 'pointer' }}
                      title="Click to view Day timeline"
                    >
                      <span className="doc-week-day-name">{day.dayName.slice(0, 3)}</span>
                      <span className="doc-week-day-date">{day.date.split('-')[2]}</span>

                      {/* Status Tags */}
                      {day.isHoliday && (
                        <span className="doc-week-col__status-tag" style={{ background: '#dbeafe', color: '#1e40af' }}>
                          Holiday: {day.holidayName || 'Hospital Holiday'}
                        </span>
                      )}
                      {day.isHospitalClosed && !day.isHoliday && (
                        <span className="doc-week-col__status-tag" style={{ background: '#f1f5f9', color: '#475569' }}>
                          Hospital Closed
                        </span>
                      )}
                      {day.isBlocked && (
                        <span className="doc-week-col__status-tag" style={{ background: '#fee2e2', color: '#991b1b' }}>
                          Blocked: {day.blockedReason || 'Leave'}
                        </span>
                      )}
                      {!day.isWorkingDay && !day.isBlocked && !day.isHoliday && (
                        <span className="doc-week-col__status-tag" style={{ background: '#f8fafc', color: '#94a3b8' }}>
                          Off Day
                        </span>
                      )}

                      <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                        {dayApts.length} booked • {day.availableSlotsCount} open
                      </span>
                    </div>

                    {/* Column Body / Appointments */}
                    <div className="doc-week-col__body">
                      {dayApts.length > 0 ? (
                        dayApts.map((apt) => {
                          const isUrgent = apt.priority === 'Urgent';
                          const statusClass =
                            apt.status === 'Waiting' || apt.status === 'Checked In'
                              ? 'doc-apt-card--waiting'
                              : apt.status === 'Completed'
                              ? 'doc-apt-card--completed'
                              : apt.status === 'Cancelled'
                              ? 'doc-apt-card--cancelled'
                              : isUrgent
                              ? 'doc-apt-card--urgent'
                              : '';

                          return (
                            <div
                              key={apt.id}
                              className={`doc-apt-card ${statusClass}`}
                              onClick={() => {
                                setSelectedAppointment(apt);
                                setDetailsModalOpen(true);
                              }}
                              title="Click to view appointment details & actions"
                            >
                              <div className="doc-apt-card__top">
                                <span className="doc-apt-card__time">
                                  <Clock size={11} />
                                  {apt.appointmentTime}
                                </span>
                                <span
                                  className="badge"
                                  style={{
                                    fontSize: '0.62rem',
                                    padding: '0.1rem 0.35rem',
                                    background:
                                      apt.status === 'Completed'
                                        ? 'rgba(5, 150, 105, 0.15)'
                                        : apt.status === 'Waiting'
                                        ? 'rgba(217, 119, 6, 0.15)'
                                        : 'rgba(8, 145, 178, 0.15)',
                                    color:
                                      apt.status === 'Completed'
                                        ? '#059669'
                                        : apt.status === 'Waiting'
                                        ? '#d97706'
                                        : '#0891b2',
                                  }}
                                >
                                  {apt.status}
                                </span>
                              </div>

                              <div className="doc-apt-card__patient">
                                {apt.patientName}
                              </div>

                              <div className="doc-apt-card__meta">
                                <span>{apt.tokenNumber}</span>
                                <span>{apt.appointmentType}</span>
                              </div>
                            </div>
                          );
                        })
                      ) : day.isBlocked || day.isHoliday || !day.isWorkingDay ? (
                        <div style={{ textAlign: 'center', padding: '1.5rem 0.5rem', color: '#94a3b8', fontSize: '0.75rem' }}>
                          Unavailable
                        </div>
                      ) : (
                        <div
                          style={{
                            textAlign: 'center',
                            padding: '1.5rem 0.5rem',
                            color: '#059669',
                            fontSize: '0.72rem',
                            border: '1px dashed rgba(5, 150, 105, 0.3)',
                            borderRadius: '6px',
                            background: 'rgba(5, 150, 105, 0.02)',
                            cursor: 'pointer',
                          }}
                          onClick={() => {
                            setSelectedDate(day.date);
                            setCurrentView('day');
                          }}
                        >
                          {day.availableSlotsCount} Slots Available
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════
              VIEW 2: DAY VIEW (SLOT TIMELINE)
              ═══════════════════════════════════════════════════════════════ */}
          {currentView === 'day' && (
            <div className="doc-day-view" aria-label="Daily Schedule Timeline">
              {/* Day Header Banner */}
              {(() => {
                const dayObj = (scheduleData?.days || []).find((d) => d.date === selectedDate);
                if (!dayObj) return null;

                if (dayObj.isHoliday) {
                  return (
                    <div className="doc-day-banner" style={{ background: '#dbeafe', color: '#1e40af', border: '1px solid #93c5fd' }}>
                      <Info size={18} />
                      <span>
                        <strong>Hospital Holiday:</strong> {dayObj.holidayName || 'Closed for official holiday'}. Outpatient consultations are blocked.
                      </span>
                    </div>
                  );
                }
                if (dayObj.isBlocked) {
                  return (
                    <div className="doc-day-banner" style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5' }}>
                      <Ban size={18} />
                      <span>
                        <strong>Doctor Blocked:</strong> {dayObj.blockedReason || 'Unavailable'}. You have blocked consultations on this date.
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUnblockDate(selectedDate)}
                        className="btn btn--outline btn--sm"
                        style={{ marginLeft: 'auto', background: '#fff', color: '#991b1b', fontSize: '0.75rem' }}
                      >
                        Unblock This Date
                      </button>
                    </div>
                  );
                }
                if (!dayObj.isWorkingDay) {
                  return (
                    <div className="doc-day-banner" style={{ background: '#f8fafc', color: '#475569', border: '1px solid #e2e8f0' }}>
                      <Clock size={18} />
                      <span>
                        <strong>Non-Working Day:</strong> {dayObj.dayName} is not configured in your weekly working schedule.
                      </span>
                      <button
                        type="button"
                        onClick={() => setAvailabilityModalOpen(true)}
                        className="btn btn--outline btn--sm"
                        style={{ marginLeft: 'auto', fontSize: '0.75rem' }}
                      >
                        Edit Availability
                      </button>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Hourly / Slot Timeline */}
              <div className="doc-day-timeline">
                {(() => {
                  const dayObj = (scheduleData?.days || []).find((d) => d.date === selectedDate);
                  const slots = dayObj?.slots || [];

                  if (slots.length === 0) {
                    return (
                      <div className="doc-empty-state" style={{ padding: '3rem 1rem' }}>
                        <Clock size={36} style={{ color: '#94a3b8', margin: '0 auto 0.5rem auto' }} />
                        <h3>No Consultation Slots Configured</h3>
                        <p>Configure your consultation hours and time slots in Availability Settings.</p>
                        <button
                          type="button"
                          onClick={() => setAvailabilityModalOpen(true)}
                          className="btn btn--primary btn--sm"
                          style={{ marginTop: '0.75rem' }}
                        >
                          Configure Slots
                        </button>
                      </div>
                    );
                  }

                  return slots.map((slot) => {
                    const apt = slot.appointment;
                    const isBooked = Boolean(apt);

                    return (
                      <div
                        key={slot.time}
                        className={`doc-slot-row ${
                          slot.isAvailable
                            ? 'doc-slot-row--available'
                            : isBooked
                            ? 'doc-slot-row--booked'
                            : 'doc-slot-row--blocked'
                        }`}
                      >
                        <div className="doc-slot-time">
                          <Clock size={14} style={{ color: isBooked ? '#0891b2' : '#059669' }} />
                          {slot.time}
                        </div>

                        <div className="doc-slot-content">
                          {isBooked ? (
                            <>
                              <div>
                                <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                                  {apt.patientName}
                                </span>{' '}
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                  ({apt.patientId}) • Token: <strong>{apt.tokenNumber}</strong>
                                </span>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                                  {apt.appointmentType} • {apt.reason}
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span
                                  className="badge"
                                  style={{
                                    fontSize: '0.72rem',
                                    background:
                                      apt.status === 'Completed'
                                        ? 'rgba(5, 150, 105, 0.15)'
                                        : apt.status === 'Waiting'
                                        ? 'rgba(217, 119, 6, 0.15)'
                                        : 'rgba(8, 145, 178, 0.15)',
                                    color:
                                      apt.status === 'Completed'
                                        ? '#059669'
                                        : apt.status === 'Waiting'
                                        ? '#d97706'
                                        : '#0891b2',
                                  }}
                                >
                                  {apt.status}
                                </span>

                                {apt.status === 'Pending' && (
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmAppointment(apt.id)}
                                    className="btn btn--outline btn--sm"
                                    style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem', color: '#059669', borderColor: '#059669' }}
                                    title="Confirm this appointment"
                                  >
                                    <Check size={12} style={{ marginRight: '0.2rem' }} />
                                    Confirm
                                  </button>
                                )}

                                {['Waiting', 'Checked In', 'In-Progress'].includes(apt.status) && onStartConsultation && (
                                  <button
                                    type="button"
                                    onClick={() => onStartConsultation(apt)}
                                    className="btn btn--primary btn--sm"
                                    style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                                    title="Start or continue clinical consultation"
                                  >
                                    <Stethoscope size={12} style={{ marginRight: '0.2rem' }} />
                                    Consult
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedAppointment(apt);
                                    setDetailsModalOpen(true);
                                  }}
                                  className="btn btn--outline btn--sm"
                                  style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                                  title="View appointment details"
                                >
                                  <Eye size={12} style={{ marginRight: '0.2rem' }} />
                                  Details
                                </button>
                              </div>
                            </>
                          ) : slot.isAvailable ? (
                            <div style={{ color: '#059669', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <CheckCircle2 size={14} />
                              <span>Slot Available for Patient Booking</span>
                            </div>
                          ) : (
                            <div style={{ color: '#94a3b8', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <Ban size={14} />
                              <span>Slot Unavailable ({slot.status.replace('_', ' ')})</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════
              VIEW 3: MONTH VIEW (CALENDAR GRID)
              ═══════════════════════════════════════════════════════════════ */}
          {currentView === 'month' && (
            <div className="doc-month-grid" aria-label="Monthly Schedule Calendar">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="doc-month-header-cell">
                  {d}
                </div>
              ))}

              {(scheduleData?.days || []).map((day) => {
                const isToday = day.date === todayISO;
                const isSelected = day.date === selectedDate;
                const aptCount = (day.appointments || []).length;

                return (
                  <div
                    key={day.date}
                    className={`doc-month-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => {
                      setSelectedDate(day.date);
                      setCurrentView('day');
                    }}
                    title="Click to view day timeline"
                  >
                    <div className="doc-month-cell__top">
                      <span className="doc-month-cell__num">{day.date.split('-')[2]}</span>
                      {isToday && (
                        <span style={{ fontSize: '0.62rem', color: '#0891b2', fontWeight: 700 }}>
                          TODAY
                        </span>
                      )}
                    </div>

                    <div className="doc-month-cell__badges">
                      {day.isHoliday && (
                        <span className="doc-month-badge" style={{ background: '#dbeafe', color: '#1e40af' }}>
                          Holiday
                        </span>
                      )}
                      {day.isBlocked && (
                        <span className="doc-month-badge" style={{ background: '#fee2e2', color: '#991b1b' }}>
                          Blocked
                        </span>
                      )}
                      {aptCount > 0 && (
                        <span className="doc-month-badge" style={{ background: 'rgba(8, 145, 178, 0.15)', color: '#0891b2' }}>
                          {aptCount} Apt{aptCount > 1 ? 's' : ''}
                        </span>
                      )}
                      {day.isWorkingDay && !day.isBlocked && !day.isHoliday && (
                        <span className="doc-month-badge" style={{ background: 'rgba(5, 150, 105, 0.1)', color: '#059669' }}>
                          {day.availableSlotsCount} Open
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════
              VIEW 4: AGENDA / LIST VIEW
              ═══════════════════════════════════════════════════════════════ */}
          {currentView === 'agenda' && (
            <div className="doc-agenda-panel" aria-label="Appointments Agenda List">
              {filteredAppointments.length > 0 ? (
                <div style={{ overflowX: 'auto' }}>
                  <table className="doc-agenda-table">
                    <thead>
                      <tr>
                        <th>Date & Time</th>
                        <th>Token</th>
                        <th>Patient Information</th>
                        <th>Department & Type</th>
                        <th>Reason for Visit</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAppointments.map((apt) => (
                        <tr key={apt.id}>
                          <td>
                            <strong>{formatDisplayDate(apt.appointmentDate)}</strong>
                            <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>
                              {apt.appointmentTime}
                            </div>
                          </td>

                          <td>
                            <span className="badge badge--neutral" style={{ fontWeight: 700 }}>
                              {apt.tokenNumber}
                            </span>
                          </td>

                          <td>
                            <strong style={{ color: 'var(--text-primary)' }}>{apt.patientName}</strong>
                            <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>
                              {apt.patientId} • {apt.patientGender} • {apt.patientAge}
                            </div>
                          </td>

                          <td>
                            <div>{apt.department}</div>
                            <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>
                              {apt.appointmentType}
                            </div>
                          </td>

                          <td style={{ maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {apt.reason}
                          </td>

                          <td>
                            <span
                              className="badge"
                              style={{
                                background: apt.priority === 'Urgent' ? 'rgba(220, 38, 38, 0.15)' : 'rgba(100, 116, 139, 0.1)',
                                color: apt.priority === 'Urgent' ? '#dc2626' : '#64748b',
                                fontWeight: apt.priority === 'Urgent' ? 700 : 500,
                              }}
                            >
                              {apt.priority}
                            </span>
                          </td>

                          <td>
                            <span
                              className="badge"
                              style={{
                                background:
                                  apt.status === 'Completed'
                                    ? 'rgba(5, 150, 105, 0.15)'
                                    : apt.status === 'Waiting'
                                    ? 'rgba(217, 119, 6, 0.15)'
                                    : apt.status === 'Cancelled'
                                    ? 'rgba(220, 38, 38, 0.15)'
                                    : 'rgba(8, 145, 178, 0.15)',
                                color:
                                  apt.status === 'Completed'
                                    ? '#059669'
                                    : apt.status === 'Waiting'
                                    ? '#d97706'
                                    : apt.status === 'Cancelled'
                                    ? '#dc2626'
                                    : '#0891b2',
                              }}
                            >
                              {apt.status}
                            </span>
                          </td>

                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAppointment(apt);
                                  setDetailsModalOpen(true);
                                }}
                                className="btn btn--outline btn--sm"
                                style={{ padding: '0.2rem 0.45rem' }}
                                title="View details"
                              >
                                <Eye size={13} />
                              </button>

                              {onOpenPatientRecord && apt.patientMongoId && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPatientRecord(apt.patientMongoId)}
                                  className="btn btn--outline btn--sm"
                                  style={{ padding: '0.2rem 0.45rem' }}
                                  title="Open patient medical record"
                                >
                                  <FileText size={13} />
                                </button>
                              )}

                              {['Waiting', 'Checked In', 'In-Progress'].includes(apt.status) && onStartConsultation && (
                                <button
                                  type="button"
                                  onClick={() => onStartConsultation(apt)}
                                  className="btn btn--primary btn--sm"
                                  style={{ padding: '0.2rem 0.45rem' }}
                                  title="Start clinical consultation"
                                >
                                  <Stethoscope size={13} />
                                </button>
                              )}

                              {!['Completed', 'Cancelled'].includes(apt.status) && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRescheduleModal(apt)}
                                  className="btn btn--outline btn--sm"
                                  style={{ padding: '0.2rem 0.45rem' }}
                                  title="Reschedule appointment"
                                >
                                  <CalendarClock size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="doc-empty-state" style={{ padding: '3.5rem 1rem', textAlign: 'center' }}>
                  <Calendar size={36} style={{ color: '#94a3b8', margin: '0 auto 0.5rem auto' }} />
                  <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>No Appointments Found</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                    There are no scheduled appointments matching your active date range and filter criteria.
                  </p>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MODAL 1: APPOINTMENT DETAILS MODAL
          ═══════════════════════════════════════════════════════════════ */}
      {detailsModalOpen && selectedAppointment && (
        <div className="doc-modal-overlay" role="dialog" aria-modal="true">
          <div className="doc-modal-content" style={{ maxWidth: '620px', width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Calendar size={18} style={{ color: '#0891b2' }} />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Appointment Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailsModalOpen(false)}
                className="btn btn--outline btn--sm"
                style={{ padding: '0.25rem 0.5rem' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Patient Header Block */}
            <div style={{ background: 'var(--bg-surface, #f8fafc)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.85rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {selectedAppointment.patientName}
                </h4>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                  Patient ID: <strong>{selectedAppointment.patientId}</strong> • Phone: {selectedAppointment.patientPhone}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                  Gender: {selectedAppointment.patientGender} • Age: {selectedAppointment.patientAge} • Blood: {selectedAppointment.patientBloodGroup}
                </div>
              </div>

              {onOpenPatientRecord && selectedAppointment.patientMongoId && (
                <button
                  type="button"
                  onClick={() => {
                    setDetailsModalOpen(false);
                    onOpenPatientRecord(selectedAppointment.patientMongoId);
                  }}
                  className="btn btn--outline btn--sm"
                  title="Open complete clinical record"
                >
                  <FileText size={14} style={{ marginRight: '0.3rem' }} />
                  Record
                </button>
              )}
            </div>

            {/* Appointment Details Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', fontSize: '0.82rem', marginBottom: '1rem' }}>
              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.72rem' }}>Appointment Date</span>
                <strong>{formatDisplayDate(selectedAppointment.appointmentDate)}</strong>
              </div>

              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.72rem' }}>Time Slot</span>
                <strong>{selectedAppointment.appointmentTime}</strong>
              </div>

              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.72rem' }}>Token & Department</span>
                <strong>{selectedAppointment.tokenNumber} • {selectedAppointment.department}</strong>
              </div>

              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.72rem' }}>Appointment Type & Fee</span>
                <strong>{selectedAppointment.appointmentType} • ${selectedAppointment.consultationFee}</strong>
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.72rem' }}>Reason for Visit</span>
                <p style={{ margin: '0.2rem 0 0 0', background: 'var(--bg-surface)', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                  {selectedAppointment.reason}
                </p>
              </div>

              {selectedAppointment.notes && (
                <div style={{ gridColumn: 'span 2' }}>
                  <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.72rem' }}>Clinical Notes / History</span>
                  <p style={{ margin: '0.2rem 0 0 0', background: 'var(--bg-surface)', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', whiteSpace: 'pre-line' }}>
                    {selectedAppointment.notes}
                  </p>
                </div>
              )}

              {selectedAppointment.cancellationReason && (
                <div style={{ gridColumn: 'span 2' }}>
                  <span style={{ color: '#dc2626', display: 'block', fontSize: '0.72rem', fontWeight: 700 }}>Cancellation Reason</span>
                  <p style={{ margin: '0.2rem 0 0 0', background: '#fee2e2', color: '#991b1b', padding: '0.5rem', borderRadius: '6px', border: '1px solid #fca5a5' }}>
                    {selectedAppointment.cancellationReason}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.85rem' }}>
              {selectedAppointment.status === 'Pending' && (
                <button
                  type="button"
                  onClick={() => handleConfirmAppointment(selectedAppointment.id)}
                  className="btn btn--outline btn--sm"
                  style={{ color: '#059669', borderColor: '#059669' }}
                >
                  <Check size={14} style={{ marginRight: '0.3rem' }} />
                  Confirm Appointment
                </button>
              )}

              {['Waiting', 'Checked In', 'In-Progress'].includes(selectedAppointment.status) && onStartConsultation && (
                <button
                  type="button"
                  onClick={() => {
                    setDetailsModalOpen(false);
                    onStartConsultation(selectedAppointment);
                  }}
                  className="btn btn--primary btn--sm"
                >
                  <Stethoscope size={14} style={{ marginRight: '0.3rem' }} />
                  Start Consultation
                </button>
              )}

              {!['Completed', 'Cancelled'].includes(selectedAppointment.status) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailsModalOpen(false);
                      handleOpenRescheduleModal(selectedAppointment);
                    }}
                    className="btn btn--outline btn--sm"
                  >
                    <CalendarClock size={14} style={{ marginRight: '0.3rem' }} />
                    Reschedule
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDetailsModalOpen(false);
                      handleOpenCancelModal(selectedAppointment);
                    }}
                    className="btn btn--outline btn--sm"
                    style={{ color: '#dc2626', borderColor: '#dc2626' }}
                  >
                    <XCircle size={14} style={{ marginRight: '0.3rem' }} />
                    Cancel
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setDetailsModalOpen(false)}
                className="btn btn--outline btn--sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MODAL 2: SAFE RESCHEDULE MODAL (CONFLICT PREVENTED)
          ═══════════════════════════════════════════════════════════════ */}
      {rescheduleModalOpen && selectedAppointment && (
        <div className="doc-modal-overlay" role="dialog" aria-modal="true">
          <div className="doc-modal-content" style={{ maxWidth: '540px', width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <CalendarClock size={18} style={{ color: '#0891b2' }} />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Reschedule Appointment</h3>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleModalOpen(false)}
                className="btn btn--outline btn--sm"
                style={{ padding: '0.25rem 0.5rem' }}
              >
                <X size={16} />
              </button>
            </div>

            {rescheduleError && (
              <div className="alert alert--danger" style={{ marginBottom: '1rem', fontSize: '0.82rem' }}>
                <AlertCircle size={15} style={{ marginRight: '0.35rem' }} />
                {rescheduleError}
              </div>
            )}

            <div style={{ background: 'var(--bg-surface)', padding: '0.75rem', borderRadius: '6px', marginBottom: '1rem', fontSize: '0.82rem' }}>
              <div>Patient: <strong>{selectedAppointment.patientName}</strong> ({selectedAppointment.patientId})</div>
              <div style={{ color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                Current: {formatDisplayDate(selectedAppointment.appointmentDate)} at {selectedAppointment.appointmentTime}
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Select New Date</label>
              <input
                type="date"
                className="form-input"
                min={todayISO}
                value={rescheduleDate}
                onChange={(e) => handleRescheduleDateChange(e.target.value)}
              />
            </div>

            {/* Real-time Available Slots */}
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                <span>Select Available Consultation Slot</span>
                {loadingSlots && <span style={{ color: '#0891b2' }}>Checking availability...</span>}
              </label>

              {availableSlotsData?.isHoliday ? (
                <div style={{ background: '#dbeafe', color: '#1e40af', padding: '0.6rem', borderRadius: '6px', fontSize: '0.78rem' }}>
                  Hospital is closed on this date ({availableSlotsData.holidayName}). Please choose another date.
                </div>
              ) : availableSlotsData?.isBlocked ? (
                <div style={{ background: '#fee2e2', color: '#991b1b', padding: '0.6rem', borderRadius: '6px', fontSize: '0.78rem' }}>
                  Doctor has blocked this date ({availableSlotsData.blockedReason || 'Unavailable'}).
                </div>
              ) : availableSlotsData?.isWorkingDay === false ? (
                <div style={{ background: '#f1f5f9', color: '#475569', padding: '0.6rem', borderRadius: '6px', fontSize: '0.78rem' }}>
                  Doctor is not scheduled to work on {availableSlotsData.dayName}s.
                </div>
              ) : (
                <div className="doc-slots-cloud" style={{ maxHeight: '140px' }}>
                  {(availableSlotsData?.slots || []).map((slot) => {
                    const isSelected = rescheduleTime === slot.time;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.isAvailable}
                        onClick={() => setRescheduleTime(slot.time)}
                        className={`doc-slot-chip ${
                          slot.isAvailable ? 'doc-slot-chip--avail' : 'doc-slot-chip--booked'
                        }`}
                        style={{
                          cursor: slot.isAvailable ? 'pointer' : 'not-allowed',
                          borderColor: isSelected ? '#0891b2' : undefined,
                          background: isSelected ? '#0891b2' : undefined,
                          color: isSelected ? '#ffffff' : undefined,
                        }}
                      >
                        {slot.time}
                        {!slot.isAvailable && ' (Booked)'}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Reason for Rescheduling</label>
              <textarea
                className="form-input"
                rows={2}
                placeholder="Clinical reason or patient requested change..."
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={() => setRescheduleModalOpen(false)}
                className="btn btn--outline btn--sm"
                disabled={rescheduling}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReschedule}
                className="btn btn--primary btn--sm"
                disabled={rescheduling || !rescheduleTime}
              >
                {rescheduling ? 'Rescheduling...' : 'Confirm Reschedule'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MODAL 3: CANCEL APPOINTMENT MODAL (AUDIT REASON REQUIRED)
          ═══════════════════════════════════════════════════════════════ */}
      {cancelModalOpen && selectedAppointment && (
        <div className="doc-modal-overlay" role="dialog" aria-modal="true">
          <div className="doc-modal-content" style={{ maxWidth: '480px', width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#dc2626' }}>
                <AlertTriangle size={18} />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Cancel Appointment</h3>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="btn btn--outline btn--sm"
                style={{ padding: '0.25rem 0.5rem' }}
              >
                <X size={16} />
              </button>
            </div>

            {cancelError && (
              <div className="alert alert--danger" style={{ marginBottom: '1rem', fontSize: '0.82rem' }}>
                <AlertCircle size={15} style={{ marginRight: '0.35rem' }} />
                {cancelError}
              </div>
            )}

            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Are you sure you want to cancel the appointment for <strong>{selectedAppointment.patientName}</strong> on{' '}
              <strong>{formatDisplayDate(selectedAppointment.appointmentDate)}</strong> at <strong>{selectedAppointment.appointmentTime}</strong>?
            </p>

            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Cancellation Reason <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <textarea
                className="form-input"
                rows={3}
                placeholder="Reason for cancellation (will be recorded in audit log and sent to patient)..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="btn btn--outline btn--sm"
                disabled={cancelling}
              >
                Keep Appointment
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="btn btn--sm"
                style={{ background: '#dc2626', color: '#ffffff', border: 'none' }}
                disabled={cancelling || !cancelReason.trim()}
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MODAL 4: MANAGE DOCTOR AVAILABILITY SETTINGS
          ═══════════════════════════════════════════════════════════════ */}
      {availabilityModalOpen && (
        <div className="doc-modal-overlay" role="dialog" aria-modal="true">
          <div className="doc-modal-content" style={{ maxWidth: '640px', width: '100%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Sliders size={18} style={{ color: '#0891b2' }} />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Doctor Availability & Working Schedule</h3>
              </div>
              <button
                type="button"
                onClick={() => setAvailabilityModalOpen(false)}
                className="btn btn--outline btn--sm"
                style={{ padding: '0.25rem 0.5rem' }}
              >
                <X size={16} />
              </button>
            </div>

            {availabilityError && (
              <div className="alert alert--danger" style={{ marginBottom: '1rem', fontSize: '0.82rem' }}>
                <AlertCircle size={15} style={{ marginRight: '0.35rem' }} />
                {availabilityError}
              </div>
            )}

            {/* 1. Working Days */}
            <div className="doc-avail-section">
              <span className="doc-avail-section-title">
                <Calendar size={15} style={{ color: '#0891b2' }} />
                Working Days (Weekly Recurring Schedule)
              </span>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '0 0 0.5rem 0' }}>
                Toggle days you are available for outpatient consultations. Days with existing bookings cannot be removed without first rescheduling those appointments.
              </p>
              <div className="doc-day-toggles">
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => {
                  const isSelected = availDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleToggleDay(day)}
                      className={`doc-day-chip ${isSelected ? 'is-selected' : ''}`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Working Hours & Slot Duration */}
            <div className="doc-avail-section">
              <span className="doc-avail-section-title">
                <Clock size={15} style={{ color: '#0891b2' }} />
                Consultation Hours & Slot Duration
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginTop: '0.4rem' }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Start Time</label>
                  <select
                    className="form-select"
                    value={availHours.start}
                    onChange={(e) => setAvailHours({ ...availHours, start: e.target.value })}
                  >
                    {['08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>End Time</label>
                  <select
                    className="form-select"
                    value={availHours.end}
                    onChange={(e) => setAvailHours({ ...availHours, end: e.target.value })}
                  >
                    {['03:00 PM', '04:00 PM', '05:00 PM', '06:00 PM', '07:00 PM', '08:00 PM'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Slot Duration</label>
                  <select
                    className="form-select"
                    value={availSlotDur}
                    onChange={(e) => setAvailSlotDur(Number(e.target.value))}
                  >
                    <option value={15}>15 Minutes</option>
                    <option value={20}>20 Minutes</option>
                    <option value={30}>30 Minutes</option>
                    <option value={45}>45 Minutes</option>
                    <option value={60}>60 Minutes</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 3. Blocked Dates & Leave List */}
            <div className="doc-avail-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="doc-avail-section-title">
                  <Ban size={15} style={{ color: '#dc2626' }} />
                  Blocked Dates & Approved Leave ({availBlockedDates.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBlockDateVal(todayISO);
                    setBlockReasonVal('');
                    setBlockDateError(null);
                    setBlockDateModalOpen(true);
                  }}
                  className="btn btn--outline btn--sm"
                  style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                >
                  <Plus size={12} style={{ marginRight: '0.2rem' }} />
                  Block Date
                </button>
              </div>

              {availBlockedDates.length > 0 ? (
                <div style={{ maxHeight: '140px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px', background: 'var(--bg-surface)' }}>
                  {availBlockedDates.map((b) => (
                    <div
                      key={b.date}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '0.45rem 0.75rem',
                        borderBottom: '1px solid var(--border-color)',
                        fontSize: '0.78rem',
                      }}
                    >
                      <div>
                        <strong>{b.date}</strong> — <span style={{ color: 'var(--text-secondary)' }}>{b.reason}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnblockDate(b.date)}
                        className="btn btn--outline btn--sm"
                        style={{ color: '#dc2626', borderColor: '#fca5a5', padding: '0.15rem 0.4rem', fontSize: '0.7rem' }}
                        title="Unblock date"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontStyle: 'italic', margin: '0.25rem 0 0 0' }}>
                  No specific dates are currently blocked.
                </p>
              )}
            </div>

            {/* Save Buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.85rem' }}>
              <button
                type="button"
                onClick={() => setAvailabilityModalOpen(false)}
                className="btn btn--outline btn--sm"
                disabled={savingAvailability}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAvailability}
                className="btn btn--primary btn--sm"
                disabled={savingAvailability}
              >
                {savingAvailability ? 'Saving...' : 'Save Availability'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MODAL 5: QUICK BLOCK DATE MODAL
          ═══════════════════════════════════════════════════════════════ */}
      {blockDateModalOpen && (
        <div className="doc-modal-overlay" role="dialog" aria-modal="true">
          <div className="doc-modal-content" style={{ maxWidth: '440px', width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#dc2626' }}>
                <Ban size={18} />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Block Schedule Date</h3>
              </div>
              <button
                type="button"
                onClick={() => setBlockDateModalOpen(false)}
                className="btn btn--outline btn--sm"
                style={{ padding: '0.25rem 0.5rem' }}
              >
                <X size={16} />
              </button>
            </div>

            {blockDateError && (
              <div className="alert alert--danger" style={{ marginBottom: '1rem', fontSize: '0.82rem' }}>
                <AlertCircle size={15} style={{ marginRight: '0.35rem' }} />
                {blockDateError}
              </div>
            )}

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Date to Block</label>
              <input
                type="date"
                className="form-input"
                min={todayISO}
                value={blockDateVal}
                onChange={(e) => setBlockDateVal(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Reason / Absence Type</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Medical Conference, Annual Leave, Emergency"
                value={blockReasonVal}
                onChange={(e) => setBlockReasonVal(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={() => setBlockDateModalOpen(false)}
                className="btn btn--outline btn--sm"
                disabled={savingBlockDate}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveBlockDate}
                className="btn btn--sm"
                style={{ background: '#dc2626', color: '#ffffff', border: 'none' }}
                disabled={savingBlockDate || !blockDateVal}
              >
                {savingBlockDate ? 'Blocking...' : 'Confirm Block'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
