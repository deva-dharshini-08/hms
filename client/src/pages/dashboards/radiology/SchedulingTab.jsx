/**
 * Appointments & Scheduling Tab (Page 3 of 7)
 * 
 * Complete Full-Stack Implementation:
 * - 10 Dynamic Summary KPI Cards computed from database (Click-to-Filter)
 * - Three-Mode Calendar View: Day, Week, Month with modality color-coding, status & urgent indicators
 * - 19-Column Appointments Table with multi-criteria filters, search, sorting & pagination
 * - 5-Section Structured Booking Modal linked to Imaging Requests
 * - Slot Availability Engine: Evaluates operating hours, holidays, staff leaves, room & equipment conflicts
 * - Reschedule Modal with mandatory reason and history preservation
 * - Cancellation Modal with mandatory reason & slot release
 * - Waiting List Management & Slot Offering Workflow
 * - Appointment Details Drawer with full Activity & Audit Timeline
 * - Real Scheduling Analytics View
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  Clock,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  AlertCircle,
  Eye,
  Edit2,
  X,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  Layers,
  Bell,
  SlidersHorizontal,
  ListFilter,
  BarChart2,
  Check,
} from 'lucide-react';
import { radiologyService } from '../../../services/radiology.service';

const addMinutesToTime = (timeStr, minutesToAdd = 30) => {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':').map(Number);
  const total = (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m) + minutesToAdd;
  const newH = Math.floor(total / 60) % 24;
  const newM = total % 60;
  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
};

export default function SchedulingTab({ activeRequest, onNavigateTab: _onNavigateTab }) {
  // ── Workspace State ──
  const [activeTabMode, setActiveTabMode] = useState('calendar'); // 'calendar', 'table', 'waiting-list', 'analytics'
  const [calendarView, setCalendarView] = useState('month'); // 'day', 'week', 'month'
  const [selectedDate, setSelectedDate] = useState(new Date());

  // ── Data State ──
  const [appointments, setAppointments] = useState([]);
  const [summary, setSummary] = useState({
    totalAppointments: 0,
    todayAppointments: 0,
    upcomingAppointments: 0,
    pendingConfirmation: 0,
    confirmedAppointments: 0,
    rescheduledAppointments: 0,
    waitingList: 0,
    cancelledAppointments: 0,
    completedAppointments: 0,
    urgentAppointments: 0,
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 25,
    pages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  // ── Filters ──
  const [search, setSearch] = useState('');
  const [cardFilter, setCardFilter] = useState('');
  const [modalityFilter, setModalityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [roomFilter, setRoomFilter] = useState('all');
  const [technicianFilter, setTechnicianFilter] = useState('');
  const [radiologistFilter, setRadiologistFilter] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [sortBy, setSortBy] = useState('appointmentDate,startTime');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // ── Catalogs & Lookups ──
  const [equipmentList, setEquipmentList] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [eligibleRequests, setEligibleRequests] = useState([]);
  const [waitingListEntries, setWaitingListEntries] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);

  // ── Modals & Drawers ──
  const [inspectAppointment, setInspectAppointment] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Book Modal (5 Structured Sections)
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingStep, setBookingStep] = useState(1);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [requestSearchQuery, setRequestSearchQuery] = useState('');
  const [bookingForm, setBookingForm] = useState({
    requestId: '',
    appointmentDate: new Date().toISOString().slice(0, 10),
    startTime: '09:00',
    endTime: '09:30',
    duration: 30,
    room: 'Imaging Suite 1',
    equipmentId: '',
    assignedTechnician: '',
    assignedRadiologist: '',
    schedulingNotes: '',
    preparationInstructions: '',
    priority: 'Routine',
  });
  const [availableSlotsData, setAvailableSlotsData] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');

  // Reschedule Modal
  const [rescheduleItem, setRescheduleItem] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    newDate: new Date().toISOString().slice(0, 10),
    newTime: '10:00',
    newEndTime: '10:30',
    newRoom: 'Imaging Suite 1',
    newEquipment: '',
    newTechnician: '',
    newRadiologist: '',
    reason: '',
  });
  const [rescheduleSlotsData, setRescheduleSlotsData] = useState(null);
  const [loadingRescheduleSlots, setLoadingRescheduleSlots] = useState(false);
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);
  const [rescheduleError, setRescheduleError] = useState('');

  // Cancel Modal
  const [cancelItem, setCancelItem] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Waiting List Modal
  const [waitingModalOpen, setWaitingModalOpen] = useState(false);
  const [waitingForm, setWaitingForm] = useState({
    requestId: '',
    preferredDate: new Date().toISOString().slice(0, 10),
    preferredTimeWindow: 'Morning (08:00 - 12:00)',
    waitingListNotes: '',
    priority: 'Routine',
  });
  const [waitingSubmitting, setWaitingSubmitting] = useState(false);

  // ── Load Lookups ──
  useEffect(() => {
    radiologyService.getEquipment()
      .then((res) => setEquipmentList(Array.isArray(res.data) ? res.data : res.data?.equipment || []))
      .catch((err) => console.warn('Could not load equipment lookup:', err.message));

    radiologyService.getStaff()
      .then((res) => setStaffList(res?.data?.data || res?.data || []))
      .catch((err) => console.warn('Could not load staff lookup:', err.message));

    radiologyService.getRequests({ status: 'Pending', limit: 50 })
      .then((res) => setEligibleRequests(res?.data?.data || res?.data || []))
      .catch((err) => console.warn('Could not load eligible requests:', err.message));
  }, []);

  // ── Handle incoming activeRequest prop ──
  useEffect(() => {
    if (activeRequest) {
      setSelectedRequest(activeRequest);
      setBookingForm((prev) => ({
        ...prev,
        requestId: activeRequest._id || activeRequest.id,
        duration: activeRequest.modality === 'MRI' ? 45 : activeRequest.modality === 'PET-CT' ? 60 : 30,
        priority: activeRequest.priority || 'Routine',
        preparationInstructions: activeRequest.specialPreparationInstructions || activeRequest.instructions || '',
      }));
      setBookingStep(3); // jump directly to Slot selection
      setBookingModalOpen(true);
    }
  }, [activeRequest]);

  // ── Fetch Appointments & Dynamic Summary ──
  const fetchAppointments = useCallback(() => {
    setLoading(true);
    setError('');

    const params = {
      page: pagination.page,
      limit: pagination.limit,
      sort: sortBy,
      search: search.trim() || undefined,
      cardFilter: cardFilter || undefined,
      modality: modalityFilter && modalityFilter !== 'all' ? modalityFilter : undefined,
      status: statusFilter && statusFilter !== 'all' ? statusFilter : undefined,
      priority: priorityFilter && priorityFilter !== 'all' ? priorityFilter : undefined,
      room: roomFilter && roomFilter !== 'all' ? roomFilter : undefined,
      technician: technicianFilter || undefined,
      radiologist: radiologistFilter || undefined,
      startDate: startDateFilter || undefined,
      endDate: endDateFilter || undefined,
      view: activeTabMode === 'calendar' ? calendarView : undefined,
    };

    radiologyService.getAppointments(params)
      .then((res) => {
        if (res?.success || res?.data?.success) {
          const apptData = res?.data?.data || res?.data;
          setAppointments(Array.isArray(apptData) ? apptData : (apptData?.appointments || []));
          const sum = res?.summary || res?.data?.summary;
          if (sum) {
            setSummary(sum);
          }
          const pag = res?.pagination || res?.data?.pagination;
          if (pag) {
            setPagination((p) => ({
              ...p,
              total: pag.total,
              pages: pag.pages,
            }));
          }
        } else {
          setAppointments(Array.isArray(res?.data) ? res.data : []);
        }
      })
      .catch((err) => {
        console.error('Failed to load appointments:', err);
        setError(err.response?.data?.message || 'Failed to fetch appointments from server.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [
    pagination.page,
    pagination.limit,
    sortBy,
    search,
    cardFilter,
    modalityFilter,
    statusFilter,
    priorityFilter,
    roomFilter,
    technicianFilter,
    radiologistFilter,
    startDateFilter,
    endDateFilter,
    activeTabMode,
    calendarView,
  ]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  // Load waiting list entries
  const fetchWaitingList = useCallback(() => {
    radiologyService.getWaitingList()
      .then((res) => setWaitingListEntries(res?.data?.data || res?.data || []))
      .catch((err) => console.warn('Could not load waiting list:', err.message));
  }, []);

  // Load analytics
  const fetchAnalytics = useCallback(() => {
    radiologyService.getSchedulingAnalytics()
      .then((res) => setAnalyticsData(res?.data?.data || res?.data || null))
      .catch((err) => console.warn('Could not load scheduling analytics:', err.message));
  }, []);

  useEffect(() => {
    if (activeTabMode === 'waiting-list') fetchWaitingList();
    if (activeTabMode === 'analytics') fetchAnalytics();
  }, [activeTabMode, fetchWaitingList, fetchAnalytics]);

  // ── Summary Card Filter Click ──
  const handleCardClick = (key) => {
    if (cardFilter === key) {
      setCardFilter('');
    } else {
      setCardFilter(key);
      setPagination((p) => ({ ...p, page: 1 }));
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setCardFilter('');
    setModalityFilter('');
    setStatusFilter('all');
    setPriorityFilter('');
    setRoomFilter('all');
    setTechnicianFilter('');
    setRadiologistFilter('');
    setStartDateFilter('');
    setEndDateFilter('');
    setSortBy('appointmentDate,startTime');
    setPagination((p) => ({ ...p, page: 1 }));
  };

  // ── Dynamic Slot Fetcher ──
  const loadAvailableSlots = useCallback((targetDate, duration, room, equip, tech, rad) => {
    setLoadingSlots(true);
    radiologyService.getAvailableSlots({
      date: targetDate,
      duration,
      room,
      equipmentId: equip,
      technicianId: tech,
      radiologistId: rad,
    })
      .then((res) => {
        setAvailableSlotsData(res?.data?.data || res?.data || null);
      })
      .catch((err) => {
        console.warn('Could not fetch available slots:', err.message);
      })
      .finally(() => {
        setLoadingSlots(false);
      });
  }, []);

  useEffect(() => {
    if (bookingModalOpen && bookingForm.appointmentDate) {
      loadAvailableSlots(
        bookingForm.appointmentDate,
        bookingForm.duration,
        bookingForm.room,
        bookingForm.equipmentId,
        bookingForm.assignedTechnician,
        bookingForm.assignedRadiologist
      );
    }
  }, [
    bookingModalOpen,
    bookingForm.appointmentDate,
    bookingForm.duration,
    bookingForm.room,
    bookingForm.equipmentId,
    bookingForm.assignedTechnician,
    bookingForm.assignedRadiologist,
    loadAvailableSlots,
  ]);

  // ── Reschedule Slots Fetcher ──
  useEffect(() => {
    if (rescheduleItem && rescheduleForm.newDate) {
      setLoadingRescheduleSlots(true);
      radiologyService.getAvailableSlots({
        date: rescheduleForm.newDate,
        duration: rescheduleItem.duration || 30,
        room: rescheduleForm.newRoom,
        equipmentId: rescheduleForm.newEquipment,
        technicianId: rescheduleForm.newTechnician,
        radiologistId: rescheduleForm.newRadiologist,
      })
        .then((res) => setRescheduleSlotsData(res?.data?.data || res?.data || null))
        .catch((err) => console.warn('Could not fetch reschedule slots:', err.message))
        .finally(() => setLoadingRescheduleSlots(false));
    }
  }, [
    rescheduleItem,
    rescheduleForm.newDate,
    rescheduleForm.newRoom,
    rescheduleForm.newEquipment,
    rescheduleForm.newTechnician,
    rescheduleForm.newRadiologist,
  ]);

  // ── Create Appointment Submit ──
  const handleBookAppointment = async (e) => {
    e.preventDefault();
    if (!bookingForm.requestId) {
      setBookingError('Please select an imaging referral request');
      return;
    }
    if (!bookingForm.startTime) {
      setBookingError('Please select a valid time slot');
      return;
    }

    setBookingSubmitting(true);
    setBookingError('');

    try {
      await radiologyService.bookAppointment(bookingForm);
      setSuccessBanner('Appointment booked successfully! Notifications dispatched.');
      setBookingModalOpen(false);
      setSelectedRequest(null);
      setBookingStep(1);
      fetchAppointments();
      setTimeout(() => setSuccessBanner(''), 4500);
    } catch (err) {
      console.error('Book appointment error:', err);
      setBookingError(err.response?.data?.message || 'Failed to schedule appointment');
    } finally {
      setBookingSubmitting(false);
    }
  };

  // ── Reschedule Appointment Submit ──
  const handleSaveReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleForm.reason.trim()) {
      setRescheduleError('A clinical or operational rescheduling reason is mandatory');
      return;
    }

    setRescheduleSubmitting(true);
    setRescheduleError('');

    try {
      await radiologyService.rescheduleAppointment(rescheduleItem._id, rescheduleForm);
      setSuccessBanner(`Appointment ${rescheduleItem.appointmentId} rescheduled to ${rescheduleForm.newDate} at ${rescheduleForm.newTime}`);
      setRescheduleItem(null);
      fetchAppointments();
      setTimeout(() => setSuccessBanner(''), 4500);
    } catch (err) {
      console.error('Reschedule error:', err);
      setRescheduleError(err.response?.data?.message || 'Failed to reschedule appointment');
    } finally {
      setRescheduleSubmitting(false);
    }
  };

  // ── Cancel Appointment Submit ──
  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelReason.trim()) {
      alert('A cancellation reason is required');
      return;
    }

    setCancelSubmitting(true);
    try {
      await radiologyService.cancelAppointment(cancelItem._id, { reason: cancelReason.trim() });
      setSuccessBanner(`Appointment ${cancelItem.appointmentId} cancelled and slot released`);
      setCancelItem(null);
      setCancelReason('');
      fetchAppointments();
      setTimeout(() => setSuccessBanner(''), 4500);
    } catch (err) {
      console.error('Cancel error:', err);
      alert(err.response?.data?.message || 'Failed to cancel appointment');
    } finally {
      setCancelSubmitting(false);
    }
  };

  // ── Confirm Appointment ──
  const handleConfirmAction = async (item) => {
    try {
      await radiologyService.confirmAppointment(item._id);
      setSuccessBanner(`Appointment ${item.appointmentId} confirmed!`);
      fetchAppointments();
      setTimeout(() => setSuccessBanner(''), 4000);
    } catch (err) {
      alert(err.response?.data?.message || 'Could not confirm appointment');
    }
  };

  // ── Check In Patient ──
  const handleCheckInAction = async (item) => {
    try {
      await radiologyService.checkInAppointment(item._id);
      setSuccessBanner(`Patient checked in! Study status updated to "Patient Ready".`);
      fetchAppointments();
      setTimeout(() => setSuccessBanner(''), 4000);
    } catch (err) {
      alert(err.response?.data?.message || 'Could not check in patient');
    }
  };

  // ── Send Reminder ──
  const handleSendReminder = async (item) => {
    try {
      await radiologyService.sendAppointmentReminder(item._id);
      setSuccessBanner(`Reminder notification sent for ${item.appointmentId}`);
      fetchAppointments();
      setTimeout(() => setSuccessBanner(''), 4000);
    } catch (err) {
      alert(err.response?.data?.message || 'Could not send reminder');
    }
  };

  // ── Waiting List Submit ──
  const handleAddWaitingList = async (e) => {
    e.preventDefault();
    if (!waitingForm.requestId) {
      alert('Please select an eligible imaging request');
      return;
    }
    setWaitingSubmitting(true);
    try {
      await radiologyService.addToWaitingList(waitingForm);
      setSuccessBanner('Referral added to Waiting List for next opening slot!');
      setWaitingModalOpen(false);
      fetchWaitingList();
      fetchAppointments();
      setTimeout(() => setSuccessBanner(''), 4000);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add to waiting list');
    } finally {
      setWaitingSubmitting(false);
    }
  };

  // ── Open Inspector ──
  const handleOpenInspect = async (item) => {
    setInspectAppointment(item);
    setInspectLoading(true);
    try {
      const res = await radiologyService.getAppointmentById(item._id);
      const apptDetail = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && apptDetail) {
        setInspectAppointment(apptDetail);
      }
    } catch (err) {
      console.warn('Could not reload fresh appointment details:', err.message);
    } finally {
      setInspectLoading(false);
    }
  };

  // ── Filtered Requests for Booking Modal ──
  const filteredEligibleRequests = useMemo(() => {
    if (!requestSearchQuery.trim()) return eligibleRequests;
    const q = requestSearchQuery.toLowerCase();
    return eligibleRequests.filter(
      (r) =>
        r.requestId?.toLowerCase().includes(q) ||
        r.patientName?.toLowerCase().includes(q) ||
        r.examinationName?.toLowerCase().includes(q) ||
        r.modality?.toLowerCase().includes(q)
    );
  }, [eligibleRequests, requestSearchQuery]);

  // ── Staff Lookups ──
  const techniciansList = useMemo(() => {
    return staffList.filter((s) =>
      /technician|tech|operator/i.test(s.roleName || '') || /technician/i.test(s.department || '')
    );
  }, [staffList]);

  const radiologistsList = useMemo(() => {
    return staffList.filter((s) =>
      /radiologist|doctor|physician/i.test(s.roleName || '') || /radiolog/i.test(s.specialization || '')
    );
  }, [staffList]);

  // ── Calendar Navigation Helpers ──
  const handlePrevDate = () => {
    const d = new Date(selectedDate);
    if (calendarView === 'day') d.setDate(d.getDate() - 1);
    else if (calendarView === 'week') d.setDate(d.getDate() - 7);
    else d.setMonth(d.getMonth() - 1);
    setSelectedDate(d);
  };

  const handleNextDate = () => {
    const d = new Date(selectedDate);
    if (calendarView === 'day') d.setDate(d.getDate() + 1);
    else if (calendarView === 'week') d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    setSelectedDate(d);
  };

  const handleReturnToday = () => {
    setSelectedDate(new Date());
  };

  // Generate Month Grid Data
  const monthCalendarData = useMemo(() => {
    const year = selectedDate.getFullYear();
    const month = selectedDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startingDayOfWeek = firstDay.getDay(); // 0 is Sunday
    const totalDays = lastDay.getDate();

    const days = [];
    // Previous month padding days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      days.push({
        date: new Date(year, month - 1, prevMonthLastDay - i),
        isCurrentMonth: false,
      });
    }

    // Current month days
    for (let i = 1; i <= totalDays; i++) {
      days.push({
        date: new Date(year, month, i),
        isCurrentMonth: true,
      });
    }

    // Next month padding days to complete 35 or 42 cells
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      days.push({
        date: new Date(year, month + 1, i),
        isCurrentMonth: false,
      });
    }

    return days;
  }, [selectedDate]);

  // Group appointments by date string YYYY-MM-DD
  const appointmentsByDateMap = useMemo(() => {
    const map = new Map();
    appointments.forEach((apt) => {
      if (!apt.appointmentDate) return;
      const dStr = new Date(apt.appointmentDate).toISOString().slice(0, 10);
      if (!map.has(dStr)) map.set(dStr, []);
      map.get(dStr).push(apt);
    });
    return map;
  }, [appointments]);

  // Modality CSS pill class helper
  const getModalityEventClass = (modality) => {
    const m = (modality || '').toLowerCase();
    if (m.includes('ct')) return 'rad-event-ct';
    if (m.includes('mri')) return 'rad-event-mri';
    if (m.includes('ultrasound') || m.includes('us')) return 'rad-event-us';
    if (m.includes('mammography')) return 'rad-event-mammography';
    if (m.includes('fluoroscopy')) return 'rad-event-fluoroscopy';
    if (m.includes('pet')) return 'rad-event-pet';
    return 'rad-event-xray';
  };

  return (
    <div className="lab-container">
      {/* ── Page Header ── */}
      <div className="lab-header">
        <div className="lab-header-left">
          <div className="rad-header-badge" style={{ color: '#0891b2', background: 'rgba(8,145,178,0.1)' }}>
            <Calendar size={13} />
            <span>APPOINTMENTS & CALENDAR SCHEDULING</span>
          </div>
          <h1 className="lab-header-title" style={{ color: '#0f172a' }}>Imaging Appointments & Scheduling</h1>
          <p className="lab-header-subtitle">
            Diagnostic imaging slots reservation, resource allocation, double-booking prevention, calendar dispatch, and waiting list.
          </p>
        </div>
        <div className="lab-header-actions" style={{ display: 'flex', gap: '0.65rem' }}>
          <button
            className="lab-btn lab-btn-secondary"
            onClick={() => {
              setWaitingForm({
                requestId: '',
                preferredDate: new Date().toISOString().slice(0, 10),
                preferredTimeWindow: 'Morning (08:00 - 12:00)',
                waitingListNotes: '',
                priority: 'Routine',
              });
              setWaitingModalOpen(true);
            }}
          >
            <Clock size={15} />
            <span>Add to Waiting List</span>
          </button>

          <button
            className="lab-btn lab-btn-primary"
            style={{ background: '#0891b2', borderColor: '#0e7490', color: '#fff' }}
            onClick={() => {
              setBookingStep(1);
              setSelectedRequest(null);
              setBookingForm({
                requestId: '',
                appointmentDate: new Date().toISOString().slice(0, 10),
                startTime: '09:00',
                endTime: '09:30',
                duration: 30,
                room: 'Imaging Suite 1',
                equipmentId: '',
                assignedTechnician: '',
                assignedRadiologist: '',
                schedulingNotes: '',
                preparationInstructions: '',
                priority: 'Routine',
              });
              setBookingModalOpen(true);
            }}
          >
            <Plus size={15} />
            <span>Book Imaging Appointment</span>
          </button>
        </div>
      </div>

      {/* ── Success Alert Banner ── */}
      {successBanner && (
        <div className="lab-alert-banner lab-alert-banner-success" style={{ background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', marginBottom: '1.25rem' }}>
          <CheckCircle2 size={18} />
          <span>{successBanner}</span>
          <button className="lab-btn-icon" onClick={() => setSuccessBanner('')} style={{ marginLeft: 'auto' }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* ── Error Alert Banner ── */}
      {error && (
        <div className="lab-alert-banner lab-alert-banner-error" style={{ marginBottom: '1.25rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
          <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={fetchAppointments} style={{ marginLeft: 'auto' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── 10 Dynamic Summary Cards (Click-to-Filter) ── */}
      <div className="rad-sched-summary-grid">
        {/* Card 1: Total */}
        <div
          className={`rad-sched-card ${cardFilter === '' ? 'active' : ''}`}
          onClick={() => handleCardClick('')}
          title="All appointments in hospital scope"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">Total Appointments</span>
            <div className="rad-sched-card-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <Layers size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value">{summary.totalAppointments}</div>
          <span className="rad-sched-card-sub">All database bookings</span>
        </div>

        {/* Card 2: Today's Appointments */}
        <div
          className={`rad-sched-card ${cardFilter === 'today' ? 'active' : ''}`}
          onClick={() => handleCardClick('today')}
          title="Appointments booked for today"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">Today's Schedule</span>
            <div className="rad-sched-card-icon" style={{ background: '#e0e7ff', color: '#4338ca' }}>
              <Calendar size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value" style={{ color: '#4338ca' }}>{summary.todayAppointments}</div>
          <span className="rad-sched-card-sub">Scheduled today</span>
        </div>

        {/* Card 3: Upcoming */}
        <div
          className={`rad-sched-card ${cardFilter === 'upcoming' ? 'active' : ''}`}
          onClick={() => handleCardClick('upcoming')}
          title="Future bookings"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">Upcoming</span>
            <div className="rad-sched-card-icon" style={{ background: '#ccfbf1', color: '#0f766e' }}>
              <Clock size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value" style={{ color: '#0f766e' }}>{summary.upcomingAppointments}</div>
          <span className="rad-sched-card-sub">Future dates</span>
        </div>

        {/* Card 4: Pending Confirmation */}
        <div
          className={`rad-sched-card ${cardFilter === 'pendingConfirmation' ? 'active' : ''}`}
          onClick={() => handleCardClick('pendingConfirmation')}
          title="Awaiting patient or desk confirmation"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">Pending Confirm</span>
            <div className="rad-sched-card-icon" style={{ background: '#fef3c7', color: '#b45309' }}>
              <AlertCircle size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value" style={{ color: '#b45309' }}>{summary.pendingConfirmation}</div>
          <span className="rad-sched-card-sub">Requires confirmation</span>
        </div>

        {/* Card 5: Confirmed */}
        <div
          className={`rad-sched-card ${cardFilter === 'confirmed' ? 'active' : ''}`}
          onClick={() => handleCardClick('confirmed')}
          title="Confirmed bookings"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">Confirmed</span>
            <div className="rad-sched-card-icon" style={{ background: '#dcfce7', color: '#15803d' }}>
              <CheckCircle2 size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value" style={{ color: '#15803d' }}>{summary.confirmedAppointments}</div>
          <span className="rad-sched-card-sub">Confirmed slots</span>
        </div>

        {/* Card 6: Rescheduled */}
        <div
          className={`rad-sched-card ${cardFilter === 'rescheduled' ? 'active' : ''}`}
          onClick={() => handleCardClick('rescheduled')}
          title="Appointments moved to a new slot"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">Rescheduled</span>
            <div className="rad-sched-card-icon" style={{ background: '#fae8ff', color: '#86198f' }}>
              <Edit2 size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value" style={{ color: '#86198f' }}>{summary.rescheduledAppointments}</div>
          <span className="rad-sched-card-sub">With lineage history</span>
        </div>

        {/* Card 7: Waiting List */}
        <div
          className={`rad-sched-card ${cardFilter === 'waitingList' ? 'active' : ''}`}
          onClick={() => handleCardClick('waitingList')}
          title="Requests awaiting opening slots"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">Waiting List</span>
            <div className="rad-sched-card-icon" style={{ background: '#ffedd5', color: '#c2410c' }}>
              <Clock size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value" style={{ color: '#c2410c' }}>{summary.waitingList}</div>
          <span className="rad-sched-card-sub">Eligible for openings</span>
        </div>

        {/* Card 8: Cancelled */}
        <div
          className={`rad-sched-card ${cardFilter === 'cancelled' ? 'active' : ''}`}
          onClick={() => handleCardClick('cancelled')}
          title="Cancelled bookings with reason"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">Cancelled</span>
            <div className="rad-sched-card-icon" style={{ background: '#fee2e2', color: '#b91c1c' }}>
              <XCircle size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value" style={{ color: '#b91c1c' }}>{summary.cancelledAppointments}</div>
          <span className="rad-sched-card-sub">Released slots</span>
        </div>

        {/* Card 9: Completed */}
        <div
          className={`rad-sched-card ${cardFilter === 'completed' ? 'active' : ''}`}
          onClick={() => handleCardClick('completed')}
          title="Appointments successfully completed"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">Completed</span>
            <div className="rad-sched-card-icon" style={{ background: '#ecfdf5', color: '#047857' }}>
              <Check size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value" style={{ color: '#047857' }}>{summary.completedAppointments}</div>
          <span className="rad-sched-card-sub">Scanned studies</span>
        </div>

        {/* Card 10: Urgent / Emergency */}
        <div
          className={`rad-sched-card ${cardFilter === 'urgent' ? 'active' : ''}`}
          onClick={() => handleCardClick('urgent')}
          title="High priority appointments"
        >
          <div className="rad-sched-card-top">
            <span className="rad-sched-card-label">STAT / Urgent</span>
            <div className="rad-sched-card-icon" style={{ background: '#ffe4e6', color: '#be123c' }}>
              <AlertTriangle size={14} />
            </div>
          </div>
          <div className="rad-sched-card-value" style={{ color: '#be123c' }}>{summary.urgentAppointments}</div>
          <span className="rad-sched-card-sub">High clinical priority</span>
        </div>
      </div>

      {/* ── Workspace Mode Switcher & Filter Toolbar ── */}
      <div className="rad-req-filters" style={{ marginBottom: '1.25rem' }}>
        <div className="rad-req-filter-row" style={{ justifyContent: 'space-between' }}>
          {/* Main Mode Pills */}
          <div className="rad-view-pill-group">
            <button
              className={`rad-view-pill ${activeTabMode === 'calendar' ? 'active' : ''}`}
              onClick={() => setActiveTabMode('calendar')}
            >
              <Calendar size={13} style={{ marginRight: '0.35rem', verticalAlign: 'middle' }} />
              <span>Calendar View</span>
            </button>
            <button
              className={`rad-view-pill ${activeTabMode === 'table' ? 'active' : ''}`}
              onClick={() => setActiveTabMode('table')}
            >
              <ListFilter size={13} style={{ marginRight: '0.35rem', verticalAlign: 'middle' }} />
              <span>Appointment Table (19 Cols)</span>
            </button>
            <button
              className={`rad-view-pill ${activeTabMode === 'waiting-list' ? 'active' : ''}`}
              onClick={() => setActiveTabMode('waiting-list')}
            >
              <Clock size={13} style={{ marginRight: '0.35rem', verticalAlign: 'middle' }} />
              <span>Waiting List ({summary.waitingList})</span>
            </button>
            <button
              className={`rad-view-pill ${activeTabMode === 'analytics' ? 'active' : ''}`}
              onClick={() => setActiveTabMode('analytics')}
            >
              <BarChart2 size={13} style={{ marginRight: '0.35rem', verticalAlign: 'middle' }} />
              <span>Scheduling Analytics</span>
            </button>
          </div>

          {/* Quick Search */}
          <div style={{ flex: '0 1 300px', position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search by Apt ID, Patient, Request ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="lab-input"
              style={{ width: '100%', paddingLeft: '2rem' }}
            />
          </div>
        </div>

        {/* Secondary Filter Controls */}
        <div className="rad-req-filter-row" style={{ paddingTop: '0.65rem', borderTop: '1px solid #f1f5f9' }}>
          <div style={{ minWidth: '140px' }}>
            <select className="lab-select" value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value)}>
              <option value="">All Modalities</option>
              <option value="X-Ray">X-Ray (CR / DR)</option>
              <option value="CT Scan">CT Scan</option>
              <option value="MRI">MRI</option>
              <option value="Ultrasound">Ultrasound</option>
              <option value="Mammography">Mammography</option>
              <option value="Fluoroscopy">Fluoroscopy</option>
              <option value="PET-CT">PET-CT</option>
            </select>
          </div>

          <div style={{ minWidth: '135px' }}>
            <select className="lab-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Pending Confirmation">Pending Confirmation</option>
              <option value="Checked In">Checked In</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Rescheduled">Rescheduled</option>
              <option value="Cancelled">Cancelled</option>
              <option value="No Show">No Show</option>
            </select>
          </div>

          <div style={{ minWidth: '130px' }}>
            <select className="lab-select" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="">All Priorities</option>
              <option value="Routine">Routine</option>
              <option value="Urgent">Urgent</option>
              <option value="Emergency">STAT / Emergency</option>
            </select>
          </div>

          <div style={{ minWidth: '140px' }}>
            <select className="lab-select" value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)}>
              <option value="all">All Rooms / Suites</option>
              <option value="Imaging Suite 1">Suite 1 (X-Ray)</option>
              <option value="Imaging Suite 2">Suite 2 (CT)</option>
              <option value="Imaging Suite 3">Suite 3 (MRI)</option>
              <option value="Imaging Suite 4">Suite 4 (Ultrasound)</option>
              <option value="Imaging Suite 5">Suite 5 (Mammography)</option>
            </select>
          </div>

          <button
            type="button"
            className={`lab-btn ${showAdvancedFilters ? 'lab-btn-primary' : 'lab-btn-secondary'}`}
            style={showAdvancedFilters ? { background: '#0891b2', borderColor: '#0e7490' } : {}}
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
          >
            <SlidersHorizontal size={14} />
            <span>More Filters</span>
          </button>

          {(search || modalityFilter || statusFilter !== 'all' || priorityFilter || roomFilter !== 'all' || cardFilter || startDateFilter || endDateFilter) && (
            <button type="button" className="lab-btn lab-btn-secondary" onClick={handleResetFilters}>
              <X size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Expandable Advanced Row */}
        {showAdvancedFilters && (
          <div className="rad-req-filter-row" style={{ paddingTop: '0.65rem', borderTop: '1px solid #f1f5f9' }}>
            <div style={{ minWidth: '160px' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.2rem' }}>Date Range (From - To)</label>
              <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                <input
                  type="date"
                  className="lab-input"
                  value={startDateFilter}
                  onChange={(e) => setStartDateFilter(e.target.value)}
                  style={{ padding: '0.3rem 0.5rem', fontSize: '0.8rem' }}
                />
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>to</span>
                <input
                  type="date"
                  className="lab-input"
                  value={endDateFilter}
                  onChange={(e) => setEndDateFilter(e.target.value)}
                  style={{ padding: '0.3rem 0.5rem', fontSize: '0.8rem' }}
                />
              </div>
            </div>

            <div style={{ minWidth: '150px' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.2rem' }}>Assigned Technician</label>
              <select className="lab-select" value={technicianFilter} onChange={(e) => setTechnicianFilter(e.target.value)}>
                <option value="">All Technicians</option>
                {techniciansList.map((t) => (
                  <option key={t._id} value={t._id}>{t.firstName} {t.lastName}</option>
                ))}
              </select>
            </div>

            <div style={{ minWidth: '150px' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.2rem' }}>Assigned Radiologist</label>
              <select className="lab-select" value={radiologistFilter} onChange={(e) => setRadiologistFilter(e.target.value)}>
                <option value="">All Radiologists</option>
                {radiologistsList.map((r) => (
                  <option key={r._id} value={r._id}>Dr. {r.firstName} {r.lastName}</option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          MODE 1: CALENDAR VIEW (DAY / WEEK / MONTH)
          ───────────────────────────────────────────────────────────── */}
      {activeTabMode === 'calendar' && (
        <div className="rad-calendar-wrapper">
          {/* Calendar Toolbar */}
          <div className="rad-calendar-toolbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={handlePrevDate} title="Previous">
                <ChevronLeft size={16} />
              </button>
              <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={handleReturnToday}>
                Today
              </button>
              <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={handleNextDate} title="Next">
                <ChevronRight size={16} />
              </button>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginLeft: '0.5rem' }}>
                {calendarView === 'day'
                  ? selectedDate.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
                  : calendarView === 'week'
                  ? `Week of ${selectedDate.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`
                  : selectedDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
              </h2>
            </div>

            {/* View Switchers */}
            <div className="rad-view-pill-group">
              <button
                className={`rad-view-pill ${calendarView === 'day' ? 'active' : ''}`}
                onClick={() => setCalendarView('day')}
              >
                Day
              </button>
              <button
                className={`rad-view-pill ${calendarView === 'week' ? 'active' : ''}`}
                onClick={() => setCalendarView('week')}
              >
                Week
              </button>
              <button
                className={`rad-view-pill ${calendarView === 'month' ? 'active' : ''}`}
                onClick={() => setCalendarView('month')}
              >
                Month
              </button>
            </div>
          </div>

          {/* Month Grid */}
          {calendarView === 'month' && (
            <div>
              <div className="rad-month-grid" style={{ borderBottom: '1px solid #e2e8f0' }}>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="rad-month-header-cell">{d}</div>
                ))}
              </div>
              <div className="rad-month-grid">
                {monthCalendarData.map((cell, idx) => {
                  const dStr = cell.date.toISOString().slice(0, 10);
                  const isToday = cell.date.toDateString() === new Date().toDateString();
                  const cellAppointments = appointmentsByDateMap.get(dStr) || [];

                  return (
                    <div
                      key={idx}
                      className={`rad-month-cell ${!cell.isCurrentMonth ? 'other-month' : ''} ${isToday ? 'today' : ''}`}
                      onClick={() => {
                        setSelectedDate(cell.date);
                      }}
                    >
                      <div className="rad-month-cell-top">
                        <span className="rad-day-number">{cell.date.getDate()}</span>
                        {cellAppointments.length > 0 && (
                          <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#0891b2' }}>
                            {cellAppointments.length} scan{cellAppointments.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>

                      <div className="rad-month-events-list">
                        {cellAppointments.slice(0, 3).map((apt) => (
                          <div
                            key={apt._id}
                            className={`rad-event-pill ${getModalityEventClass(apt.modality)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenInspect(apt);
                            }}
                            title={`${apt.startTime} - ${apt.patientName} (${apt.procedure})`}
                          >
                            <span>{apt.startTime}</span>
                            <strong>{apt.patientName || 'Patient'}</strong>
                            <span style={{ opacity: 0.8 }}>({apt.modality})</span>
                          </div>
                        ))}
                        {cellAppointments.length > 3 && (
                          <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 600, paddingLeft: '0.25rem' }}>
                            +{cellAppointments.length - 3} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Day Grid */}
          {calendarView === 'day' && (
            <div className="rad-day-grid">
              {(() => {
                const dayStr = selectedDate.toISOString().slice(0, 10);
                const dayAppts = appointmentsByDateMap.get(dayStr) || [];
                const hours = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'];

                return hours.map((hour) => {
                  const matching = dayAppts.filter((a) => a.startTime?.startsWith(hour.slice(0, 2)));

                  return (
                    <div key={hour} className="rad-day-slot-row">
                      <div className="rad-day-time">{hour}</div>
                      <div className="rad-day-content">
                        {matching.length === 0 ? (
                          <div
                            style={{ height: '100%', minHeight: '35px', display: 'flex', alignItems: 'center', color: '#cbd5e1', fontSize: '0.75rem', cursor: 'pointer' }}
                            onClick={() => {
                              setBookingForm((prev) => ({
                                ...prev,
                                appointmentDate: dayStr,
                                startTime: hour,
                                endTime: addMinutesToTime(hour, 30),
                              }));
                              setBookingModalOpen(true);
                            }}
                          >
                            <span>+ Click to book slot</span>
                          </div>
                        ) : (
                          matching.map((apt) => (
                            <div
                              key={apt._id}
                              className={`rad-event-pill ${getModalityEventClass(apt.modality)}`}
                              style={{ padding: '0.5rem 0.75rem', fontSize: '0.8rem', borderRadius: '8px' }}
                              onClick={() => handleOpenInspect(apt)}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                                <div>
                                  <strong>{apt.startTime} - {apt.endTime}</strong> • {apt.patientName} (MRN: {apt.patientId || 'N/A'})
                                  <div style={{ fontSize: '0.72rem', opacity: 0.9 }}>{apt.procedure} • Room: {apt.room}</div>
                                </div>
                                <span className={`rad-pill ${apt.status === 'Confirmed' ? 'rad-pill-apt-scheduled' : 'rad-pill-apt-completed'}`}>
                                  {apt.status}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}

          {/* Week Grid */}
          {calendarView === 'week' && (
            <div className="rad-week-grid">
              <div className="rad-week-header-cell">Time</div>
              {(() => {
                const currentSunday = new Date(selectedDate);
                currentSunday.setDate(currentSunday.getDate() - currentSunday.getDay());
                const weekDays = [];
                for (let i = 0; i < 7; i++) {
                  const d = new Date(currentSunday);
                  d.setDate(d.getDate() + i);
                  weekDays.push(d);
                }

                return weekDays.map((d, i) => (
                  <div key={i} className="rad-week-header-cell">
                    <div>{d.toLocaleDateString([], { weekday: 'short' })}</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0891b2' }}>{d.getDate()}</div>
                  </div>
                ));
              })()}

              {['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'].map((h) => {
                const currentSunday = new Date(selectedDate);
                currentSunday.setDate(currentSunday.getDate() - currentSunday.getDay());

                return (
                  <div key={h} style={{ display: 'contents' }}>
                    <div className="rad-week-time-col">{h}</div>
                    {[0, 1, 2, 3, 4, 5, 6].map((dayOffset) => {
                      const d = new Date(currentSunday);
                      d.setDate(d.getDate() + dayOffset);
                      const dStr = d.toISOString().slice(0, 10);
                      const dayAppts = appointmentsByDateMap.get(dStr) || [];
                      const matching = dayAppts.filter((a) => a.startTime?.startsWith(h.slice(0, 2)));

                      return (
                        <div key={dayOffset} className="rad-week-slot-cell">
                          {matching.map((apt) => (
                            <div
                              key={apt._id}
                              className={`rad-event-pill ${getModalityEventClass(apt.modality)}`}
                              onClick={() => handleOpenInspect(apt)}
                              title={`${apt.patientName} - ${apt.procedure}`}
                            >
                              <span>{apt.startTime}</span>
                              <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{apt.patientName}</strong>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODE 2: APPOINTMENTS TABLE (19 DISTINCT COLUMNS)
          ───────────────────────────────────────────────────────────── */}
      {activeTabMode === 'table' && (
        <div className="rad-req-table-wrapper">
          <div className="rad-req-table-scroll">
            {loading ? (
              <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
                <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                <p>Loading appointments list...</p>
              </div>
            ) : appointments.length === 0 ? (
              <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
                <Calendar size={38} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
                <p style={{ fontWeight: 700, fontSize: '1rem', color: '#334155' }}>No appointments match filter criteria</p>
                <p style={{ fontSize: '0.85rem' }}>Adjust search terms, date range, or reset filters.</p>
                <button className="lab-btn lab-btn-secondary" onClick={handleResetFilters} style={{ marginTop: '0.75rem' }}>
                  Reset Filters
                </button>
              </div>
            ) : (
              <table className="rad-sched-table">
                <thead>
                  <tr>
                    <th>1. Appointment ID</th>
                    <th>2. Request ID</th>
                    <th>3. Patient ID</th>
                    <th>4. Patient Name</th>
                    <th>5. Modality</th>
                    <th>6. Procedure</th>
                    <th>7. Body Part</th>
                    <th>8. Appt Date</th>
                    <th>9. Start Time</th>
                    <th>10. End Time</th>
                    <th>11. Duration</th>
                    <th>12. Room / Equip</th>
                    <th>13. Assigned Tech</th>
                    <th>14. Assigned Radiologist</th>
                    <th>15. Priority</th>
                    <th>16. Appt Status</th>
                    <th>17. Confirmation</th>
                    <th>18. Branch</th>
                    <th style={{ textAlign: 'center' }}>19. Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map((item) => {
                    const isUrgent = /urgent|stat|emergency/i.test(item.priority || '');
                    const techName = item.assignedTechnician ? `${item.assignedTechnician.firstName || ''} ${item.assignedTechnician.lastName || ''}`.trim() : null;
                    const radName = item.assignedRadiologist ? `Dr. ${item.assignedRadiologist.firstName || ''} ${item.assignedRadiologist.lastName || ''}`.trim() : null;

                    return (
                      <tr key={item._id}>
                        {/* 1. Appointment ID */}
                        <td>
                          <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0891b2', fontSize: '0.85rem' }}>
                            {item.appointmentId}
                          </span>
                        </td>

                        {/* 2. Request ID */}
                        <td>
                          <span style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: '#475569' }}>
                            {item.requestId || item.request?.requestId || 'N/A'}
                          </span>
                        </td>

                        {/* 3. Patient ID */}
                        <td>
                          <span style={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>
                            {item.patient?.patientId || item.patientId || 'N/A'}
                          </span>
                        </td>

                        {/* 4. Patient Name */}
                        <td>
                          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>
                            {item.patient ? `${item.patient.firstName || ''} ${item.patient.lastName || ''}`.trim() : item.patientName}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{item.patient?.phone}</div>
                        </td>

                        {/* 5. Modality */}
                        <td>
                          <span className="rad-badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                            {item.modality}
                          </span>
                        </td>

                        {/* 6. Procedure */}
                        <td>
                          <div style={{ fontWeight: 600, fontSize: '0.82rem', maxWidth: '200px' }}>
                            {item.procedure}
                          </div>
                        </td>

                        {/* 7. Body Part */}
                        <td>
                          <span style={{ fontSize: '0.8rem' }}>{item.bodyPart || 'General'}</span>
                        </td>

                        {/* 8. Appt Date */}
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                          {item.appointmentDate ? new Date(item.appointmentDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                        </td>

                        {/* 9. Start Time */}
                        <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0891b2' }}>
                          {item.startTime}
                        </td>

                        {/* 10. End Time */}
                        <td style={{ fontFamily: 'monospace', color: '#64748b' }}>
                          {item.endTime || 'TBD'}
                        </td>

                        {/* 11. Duration */}
                        <td>
                          <span style={{ fontSize: '0.78rem' }}>{item.duration || 30} min</span>
                        </td>

                        {/* 12. Room / Equip */}
                        <td>
                          <div style={{ fontWeight: 600, fontSize: '0.8rem' }}>{item.room || 'Suite 1'}</div>
                          {item.equipment?.name && (
                            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{item.equipment.name}</div>
                          )}
                        </td>

                        {/* 13. Assigned Tech */}
                        <td>
                          {techName ? (
                            <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{techName}</span>
                          ) : (
                            <span style={{ fontSize: '0.7rem', color: '#b91c1c', background: '#fee2e2', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                              Unassigned
                            </span>
                          )}
                        </td>

                        {/* 14. Assigned Radiologist */}
                        <td>
                          {radName ? (
                            <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{radName}</span>
                          ) : (
                            <span style={{ fontSize: '0.7rem', color: '#b45309', background: '#fef3c7', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                              Unassigned
                            </span>
                          )}
                        </td>

                        {/* 15. Priority */}
                        <td>
                          <span className={`rad-pill ${isUrgent ? 'rad-pill-priority-emergency' : 'rad-pill-priority-routine'}`}>
                            {item.priority?.toUpperCase() || 'ROUTINE'}
                          </span>
                        </td>

                        {/* 16. Appt Status */}
                        <td>
                          <span className={`rad-badge ${
                            item.status === 'Confirmed' ? 'rad-badge-completed' :
                            item.status === 'Checked In' ? 'rad-badge-in-progress' :
                            item.status === 'Cancelled' ? 'rad-badge-cancelled' : 'rad-badge-pending'
                          }`}>
                            {item.status}
                          </span>
                        </td>

                        {/* 17. Confirmation */}
                        <td>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: item.confirmationStatus === 'Confirmed' ? '#16a34a' : '#d97706' }}>
                            {item.confirmationStatus || 'Pending'}
                          </span>
                        </td>

                        {/* 18. Branch */}
                        <td>
                          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                            {item.hospitalBranch || 'MAIN-01'}
                          </span>
                        </td>

                        {/* 19. Actions */}
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center' }}>
                            <button
                              className="lab-btn lab-btn-sm lab-btn-secondary"
                              onClick={() => handleOpenInspect(item)}
                              title="Inspect appointment details & timeline"
                            >
                              <Eye size={13} />
                            </button>

                            {item.status !== 'Confirmed' && item.status !== 'Completed' && item.status !== 'Cancelled' && (
                              <button
                                className="lab-btn lab-btn-sm lab-btn-primary"
                                style={{ background: '#10b981', borderColor: '#059669', color: '#fff' }}
                                onClick={() => handleConfirmAction(item)}
                                title="Confirm appointment"
                              >
                                <Check size={13} />
                              </button>
                            )}

                            {item.status === 'Confirmed' && (
                              <button
                                className="lab-btn lab-btn-sm lab-btn-primary"
                                style={{ background: '#0891b2', borderColor: '#0e7490', color: '#fff' }}
                                onClick={() => handleCheckInAction(item)}
                                title="Check In patient (Ready for Scan)"
                              >
                                <UserCheck size={13} />
                              </button>
                            )}

                            {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                              <button
                                className="lab-btn lab-btn-sm lab-btn-secondary"
                                onClick={() => {
                                  setRescheduleItem(item);
                                  setRescheduleError('');
                                  setRescheduleForm({
                                    newDate: item.appointmentDate ? new Date(item.appointmentDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
                                    newTime: item.startTime || '10:00',
                                    newEndTime: item.endTime || '10:30',
                                    newRoom: item.room || 'Imaging Suite 1',
                                    newEquipment: item.equipment?._id || '',
                                    newTechnician: item.assignedTechnician?._id || '',
                                    newRadiologist: item.assignedRadiologist?._id || '',
                                    reason: '',
                                  });
                                }}
                                title="Reschedule to another slot"
                              >
                                <Edit2 size={13} />
                              </button>
                            )}

                            <button
                              className="lab-btn lab-btn-sm lab-btn-secondary"
                              onClick={() => handleSendReminder(item)}
                              title="Dispatch in-app appointment reminder"
                            >
                              <Bell size={13} />
                            </button>

                            {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                              <button
                                className="lab-btn lab-btn-sm lab-btn-danger"
                                onClick={() => {
                                  setCancelItem(item);
                                  setCancelReason('');
                                }}
                                title="Cancel appointment"
                              >
                                <XCircle size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Table Footer Pagination */}
          <div style={{ padding: '0.75rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid #e2e8f0', background: '#f8fafc', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Showing <strong>{appointments.length > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0}</strong> - <strong>{Math.min(pagination.page * pagination.limit, pagination.total)}</strong> of <strong>{pagination.total}</strong> appointments
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#64748b' }}>
                <span>Rows:</span>
                <select
                  className="lab-select"
                  value={pagination.limit}
                  onChange={(e) => setPagination((p) => ({ ...p, limit: Number(e.target.value), page: 1 }))}
                  style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem' }}
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  className="lab-btn lab-btn-sm lab-btn-secondary"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
                >
                  <ChevronLeft size={14} />
                  <span>Prev</span>
                </button>
                <span style={{ display: 'inline-flex', alignItems: 'center', padding: '0 0.5rem', fontSize: '0.8rem', fontWeight: 600 }}>
                  {pagination.page} / {pagination.pages || 1}
                </span>
                <button
                  className="lab-btn lab-btn-sm lab-btn-secondary"
                  disabled={pagination.page >= pagination.pages || loading}
                  onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODE 3: WAITING LIST MANAGEMENT
          ───────────────────────────────────────────────────────────── */}
      {activeTabMode === 'waiting-list' && (
        <div className="lab-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Modality Waiting List Queue</h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                Patients waiting for opening slots or cancellations
              </p>
            </div>
            <button
              className="lab-btn lab-btn-primary"
              style={{ background: '#0891b2', borderColor: '#0e7490' }}
              onClick={() => setWaitingModalOpen(true)}
            >
              <Plus size={14} />
              <span>Add Request to Waiting List</span>
            </button>
          </div>

          {waitingListEntries.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
              <Clock size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
              <p style={{ fontWeight: 600 }}>The waiting list is currently empty.</p>
              <p style={{ fontSize: '0.85rem' }}>All requests have confirmed scheduled slots.</p>
            </div>
          ) : (
            <div className="lab-table-container">
              <table className="lab-table">
                <thead>
                  <tr>
                    <th>Waiting Ref</th>
                    <th>Imaging Request</th>
                    <th>Patient</th>
                    <th>Modality & Procedure</th>
                    <th>Preferred Date & Window</th>
                    <th>Priority</th>
                    <th>Notes</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {waitingListEntries.map((w) => (
                    <tr key={w._id}>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#c2410c' }}>{w.appointmentId}</td>
                      <td style={{ fontFamily: 'monospace' }}>{w.requestId}</td>
                      <td>
                        <strong>{w.patient?.firstName} {w.patient?.lastName || w.patientName}</strong>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{w.patient?.phone}</div>
                      </td>
                      <td>
                        <span className="rad-badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>{w.modality}</span>
                        <div style={{ fontSize: '0.8rem', marginTop: '0.2rem' }}>{w.procedure}</div>
                      </td>
                      <td>
                        <div>{w.preferredDate ? new Date(w.preferredDate).toLocaleDateString() : 'Flexible'}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{w.preferredTimeWindow || 'Any Slot'}</div>
                      </td>
                      <td>
                        <span className={`rad-pill ${w.priority === 'Emergency' ? 'rad-pill-priority-emergency' : 'rad-pill-priority-routine'}`}>
                          {w.priority}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.8rem', color: '#64748b', maxWidth: '200px' }}>{w.waitingListNotes || '—'}</td>
                      <td>
                        <button
                          className="lab-btn lab-btn-sm lab-btn-primary"
                          style={{ background: '#0891b2', borderColor: '#0e7490' }}
                          onClick={() => {
                            setSelectedRequest(w.request || { _id: w.request, requestId: w.requestId, examinationName: w.procedure, modality: w.modality });
                            setBookingForm((prev) => ({
                              ...prev,
                              requestId: w.request?._id || w.request,
                              appointmentDate: w.preferredDate ? new Date(w.preferredDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
                              priority: w.priority || 'Routine',
                            }));
                            setBookingStep(3);
                            setBookingModalOpen(true);
                          }}
                        >
                          <span>Offer Slot</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODE 4: SCHEDULING ANALYTICS
          ───────────────────────────────────────────────────────────── */}
      {activeTabMode === 'analytics' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="rad-header-card" style={{ padding: '1.25rem' }}>
            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.2rem', fontWeight: 800 }}>Radiology Scheduling Operations Analytics</h3>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
              Real-time operational distribution, cancellation rates, modality utilization, and scheduling trends.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div className="lab-card" style={{ padding: '1rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Cancellation Rate</span>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#b91c1c', marginTop: '0.3rem' }}>
                {analyticsData?.cancellationRate || 0}%
              </div>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Of total booked appointments</span>
            </div>

            <div className="lab-card" style={{ padding: '1rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>No-Show Rate</span>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#c2410c', marginTop: '0.3rem' }}>
                {analyticsData?.noShowRate || 0}%
              </div>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Missed patient appointments</span>
            </div>

            <div className="lab-card" style={{ padding: '1rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Active Waiting List</span>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0891b2', marginTop: '0.3rem' }}>
                {analyticsData?.waitingListCount || 0}
              </div>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Pending slot allocation</span>
            </div>

            <div className="lab-card" style={{ padding: '1rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Capacity Scheduled</span>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#15803d', marginTop: '0.3rem' }}>
                {analyticsData?.totalAppointments || 0}
              </div>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Confirmed & completed slots</span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
            {/* Modality Distribution */}
            <div className="lab-card" style={{ padding: '1.25rem' }}>
              <h4 style={{ margin: '0 0 1rem', fontSize: '0.95rem', fontWeight: 700 }}>Appointments by Modality</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {analyticsData?.modalityDistribution?.map((m) => (
                  <div key={m.modality} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{m.modality}</span>
                    <span className="rad-badge" style={{ background: '#f1f5f9', color: '#0f172a', fontWeight: 700 }}>
                      {m.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Status Breakdown */}
            <div className="lab-card" style={{ padding: '1.25rem' }}>
              <h4 style={{ margin: '0 0 1rem', fontSize: '0.95rem', fontWeight: 700 }}>Appointment Status Breakdown</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {analyticsData?.statusDistribution?.map((st) => (
                  <div key={st.status} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{st.status}</span>
                    <span className="rad-badge" style={{ background: '#e0f2fe', color: '#0369a1', fontWeight: 700 }}>
                      {st.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          BOOK IMAGING APPOINTMENT MODAL (5 STRUCTURED SECTIONS)
          ───────────────────────────────────────────────────────────── */}
      {bookingModalOpen && (
        <div className="lab-modal-overlay" onClick={() => setBookingModalOpen(false)}>
          <div className="lab-modal" style={{ maxWidth: '780px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.5rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Book Imaging Appointment</h3>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Link to an existing imaging referral and allocate slots with conflict checks
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setBookingModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            {/* Stepper Header (5 Steps) */}
            <div className="rad-modal-stepper">
              <button
                type="button"
                className={`rad-modal-step-btn ${bookingStep === 1 ? 'active' : ''}`}
                onClick={() => setBookingStep(1)}
              >
                <span className="rad-step-num">A</span>
                <span>Select Referral</span>
              </button>
              <button
                type="button"
                className={`rad-modal-step-btn ${bookingStep === 2 ? 'active' : ''}`}
                onClick={() => setBookingStep(2)}
              >
                <span className="rad-step-num">B</span>
                <span>Procedure Spec</span>
              </button>
              <button
                type="button"
                className={`rad-modal-step-btn ${bookingStep === 3 ? 'active' : ''}`}
                onClick={() => setBookingStep(3)}
              >
                <span className="rad-step-num">C</span>
                <span>Date & Slot</span>
              </button>
              <button
                type="button"
                className={`rad-modal-step-btn ${bookingStep === 4 ? 'active' : ''}`}
                onClick={() => setBookingStep(4)}
              >
                <span className="rad-step-num">D</span>
                <span>Resources</span>
              </button>
              <button
                type="button"
                className={`rad-modal-step-btn ${bookingStep === 5 ? 'active' : ''}`}
                onClick={() => setBookingStep(5)}
              >
                <span className="rad-step-num">E</span>
                <span>Confirmation</span>
              </button>
            </div>

            <form onSubmit={handleBookAppointment}>
              <div className="lab-modal-body" style={{ maxHeight: '65vh', overflowY: 'auto', padding: '1.25rem 1.5rem' }}>
                {bookingError && (
                  <div className="lab-alert-banner lab-alert-banner-error" style={{ marginBottom: '1rem' }}>
                    <AlertCircle size={16} />
                    <span>{bookingError}</span>
                  </div>
                )}

                {/* ── STEP A: Select Existing Referral ── */}
                {bookingStep === 1 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">A</span>
                      <span>Section A: Select Existing Clinical Imaging Referral</span>
                    </div>

                    <div style={{ position: 'relative', marginBottom: '1rem' }}>
                      <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="text"
                        placeholder="Search referral by Request ID, Patient Name, or Procedure..."
                        className="lab-input"
                        value={requestSearchQuery}
                        onChange={(e) => setRequestSearchQuery(e.target.value)}
                        style={{ width: '100%', paddingLeft: '2rem' }}
                      />
                    </div>

                    <div style={{ maxHeight: '250px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                      {filteredEligibleRequests.length === 0 ? (
                        <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                          No pending referrals found. All imaging requests have been scheduled.
                        </div>
                      ) : (
                        filteredEligibleRequests.map((r) => {
                          const isSelected = selectedRequest?._id === r._id || bookingForm.requestId === r._id;
                          return (
                            <div
                              key={r._id}
                              onClick={() => {
                                setSelectedRequest(r);
                                setBookingForm((prev) => ({
                                  ...prev,
                                  requestId: r._id,
                                  priority: r.priority || 'Routine',
                                  duration: r.modality === 'MRI' ? 45 : r.modality === 'PET-CT' ? 60 : 30,
                                  preparationInstructions: r.specialPreparationInstructions || '',
                                }));
                              }}
                              style={{
                                padding: '0.75rem 1rem',
                                borderBottom: '1px solid #f1f5f9',
                                cursor: 'pointer',
                                background: isSelected ? '#f0fdfa' : '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                              }}
                            >
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <strong style={{ color: '#0891b2', fontFamily: 'monospace' }}>{r.requestId}</strong>
                                  <span className="rad-badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>{r.modality}</span>
                                  <span className={`rad-pill ${r.priority === 'Emergency' ? 'rad-pill-priority-emergency' : 'rad-pill-priority-routine'}`}>
                                    {r.priority}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: '0.2rem' }}>
                                  {r.patientName || `${r.patient?.firstName || ''} ${r.patient?.lastName || ''}`}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                  {r.examinationName} • MRN: {r.patientId || r.patient?.patientId || 'N/A'}
                                </div>
                              </div>
                              {isSelected && <Check size={18} style={{ color: '#0891b2' }} />}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* ── STEP B: Procedure Spec ── */}
                {bookingStep === 2 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">B</span>
                      <span>Section B: Procedure Specification & Preparation Checklist</span>
                    </div>

                    <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                        <div>
                          <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase' }}>Selected Request</span>
                          <div style={{ fontWeight: 800, color: '#0891b2', fontSize: '1rem', fontFamily: 'monospace' }}>
                            {selectedRequest?.requestId || 'None Selected'}
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRequest?.patientName}</div>
                        </div>
                        <div>
                          <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase' }}>Modality & Region</span>
                          <div style={{ fontWeight: 700 }}>{selectedRequest?.modality} ({selectedRequest?.bodyPart || 'General'})</div>
                          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{selectedRequest?.examinationName}</div>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '1rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Standard Procedure Duration (Minutes)
                        </label>
                        <select
                          className="lab-select"
                          value={bookingForm.duration}
                          onChange={(e) => setBookingForm({ ...bookingForm, duration: Number(e.target.value) })}
                          style={{ width: '100%' }}
                        >
                          <option value={15}>15 Minutes (Standard Radiography)</option>
                          <option value={20}>20 Minutes (Ultrasound / Doppler)</option>
                          <option value={30}>30 Minutes (CT / Fluoroscopy)</option>
                          <option value={45}>45 Minutes (MRI Scan)</option>
                          <option value={60}>60 Minutes (PET-CT / Multi-Phase)</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Clinical Scheduling Priority
                        </label>
                        <select
                          className="lab-select"
                          value={bookingForm.priority}
                          onChange={(e) => setBookingForm({ ...bookingForm, priority: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="Routine">Routine</option>
                          <option value="Urgent">Urgent</option>
                          <option value="Emergency">STAT / Emergency</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                        Patient Preparation Instructions (Delivered on confirmation)
                      </label>
                      <textarea
                        rows={2}
                        className="lab-textarea"
                        placeholder="Fasting 4-6 hours, full bladder for pelvic scan, remove metallic items..."
                        value={bookingForm.preparationInstructions}
                        onChange={(e) => setBookingForm({ ...bookingForm, preparationInstructions: e.target.value })}
                        style={{ width: '100%' }}
                      />
                    </div>
                  </div>
                )}

                {/* ── STEP C: Date & Slot Selection ── */}
                {bookingStep === 3 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">C</span>
                      <span>Section C: Date & Time Slot Availability Engine</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '1rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Target Appointment Date *
                        </label>
                        <input
                          type="date"
                          required
                          className="lab-input"
                          value={bookingForm.appointmentDate}
                          onChange={(e) => setBookingForm({ ...bookingForm, appointmentDate: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Selected Time Slot
                        </label>
                        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                          <input
                            type="text"
                            disabled
                            className="lab-input"
                            value={`${bookingForm.startTime} - ${bookingForm.endTime}`}
                            style={{ width: '100%', background: '#f8fafc', fontWeight: 700, color: '#0891b2' }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Live Availability Engine Slot Picker */}
                    <div style={{ marginBottom: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Available Slots ({availableSlotsData?.availableSlotsCount || 0} open)</label>
                        {loadingSlots && <span style={{ fontSize: '0.72rem', color: '#0891b2' }}>Calculating availability...</span>}
                      </div>

                      {availableSlotsData?.isClosed ? (
                        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '1rem', borderRadius: '8px', color: '#b91c1c', fontSize: '0.85rem' }}>
                          <AlertTriangle size={16} style={{ display: 'inline', marginRight: '0.4rem' }} />
                          {availableSlotsData.reason || 'Radiology department is closed on this date'}
                        </div>
                      ) : (
                        <div className="rad-slot-picker-grid">
                          {availableSlotsData?.slots?.map((s) => {
                            const isSelected = bookingForm.startTime === s.time;
                            return (
                              <button
                                key={s.time}
                                type="button"
                                disabled={!s.available}
                                className={`rad-slot-btn ${isSelected ? 'selected' : ''}`}
                                onClick={() => {
                                  setBookingForm({
                                    ...bookingForm,
                                    startTime: s.time,
                                    endTime: s.endTime,
                                  });
                                }}
                                title={!s.available ? s.reason : 'Click to select slot'}
                              >
                                {s.time}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                        Internal Scheduling Notes
                      </label>
                      <input
                        type="text"
                        placeholder="Transport from 2nd floor, patient arrives via wheelchair..."
                        className="lab-input"
                        value={bookingForm.schedulingNotes}
                        onChange={(e) => setBookingForm({ ...bookingForm, schedulingNotes: e.target.value })}
                        style={{ width: '100%' }}
                      />
                    </div>
                  </div>
                )}

                {/* ── STEP D: Resource Assignment ── */}
                {bookingStep === 4 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">D</span>
                      <span>Section D: Resource Allocations (Room, Equipment, Staff)</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '1rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Imaging Room / Suite
                        </label>
                        <select
                          className="lab-select"
                          value={bookingForm.room}
                          onChange={(e) => setBookingForm({ ...bookingForm, room: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="Imaging Suite 1">Suite 1 (Digital Radiography)</option>
                          <option value="Imaging Suite 2">Suite 2 (128-Slice CT)</option>
                          <option value="Imaging Suite 3">Suite 3 (3.0T MRI)</option>
                          <option value="Imaging Suite 4">Suite 4 (US Doppler)</option>
                          <option value="Imaging Suite 5">Suite 5 (Digital Mammography)</option>
                          <option value="Imaging Suite 6">Suite 6 (Fluoroscopy)</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Equipment / Machine
                        </label>
                        <select
                          className="lab-select"
                          value={bookingForm.equipmentId}
                          onChange={(e) => setBookingForm({ ...bookingForm, equipmentId: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="">-- Auto-Assign Available Machine --</option>
                          {equipmentList.map((eq) => (
                            <option key={eq._id} value={eq._id} disabled={eq.status === 'Maintenance'}>
                              {eq.name} ({eq.modality}) {eq.status === 'Maintenance' ? '[In Maintenance]' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Assigned Technologist
                        </label>
                        <select
                          className="lab-select"
                          value={bookingForm.assignedTechnician}
                          onChange={(e) => setBookingForm({ ...bookingForm, assignedTechnician: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="">-- Choose Technologist --</option>
                          {(techniciansList.length > 0 ? techniciansList : staffList).map((s) => (
                            <option key={s._id} value={s._id}>{s.firstName} {s.lastName} ({s.roleName || 'Tech'})</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Assigned Reporting Radiologist
                        </label>
                        <select
                          className="lab-select"
                          value={bookingForm.assignedRadiologist}
                          onChange={(e) => setBookingForm({ ...bookingForm, assignedRadiologist: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="">-- Choose Radiologist --</option>
                          {(radiologistsList.length > 0 ? radiologistsList : staffList).map((s) => (
                            <option key={s._id} value={s._id}>Dr. {s.firstName} {s.lastName} ({s.specialization || 'Radiologist'})</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── STEP E: Confirmation Summary ── */}
                {bookingStep === 5 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">E</span>
                      <span>Section E: Booking Confirmation & Dispatch Summary</span>
                    </div>

                    <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', padding: '1.25rem', borderRadius: '10px', marginBottom: '1rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div>
                          <span style={{ fontSize: '0.72rem', color: '#0f766e', textTransform: 'uppercase', fontWeight: 700 }}>Patient & Referral</span>
                          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>
                            {selectedRequest?.patientName}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                            Request ID: <strong>{selectedRequest?.requestId}</strong> • MRN: {selectedRequest?.patientId}
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: '0.4rem' }}>
                            {selectedRequest?.examinationName} ({selectedRequest?.modality})
                          </div>
                        </div>

                        <div>
                          <span style={{ fontSize: '0.72rem', color: '#0f766e', textTransform: 'uppercase', fontWeight: 700 }}>Appointment Slot</span>
                          <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0891b2' }}>
                            {new Date(bookingForm.appointmentDate).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                          </div>
                          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>
                            {bookingForm.startTime} - {bookingForm.endTime} ({bookingForm.duration} mins)
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                            Location: <strong>{bookingForm.room}</strong>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.8rem', color: '#475569', background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      Confirming this appointment creates the booking record, reserves the room slot, synchronizes the imaging request status to <strong>Scheduled</strong>, and triggers patient reminder notifications.
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer Controls */}
              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between' }}>
                <div>
                  {bookingStep > 1 && (
                    <button
                      type="button"
                      className="lab-btn lab-btn-secondary"
                      onClick={() => setBookingStep((s) => s - 1)}
                    >
                      <ChevronLeft size={14} />
                      <span>Back (Step {bookingStep - 1})</span>
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="lab-btn lab-btn-secondary"
                    onClick={() => setBookingModalOpen(false)}
                    disabled={bookingSubmitting}
                  >
                    Cancel
                  </button>

                  {bookingStep < 5 ? (
                    <button
                      type="button"
                      className="lab-btn lab-btn-primary"
                      style={{ background: '#0891b2', borderColor: '#0e7490' }}
                      onClick={() => setBookingStep((s) => s + 1)}
                    >
                      <span>Next (Step {bookingStep + 1}/5)</span>
                      <ChevronRight size={14} />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="lab-btn lab-btn-primary"
                      style={{ background: '#0891b2', borderColor: '#0e7490' }}
                      disabled={bookingSubmitting}
                    >
                      {bookingSubmitting ? 'Confirming Slot...' : 'Confirm Appointment Booking'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          RESCHEDULE APPOINTMENT MODAL
          ───────────────────────────────────────────────────────────── */}
      {rescheduleItem && (
        <div className="lab-modal-overlay" onClick={() => setRescheduleItem(null)}>
          <div className="lab-modal" style={{ maxWidth: '640px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>Reschedule Imaging Appointment</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {rescheduleItem.appointmentId} • {rescheduleItem.patientName} ({rescheduleItem.procedure})
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setRescheduleItem(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveReschedule}>
              <div className="lab-modal-body" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem', maxHeight: '65vh', overflowY: 'auto' }}>
                {rescheduleError && (
                  <div className="lab-alert-banner lab-alert-banner-error">
                    <AlertCircle size={16} />
                    <span>{rescheduleError}</span>
                  </div>
                )}

                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.82rem' }}>
                  Current Slot: <strong>{new Date(rescheduleItem.appointmentDate).toLocaleDateString()} at {rescheduleItem.startTime}</strong> ({rescheduleItem.room})
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      New Target Date *
                    </label>
                    <input
                      type="date"
                      required
                      className="lab-input"
                      value={rescheduleForm.newDate}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, newDate: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      New Room / Suite
                    </label>
                    <select
                      className="lab-select"
                      value={rescheduleForm.newRoom}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, newRoom: e.target.value })}
                      style={{ width: '100%' }}
                    >
                      <option value="Imaging Suite 1">Suite 1 (Digital Radiography)</option>
                      <option value="Imaging Suite 2">Suite 2 (CT Scan)</option>
                      <option value="Imaging Suite 3">Suite 3 (MRI)</option>
                      <option value="Imaging Suite 4">Suite 4 (Ultrasound)</option>
                      <option value="Imaging Suite 5">Suite 5 (Mammography)</option>
                    </select>
                  </div>
                </div>

                {/* Available Slots */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Choose Opening Slot</label>
                    {loadingRescheduleSlots && <span style={{ fontSize: '0.72rem', color: '#0891b2' }}>Loading slots...</span>}
                  </div>
                  <div className="rad-slot-picker-grid">
                    {rescheduleSlotsData?.slots?.map((s) => {
                      const isSelected = rescheduleForm.newTime === s.time;
                      return (
                        <button
                          key={s.time}
                          type="button"
                          disabled={!s.available}
                          className={`rad-slot-btn ${isSelected ? 'selected' : ''}`}
                          onClick={() => setRescheduleForm({ ...rescheduleForm, newTime: s.time, newEndTime: s.endTime })}
                          title={!s.available ? s.reason : 'Select slot'}
                        >
                          {s.time}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ background: '#fef3c7', padding: '0.75rem', borderRadius: '8px', border: '1px solid #fde68a' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#92400e', display: 'block', marginBottom: '0.3rem' }}>
                    Mandatory Rescheduling Reason * (Preserved in history)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Patient request, machine maintenance, emergency procedure bump..."
                    className="lab-input"
                    value={rescheduleForm.reason}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, reason: e.target.value })}
                    style={{ width: '100%', background: '#ffffff' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem' }}>
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setRescheduleItem(null)} disabled={rescheduleSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#0891b2', borderColor: '#0e7490' }} disabled={rescheduleSubmitting}>
                  {rescheduleSubmitting ? 'Rescheduling...' : 'Confirm Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          CANCEL APPOINTMENT MODAL
          ───────────────────────────────────────────────────────────── */}
      {cancelItem && (
        <div className="lab-modal-overlay" onClick={() => setCancelItem(null)}>
          <div className="lab-modal" style={{ maxWidth: '460px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#b91c1c' }}>Cancel Appointment</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Release reserved slot & update clinical request</span>
              </div>
              <button className="lab-btn-icon" onClick={() => setCancelItem(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmCancel}>
              <div className="lab-modal-body" style={{ padding: '1.25rem' }}>
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '0.85rem', borderRadius: '8px', marginBottom: '1rem' }}>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#991b1b' }}>
                    Cancel appointment <strong>{cancelItem.appointmentId}</strong> for <strong>{cancelItem.patientName}</strong>?
                  </p>
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.72rem', color: '#7f1d1d' }}>
                    The slot in {cancelItem.room} will be immediately freed for other patients.
                  </p>
                </div>

                <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>
                  Mandatory Cancellation Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  className="lab-textarea"
                  placeholder="Patient contraindication, refusal, duplicate booking, acute clinical stabilization..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem' }}>
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setCancelItem(null)} disabled={cancelSubmitting}>
                  Keep Appointment
                </button>
                <button type="submit" className="lab-btn lab-btn-danger" disabled={cancelSubmitting}>
                  {cancelSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          APPOINTMENT DETAILS DRAWER / INSPECTOR
          ───────────────────────────────────────────────────────────── */}
      {inspectAppointment && (
        <div className="lab-modal-overlay" onClick={() => setInspectAppointment(null)}>
          <div className="lab-modal" style={{ maxWidth: '750px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.5rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>{inspectAppointment.appointmentId}</h3>
                  <span className="rad-badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>{inspectAppointment.modality}</span>
                  <span className={`rad-pill ${inspectAppointment.priority === 'Emergency' ? 'rad-pill-priority-emergency' : 'rad-pill-priority-routine'}`}>
                    {inspectAppointment.priority}
                  </span>
                </div>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Linked Request: <strong>{inspectAppointment.requestId || 'N/A'}</strong> • Status: <strong>{inspectAppointment.status}</strong>
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setInspectAppointment(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="lab-modal-body" style={{ maxHeight: '70vh', overflowY: 'auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {inspectLoading && (
                <div style={{ textAlign: 'center', color: '#0891b2' }}>
                  <RefreshCw size={18} className="animate-spin" />
                </div>
              )}

              {/* Patient Card */}
              <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between' }}>
                <div>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>Patient</span>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>{inspectAppointment.patientName}</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>MRN: {inspectAppointment.patientId} • Phone: {inspectAppointment.patient?.phone}</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '0.8rem' }}>
                  <div>Branch: <strong>{inspectAppointment.hospitalBranch || 'MAIN-01'}</strong></div>
                  <div>Room: <strong>{inspectAppointment.room}</strong></div>
                </div>
              </div>

              {/* Timing & Procedure Details */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Scheduled Slot</span>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0891b2', marginTop: '0.2rem' }}>
                    {inspectAppointment.appointmentDate ? new Date(inspectAppointment.appointmentDate).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                  </div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                    {inspectAppointment.startTime} - {inspectAppointment.endTime} ({inspectAppointment.duration || 30} mins)
                  </div>
                </div>

                <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Procedure Specification</span>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, marginTop: '0.2rem' }}>{inspectAppointment.procedure}</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Region: {inspectAppointment.bodyPart || 'General'}</div>
                </div>
              </div>

              {/* Resource Assignments */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Assigned Technologist</span>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, marginTop: '0.2rem' }}>
                    {inspectAppointment.assignedTechnician ? `${inspectAppointment.assignedTechnician.firstName || ''} ${inspectAppointment.assignedTechnician.lastName || ''}`.trim() : 'Unassigned'}
                  </div>
                </div>
                <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Assigned Radiologist</span>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, marginTop: '0.2rem' }}>
                    {inspectAppointment.assignedRadiologist ? `Dr. ${inspectAppointment.assignedRadiologist.firstName || ''} ${inspectAppointment.assignedRadiologist.lastName || ''}`.trim() : 'Unassigned'}
                  </div>
                </div>
              </div>

              {/* Notes & Prep Instructions */}
              {inspectAppointment.preparationInstructions && (
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>Preparation Instructions</div>
                  <div style={{ background: '#f8fafc', padding: '0.65rem', borderRadius: '6px', fontSize: '0.8rem', border: '1px solid #e2e8f0' }}>
                    {inspectAppointment.preparationInstructions}
                  </div>
                </div>
              )}

              {/* Activity & Rescheduling Audit Timeline */}
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.5rem' }}>
                  Appointment Lifecycle & Audit Timeline
                </div>
                <div className="rad-timeline">
                  {inspectAppointment.history?.map((h, i) => (
                    <div key={i} className="rad-timeline-item">
                      <div className="rad-timeline-dot" />
                      <div className="rad-timeline-content">
                        <div className="rad-timeline-meta">
                          <strong>{h.action?.replace(/_/g, ' ')}</strong>
                          <span>{new Date(h.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <div>{h.notes || h.reason || 'Event logged'}</div>
                        {h.changedByName && (
                          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>By: {h.changedByName}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <button
                  className="lab-btn lab-btn-secondary"
                  onClick={() => handleSendReminder(inspectAppointment)}
                >
                  <Bell size={13} />
                  <span>Send In-App Reminder</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="lab-btn lab-btn-secondary" onClick={() => setInspectAppointment(null)}>
                  Close
                </button>
                {inspectAppointment.status === 'Confirmed' && (
                  <button
                    className="lab-btn lab-btn-primary"
                    style={{ background: '#0891b2', borderColor: '#0e7490' }}
                    onClick={() => {
                      const item = inspectAppointment;
                      setInspectAppointment(null);
                      handleCheckInAction(item);
                    }}
                  >
                    <UserCheck size={14} />
                    <span>Check In Patient</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          ADD TO WAITING LIST MODAL
          ───────────────────────────────────────────────────────────── */}
      {waitingModalOpen && (
        <div className="lab-modal-overlay" onClick={() => setWaitingModalOpen(false)}>
          <div className="lab-modal" style={{ maxWidth: '520px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>Add Request to Waiting List</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Queue referral for next opening slot or cancellation</span>
              </div>
              <button className="lab-btn-icon" onClick={() => setWaitingModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddWaitingList}>
              <div className="lab-modal-body" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Select Pending Imaging Referral *
                  </label>
                  <select
                    className="lab-select"
                    required
                    value={waitingForm.requestId}
                    onChange={(e) => setWaitingForm({ ...waitingForm, requestId: e.target.value })}
                    style={{ width: '100%' }}
                  >
                    <option value="">-- Choose Imaging Referral --</option>
                    {eligibleRequests.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.requestId} - {r.patientName} ({r.modality}: {r.examinationName})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Preferred Date
                    </label>
                    <input
                      type="date"
                      className="lab-input"
                      value={waitingForm.preferredDate}
                      onChange={(e) => setWaitingForm({ ...waitingForm, preferredDate: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Time Window
                    </label>
                    <select
                      className="lab-select"
                      value={waitingForm.preferredTimeWindow}
                      onChange={(e) => setWaitingForm({ ...waitingForm, preferredTimeWindow: e.target.value })}
                      style={{ width: '100%' }}
                    >
                      <option value="Morning (08:00 - 12:00)">Morning (08:00 - 12:00)</option>
                      <option value="Afternoon (12:00 - 16:00)">Afternoon (12:00 - 16:00)</option>
                      <option value="Evening (16:00 - 20:00)">Evening (16:00 - 20:00)</option>
                      <option value="Any Slot">Any Available Slot</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Waiting List Notes / Patient Preferences
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    placeholder="Patient can come within 1 hour notice if slot opens..."
                    value={waitingForm.waitingListNotes}
                    onChange={(e) => setWaitingForm({ ...waitingForm, waitingListNotes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem' }}>
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setWaitingModalOpen(false)} disabled={waitingSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#0891b2', borderColor: '#0e7490' }} disabled={waitingSubmitting}>
                  {waitingSubmitting ? 'Adding...' : 'Add to Waiting List'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
