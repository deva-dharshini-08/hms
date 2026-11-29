/**
 * Reception Inpatient Admission Workstation
 * 
 * Complete production-ready frontend for front-desk inpatient admission initiation:
 * - 11 Database-driven KPI summary cards with active card filtering
 * - Dual view modes: Admissions Directory Table & Visual Ward Bed Matrix
 * - Multi-criteria search and filtering (Date, Branch, Ward, Dept, Doctor, Type, Status)
 * - Three distinct admission workflows: OPD-Based, Emergency-Based, Direct Admission
 * - Patient search with identity verification, allergy/medical alerts, and duplicate active admission guardrails
 * - Attending doctor assignment filtered by department & branch
 * - Real-time bed allocation and pending-bed allocation fallback
 * - Pre-save confirmation review dialog & post-save success banner
 * - Comprehensive admission details drawer (Stay history, Vitals, Nursing notes, eMAR meds, Bills, Discharge)
 * - Patient bed transfer between wards and rooms
 * - Discharge planning & final discharge coordination
 * - Controlled admission cancellation with mandatory reason
 * - Printable inpatient admission slip
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Bed,
  Search,
  RefreshCw,
  Plus,
  AlertCircle,
  CheckCircle2,
  Clock,
  Activity,
  FileText,
  LogOut,
  XCircle,
  ArrowRightLeft,
  Calendar,
  CheckSquare,
  AlertTriangle,
  Printer,
  Eye,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import './AdmissionTab.css';

export default function AdmissionTab({ onNavigateTab, _onSelectPatient }) {
  // ─── 1. View & Mode State ──────────────────────────────────────────
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'matrix'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // ─── 2. Master Data & Summary State ────────────────────────────────
  const [summary, setSummary] = useState({
    totalAdmissionsToday: 0,
    currentlyAdmitted: 0,
    pendingRequests: 0,
    awaitingBedAllocation: 0,
    occupiedBeds: 0,
    availableBeds: 0,
    reservedBeds: 0,
    underObservation: 0,
    awaitingTransfer: 0,
    dischargePlanningPending: 0,
    dischargedToday: 0,
  });

  const [activeKpiFilter, setActiveKpiFilter] = useState('all');
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [bedMatrixData, setBedMatrixData] = useState({ beds: [], wards: [], summary: {} });

  // ─── 3. Filter & Table State ───────────────────────────────────────
  const [filters, setFilters] = useState({
    search: '',
    date: 'all',
    startDate: '',
    endDate: '',
    branch: 'All',
    ward: 'All Wards',
    department: 'All Departments',
    doctor: 'All Doctors',
    admissionType: 'All Types',
    status: 'All Statuses',
    bedAllocationStatus: 'All Allocations',
  });

  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, pages: 1 });
  const [admissionsList, setAdmissionsList] = useState([]);

  // ─── 4. Modals & Drawers ───────────────────────────────────────────
  // New Admission Modal
  const [admissionModalOpen, setAdmissionModalOpen] = useState(false);
  const [admissionSourceTab, setAdmissionSourceTab] = useState('Direct'); // 'Direct' | 'OPD' | 'Emergency'
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [searchingPatient, setSearchingPatient] = useState(false);
  const [patientSearchResults, setPatientSearchResults] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);

  // Form Fields
  const [admissionForm, setAdmissionForm] = useState({
    admissionSource: 'Direct',
    admissionType: 'Routine',
    department: 'General Medicine',
    doctorId: '',
    doctorName: '',
    referringDoctorName: '',
    ward: 'General Medical Ward A',
    room: 'Room 101',
    bedNumber: 'Bed 1',
    bedType: 'Standard',
    admissionReason: '',
    priority: 'Normal',
    opdVisitId: '',
    appointmentId: null,
    emergencyVisitId: '',
    initialDeposit: 0,
    paymentMethod: 'Cash',
    insuranceProvider: '',
    insurancePolicyNumber: '',
    admissionNotes: '',
    pendingBedAllocation: false,
    consentAcknowledged: true,
  });

  // Pre-save Confirmation Dialog
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [submittingAdmission, setSubmittingAdmission] = useState(false);

  // Success Banner & Slip
  const [lastCreatedAdmission, setLastCreatedAdmission] = useState(null);

  // Details Drawer
  const [detailsDrawer, setDetailsDrawer] = useState({ open: false, id: null, data: null, tab: 'overview', loading: false });

  // Bed Transfer Modal
  const [transferModal, setTransferModal] = useState({
    open: false,
    admission: null,
    destWard: 'General Medical Ward A',
    destRoom: 'Room 101',
    destBed: '',
    destBedType: 'Standard',
    reason: 'Clinical condition change / ward transfer',
    submitting: false,
  });

  // Discharge Modal
  const [dischargeModal, setDischargeModal] = useState({
    open: false,
    admission: null,
    clinicalClearance: true,
    billingClearance: false,
    dischargeReason: 'Clinical recovery / treatment completed',
    dischargeDestination: 'Home',
    dischargeSummary: '',
    submitting: false,
  });

  // Cancel Modal
  const [cancelModal, setCancelModal] = useState({
    open: false,
    admission: null,
    reason: '',
    submitting: false,
  });

  // ─── 5. Data Loading Functions ─────────────────────────────────────
  const loadSummaryAndBeds = useCallback(async () => {
    try {
      const [resSummary, resBeds] = await Promise.all([
        receptionService.getAdmissionsSummary({ branch: filters.branch }),
        receptionService.getBedAvailability(),
      ]);

      if (resSummary?.data) setSummary(resSummary.data);
      if (resBeds?.data) setBedMatrixData(resBeds.data);
    } catch (err) {
      console.error('Failed to load admission summary or bed data:', err);
    }
  }, [filters.branch]);

  const loadAdmissionsRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        limit: 10,
        ...filters,
      };
      const res = await receptionService.getAdmissions(params);
      if (res?.data) {
        setAdmissionsList(res.data.records || []);
        setPagination(res.data.pagination || { total: 0, page: 1, limit: 10, pages: 1 });
      }
    } catch (err) {
      console.error('Failed to load admissions records:', err);
      setFeedback({ type: 'error', text: err.message || 'Unable to retrieve admission records.' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filters, page]);

  const loadMasterData = async () => {
    try {
      const [resDepts, resDocs] = await Promise.all([
        receptionService.getDepartments(),
        receptionService.getDoctors(),
      ]);
      if (resDepts?.data) {
        setDepartments(Array.isArray(resDepts.data) ? resDepts.data : []);
      }
      if (resDocs?.data) {
        const docs = resDocs.data?.doctors || resDocs.data || [];
        setDoctors(Array.isArray(docs) ? docs : []);
      }
    } catch (err) {
      console.error('Failed to load master departments/doctors:', err);
    }
  };

  useEffect(() => {
    loadMasterData();
  }, []);

  useEffect(() => {
    loadSummaryAndBeds();
    loadAdmissionsRecords();
  }, [loadSummaryAndBeds, loadAdmissionsRecords]);

  // Handle Refresh
  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadSummaryAndBeds(), loadAdmissionsRecords()]);
  };

  // ─── 6. KPI Card Clicking & Filtering ──────────────────────────────
  const handleKpiCardClick = (kpiKey) => {
    setActiveKpiFilter(kpiKey);
    setPage(1);

    if (kpiKey === 'all') {
      setFilters((prev) => ({ ...prev, status: 'All Statuses', date: 'all', bedAllocationStatus: 'All Allocations' }));
    } else if (kpiKey === 'admittedToday') {
      setFilters((prev) => ({ ...prev, status: 'All Statuses', date: 'today' }));
    } else if (kpiKey === 'currentlyAdmitted') {
      setFilters((prev) => ({ ...prev, status: 'Admitted', date: 'all' }));
    } else if (kpiKey === 'pendingRequests') {
      setFilters((prev) => ({ ...prev, status: 'Pending Bed', date: 'all' }));
    } else if (kpiKey === 'awaitingBed') {
      setFilters((prev) => ({ ...prev, bedAllocationStatus: 'Pending Allocation', status: 'All Statuses' }));
    } else if (kpiKey === 'observation') {
      setFilters((prev) => ({ ...prev, status: 'Under Observation', date: 'all' }));
    } else if (kpiKey === 'transferred') {
      setFilters((prev) => ({ ...prev, status: 'Transferred', date: 'all' }));
    } else if (kpiKey === 'dischargedToday') {
      setFilters((prev) => ({ ...prev, status: 'Discharged', date: 'today' }));
    } else if (kpiKey === 'beds') {
      setViewMode('matrix');
    }
  };

  // ─── 7. Patient Search in Admission Modal ──────────────────────────
  const handleSearchPatient = async (e) => {
    if (e) e.preventDefault();
    if (!patientSearchQuery.trim()) return;

    setSearchingPatient(true);
    try {
      const res = await receptionService.searchPatientForAdmission({ query: patientSearchQuery.trim() });
      const pts = res.data?.patients || [];
      setPatientSearchResults(pts);

      if (pts.length === 1) {
        selectPatientRecord(pts[0]);
      }
    } catch (err) {
      console.error('Patient search error:', err);
      setFeedback({ type: 'error', text: err.message || 'Error searching for patient.' });
    } finally {
      setSearchingPatient(false);
    }
  };

  const selectPatientRecord = (pt) => {
    setSelectedPatient(pt);
    setPatientSearchResults([]);

    // If patient has an active admission, display warning
    if (pt.hasActiveAdmission) {
      setFeedback({
        type: 'error',
        text: `Patient ${pt.name} already has an active inpatient admission (${pt.activeAdmission.admissionId} in ${pt.activeAdmission.ward}, ${pt.activeAdmission.bed}). Duplicate active admission will be blocked unless authorized.`,
      });
    }

    // Pre-fill emergency contact or insurance if available
    setAdmissionForm((prev) => ({
      ...prev,
      department: pt.recentVisits?.[0]?.department || prev.department,
      opdVisitId: pt.recentVisits?.[0]?.opdVisitId || '',
      appointmentId: pt.recentVisits?.[0]?._id || null,
      admissionReason: pt.recentVisits?.[0]?.reason || prev.admissionReason,
    }));
  };

  // ─── 8. Bed Selection Helper ───────────────────────────────────────
  const handleTileBedClick = (ward, bed) => {
    if (bed.status !== 'Available') return;

    setAdmissionForm((prev) => ({
      ...prev,
      ward: ward.name,
      room: bed.room || 'Room 101',
      bedNumber: bed.number,
      bedType: bed.type || 'Standard',
      pendingBedAllocation: false,
    }));
    setAdmissionModalOpen(true);
  };

  // ─── 9. Form Submission & Confirmation ─────────────────────────────
  const handleInitiateSubmit = (e) => {
    e.preventDefault();
    if (!selectedPatient) {
      alert('Please search and select a patient first.');
      return;
    }
    if (selectedPatient.hasActiveAdmission) {
      if (!window.confirm(`Warning: Patient ${selectedPatient.name} already has an active inpatient stay. Do you want to continue?`)) {
        return;
      }
    }
    setConfirmDialogOpen(true);
  };

  const handleFinalConfirmAdmission = async () => {
    setSubmittingAdmission(true);
    try {
      const payload = {
        patientId: selectedPatient.id || selectedPatient._id,
        patientName: selectedPatient.name,
        admissionSource: admissionSourceTab,
        admissionType: admissionForm.admissionType,
        department: admissionForm.department,
        doctorId: admissionForm.doctorId,
        doctorName: admissionForm.doctorName,
        referringDoctorName: admissionForm.referringDoctorName,
        ward: admissionForm.ward,
        room: admissionForm.room,
        bedNumber: admissionForm.bedNumber,
        bedType: admissionForm.bedType,
        admissionReason: admissionForm.admissionReason,
        priority: admissionSourceTab === 'Emergency' ? 'Emergency' : admissionForm.priority,
        opdVisitId: admissionForm.opdVisitId,
        appointmentId: admissionForm.appointmentId,
        emergencyVisitId: admissionForm.emergencyVisitId,
        initialDeposit: Number(admissionForm.initialDeposit) || 0,
        paymentMethod: admissionForm.paymentMethod,
        insurance: {
          hasInsurance: Boolean(admissionForm.insuranceProvider),
          provider: admissionForm.insuranceProvider,
          policyNumber: admissionForm.insurancePolicyNumber,
        },
        emergencyContact: selectedPatient.emergencyContact || {},
        admissionNotes: admissionForm.admissionNotes,
        pendingBedAllocation: admissionForm.pendingBedAllocation,
        consent: { acknowledged: admissionForm.consentAcknowledged },
      };

      const res = await receptionService.createAdmission(payload);
      const newAdm = res.data;

      setLastCreatedAdmission({
        ...newAdm,
        patient: selectedPatient,
      });

      setFeedback({
        type: 'success',
        text: `Inpatient Admission ${newAdm.admissionId || newAdm.id} processed successfully for ${selectedPatient.name}! Bed ${newAdm.bed || 'Pending'} allocated.`,
      });

      setConfirmDialogOpen(false);
      setAdmissionModalOpen(false);
      setSelectedPatient(null);
      setPatientSearchQuery('');

      // Refresh records and KPIs
      loadSummaryAndBeds();
      loadAdmissionsRecords();
    } catch (err) {
      console.error('Admission creation error:', err);
      alert(err.message || 'Failed to process inpatient admission.');
    } finally {
      setSubmittingAdmission(false);
    }
  };

  // ─── 10. Drawer Details Loader ─────────────────────────────────────
  const openAdmissionDetails = async (id) => {
    setDetailsDrawer({ open: true, id, data: null, tab: 'overview', loading: true });
    try {
      const res = await receptionService.getAdmissionById(id);
      if (res?.data) {
        setDetailsDrawer((prev) => ({ ...prev, data: res.data, loading: false }));
      }
    } catch (err) {
      console.error('Failed to load admission details:', err);
      setDetailsDrawer((prev) => ({ ...prev, loading: false }));
      alert('Unable to load full admission overview.');
    }
  };

  // ─── 11. Bed Transfer Workflow ─────────────────────────────────────
  const handleOpenTransferModal = (adm) => {
    setTransferModal({
      open: true,
      admission: adm,
      destWard: adm.ward || 'General Medical Ward A',
      destRoom: adm.room || 'Room 101',
      destBed: '',
      destBedType: 'Standard',
      reason: 'Clinical condition change / step-down transfer',
      submitting: false,
    });
  };

  const handleExecuteBedTransfer = async (e) => {
    e.preventDefault();
    if (!transferModal.destBed) {
      alert('Please select a destination bed number.');
      return;
    }
    setTransferModal((prev) => ({ ...prev, submitting: true }));
    try {
      await receptionService.transferBed(transferModal.admission._id || transferModal.admission.id, {
        ward: transferModal.destWard,
        room: transferModal.destRoom,
        bedNumber: transferModal.destBed,
        bedType: transferModal.destBedType,
        transferReason: transferModal.reason,
      });

      setFeedback({
        type: 'success',
        text: `Patient transferred successfully to ${transferModal.destWard} (${transferModal.destBed})!`,
      });

      setTransferModal({ open: false, admission: null, destWard: '', destRoom: '', destBed: '', destBedType: '', reason: '', submitting: false });
      loadSummaryAndBeds();
      loadAdmissionsRecords();
    } catch (err) {
      alert(err.message || 'Failed to transfer patient.');
      setTransferModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  // ─── 12. Discharge Workflow ────────────────────────────────────────
  const handleOpenDischargeModal = (adm) => {
    setDischargeModal({
      open: true,
      admission: adm,
      clinicalClearance: Boolean(adm.dischargePlanning?.clinicalClearance),
      billingClearance: Boolean(adm.dischargePlanning?.billingClearance || adm.billingStatus === 'Paid'),
      dischargeReason: 'Clinical recovery / treatment completed',
      dischargeDestination: 'Home',
      dischargeSummary: adm.dischargePlanning?.dischargeSummary || '',
      submitting: false,
    });
  };

  const handleExecuteDischarge = async (e) => {
    e.preventDefault();
    setDischargeModal((prev) => ({ ...prev, submitting: true }));
    try {
      await receptionService.dischargePatient(dischargeModal.admission._id || dischargeModal.admission.id, {
        dischargeReason: dischargeModal.dischargeReason,
        dischargeDestination: dischargeModal.dischargeDestination,
        dischargeSummary: dischargeModal.dischargeSummary,
      });

      setFeedback({
        type: 'success',
        text: `Patient ${dischargeModal.admission.patientName} discharged successfully. Bed released for sanitation turnaround.`,
      });

      setDischargeModal({ open: false, admission: null, clinicalClearance: false, billingClearance: false, dischargeReason: '', dischargeDestination: '', dischargeSummary: '', submitting: false });
      loadSummaryAndBeds();
      loadAdmissionsRecords();
    } catch (err) {
      alert(err.message || 'Failed to finalize patient discharge.');
      setDischargeModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  // ─── 13. Cancellation Workflow ─────────────────────────────────────
  const handleOpenCancelModal = (adm) => {
    setCancelModal({
      open: true,
      admission: adm,
      reason: '',
      submitting: false,
    });
  };

  const handleExecuteCancel = async (e) => {
    e.preventDefault();
    if (!cancelModal.reason.trim()) {
      alert('A mandatory cancellation reason is required.');
      return;
    }
    setCancelModal((prev) => ({ ...prev, submitting: true }));
    try {
      await receptionService.cancelAdmission(cancelModal.admission._id || cancelModal.admission.id, {
        reason: cancelModal.reason.trim(),
      });

      setFeedback({
        type: 'success',
        text: `Admission ${cancelModal.admission.admissionId || cancelModal.admission.id} cancelled. Allocated bed released to inventory.`,
      });

      setCancelModal({ open: false, admission: null, reason: '', submitting: false });
      loadSummaryAndBeds();
      loadAdmissionsRecords();
    } catch (err) {
      alert(err.message || 'Failed to cancel admission.');
      setCancelModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  // Helper: Status badge
  const renderStatusBadge = (status) => {
    switch (status) {
      case 'Admitted':
        return <span className="adm-badge adm-badge--admitted"><CheckCircle2 size={11} /> Admitted</span>;
      case 'Pending Bed':
        return <span className="adm-badge adm-badge--pending"><Clock size={11} /> Pending Bed</span>;
      case 'Under Observation':
        return <span className="adm-badge adm-badge--observation"><Activity size={11} /> Observation</span>;
      case 'Discharged':
        return <span className="adm-badge adm-badge--discharged"><LogOut size={11} /> Discharged</span>;
      case 'Transferred':
        return <span className="adm-badge adm-badge--transferred"><ArrowRightLeft size={11} /> Transferred</span>;
      case 'Cancelled':
        return <span className="adm-badge adm-badge--cancelled"><XCircle size={11} /> Cancelled</span>;
      default:
        return <span className="adm-badge">{status}</span>;
    }
  };

  return (
    <div className="adm-container">
      {/* ─── 1. Header ────────────────────────────────────────────── */}
      <div className="adm-page-header">
        <div className="adm-header-left">
          <div className="adm-header-badge">
            <Bed size={13} />
            <span>INPATIENT ADMISSIONS & BED ALLOCATION</span>
          </div>
          <h1>Inpatient Admission Desk</h1>
          <p>
            Initiate inpatient admissions from OPD, Emergency, or Direct intake, allocate ward beds, coordinate attending physicians, and track patient stay lifecycle.
          </p>
        </div>

        <div className="adm-header-actions">
          <button
            type="button"
            className="adm-btn adm-btn--primary"
            onClick={() => {
              setAdmissionSourceTab('Direct');
              setAdmissionModalOpen(true);
            }}
          >
            <Plus size={16} />
            <span>New Inpatient Admission</span>
          </button>
        </div>
      </div>

      {/* ─── Feedback Banner ──────────────────────────────────────── */}
      {feedback && (
        <div
          style={{
            padding: '0.85rem 1.25rem',
            borderRadius: '8px',
            backgroundColor: feedback.type === 'error' ? '#fef2f2' : '#f0fdf4',
            border: `1px solid ${feedback.type === 'error' ? '#fca5a5' : '#86efac'}`,
            color: feedback.type === 'error' ? '#991b1b' : '#166534',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            fontSize: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem', color: 'inherit' }}
          >
            ×
          </button>
        </div>
      )}

      {/* ─── Post-Save Success Banner & Print Slip Trigger ────────── */}
      {lastCreatedAdmission && (
        <div
          style={{
            background: 'linear-gradient(135deg, #ecfeff 0%, #f0fdf4 100%)',
            border: '1px solid #0891b2',
            borderRadius: '10px',
            padding: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0891b2', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Admission Confirmed & Active
              </span>
              <span className="adm-badge adm-badge--admitted">
                {lastCreatedAdmission.admissionId || lastCreatedAdmission.id}
              </span>
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
              {lastCreatedAdmission.patientName} — {lastCreatedAdmission.ward} ({lastCreatedAdmission.bed || 'Awaiting Bed'})
            </div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
              Attending: <strong>{lastCreatedAdmission.doctorName}</strong> • Department: <strong>{lastCreatedAdmission.department}</strong>
              {lastCreatedAdmission.initialDeposit > 0 && ` • Initial Deposit: ₹${lastCreatedAdmission.initialDeposit}`}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="adm-btn adm-btn--secondary"
              onClick={() => window.print()}
            >
              <Printer size={15} />
              <span>Print Admission Slip</span>
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              onClick={() => openAdmissionDetails(lastCreatedAdmission.id || lastCreatedAdmission._id)}
            >
              <Eye size={15} />
              <span>View Inpatient Stay</span>
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--secondary"
              onClick={() => setLastCreatedAdmission(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* ─── 2. 11 Real Database-Driven Summary Cards ─────────────── */}
      <div className="adm-kpi-grid">
        <div
          className={`adm-kpi-card ${activeKpiFilter === 'admittedToday' ? 'adm-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('admittedToday')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Admitted Today</span>
            <div className="adm-kpi-card__icon" style={{ background: '#ecfeff', color: '#0891b2' }}>
              <Plus size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value">{summary.totalAdmissionsToday}</div>
          <div className="adm-kpi-card__sub">Today's inpatient intake</div>
        </div>

        <div
          className={`adm-kpi-card ${activeKpiFilter === 'currentlyAdmitted' ? 'adm-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('currentlyAdmitted')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Currently Admitted</span>
            <div className="adm-kpi-card__icon" style={{ background: '#dcfce7', color: '#16a34a' }}>
              <Bed size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value" style={{ color: '#16a34a' }}>{summary.currentlyAdmitted}</div>
          <div className="adm-kpi-card__sub">Active inpatient stays</div>
        </div>

        <div
          className={`adm-kpi-card ${activeKpiFilter === 'pendingRequests' ? 'adm-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('pendingRequests')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Pending Intake</span>
            <div className="adm-kpi-card__icon" style={{ background: '#fef9c3', color: '#ca8a04' }}>
              <Clock size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value" style={{ color: '#ca8a04' }}>{summary.pendingRequests}</div>
          <div className="adm-kpi-card__sub">Awaiting confirmation</div>
        </div>

        <div
          className={`adm-kpi-card ${activeKpiFilter === 'awaitingBed' ? 'adm-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('awaitingBed')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Awaiting Bed</span>
            <div className="adm-kpi-card__icon" style={{ background: '#ffedd5', color: '#ea580c' }}>
              <AlertTriangle size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value" style={{ color: '#ea580c' }}>{summary.awaitingBedAllocation}</div>
          <div className="adm-kpi-card__sub">Pending allocation</div>
        </div>

        <div
          className="adm-kpi-card"
          onClick={() => handleKpiCardClick('beds')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Occupied Beds</span>
            <div className="adm-kpi-card__icon" style={{ background: '#fee2e2', color: '#dc2626' }}>
              <Bed size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value" style={{ color: '#dc2626' }}>{summary.occupiedBeds}</div>
          <div className="adm-kpi-card__sub">Allocated inpatient beds</div>
        </div>

        <div
          className="adm-kpi-card"
          onClick={() => handleKpiCardClick('beds')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Available Beds</span>
            <div className="adm-kpi-card__icon" style={{ background: '#f0fdf4', color: '#16a34a' }}>
              <Bed size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value" style={{ color: '#16a34a' }}>{summary.availableBeds}</div>
          <div className="adm-kpi-card__sub">Free for immediate intake</div>
        </div>

        <div
          className="adm-kpi-card"
          onClick={() => handleKpiCardClick('beds')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Reserved Beds</span>
            <div className="adm-kpi-card__icon" style={{ background: '#fffbeb', color: '#d97706' }}>
              <Clock size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value" style={{ color: '#d97706' }}>{summary.reservedBeds}</div>
          <div className="adm-kpi-card__sub">Scheduled intake hold</div>
        </div>

        <div
          className={`adm-kpi-card ${activeKpiFilter === 'observation' ? 'adm-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('observation')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Under Observation</span>
            <div className="adm-kpi-card__icon" style={{ background: '#e0e7ff', color: '#4f46e5' }}>
              <Activity size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value" style={{ color: '#4f46e5' }}>{summary.underObservation}</div>
          <div className="adm-kpi-card__sub">Clinical monitoring</div>
        </div>

        <div
          className={`adm-kpi-card ${activeKpiFilter === 'transferred' ? 'adm-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('transferred')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Transferred</span>
            <div className="adm-kpi-card__icon" style={{ background: '#fae8ff', color: '#a21caf' }}>
              <ArrowRightLeft size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value" style={{ color: '#a21caf' }}>{summary.awaitingTransfer}</div>
          <div className="adm-kpi-card__sub">Ward transfers logged</div>
        </div>

        <div
          className={`adm-kpi-card ${activeKpiFilter === 'dischargePlanning' ? 'adm-kpi-card--active' : ''}`}
          onClick={() => {
            setActiveKpiFilter('dischargePlanning');
            setFilters((prev) => ({ ...prev, status: 'Admitted' }));
          }}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Discharge Planning</span>
            <div className="adm-kpi-card__icon" style={{ background: '#ecfdf5', color: '#059669' }}>
              <CheckSquare size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value" style={{ color: '#059669' }}>{summary.dischargePlanningPending}</div>
          <div className="adm-kpi-card__sub">Clearances in progress</div>
        </div>

        <div
          className={`adm-kpi-card ${activeKpiFilter === 'dischargedToday' ? 'adm-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('dischargedToday')}
        >
          <div className="adm-kpi-card__header">
            <span className="adm-kpi-card__title">Discharged Today</span>
            <div className="adm-kpi-card__icon" style={{ background: '#f1f5f9', color: '#475569' }}>
              <LogOut size={16} />
            </div>
          </div>
          <div className="adm-kpi-card__value">{summary.dischargedToday}</div>
          <div className="adm-kpi-card__sub">Today's completed stays</div>
        </div>
      </div>

      {/* ─── 3. View Switcher & Toolbar ───────────────────────────── */}
      <div className="adm-toolbar">
        <div className="adm-toolbar__top">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div className="adm-view-switcher">
              <button
                type="button"
                className={`adm-view-btn ${viewMode === 'table' ? 'adm-view-btn--active' : ''}`}
                onClick={() => setViewMode('table')}
              >
                <FileText size={14} />
                <span>Admissions Directory ({pagination.total})</span>
              </button>
              <button
                type="button"
                className={`adm-view-btn ${viewMode === 'matrix' ? 'adm-view-btn--active' : ''}`}
                onClick={() => setViewMode('matrix')}
              >
                <Bed size={14} />
                <span>Ward Bed Matrix ({summary.occupiedBeds + summary.availableBeds} Beds)</span>
              </button>
            </div>

            {activeKpiFilter !== 'all' && (
              <button
                type="button"
                className="adm-btn adm-btn--secondary adm-btn--sm"
                onClick={() => handleKpiCardClick('all')}
              >
                Clear Card Filter ({activeKpiFilter})
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '320px' }}>
            <div style={{ position: 'relative', width: '100%' }}>
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search ID, Name, Phone, Bed..."
                value={filters.search}
                onChange={(e) => {
                  setFilters({ ...filters, search: e.target.value });
                  setPage(1);
                }}
                className="adm-input"
                style={{ paddingLeft: '2rem' }}
              />
            </div>
          </div>
        </div>

        {/* Filters Grid */}
        <div className="adm-filters-grid">
          <select
            value={filters.date}
            onChange={(e) => {
              setFilters({ ...filters, date: e.target.value });
              setPage(1);
            }}
            className="adm-select"
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="this_week">This Week</option>
            <option value="this_month">This Month</option>
          </select>

          <select
            value={filters.ward}
            onChange={(e) => {
              setFilters({ ...filters, ward: e.target.value });
              setPage(1);
            }}
            className="adm-select"
          >
            <option value="All Wards">All Wards</option>
            <option value="General Medical Ward A">General Medical Ward A</option>
            <option value="Surgical Care Ward B">Surgical Care Ward B</option>
            <option value="ICU & Critical Care">ICU & Critical Care</option>
            <option value="Maternity & Pediatric Wing">Maternity & Pediatric Wing</option>
          </select>

          <select
            value={filters.department}
            onChange={(e) => {
              setFilters({ ...filters, department: e.target.value });
              setPage(1);
            }}
            className="adm-select"
          >
            <option value="All Departments">All Departments</option>
            {departments.map((d) => (
              <option key={d._id || d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={filters.doctor}
            onChange={(e) => {
              setFilters({ ...filters, doctor: e.target.value });
              setPage(1);
            }}
            className="adm-select"
          >
            <option value="All Doctors">All Doctors</option>
            {doctors.map((doc) => (
              <option key={doc._id} value={doc._id}>
                Dr. {doc.firstName} {doc.lastName}
              </option>
            ))}
          </select>

          <select
            value={filters.admissionType}
            onChange={(e) => {
              setFilters({ ...filters, admissionType: e.target.value });
              setPage(1);
            }}
            className="adm-select"
          >
            <option value="All Types">All Types</option>
            <option value="Routine">Routine</option>
            <option value="Emergency">Emergency</option>
            <option value="Direct">Direct</option>
            <option value="OPD">OPD</option>
            <option value="Elective">Elective</option>
            <option value="Urgent">Urgent</option>
          </select>

          <select
            value={filters.status}
            onChange={(e) => {
              setFilters({ ...filters, status: e.target.value });
              setPage(1);
            }}
            className="adm-select"
          >
            <option value="All Statuses">All Statuses</option>
            <option value="Admitted">Admitted</option>
            <option value="Pending Bed">Pending Bed</option>
            <option value="Under Observation">Under Observation</option>
            <option value="Discharged">Discharged</option>
            <option value="Transferred">Transferred</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            value={filters.bedAllocationStatus}
            onChange={(e) => {
              setFilters({ ...filters, bedAllocationStatus: e.target.value });
              setPage(1);
            }}
            className="adm-select"
          >
            <option value="All Allocations">All Allocations</option>
            <option value="Allocated">Allocated</option>
            <option value="Pending Allocation">Pending Allocation</option>
          </select>
        </div>
      </div>

      {/* ─── 4. View Mode: Admissions Table ───────────────────────── */}
      {viewMode === 'table' ? (
        <div className="adm-table-card">
          <div className="adm-table-wrapper">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Admission ID / Time</th>
                  <th>Patient Details</th>
                  <th>Source & Type</th>
                  <th>Dept & Attending Doctor</th>
                  <th>Ward / Room / Bed</th>
                  <th>Status</th>
                  <th>Bed Allocation</th>
                  <th>Billing</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '3rem' }}>
                      <RefreshCw size={24} className="adm-spin" style={{ margin: '0 auto 0.5rem', color: '#0891b2' }} />
                      <div style={{ color: '#64748b', fontSize: '0.85rem' }}>Loading inpatient admission records...</div>
                    </td>
                  </tr>
                ) : admissionsList.length === 0 ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '3rem' }}>
                      <Bed size={32} style={{ margin: '0 auto 0.5rem', color: '#cbd5e1' }} />
                      <div style={{ fontWeight: 700, color: '#334155' }}>No Inpatient Admissions Found</div>
                      <div style={{ color: '#64748b', fontSize: '0.82rem', marginTop: '0.25rem' }}>
                        No records match the current filters. Adjust your search or initiate a new admission.
                      </div>
                    </td>
                  </tr>
                ) : (
                  admissionsList.map((adm) => {
                    const isAdmitted = adm.status === 'Admitted';
                    const isPending = adm.status === 'Pending Bed';

                    return (
                      <tr key={adm._id || adm.id}>
                        <td>
                          <div style={{ fontWeight: 800, color: '#0891b2' }}>
                            {adm.admissionId || adm.admissionNumber || adm.id}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.15rem' }}>
                            <Calendar size={11} />
                            <span>{new Date(adm.admissionDate).toLocaleDateString()}</span>
                            <span>{new Date(adm.admissionDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </td>

                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>
                            {adm.patientName}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                            {adm.patientId} • {adm.age || 40}y/{adm.gender || 'F'}
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <span className={`adm-badge ${adm.admissionType === 'Emergency' ? 'adm-badge--emergency' : 'adm-badge--routine'}`}>
                              {adm.admissionType || 'Routine'}
                            </span>
                            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                              Source: {adm.admissionSource || 'Direct'}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div style={{ fontWeight: 600, color: '#334155' }}>
                            {adm.doctorName || 'Attending Physician'}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {adm.department || 'General Medicine'}
                          </div>
                        </td>

                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>
                            {adm.ward}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: '#0891b2' }}>
                            {adm.room} — <strong>{adm.bed}</strong>
                          </div>
                        </td>

                        <td>{renderStatusBadge(adm.status)}</td>

                        <td>
                          <span className={`adm-badge ${adm.bedAllocationStatus === 'Allocated' ? 'adm-badge--admitted' : 'adm-badge--pending'}`}>
                            {adm.bedAllocationStatus || 'Allocated'}
                          </span>
                        </td>

                        <td>
                          <div style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                            {adm.initialDeposit > 0 ? `₹${adm.initialDeposit}` : 'No Deposit'}
                          </div>
                          <span className={`adm-badge ${adm.billingStatus === 'Paid' ? 'adm-badge--paid' : 'adm-badge--unpaid'}`}>
                            {adm.billingStatus || 'Pending'}
                          </span>
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                            <button
                              type="button"
                              className="adm-btn adm-btn--secondary adm-btn--sm"
                              title="View Inpatient Stay Details"
                              onClick={() => openAdmissionDetails(adm._id || adm.id)}
                            >
                              <Eye size={13} />
                              <span>Details</span>
                            </button>

                            {isAdmitted && (
                              <>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn--secondary adm-btn--sm"
                                  title="Transfer Bed"
                                  onClick={() => handleOpenTransferModal(adm)}
                                >
                                  <ArrowRightLeft size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn--secondary adm-btn--sm"
                                  title="Discharge Patient"
                                  onClick={() => handleOpenDischargeModal(adm)}
                                >
                                  <LogOut size={13} />
                                </button>
                              </>
                            )}

                            {(isAdmitted || isPending) && (
                              <button
                                type="button"
                                className="adm-btn adm-btn--danger adm-btn--sm"
                                title="Cancel Admission"
                                onClick={() => handleOpenCancelModal(adm)}
                              >
                                <XCircle size={13} />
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

          {/* Pagination */}
          <div
            style={{
              padding: '0.75rem 1.25rem',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.82rem',
              color: '#64748b',
            }}
          >
            <div>
              Showing {admissionsList.length} of {pagination.total} admission records (Page {pagination.page} of {pagination.pages})
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="adm-btn adm-btn--secondary adm-btn--sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--secondary adm-btn--sm"
                disabled={page >= pagination.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ─── 5. View Mode: Ward Bed Matrix ──────────────────────── */
        <div className="adm-ward-matrix">
          {bedMatrixData.wards.map((ward) => (
            <div key={ward.name} className="adm-ward-card">
              <div className="adm-ward-card__header">
                <div>
                  <h3 className="adm-ward-card__title">{ward.name}</h3>
                  <div className="adm-ward-card__meta">
                    Category: <strong>{ward.type}</strong> • Floor: <strong>{ward.floor}</strong> • Total Capacity: <strong>{ward.total} Beds</strong>
                  </div>
                </div>

                <div className="adm-ward-card__stats">
                  <span className="adm-badge adm-badge--admitted">{ward.available} Free</span>
                  <span className="adm-badge adm-badge--emergency">{ward.occupied} Occupied</span>
                  {ward.reserved > 0 && <span className="adm-badge adm-badge--pending">{ward.reserved} Hold</span>}
                </div>
              </div>

              <div className="adm-bed-grid">
                {ward.beds.map((b) => {
                  const isAvailable = b.status === 'Available';
                  const isOccupied = b.status === 'Occupied';
                  const isReserved = b.status === 'Reserved';

                  let tileClass = 'adm-bed-tile--available';
                  if (isOccupied) tileClass = 'adm-bed-tile--occupied';
                  else if (isReserved) tileClass = 'adm-bed-tile--reserved';
                  else if (b.status === 'Cleaning') tileClass = 'adm-bed-tile--cleaning';
                  else if (b.status === 'Maintenance') tileClass = 'adm-bed-tile--maintenance';

                  return (
                    <div
                      key={b.number}
                      className={`adm-bed-tile ${tileClass}`}
                      onClick={() => isAvailable && handleTileBedClick(ward, b)}
                    >
                      <Bed size={22} style={{ margin: '0 auto 0.25rem', color: isAvailable ? '#16a34a' : isOccupied ? '#dc2626' : '#d97706' }} />
                      <div className="adm-bed-tile__number">{b.number}</div>
                      <div className="adm-bed-tile__room">{b.room}</div>
                      <div className="adm-bed-tile__type">{b.type} • ₹{b.dailyRate}/day</div>

                      <div
                        className="adm-bed-tile__status"
                        style={{ color: isAvailable ? '#16a34a' : isOccupied ? '#dc2626' : '#d97706' }}
                      >
                        {isAvailable ? 'Click to Allocate' : b.status}
                      </div>

                      {b.patientName && (
                        <div className="adm-bed-tile__patient" title={`Patient: ${b.patientName}`}>
                          {b.patientName}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ─── 6. New Admission Modal ───────────────────────────────── */}
      {admissionModalOpen && (
        <div className="adm-modal-overlay" onClick={() => setAdmissionModalOpen(false)}>
          <div className="adm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-header">
              <div>
                <h3 className="adm-modal-title">Initiate Inpatient Admission</h3>
                <div className="adm-modal-subtitle">
                  Verify patient identity, assign attending doctor, and allocate ward bed
                </div>
              </div>
              <button
                type="button"
                className="adm-modal-close"
                onClick={() => setAdmissionModalOpen(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleInitiateSubmit}>
              <div className="adm-modal-body">
                {/* Source Selection Tabs */}
                <div>
                  <label className="adm-label">Admission Source & Protocol</label>
                  <div className="adm-source-tabs">
                    <button
                      type="button"
                      className={`adm-source-tab ${admissionSourceTab === 'Direct' ? 'adm-source-tab--active' : ''}`}
                      onClick={() => setAdmissionSourceTab('Direct')}
                    >
                      Direct Admission
                    </button>
                    <button
                      type="button"
                      className={`adm-source-tab ${admissionSourceTab === 'OPD' ? 'adm-source-tab--active' : ''}`}
                      onClick={() => setAdmissionSourceTab('OPD')}
                    >
                      OPD-Based Admission
                    </button>
                    <button
                      type="button"
                      className={`adm-source-tab ${admissionSourceTab === 'Emergency' ? 'adm-source-tab--active' : ''}`}
                      onClick={() => {
                        setAdmissionSourceTab('Emergency');
                        setAdmissionForm((prev) => ({ ...prev, priority: 'Emergency', admissionType: 'Emergency' }));
                      }}
                    >
                      Emergency / Fast-Track
                    </button>
                  </div>
                </div>

                {/* Patient Finder */}
                <div className="adm-form-group">
                  <label className="adm-label">
                    1. Search & Verify Patient <span className="adm-label-req">*</span>
                  </label>

                  {selectedPatient ? (
                    <div className="adm-patient-card">
                      <div>
                        <div className="adm-patient-card__name">
                          {selectedPatient.name}
                        </div>
                        <div className="adm-patient-card__meta">
                          ID: <strong>{selectedPatient.patientId}</strong> • Phone: {selectedPatient.phone} • Age/Gender: {selectedPatient.age}y/{selectedPatient.gender}
                        </div>
                        {selectedPatient.allergies?.length > 0 && (
                          <div style={{ fontSize: '0.74rem', color: '#dc2626', fontWeight: 600, marginTop: '0.2rem' }}>
                            ⚠️ Allergies: {selectedPatient.allergies.join(', ')}
                          </div>
                        )}
                        {selectedPatient.hasActiveAdmission && (
                          <div style={{ fontSize: '0.74rem', color: '#b91c1c', fontWeight: 700, marginTop: '0.2rem' }}>
                            🛑 Active Inpatient Stay: {selectedPatient.activeAdmission.ward} ({selectedPatient.activeAdmission.bed})
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="adm-btn adm-btn--secondary adm-btn--sm"
                        onClick={() => setSelectedPatient(null)}
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <input
                          type="text"
                          placeholder="Search by Patient ID, Name, Phone, or OPD Visit ID..."
                          value={patientSearchQuery}
                          onChange={(e) => setPatientSearchQuery(e.target.value)}
                          className="adm-input"
                        />
                        <button
                          type="button"
                          className="adm-btn adm-btn--primary"
                          onClick={handleSearchPatient}
                          disabled={searchingPatient}
                        >
                          <Search size={14} />
                          <span>{searchingPatient ? 'Finding...' : 'Search'}</span>
                        </button>
                      </div>

                      {/* Quick action to register patient if missing */}
                      <div style={{ marginTop: '0.4rem', fontSize: '0.78rem', color: '#64748b' }}>
                        Patient not found in system?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setAdmissionModalOpen(false);
                            if (onNavigateTab) onNavigateTab('register-patient');
                          }}
                          style={{ color: '#0891b2', background: 'none', border: 'none', padding: 0, textDecoration: 'underline', cursor: 'pointer', fontWeight: 600 }}
                        >
                          + Register New Patient First
                        </button>
                      </div>

                      {patientSearchResults.length > 0 && (
                        <div style={{ marginTop: '0.5rem', border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                          {patientSearchResults.map((p) => (
                            <div
                              key={p.id}
                              onClick={() => selectPatientRecord(p)}
                              style={{
                                padding: '0.65rem 0.85rem',
                                borderBottom: '1px solid #f1f5f9',
                                cursor: 'pointer',
                                background: p.hasActiveAdmission ? '#fef2f2' : '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.85rem' }}>
                                  {p.name} ({p.patientId})
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                  {p.phone} • {p.gender} • Blood: {p.bloodGroup}
                                </div>
                              </div>
                              {p.hasActiveAdmission ? (
                                <span className="adm-badge adm-badge--emergency">Already Admitted</span>
                              ) : (
                                <span className="adm-badge adm-badge--admitted">Select</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Clinical Care & Doctor Assignment */}
                <div className="adm-form-row">
                  <div className="adm-form-group">
                    <label className="adm-label">Admitting Department <span className="adm-label-req">*</span></label>
                    <select
                      required
                      value={admissionForm.department}
                      onChange={(e) => setAdmissionForm({ ...admissionForm, department: e.target.value })}
                      className="adm-select"
                    >
                      {departments.map((d) => (
                        <option key={d._id || d.name} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="adm-form-group">
                    <label className="adm-label">Attending Doctor <span className="adm-label-req">*</span></label>
                    <select
                      required
                      value={admissionForm.doctorId}
                      onChange={(e) => {
                        const docObj = doctors.find((d) => d._id === e.target.value);
                        setAdmissionForm({
                          ...admissionForm,
                          doctorId: e.target.value,
                          doctorName: docObj ? `Dr. ${docObj.firstName} ${docObj.lastName}` : '',
                        });
                      }}
                      className="adm-select"
                    >
                      <option value="">Select Attending Doctor</option>
                      {doctors.map((doc) => (
                        <option key={doc._id} value={doc._id}>
                          Dr. {doc.firstName} {doc.lastName} ({doc.specialization || doc.department || 'Medicine'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Admission Type & Priority */}
                <div className="adm-form-row">
                  <div className="adm-form-group">
                    <label className="adm-label">Admission Type</label>
                    <select
                      value={admissionForm.admissionType}
                      onChange={(e) => setAdmissionForm({ ...admissionForm, admissionType: e.target.value })}
                      className="adm-select"
                    >
                      <option value="Routine">Routine</option>
                      <option value="Emergency">Emergency</option>
                      <option value="Direct">Direct</option>
                      <option value="OPD">OPD</option>
                      <option value="Elective">Elective</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>

                  <div className="adm-form-group">
                    <label className="adm-label">Priority Level</label>
                    <select
                      value={admissionForm.priority}
                      onChange={(e) => setAdmissionForm({ ...admissionForm, priority: e.target.value })}
                      className="adm-select"
                      disabled={admissionSourceTab === 'Emergency'}
                    >
                      <option value="Normal">Normal</option>
                      <option value="Urgent">Urgent</option>
                      <option value="Emergency">Emergency</option>
                    </select>
                  </div>
                </div>

                {/* Reason & Chief Complaint */}
                <div className="adm-form-group">
                  <label className="adm-label">Admission Reason / Diagnosis <span className="adm-label-req">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Acute exacerbation of COPD requiring IV bronchodilator & oxygen therapy"
                    value={admissionForm.admissionReason}
                    onChange={(e) => setAdmissionForm({ ...admissionForm, admissionReason: e.target.value })}
                    className="adm-input"
                  />
                </div>

                {/* 3. Bed & Ward Allocation */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem', background: '#f8fafc' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <label className="adm-label" style={{ margin: 0 }}>
                      3. Ward & Bed Allocation
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: '#64748b', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={admissionForm.pendingBedAllocation}
                        onChange={(e) => setAdmissionForm({ ...admissionForm, pendingBedAllocation: e.target.checked })}
                      />
                      <span>Awaiting Bed Allocation / Pending Waitlist</span>
                    </label>
                  </div>

                  {!admissionForm.pendingBedAllocation ? (
                    <div className="adm-form-row">
                      <div className="adm-form-group">
                        <label className="adm-label">Ward</label>
                        <select
                          value={admissionForm.ward}
                          onChange={(e) => setAdmissionForm({ ...admissionForm, ward: e.target.value })}
                          className="adm-select"
                        >
                          <option value="General Medical Ward A">General Medical Ward A</option>
                          <option value="Surgical Care Ward B">Surgical Care Ward B</option>
                          <option value="ICU & Critical Care">ICU & Critical Care</option>
                          <option value="Maternity & Pediatric Wing">Maternity & Pediatric Wing</option>
                        </select>
                      </div>

                      <div className="adm-form-group">
                        <label className="adm-label">Room</label>
                        <input
                          type="text"
                          value={admissionForm.room}
                          onChange={(e) => setAdmissionForm({ ...admissionForm, room: e.target.value })}
                          className="adm-input"
                        />
                      </div>

                      <div className="adm-form-group">
                        <label className="adm-label">Bed Number <span className="adm-label-req">*</span></label>
                        <input
                          type="text"
                          required
                          value={admissionForm.bedNumber}
                          onChange={(e) => setAdmissionForm({ ...admissionForm, bedNumber: e.target.value })}
                          className="adm-input"
                        />
                      </div>
                    </div>
                  ) : (
                    <div style={{ padding: '0.65rem 0.85rem', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '6px', color: '#b45309', fontSize: '0.8rem' }}>
                      ⚠️ Patient will be admitted in <strong>Pending Bed Allocation</strong> status. Ward and bed assignment will be handled upon arrival or when an open bed becomes ready.
                    </div>
                  )}
                </div>

                {/* 4. Financial & Administrative Deposit */}
                <div className="adm-form-row">
                  <div className="adm-form-group">
                    <label className="adm-label">Initial Admission Deposit (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={admissionForm.initialDeposit}
                      onChange={(e) => setAdmissionForm({ ...admissionForm, initialDeposit: e.target.value })}
                      className="adm-input"
                    />
                  </div>

                  <div className="adm-form-group">
                    <label className="adm-label">Payment Method</label>
                    <select
                      value={admissionForm.paymentMethod}
                      onChange={(e) => setAdmissionForm({ ...admissionForm, paymentMethod: e.target.value })}
                      className="adm-select"
                      disabled={!admissionForm.initialDeposit || Number(admissionForm.initialDeposit) <= 0}
                    >
                      <option value="Cash">Cash</option>
                      <option value="Credit Card">Credit Card</option>
                      <option value="Debit Card">Debit Card</option>
                      <option value="UPI">UPI / QR Code</option>
                      <option value="Insurance Claim">Insurance Pre-Auth</option>
                    </select>
                  </div>
                </div>

                {/* Consent Acknowledgement */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                  <input
                    type="checkbox"
                    id="consent-check"
                    checked={admissionForm.consentAcknowledged}
                    onChange={(e) => setAdmissionForm({ ...admissionForm, consentAcknowledged: e.target.checked })}
                    required
                  />
                  <label htmlFor="consent-check" style={{ fontSize: '0.78rem', color: '#475569', cursor: 'pointer' }}>
                    I confirm that the patient/guardian has reviewed and signed the hospital Inpatient Admission & Treatment Consent.
                  </label>
                </div>
              </div>

              <div className="adm-modal-footer">
                <button
                  type="button"
                  className="adm-btn adm-btn--secondary"
                  onClick={() => setAdmissionModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="adm-btn adm-btn--primary"
                  disabled={!selectedPatient}
                >
                  Proceed to Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 7. Pre-Save Confirmation Dialog ──────────────────────── */}
      {confirmDialogOpen && (
        <div className="adm-modal-overlay" onClick={() => setConfirmDialogOpen(false)}>
          <div className="adm-modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-header">
              <h3 className="adm-modal-title">Confirm Inpatient Admission</h3>
              <button
                type="button"
                className="adm-modal-close"
                onClick={() => setConfirmDialogOpen(false)}
              >
                ×
              </button>
            </div>

            <div className="adm-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#475569' }}>
                Please review the inpatient intake details before saving to MongoDB:
              </p>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem', fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <div>Patient: <strong>{selectedPatient?.name} ({selectedPatient?.patientId})</strong></div>
                <div>Protocol: <strong>{admissionSourceTab} Admission ({admissionForm.admissionType})</strong></div>
                <div>Attending Doctor: <strong>{admissionForm.doctorName || 'Selected Doctor'}</strong></div>
                <div>Department: <strong>{admissionForm.department}</strong></div>
                <div>
                  Ward & Bed:{' '}
                  <strong>
                    {admissionForm.pendingBedAllocation
                      ? 'Pending Allocation (Waitlist)'
                      : `${admissionForm.ward} — ${admissionForm.room} (${admissionForm.bedNumber})`}
                  </strong>
                </div>
                <div>Reason: <em>{admissionForm.admissionReason}</em></div>
                <div>Initial Deposit: <strong>₹{admissionForm.initialDeposit || 0}</strong> ({admissionForm.paymentMethod})</div>
              </div>
            </div>

            <div className="adm-modal-footer">
              <button
                type="button"
                className="adm-btn adm-btn--secondary"
                onClick={() => setConfirmDialogOpen(false)}
                disabled={submittingAdmission}
              >
                Back to Edit
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--primary"
                onClick={handleFinalConfirmAdmission}
                disabled={submittingAdmission}
              >
                {submittingAdmission ? 'Creating Admission...' : 'Confirm & Save Admission'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 8. Comprehensive Admission Details Slide-Out Drawer ──── */}
      {detailsDrawer.open && (
        <div className="adm-drawer-overlay" onClick={() => setDetailsDrawer({ ...detailsDrawer, open: false })}>
          <div className="adm-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="adm-drawer__header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                    Inpatient Admission Overview
                  </h3>
                  {detailsDrawer.data?.admission && renderStatusBadge(detailsDrawer.data.admission.status)}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>
                  ID: <strong>{detailsDrawer.data?.admission?.admissionId || detailsDrawer.data?.admission?.id}</strong> • Admitted: {new Date(detailsDrawer.data?.admission?.admissionDate).toLocaleString()}
                </div>
              </div>

              <button
                type="button"
                className="adm-modal-close"
                onClick={() => setDetailsDrawer({ ...detailsDrawer, open: false })}
              >
                ×
              </button>
            </div>

            {/* Drawer Navigation Tabs */}
            <div className="adm-drawer__nav">
              {['overview', 'stay', 'clinical', 'finance', 'discharge'].map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`adm-drawer__tab ${detailsDrawer.tab === t ? 'adm-drawer__tab--active' : ''}`}
                  onClick={() => setDetailsDrawer({ ...detailsDrawer, tab: t })}
                >
                  {t === 'overview' && 'Overview'}
                  {t === 'stay' && 'Bed Stay & Transfers'}
                  {t === 'clinical' && 'Clinical & Vitals'}
                  {t === 'finance' && 'Billing & Deposits'}
                  {t === 'discharge' && 'Discharge Planning'}
                </button>
              ))}
            </div>

            {/* Drawer Body */}
            <div className="adm-drawer__body">
              {detailsDrawer.loading ? (
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                  <RefreshCw size={24} className="adm-spin" style={{ margin: '0 auto 0.5rem', color: '#0891b2' }} />
                  <div style={{ color: '#64748b', fontSize: '0.85rem' }}>Retrieving admission data...</div>
                </div>
              ) : !detailsDrawer.data ? (
                <div>Unable to load record.</div>
              ) : (
                <>
                  {/* Tab 1: Overview */}
                  {detailsDrawer.tab === 'overview' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.82rem' }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem' }}>
                        <h4 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>Patient Profile</h4>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                          <div>Name: <strong>{detailsDrawer.data.admission.patientName}</strong></div>
                          <div>ID: <strong>{detailsDrawer.data.admission.patientId}</strong></div>
                          <div>Age/Gender: <strong>{detailsDrawer.data.admission.age}y / {detailsDrawer.data.admission.gender}</strong></div>
                          <div>Blood Group: <strong>{detailsDrawer.data.admission.bloodGroup}</strong></div>
                          <div>Contact: <strong>{detailsDrawer.data.admission.patient?.phone || '—'}</strong></div>
                          <div>Emergency Kin: <strong>{detailsDrawer.data.admission.emergencyContact?.name || '—'} ({detailsDrawer.data.admission.emergencyContact?.phone || '—'})</strong></div>
                        </div>
                      </div>

                      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem' }}>
                        <h4 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>Care & Location</h4>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                          <div>Ward: <strong>{detailsDrawer.data.admission.ward}</strong></div>
                          <div>Room/Bed: <strong>{detailsDrawer.data.admission.room} ({detailsDrawer.data.admission.bed})</strong></div>
                          <div>Attending Doctor: <strong>{detailsDrawer.data.admission.doctorName}</strong></div>
                          <div>Department: <strong>{detailsDrawer.data.admission.department}</strong></div>
                          <div>Admission Type: <strong>{detailsDrawer.data.admission.admissionType}</strong></div>
                          <div>Priority: <strong>{detailsDrawer.data.admission.priority}</strong></div>
                        </div>
                        <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
                          Diagnosis / Admission Reason:
                          <div style={{ fontWeight: 600, color: '#334155', marginTop: '0.15rem' }}>
                            {detailsDrawer.data.admission.diagnosis || detailsDrawer.data.admission.admissionReason}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tab 2: Stay & Transfers */}
                  {detailsDrawer.tab === 'stay' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.82rem' }}>
                      <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '1rem' }}>
                        <div style={{ fontWeight: 700, color: '#166534' }}>Current Bed Allocation</div>
                        <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', marginTop: '0.25rem' }}>
                          {detailsDrawer.data.admission.ward} — {detailsDrawer.data.admission.room} ({detailsDrawer.data.admission.bed})
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                          Bed Category: {detailsDrawer.data.admission.bedType || 'Standard'} • Status: {detailsDrawer.data.admission.bedAllocationStatus}
                        </div>
                      </div>

                      <h4 style={{ margin: '0.5rem 0 0 0' }}>Bed Transfer & Allocation History</h4>
                      {detailsDrawer.data.admission.bedHistory?.length === 0 ? (
                        <div style={{ color: '#64748b' }}>No transfers recorded. Patient is in initial bed allocation.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {detailsDrawer.data.admission.bedHistory.map((h, i) => (
                            <div key={i} style={{ border: '1px solid #e2e8f0', borderRadius: '6px', padding: '0.75rem', background: '#f8fafc' }}>
                              <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                #{i + 1}: {h.ward} — {h.room} ({h.bed})
                              </div>
                              <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                                Allocated: {new Date(h.allocatedAt).toLocaleString()}
                                {h.releasedAt && ` • Released: ${new Date(h.releasedAt).toLocaleString()}`}
                              </div>
                              <div style={{ fontSize: '0.74rem', color: '#334155', marginTop: '0.2rem' }}>
                                Reason: <em>{h.reason}</em>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 3: Clinical & Vitals */}
                  {detailsDrawer.tab === 'clinical' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.82rem' }}>
                      <h4 style={{ margin: 0 }}>Latest Nursing Vitals Observations</h4>
                      {detailsDrawer.data.vitals?.length === 0 ? (
                        <div style={{ color: '#64748b' }}>No vital signs recorded yet for this stay.</div>
                      ) : (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                          <thead>
                            <tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
                              <th style={{ padding: '0.5rem' }}>Time</th>
                              <th style={{ padding: '0.5rem' }}>BP</th>
                              <th style={{ padding: '0.5rem' }}>HR</th>
                              <th style={{ padding: '0.5rem' }}>SpO2</th>
                              <th style={{ padding: '0.5rem' }}>Temp</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailsDrawer.data.vitals.map((v) => (
                              <tr key={v._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '0.5rem' }}>{new Date(v.recordedAt || v.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                                <td style={{ padding: '0.5rem', fontWeight: 700 }}>{v.bp}</td>
                                <td style={{ padding: '0.5rem' }}>{v.hr} bpm</td>
                                <td style={{ padding: '0.5rem' }}>{v.spo2}%</td>
                                <td style={{ padding: '0.5rem' }}>{v.temp}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}

                      <h4 style={{ margin: '0.5rem 0 0 0' }}>Clinical Progress Notes (SOAP)</h4>
                      {detailsDrawer.data.nursingNotes?.length === 0 ? (
                        <div style={{ color: '#64748b' }}>No nursing SOAP notes recorded yet.</div>
                      ) : (
                        detailsDrawer.data.nursingNotes.map((n) => (
                          <div key={n._id} style={{ border: '1px solid #e2e8f0', borderRadius: '6px', padding: '0.75rem', background: '#ffffff' }}>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                              Author: <strong>{n.authorName}</strong> • {new Date(n.createdAt).toLocaleString()}
                            </div>
                            <div style={{ marginTop: '0.35rem', color: '#334155' }}>
                              {n.assessment || n.notes || 'Note recorded'}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* Tab 4: Finance & Bills */}
                  {detailsDrawer.tab === 'finance' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.82rem' }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem' }}>
                        <div>Billing Status: <strong>{detailsDrawer.data.admission.billingStatus}</strong></div>
                        <div>Initial Deposit: <strong>₹{detailsDrawer.data.admission.initialDeposit || 0}</strong></div>
                      </div>

                      <h4 style={{ margin: 0 }}>Linked Inpatient Invoices</h4>
                      {detailsDrawer.data.bills?.length === 0 ? (
                        <div style={{ color: '#64748b' }}>No formal invoices generated yet.</div>
                      ) : (
                        detailsDrawer.data.bills.map((b) => (
                          <div key={b._id} style={{ border: '1px solid #e2e8f0', borderRadius: '6px', padding: '0.75rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                              <span>{b.invoiceNumber}</span>
                              <span>₹{b.netAmount}</span>
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                              Paid: ₹{b.paidAmount || 0} • Status: {b.paymentStatus}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* Tab 5: Discharge Planning */}
                  {detailsDrawer.tab === 'discharge' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.82rem' }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem' }}>
                        <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Discharge Clearance Status</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          <div>
                            Clinical Clearance: {detailsDrawer.data.admission.dischargePlanning?.clinicalClearance ? '✅ Granted by Attending Doctor' : '⏳ Pending Physician Review'}
                          </div>
                          <div>
                            Billing Clearance: {detailsDrawer.data.admission.dischargePlanning?.billingClearance ? '✅ Settled & Cleared' : '⏳ Pending Cashier Clearance'}
                          </div>
                        </div>
                      </div>

                      {detailsDrawer.data.admission.status === 'Admitted' && (
                        <button
                          type="button"
                          className="adm-btn adm-btn--primary"
                          onClick={() => {
                            setDetailsDrawer({ ...detailsDrawer, open: false });
                            handleOpenDischargeModal(detailsDrawer.data.admission);
                          }}
                        >
                          <LogOut size={14} />
                          <span>Finalize Patient Discharge</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── 9. Bed Transfer Modal ────────────────────────────────── */}
      {transferModal.open && (
        <div className="adm-modal-overlay" onClick={() => setTransferModal({ ...transferModal, open: false })}>
          <div className="adm-modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-header">
              <h3 className="adm-modal-title">Transfer Patient Bed</h3>
              <button
                type="button"
                className="adm-modal-close"
                onClick={() => setTransferModal({ ...transferModal, open: false })}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleExecuteBedTransfer}>
              <div className="adm-modal-body">
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem', fontSize: '0.82rem' }}>
                  Patient: <strong>{transferModal.admission?.patientName}</strong> ({transferModal.admission?.patientId})
                  <div style={{ marginTop: '0.2rem', color: '#64748b' }}>
                    Current Allocation: <strong>{transferModal.admission?.ward} — {transferModal.admission?.room} ({transferModal.admission?.bed})</strong>
                  </div>
                </div>

                <div className="adm-form-group">
                  <label className="adm-label">Destination Ward <span className="adm-label-req">*</span></label>
                  <select
                    value={transferModal.destWard}
                    onChange={(e) => setTransferModal({ ...transferModal, destWard: e.target.value })}
                    className="adm-select"
                  >
                    <option value="General Medical Ward A">General Medical Ward A</option>
                    <option value="Surgical Care Ward B">Surgical Care Ward B</option>
                    <option value="ICU & Critical Care">ICU & Critical Care</option>
                    <option value="Maternity & Pediatric Wing">Maternity & Pediatric Wing</option>
                  </select>
                </div>

                <div className="adm-form-row">
                  <div className="adm-form-group">
                    <label className="adm-label">Room</label>
                    <input
                      type="text"
                      value={transferModal.destRoom}
                      onChange={(e) => setTransferModal({ ...transferModal, destRoom: e.target.value })}
                      className="adm-input"
                    />
                  </div>

                  <div className="adm-form-group">
                    <label className="adm-label">Destination Bed <span className="adm-label-req">*</span></label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bed 2"
                      value={transferModal.destBed}
                      onChange={(e) => setTransferModal({ ...transferModal, destBed: e.target.value })}
                      className="adm-input"
                    />
                  </div>
                </div>

                <div className="adm-form-group">
                  <label className="adm-label">Transfer Reason <span className="adm-label-req">*</span></label>
                  <input
                    type="text"
                    required
                    value={transferModal.reason}
                    onChange={(e) => setTransferModal({ ...transferModal, reason: e.target.value })}
                    className="adm-input"
                  />
                </div>
              </div>

              <div className="adm-modal-footer">
                <button
                  type="button"
                  className="adm-btn adm-btn--secondary"
                  onClick={() => setTransferModal({ ...transferModal, open: false })}
                  disabled={transferModal.submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="adm-btn adm-btn--primary"
                  disabled={transferModal.submitting}
                >
                  {transferModal.submitting ? 'Transferring...' : 'Execute Bed Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 10. Discharge Modal ──────────────────────────────────── */}
      {dischargeModal.open && (
        <div className="adm-modal-overlay" onClick={() => setDischargeModal({ ...dischargeModal, open: false })}>
          <div className="adm-modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-header">
              <h3 className="adm-modal-title">Finalize Inpatient Discharge</h3>
              <button
                type="button"
                className="adm-modal-close"
                onClick={() => setDischargeModal({ ...dischargeModal, open: false })}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleExecuteDischarge}>
              <div className="adm-modal-body">
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem', fontSize: '0.82rem' }}>
                  Patient: <strong>{dischargeModal.admission?.patientName}</strong> ({dischargeModal.admission?.patientId})
                  <div style={{ marginTop: '0.2rem', color: '#64748b' }}>
                    Releasing Bed: <strong>{dischargeModal.admission?.ward} ({dischargeModal.admission?.bed})</strong>
                  </div>
                </div>

                <div className="adm-form-group">
                  <label className="adm-label">Discharge Reason</label>
                  <input
                    type="text"
                    value={dischargeModal.dischargeReason}
                    onChange={(e) => setDischargeModal({ ...dischargeModal, dischargeReason: e.target.value })}
                    className="adm-input"
                  />
                </div>

                <div className="adm-form-group">
                  <label className="adm-label">Discharge Destination</label>
                  <select
                    value={dischargeModal.dischargeDestination}
                    onChange={(e) => setDischargeModal({ ...dischargeModal, dischargeDestination: e.target.value })}
                    className="adm-select"
                  >
                    <option value="Home">Home</option>
                    <option value="Rehabilitation Facility">Rehabilitation Facility</option>
                    <option value="Tertiary Care Referral">Tertiary Care Referral</option>
                    <option value="Hospice / Palliative Care">Hospice / Palliative Care</option>
                  </select>
                </div>

                <div className="adm-form-group">
                  <label className="adm-label">Discharge Summary & Advice</label>
                  <textarea
                    rows="3"
                    placeholder="Patient stable for discharge. Medications reconciled. Follow-up in OPD after 7 days..."
                    value={dischargeModal.dischargeSummary}
                    onChange={(e) => setDischargeModal({ ...dischargeModal, dischargeSummary: e.target.value })}
                    className="adm-input"
                  />
                </div>
              </div>

              <div className="adm-modal-footer">
                <button
                  type="button"
                  className="adm-btn adm-btn--secondary"
                  onClick={() => setDischargeModal({ ...dischargeModal, open: false })}
                  disabled={dischargeModal.submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="adm-btn adm-btn--primary"
                  disabled={dischargeModal.submitting}
                >
                  {dischargeModal.submitting ? 'Discharging...' : 'Confirm Discharge'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 11. Cancellation Modal ───────────────────────────────── */}
      {cancelModal.open && (
        <div className="adm-modal-overlay" onClick={() => setCancelModal({ ...cancelModal, open: false })}>
          <div className="adm-modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-header">
              <h3 className="adm-modal-title" style={{ color: '#dc2626' }}>Cancel Inpatient Admission</h3>
              <button
                type="button"
                className="adm-modal-close"
                onClick={() => setCancelModal({ ...cancelModal, open: false })}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleExecuteCancel}>
              <div className="adm-modal-body">
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.85rem', color: '#991b1b', fontSize: '0.82rem' }}>
                  ⚠️ <strong>Warning:</strong> Cancelling admission <strong>{cancelModal.admission?.admissionId || cancelModal.admission?.id}</strong> will release Bed <strong>{cancelModal.admission?.bed}</strong> back to the available inventory and reset the patient's status to active.
                </div>

                <div className="adm-form-group">
                  <label className="adm-label">Mandatory Cancellation Reason <span className="adm-label-req">*</span></label>
                  <textarea
                    required
                    rows="3"
                    placeholder="Please specify why this inpatient admission is being cancelled..."
                    value={cancelModal.reason}
                    onChange={(e) => setCancelModal({ ...cancelModal, reason: e.target.value })}
                    className="adm-input"
                  />
                </div>
              </div>

              <div className="adm-modal-footer">
                <button
                  type="button"
                  className="adm-btn adm-btn--secondary"
                  onClick={() => setCancelModal({ ...cancelModal, open: false })}
                  disabled={cancelModal.submitting}
                >
                  Abort
                </button>
                <button
                  type="submit"
                  className="adm-btn adm-btn--danger"
                  disabled={cancelModal.submitting || !cancelModal.reason.trim()}
                >
                  {cancelModal.submitting ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 12. Printable Admission Slip ─────────────────────────── */}
      {lastCreatedAdmission && (
        <div className="adm-print-area">
          <div style={{ textAlign: 'center', borderBottom: '2px dashed #000', paddingBottom: '1rem', marginBottom: '1rem' }}>
            <h2 style={{ margin: 0, fontSize: '18px' }}>GENERAL HOSPITAL MANAGEMENT SYSTEM</h2>
            <div style={{ fontSize: '12px' }}>INPATIENT ADMISSION SLIP & BED ALLOCATION RECEIPT</div>
            <div style={{ fontSize: '10px', marginTop: '4px' }}>Date: {new Date().toLocaleString()}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '1rem', fontSize: '12px' }}>
            <div>Admission ID: <strong>{lastCreatedAdmission.admissionId || lastCreatedAdmission.id}</strong></div>
            <div>Protocol: <strong>{lastCreatedAdmission.admissionSource} ({lastCreatedAdmission.admissionType})</strong></div>
            <div>Patient Name: <strong>{lastCreatedAdmission.patientName}</strong></div>
            <div>Patient ID: <strong>{lastCreatedAdmission.patientId}</strong></div>
            <div>Ward: <strong>{lastCreatedAdmission.ward}</strong></div>
            <div>Room & Bed: <strong>{lastCreatedAdmission.room} ({lastCreatedAdmission.bed})</strong></div>
            <div>Attending Doctor: <strong>{lastCreatedAdmission.doctorName}</strong></div>
            <div>Department: <strong>{lastCreatedAdmission.department}</strong></div>
            <div>Initial Deposit: <strong>₹{lastCreatedAdmission.initialDeposit || 0}</strong></div>
          </div>

          <div style={{ borderTop: '1px solid #000', paddingTop: '1rem', marginTop: '2rem', display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
            <div>Admitting Staff Signature</div>
            <div>Patient / Kin Signature</div>
          </div>
        </div>
      )}
    </div>
  );
}
