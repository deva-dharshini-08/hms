/**
 * Reception & Front Desk – Check-In / Check-Out Workstation Tab
 * 
 * Production-ready Enterprise Front-Desk Workstation:
 * - 10 Database-driven KPI summary cards with active card filtering
 * - 4 View Modes: Active Records, Check-In Workstation, Pending Check-Outs, Audit History
 * - Multi-attribute Patient Search (ID, Name, Phone, Email, National ID, Appointment ID)
 * - Identity verification status check & duplicate active visit prevention
 * - Appointment-Based Check-In with live OPD Queue token issuance
 * - Direct Walk-In Visit Intake with doctor schedule & working days validation
 * - Emergency Triage Check-In with priority queue placement
 * - Controlled Check-Out with clinical completion, inpatient admission, and billing guardrails
 * - Real-time waiting duration calculation (minutes elapsed since checkInTime)
 * - Printable consultation token slip
 * - Seamless integration with Patient Registration, Appointments, Billing, and Inpatient Admission
 */

import { useState, useEffect, useCallback } from 'react';
import {
  LogIn,
  LogOut,
  Search,
  CheckCircle2,
  Clock,
  Ticket,
  Printer,
  Calendar,
  RefreshCw,
  AlertCircle,
  Stethoscope,
  ShieldCheck,
  ShieldAlert,
  User,
  Activity,
  Layers,
  Copy,
  X,
  CreditCard,
  Flame,
  UserCheck,
  FileText,
  ChevronLeft,
  ChevronRight,
  Eye,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import './CheckInOutTab.css';

const DEFAULT_SUMMARY = {
  totalExpectedToday: 0,
  checkedInPatients: 0,
  waitingPatients: 0,
  patientsBeingServed: 0,
  completedVisits: 0,
  checkedOutPatients: 0,
  pendingCheckOuts: 0,
  walkInPatients: 0,
  emergencyPatients: 0,
  pendingBilling: 0,
};

export default function CheckInOutTab({ onNavigateTab, onSelectPatient, _onOpenBookAppointment, _user }) {
  // View Modes: 'records' | 'workstation' | 'pending-checkout' | 'history'
  const [viewMode, setViewMode] = useState('records');

  // KPI Summary State
  const [summary, setSummary] = useState(DEFAULT_SUMMARY);
  const [loadingSummary, setLoadingSummary] = useState(true);

  // Active Check-In Records State
  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, pages: 1 });
  const [page, setPage] = useState(1);

  // Filters State
  const [searchFilter, setSearchFilter] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dateFilterMode, setDateFilterMode] = useState('today'); // 'today' | 'tomorrow' | 'custom' | 'all'
  const [customDate, setCustomDate] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [visitTypeFilter, setVisitTypeFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [queueStatusFilter, setQueueStatusFilter] = useState('');
  const [visitStatusFilter, setVisitStatusFilter] = useState('');

  // Master Data
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);

  // Workstation Patient Search State
  const [patientSearchInput, setPatientSearchInput] = useState('');
  const [patientSearchResults, setPatientSearchResults] = useState([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);

  // Action / Modal State
  const [activeTokenSlip, setActiveTokenSlip] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [copiedId, setCopiedId] = useState('');

  // Walk-In Modal
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInFormData, setWalkInFormData] = useState({
    doctorId: '',
    department: '',
    priority: 'Normal',
    consultationFee: 50,
    reason: '',
  });

  // Emergency Modal
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [emergencyFormData, setEmergencyFormData] = useState({
    doctorId: '',
    department: 'Emergency Medicine',
    priority: 'Urgent',
    emergencyReason: '',
  });

  // Check-Out Modal
  const [checkoutModalData, setCheckoutModalData] = useState(null); // contains visit details & validation
  const [checkoutNotes, setCheckoutNotes] = useState('');
  const [forceEarlyDeparture, setForceEarlyDeparture] = useState(false);
  const [forceBypassBilling, setForceBypassBilling] = useState(false);

  // Details Modal
  const [detailsModalRecord, setDetailsModalRecord] = useState(null);

  // History State
  const [historyLogs, setHistoryLogs] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchFilter);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchFilter]);

  // Load KPI Summary
  const fetchSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const dateParam = dateFilterMode === 'custom' ? customDate : dateFilterMode;
      const res = await receptionService.getCheckInOutSummary({ date: dateParam });
      setSummary(res?.data?.data || res?.data || DEFAULT_SUMMARY);
    } catch (err) {
      console.error('Failed to fetch check-in / check-out summary:', err);
    } finally {
      setLoadingSummary(false);
    }
  }, [dateFilterMode, customDate]);

  // Load Check-In Records
  const fetchRecords = useCallback(async () => {
    setLoadingRecords(true);
    try {
      const dateParam = dateFilterMode === 'custom' ? customDate : dateFilterMode;
      const params = {
        search: debouncedSearch,
        date: dateParam,
        department: departmentFilter,
        doctor: doctorFilter,
        visitType: visitTypeFilter,
        priority: priorityFilter,
        queueStatus: queueStatusFilter,
        visitStatus: viewMode === 'pending-checkout' ? 'Pending Check-Out' : visitStatusFilter,
        page,
        limit: 15,
      };

      const res = await receptionService.getCheckInOutRecords(params);
      const data = res?.data?.data || res?.data || {};
      setRecords(data.records || []);
      setPagination(data.pagination || { total: 0, page: 1, limit: 15, pages: 1 });
    } catch (err) {
      console.error('Failed to load check-in records:', err);
    } finally {
      setLoadingRecords(false);
    }
  }, [
    debouncedSearch,
    dateFilterMode,
    customDate,
    departmentFilter,
    doctorFilter,
    visitTypeFilter,
    priorityFilter,
    queueStatusFilter,
    visitStatusFilter,
    viewMode,
    page,
  ]);

  // Load Audit History
  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await receptionService.getCheckInOutHistory({ page: 1, limit: 25 });
      const hData = res?.data?.data || res?.data || {};
      setHistoryLogs(hData?.logs || (Array.isArray(hData) ? hData : []));
    } catch (err) {
      console.error('Failed to load check-in history:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // Load Master Data (Doctors & Departments)
  useEffect(() => {
    const loadMasters = async () => {
      try {
        const [docsRes, deptsRes] = await Promise.all([
          receptionService.getDoctors(),
          receptionService.getDepartments(),
        ]);
        const docsRaw = docsRes?.data?.data || docsRes?.data;
        const deptsRaw = deptsRes?.data?.data || deptsRes?.data;
        const docList = Array.isArray(docsRaw) ? docsRaw : docsRaw?.doctors || [];
        const deptList = Array.isArray(deptsRaw) ? deptsRaw : deptsRaw?.departments || [];
        setDoctors(docList);
        setDepartments(deptList);
      } catch (err) {
        console.error('Failed to load master clinical data:', err);
      }
    };
    loadMasters();
  }, []);

  // Trigger data fetches on filter/view changes
  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    if (viewMode === 'records' || viewMode === 'pending-checkout') {
      fetchRecords();
    } else if (viewMode === 'history') {
      fetchHistory();
    }
  }, [fetchRecords, fetchHistory, viewMode]);

  // Handle Patient Search in Workstation
  const handleSearchPatient = async (e) => {
    if (e) e.preventDefault();
    if (!patientSearchInput.trim()) return;
    setSearchingPatients(true);
    setFeedback(null);
    try {
      const res = await receptionService.searchPatientForCheckIn({ q: patientSearchInput.trim() });
      const ptData = res?.data?.data || res?.data || {};
      const pts = ptData?.patients || (Array.isArray(ptData) ? ptData : []);
      setPatientSearchResults(pts);
      if (pts.length === 1) {
        setSelectedPatient(pts[0]);
        setPatientSearchResults([]);
      } else if (pts.length === 0) {
        setFeedback({
          type: 'error',
          text: `No registered patient found matching "${patientSearchInput}". Please check the ID or register a new patient.`,
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Error searching patient.' });
    } finally {
      setSearchingPatients(false);
    }
  };

  // Appointment Check-in
  const handleProcessAppointmentCheckIn = async (appointmentId) => {
    setActionLoadingId(appointmentId);
    setFeedback(null);
    try {
      const res = await receptionService.processCheckIn({ appointmentId, priority: 'Normal' });
      const data = res?.data?.data || res?.data || {};
      setActiveTokenSlip(data.slip || null);
      setFeedback({
        type: 'success',
        text: `Patient checked in successfully! Token #${data.opdToken} generated and placed in OPD Queue.`,
      });

      // Refresh workstation patient info
      if (selectedPatient) {
        const refreshPt = await receptionService.searchPatientForCheckIn({ q: selectedPatient.patientId });
        const refData = refreshPt?.data?.data || refreshPt?.data || {};
        const refreshedList = refData?.patients || (Array.isArray(refData) ? refData : []);
        if (refreshedList.length > 0) setSelectedPatient(refreshedList[0]);
      }
      fetchSummary();
      fetchRecords();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err.message || 'Failed to check in appointment.',
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Open Walk-In Modal
  const handleOpenWalkIn = (patient = null) => {
    const pt = patient || selectedPatient;
    if (!pt) {
      alert('Please search and select a patient first to proceed with walk-in check-in.');
      setViewMode('workstation');
      return;
    }
    setWalkInFormData({
      doctorId: doctors[0]?.id || doctors[0]?._id || '',
      department: doctors[0]?.department || 'General Medicine',
      priority: 'Normal',
      consultationFee: 50,
      reason: '',
    });
    setShowWalkInModal(true);
  };

  // Submit Walk-In Check-In
  const handleSubmitWalkIn = async (e) => {
    e.preventDefault();
    if (!selectedPatient) return;
    setActionLoadingId('walkin');
    setFeedback(null);
    try {
      const res = await receptionService.processWalkInCheckIn({
        patientId: selectedPatient.id || selectedPatient._id,
        doctorId: walkInFormData.doctorId,
        department: walkInFormData.department,
        reason: walkInFormData.reason || 'General Outpatient Consultation',
        priority: walkInFormData.priority,
        consultationFee: Number(walkInFormData.consultationFee) || 50,
      });

      const data = res?.data?.data || res?.data || {};
      setShowWalkInModal(false);
      setActiveTokenSlip(data.slip || null);
      setFeedback({
        type: 'success',
        text: `Walk-in patient registered and checked in successfully! Token #${data.opdToken} issued.`,
      });

      // Refresh patient
      const refreshPt = await receptionService.searchPatientForCheckIn({ q: selectedPatient.patientId });
      const refData = refreshPt?.data?.data || refreshPt?.data || {};
      const refreshedList = refData?.patients || (Array.isArray(refData) ? refData : []);
      if (refreshedList.length > 0) setSelectedPatient(refreshedList[0]);

      fetchSummary();
      fetchRecords();
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Could not complete walk-in check-in.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Open Emergency Modal
  const handleOpenEmergency = (patient = null) => {
    const pt = patient || selectedPatient;
    if (!pt) {
      alert('Please select an existing patient or register an emergency identity first.');
      setViewMode('workstation');
      return;
    }
    setEmergencyFormData({
      doctorId: doctors[0]?.id || doctors[0]?._id || '',
      department: 'Emergency Medicine',
      priority: 'Urgent',
      emergencyReason: '',
    });
    setShowEmergencyModal(true);
  };

  // Submit Emergency Check-In
  const handleSubmitEmergency = async (e) => {
    e.preventDefault();
    if (!selectedPatient) return;
    if (!emergencyFormData.emergencyReason.trim()) {
      alert('Emergency triage reason / acute complaint is mandatory.');
      return;
    }
    setActionLoadingId('emergency');
    setFeedback(null);
    try {
      const res = await receptionService.processEmergencyCheckIn({
        patientId: selectedPatient.id || selectedPatient._id,
        doctorId: emergencyFormData.doctorId,
        department: emergencyFormData.department,
        emergencyReason: emergencyFormData.emergencyReason,
        priority: emergencyFormData.priority,
      });

      const data = res?.data?.data || res?.data || {};
      setShowEmergencyModal(false);
      setActiveTokenSlip(data.slip || null);
      setFeedback({
        type: 'success',
        text: `EMERGENCY Check-In recorded! Priority Token #${data.opdToken} placed at the head of queue.`,
      });

      fetchSummary();
      fetchRecords();
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Failed to process emergency check-in.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Open Controlled Check-Out Modal
  const handleOpenCheckOutModal = async (record) => {
    setActionLoadingId(record.id);
    try {
      const valRes = await receptionService.validateCheckOutEligibility(record.id);
      const valData = valRes?.data?.data || valRes?.data || {};
      setCheckoutModalData({
        record,
        validation: valData,
      });
      setCheckoutNotes('');
      setForceEarlyDeparture(false);
      setForceBypassBilling(false);
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Could not inspect check-out eligibility.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Confirm Check-Out Execution
  const handleConfirmCheckOut = async () => {
    if (!checkoutModalData?.record) return;
    const recordId = checkoutModalData.record.id;
    setActionLoadingId(recordId);
    try {
      await receptionService.processCheckOut(recordId, {
        forceEarlyDeparture,
        forceBypassBilling,
        checkOutNotes: checkoutNotes,
      });

      setCheckoutModalData(null);
      setFeedback({
        type: 'success',
        text: `Patient ${checkoutModalData.record.patient?.name || ''} successfully checked out. OPD Queue released.`,
      });

      fetchSummary();
      fetchRecords();
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Check-out rejected by business rules.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Card filter click helper
  const handleSummaryCardClick = (cardType) => {
    setViewMode('records');
    switch (cardType) {
      case 'expected':
        setVisitStatusFilter('');
        setDateFilterMode('today');
        break;
      case 'checkedIn':
        setVisitStatusFilter('Checked In');
        setDateFilterMode('today');
        break;
      case 'waiting':
        setQueueStatusFilter('Waiting');
        setVisitStatusFilter('');
        break;
      case 'serving':
        setVisitStatusFilter('In-Progress');
        break;
      case 'completed':
        setVisitStatusFilter('Completed');
        break;
      case 'checkedOut':
        setVisitStatusFilter('Checked Out');
        break;
      case 'pendingCheckOut':
        setViewMode('pending-checkout');
        break;
      case 'walkIn':
        setVisitTypeFilter('Walk-In');
        setVisitStatusFilter('');
        break;
      case 'emergency':
        setPriorityFilter('Urgent');
        setVisitStatusFilter('');
        break;
      case 'pendingBilling':
        setVisitStatusFilter('');
        break;
      default:
        break;
    }
  };

  // Copy helper
  const handleCopyId = (text) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(''), 2000);
  };

  // Clear filters
  const handleClearFilters = () => {
    setSearchFilter('');
    setDebouncedSearch('');
    setDateFilterMode('today');
    setCustomDate('');
    setDepartmentFilter('');
    setDoctorFilter('');
    setVisitTypeFilter('');
    setPriorityFilter('');
    setQueueStatusFilter('');
    setVisitStatusFilter('');
    setPage(1);
  };

  // Format wait duration display
  const formatWaitDuration = (minutes) => {
    if (!minutes || minutes <= 0) return 'Just arrived';
    if (minutes < 60) return `${minutes}m ago`;
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hrs}h ${mins}m ago`;
  };

  return (
    <div className="cio-container">
      {/* ─── 1. PAGE HEADER ────────────────────────────────────────── */}
      <div className="cio-page-header">
        <div className="cio-header-info">
          <h1>Front Desk Check-In & Check-Out</h1>
          <p>
            Centralized workstation for patient arrival verification, walk-in consultations, emergency triage, queue tracking, and controlled departures.
          </p>
        </div>

        <div className="cio-header-actions">
          {/* View Mode Switcher */}
          <div className="cio-view-tabs">
            <button
              type="button"
              className={`cio-view-tab-btn ${viewMode === 'records' ? 'active' : ''}`}
              onClick={() => setViewMode('records')}
            >
              <Layers size={14} />
              <span>Active Visits</span>
            </button>
            <button
              type="button"
              className={`cio-view-tab-btn ${viewMode === 'workstation' ? 'active' : ''}`}
              onClick={() => setViewMode('workstation')}
            >
              <LogIn size={14} />
              <span>Check-In Intake</span>
            </button>
            <button
              type="button"
              className={`cio-view-tab-btn ${viewMode === 'pending-checkout' ? 'active' : ''}`}
              onClick={() => setViewMode('pending-checkout')}
            >
              <LogOut size={14} />
              <span>Pending Check-Outs ({summary.pendingCheckOuts})</span>
            </button>
            <button
              type="button"
              className={`cio-view-tab-btn ${viewMode === 'history' ? 'active' : ''}`}
              onClick={() => setViewMode('history')}
            >
              <Clock size={14} />
              <span>Audit History</span>
            </button>
          </div>

          {/* Quick Intake Actions */}
          <button
            type="button"
            onClick={() => handleOpenWalkIn()}
            className="btn btn--secondary btn--sm"
          >
            <Plus size={14} />
            <span>Walk-In Visit</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenEmergency()}
            className="btn btn--danger btn--sm"
            style={{ fontWeight: 800 }}
          >
            <Flame size={14} />
            <span>Emergency Triage</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className={`alert alert--${feedback.type === 'success' ? 'success' : 'danger'}`}>
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ─── 2. DATABASE-DRIVEN 10 KPI SUMMARY CARDS ───────────────── */}
      <div className="cio-summary-grid">
        {/* 1. Expected Today */}
        <div
          className={`cio-summary-card ${dateFilterMode === 'today' && !visitStatusFilter ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('expected')}
          title="Filter all patients expected today"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Expected Today</span>
            <Calendar size={15} color="#0891b2" />
          </div>
          <div className="cio-summary-count">{loadingSummary ? '...' : summary.totalExpectedToday}</div>
          <div className="cio-summary-sub">Scheduled visits</div>
        </div>

        {/* 2. Checked-In */}
        <div
          className={`cio-summary-card ${visitStatusFilter === 'Checked In' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('checkedIn')}
          title="Filter patients currently checked in"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Checked In</span>
            <LogIn size={15} color="#0284c7" />
          </div>
          <div className="cio-summary-count" style={{ color: '#0284c7' }}>
            {loadingSummary ? '...' : summary.checkedInPatients}
          </div>
          <div className="cio-summary-sub">In clinic building</div>
        </div>

        {/* 3. Waiting Patients */}
        <div
          className={`cio-summary-card ${queueStatusFilter === 'Waiting' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('waiting')}
          title="Filter patients waiting in queue"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Waiting in Queue</span>
            <Clock size={15} color="#64748b" />
          </div>
          <div className="cio-summary-count">{loadingSummary ? '...' : summary.waitingPatients}</div>
          <div className="cio-summary-sub">Awaiting call</div>
        </div>

        {/* 4. Currently Being Served */}
        <div
          className={`cio-summary-card ${visitStatusFilter === 'In-Progress' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('serving')}
          title="Filter patients in doctor consultation room"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Being Served</span>
            <Stethoscope size={15} color="#d97706" />
          </div>
          <div className="cio-summary-count" style={{ color: '#d97706' }}>
            {loadingSummary ? '...' : summary.patientsBeingServed}
          </div>
          <div className="cio-summary-sub">With physician</div>
        </div>

        {/* 5. Completed Consultations */}
        <div
          className={`cio-summary-card ${visitStatusFilter === 'Completed' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('completed')}
          title="Filter completed doctor visits"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Completed Visits</span>
            <CheckCircle2 size={15} color="#16a34a" />
          </div>
          <div className="cio-summary-count" style={{ color: '#16a34a' }}>
            {loadingSummary ? '...' : summary.completedVisits}
          </div>
          <div className="cio-summary-sub">Consultation done</div>
        </div>

        {/* 6. Checked Out */}
        <div
          className={`cio-summary-card ${visitStatusFilter === 'Checked Out' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('checkedOut')}
          title="Filter departed patients"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Checked Out</span>
            <LogOut size={15} color="#475569" />
          </div>
          <div className="cio-summary-count">{loadingSummary ? '...' : summary.checkedOutPatients}</div>
          <div className="cio-summary-sub">Departures finalized</div>
        </div>

        {/* 7. Pending Check-Outs */}
        <div
          className={`cio-summary-card ${viewMode === 'pending-checkout' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('pendingCheckOut')}
          title="Filter visits needing departure finalization"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Pending Check-Out</span>
            <AlertTriangle size={15} color="#ea580c" />
          </div>
          <div className="cio-summary-count" style={{ color: '#ea580c' }}>
            {loadingSummary ? '...' : summary.pendingCheckOuts}
          </div>
          <div className="cio-summary-sub">Requires departure</div>
        </div>

        {/* 8. Walk-In Patients */}
        <div
          className={`cio-summary-card ${visitTypeFilter === 'Walk-In' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('walkIn')}
          title="Filter walk-in arrivals"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Walk-In Patients</span>
            <User size={15} color="#8b5cf6" />
          </div>
          <div className="cio-summary-count">{loadingSummary ? '...' : summary.walkInPatients}</div>
          <div className="cio-summary-sub">Direct arrivals</div>
        </div>

        {/* 9. Emergency / Priority */}
        <div
          className={`cio-summary-card ${priorityFilter === 'Urgent' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('emergency')}
          title="Filter emergency and priority cases"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Emergency / Urgent</span>
            <Flame size={15} color="#dc2626" />
          </div>
          <div className="cio-summary-count" style={{ color: '#dc2626' }}>
            {loadingSummary ? '...' : summary.emergencyPatients}
          </div>
          <div className="cio-summary-sub">Priority triage</div>
        </div>

        {/* 10. Pending Billing Coordination */}
        <div
          className={`cio-summary-card ${summary.pendingBilling > 0 ? 'billing-alert' : ''}`}
          onClick={() => handleSummaryCardClick('pendingBilling')}
          title="Filter visits with unsettled balances"
        >
          <div className="cio-summary-top">
            <span className="cio-summary-title">Pending Billing</span>
            <CreditCard size={15} color="#0d9488" />
          </div>
          <div className="cio-summary-count" style={{ color: '#0d9488' }}>
            {loadingSummary ? '...' : summary.pendingBilling}
          </div>
          <div className="cio-summary-sub">Desk collection</div>
        </div>
      </div>

      {/* ─── 3. VIEW MODE: CHECK-IN WORKSTATION / INTAKE ─────────────── */}
      {viewMode === 'workstation' && (
        <div className="cio-workstation-grid">
          {/* Left Column: Search & Patient File */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Patient Search Card */}
            <div className="cio-card">
              <div className="cio-card-header">
                <div>
                  <h3 className="cio-card-title">
                    <Search size={16} color="#0891b2" />
                    <span>Patient Verification & Lookup</span>
                  </h3>
                  <p className="cio-card-subtitle">
                    Search by Patient ID, Full Name, Contact Number, Email, National ID, or Appointment ID
                  </p>
                </div>
              </div>

              <div className="cio-card-body">
                <form onSubmit={handleSearchPatient} className="cio-search-wrap">
                  <Search size={16} className="cio-search-icon" />
                  <input
                    type="text"
                    className="cio-search-input"
                    placeholder="e.g. HMS-P-1154, 9876543210, Eleanor Vance, or APT-E65B..."
                    value={patientSearchInput}
                    onChange={(e) => setPatientSearchInput(e.target.value)}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={searchingPatients || !patientSearchInput.trim()}
                    style={{ height: '40px', minWidth: '95px' }}
                  >
                    {searchingPatients ? <RefreshCw size={14} className="spin-icon" /> : 'Search'}
                  </button>
                </form>

                {/* Dropdown Results for Multiple Matches */}
                {patientSearchResults.length > 0 && (
                  <div className="cio-search-results">
                    <div style={{ padding: '0.4rem 0.8rem', background: '#f8fafc', fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>
                      FOUND {patientSearchResults.length} MATCHING PATIENTS (CLICK TO SELECT)
                    </div>
                    {patientSearchResults.map((pt) => (
                      <div
                        key={pt.id}
                        className="cio-search-result-item"
                        onClick={() => {
                          setSelectedPatient(pt);
                          setPatientSearchResults([]);
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{pt.name}</div>
                          <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                            ID: <strong style={{ color: '#0891b2' }}>{pt.patientId}</strong> • Phone: {pt.phone} • {pt.gender} • {pt.bloodGroup}
                          </div>
                        </div>
                        <button type="button" className="btn btn--outline btn--xs">
                          Select
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Selected Patient Banner & Consultations */}
            {selectedPatient ? (
              <div className="cio-card">
                <div className="cio-card-header">
                  <div>
                    <h3 className="cio-card-title">
                      <UserCheck size={16} color="#0891b2" />
                      <span>Verified Patient Record</span>
                    </h3>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {onSelectPatient && (
                      <button
                        type="button"
                        onClick={() => onSelectPatient(selectedPatient)}
                        className="btn btn--outline btn--xs"
                      >
                        <FileText size={12} />
                        <span>Full Directory File</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPatient(null);
                        setPatientSearchInput('');
                      }}
                      className="btn btn--outline btn--xs"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="cio-card-body">
                  {/* Demographics Card */}
                  <div className="cio-patient-banner">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                      <div className="cio-patient-avatar">{selectedPatient.firstName?.charAt(0) || 'P'}</div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span className="cio-patient-name">{selectedPatient.name}</span>
                          <span className="cio-badge cio-badge--token">{selectedPatient.patientId}</span>
                          {selectedPatient.isIdentityVerified ? (
                            <span className="cio-badge cio-badge--verified" title="Physical identity document verified">
                              <ShieldCheck size={12} />
                              Verified
                            </span>
                          ) : (
                            <span className="cio-badge cio-badge--unverified" title="Document not yet inspected">
                              <ShieldAlert size={12} />
                              Unverified ID
                            </span>
                          )}
                        </div>

                        <div className="cio-patient-meta">
                          <span>Phone: <strong>{selectedPatient.phone || 'N/A'}</strong></span>
                          <span>•</span>
                          <span>Gender: <strong>{selectedPatient.gender || 'N/A'}</strong></span>
                          <span>•</span>
                          <span>Blood: <strong style={{ color: '#dc2626' }}>{selectedPatient.bloodGroup || 'O+'}</strong></span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-end' }}>
                      {/* Active Check-In Warning Banner */}
                      {selectedPatient.hasActiveCheckIn && (
                        <div style={{ background: '#fef3c7', border: '1px solid #fde68a', color: '#b45309', padding: '0.35rem 0.65rem', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700 }}>
                          ⚠️ Active Visit in Progress (Token #{selectedPatient.activeCheckInToken})
                        </div>
                      )}
                      {selectedPatient.activeAdmission && (
                        <div style={{ background: '#fee2e2', border: '1px solid #fecaca', color: '#b91c1c', padding: '0.35rem 0.65rem', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700 }}>
                          🛑 Admitted Inpatient ({selectedPatient.activeAdmission.ward}, {selectedPatient.activeAdmission.bed})
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Previous Visit Info */}
                  {selectedPatient.previousVisit && (
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.65rem 0.9rem', marginBottom: '1.25rem', fontSize: '0.78rem', color: '#475569' }}>
                      <strong>Last Hospital Consultation:</strong> {new Date(selectedPatient.previousVisit.date).toLocaleDateString()} with {selectedPatient.previousVisit.doctorName} ({selectedPatient.previousVisit.department}) • <em>"{selectedPatient.previousVisit.reason}"</em>
                    </div>
                  )}

                  {/* Today's Appointments for this Patient */}
                  <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    Today's Consultations ({selectedPatient.todayAppointments?.length || 0})
                  </h4>

                  {selectedPatient.todayAppointments?.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '1.5rem', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1' }}>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                        No prior appointment booked for this patient today.
                      </p>
                      <div style={{ display: 'flex', justifyContent: 'center', gap: '0.65rem', marginTop: '0.85rem' }}>
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => handleOpenWalkIn(selectedPatient)}
                        >
                          <Plus size={14} />
                          <span>Check In as Walk-In</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger btn--sm"
                          onClick={() => handleOpenEmergency(selectedPatient)}
                        >
                          <Flame size={14} />
                          <span>Emergency Triage</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      {selectedPatient.todayAppointments.map((apt) => {
                        const isCheckedIn = apt.status === 'Checked In' || apt.status === 'In-Progress';
                        const isCompleted = apt.status === 'Completed' || apt.status === 'Checked Out';

                        return (
                          <div key={apt.id} className={`cio-appt-item ${isCheckedIn ? 'checked-in' : isCompleted ? 'completed' : ''}`}>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Stethoscope size={15} color="#0891b2" />
                                <strong style={{ color: '#0f172a' }}>{apt.doctorName}</strong>
                                <span style={{ fontSize: '0.78rem', color: '#0891b2', fontWeight: 600 }}>
                                  ({apt.department})
                                </span>
                              </div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
                                Slot: <strong>{apt.appointmentTime}</strong> • Fee: ${apt.consultationFee} • Reason: {apt.reason}
                              </div>
                              <div style={{ marginTop: '0.35rem' }}>
                                <span className={`cio-badge cio-badge--${apt.status.toLowerCase().replace(/\s+/g, '')}`}>
                                  {apt.status}
                                </span>
                                {apt.opdToken && (
                                  <span className="cio-badge cio-badge--token" style={{ marginLeft: '0.4rem' }}>
                                    Token #{apt.opdToken}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div>
                              {!isCheckedIn && !isCompleted && (
                                <button
                                  type="button"
                                  className="btn btn--primary btn--sm"
                                  onClick={() => handleProcessAppointmentCheckIn(apt.id)}
                                  disabled={actionLoadingId === apt.id}
                                >
                                  <LogIn size={14} />
                                  <span>{actionLoadingId === apt.id ? 'Processing...' : 'Check-In Now'}</span>
                                </button>
                              )}

                              {isCheckedIn && (
                                <button
                                  type="button"
                                  className="btn btn--success btn--sm"
                                  onClick={() => handleOpenCheckOutModal({ id: apt.id, patient: selectedPatient, doctor: { name: apt.doctorName, department: apt.department }, status: apt.status })}
                                >
                                  <LogOut size={14} />
                                  <span>Check-Out</span>
                                </button>
                              )}

                              {isCompleted && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#16a34a', fontWeight: 700, fontSize: '0.8rem' }}>
                                  <CheckCircle2 size={16} />
                                  <span>Departure Completed</span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ padding: '3rem 1.5rem', textAlign: 'center', background: '#ffffff', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
                <Search size={36} color="#94a3b8" style={{ margin: '0 auto 0.75rem' }} />
                <h4 style={{ margin: '0 0 0.35rem', color: '#0f172a' }}>Search Patient to Begin Arrival Intake</h4>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                  Look up patient by ID, mobile number, or name. If no record exists, you can register a new patient.
                </p>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('register-patient')}
                    className="btn btn--outline btn--sm"
                    style={{ marginTop: '1rem' }}
                  >
                    <Plus size={14} />
                    <span>Register New Patient</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Live Generated Token Slip & Desk Quick Guide */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {activeTokenSlip ? (
              <div className="cio-card cio-print-area">
                <div className="cio-card-header" style={{ background: '#0891b2', color: '#ffffff' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Ticket size={16} />
                    <span style={{ fontWeight: 800 }}>OPD CONSULTATION QUEUE SLIP</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTokenSlip(null)}
                    style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer' }}
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="cio-card-body" style={{ textAlign: 'center', padding: '1.5rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Hospital Outpatient Clinic
                  </div>
                  <div className="cio-token-number">#{activeTokenSlip.tokenNumber}</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                    {activeTokenSlip.patientName}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#0891b2', fontWeight: 700, margin: '0.2rem 0' }}>
                    ID: {activeTokenSlip.patientId}
                  </div>
                  <div style={{ fontSize: '0.88rem', color: '#334155', marginTop: '0.65rem' }}>
                    <strong>{activeTokenSlip.doctorName}</strong> • {activeTokenSlip.department}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    Consultation Room: <strong>{activeTokenSlip.room || 'Room 102'}</strong>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.75rem' }}>
                    Issued: {activeTokenSlip.time} • Please take a seat in the waiting hall
                  </div>

                  <div style={{ marginTop: '1.25rem' }}>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="btn btn--primary"
                      style={{ width: '100%', justifyContent: 'center' }}
                    >
                      <Printer size={15} />
                      <span>Print Consultation Slip</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="cio-card" style={{ background: '#f8fafc' }}>
                <div className="cio-card-header">
                  <h3 className="cio-card-title">
                    <Activity size={16} color="#0891b2" />
                    <span>Front Desk Protocol</span>
                  </h3>
                </div>
                <div className="cio-card-body" style={{ fontSize: '0.82rem', color: '#475569', lineHeight: '1.6' }}>
                  <p>
                    <strong>1. Identity Verification:</strong> Always verify physical government ID or patient badge upon arrival.
                  </p>
                  <p>
                    <strong>2. Duplicate Prevention:</strong> The workstation automatically prevents duplicate tokens for patients with ongoing visits.
                  </p>
                  <p>
                    <strong>3. Priority Queue:</strong> Emergency cases receive priority tokens placed at the head of the OPD queue.
                  </p>
                  <p>
                    <strong>4. Controlled Check-Out:</strong> Outpatient check-out requires clinical completion by the doctor. Admitted ward patients cannot be discharged from front desk.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── 4. VIEW MODE: ACTIVE CHECK-IN RECORDS TABLE ─────────────── */}
      {(viewMode === 'records' || viewMode === 'pending-checkout') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {/* Filter Toolbar */}
          <div className="cio-filter-toolbar">
            <div className="cio-filter-row">
              {/* Search */}
              <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Search token, patient name, ID, doctor..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="cio-search-input"
                  style={{ height: '36px', paddingLeft: '32px', fontSize: '0.82rem' }}
                />
              </div>

              {/* Date Filter Pills */}
              <div className="cio-date-pills">
                <button
                  type="button"
                  className={`cio-date-pill ${dateFilterMode === 'today' ? 'active' : ''}`}
                  onClick={() => {
                    setDateFilterMode('today');
                    setPage(1);
                  }}
                >
                  Today
                </button>
                <button
                  type="button"
                  className={`cio-date-pill ${dateFilterMode === 'tomorrow' ? 'active' : ''}`}
                  onClick={() => {
                    setDateFilterMode('tomorrow');
                    setPage(1);
                  }}
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  className={`cio-date-pill ${dateFilterMode === 'all' ? 'active' : ''}`}
                  onClick={() => {
                    setDateFilterMode('all');
                    setPage(1);
                  }}
                >
                  All Dates
                </button>
              </div>

              {/* Department Filter */}
              <select
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value);
                  setPage(1);
                }}
                className="cio-filter-select"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id || d.name} value={d.name}>{d.name}</option>
                ))}
              </select>

              {/* Visit Type Filter */}
              <select
                value={visitTypeFilter}
                onChange={(e) => {
                  setVisitTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="cio-filter-select"
              >
                <option value="">All Visit Types</option>
                <option value="Appointment">Appointment</option>
                <option value="Walk-In">Walk-In</option>
                <option value="Emergency">Emergency</option>
              </select>

              {/* Priority Filter */}
              <select
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value);
                  setPage(1);
                }}
                className="cio-filter-select"
              >
                <option value="">All Priorities</option>
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
              </select>

              {/* Visit Status Filter */}
              {viewMode !== 'pending-checkout' && (
                <select
                  value={visitStatusFilter}
                  onChange={(e) => {
                    setVisitStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="cio-filter-select"
                >
                  <option value="">All Statuses</option>
                  <option value="Checked In">Checked In</option>
                  <option value="In-Progress">Being Served</option>
                  <option value="Completed">Completed</option>
                  <option value="Checked Out">Checked Out</option>
                </select>
              )}

              {/* Clear Filters */}
              {(searchFilter || departmentFilter || doctorFilter || visitTypeFilter || priorityFilter || visitStatusFilter || dateFilterMode !== 'today') && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="btn btn--outline btn--sm"
                  style={{ height: '36px', color: '#dc2626' }}
                >
                  <X size={14} />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          {/* Records Table */}
          <div className="cio-table-card">
            {loadingRecords ? (
              <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
                <RefreshCw size={28} className="spin-icon" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                <p style={{ margin: 0 }}>Fetching live check-in workstation records...</p>
              </div>
            ) : records.length === 0 ? (
              <div style={{ padding: '3.5rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
                <LogIn size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.5 }} />
                <h4 style={{ margin: '0 0 0.35rem', color: '#0f172a' }}>No Check-In Records Found</h4>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>
                  {viewMode === 'pending-checkout'
                    ? 'All completed consultations have been finalized for departure.'
                    : 'No patients match the active workstation filters.'}
                </p>
              </div>
            ) : (
              <div className="cio-table-wrapper">
                <table className="cio-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Patient</th>
                      <th>Physician & Dept</th>
                      <th>Check-In & Duration</th>
                      <th>Visit Type & Priority</th>
                      <th>Queue Status</th>
                      <th>Visit Status</th>
                      <th>Billing</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r.id}>
                        {/* Token */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span className="cio-badge cio-badge--token">{r.tokenNumber}</span>
                            <Copy
                              size={12}
                              style={{ cursor: 'pointer', color: '#94a3b8' }}
                              onClick={() => handleCopyId(r.tokenNumber)}
                              title="Copy Token"
                            />
                          </div>
                          {copiedId === r.tokenNumber && (
                            <span style={{ fontSize: '0.65rem', color: '#16a34a', fontWeight: 700 }}>Copied!</span>
                          )}
                        </td>

                        {/* Patient */}
                        <td>
                          <div
                            style={{
                              fontWeight: 700,
                              color: onSelectPatient ? '#0284c7' : '#0f172a',
                              cursor: onSelectPatient ? 'pointer' : 'default',
                            }}
                            onClick={() => onSelectPatient && onSelectPatient(r.patient)}
                            title={onSelectPatient ? 'Open Patient Profile' : undefined}
                          >
                            {r.patient?.name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            ID: <strong style={{ color: '#0891b2' }}>{r.patient?.patientId}</strong> • {r.patient?.phone}
                          </div>
                        </td>

                        {/* Doctor & Dept */}
                        <td>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{r.doctor?.name}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {r.department} • {r.doctor?.room}
                          </div>
                        </td>

                        {/* Check-In & Duration */}
                        <td>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>
                            {r.checkInTime ? new Date(r.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not arrived'}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#0891b2', fontWeight: 600 }}>
                            {formatWaitDuration(r.waitingDurationMinutes)}
                          </div>
                        </td>

                        {/* Visit Type & Priority */}
                        <td>
                          <div style={{ fontWeight: 600, fontSize: '0.78rem' }}>{r.visitType}</div>
                          <span
                            className={`cio-badge ${
                              r.priority === 'Urgent'
                                ? 'cio-badge--urgent'
                                : r.priority === 'Emergency'
                                ? 'cio-badge--emergency'
                                : 'cio-badge--waiting'
                            }`}
                          >
                            {r.priority}
                          </span>
                        </td>

                        {/* Queue Status */}
                        <td>
                          <span
                            className={`cio-badge ${
                              r.queueStatus === 'Serving'
                                ? 'cio-badge--serving'
                                : r.queueStatus === 'Completed'
                                ? 'cio-badge--completed'
                                : 'cio-badge--waiting'
                            }`}
                          >
                            {r.queueStatus}
                          </span>
                        </td>

                        {/* Visit Status */}
                        <td>
                          <span className={`cio-badge cio-badge--${r.visitStatus.toLowerCase().replace(/\s+/g, '')}`}>
                            {r.visitStatus}
                          </span>
                        </td>

                        {/* Billing Status */}
                        <td>
                          <span
                            className={`cio-badge ${
                              r.billingStatus === 'Paid' ? 'cio-badge--paid' : 'cio-badge--unpaid'
                            }`}
                          >
                            {r.billingStatus === 'Paid' ? 'Paid' : r.outstandingAmount > 0 ? `Unpaid $${r.outstandingAmount.toFixed(2)}` : r.billingStatus}
                          </span>
                        </td>

                        {/* Actions */}
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                            <button
                              type="button"
                              onClick={() => setDetailsModalRecord(r)}
                              className="btn btn--outline btn--xs"
                              title="View Full Details"
                            >
                              <Eye size={12} />
                            </button>

                            {/* Check-Out Button */}
                            {r.visitStatus !== 'Checked Out' && (
                              <button
                                type="button"
                                onClick={() => handleOpenCheckOutModal(r)}
                                className={`btn btn--xs ${r.isCheckOutEligible ? 'btn--success' : 'btn--outline'}`}
                                disabled={actionLoadingId === r.id}
                                title={r.isCheckOutEligible ? 'Finalize Check-Out Departure' : 'Inspect Check-Out Eligibility Blockers'}
                              >
                                <LogOut size={12} />
                                <span>Check-Out</span>
                              </button>
                            )}

                            {/* Billing Coordination Link */}
                            {onNavigateTab && (
                              <button
                                type="button"
                                onClick={() => onNavigateTab('billing-coord')}
                                className="btn btn--outline btn--xs"
                                title="Coordinate Billing"
                              >
                                <CreditCard size={12} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Toolbar */}
            {pagination.pages > 1 && (
              <div style={{ padding: '0.85rem 1.25rem', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', color: '#64748b' }}>
                <div>
                  Showing page <strong>{pagination.page}</strong> of <strong>{pagination.pages}</strong> ({pagination.total} total visits)
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="btn btn--outline btn--xs"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.pages}
                    onClick={() => setPage((p) => p + 1)}
                    className="btn btn--outline btn--xs"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── 5. VIEW MODE: AUDIT HISTORY ─────────────────────────────── */}
      {viewMode === 'history' && (
        <div className="cio-table-card">
          <div className="cio-card-header">
            <h3 className="cio-card-title">
              <Clock size={16} color="#0891b2" />
              <span>Check-In & Check-Out Audit Trail</span>
            </h3>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
              Comprehensive security and operational access logs
            </span>
          </div>

          {loadingHistory ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
              <RefreshCw size={24} className="spin-icon" style={{ margin: '0 auto 0.5rem', color: '#0891b2' }} />
              <p>Fetching historical logs...</p>
            </div>
          ) : historyLogs.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
              No check-in or check-out audit records found.
            </div>
          ) : (
            <div className="cio-table-wrapper">
              <table className="cio-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Staff User</th>
                    <th>Resource / Token</th>
                    <th>Audit Details</th>
                    <th>IP Address</th>
                  </tr>
                </thead>
                <tbody>
                  {historyLogs.map((log) => (
                    <tr key={log._id}>
                      <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td>
                        <span className="cio-badge cio-badge--token">{log.action}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{log.userEmail}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{log.userRole}</div>
                      </td>
                      <td>
                        <strong style={{ color: '#0891b2' }}>{log.details?.tokenNumber || log.resourceId}</strong>
                      </td>
                      <td style={{ fontSize: '0.76rem', color: '#475569' }}>
                        {JSON.stringify(log.details)}
                      </td>
                      <td style={{ fontSize: '0.72rem', color: '#64748b' }}>{log.ipAddress || '127.0.0.1'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── 6. WALK-IN VISIT MODAL ──────────────────────────────────── */}
      {showWalkInModal && (
        <div className="cio-modal-backdrop" onClick={() => setShowWalkInModal(false)}>
          <div className="cio-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cio-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                Walk-In Patient Arrival Check-In
              </h3>
              <button
                type="button"
                onClick={() => setShowWalkInModal(false)}
                className="btn btn--outline btn--xs"
                style={{ borderRadius: '50%', width: '28px', height: '28px', padding: 0 }}
              >
                <X size={14} />
              </button>
            </div>

            <form onSubmit={handleSubmitWalkIn}>
              <div className="cio-modal-body">
                {selectedPatient && (
                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1rem', fontSize: '0.82rem' }}>
                    Patient: <strong>{selectedPatient.name}</strong> ({selectedPatient.patientId}) • Phone: {selectedPatient.phone}
                  </div>
                )}

                <div className="cio-form-group">
                  <label className="cio-form-label">Consulting Department</label>
                  <select
                    className="cio-form-select"
                    value={walkInFormData.department}
                    onChange={(e) => {
                      const dept = e.target.value;
                      const deptDocs = doctors.filter((d) => d.department === dept);
                      setWalkInFormData({
                        ...walkInFormData,
                        department: dept,
                        doctorId: deptDocs[0]?.id || deptDocs[0]?._id || walkInFormData.doctorId,
                      });
                    }}
                    required
                  >
                    {departments.map((d) => (
                      <option key={d.id || d.name} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <div className="cio-form-group">
                  <label className="cio-form-label">Attending Doctor</label>
                  <select
                    className="cio-form-select"
                    value={walkInFormData.doctorId}
                    onChange={(e) => setWalkInFormData({ ...walkInFormData, doctorId: e.target.value })}
                    required
                  >
                    {doctors
                      .filter((d) => !walkInFormData.department || d.department === walkInFormData.department)
                      .map((d) => (
                        <option key={d.id || d._id} value={d.id || d._id}>
                          Dr. {d.firstName} {d.lastName} ({d.department})
                        </option>
                      ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="cio-form-group">
                    <label className="cio-form-label">Priority</label>
                    <select
                      className="cio-form-select"
                      value={walkInFormData.priority}
                      onChange={(e) => setWalkInFormData({ ...walkInFormData, priority: e.target.value })}
                    >
                      <option value="Normal">Normal</option>
                      <option value="Urgent">Urgent</option>
                      <option value="High">High</option>
                    </select>
                  </div>

                  <div className="cio-form-group">
                    <label className="cio-form-label">Consultation Fee ($)</label>
                    <input
                      type="number"
                      className="cio-form-input"
                      value={walkInFormData.consultationFee}
                      onChange={(e) => setWalkInFormData({ ...walkInFormData, consultationFee: e.target.value })}
                    />
                  </div>
                </div>

                <div className="cio-form-group">
                  <label className="cio-form-label">Reason / Chief Complaint</label>
                  <textarea
                    rows={2}
                    className="cio-form-textarea"
                    placeholder="e.g. Headache, sore throat, or follow-up inspection..."
                    value={walkInFormData.reason}
                    onChange={(e) => setWalkInFormData({ ...walkInFormData, reason: e.target.value })}
                  />
                </div>
              </div>

              <div className="cio-modal-footer">
                <button type="button" onClick={() => setShowWalkInModal(false)} className="btn btn--outline">
                  Cancel
                </button>
                <button type="submit" className="btn btn--primary" disabled={actionLoadingId === 'walkin'}>
                  {actionLoadingId === 'walkin' ? 'Generating Token...' : 'Confirm & Check In Walk-In'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 7. EMERGENCY / PRIORITY TRIAGE MODAL ────────────────────── */}
      {showEmergencyModal && (
        <div className="cio-modal-backdrop" onClick={() => setShowEmergencyModal(false)}>
          <div className="cio-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cio-modal-header" style={{ background: '#7f1d1d', color: '#ffffff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Flame size={18} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                  Emergency Patient Arrival Triage
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEmergencyModal(false)}
                style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitEmergency}>
              <div className="cio-modal-body">
                <div style={{ background: '#fee2e2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.75rem', borderRadius: '8px', fontSize: '0.8rem', marginBottom: '1rem', fontWeight: 600 }}>
                  ⚠️ PRIORITY QUEUE NOTICE: Emergency arrivals bypass the standard queue order and are immediately routed to the top of the waiting list for acute assessment.
                </div>

                {selectedPatient && (
                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1rem', fontSize: '0.82rem' }}>
                    Patient: <strong>{selectedPatient.name}</strong> ({selectedPatient.patientId})
                  </div>
                )}

                <div className="cio-form-group">
                  <label className="cio-form-label">Acute Emergency Complaint (Mandatory)</label>
                  <textarea
                    rows={3}
                    className="cio-form-textarea"
                    placeholder="e.g. Acute severe chest pain, breathing difficulty, severe bleeding, or trauma..."
                    value={emergencyFormData.emergencyReason}
                    onChange={(e) => setEmergencyFormData({ ...emergencyFormData, emergencyReason: e.target.value })}
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="cio-form-group">
                    <label className="cio-form-label">Triage Priority</label>
                    <select
                      className="cio-form-select"
                      value={emergencyFormData.priority}
                      onChange={(e) => setEmergencyFormData({ ...emergencyFormData, priority: e.target.value })}
                    >
                      <option value="Urgent">Urgent (Yellow)</option>
                      <option value="High">Emergency / Critical (Red)</option>
                    </select>
                  </div>

                  <div className="cio-form-group">
                    <label className="cio-form-label">On-Duty Emergency Physician</label>
                    <select
                      className="cio-form-select"
                      value={emergencyFormData.doctorId}
                      onChange={(e) => setEmergencyFormData({ ...emergencyFormData, doctorId: e.target.value })}
                    >
                      {doctors.map((d) => (
                        <option key={d.id || d._id} value={d.id || d._id}>
                          Dr. {d.firstName} {d.lastName} ({d.department})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="cio-modal-footer">
                <button type="button" onClick={() => setShowEmergencyModal(false)} className="btn btn--outline">
                  Cancel
                </button>
                <button type="submit" className="btn btn--danger" disabled={actionLoadingId === 'emergency'}>
                  {actionLoadingId === 'emergency' ? 'Issuing Priority...' : 'Issue Priority Emergency Token'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 8. CONTROLLED CHECK-OUT DEPARTURE MODAL ─────────────────── */}
      {checkoutModalData && (
        <div className="cio-modal-backdrop" onClick={() => setCheckoutModalData(null)}>
          <div className="cio-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cio-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                Controlled Patient Check-Out & Departure
              </h3>
              <button
                type="button"
                onClick={() => setCheckoutModalData(null)}
                className="btn btn--outline btn--xs"
                style={{ borderRadius: '50%', width: '28px', height: '28px', padding: 0 }}
              >
                <X size={14} />
              </button>
            </div>

            <div className="cio-modal-body">
              {/* Visit Summary Card */}
              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '1.25rem', fontSize: '0.82rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.65rem' }}>
                  <div>
                    <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>PATIENT</span>
                    <strong>{checkoutModalData.record.patient?.name}</strong> ({checkoutModalData.record.patient?.patientId})
                  </div>
                  <div>
                    <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>PHYSICIAN</span>
                    <strong>{checkoutModalData.record.doctor?.name}</strong> ({checkoutModalData.record.department})
                  </div>
                  <div>
                    <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>CHECK-IN TIME</span>
                    <strong>{checkoutModalData.record.checkInTime ? new Date(checkoutModalData.record.checkInTime).toLocaleTimeString() : 'N/A'}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>DURATION</span>
                    <strong style={{ color: '#0891b2' }}>{formatWaitDuration(checkoutModalData.record.waitingDurationMinutes)}</strong>
                  </div>
                </div>
              </div>

              {/* Guardrail Blockers */}
              {checkoutModalData.validation?.blockers?.length > 0 && (
                <div style={{ background: '#fee2e2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.85rem', marginBottom: '1rem', fontSize: '0.8rem', color: '#991b1b' }}>
                  <div style={{ fontWeight: 800, marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <ShieldAlert size={16} />
                    <span>CHECK-OUT BLOCKED BY BUSINESS RULES:</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                    {checkoutModalData.validation.blockers.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>

                  {/* Early departure override checkbox if consultation not completed */}
                  {checkoutModalData.record.visitStatus !== 'Completed' && (
                    <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px dashed #fca5a5' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 700, color: '#7f1d1d' }}>
                        <input
                          type="checkbox"
                          checked={forceEarlyDeparture}
                          onChange={(e) => setForceEarlyDeparture(e.target.checked)}
                        />
                        <span>Patient leaving clinic early without doctor completion (Acknowledge early departure)</span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Warnings (e.g. Unpaid Bills) */}
              {checkoutModalData.validation?.warnings?.length > 0 && (
                <div style={{ background: '#fef3c7', border: '1px solid #fde68a', borderRadius: '8px', padding: '0.85rem', marginBottom: '1rem', fontSize: '0.8rem', color: '#92400e' }}>
                  <div style={{ fontWeight: 800, marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <AlertTriangle size={16} />
                    <span>PENDING BILLING DETECTED:</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                    {checkoutModalData.validation.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px dashed #fcd34d' }}>
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutModalData(null);
                          onNavigateTab('billing-coord');
                        }}
                        className="btn btn--secondary btn--xs"
                      >
                        <CreditCard size={12} />
                        <span>Open Billing Coordination</span>
                      </button>
                    )}
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={forceBypassBilling}
                        onChange={(e) => setForceBypassBilling(e.target.checked)}
                      />
                      <span>Acknowledge billing deferral</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Check-Out Notes */}
              <div className="cio-form-group">
                <label className="cio-form-label">Departure Notes (Optional)</label>
                <textarea
                  rows={2}
                  className="cio-form-textarea"
                  placeholder="e.g. Consultation complete, prescriptions given, follow-up scheduled in 2 weeks..."
                  value={checkoutNotes}
                  onChange={(e) => setCheckoutNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="cio-modal-footer">
              <button type="button" onClick={() => setCheckoutModalData(null)} className="btn btn--outline">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCheckOut}
                className="btn btn--success"
                disabled={
                  actionLoadingId === checkoutModalData.record.id ||
                  (checkoutModalData.validation?.blockers?.length > 0 && !forceEarlyDeparture) ||
                  (checkoutModalData.validation?.warnings?.length > 0 && !forceBypassBilling)
                }
              >
                {actionLoadingId === checkoutModalData.record.id ? 'Processing...' : 'Confirm & Complete Check-Out'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 9. FULL VISIT DETAILS MODAL ─────────────────────────────── */}
      {detailsModalRecord && (
        <div className="cio-modal-backdrop" onClick={() => setDetailsModalRecord(null)}>
          <div className="cio-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cio-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                Visit & Check-In Details
              </h3>
              <button
                type="button"
                onClick={() => setDetailsModalRecord(null)}
                className="btn btn--outline btn--xs"
                style={{ borderRadius: '50%', width: '28px', height: '28px', padding: 0 }}
              >
                <X size={14} />
              </button>
            </div>

            <div className="cio-modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem', background: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.82rem' }}>
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>PATIENT</span>
                  <strong>{detailsModalRecord.patient?.name}</strong> ({detailsModalRecord.patient?.patientId})
                  <div style={{ color: '#64748b', fontSize: '0.74rem' }}>{detailsModalRecord.patient?.phone}</div>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>ATTENDING PHYSICIAN</span>
                  <strong>{detailsModalRecord.doctor?.name}</strong>
                  <div style={{ color: '#64748b', fontSize: '0.74rem' }}>{detailsModalRecord.department} • {detailsModalRecord.doctor?.room}</div>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>OPD TOKEN</span>
                  <strong style={{ color: '#0891b2', fontSize: '1.1rem' }}>#{detailsModalRecord.tokenNumber}</strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>STATUS</span>
                  <span className={`cio-badge cio-badge--${detailsModalRecord.visitStatus?.toLowerCase().replace(/\s+/g, '')}`}>
                    {detailsModalRecord.visitStatus}
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>CHECK-IN TIME</span>
                  <strong>{detailsModalRecord.checkInTime ? new Date(detailsModalRecord.checkInTime).toLocaleString() : 'Not Arrived'}</strong>
                  {detailsModalRecord.checkedInBy && (
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>By: {detailsModalRecord.checkedInBy}</div>
                  )}
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>CHECK-OUT TIME</span>
                  <strong>{detailsModalRecord.checkOutTime ? new Date(detailsModalRecord.checkOutTime).toLocaleString() : 'Pending Departure'}</strong>
                  {detailsModalRecord.checkedOutBy && (
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>By: {detailsModalRecord.checkedOutBy}</div>
                  )}
                </div>
              </div>

              {detailsModalRecord.emergencyReason && (
                <div style={{ marginTop: '1rem', background: '#fee2e2', border: '1px solid #fecaca', padding: '0.75rem', borderRadius: '8px', fontSize: '0.8rem', color: '#991b1b' }}>
                  <strong>Emergency Triage Reason:</strong> {detailsModalRecord.emergencyReason}
                </div>
              )}

              <div style={{ marginTop: '1rem' }}>
                <h5 style={{ margin: '0 0 0.4rem', fontSize: '0.78rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                  Consultation Purpose / Reason
                </h5>
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '0.65rem 0.85rem', fontSize: '0.85rem', color: '#0f172a' }}>
                  {detailsModalRecord.reason || 'General Outpatient Medical Consultation'}
                </div>
              </div>
            </div>

            <div className="cio-modal-footer">
              <button type="button" onClick={() => setDetailsModalRecord(null)} className="btn btn--outline">
                Close
              </button>
              {detailsModalRecord.visitStatus !== 'Checked Out' && (
                <button
                  type="button"
                  onClick={() => {
                    const rec = detailsModalRecord;
                    setDetailsModalRecord(null);
                    handleOpenCheckOutModal(rec);
                  }}
                  className="btn btn--success"
                >
                  <LogOut size={14} />
                  <span>Proceed to Check-Out</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
