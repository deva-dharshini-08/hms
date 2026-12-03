/**
 * Imaging Requests Tab (Page 2 of 7)
 * 
 * Complete Full-Stack Implementation:
 * - 9 Dynamic Summary Cards computed from real database records (Click-to-Filter)
 * - 17-Column Radiology Order Table with multi-criteria search, filters, sorting & pagination
 * - 6-Section Structured "Create New Imaging Request" Modal
 * - Full Request Inspection Modal / Drawer with Audit & Activity Timeline
 * - Edit Request Modal (clinical updates with audit reasoning)
 * - Assign Staff Modal (technician & radiologist)
 * - Cancel Request Modal (with mandatory reason enforcement)
 * - Billing & Invoice Generation integration
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ClipboardList,
  Search,
  RefreshCw,
  Calendar,
  XCircle,
  Eye,
  AlertCircle,
  X,
  Plus,
  CreditCard,
  CheckCircle2,
  UserCheck,
  Clock,
  Activity,
  FileText,
  Edit,
  ChevronLeft,
  ChevronRight,
  Paperclip,
  Trash2,
  AlertTriangle,
  UploadCloud,
  User,
  DollarSign,
  Layers,
  ArrowUpDown,
  SlidersHorizontal,
} from 'lucide-react';
import { radiologyService } from '../../../services/radiology.service';

export default function ImagingRequestsTab({ onNavigateTab }) {
  // ── Data State ──────────────────────────────────────────────────
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState({
    totalRequests: 0,
    newRequests: 0,
    pendingRequests: 0,
    scheduledRequests: 0,
    inProgressRequests: 0,
    completedRequests: 0,
    pendingAssignments: 0,
    urgentRequests: 0,
    cancelledRequests: 0,
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 25,
    pages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // ── Filters & Search ─────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [cardFilter, setCardFilter] = useState('');
  const [modality, setModality] = useState('');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('all');
  const [assignment, setAssignment] = useState('all');
  const [billingStatus, setBillingStatus] = useState('all');
  const [department, setDepartment] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('-createdAt');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // ── Catalogs & Lookups ───────────────────────────────────────────
  const [doctorsList, setDoctorsList] = useState([]);
  const [proceduresCatalog, setProceduresCatalog] = useState([]);
  const [staffList, setStaffList] = useState([]);

  // ── Modals State ─────────────────────────────────────────────────
  const [inspectItem, setInspectItem] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const [editItem, setEditItem] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const [assignItem, setAssignItem] = useState(null);
  const [assignForm, setAssignForm] = useState({
    assignedTechnician: '',
    assignedRadiologist: '',
    notes: '',
  });
  const [submittingAssign, setSubmittingAssign] = useState(false);

  const [cancelModalItem, setCancelModalItem] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  // ── Create Modal State (6 Structured Sections) ───────────────────
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [activeCreateStep, setActiveCreateStep] = useState(1);
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [createError, setCreateError] = useState('');
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [patientSearchResults, setPatientSearchResults] = useState([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [selectedPatientObj, setSelectedPatientObj] = useState(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  const initialCreateForm = {
    // Section 1: Patient
    patient: '',
    patientId: '',
    patientName: '',
    patientGender: 'male',
    patientAge: '',
    patientPhone: '',
    patientEmail: '',
    patientType: 'OPD',
    admission: '',
    // Section 2: Requesting Doctor
    doctor: '',
    department: 'General Medicine',
    provisionalDiagnosis: '',
    // Section 3: Imaging Procedure Details
    modality: 'X-Ray',
    examinationName: '',
    studyType: '',
    bodyPart: 'Chest',
    laterality: 'Not Applicable',
    contrastRequired: false,
    clinicalIndication: '',
    relevantSymptoms: '',
    clinicalHistory: '',
    specialInstructions: '',
    previousImagingReference: '',
    // Section 4: Priority & Scheduling Requirements
    priority: 'Routine',
    requestedDate: new Date().toISOString().slice(0, 10),
    preferredTime: 'Morning (09:00 - 12:00)',
    schedulingNotes: '',
    specialPreparationInstructions: '',
    // Section 5: Attachments
    attachments: [],
    // Section 6: Billing Information
    serviceCharge: 45,
    discount: 0,
    finalAmount: 45,
    billingStatus: 'Unbilled',
    invoiceReference: '',
  };

  const [createForm, setCreateForm] = useState(initialCreateForm);

  // ── Load Lookups (Doctors, Procedures, Staff) ─────────────────────
  useEffect(() => {
    radiologyService.getDoctors()
      .then((res) => setDoctorsList(res?.data?.data || res?.data || []))
      .catch((err) => console.warn('Could not load doctors lookup:', err.message));

    radiologyService.getProcedures()
      .then((res) => setProceduresCatalog(res?.data?.data || res?.data || []))
      .catch((err) => console.warn('Could not load procedures catalog:', err.message));

    radiologyService.getStaff()
      .then((res) => setStaffList(res?.data?.data || res?.data || []))
      .catch((err) => console.warn('Could not load radiology staff:', err.message));
  }, []);

  // ── Fetch Requests & Dynamic Summary ─────────────────────────────
  const fetchRequests = useCallback(() => {
    setLoading(true);
    setError('');

    const params = {
      page: pagination.page,
      limit: pagination.limit,
      sort: sortBy,
      search: search.trim() || undefined,
      cardFilter: cardFilter || undefined,
      modality: modality && modality !== 'all' ? modality : undefined,
      priority: priority && priority !== 'all' ? priority : undefined,
      status: status && status !== 'all' ? status : undefined,
      assignment: assignment && assignment !== 'all' ? assignment : undefined,
      billingStatus: billingStatus && billingStatus !== 'all' ? billingStatus : undefined,
      department: department && department !== 'all' ? department : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    };

    radiologyService.getRequests(params)
      .then((res) => {
        if (res?.success || res?.data?.success) {
          const reqData = res?.data?.data || res?.data;
          setRequests(Array.isArray(reqData) ? reqData : (reqData?.requests || []));
          const sum = res?.summary || res?.data?.summary;
          if (sum) {
            setSummary(sum);
          }
          const pag = res?.pagination || res?.data?.pagination;
          if (pag) {
            setPagination((prev) => ({
              ...prev,
              total: pag.total,
              pages: pag.pages,
            }));
          }
        } else {
          setRequests(Array.isArray(res.data) ? res.data : []);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch imaging requests:', err);
        setError(err.response?.data?.message || 'Failed to load imaging requests from backend.');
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
    modality,
    priority,
    status,
    assignment,
    billingStatus,
    department,
    startDate,
    endDate,
  ]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  // ── Summary Card Click-To-Filter Handler ──────────────────────────
  const handleCardClick = (filterKey) => {
    if (cardFilter === filterKey) {
      setCardFilter(''); // Toggle off
    } else {
      setCardFilter(filterKey);
      setPagination((p) => ({ ...p, page: 1 }));
    }
  };

  // ── Reset All Filters ────────────────────────────────────────────
  const handleResetFilters = () => {
    setSearch('');
    setCardFilter('');
    setModality('');
    setPriority('');
    setStatus('all');
    setAssignment('all');
    setBillingStatus('all');
    setDepartment('');
    setStartDate('');
    setEndDate('');
    setSortBy('-createdAt');
    setPagination((p) => ({ ...p, page: 1 }));
  };

  // ── Patient Live Search for Create Modal ─────────────────────────
  useEffect(() => {
    if (!patientSearchQuery || patientSearchQuery.trim().length < 2) {
      setPatientSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearchingPatients(true);
      radiologyService.searchPatients({ query: patientSearchQuery.trim() })
        .then((res) => {
          const pData = res?.data?.data || res?.data;
          setPatientSearchResults(Array.isArray(pData) ? pData : (pData?.patients || []));
        })
        .catch((err) => console.warn('Patient search error:', err.message))
        .finally(() => setSearchingPatients(false));
    }, 300);

    return () => clearTimeout(timer);
  }, [patientSearchQuery]);

  const handleSelectPatient = (p) => {
    setSelectedPatientObj(p);
    const dob = p.dateOfBirth ? new Date(p.dateOfBirth) : null;
    let computedAge = '';
    if (dob) {
      computedAge = Math.floor((new Date() - dob) / (365.25 * 24 * 60 * 60 * 1000));
    }
    setCreateForm((prev) => ({
      ...prev,
      patient: p._id,
      patientId: p.patientId || p._id,
      patientName: `${p.firstName || ''} ${p.lastName || ''}`.trim(),
      patientGender: p.gender || 'male',
      patientAge: computedAge || '',
      patientPhone: p.phone || '',
      patientEmail: p.email || '',
    }));
    setPatientSearchResults([]);
    setPatientSearchQuery('');
  };

  // ── Procedure Catalog Selection ──────────────────────────────────
  const handleProcedureSelect = (procedureCode) => {
    const selected = proceduresCatalog.find((p) => p.code === procedureCode);
    if (selected) {
      const charge = selected.charge || 0;
      const disc = createForm.discount || 0;
      setCreateForm((prev) => ({
        ...prev,
        examinationName: selected.name,
        studyType: selected.name,
        modality: selected.modality || prev.modality,
        bodyPart: selected.bodyPart || prev.bodyPart,
        contrastRequired: Boolean(selected.contrastTypical),
        serviceCharge: charge,
        finalAmount: Math.max(0, charge - disc),
      }));
    }
  };

  // Filter procedures for currently selected modality in modal
  const modalityProcedures = useMemo(() => {
    return proceduresCatalog.filter(
      (p) => !createForm.modality || p.modality?.toLowerCase() === createForm.modality?.toLowerCase()
    );
  }, [proceduresCatalog, createForm.modality]);

  // ── File Upload Handler ──────────────────────────────────────────
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('File size exceeds maximum allowed limit of 5MB.');
      return;
    }

    setUploadingAttachment(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await radiologyService.uploadAttachment(formData);
      const att = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && att) {
        setCreateForm((prev) => ({
          ...prev,
          attachments: [
            ...prev.attachments,
            {
              name: att.name,
              url: att.url,
              fileType: att.fileType,
              size: att.size,
              uploadedAt: new Date().toISOString(),
            },
          ],
        }));
      }
    } catch (err) {
      console.error('File upload error:', err);
      alert(err.response?.data?.message || 'File upload failed. Ensure format is PDF, PNG, or JPG.');
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  };

  const handleRemoveAttachment = (index) => {
    setCreateForm((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((_, i) => i !== index),
    }));
  };

  // ── Create Request Submit ────────────────────────────────────────
  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!createForm.examinationName || !createForm.examinationName.trim()) {
      setCreateError('Examination / Procedure Name is required.');
      return;
    }
    if (!createForm.patient && !createForm.patientName) {
      setCreateError('Patient information is required.');
      return;
    }

    setSubmittingCreate(true);
    setCreateError('');

    try {
      await radiologyService.createRequest(createForm);
      setActionSuccess('Imaging Referral created successfully with full clinical profile!');
      setShowCreateModal(false);
      setCreateForm(initialCreateForm);
      setSelectedPatientObj(null);
      setActiveCreateStep(1);
      fetchRequests();
      setTimeout(() => setActionSuccess(''), 4500);
    } catch (err) {
      console.error('Create request error:', err);
      setCreateError(err.response?.data?.message || 'Failed to submit imaging referral.');
    } finally {
      setSubmittingCreate(false);
    }
  };

  // ── Open Detailed Inspection View ────────────────────────────────
  const handleInspect = async (item) => {
    setInspectItem(item);
    setInspectLoading(true);
    try {
      const res = await radiologyService.getRequestById(item._id || item.id);
      const detail = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && detail) {
        setInspectItem(detail);
      }
    } catch (err) {
      console.warn('Could not reload fresh inspection item:', err.message);
    } finally {
      setInspectLoading(false);
    }
  };

  // ── Edit Request Handler ─────────────────────────────────────────
  const handleOpenEdit = (item) => {
    setEditItem(item);
    setEditError('');
    setEditForm({
      examinationName: item.examinationName || item.studyType || '',
      modality: item.modality || 'X-Ray',
      bodyPart: item.bodyPart || '',
      laterality: item.laterality || 'Not Applicable',
      contrastRequired: Boolean(item.contrastRequired),
      priority: item.priority || 'Routine',
      referringDepartment: item.referringDepartment || item.department || '',
      clinicalIndication: item.clinicalIndication || '',
      relevantSymptoms: item.relevantSymptoms || '',
      clinicalHistory: item.clinicalHistory || '',
      provisionalDiagnosis: item.provisionalDiagnosis || '',
      specialInstructions: item.specialInstructions || '',
      previousImagingReference: item.previousImagingReference || '',
      requestedDate: item.requestedDate ? item.requestedDate.slice(0, 10) : '',
      preferredTime: item.preferredTime || '',
      schedulingNotes: item.schedulingNotes || '',
      specialPreparationInstructions: item.specialPreparationInstructions || '',
      editReason: '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editForm.editReason || !editForm.editReason.trim()) {
      setEditError('A clinical reason for updating this request is required for the audit trail.');
      return;
    }

    setSubmittingEdit(true);
    setEditError('');

    try {
      await radiologyService.updateRequest(editItem._id || editItem.id, editForm);
      setActionSuccess(`Request ${editItem.requestId || ''} updated successfully.`);
      setEditItem(null);
      fetchRequests();
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Edit request error:', err);
      setEditError(err.response?.data?.message || 'Failed to update request.');
    } finally {
      setSubmittingEdit(false);
    }
  };

  // ── Assign Staff Handler ─────────────────────────────────────────
  const handleOpenAssign = (item) => {
    setAssignItem(item);
    setAssignForm({
      assignedTechnician: item.assignedTechnician?._id || item.assignedTechnician || '',
      assignedRadiologist: item.assignedRadiologist?._id || item.assignedRadiologist || '',
      notes: '',
    });
  };

  const handleSaveAssign = async (e) => {
    e.preventDefault();
    setSubmittingAssign(true);
    try {
      await radiologyService.assignRequestStaff(assignItem._id || assignItem.id, assignForm);
      setActionSuccess(`Staff assigned to ${assignItem.requestId || 'study'} successfully.`);
      setAssignItem(null);
      fetchRequests();
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Assign staff error:', err);
      alert(err.response?.data?.message || 'Failed to assign radiology staff.');
    } finally {
      setSubmittingAssign(false);
    }
  };

  // ── Cancel Request Handler ───────────────────────────────────────
  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelReason || !cancelReason.trim()) {
      alert('A valid clinical cancellation reason is mandatory.');
      return;
    }
    setSubmittingCancel(true);
    try {
      await radiologyService.cancelRequest(cancelModalItem._id || cancelModalItem.id, {
        reason: cancelReason.trim(),
      });
      setActionSuccess(`Request ${cancelModalItem.requestId || ''} has been cancelled.`);
      setCancelModalItem(null);
      setCancelReason('');
      fetchRequests();
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Cancel request error:', err);
      alert(err.response?.data?.message || 'Failed to cancel imaging request.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  // ── Instant Invoice Generation ───────────────────────────────────
  const handleCreateInvoice = async (item) => {
    if (item.billingStatus === 'Billed' || item.billingStatus === 'Paid') {
      alert(`This study is already ${item.billingStatus.toLowerCase()}.`);
      return;
    }
    try {
      const amount = item.finalAmount || item.serviceCharge || 120;
      await radiologyService.createInvoice({
        reportId: item._id || item.id,
        amount,
        paymentStatus: 'Pending',
        notes: `Imaging Invoice for ${item.requestId} (${item.examinationName})`,
      });
      setActionSuccess(`Invoice generated for study ${item.requestId}!`);
      fetchRequests();
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Create invoice error:', err);
      alert(err.response?.data?.message || 'Could not generate billing invoice.');
    }
  };

  // ── Age / Gender Formatter Helper ────────────────────────────────
  const formatAgeGender = (item) => {
    const gender = item.patient?.gender || item.gender || 'Unknown';
    let age = item.patient?.age || item.age;
    if (!age && item.patient?.dateOfBirth) {
      const dob = new Date(item.patient.dateOfBirth);
      if (!isNaN(dob.getTime())) {
        age = Math.floor((new Date() - dob) / (365.25 * 24 * 60 * 60 * 1000));
      }
    }
    return `${age ? `${age}y` : 'N/A'} / ${gender.charAt(0).toUpperCase() + gender.slice(1)}`;
  };

  // Technicians and Radiologists lists filtered from staff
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

  return (
    <div className="lab-container">
      {/* ── Page Header ── */}
      <div className="lab-header">
        <div className="lab-header-left">
          <div className="rad-header-badge" style={{ color: '#0891b2', background: 'rgba(8,145,178,0.1)' }}>
            <ClipboardList size={13} />
            <span>ORDER INTAKE & CLINICAL TRIAGE</span>
          </div>
          <h1 className="lab-header-title" style={{ color: '#0f172a' }}>Imaging Requests</h1>
          <p className="lab-header-subtitle">
            Physician diagnostic imaging referrals, clinical indications, appointment scheduling, and modality dispatch.
          </p>
        </div>
        <div className="lab-header-actions" style={{ display: 'flex', gap: '0.65rem' }}>
          <button
            className="lab-btn lab-btn-primary"
            style={{ background: '#0891b2', borderColor: '#0e7490', color: '#fff' }}
            onClick={() => {
              setCreateForm(initialCreateForm);
              setActiveCreateStep(1);
              setShowCreateModal(true);
            }}
          >
            <Plus size={15} />
            <span>New Imaging Request</span>
          </button>
        </div>
      </div>

      {/* ── Success Alert Banner ── */}
      {actionSuccess && (
        <div className="lab-alert-banner lab-alert-banner-success" style={{ background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', marginBottom: '1.25rem' }}>
          <CheckCircle2 size={18} />
          <span>{actionSuccess}</span>
          <button className="lab-btn-icon" onClick={() => setActionSuccess('')} style={{ marginLeft: 'auto' }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* ── Error Alert Banner ── */}
      {error && (
        <div className="lab-alert-banner lab-alert-banner-error" style={{ marginBottom: '1.25rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
          <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={fetchRequests} style={{ marginLeft: 'auto' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── 9 Dynamic Summary Cards (Click-To-Filter) ── */}
      <div className="rad-req-summary-grid">
        {/* Card 1: Total */}
        <div
          className={`rad-req-card ${cardFilter === '' ? 'active' : ''}`}
          onClick={() => handleCardClick('')}
          title="Click to view all imaging requests"
        >
          <div className="rad-req-card-top">
            <span className="rad-req-card-label">Total Requests</span>
            <div className="rad-req-card-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <Layers size={15} />
            </div>
          </div>
          <div className="rad-req-card-value">{summary.totalRequests || 0}</div>
          <span className="rad-req-card-sub">All hospital referrals</span>
        </div>

        {/* Card 2: New Requests */}
        <div
          className={`rad-req-card ${cardFilter === 'new' ? 'active' : ''}`}
          onClick={() => handleCardClick('new')}
          title="Click to filter new requests (Draft, Submitted, Pending)"
        >
          <div className="rad-req-card-top">
            <span className="rad-req-card-label">New Requests</span>
            <div className="rad-req-card-icon" style={{ background: '#e0e7ff', color: '#4338ca' }}>
              <Plus size={15} />
            </div>
          </div>
          <div className="rad-req-card-value" style={{ color: '#4338ca' }}>{summary.newRequests || 0}</div>
          <span className="rad-req-card-sub">Awaiting protocoling</span>
        </div>

        {/* Card 3: Pending */}
        <div
          className={`rad-req-card ${cardFilter === 'pending' ? 'active' : ''}`}
          onClick={() => handleCardClick('pending')}
          title="Click to filter pending requests"
        >
          <div className="rad-req-card-top">
            <span className="rad-req-card-label">Pending</span>
            <div className="rad-req-card-icon" style={{ background: '#fef3c7', color: '#b45309' }}>
              <Clock size={15} />
            </div>
          </div>
          <div className="rad-req-card-value" style={{ color: '#b45309' }}>{summary.pendingRequests || 0}</div>
          <span className="rad-req-card-sub">Awaiting intake review</span>
        </div>

        {/* Card 4: Scheduled */}
        <div
          className={`rad-req-card ${cardFilter === 'scheduled' ? 'active' : ''}`}
          onClick={() => handleCardClick('scheduled')}
          title="Click to filter scheduled requests"
        >
          <div className="rad-req-card-top">
            <span className="rad-req-card-label">Scheduled</span>
            <div className="rad-req-card-icon" style={{ background: '#e0f2fe', color: '#0369a1' }}>
              <Calendar size={15} />
            </div>
          </div>
          <div className="rad-req-card-value" style={{ color: '#0369a1' }}>{summary.scheduledRequests || 0}</div>
          <span className="rad-req-card-sub">Slots booked on calendar</span>
        </div>

        {/* Card 5: In Progress */}
        <div
          className={`rad-req-card ${cardFilter === 'inProgress' ? 'active' : ''}`}
          onClick={() => handleCardClick('inProgress')}
          title="Click to filter studies in progress"
        >
          <div className="rad-req-card-top">
            <span className="rad-req-card-label">In Progress</span>
            <div className="rad-req-card-icon" style={{ background: '#fae8ff', color: '#86198f' }}>
              <Activity size={15} />
            </div>
          </div>
          <div className="rad-req-card-value" style={{ color: '#86198f' }}>{summary.inProgressRequests || 0}</div>
          <span className="rad-req-card-sub">Scanning / Prep queue</span>
        </div>

        {/* Card 6: Completed */}
        <div
          className={`rad-req-card ${cardFilter === 'completed' ? 'active' : ''}`}
          onClick={() => handleCardClick('completed')}
          title="Click to filter completed studies"
        >
          <div className="rad-req-card-top">
            <span className="rad-req-card-label">Completed</span>
            <div className="rad-req-card-icon" style={{ background: '#dcfce7', color: '#15803d' }}>
              <CheckCircle2 size={15} />
            </div>
          </div>
          <div className="rad-req-card-value" style={{ color: '#15803d' }}>{summary.completedRequests || 0}</div>
          <span className="rad-req-card-sub">Scanned or verified</span>
        </div>

        {/* Card 7: Pending Assignments */}
        <div
          className={`rad-req-card ${cardFilter === 'pendingAssignments' ? 'active' : ''}`}
          onClick={() => handleCardClick('pendingAssignments')}
          title="Click to filter studies lacking tech or radiologist assignment"
        >
          <div className="rad-req-card-top">
            <span className="rad-req-card-label">Unassigned</span>
            <div className="rad-req-card-icon" style={{ background: '#fee2e2', color: '#b91c1c' }}>
              <UserCheck size={15} />
            </div>
          </div>
          <div className="rad-req-card-value" style={{ color: '#b91c1c' }}>{summary.pendingAssignments || 0}</div>
          <span className="rad-req-card-sub">Needs staff assignment</span>
        </div>

        {/* Card 8: Urgent / Priority */}
        <div
          className={`rad-req-card ${cardFilter === 'urgent' ? 'active' : ''}`}
          onClick={() => handleCardClick('urgent')}
          title="Click to filter STAT, Emergency & Urgent requests"
        >
          <div className="rad-req-card-top">
            <span className="rad-req-card-label">Urgent / STAT</span>
            <div className="rad-req-card-icon" style={{ background: '#ffedd5', color: '#c2410c' }}>
              <AlertTriangle size={15} />
            </div>
          </div>
          <div className="rad-req-card-value" style={{ color: '#c2410c' }}>{summary.urgentRequests || 0}</div>
          <span className="rad-req-card-sub">High clinical priority</span>
        </div>

        {/* Card 9: Cancelled */}
        <div
          className={`rad-req-card ${cardFilter === 'cancelled' ? 'active' : ''}`}
          onClick={() => handleCardClick('cancelled')}
          title="Click to filter cancelled or rejected requests"
        >
          <div className="rad-req-card-top">
            <span className="rad-req-card-label">Cancelled</span>
            <div className="rad-req-card-icon" style={{ background: '#f1f5f9', color: '#64748b' }}>
              <XCircle size={15} />
            </div>
          </div>
          <div className="rad-req-card-value" style={{ color: '#64748b' }}>{summary.cancelledRequests || 0}</div>
          <span className="rad-req-card-sub">With reason recorded</span>
        </div>
      </div>

      {/* ── Multi-Criteria Filter Toolbar ── */}
      <div className="rad-req-filters">
        <div className="rad-req-filter-row">
          <div style={{ flex: '1 1 280px', position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search by Request ID, Accession, Patient, Doctor, Procedure..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="lab-input"
              style={{ width: '100%', paddingLeft: '2rem' }}
            />
          </div>

          <div style={{ minWidth: '140px' }}>
            <select className="lab-select" value={modality} onChange={(e) => setModality(e.target.value)}>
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

          <div style={{ minWidth: '130px' }}>
            <select className="lab-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="">All Priorities</option>
              <option value="Routine">Routine</option>
              <option value="Urgent">Urgent</option>
              <option value="Emergency">STAT / Emergency</option>
            </select>
          </div>

          <div style={{ minWidth: '135px' }}>
            <select className="lab-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Accepted">Accepted</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Patient Ready">Patient Ready</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Report Draft">Report Draft</option>
              <option value="Report Pending Verification">Pending Verification</option>
              <option value="Verified">Verified</option>
              <option value="Released">Released</option>
              <option value="Cancelled">Cancelled</option>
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

          {(search || modality || priority || status !== 'all' || assignment !== 'all' || billingStatus !== 'all' || department || startDate || endDate || cardFilter) && (
            <button type="button" className="lab-btn lab-btn-secondary" onClick={handleResetFilters} title="Clear all active filters">
              <X size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Advanced Filters Expandable Row */}
        {showAdvancedFilters && (
          <div className="rad-req-filter-row" style={{ paddingTop: '0.65rem', borderTop: '1px solid #f1f5f9' }}>
            <div style={{ minWidth: '140px' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.2rem' }}>Staff Assignment</label>
              <select className="lab-select" value={assignment} onChange={(e) => setAssignment(e.target.value)}>
                <option value="all">All Assignments</option>
                <option value="assigned">Assigned Staff</option>
                <option value="unassigned">Unassigned Staff</option>
              </select>
            </div>

            <div style={{ minWidth: '140px' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.2rem' }}>Billing Status</label>
              <select className="lab-select" value={billingStatus} onChange={(e) => setBillingStatus(e.target.value)}>
                <option value="all">All Billing</option>
                <option value="Unbilled">Unbilled</option>
                <option value="Billed">Billed</option>
                <option value="Paid">Paid</option>
                <option value="Partially Paid">Partially Paid</option>
              </select>
            </div>

            <div style={{ minWidth: '160px' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.2rem' }}>Referring Department</label>
              <select className="lab-select" value={department} onChange={(e) => setDepartment(e.target.value)}>
                <option value="">All Departments</option>
                <option value="General Medicine">General Medicine</option>
                <option value="Orthopedics">Orthopedics</option>
                <option value="Cardiology">Cardiology</option>
                <option value="Neurology">Neurology</option>
                <option value="Pediatrics">Pediatrics</option>
                <option value="Surgery">Surgery</option>
                <option value="Oncology">Oncology</option>
                <option value="Emergency Medicine">Emergency Medicine</option>
                <option value="Obstetrics & Gynecology">OB/GYN</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.2rem' }}>Date Range (From - To)</label>
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <input
                  type="date"
                  className="lab-input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }}
                />
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>to</span>
                <input
                  type="date"
                  className="lab-input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.2rem' }}>Sort Orders</label>
              <select className="lab-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="-createdAt">Newest First</option>
                <option value="createdAt">Oldest First</option>
                <option value="-priority">Priority (High to Low)</option>
                <option value="patientName">Patient Name (A-Z)</option>
                <option value="modality">Modality (A-Z)</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* ── 17-Column Radiology Requests Table ── */}
      <div className="rad-req-table-wrapper">
        <div className="rad-req-table-scroll">
          {loading ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
              <RefreshCw size={30} className="animate-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
              <p style={{ fontWeight: 600 }}>Loading imaging requests from database...</p>
            </div>
          ) : requests.length === 0 ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
              <ClipboardList size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
              <p style={{ fontWeight: 700, fontSize: '1rem', color: '#334155' }}>No imaging requests found</p>
              <p style={{ fontSize: '0.85rem' }}>No orders match your filter criteria. Try resetting filters or creating a new referral.</p>
              <button className="lab-btn lab-btn-secondary" onClick={handleResetFilters} style={{ marginTop: '0.75rem' }}>
                Reset All Filters
              </button>
            </div>
          ) : (
            <table className="rad-req-table">
              <thead>
                <tr>
                  <th className="sortable" onClick={() => setSortBy(sortBy === '-requestId' ? 'requestId' : '-requestId')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      1. Request ID <ArrowUpDown size={11} />
                    </span>
                  </th>
                  <th>2. Patient ID</th>
                  <th className="sortable" onClick={() => setSortBy(sortBy === 'patientName' ? '-patientName' : 'patientName')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      3. Patient Name <ArrowUpDown size={11} />
                    </span>
                  </th>
                  <th>4. Age / Gender</th>
                  <th>5. Requesting Doctor</th>
                  <th>6. Department</th>
                  <th className="sortable" onClick={() => setSortBy(sortBy === 'modality' ? '-modality' : 'modality')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      7. Modality <ArrowUpDown size={11} />
                    </span>
                  </th>
                  <th>8. Requested Procedure</th>
                  <th>9. Body Part</th>
                  <th className="sortable" onClick={() => setSortBy(sortBy === '-priority' ? 'priority' : '-priority')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      10. Priority <ArrowUpDown size={11} />
                    </span>
                  </th>
                  <th className="sortable" onClick={() => setSortBy(sortBy === '-createdAt' ? 'createdAt' : '-createdAt')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      11. Request Date <ArrowUpDown size={11} />
                    </span>
                  </th>
                  <th>12. Appointment</th>
                  <th>13. Study Status</th>
                  <th>14. Assigned Tech</th>
                  <th>15. Assigned Radiologist</th>
                  <th>16. Payment / Bill</th>
                  <th style={{ textAlign: 'center' }}>17. Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((item) => {
                  const pPriority = (item.priority || 'Routine').toLowerCase();
                  const isUrgent = pPriority === 'urgent';
                  const isStat = pPriority === 'emergency' || pPriority === 'stat';

                  const aptStatus = item.appointmentStatus || (item.scheduledDate ? 'Scheduled' : 'Not Scheduled');
                  const aptClass =
                    aptStatus === 'Scheduled' ? 'rad-pill-apt-scheduled' :
                    aptStatus === 'Completed' ? 'rad-pill-apt-completed' :
                    aptStatus === 'Cancelled' ? 'rad-pill-apt-cancelled' : 'rad-pill-apt-notscheduled';

                  const billStatus = item.billingStatus || (item.bill ? item.bill.paymentStatus : 'Unbilled');
                  const billClass =
                    billStatus === 'Paid' ? 'rad-pill-bill-paid' :
                    billStatus === 'Billed' ? 'rad-pill-bill-billed' :
                    billStatus === 'Partially Paid' ? 'rad-pill-bill-partiallypaid' : 'rad-pill-bill-unbilled';

                  const techName = item.assignedTechnician
                    ? `${item.assignedTechnician.firstName || ''} ${item.assignedTechnician.lastName || ''}`.trim()
                    : item.assignedStaff?.firstName
                    ? `${item.assignedStaff.firstName} ${item.assignedStaff.lastName || ''}`.trim()
                    : null;

                  const radName = item.assignedRadiologist
                    ? `${item.assignedRadiologist.firstName || ''} ${item.assignedRadiologist.lastName || ''}`.trim()
                    : null;

                  const canEdit = !['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released', 'Cancelled'].includes(item.status);
                  const canCancel = !['Completed', 'Verified', 'Released', 'Cancelled'].includes(item.status);

                  return (
                    <tr key={item._id || item.id}>
                      {/* 1. Request ID */}
                      <td>
                        <div style={{ fontWeight: 700, color: '#0891b2', fontFamily: 'monospace', fontSize: '0.85rem' }}>
                          {item.requestId || item.reportNumber || 'RAD-PENDING'}
                        </div>
                        {item.accessionNumber && (
                          <div style={{ fontSize: '0.7rem', color: '#64748b', fontFamily: 'monospace' }}>
                            ACC: {item.accessionNumber}
                          </div>
                        )}
                      </td>

                      {/* 2. Patient ID */}
                      <td>
                        <span style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                          {item.patient?.patientId || item.patientId || 'N/A'}
                        </span>
                      </td>

                      {/* 3. Patient Name */}
                      <td>
                        <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a' }}>
                          {item.patient ? `${item.patient.firstName || ''} ${item.patient.lastName || ''}`.trim() : item.patientName || 'Unknown Patient'}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          {item.patient?.phone || item.patientType || 'OPD'}
                        </div>
                      </td>

                      {/* 4. Age / Gender */}
                      <td>
                        <span style={{ fontSize: '0.8rem', color: '#334155', whiteSpace: 'nowrap' }}>
                          {formatAgeGender(item)}
                        </span>
                      </td>

                      {/* 5. Requesting Doctor */}
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>
                          {item.doctor ? `Dr. ${item.doctor.firstName || ''} ${item.doctor.lastName || ''}`.trim() : item.doctorName || 'Attending Physician'}
                        </div>
                        {item.doctor?.specialization && (
                          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{item.doctor.specialization}</div>
                        )}
                      </td>

                      {/* 6. Department */}
                      <td>
                        <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                          {item.referringDepartment || item.department || 'Radiology'}
                        </span>
                      </td>

                      {/* 7. Modality */}
                      <td>
                        <span className="rad-badge" style={{ background: '#e0f2fe', color: '#0369a1', fontWeight: 700 }}>
                          {item.modality || 'X-Ray'}
                        </span>
                      </td>

                      {/* 8. Requested Procedure */}
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.82rem', maxWidth: '220px', whiteSpace: 'normal' }}>
                          {item.examinationName || item.studyType || 'Diagnostic Exam'}
                        </div>
                        {item.contrastRequired && (
                          <span style={{ fontSize: '0.68rem', background: '#fae8ff', color: '#86198f', padding: '0.1rem 0.35rem', borderRadius: '4px', fontWeight: 700 }}>
                            + IV Contrast
                          </span>
                        )}
                      </td>

                      {/* 9. Body Part */}
                      <td>
                        <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                          {item.bodyPart || 'General'}
                        </div>
                        {item.laterality && item.laterality !== 'Not Applicable' && (
                          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{item.laterality}</div>
                        )}
                      </td>

                      {/* 10. Clinical Priority */}
                      <td>
                        <span className={`rad-pill ${isStat ? 'rad-pill-priority-emergency' : isUrgent ? 'rad-pill-priority-urgent' : 'rad-pill-priority-routine'}`}>
                          {item.priority?.toUpperCase() || 'ROUTINE'}
                        </span>
                      </td>

                      {/* 11. Request Date */}
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.78rem', color: '#64748b' }}>
                        {item.createdAt ? new Date(item.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                      </td>

                      {/* 12. Appointment Status */}
                      <td>
                        <span className={`rad-pill ${aptClass}`}>
                          {aptStatus}
                        </span>
                      </td>

                      {/* 13. Study Status */}
                      <td>
                        <span className={`rad-badge ${
                          item.status === 'Completed' || item.status === 'Verified' || item.status === 'Released' ? 'rad-badge-completed' :
                          item.status === 'In Progress' || item.status === 'In Queue' ? 'rad-badge-in-progress' :
                          item.status === 'Scheduled' ? 'rad-badge-scheduled' :
                          item.status === 'Cancelled' || item.status === 'Rejected' ? 'rad-badge-cancelled' : 'rad-badge-pending'
                        }`}>
                          {item.status || 'Pending'}
                        </span>
                      </td>

                      {/* 14. Assigned Technician */}
                      <td>
                        {techName ? (
                          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0f172a' }}>{techName}</span>
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: '#b91c1c', background: '#fee2e2', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 700 }}>
                            Unassigned
                          </span>
                        )}
                      </td>

                      {/* 15. Assigned Radiologist */}
                      <td>
                        {radName ? (
                          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0f172a' }}>{radName}</span>
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: '#b45309', background: '#fef3c7', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 700 }}>
                            Unassigned
                          </span>
                        )}
                      </td>

                      {/* 16. Payment / Billing Status */}
                      <td>
                        <span className={`rad-pill ${billClass}`}>
                          {billStatus}
                        </span>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>
                          ${item.finalAmount !== undefined ? item.finalAmount : item.serviceCharge || 0}
                        </div>
                      </td>

                      {/* 17. Actions */}
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center' }}>
                          {/* View */}
                          <button
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => handleInspect(item)}
                            title="Inspect complete referral details"
                          >
                            <Eye size={13} />
                          </button>

                          {/* Edit */}
                          {canEdit && (
                            <button
                              className="lab-btn lab-btn-sm lab-btn-secondary"
                              onClick={() => handleOpenEdit(item)}
                              title="Edit clinical details"
                            >
                              <Edit size={13} />
                            </button>
                          )}

                          {/* Schedule */}
                          {item.status === 'Pending' && (
                            <button
                              className="lab-btn lab-btn-sm lab-btn-primary"
                              style={{ background: '#0891b2', borderColor: '#0e7490', color: '#fff' }}
                              onClick={() => onNavigateTab && onNavigateTab('scheduling', item)}
                              title="Handover to Appointments & Scheduling"
                            >
                              <Calendar size={13} />
                            </button>
                          )}

                          {/* Assign */}
                          <button
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => handleOpenAssign(item)}
                            title="Assign technician or radiologist"
                          >
                            <UserCheck size={13} />
                          </button>

                          {/* Bill */}
                          {billStatus === 'Unbilled' && (
                            <button
                              className="lab-btn lab-btn-sm lab-btn-secondary"
                              onClick={() => handleCreateInvoice(item)}
                              title="Generate billing invoice"
                            >
                              <DollarSign size={13} />
                            </button>
                          )}

                          {/* Cancel */}
                          {canCancel && (
                            <button
                              className="lab-btn lab-btn-sm lab-btn-danger"
                              onClick={() => {
                                setCancelModalItem(item);
                                setCancelReason('');
                              }}
                              title="Cancel referral order"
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

        {/* ── Table Footer & Pagination ── */}
        <div style={{ padding: '0.75rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid #e2e8f0', background: '#f8fafc', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Showing <strong>{requests.length > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0}</strong> - <strong>{Math.min(pagination.page * pagination.limit, pagination.total)}</strong> of <strong>{pagination.total}</strong> imaging requests
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#64748b' }}>
              <span>Rows per page:</span>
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

      {/* ─────────────────────────────────────────────────────────────
          CREATE NEW IMAGING REQUEST MODAL (6 STRUCTURED SECTIONS)
          ───────────────────────────────────────────────────────────── */}
      {showCreateModal && (
        <div className="lab-modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="lab-modal" style={{ maxWidth: '820px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.5rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                  Create Diagnostic Imaging Request
                </h3>
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                  Complete all 6 structured sections for radiology referral, scheduling, and billing
                </p>
              </div>
              <button className="lab-btn-icon" onClick={() => setShowCreateModal(false)}>
                <X size={20} />
              </button>
            </div>

            {/* Stepper Header Navigation */}
            <div className="rad-modal-stepper">
              <button
                type="button"
                className={`rad-modal-step-btn ${activeCreateStep === 1 ? 'active' : ''}`}
                onClick={() => setActiveCreateStep(1)}
              >
                <span className="rad-step-num">1</span>
                <span>Patient Info</span>
              </button>
              <button
                type="button"
                className={`rad-modal-step-btn ${activeCreateStep === 2 ? 'active' : ''}`}
                onClick={() => setActiveCreateStep(2)}
              >
                <span className="rad-step-num">2</span>
                <span>Doctor & Dept</span>
              </button>
              <button
                type="button"
                className={`rad-modal-step-btn ${activeCreateStep === 3 ? 'active' : ''}`}
                onClick={() => setActiveCreateStep(3)}
              >
                <span className="rad-step-num">3</span>
                <span>Procedure Details</span>
              </button>
              <button
                type="button"
                className={`rad-modal-step-btn ${activeCreateStep === 4 ? 'active' : ''}`}
                onClick={() => setActiveCreateStep(4)}
              >
                <span className="rad-step-num">4</span>
                <span>Priority & Slot</span>
              </button>
              <button
                type="button"
                className={`rad-modal-step-btn ${activeCreateStep === 5 ? 'active' : ''}`}
                onClick={() => setActiveCreateStep(5)}
              >
                <span className="rad-step-num">5</span>
                <span>Attachments ({createForm.attachments.length})</span>
              </button>
              <button
                type="button"
                className={`rad-modal-step-btn ${activeCreateStep === 6 ? 'active' : ''}`}
                onClick={() => setActiveCreateStep(6)}
              >
                <span className="rad-step-num">6</span>
                <span>Billing (${createForm.finalAmount})</span>
              </button>
            </div>

            <form onSubmit={handleCreateRequest}>
              <div className="lab-modal-body" style={{ maxHeight: '65vh', overflowY: 'auto', padding: '1.25rem 1.5rem' }}>
                {createError && (
                  <div className="lab-alert-banner lab-alert-banner-error" style={{ marginBottom: '1rem' }}>
                    <AlertCircle size={16} />
                    <span>{createError}</span>
                  </div>
                )}

                {/* ── SECTION 1: Patient Information ── */}
                {activeCreateStep === 1 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">1</span>
                      <span>Section 1: Patient Demographics & Encounters</span>
                    </div>

                    {/* Live Patient Search Input */}
                    <div style={{ position: 'relative', marginBottom: '1rem' }}>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.3rem' }}>
                        Search Registered Patient (Name, Patient ID, Phone)
                      </label>
                      <div style={{ position: 'relative' }}>
                        <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                        <input
                          type="text"
                          placeholder="Type at least 2 characters to search existing patients..."
                          value={patientSearchQuery}
                          onChange={(e) => setPatientSearchQuery(e.target.value)}
                          className="lab-input"
                          style={{ width: '100%', paddingLeft: '2rem' }}
                        />
                        {searchingPatients && (
                          <RefreshCw size={14} className="animate-spin" style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: '#0891b2' }} />
                        )}
                      </div>

                      {/* Search Results Dropdown */}
                      {patientSearchResults.length > 0 && (
                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10, background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', maxHeight: '200px', overflowY: 'auto', marginTop: '4px' }}>
                          {patientSearchResults.map((p) => (
                            <div
                              key={p._id}
                              onClick={() => handleSelectPatient(p)}
                              style={{ padding: '0.65rem 0.85rem', cursor: 'pointer', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = '#f0fdfa')}
                              onMouseLeave={(e) => (e.currentTarget.style.background = '#ffffff')}
                            >
                              <div>
                                <strong style={{ fontSize: '0.85rem' }}>{p.firstName} {p.lastName}</strong>
                                <span style={{ fontSize: '0.75rem', color: '#64748b', marginLeft: '0.5rem' }}>
                                  ID: {p.patientId || 'N/A'} • {p.gender || 'N/A'}
                                </span>
                              </div>
                              <span style={{ fontSize: '0.75rem', color: '#0891b2' }}>{p.phone || p.email}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Patient Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Eleanor Vance"
                          className="lab-input"
                          value={createForm.patientName}
                          onChange={(e) => setCreateForm({ ...createForm, patientName: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Hospital Patient ID / MRN
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. PAT-2026-0042"
                          className="lab-input"
                          value={createForm.patientId}
                          onChange={(e) => setCreateForm({ ...createForm, patientId: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.85rem', marginBottom: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Gender
                        </label>
                        <select
                          className="lab-select"
                          value={createForm.patientGender}
                          onChange={(e) => setCreateForm({ ...createForm, patientGender: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Age (Years)
                        </label>
                        <input
                          type="number"
                          placeholder="45"
                          className="lab-input"
                          value={createForm.patientAge}
                          onChange={(e) => setCreateForm({ ...createForm, patientAge: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Contact Phone
                        </label>
                        <input
                          type="text"
                          placeholder="+1 555-0142"
                          className="lab-input"
                          value={createForm.patientPhone}
                          onChange={(e) => setCreateForm({ ...createForm, patientPhone: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Patient Encounter Type
                        </label>
                        <select
                          className="lab-select"
                          value={createForm.patientType}
                          onChange={(e) => setCreateForm({ ...createForm, patientType: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="OPD">Outpatient (OPD)</option>
                          <option value="IPD">Inpatient (IPD - Ward / ICU)</option>
                          <option value="Emergency">Emergency (ER)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Admission / Bed Reference (if IPD)
                        </label>
                        <input
                          type="text"
                          placeholder="Ward 4B - Bed 12"
                          className="lab-input"
                          value={createForm.admission}
                          onChange={(e) => setCreateForm({ ...createForm, admission: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ── SECTION 2: Requesting Doctor Information ── */}
                {activeCreateStep === 2 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">2</span>
                      <span>Section 2: Requesting Physician & Referring Clinical Specialty</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Referring Doctor *
                        </label>
                        <select
                          className="lab-select"
                          value={createForm.doctor}
                          onChange={(e) => {
                            const doc = doctorsList.find((d) => d._id === e.target.value);
                            setCreateForm({
                              ...createForm,
                              doctor: e.target.value,
                              department: doc?.department || createForm.department,
                            });
                          }}
                          style={{ width: '100%' }}
                        >
                          <option value="">Select Referring Doctor</option>
                          {doctorsList.map((doc) => (
                            <option key={doc._id} value={doc._id}>
                              Dr. {doc.firstName} {doc.lastName} ({doc.specialization || doc.department || 'Doctor'})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Referring Department
                        </label>
                        <select
                          className="lab-select"
                          value={createForm.department}
                          onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="General Medicine">General Medicine</option>
                          <option value="Orthopedics">Orthopedics</option>
                          <option value="Cardiology">Cardiology</option>
                          <option value="Neurology">Neurology</option>
                          <option value="Pediatrics">Pediatrics</option>
                          <option value="General Surgery">General Surgery</option>
                          <option value="Oncology">Oncology</option>
                          <option value="Emergency Medicine">Emergency Medicine</option>
                          <option value="Pulmonology">Pulmonology</option>
                          <option value="Gastroenterology">Gastroenterology</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                        Provisional Diagnosis / Working Impression
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Suspected Right Lobar Pneumonia / Rule out Pleural Effusion"
                        className="lab-input"
                        value={createForm.provisionalDiagnosis}
                        onChange={(e) => setCreateForm({ ...createForm, provisionalDiagnosis: e.target.value })}
                        style={{ width: '100%' }}
                      />
                    </div>
                  </div>
                )}

                {/* ── SECTION 3: Imaging Procedure Details ── */}
                {activeCreateStep === 3 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">3</span>
                      <span>Section 3: Imaging Procedure Details & Modality Catalog</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.85rem', marginBottom: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Imaging Modality *
                        </label>
                        <select
                          className="lab-select"
                          value={createForm.modality}
                          onChange={(e) => setCreateForm({ ...createForm, modality: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="X-Ray">X-Ray (CR / DR)</option>
                          <option value="CT Scan">CT Scan</option>
                          <option value="MRI">Magnetic Resonance (MRI)</option>
                          <option value="Ultrasound">Ultrasound (US)</option>
                          <option value="Mammography">Mammography</option>
                          <option value="Fluoroscopy">Fluoroscopy</option>
                          <option value="PET-CT">PET-CT</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Select from Standard Procedure Catalog (Auto-Fills Details & Price)
                        </label>
                        <select
                          className="lab-select"
                          onChange={(e) => handleProcedureSelect(e.target.value)}
                          style={{ width: '100%' }}
                        >
                          <option value="">-- Choose Procedure from Hospital Catalog --</option>
                          {modalityProcedures.map((proc) => (
                            <option key={proc.code} value={proc.code}>
                              {proc.name} (${proc.charge})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.85rem', marginBottom: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Procedure / Examination Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Chest X-Ray PA & Lateral View"
                          className="lab-input"
                          value={createForm.examinationName}
                          onChange={(e) => setCreateForm({ ...createForm, examinationName: e.target.value, studyType: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Body Part / Region
                        </label>
                        <input
                          type="text"
                          placeholder="Chest, Knee, Brain"
                          className="lab-input"
                          value={createForm.bodyPart}
                          onChange={(e) => setCreateForm({ ...createForm, bodyPart: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Laterality
                        </label>
                        <select
                          className="lab-select"
                          value={createForm.laterality}
                          onChange={(e) => setCreateForm({ ...createForm, laterality: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="Not Applicable">Not Applicable</option>
                          <option value="Left">Left</option>
                          <option value="Right">Right</option>
                          <option value="Bilateral">Bilateral</option>
                        </select>
                      </div>
                    </div>

                    {/* IV Contrast Toggle */}
                    <div style={{ background: '#f8fafc', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>Intravenous (IV) Contrast Required?</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Requires renal profile review (Serum Creatinine / eGFR check)</div>
                      </div>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={createForm.contrastRequired}
                          onChange={(e) => setCreateForm({ ...createForm, contrastRequired: e.target.checked })}
                          style={{ width: '18px', height: '18px', accentColor: '#0891b2' }}
                        />
                        <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{createForm.contrastRequired ? 'Yes (Contrast Required)' : 'No (Non-Contrast)'}</span>
                      </label>
                    </div>

                    <div style={{ marginBottom: '0.85rem' }}>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                        Clinical Indication / Reason for Examination
                      </label>
                      <textarea
                        rows={2}
                        className="lab-textarea"
                        placeholder="Persistent productive cough for 3 weeks, low grade fever, dyspnea on exertion..."
                        value={createForm.clinicalIndication}
                        onChange={(e) => setCreateForm({ ...createForm, clinicalIndication: e.target.value })}
                        style={{ width: '100%' }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Medical History & Comorbidities
                        </label>
                        <textarea
                          rows={2}
                          className="lab-textarea"
                          placeholder="Asthma, diabetic, pacemaker check, prior surgeries..."
                          value={createForm.clinicalHistory}
                          onChange={(e) => setCreateForm({ ...createForm, clinicalHistory: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Special Instructions & Implant Safety
                        </label>
                        <textarea
                          rows={2}
                          className="lab-textarea"
                          placeholder="Wheelchair bound, metallic dental bridge, claustrophobia alert..."
                          value={createForm.specialInstructions}
                          onChange={(e) => setCreateForm({ ...createForm, specialInstructions: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ── SECTION 4: Priority & Scheduling Requirements ── */}
                {activeCreateStep === 4 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">4</span>
                      <span>Section 4: Clinical Priority & Scheduling Slot Requirements</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.85rem', marginBottom: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Clinical Priority *
                        </label>
                        <select
                          className="lab-select"
                          value={createForm.priority}
                          onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="Routine">Routine (Elective / Next Available)</option>
                          <option value="Urgent">Urgent (Within 24 Hours)</option>
                          <option value="Emergency">STAT / Emergency (Immediate)</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Requested Scan Date
                        </label>
                        <input
                          type="date"
                          className="lab-input"
                          value={createForm.requestedDate}
                          onChange={(e) => setCreateForm({ ...createForm, requestedDate: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Preferred Time Window
                        </label>
                        <select
                          className="lab-select"
                          value={createForm.preferredTime}
                          onChange={(e) => setCreateForm({ ...createForm, preferredTime: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="Morning (08:00 - 12:00)">Morning (08:00 - 12:00)</option>
                          <option value="Afternoon (12:00 - 16:00)">Afternoon (12:00 - 16:00)</option>
                          <option value="Evening (16:00 - 20:00)">Evening (16:00 - 20:00)</option>
                          <option value="Immediate / STAT">Immediate / STAT</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Patient Preparation Instructions
                        </label>
                        <textarea
                          rows={2}
                          className="lab-textarea"
                          placeholder="e.g. Fasting 4-6 hours prior to scan, drink 1L water for full bladder..."
                          value={createForm.specialPreparationInstructions}
                          onChange={(e) => setCreateForm({ ...createForm, specialPreparationInstructions: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Scheduling Notes for Reception / Dispatch
                        </label>
                        <textarea
                          rows={2}
                          className="lab-textarea"
                          placeholder="e.g. Requires transport orderly from 3rd floor..."
                          value={createForm.schedulingNotes}
                          onChange={(e) => setCreateForm({ ...createForm, schedulingNotes: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ── SECTION 5: Attachments ── */}
                {activeCreateStep === 5 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">5</span>
                      <span>Section 5: Clinical Documentation & Prior Scans Attachments</span>
                    </div>

                    {/* Upload Dropzone */}
                    <div style={{ border: '2px dashed #cbd5e1', borderRadius: '10px', padding: '1.5rem', textAlign: 'center', background: '#f8fafc', marginBottom: '1rem' }}>
                      <UploadCloud size={32} style={{ color: '#0891b2', margin: '0 auto 0.5rem' }} />
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0f172a' }}>
                        Upload Physician Order Slips, Creatinine Reports, or Prior Imaging
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.85rem' }}>
                        Supported formats: PDF, PNG, JPG, JPEG (Max 5MB each)
                      </div>
                      <label className="lab-btn lab-btn-primary" style={{ background: '#0891b2', borderColor: '#0e7490', cursor: 'pointer', display: 'inline-flex' }}>
                        <Paperclip size={14} />
                        <span>{uploadingAttachment ? 'Uploading...' : 'Choose File to Upload'}</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          onChange={handleFileUpload}
                          disabled={uploadingAttachment}
                          style={{ display: 'none' }}
                        />
                      </label>
                    </div>

                    {/* Attachments List */}
                    {createForm.attachments.length === 0 ? (
                      <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '0.82rem', padding: '1rem' }}>
                        No files attached yet. Attachments are optional but recommended for contrast or complex studies.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {createForm.attachments.map((file, idx) => (
                          <div
                            key={idx}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0.85rem', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <FileText size={16} style={{ color: '#0891b2' }} />
                              <div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0f172a' }}>{file.name}</div>
                                <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                                  {(file.size / 1024).toFixed(1)} KB • {file.fileType}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="lab-btn-icon"
                              onClick={() => handleRemoveAttachment(idx)}
                              style={{ color: '#ef4444' }}
                              title="Remove file"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ── SECTION 6: Billing Information ── */}
                {activeCreateStep === 6 && (
                  <div>
                    <div className="rad-section-header">
                      <span className="rad-step-num">6</span>
                      <span>Section 6: Service Tariff, Discounts & Billing Integration</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.85rem', marginBottom: '1rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Standard Service Charge ($)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="lab-input"
                          value={createForm.serviceCharge}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setCreateForm({
                              ...createForm,
                              serviceCharge: val,
                              finalAmount: Math.max(0, val - createForm.discount),
                            });
                          }}
                          style={{ width: '100%' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Authorized Discount ($)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="lab-input"
                          value={createForm.discount}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setCreateForm({
                              ...createForm,
                              discount: val,
                              finalAmount: Math.max(0, createForm.serviceCharge - val),
                            });
                          }}
                          style={{ width: '100%' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Final Payable Amount ($)
                        </label>
                        <input
                          type="number"
                          disabled
                          className="lab-input"
                          value={createForm.finalAmount}
                          style={{ width: '100%', background: '#f8fafc', fontWeight: 700, color: '#0891b2' }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '1rem' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Initial Billing Status
                        </label>
                        <select
                          className="lab-select"
                          value={createForm.billingStatus}
                          onChange={(e) => setCreateForm({ ...createForm, billingStatus: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="Unbilled">Unbilled (Create Bill Later)</option>
                          <option value="Billed">Billed (Pending Payment)</option>
                          <option value="Paid">Prepaid / Paid</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          Invoice / Pre-Authorization Reference
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. INS-AUTH-98124"
                          className="lab-input"
                          value={createForm.invoiceReference}
                          onChange={(e) => setCreateForm({ ...createForm, invoiceReference: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>

                    <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', padding: '0.85rem', borderRadius: '8px', fontSize: '0.8rem', color: '#0f766e' }}>
                      <strong>Ready to submit:</strong> Creating this order generates a formal diagnostic imaging request record with unique request ID, clinical indication, and logs an initial audit event in the electronic medical history.
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Navigation Footer */}
              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  {activeCreateStep > 1 && (
                    <button
                      type="button"
                      className="lab-btn lab-btn-secondary"
                      onClick={() => setActiveCreateStep((s) => s - 1)}
                    >
                      <ChevronLeft size={14} />
                      <span>Back to Step {activeCreateStep - 1}</span>
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="lab-btn lab-btn-secondary"
                    onClick={() => setShowCreateModal(false)}
                    disabled={submittingCreate}
                  >
                    Cancel
                  </button>

                  {activeCreateStep < 6 ? (
                    <button
                      type="button"
                      className="lab-btn lab-btn-primary"
                      style={{ background: '#0891b2', borderColor: '#0e7490' }}
                      onClick={() => setActiveCreateStep((s) => s + 1)}
                    >
                      <span>Next Step ({activeCreateStep + 1}/6)</span>
                      <ChevronRight size={14} />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="lab-btn lab-btn-primary"
                      style={{ background: '#0891b2', borderColor: '#0e7490' }}
                      disabled={submittingCreate}
                    >
                      {submittingCreate ? 'Submitting Referral...' : 'Submit Imaging Request'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          INSPECT FULL REQUEST DETAILS MODAL / DRAWER
          ───────────────────────────────────────────────────────────── */}
      {inspectItem && (
        <div className="lab-modal-overlay" onClick={() => setInspectItem(null)}>
          <div className="lab-modal" style={{ maxWidth: '780px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.5rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
                    Imaging Request: {inspectItem.requestId || inspectItem.reportNumber || 'N/A'}
                  </h3>
                  <span className="rad-badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                    {inspectItem.modality}
                  </span>
                  <span className={`rad-pill ${inspectItem.priority === 'Emergency' ? 'rad-pill-priority-emergency' : inspectItem.priority === 'Urgent' ? 'rad-pill-priority-urgent' : 'rad-pill-priority-routine'}`}>
                    {inspectItem.priority?.toUpperCase()}
                  </span>
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Accession #{inspectItem.accessionNumber || 'PENDING'} • Status: <strong>{inspectItem.status}</strong>
                </div>
              </div>
              <button className="lab-btn-icon" onClick={() => setInspectItem(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="lab-modal-body" style={{ maxHeight: '70vh', overflowY: 'auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {inspectLoading && (
                <div style={{ padding: '1rem', textAlign: 'center', color: '#0891b2' }}>
                  <RefreshCw size={20} className="animate-spin" style={{ margin: '0 auto' }} />
                </div>
              )}

              {/* Patient Card */}
              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>Patient Information</span>
                    <h4 style={{ margin: '0.2rem 0', fontSize: '1.05rem', fontWeight: 800 }}>
                      {inspectItem.patient ? `${inspectItem.patient.firstName || ''} ${inspectItem.patient.lastName || ''}`.trim() : inspectItem.patientName || 'Unknown Patient'}
                    </h4>
                    <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                      MRN: <strong>{inspectItem.patient?.patientId || inspectItem.patientId || 'N/A'}</strong> • Demographics: {formatAgeGender(inspectItem)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '0.8rem', color: '#64748b' }}>
                    <div>Type: <strong>{inspectItem.patientType || 'OPD'}</strong></div>
                    {inspectItem.admission && <div>Ref: {inspectItem.admission}</div>}
                    {inspectItem.patient?.phone && <div>Phone: {inspectItem.patient.phone}</div>}
                  </div>
                </div>
              </div>

              {/* Clinical Referral Details */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Requesting Physician</span>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, marginTop: '0.2rem' }}>
                    {inspectItem.doctor ? `Dr. ${inspectItem.doctor.firstName} ${inspectItem.doctor.lastName}` : inspectItem.doctorName || 'Attending Physician'}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Dept: {inspectItem.referringDepartment || inspectItem.department || 'Radiology'}
                  </div>
                  {inspectItem.provisionalDiagnosis && (
                    <div style={{ fontSize: '0.78rem', color: '#0f172a', marginTop: '0.4rem' }}>
                      <strong>Working Dx:</strong> {inspectItem.provisionalDiagnosis}
                    </div>
                  )}
                </div>

                <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Procedure Specification</span>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, marginTop: '0.2rem' }}>
                    {inspectItem.examinationName || inspectItem.studyType}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Region: {inspectItem.bodyPart || 'General'} {inspectItem.laterality ? `• ${inspectItem.laterality}` : ''}
                  </div>
                  <div style={{ fontSize: '0.78rem', marginTop: '0.4rem' }}>
                    Contrast: <strong>{inspectItem.contrastRequired ? 'Yes (IV Contrast)' : 'No'}</strong>
                  </div>
                </div>
              </div>

              {/* Indications & Notes */}
              {inspectItem.clinicalIndication && (
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>Clinical Indication</div>
                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', fontSize: '0.82rem', border: '1px solid #e2e8f0' }}>
                    {inspectItem.clinicalIndication}
                  </div>
                </div>
              )}

              {(inspectItem.clinicalHistory || inspectItem.specialInstructions) && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                  {inspectItem.clinicalHistory && (
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>Medical History</div>
                      <div style={{ background: '#f8fafc', padding: '0.65rem', borderRadius: '6px', fontSize: '0.8rem', border: '1px solid #e2e8f0' }}>
                        {inspectItem.clinicalHistory}
                      </div>
                    </div>
                  )}
                  {inspectItem.specialInstructions && (
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>Special Instructions</div>
                      <div style={{ background: '#f8fafc', padding: '0.65rem', borderRadius: '6px', fontSize: '0.8rem', border: '1px solid #e2e8f0' }}>
                        {inspectItem.specialInstructions}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Assigned Staff & Billing Details */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Assigned Staff</span>
                  <div style={{ fontSize: '0.82rem', marginTop: '0.35rem' }}>
                    Technician: <strong>{inspectItem.assignedTechnician ? `${inspectItem.assignedTechnician.firstName || ''} ${inspectItem.assignedTechnician.lastName || ''}`.trim() : 'Unassigned'}</strong>
                  </div>
                  <div style={{ fontSize: '0.82rem', marginTop: '0.25rem' }}>
                    Radiologist: <strong>{inspectItem.assignedRadiologist ? `${inspectItem.assignedRadiologist.firstName || ''} ${inspectItem.assignedRadiologist.lastName || ''}`.trim() : 'Unassigned'}</strong>
                  </div>
                </div>

                <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Financial & Billing</span>
                  <div style={{ fontSize: '0.82rem', marginTop: '0.35rem' }}>
                    Status: <strong style={{ color: inspectItem.billingStatus === 'Paid' ? '#166534' : '#854d0e' }}>{inspectItem.billingStatus || 'Unbilled'}</strong>
                  </div>
                  <div style={{ fontSize: '0.82rem', marginTop: '0.25rem' }}>
                    Amount: <strong>${inspectItem.finalAmount !== undefined ? inspectItem.finalAmount : inspectItem.serviceCharge || 0}</strong>
                    {inspectItem.discount > 0 && <span style={{ fontSize: '0.75rem', color: '#16a34a', marginLeft: '0.4rem' }}>(${inspectItem.discount} off)</span>}
                  </div>
                </div>
              </div>

              {/* Attachments Section */}
              {inspectItem.attachments && inspectItem.attachments.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.4rem' }}>
                    Attached Documents ({inspectItem.attachments.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {inspectItem.attachments.map((att, i) => (
                      <div
                        key={i}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}>
                          <FileText size={15} style={{ color: '#0891b2' }} />
                          <span>{att.name}</span>
                        </div>
                        {att.url && (
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontSize: '0.75rem', color: '#0891b2', fontWeight: 600, textDecoration: 'none' }}
                          >
                            View File
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Request Activity History Timeline */}
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.65rem' }}>
                  Request Activity & Audit Timeline
                </div>
                {inspectItem.activityHistory && inspectItem.activityHistory.length > 0 ? (
                  <div className="rad-timeline">
                    {inspectItem.activityHistory.map((act, idx) => (
                      <div key={idx} className="rad-timeline-item">
                        <div className="rad-timeline-dot" />
                        <div className="rad-timeline-content">
                          <div className="rad-timeline-meta">
                            <strong>{act.action?.replace(/_/g, ' ')}</strong>
                            <span>{act.changedAt ? new Date(act.changedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}</span>
                          </div>
                          <div>{act.notes || act.reason || 'Event logged'}</div>
                          {act.changedBy && (
                            <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
                              By: {act.changedBy.firstName || ''} {act.changedBy.lastName || ''} ({act.changedBy.roleName || 'Staff'})
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic' }}>
                    Created on {new Date(inspectItem.createdAt).toLocaleDateString()}. Initial referral recorded.
                  </div>
                )}
              </div>
            </div>

            <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between' }}>
              <div>
                {inspectItem.billingStatus === 'Unbilled' && (
                  <button
                    className="lab-btn lab-btn-secondary"
                    onClick={() => {
                      const item = inspectItem;
                      setInspectItem(null);
                      handleCreateInvoice(item);
                    }}
                  >
                    <DollarSign size={14} />
                    <span>Generate Bill</span>
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="lab-btn lab-btn-secondary" onClick={() => setInspectItem(null)}>
                  Close
                </button>
                {inspectItem.status === 'Pending' && (
                  <button
                    className="lab-btn lab-btn-primary"
                    style={{ background: '#0891b2', borderColor: '#0e7490' }}
                    onClick={() => {
                      const item = inspectItem;
                      setInspectItem(null);
                      onNavigateTab && onNavigateTab('scheduling', item);
                    }}
                  >
                    <Calendar size={14} />
                    <span>Proceed to Schedule</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          EDIT REQUEST MODAL
          ───────────────────────────────────────────────────────────── */}
      {editItem && (
        <div className="lab-modal-overlay" onClick={() => setEditItem(null)}>
          <div className="lab-modal" style={{ maxWidth: '640px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  Edit Imaging Request: {editItem.requestId || ''}
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Update clinical indications or priority with audit tracking
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setEditItem(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit}>
              <div className="lab-modal-body" style={{ maxHeight: '65vh', overflowY: 'auto', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {editError && (
                  <div className="lab-alert-banner lab-alert-banner-error">
                    <AlertCircle size={16} />
                    <span>{editError}</span>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Procedure Name
                    </label>
                    <input
                      type="text"
                      className="lab-input"
                      value={editForm.examinationName}
                      onChange={(e) => setEditForm({ ...editForm, examinationName: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Clinical Priority
                    </label>
                    <select
                      className="lab-select"
                      value={editForm.priority}
                      onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                      style={{ width: '100%' }}
                    >
                      <option value="Routine">Routine</option>
                      <option value="Urgent">Urgent</option>
                      <option value="Emergency">STAT / Emergency</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Body Part / Anatomical Region
                    </label>
                    <input
                      type="text"
                      className="lab-input"
                      value={editForm.bodyPart}
                      onChange={(e) => setEditForm({ ...editForm, bodyPart: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                      Laterality
                    </label>
                    <select
                      className="lab-select"
                      value={editForm.laterality}
                      onChange={(e) => setEditForm({ ...editForm, laterality: e.target.value })}
                      style={{ width: '100%' }}
                    >
                      <option value="Not Applicable">Not Applicable</option>
                      <option value="Left">Left</option>
                      <option value="Right">Right</option>
                      <option value="Bilateral">Bilateral</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Clinical Indication / Referral Reason
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    value={editForm.clinicalIndication}
                    onChange={(e) => setEditForm({ ...editForm, clinicalIndication: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Special Referral Instructions
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    value={editForm.specialInstructions}
                    onChange={(e) => setEditForm({ ...editForm, specialInstructions: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                <div style={{ background: '#fef3c7', padding: '0.75rem', borderRadius: '8px', border: '1px solid #fde68a' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#92400e', display: 'block', marginBottom: '0.3rem' }}>
                    Clinical Reason for Modification * (Required for Audit Trail)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Physician modified requested views following physical exam"
                    className="lab-input"
                    value={editForm.editReason}
                    onChange={(e) => setEditForm({ ...editForm, editReason: e.target.value })}
                    style={{ width: '100%', background: '#ffffff' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem' }}>
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setEditItem(null)} disabled={submittingEdit}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#0891b2', borderColor: '#0e7490' }} disabled={submittingEdit}>
                  {submittingEdit ? 'Saving Changes...' : 'Save & Record Audit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          ASSIGN STAFF MODAL (TECHNICIAN & RADIOLOGIST)
          ───────────────────────────────────────────────────────────── */}
      {assignItem && (
        <div className="lab-modal-overlay" onClick={() => setAssignItem(null)}>
          <div className="lab-modal" style={{ maxWidth: '500px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  Assign Radiology Staff
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {assignItem.requestId} • {assignItem.examinationName}
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setAssignItem(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveAssign}>
              <div className="lab-modal-body" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Assigned Imaging Technologist
                  </label>
                  <select
                    className="lab-select"
                    value={assignForm.assignedTechnician}
                    onChange={(e) => setAssignForm({ ...assignForm, assignedTechnician: e.target.value })}
                    style={{ width: '100%' }}
                  >
                    <option value="">-- Select Technologist --</option>
                    {(techniciansList.length > 0 ? techniciansList : staffList).map((st) => (
                      <option key={st._id} value={st._id}>
                        {st.firstName} {st.lastName} ({st.roleName || st.department || 'Staff'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Assigned Reporting Radiologist
                  </label>
                  <select
                    className="lab-select"
                    value={assignForm.assignedRadiologist}
                    onChange={(e) => setAssignForm({ ...assignForm, assignedRadiologist: e.target.value })}
                    style={{ width: '100%' }}
                  >
                    <option value="">-- Select Radiologist --</option>
                    {(radiologistsList.length > 0 ? radiologistsList : staffList).map((st) => (
                      <option key={st._id} value={st._id}>
                        Dr. {st.firstName} {st.lastName} ({st.specialization || 'Radiologist'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                    Assignment / Handover Notes
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    placeholder="Instructions regarding scan timing, protocol selection, or priority..."
                    value={assignForm.notes}
                    onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem' }}>
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setAssignItem(null)} disabled={submittingAssign}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#0891b2', borderColor: '#0e7490' }} disabled={submittingAssign}>
                  {submittingAssign ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          CANCEL REQUEST MODAL (MANDATORY REASON)
          ───────────────────────────────────────────────────────────── */}
      {cancelModalItem && (
        <div className="lab-modal-overlay" onClick={() => setCancelModalItem(null)}>
          <div className="lab-modal" style={{ maxWidth: '460px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#b91c1c' }}>
                  Cancel Imaging Referral
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Permanent cancellation with audit record
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setCancelModalItem(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmCancel}>
              <div className="lab-modal-body" style={{ padding: '1.25rem' }}>
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.85rem', marginBottom: '1rem' }}>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#991b1b' }}>
                    Are you sure you want to cancel request <strong>{cancelModalItem.requestId}</strong> for <strong>{cancelModalItem.patient?.firstName || cancelModalItem.patientName || 'this patient'}</strong>?
                  </p>
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: '#7f1d1d' }}>
                    The referral record will remain in the system marked as Cancelled for regulatory compliance.
                  </p>
                </div>

                <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem', color: '#0f172a' }}>
                  Mandatory Cancellation Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  className="lab-textarea"
                  placeholder="Clinical contraindication, patient refusal, duplicate referral, alternative scan ordered..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem' }}>
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setCancelModalItem(null)} disabled={submittingCancel}>
                  Keep Request
                </button>
                <button type="submit" className="lab-btn lab-btn-danger" disabled={submittingCancel}>
                  {submittingCancel ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
