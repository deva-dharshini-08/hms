/**
 * Reception & Front Desk – OPD Registration Module
 * Hospital Management System (HMS)
 *
 * Full Production-Ready Implementation:
 * - 10 Database-driven KPI summary cards with active card filtering
 * - 2 Main View Modes: Registration Records & Register Patient Visit
 * - Comprehensive Patient Search (by Patient ID, Name, Phone, Email, Appointment ID)
 * - Patient Verification & Medical Alerts / Allergies visualization
 * - 3 Registration Types: Appointment-Based, Walk-In, Emergency
 * - Dynamic Department & Doctor Selection with availability check
 * - Unique OPD Visit ID Generation (persisted in MongoDB)
 * - Confirmation Review Dialog before saving & Next Permitted Actions
 * - Immediate Check-In & Queue / Token Integration
 * - Billing Coordination & Invoice Linking
 * - Inpatient Admission initiation from OPD visit
 * - Controlled Cancellation with reason and audit history
 * - Printable OPD Consultation Slip
 */

import { useState, useEffect, useCallback } from 'react';
import {
  ClipboardList,
  Calendar,
  UserPlus,
  AlertTriangle,
  LogIn,
  Clock,
  Stethoscope,
  CheckCircle2,
  CreditCard,
  XCircle,
  Search,
  Plus,
  RefreshCw,
  Printer,
  UserCheck,
  ChevronRight,
  X,
  Eye,
  Bed,
  Ban,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import './OPDRegistrationTab.css';

export default function OPDRegistrationTab({ onNavigateTab }) {
  // ─── 1. View & UI State ──────────────────────────────────────────
  const [activeView, setActiveView] = useState('records'); // 'records' | 'register'
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Master Data
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);

  // 10 Summary KPI Cards
  const [summary, setSummary] = useState({
    totalOpdToday: 0,
    appointmentBased: 0,
    walkIn: 0,
    emergency: 0,
    checkedIn: 0,
    waiting: 0,
    inConsultation: 0,
    completed: 0,
    pendingBilling: 0,
    cancelled: 0,
  });

  // Active KPI Card Filter
  const [activeKpiFilter, setActiveKpiFilter] = useState(null);

  // Records Table State
  const [records, setRecords] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(25);
  const [totalPages, setTotalPages] = useState(1);

  // Table Filters
  const [dateFilter, setDateFilter] = useState('today');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState('');
  const [visitTypeFilter, setVisitTypeFilter] = useState('All');
  const [visitStatusFilter, setVisitStatusFilter] = useState('All');
  const [checkInStatusFilter, setCheckInStatusFilter] = useState('All');
  const [billingStatusFilter, setBillingStatusFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');

  // ─── 2. Registration Form State ──────────────────────────────────
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [patientSearching, setPatientSearching] = useState(false);
  const [searchedPatients, setSearchedPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [identityVerified, setIdentityVerified] = useState(false);

  // Registration Type: 'Appointment' | 'Walk-In' | 'Emergency'
  const [registrationType, setRegistrationType] = useState('Walk-In');
  const [selectedAppointmentId, setSelectedAppointmentId] = useState('');

  // Form Fields
  const [regDepartment, setRegDepartment] = useState('');
  const [regDoctorId, setRegDoctorId] = useState('');
  const [regPriority, setRegPriority] = useState('Normal');
  const [regVisitType, setRegVisitType] = useState('General OPD');
  const [regReason, setRegReason] = useState('');
  const [regEmergencyReason, setRegEmergencyReason] = useState('');
  const [regConsultationFee, setRegConsultationFee] = useState(50);
  const [regAutoCheckIn, setRegAutoCheckIn] = useState(true);
  const [regNotes, setRegNotes] = useState('');

  // Modals & Drawers
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [registeredSuccessData, setRegisteredSuccessData] = useState(null);
  const [detailModal, setDetailModal] = useState({ open: false, record: null, fullDetails: null, loading: false });
  const [cancelModal, setCancelModal] = useState({ open: false, record: null, reason: 'Patient requested cancellation' });
  const [admissionModal, setAdmissionModal] = useState({
    open: false,
    record: null,
    ward: 'Ward 3A - Medical',
    room: 'Room 301',
    bed: 'Bed 301-A',
    diagnosis: '',
    notes: '',
  });
  const [slipModal, setSlipModal] = useState({ open: false, slipData: null });

  // ─── 3. Data Fetchers ────────────────────────────────────────────
  const fetchSummaryAndRecords = useCallback(async () => {
    setLoading(true);
    try {
      const queryParams = {
        date: dateFilter,
        page: currentPage,
        limit: pageSize,
      };
      if (selectedDept && selectedDept !== 'All') queryParams.department = selectedDept;
      if (selectedDoctor && selectedDoctor !== 'All') queryParams.doctor = selectedDoctor;
      if (visitTypeFilter && visitTypeFilter !== 'All') queryParams.visitType = visitTypeFilter;
      if (visitStatusFilter && visitStatusFilter !== 'All') queryParams.visitStatus = visitStatusFilter;
      if (checkInStatusFilter && checkInStatusFilter !== 'All') queryParams.checkInStatus = checkInStatusFilter;
      if (billingStatusFilter && billingStatusFilter !== 'All') queryParams.billingStatus = billingStatusFilter;
      if (searchTerm) queryParams.search = searchTerm.trim();

      const [resSummary, resRecords, resDepts, resDocs] = await Promise.all([
        receptionService.getOpdSummary({ date: dateFilter, department: selectedDept || undefined }),
        receptionService.getOpdRecords(queryParams),
        departments.length === 0 ? receptionService.getDepartments() : Promise.resolve(null),
        doctors.length === 0 ? receptionService.getDoctors() : Promise.resolve(null),
      ]);

      if (resSummary?.data) {
        setSummary(resSummary.data);
      }
      if (resRecords?.data) {
        setRecords(resRecords.data.records || []);
        setTotalRecords(resRecords.data.total || 0);
        if (resRecords.data.pagination) {
          setTotalPages(resRecords.data.pagination.pages || 1);
        }
      }
      if (resDepts?.data) {
        setDepartments(Array.isArray(resDepts.data) ? resDepts.data : []);
      }
      if (resDocs?.data) {
        const docList = resDocs.data.doctors || resDocs.data || [];
        setDoctors(Array.isArray(docList) ? docList : []);
      }
    } catch (err) {
      console.error('Failed to load OPD data:', err);
      setFeedback({ type: 'error', text: err.response?.data?.message || err.message || 'Unable to retrieve OPD data.' });
    } finally {
      setLoading(false);
    }
  }, [dateFilter, currentPage, pageSize, selectedDept, selectedDoctor, visitTypeFilter, visitStatusFilter, checkInStatusFilter, billingStatusFilter, searchTerm, departments.length, doctors.length]);

  useEffect(() => {
    fetchSummaryAndRecords();
  }, [fetchSummaryAndRecords]);

  // Handle Patient Search in Register Form
  const handleSearchPatient = async (e) => {
    if (e) e.preventDefault();
    if (!patientSearchQuery.trim()) return;
    setPatientSearching(true);
    setSearchedPatients([]);
    try {
      const res = await receptionService.searchPatientForOpd({ query: patientSearchQuery.trim() });
      const pts = res.data?.patients || [];
      setSearchedPatients(pts);
      if (pts.length === 1) {
        handleSelectPatient(pts[0]);
      }
    } catch (err) {
      console.error('Error searching patient:', err);
      setFeedback({ type: 'error', text: 'Error searching patient record.' });
    } finally {
      setPatientSearching(false);
    }
  };

  const handleSelectPatient = (patient) => {
    setSelectedPatient(patient);
    setSearchedPatients([]);
    setIdentityVerified(true);

    // If patient has eligible appointments today, auto-switch to Appointment mode
    if (patient.eligibleAppointments && patient.eligibleAppointments.length > 0) {
      setRegistrationType('Appointment');
      const apt = patient.eligibleAppointments[0];
      setSelectedAppointmentId(apt.id);
      setRegDepartment(apt.department || '');
      setRegDoctorId(apt.doctorId || '');
      setRegReason(apt.reason || '');
      setRegPriority(apt.priority || 'Normal');
      setRegConsultationFee(apt.consultationFee || 50);
    } else {
      setRegistrationType('Walk-In');
    }
  };

  // When Registration Type or Appointment changes
  const handleTypeChange = (type) => {
    setRegistrationType(type);
    if (type === 'Emergency') {
      setRegPriority('Emergency');
      setRegVisitType('Emergency');
      setRegReason('Acute emergency outpatient triage');
      setRegEmergencyReason('Immediate medical attention required');
      setRegAutoCheckIn(true);
      // Auto-assign Emergency Medicine if available
      const emergDept = departments.find((d) => d.name.toLowerCase().includes('emergency'));
      if (emergDept) setRegDepartment(emergDept.name);
    } else if (type === 'Appointment') {
      setRegPriority('Normal');
      setRegVisitType('Appointment');
    } else {
      setRegPriority('Normal');
      setRegVisitType('General OPD');
      setRegEmergencyReason('');
    }
  };

  // Submit Registration (opens review confirmation)
  const handleReviewRegistration = (e) => {
    e.preventDefault();
    if (!selectedPatient) {
      alert('Please search and select a verified patient first.');
      return;
    }
    if (registrationType === 'Appointment' && !selectedAppointmentId) {
      alert('Please select an eligible appointment for appointment-based registration.');
      return;
    }
    if (registrationType !== 'Appointment' && !regDepartment) {
      alert('Please select a clinical department.');
      return;
    }
    setConfirmModalOpen(true);
  };

  // Final Commit to Database
  const handleConfirmRegisterSubmit = async () => {
    setActionLoading(true);
    setFeedback(null);
    try {
      const payload = {
        patientId: selectedPatient.id || selectedPatient._id,
        registrationType,
        appointmentId: registrationType === 'Appointment' ? selectedAppointmentId : undefined,
        department: regDepartment,
        doctorId: regDoctorId || undefined,
        priority: regPriority,
        visitType: regVisitType,
        reason: regReason || (registrationType === 'Emergency' ? 'Emergency Outpatient Visit' : 'General OPD Consultation'),
        emergencyReason: registrationType === 'Emergency' ? regEmergencyReason : undefined,
        consultationFee: Number(regConsultationFee) || 0,
        autoCheckIn: regAutoCheckIn,
        notes: regNotes,
      };

      const res = await receptionService.registerOpdVisit(payload);
      const data = res.data;
      setRegisteredSuccessData(data);
      setConfirmModalOpen(false);
      setFeedback({
        type: 'success',
        text: `OPD Visit #${data.opdVisitId} successfully registered for ${data.patientName}!`,
      });

      // Reset form
      setSelectedPatient(null);
      setPatientSearchQuery('');
      setIdentityVerified(false);
      setRegDepartment('');
      setRegDoctorId('');
      setRegReason('');
      setRegEmergencyReason('');
      setRegNotes('');

      fetchSummaryAndRecords();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to complete OPD registration.');
    } finally {
      setActionLoading(false);
    }
  };

  // Quick Check-In from Table
  const handleCheckInRecord = async (recordId) => {
    setActionLoading(true);
    setFeedback(null);
    try {
      const res = await receptionService.checkInOpdVisit(recordId);
      setFeedback({
        type: 'success',
        text: `Checked in successfully: ${res.data?.tokenNumber ? `Token #${res.data.tokenNumber}` : 'Status updated'}.`,
      });
      fetchSummaryAndRecords();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Check-in failed.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Cancellation
  const handleCancelSubmit = async () => {
    if (!cancelModal.record) return;
    setActionLoading(true);
    setFeedback(null);
    try {
      await receptionService.cancelOpdVisit(cancelModal.record.id, { reason: cancelModal.reason });
      setFeedback({
        type: 'success',
        text: `OPD Visit ${cancelModal.record.opdVisitId} cancelled successfully.`,
      });
      setCancelModal({ open: false, record: null, reason: '' });
      fetchSummaryAndRecords();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to cancel OPD visit.');
    } finally {
      setActionLoading(false);
    }
  };

  // Open Details Drawer / Modal
  const handleOpenDetails = async (record) => {
    setDetailModal({ open: true, record, fullDetails: null, loading: true });
    try {
      const res = await receptionService.getOpdRecordById(record.id);
      setDetailModal({ open: true, record, fullDetails: res.data, loading: false });
    } catch (err) {
      console.warn('Could not load extra details:', err);
      setDetailModal({ open: true, record, fullDetails: null, loading: false });
    }
  };

  // Initiate Inpatient Admission
  const handleAdmissionSubmit = async () => {
    if (!admissionModal.record) return;
    setActionLoading(true);
    try {
      const res = await receptionService.initiateOpdAdmission(admissionModal.record.id, {
        ward: admissionModal.ward,
        room: admissionModal.room,
        bed: admissionModal.bed,
        diagnosis: admissionModal.diagnosis || admissionModal.record.reason,
        notes: admissionModal.notes,
      });
      setFeedback({
        type: 'success',
        text: `Inpatient Admission #${res.data?.admissionNumber} initiated for ${admissionModal.record.patientName}!`,
      });
      setAdmissionModal({ open: false, record: null, ward: '', room: '', bed: '', diagnosis: '', notes: '' });
      fetchSummaryAndRecords();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to initiate admission.');
    } finally {
      setActionLoading(false);
    }
  };

  // KPI Card Click Handler
  const handleKpiCardClick = (filterType, filterValue) => {
    if (activeKpiFilter === filterType) {
      setActiveKpiFilter(null);
      setVisitTypeFilter('All');
      setVisitStatusFilter('All');
      setCheckInStatusFilter('All');
      setBillingStatusFilter('All');
    } else {
      setActiveKpiFilter(filterType);
      setActiveView('records');
      if (filterType === 'type') {
        setVisitTypeFilter(filterValue);
        setVisitStatusFilter('All');
        setCheckInStatusFilter('All');
        setBillingStatusFilter('All');
      } else if (filterType === 'status') {
        setVisitStatusFilter(filterValue);
        setVisitTypeFilter('All');
        setCheckInStatusFilter('All');
        setBillingStatusFilter('All');
      } else if (filterType === 'checkin') {
        setCheckInStatusFilter(filterValue);
        setVisitTypeFilter('All');
        setVisitStatusFilter('All');
        setBillingStatusFilter('All');
      } else if (filterType === 'billing') {
        setBillingStatusFilter(filterValue);
        setVisitTypeFilter('All');
        setVisitStatusFilter('All');
        setCheckInStatusFilter('All');
      }
    }
    setCurrentPage(1);
  };

  return (
    <div className="opd-container">
      {/* ─── 1. Page Header ────────────────────────────────────────── */}
      <div className="opd-page-header">
        <div className="opd-header-left">
          <div className="opd-header-badge">
            <ClipboardList size={14} />
            <span>CENTRAL OUTPATIENT REGISTRATION WORKSTATION</span>
          </div>
          <h1>OPD Registration & Outpatient Visits</h1>
          <p>
            Register outpatient encounters for appointment and walk-in patients, dispatch queue tokens, and coordinate billing.
          </p>
        </div>

        <div className="opd-header-actions">
          {/* View Switcher */}
          <div className="opd-view-tabs">
            <button
              type="button"
              className={`opd-view-tab-btn ${activeView === 'records' ? 'active' : ''}`}
              onClick={() => setActiveView('records')}
            >
              <ClipboardList size={14} />
              <span>Registration Records</span>
            </button>
            <button
              type="button"
              className={`opd-view-tab-btn ${activeView === 'register' ? 'active' : ''}`}
              onClick={() => setActiveView('register')}
            >
              <Plus size={14} />
              <span>Register Patient Visit</span>
            </button>
          </div>

          {/* New Patient Registration Navigation */}
          {onNavigateTab && (
            <button
              type="button"
              className="opd-btn opd-btn--secondary"
              onClick={() => onNavigateTab('register-patient')}
              title="Open Patient Identity Registration form"
            >
              <UserPlus size={15} />
              <span>New Patient Identity</span>
            </button>
          )}

          {/* Refresh */}
          </div>
      </div>

      {/* ─── Feedback Banner ───────────────────────────────────────── */}
      {feedback && (
        <div
          className="opd-card"
          style={{
            padding: '0.85rem 1.25rem',
            background: feedback.type === 'error' ? '#fef2f2' : '#f0fdf4',
            border: `1px solid ${feedback.type === 'error' ? '#fca5a5' : '#86efac'}`,
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            color: feedback.type === 'error' ? '#991b1b' : '#166534',
          }}
        >
          {feedback.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span style={{ flex: 1, fontSize: '0.88rem', fontWeight: 600 }}>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ─── 2. 10 KPI Summary Grid ────────────────────────────────── */}
      <div className="opd-kpi-grid">
        {/* 1. Total OPD Registrations Today */}
        <div
          className={`opd-kpi-card opd-kpi-card--blue ${activeKpiFilter === 'total' ? 'active' : ''}`}
          onClick={() => {
            setActiveKpiFilter(null);
            setVisitTypeFilter('All');
            setVisitStatusFilter('All');
            setCheckInStatusFilter('All');
            setBillingStatusFilter('All');
            setCurrentPage(1);
          }}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">Total OPD Today</span>
            <div className="opd-kpi-icon"><ClipboardList size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.totalOpdToday}</div>
          <div className="opd-kpi-sub">Outpatient registry</div>
        </div>

        {/* 2. Appointment-Based Registrations */}
        <div
          className={`opd-kpi-card opd-kpi-card--indigo ${activeKpiFilter === 'type_apt' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('type', 'Appointment')}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">Appointment-Based</span>
            <div className="opd-kpi-icon"><Calendar size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.appointmentBased}</div>
          <div className="opd-kpi-sub">Pre-scheduled visits</div>
        </div>

        {/* 3. Walk-In Registrations */}
        <div
          className={`opd-kpi-card opd-kpi-card--cyan ${activeKpiFilter === 'type_walkin' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('type', 'Walk-In')}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">Walk-In Patients</span>
            <div className="opd-kpi-icon"><UserPlus size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.walkIn}</div>
          <div className="opd-kpi-sub">Direct clinic arrivals</div>
        </div>

        {/* 4. Emergency OPD Registrations */}
        <div
          className={`opd-kpi-card opd-kpi-card--red ${activeKpiFilter === 'type_emerg' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('type', 'Emergency')}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">Emergency OPD</span>
            <div className="opd-kpi-icon"><AlertTriangle size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.emergency}</div>
          <div className="opd-kpi-sub">Fast-track cases</div>
        </div>

        {/* 5. Checked-In Patients */}
        <div
          className={`opd-kpi-card opd-kpi-card--amber ${activeKpiFilter === 'checkin_done' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('checkin', 'Checked In')}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">Checked-In</span>
            <div className="opd-kpi-icon"><LogIn size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.checkedIn}</div>
          <div className="opd-kpi-sub">Arrived in hospital</div>
        </div>

        {/* 6. Waiting Patients */}
        <div
          className={`opd-kpi-card opd-kpi-card--orange ${activeKpiFilter === 'status_wait' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('status', 'Waiting')}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">Waiting in Line</span>
            <div className="opd-kpi-icon"><Clock size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.waiting}</div>
          <div className="opd-kpi-sub">In queue for doctor</div>
        </div>

        {/* 7. In Consultation */}
        <div
          className={`opd-kpi-card opd-kpi-card--purple ${activeKpiFilter === 'status_consult' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('status', 'In Consultation')}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">In Consultation</span>
            <div className="opd-kpi-icon"><Stethoscope size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.inConsultation}</div>
          <div className="opd-kpi-sub">Doctor chamber</div>
        </div>

        {/* 8. Completed OPD Visits */}
        <div
          className={`opd-kpi-card opd-kpi-card--green ${activeKpiFilter === 'status_comp' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('status', 'Completed')}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">Completed</span>
            <div className="opd-kpi-icon"><CheckCircle2 size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.completed}</div>
          <div className="opd-kpi-sub">Consultations done</div>
        </div>

        {/* 9. Pending Billing */}
        <div
          className={`opd-kpi-card opd-kpi-card--rose ${activeKpiFilter === 'billing_pend' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('billing', 'Pending')}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">Pending Billing</span>
            <div className="opd-kpi-icon"><CreditCard size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.pendingBilling}</div>
          <div className="opd-kpi-sub">Unbilled / Unpaid fee</div>
        </div>

        {/* 10. Cancelled OPD Registrations */}
        <div
          className={`opd-kpi-card opd-kpi-card--slate ${activeKpiFilter === 'status_canc' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('status', 'Cancelled')}
        >
          <div className="opd-kpi-card-top">
            <span className="opd-kpi-label">Cancelled</span>
            <div className="opd-kpi-icon"><XCircle size={18} /></div>
          </div>
          <div className="opd-kpi-value">{summary.cancelled}</div>
          <div className="opd-kpi-sub">Revoked registrations</div>
        </div>
      </div>

      {/* ─── 3. Register Patient Visit Workflow View ────────────────── */}
      {activeView === 'register' && (
        <div className="opd-card">
          <div className="opd-card-header">
            <div>
              <h2 className="opd-card-title">
                <UserPlus size={18} style={{ color: '#0891b2' }} />
                <span>Register Outpatient (OPD) Visit</span>
              </h2>
              <p className="opd-card-subtitle">
                Search verified patient, choose visit type, assign clinic and physician, and generate unique OPD Visit ID.
              </p>
            </div>
            <button
              type="button"
              className="opd-btn opd-btn--secondary opd-btn--sm"
              onClick={() => setActiveView('records')}
            >
              <span>Back to Records</span>
            </button>
          </div>

          {/* Success Banner if just registered */}
          {registeredSuccessData && (
            <div
              style={{
                background: '#f0fdf4',
                border: '1px solid #86efac',
                borderRadius: '10px',
                padding: '1.25rem',
                marginBottom: '1.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#166534', fontWeight: 800, fontSize: '1.1rem' }}>
                  <CheckCircle2 size={22} />
                  <span>OPD Visit #{registeredSuccessData.opdVisitId} Created Successfully!</span>
                </div>
                <div style={{ fontSize: '0.85rem', color: '#334155', marginTop: '0.35rem' }}>
                  Patient: <strong>{registeredSuccessData.patientName}</strong> ({registeredSuccessData.patientId}) • Clinic: <strong>{registeredSuccessData.department}</strong>
                  {registeredSuccessData.tokenNumber && (
                    <span> • Token Assigned: <strong style={{ color: '#0891b2' }}>#{registeredSuccessData.tokenNumber}</strong></span>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="opd-btn opd-btn--primary"
                  onClick={() => setSlipModal({ open: true, slipData: registeredSuccessData })}
                >
                  <Printer size={15} />
                  <span>Print OPD Slip</span>
                </button>
                <button
                  type="button"
                  className="opd-btn opd-btn--secondary"
                  onClick={() => setRegisteredSuccessData(null)}
                >
                  <span>Register Another</span>
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleReviewRegistration}>
            {/* Step 1: Patient Search & Verification */}
            <div style={{ marginBottom: '1.5rem' }}>
              <label className="opd-form-label" style={{ marginBottom: '0.4rem', display: 'block' }}>
                1. Search Registered Patient *
              </label>
              <div className="opd-search-bar">
                <div className="opd-search-input-wrap">
                  <Search size={16} style={{ color: '#64748b' }} />
                  <input
                    type="text"
                    placeholder="Search by Patient ID (HMS-P-XXXX), Name, Phone, Email, or Appointment ID..."
                    value={patientSearchQuery}
                    onChange={(e) => setPatientSearchQuery(e.target.value)}
                    className="opd-search-input"
                  />
                  {patientSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setPatientSearchQuery('');
                        setSearchedPatients([]);
                      }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="opd-btn opd-btn--primary"
                  onClick={handleSearchPatient}
                  disabled={patientSearching || !patientSearchQuery.trim()}
                >
                  {patientSearching ? <RefreshCw size={15} className="opd-spin" /> : <Search size={15} />}
                  <span>Search Patient</span>
                </button>
              </div>

              {/* Patient Search Results dropdown */}
              {searchedPatients.length > 0 && (
                <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.5rem', marginBottom: '1rem', background: '#f8fafc' }}>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '0.4rem', fontWeight: 600 }}>
                    Select Patient ({searchedPatients.length} found):
                  </div>
                  {searchedPatients.map((p) => (
                    <div
                      key={p.id || p.patientId}
                      onClick={() => handleSelectPatient(p)}
                      style={{
                        padding: '0.65rem 0.85rem',
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '6px',
                        marginBottom: '0.35rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <strong>{p.name}</strong> ({p.patientId}) • {p.gender} • {p.phone}
                      </div>
                      <ChevronRight size={16} style={{ color: '#0891b2' }} />
                    </div>
                  ))}
                </div>
              )}

              {/* Selected Patient Verification Card */}
              {selectedPatient && (
                <div className="opd-patient-banner">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div className="opd-patient-avatar">
                      {selectedPatient.firstName?.charAt(0) || 'P'}
                    </div>
                    <div className="opd-patient-details">
                      <h3>{selectedPatient.name}</h3>
                      <div className="opd-patient-meta">
                        <span><strong>ID:</strong> {selectedPatient.patientId}</span>
                        <span>•</span>
                        <span><strong>Phone:</strong> {selectedPatient.phone}</span>
                        <span>•</span>
                        <span><strong>Gender:</strong> {selectedPatient.gender}</span>
                        <span>•</span>
                        <span><strong>Blood:</strong> {selectedPatient.bloodGroup}</span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                        {selectedPatient.allergies?.map((a) => (
                          <span key={a} className="opd-alert-tag opd-alert-tag--allergy">
                            Allergy: {a}
                          </span>
                        ))}
                        {selectedPatient.chronicConditions?.map((c) => (
                          <span key={c} className="opd-alert-tag opd-alert-tag--condition">
                            Alert: {c}
                          </span>
                        ))}
                        {selectedPatient.hasActiveVisit && (
                          <span className="opd-alert-tag" style={{ background: '#fef3c7', color: '#b45309' }}>
                            Active Visit: {selectedPatient.activeVisit?.opdVisitId || 'Ongoing'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: identityVerified ? '#16a34a' : '#d97706', fontSize: '0.82rem', fontWeight: 700 }}>
                      <UserCheck size={16} />
                      <span>{identityVerified ? 'Identity Verified' : 'Unverified Patient'}</span>
                    </div>
                    <button
                      type="button"
                      className="opd-btn opd-btn--secondary opd-btn--sm"
                      onClick={() => {
                        setSelectedPatient(null);
                        setIdentityVerified(false);
                      }}
                    >
                      Change Patient
                    </button>
                  </div>
                </div>
              )}

              {/* Not Registered Link */}
              {!selectedPatient && onNavigateTab && (
                <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                  Patient not found in directory?{' '}
                  <button
                    type="button"
                    onClick={() => onNavigateTab('register-patient')}
                    style={{ background: 'none', border: 'none', color: '#0891b2', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  >
                    Open New Patient Identity Registration form
                  </button>
                </div>
              )}
            </div>

            {/* Step 2: Registration Type Selection (3 Options) */}
            <div style={{ marginBottom: '1.5rem' }}>
              <label className="opd-form-label" style={{ marginBottom: '0.5rem', display: 'block' }}>
                2. Select OPD Registration Type *
              </label>
              <div className="opd-type-grid">
                {/* Option 1: Appointment-Based */}
                <div
                  className={`opd-type-card ${registrationType === 'Appointment' ? 'active' : ''}`}
                  onClick={() => handleTypeChange('Appointment')}
                >
                  <Calendar size={22} style={{ color: '#4f46e5', marginTop: '2px' }} />
                  <div>
                    <div className="opd-type-title">Appointment-Based</div>
                    <div className="opd-type-desc">
                      Register against an existing scheduled outpatient appointment for today.
                    </div>
                  </div>
                </div>

                {/* Option 2: Walk-In */}
                <div
                  className={`opd-type-card ${registrationType === 'Walk-In' ? 'active' : ''}`}
                  onClick={() => handleTypeChange('Walk-In')}
                >
                  <UserPlus size={22} style={{ color: '#0891b2', marginTop: '2px' }} />
                  <div>
                    <div className="opd-type-title">Walk-In Patient</div>
                    <div className="opd-type-desc">
                      General walk-in consultation without a prior booked appointment.
                    </div>
                  </div>
                </div>

                {/* Option 3: Emergency */}
                <div
                  className={`opd-type-card emergency ${registrationType === 'Emergency' ? 'active emergency' : ''}`}
                  onClick={() => handleTypeChange('Emergency')}
                >
                  <Zap size={22} style={{ color: '#dc2626', marginTop: '2px' }} />
                  <div>
                    <div className="opd-type-title" style={{ color: '#dc2626' }}>Emergency OPD</div>
                    <div className="opd-type-desc">
                      Fast-track emergency consultation with immediate triage queue priority.
                    </div>
                  </div>
                </div>
              </div>

              {/* If Appointment-Based: Show eligible appointments */}
              {registrationType === 'Appointment' && (
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '0.65rem' }}>
                    Select Patient's Appointment for Today:
                  </div>

                  {selectedPatient?.eligibleAppointments && selectedPatient.eligibleAppointments.length > 0 ? (
                    <div className="opd-apt-list">
                      {selectedPatient.eligibleAppointments.map((apt) => (
                        <div
                          key={apt.id}
                          className={`opd-apt-item ${selectedAppointmentId === apt.id ? 'selected' : ''}`}
                          onClick={() => {
                            setSelectedAppointmentId(apt.id);
                            setRegDepartment(apt.department);
                            setRegDoctorId(apt.doctorId || '');
                            setRegReason(apt.reason || '');
                            setRegPriority(apt.priority || 'Normal');
                            setRegConsultationFee(apt.consultationFee || 50);
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                              #{apt.appointmentId} • {apt.time} • {apt.department}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                              {apt.doctor} • {apt.roomNumber} • Fee: ${apt.consultationFee}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span className="opd-badge opd-badge--waiting">{apt.priority}</span>
                            <input
                              type="radio"
                              name="selectedAppointment"
                              checked={selectedAppointmentId === apt.id}
                              onChange={() => {}}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ color: '#64748b', fontSize: '0.85rem' }}>
                      {selectedPatient
                        ? 'No eligible appointments scheduled today for this patient. Please select "Walk-In Patient" mode instead.'
                        : 'Please search and select a patient to view their scheduled appointments.'}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Step 3: Visit Clinical & Administrative Details */}
            <div style={{ marginBottom: '1.5rem' }}>
              <label className="opd-form-label" style={{ marginBottom: '0.5rem', display: 'block' }}>
                3. Clinical Department & Doctor Assignment *
              </label>

              <div className="opd-form-grid">
                {/* Department */}
                <div className="opd-form-group">
                  <label className="opd-form-label">Clinic Department *</label>
                  <select
                    required
                    value={regDepartment}
                    onChange={(e) => {
                      setRegDepartment(e.target.value);
                      // Clear doctor selection if department changed
                      setRegDoctorId('');
                    }}
                    className="opd-form-select"
                  >
                    <option value="">Select Department</option>
                    {departments.map((d) => (
                      <option key={d._id || d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Consulting Doctor */}
                <div className="opd-form-group">
                  <label className="opd-form-label">Consulting Physician</label>
                  <select
                    value={regDoctorId}
                    onChange={(e) => {
                      setRegDoctorId(e.target.value);
                      const doc = doctors.find((d) => d._id === e.target.value);
                      if (doc?.consultationFee) setRegConsultationFee(doc.consultationFee);
                    }}
                    className="opd-form-select"
                  >
                    <option value="">Next Available Duty Doctor</option>
                    {doctors
                      .filter((d) => !regDepartment || d.department?.toLowerCase() === regDepartment.toLowerCase())
                      .map((d) => (
                        <option key={d._id} value={d._id}>
                          Dr. {d.firstName} {d.lastName} ({d.specialization || d.department} - {d.roomNumber || 'Room 102'})
                        </option>
                      ))}
                  </select>
                </div>

                {/* Priority Level */}
                <div className="opd-form-group">
                  <label className="opd-form-label">Priority Level *</label>
                  <select
                    value={regPriority}
                    onChange={(e) => setRegPriority(e.target.value)}
                    disabled={registrationType === 'Emergency'}
                    className="opd-form-select"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Emergency">Emergency (Immediate Triage)</option>
                  </select>
                </div>

                {/* Consultation Fee */}
                <div className="opd-form-group">
                  <label className="opd-form-label">Consultation Fee ($)</label>
                  <input
                    type="number"
                    min="0"
                    value={regConsultationFee}
                    onChange={(e) => setRegConsultationFee(e.target.value)}
                    className="opd-form-input"
                  />
                </div>
              </div>

              {/* Chief Complaint / Reason */}
              <div className="opd-form-group" style={{ marginBottom: '1rem' }}>
                <label className="opd-form-label">Chief Complaint / Visit Reason *</label>
                <textarea
                  required
                  rows={2}
                  placeholder="Primary reason for outpatient visit..."
                  value={regReason}
                  onChange={(e) => setRegReason(e.target.value)}
                  className="opd-form-textarea"
                />
              </div>

              {/* Emergency Reason if Emergency */}
              {registrationType === 'Emergency' && (
                <div className="opd-form-group" style={{ marginBottom: '1rem' }}>
                  <label className="opd-form-label" style={{ color: '#dc2626' }}>Emergency Clinical Triage Reason *</label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Specific acute symptoms or trauma requiring emergency triage..."
                    value={regEmergencyReason}
                    onChange={(e) => setRegEmergencyReason(e.target.value)}
                    className="opd-form-textarea"
                    style={{ borderColor: '#fca5a5', background: '#fff5f5' }}
                  />
                </div>
              )}

              {/* Check-In immediately checkbox */}
              <label className="opd-checkbox-row">
                <input
                  type="checkbox"
                  checked={regAutoCheckIn}
                  onChange={(e) => setRegAutoCheckIn(e.target.checked)}
                />
                <span>Check-in patient immediately & dispatch queue token into live clinic line</span>
              </label>

              {/* Administrative Notes */}
              <div className="opd-form-group" style={{ marginTop: '1rem' }}>
                <label className="opd-form-label">Front Desk Administrative Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Wheelchair requested, patient accompanied by daughter..."
                  value={regNotes}
                  onChange={(e) => setRegNotes(e.target.value)}
                  className="opd-form-input"
                />
              </div>
            </div>

            {/* Form Footer */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid #e2e8f0', paddingTop: '1.25rem' }}>
              <button
                type="button"
                className="opd-btn opd-btn--secondary"
                onClick={() => setActiveView('records')}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="opd-btn opd-btn--primary"
                disabled={!selectedPatient || actionLoading}
              >
                <span>Review & Confirm Registration</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ─── 4. OPD Registration Records Table View ────────────────── */}
      {activeView === 'records' && (
        <div className="opd-table-card">
          <div className="opd-table-header">
            <div>
              <h2>OPD Registration Directory</h2>
              <p>Showing {records.length} of {totalRecords} outpatient records</p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="opd-btn opd-btn--primary opd-btn--sm"
                onClick={() => setActiveView('register')}
              >
                <Plus size={14} />
                <span>Register Visit</span>
              </button>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="opd-filter-bar">
            {/* Search Box */}
            <div className="opd-search-input-wrap" style={{ minWidth: '240px', flex: 1 }}>
              <Search size={15} style={{ color: '#64748b' }} />
              <input
                type="text"
                placeholder="Search OPD Visit ID, Patient Name, ID, Phone, Token..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="opd-search-input"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Date Filter */}
            <select
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="opd-form-select"
              style={{ width: 'auto', padding: '0.45rem 0.65rem' }}
            >
              <option value="today">Today's Visits</option>
              <option value="tomorrow">Tomorrow</option>
              <option value="yesterday">Yesterday</option>
              <option value="all">All Dates</option>
            </select>

            {/* Department Filter */}
            <select
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setCurrentPage(1);
              }}
              className="opd-form-select"
              style={{ width: 'auto', padding: '0.45rem 0.65rem' }}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d._id || d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>

            {/* Visit Type Filter */}
            <select
              value={visitTypeFilter}
              onChange={(e) => {
                setVisitTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="opd-form-select"
              style={{ width: 'auto', padding: '0.45rem 0.65rem' }}
            >
              <option value="All">All Visit Types</option>
              <option value="Appointment">Appointment</option>
              <option value="Walk-In">Walk-In</option>
              <option value="Emergency">Emergency</option>
            </select>

            {/* Visit Status Filter */}
            <select
              value={visitStatusFilter}
              onChange={(e) => {
                setVisitStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="opd-form-select"
              style={{ width: 'auto', padding: '0.45rem 0.65rem' }}
            >
              <option value="All">All Statuses</option>
              <option value="Registered">Registered</option>
              <option value="Checked In">Checked In</option>
              <option value="Waiting">Waiting</option>
              <option value="In-Progress">In Consultation</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>

            {/* Check-In Status Filter */}
            <select
              value={checkInStatusFilter}
              onChange={(e) => {
                setCheckInStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="opd-form-select"
              style={{ width: 'auto', padding: '0.45rem 0.65rem' }}
            >
              <option value="All">All Check-In</option>
              <option value="Checked In">Checked In</option>
              <option value="Not Arrived">Not Arrived</option>
            </select>

            {/* Billing Status Filter */}
            <select
              value={billingStatusFilter}
              onChange={(e) => {
                setBillingStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="opd-form-select"
              style={{ width: 'auto', padding: '0.45rem 0.65rem' }}
            >
              <option value="All">All Billing</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
              <option value="Unbilled">Unbilled</option>
            </select>

            {/* Clear Filters */}
            {(selectedDept || visitTypeFilter !== 'All' || visitStatusFilter !== 'All' || checkInStatusFilter !== 'All' || billingStatusFilter !== 'All' || searchTerm || activeKpiFilter) && (
              <button
                type="button"
                className="opd-btn opd-btn--secondary opd-btn--sm"
                onClick={() => {
                  setSelectedDept('');
                  setSelectedDoctor('');
                  setVisitTypeFilter('All');
                  setVisitStatusFilter('All');
                  setCheckInStatusFilter('All');
                  setBillingStatusFilter('All');
                  setSearchTerm('');
                  setActiveKpiFilter(null);
                  setCurrentPage(1);
                }}
              >
                Reset
              </button>
            )}
          </div>

          {/* Table Content */}
          {loading ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
              <RefreshCw size={32} className="opd-spin" style={{ margin: '0 auto 1rem', color: '#0891b2' }} />
              <p>Loading outpatient records...</p>
            </div>
          ) : records.length === 0 ? (
            <div style={{ padding: '4rem 2rem', textAlign: 'center', color: '#64748b' }}>
              <ClipboardList size={48} style={{ margin: '0 auto 1rem', color: '#cbd5e1' }} />
              <h3 style={{ margin: '0 0 0.5rem', color: '#0f172a' }}>No OPD registration records found</h3>
              <p style={{ margin: 0, fontSize: '0.88rem' }}>
                No records match the active filters. Click "Register Patient Visit" to create an encounter.
              </p>
            </div>
          ) : (
            <div className="opd-table-wrapper">
              <table className="opd-table">
                <thead>
                  <tr>
                    <th>OPD Visit ID</th>
                    <th>Patient Details</th>
                    <th>Registration Type</th>
                    <th>Department & Doctor</th>
                    <th>Priority</th>
                    <th>Check-In Status</th>
                    <th>Token #</th>
                    <th>Visit Status</th>
                    <th>Billing</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => {
                    const isCheckedIn = r.checkInStatus === 'Checked In' || r.status === 'Checked In';
                    const isCancelled = r.status === 'Cancelled';
                    const isCompleted = r.status === 'Completed' || r.status === 'Checked Out';

                    return (
                      <tr key={r.id}>
                        {/* OPD Visit ID */}
                        <td>
                          <div style={{ fontWeight: 800, color: '#0891b2' }}>{r.opdVisitId}</div>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            {r.registrationDate ? new Date(r.registrationDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today'}
                          </div>
                        </td>

                        {/* Patient Details */}
                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{r.patientName}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', gap: '0.4rem', marginTop: '0.15rem' }}>
                            <span>{r.patientId}</span>
                            <span>•</span>
                            <span>{r.phone}</span>
                            <span>•</span>
                            <span>{r.gender}</span>
                          </div>
                        </td>

                        {/* Registration Type */}
                        <td>
                          <span
                            className={`opd-badge ${
                              r.registrationType === 'Emergency'
                                ? 'opd-badge--emergency'
                                : r.registrationType === 'Appointment'
                                ? 'opd-badge--registered'
                                : 'opd-badge--waiting'
                            }`}
                          >
                            {r.registrationType}
                          </span>
                          {r.appointmentReference && (
                            <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
                              Ref: {r.appointmentReference}
                            </div>
                          )}
                        </td>

                        {/* Department & Doctor */}
                        <td>
                          <div style={{ fontWeight: 600, color: '#334155' }}>{r.department}</div>
                          <div style={{ fontSize: '0.78rem', color: '#0891b2' }}>
                            {r.doctorName} • {r.roomNumber}
                          </div>
                        </td>

                        {/* Priority */}
                        <td>
                          <span
                            className={`opd-badge ${
                              r.priority === 'Emergency'
                                ? 'opd-badge--emergency'
                                : r.priority === 'High' || r.priority === 'Urgent'
                                ? 'opd-badge--waiting'
                                : 'opd-badge--registered'
                            }`}
                          >
                            {r.priority}
                          </span>
                        </td>

                        {/* Check-In Status */}
                        <td>
                          <span
                            className={`opd-badge ${
                              isCheckedIn ? 'opd-badge--completed' : 'opd-badge--registered'
                            }`}
                          >
                            {isCheckedIn ? 'Checked In' : 'Not Arrived'}
                          </span>
                        </td>

                        {/* Token # */}
                        <td>
                          {r.opdToken ? (
                            <span style={{ fontWeight: 800, color: '#0891b2' }}>#{r.opdToken}</span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>Unassigned</span>
                          )}
                        </td>

                        {/* Visit Status */}
                        <td>
                          <span
                            className={`opd-badge ${
                              r.status === 'Completed'
                                ? 'opd-badge--completed'
                                : r.status === 'In-Progress'
                                ? 'opd-badge--consulting'
                                : r.status === 'Waiting'
                                ? 'opd-badge--waiting'
                                : r.status === 'Checked In'
                                ? 'opd-badge--serving'
                                : r.status === 'Cancelled'
                                ? 'opd-badge--cancelled'
                                : 'opd-badge--registered'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>

                        {/* Billing */}
                        <td>
                          <span
                            className={`opd-badge ${
                              r.billingStatus === 'Paid'
                                ? 'opd-badge--paid'
                                : r.billingStatus === 'Pending'
                                ? 'opd-badge--pending'
                                : 'opd-badge--unbilled'
                            }`}
                          >
                            {r.billingStatus} (${r.consultationFee})
                          </span>
                        </td>

                        {/* Actions */}
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                            {/* View Details */}
                            <button
                              type="button"
                              className="opd-btn opd-btn--secondary opd-btn--sm"
                              onClick={() => handleOpenDetails(r)}
                              title="View Visit Details"
                            >
                              <Eye size={13} />
                            </button>

                            {/* Check-In Action (if not checked in and not cancelled) */}
                            {!isCheckedIn && !isCancelled && !isCompleted && (
                              <button
                                type="button"
                                className="opd-btn opd-btn--primary opd-btn--sm"
                                onClick={() => handleCheckInRecord(r.id)}
                                disabled={actionLoading}
                                title="Check In Patient"
                              >
                                <LogIn size={13} />
                                <span>Check-In</span>
                              </button>
                            )}

                            {/* Print Slip (if checked in) */}
                            {isCheckedIn && (
                              <button
                                type="button"
                                className="opd-btn opd-btn--secondary opd-btn--sm"
                                onClick={() => setSlipModal({ open: true, slipData: r })}
                                title="Print Consultation Slip"
                              >
                                <Printer size={13} />
                              </button>
                            )}

                            {/* Initiate Inpatient Admission */}
                            {!isCancelled && !r.admittedToIpd && (
                              <button
                                type="button"
                                className="opd-btn opd-btn--secondary opd-btn--sm"
                                onClick={() => setAdmissionModal({ open: true, record: r, ward: 'Ward 3A - Medical', room: 'Room 301', bed: 'Bed 301-A', diagnosis: r.reason, notes: '' })}
                                title="Initiate Inpatient Admission"
                              >
                                <Bed size={13} />
                              </button>
                            )}

                            {/* Cancel Registration */}
                            {!isCancelled && !isCompleted && (
                              <button
                                type="button"
                                className="opd-btn opd-btn--danger opd-btn--sm"
                                onClick={() => setCancelModal({ open: true, record: r, reason: 'Patient requested cancellation' })}
                                disabled={actionLoading}
                                title="Cancel Registration"
                              >
                                <Ban size={13} />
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
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem 1.25rem', borderTop: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                Page {currentPage} of {totalPages} ({totalRecords} records)
              </span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  className="opd-btn opd-btn--secondary opd-btn--sm"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="opd-btn opd-btn--secondary opd-btn--sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── 5. Review & Confirmation Modal ─────────────────────────── */}
      {confirmModalOpen && selectedPatient && (
        <div className="opd-modal-overlay" onClick={() => setConfirmModalOpen(false)}>
          <div className="opd-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="opd-modal-header">
              <h3>Confirm OPD Registration</h3>
              <button
                type="button"
                className="opd-modal-close"
                onClick={() => setConfirmModalOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="opd-modal-body">
              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a' }}>
                  {selectedPatient.name}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Patient ID: <strong>{selectedPatient.patientId}</strong> • Phone: {selectedPatient.phone}
                </div>
              </div>

              <div className="opd-detail-grid">
                <div className="opd-detail-item">
                  <span className="opd-detail-lbl">Registration Type</span>
                  <span className="opd-detail-val" style={{ color: '#0891b2' }}>{registrationType}</span>
                </div>
                <div className="opd-detail-item">
                  <span className="opd-detail-lbl">Department</span>
                  <span className="opd-detail-val">{regDepartment}</span>
                </div>
                <div className="opd-detail-item">
                  <span className="opd-detail-lbl">Assigned Doctor</span>
                  <span className="opd-detail-val">
                    {doctors.find((d) => d._id === regDoctorId)?.firstName
                      ? `Dr. ${doctors.find((d) => d._id === regDoctorId).firstName} ${doctors.find((d) => d._id === regDoctorId).lastName}`
                      : 'Duty Physician'}
                  </span>
                </div>
                <div className="opd-detail-item">
                  <span className="opd-detail-lbl">Priority Level</span>
                  <span className="opd-detail-val">{regPriority}</span>
                </div>
                <div className="opd-detail-item">
                  <span className="opd-detail-lbl">Consultation Fee</span>
                  <span className="opd-detail-val">${regConsultationFee}</span>
                </div>
                <div className="opd-detail-item">
                  <span className="opd-detail-lbl">Immediate Check-In</span>
                  <span className="opd-detail-val" style={{ color: regAutoCheckIn ? '#16a34a' : '#64748b' }}>
                    {regAutoCheckIn ? 'Yes (Issue Token)' : 'No (Registered Only)'}
                  </span>
                </div>
              </div>

              <div>
                <span className="opd-detail-lbl">Chief Complaint / Reason:</span>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: '#334155' }}>
                  {regReason || 'General OPD visit'}
                </p>
              </div>
            </div>
            <div className="opd-modal-footer">
              <button
                type="button"
                className="opd-btn opd-btn--secondary"
                onClick={() => setConfirmModalOpen(false)}
              >
                Back to Edit
              </button>
              <button
                type="button"
                className="opd-btn opd-btn--primary"
                onClick={handleConfirmRegisterSubmit}
                disabled={actionLoading}
              >
                <CheckCircle2 size={15} />
                <span>Confirm & Generate OPD Visit</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 6. Visit Details Modal / Drawer ─────────────────────────── */}
      {detailModal.open && detailModal.record && (
        <div className="opd-modal-overlay" onClick={() => setDetailModal({ open: false, record: null, fullDetails: null, loading: false })}>
          <div className="opd-drawer-card" onClick={(e) => e.stopPropagation()}>
            <div className="opd-modal-header">
              <div>
                <h3>OPD Visit Details</h3>
                <span style={{ fontSize: '0.8rem', color: '#0891b2', fontWeight: 800 }}>
                  #{detailModal.record.opdVisitId}
                </span>
              </div>
              <button
                type="button"
                className="opd-modal-close"
                onClick={() => setDetailModal({ open: false, record: null, fullDetails: null, loading: false })}
              >
                ×
              </button>
            </div>

            <div className="opd-modal-body">
              {detailModal.loading ? (
                <div style={{ padding: '2rem', textAlign: 'center' }}>
                  <RefreshCw size={24} className="opd-spin" style={{ margin: '0 auto', color: '#0891b2' }} />
                </div>
              ) : (
                <>
                  {/* Patient Summary Box */}
                  <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontWeight: 800, fontSize: '1.1rem', color: '#0f172a' }}>
                      {detailModal.record.patientName}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '0.2rem' }}>
                      Patient ID: <strong>{detailModal.record.patientId}</strong> • Phone: {detailModal.record.phone} • Blood: {detailModal.record.bloodGroup}
                    </div>
                  </div>

                  {/* Visit Metadata Grid */}
                  <div className="opd-detail-grid">
                    <div className="opd-detail-item">
                      <span className="opd-detail-lbl">Registration Type</span>
                      <span className="opd-detail-val">{detailModal.record.registrationType}</span>
                    </div>
                    <div className="opd-detail-item">
                      <span className="opd-detail-lbl">Registration Date</span>
                      <span className="opd-detail-val">
                        {new Date(detailModal.record.registrationDate).toLocaleString()}
                      </span>
                    </div>
                    <div className="opd-detail-item">
                      <span className="opd-detail-lbl">Department</span>
                      <span className="opd-detail-val">{detailModal.record.department}</span>
                    </div>
                    <div className="opd-detail-item">
                      <span className="opd-detail-lbl">Doctor & Room</span>
                      <span className="opd-detail-val">
                        {detailModal.record.doctorName} ({detailModal.record.roomNumber})
                      </span>
                    </div>
                    <div className="opd-detail-item">
                      <span className="opd-detail-lbl">Visit Status</span>
                      <span className="opd-detail-val">{detailModal.record.visitStatus}</span>
                    </div>
                    <div className="opd-detail-item">
                      <span className="opd-detail-lbl">Check-In Status</span>
                      <span className="opd-detail-val">
                        {detailModal.record.checkInStatus} {detailModal.record.opdToken ? `(Token #${detailModal.record.opdToken})` : ''}
                      </span>
                    </div>
                    <div className="opd-detail-item">
                      <span className="opd-detail-lbl">Billing Status</span>
                      <span className="opd-detail-val">
                        {detailModal.record.billingStatus} (${detailModal.record.consultationFee})
                      </span>
                    </div>
                    <div className="opd-detail-item">
                      <span className="opd-detail-lbl">Registered By</span>
                      <span className="opd-detail-val">{detailModal.record.registeredBy}</span>
                    </div>
                  </div>

                  {/* Complaint */}
                  <div>
                    <span className="opd-detail-lbl">Reason for Outpatient Visit:</span>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: '#334155' }}>
                      {detailModal.record.reason || 'General Outpatient Consultation'}
                    </p>
                  </div>

                  {/* Associated Bill info */}
                  {detailModal.fullDetails?.bill && (
                    <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', padding: '0.75rem', borderRadius: '8px' }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f766e' }}>
                        Linked Invoice: {detailModal.fullDetails.bill.invoiceNumber}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#115e59', marginTop: '0.2rem' }}>
                        Total: ${detailModal.fullDetails.bill.totalAmount} • Due: ${detailModal.fullDetails.bill.amountDue} • Status: {detailModal.fullDetails.bill.status}
                      </div>
                    </div>
                  )}

                  {/* Past Visits history */}
                  {detailModal.fullDetails?.pastVisits && detailModal.fullDetails.pastVisits.length > 0 && (
                    <div>
                      <span className="opd-detail-lbl">Previous Outpatient Visits:</span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.4rem' }}>
                        {detailModal.fullDetails.pastVisits.map((pv) => (
                          <div key={pv._id} style={{ fontSize: '0.78rem', color: '#475569', background: '#f8fafc', padding: '0.45rem 0.65rem', borderRadius: '6px' }}>
                            {new Date(pv.appointmentDate).toLocaleDateString()} • {pv.department} • Status: {pv.status} • {pv.reason || 'Visit'}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="opd-modal-footer">
              <button
                type="button"
                className="opd-btn opd-btn--secondary"
                onClick={() => setDetailModal({ open: false, record: null, fullDetails: null, loading: false })}
              >
                Close
              </button>
              {detailModal.record?.opdToken && (
                <button
                  type="button"
                  className="opd-btn opd-btn--primary"
                  onClick={() => {
                    setSlipModal({ open: true, slipData: detailModal.record });
                  }}
                >
                  <Printer size={15} />
                  <span>Print Slip</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── 7. Cancel Registration Modal ───────────────────────────── */}
      {cancelModal.open && cancelModal.record && (
        <div className="opd-modal-overlay" onClick={() => setCancelModal({ open: false, record: null, reason: '' })}>
          <div className="opd-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="opd-modal-header">
              <h3>Cancel OPD Visit #{cancelModal.record.opdVisitId}</h3>
              <button
                type="button"
                className="opd-modal-close"
                onClick={() => setCancelModal({ open: false, record: null, reason: '' })}
              >
                ×
              </button>
            </div>
            <div className="opd-modal-body">
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#475569' }}>
                Are you sure you want to cancel this outpatient visit for <strong>{cancelModal.record.patientName}</strong>? This action updates the status to Cancelled and revokes any issued queue token.
              </p>
              <div className="opd-form-group">
                <label className="opd-form-label">Cancellation Reason *</label>
                <select
                  value={cancelModal.reason}
                  onChange={(e) => setCancelModal({ ...cancelModal, reason: e.target.value })}
                  className="opd-form-select"
                >
                  <option value="Patient requested cancellation">Patient requested cancellation</option>
                  <option value="Patient left hospital before consultation">Patient left hospital before consultation</option>
                  <option value="Registered under wrong clinic / department">Registered under wrong clinic / department</option>
                  <option value="Duplicate registration created in error">Duplicate registration created in error</option>
                  <option value="Other administrative reason">Other administrative reason</option>
                </select>
              </div>
            </div>
            <div className="opd-modal-footer">
              <button
                type="button"
                className="opd-btn opd-btn--secondary"
                onClick={() => setCancelModal({ open: false, record: null, reason: '' })}
              >
                Keep Visit
              </button>
              <button
                type="button"
                className="opd-btn opd-btn--danger"
                onClick={handleCancelSubmit}
                disabled={actionLoading}
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 8. Inpatient Admission Modal ───────────────────────────── */}
      {admissionModal.open && admissionModal.record && (
        <div className="opd-modal-overlay" onClick={() => setAdmissionModal({ ...admissionModal, open: false })}>
          <div className="opd-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="opd-modal-header">
              <h3>Initiate Inpatient Admission</h3>
              <button
                type="button"
                className="opd-modal-close"
                onClick={() => setAdmissionModal({ ...admissionModal, open: false })}
              >
                ×
              </button>
            </div>
            <div className="opd-modal-body">
              <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Patient: </span>
                <strong style={{ color: '#0f172a' }}>{admissionModal.record.patientName}</strong> ({admissionModal.record.patientId})
              </div>

              <div className="opd-form-grid">
                <div className="opd-form-group">
                  <label className="opd-form-label">Assigned Ward *</label>
                  <select
                    value={admissionModal.ward}
                    onChange={(e) => setAdmissionModal({ ...admissionModal, ward: e.target.value })}
                    className="opd-form-select"
                  >
                    <option value="Ward 3A - Medical">Ward 3A - Medical</option>
                    <option value="Ward 2B - Surgical">Ward 2B - Surgical</option>
                    <option value="Ward 1C - Emergency ICU">Ward 1C - Emergency ICU</option>
                    <option value="Ward 4D - Pediatric">Ward 4D - Pediatric</option>
                  </select>
                </div>

                <div className="opd-form-group">
                  <label className="opd-form-label">Room & Bed *</label>
                  <input
                    type="text"
                    value={admissionModal.bed}
                    onChange={(e) => setAdmissionModal({ ...admissionModal, bed: e.target.value })}
                    className="opd-form-input"
                  />
                </div>
              </div>

              <div className="opd-form-group">
                <label className="opd-form-label">Admission Diagnosis / Indication *</label>
                <textarea
                  rows={2}
                  value={admissionModal.diagnosis}
                  onChange={(e) => setAdmissionModal({ ...admissionModal, diagnosis: e.target.value })}
                  placeholder="Primary medical indication for hospitalization..."
                  className="opd-form-textarea"
                />
              </div>
            </div>
            <div className="opd-modal-footer">
              <button
                type="button"
                className="opd-btn opd-btn--secondary"
                onClick={() => setAdmissionModal({ ...admissionModal, open: false })}
              >
                Cancel
              </button>
              <button
                type="button"
                className="opd-btn opd-btn--primary"
                onClick={handleAdmissionSubmit}
                disabled={actionLoading}
              >
                <Bed size={15} />
                <span>Confirm Admission</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 9. Printable OPD Consultation Slip Modal ───────────────── */}
      {slipModal.open && slipModal.slipData && (
        <div className="opd-modal-overlay" onClick={() => setSlipModal({ open: false, slipData: null })}>
          <div className="opd-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px' }}>
            <div className="opd-modal-header">
              <h3>Outpatient Consultation Slip</h3>
              <button
                type="button"
                className="opd-modal-close"
                onClick={() => setSlipModal({ open: false, slipData: null })}
              >
                ×
              </button>
            </div>
            <div className="opd-modal-body">
              <div className="opd-slip">
                <div className="opd-slip-header">
                  <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a' }}>HMS CENTRAL HOSPITAL</div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>OUTPATIENT REGISTRATION SLIP</div>
                </div>

                <div className="opd-slip-visit-id">
                  {slipModal.slipData.opdVisitId}
                </div>

                {slipModal.slipData.tokenNumber && (
                  <div className="opd-slip-token-number">
                    #{slipModal.slipData.tokenNumber}
                  </div>
                )}

                <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>
                  {slipModal.slipData.patientName}
                </div>

                <div className="opd-slip-details">
                  <div><strong>Patient ID:</strong> {slipModal.slipData.patientId}</div>
                  <div><strong>Department:</strong> {slipModal.slipData.department}</div>
                  <div><strong>Doctor:</strong> {slipModal.slipData.doctorName}</div>
                  <div><strong>Room:</strong> {slipModal.slipData.roomNumber || 'Room 102'}</div>
                  <div><strong>Priority:</strong> {slipModal.slipData.priority || 'Normal'}</div>
                  <div><strong>Date / Time:</strong> {new Date().toLocaleDateString()} {new Date().toLocaleTimeString()}</div>
                  <div><strong>Fee:</strong> ${slipModal.slipData.consultationFee || 50}</div>
                </div>

                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                  Please present this slip at the consultation desk when your token is called.
                </div>
                <div style={{ letterSpacing: '4px', fontSize: '1.1rem', fontWeight: 900, marginTop: '0.5rem', color: '#475569' }}>
                  ||| | |||| || ||| |||||
                </div>
              </div>
            </div>
            <div className="opd-modal-footer">
              <button
                type="button"
                className="opd-btn opd-btn--secondary"
                onClick={() => setSlipModal({ open: false, slipData: null })}
              >
                Close
              </button>
              <button
                type="button"
                className="opd-btn opd-btn--primary"
                onClick={() => window.print()}
              >
                <Printer size={15} />
                <span>Print Slip</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
