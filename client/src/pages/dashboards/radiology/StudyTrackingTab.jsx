/**
 * Study Tracking Tab (Page 4 of 7)
 * 
 * Complete Full-Stack Production Implementation:
 * - 10 Dynamic Summary KPI Cards computed from MongoDB (Click-to-Filter)
 * - Modality Worklist with 16 Comprehensive Columns
 * - Multi-Criteria Filters: Modality, Priority, Status, Technician, Radiologist, Date & Branch
 * - Full 9-Stage Study Lifecycle:
 *   Scheduled -> Ready for Imaging -> Checked In -> In Progress -> Images Acquired -> Quality Check Pending -> Completed -> On Hold -> Cancelled
 * - Technician & Radiologist Assignment & Reassignment with in-app notifications
 * - Study Details Drawer with 5 structured sections & complete Activity & Hold Timeline
 * - Acquisition Console: Start Acquisition (Dose, Contrast, Machine), Mark Images Acquired, Quality Check
 * - On-Hold & Delay Management with mandatory reason, delay duration & clinical reasons
 * - Structured Study Operational Notes & Secure File Attachment uploads
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Activity,
  Play,
  CheckCircle2,
  Clock,
  Search,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  X,
  UserCheck,
  ShieldCheck,
  FileCheck,
  Camera,
  Layers,
  Zap,
  Info,
  ChevronRight,
  Filter,
  Eye,
  Edit2,
  PauseCircle,
  PlayCircle,
  Trash2,
  Upload,
  FileText,
  Calendar,
  Send,
  SlidersHorizontal,
  ArrowUpDown,
  User,
  ShieldAlert,
  Paperclip,
} from 'lucide-react';
import { radiologyService } from '../../../services/radiology.service';

export default function StudyTrackingTab({ activeStudy, onNavigateTab }) {
  // ── Data State ──
  const [studies, setStudies] = useState([]);
  const [summary, setSummary] = useState({
    totalStudies: 0,
    scheduledStudies: 0,
    readyForImaging: 0,
    checkedIn: 0,
    inProgress: 0,
    imagesAcquired: 0,
    qualityCheckPending: 0,
    completedStudies: 0,
    onHoldOrDelayed: 0,
    cancelledStudies: 0,
  });
  const [staffList, setStaffList] = useState({ technicians: [], radiologists: [] });
  const [equipmentList, setEquipmentList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // ── Filters & Search ──
  const [search, setSearch] = useState('');
  const [activeCardFilter, setActiveCardFilter] = useState('all');
  const [activeTabMode, setActiveTabMode] = useState('all'); // 'all', 'today', 'upcoming', 'ready', 'in_progress', 'qc', 'completed', 'delayed_hold', 'urgent', 'my_assigned'
  const [selectedModality, setSelectedModality] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedTechnician, setSelectedTechnician] = useState('all');
  const [selectedRadiologist, setSelectedRadiologist] = useState('all');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);

  // Pagination & Sorting
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [sortBy, setSortBy] = useState('-updatedAt');

  // ── Modal & Drawer States ──
  const [inspectStudy, setInspectStudy] = useState(null);
  const [inspectTab, setInspectTab] = useState('overview'); // 'overview', 'request_appt', 'acquisition', 'timeline', 'notes'

  // Assign Staff Modal
  const [assignModalStudy, setAssignModalStudy] = useState(null);
  const [assignFormData, setAssignFormData] = useState({ technicianId: '', radiologistId: '', notes: '' });
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Safety Checklist Modal
  const [safetyModalStudy, setSafetyModalStudy] = useState(null);
  const [safetyFormData, setSafetyFormData] = useState({
    pregnancyCheck: false,
    mriMetalCheck: false,
    contrastAllergyCheck: false,
    fastingCheck: false,
    egfrCreatinineCheck: false,
    notes: '',
  });
  const [safetySubmitting, setSafetySubmitting] = useState(false);

  // Start Acquisition Modal
  const [startModalStudy, setStartModalStudy] = useState(null);
  const [startFormData, setStartFormData] = useState({
    equipmentId: '',
    estimatedDose: '2.5 mSv (DLP 180 mGy*cm)',
    contrastBatch: '',
    contrastVolume: '75 mL',
    technicianNotes: '',
  });
  const [startSubmitting, setStartSubmitting] = useState(false);

  // Mark Images Acquired Modal
  const [imagesModalStudy, setImagesModalStudy] = useState(null);
  const [imagesFormData, setImagesFormData] = useState({
    seriesCount: 4,
    imagesCount: 320,
    accessionNumber: '',
    technicianNotes: '',
  });
  const [imagesSubmitting, setImagesSubmitting] = useState(false);

  // Quality Check Modal
  const [qcModalStudy, setQcModalStudy] = useState(null);
  const [qcFormData, setQcFormData] = useState({
    qualityCheckStatus: 'Passed',
    qualityCheckNotes: 'All DICOM series verified intact with satisfactory SNR and no motion artifact.',
    transitionToCompleted: true,
  });
  const [qcSubmitting, setQcSubmitting] = useState(false);

  // Complete Study Modal
  const [completeModalStudy, setCompleteModalStudy] = useState(null);
  const [completeFormData, setCompleteFormData] = useState({
    seriesCount: 4,
    imagesCount: 320,
    accessionNumber: '',
    technicianNotes: 'Study completed normally. Patient tolerated procedure well.',
  });
  const [completeSubmitting, setCompleteSubmitting] = useState(false);

  // Put On Hold Modal
  const [holdModalStudy, setHoldModalStudy] = useState(null);
  const [holdFormData, setHoldFormData] = useState({ reason: '' });
  const [holdSubmitting, setHoldSubmitting] = useState(false);

  // Cancel Study Modal
  const [cancelModalStudy, setCancelModalStudy] = useState(null);
  const [cancelFormData, setCancelFormData] = useState({ reason: '' });
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Add Study Note Modal
  const [noteModalStudy, setNoteModalStudy] = useState(null);
  const [noteFormData, setNoteFormData] = useState({ note: '', category: 'General' });
  const [noteSubmitting, setNoteSubmitting] = useState(false);

  // Attachment Upload State
  const [uploadModalStudy, setUploadModalStudy] = useState(null);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadSubmitting, setUploadSubmitting] = useState(false);

  // Auto-load if directed with activeStudy prop
  useEffect(() => {
    if (activeStudy) {
      setInspectStudy(activeStudy);
    }
  }, [activeStudy]);

  // ── Load Studies Worklist & Associated Staff/Equipment ──
  const loadData = useCallback(() => {
    setLoading(true);
    setError('');

    // Construct query parameters
    const params = {
      page,
      limit,
      sort: sortBy,
      search: search.trim() || undefined,
      cardFilter: activeCardFilter !== 'all' ? activeCardFilter : undefined,
      modality: selectedModality !== 'all' ? selectedModality : undefined,
      priority: selectedPriority !== 'all' ? selectedPriority : undefined,
      status: selectedStatus !== 'all' ? selectedStatus : undefined,
      technician: selectedTechnician !== 'all' ? selectedTechnician : undefined,
      radiologist: selectedRadiologist !== 'all' ? selectedRadiologist : undefined,
      startDate: dateRange.start || undefined,
      endDate: dateRange.end || undefined,
    };

    // Tab mode quick overrides
    if (activeTabMode === 'today') {
      const today = new Date().toISOString().slice(0, 10);
      params.date = today;
    } else if (activeTabMode === 'ready') {
      params.cardFilter = 'ready';
    } else if (activeTabMode === 'in_progress') {
      params.cardFilter = 'inProgress';
    } else if (activeTabMode === 'qc') {
      params.cardFilter = 'qualityCheck';
    } else if (activeTabMode === 'completed') {
      params.cardFilter = 'completed';
    } else if (activeTabMode === 'delayed_hold') {
      params.cardFilter = 'onHoldOrDelayed';
    } else if (activeTabMode === 'urgent') {
      params.urgentOnly = 'true';
    } else if (activeTabMode === 'my_assigned') {
      params.myAssignedOnly = 'true';
    }

    Promise.all([
      radiologyService.getStudies(params),
      radiologyService.getStaff(),
      radiologyService.getEquipment(),
    ])
      .then(([studiesRes, staffRes, equipRes]) => {
        const sList = Array.isArray(studiesRes.data)
          ? studiesRes.data
          : (studiesRes.data?.data || studiesRes.data?.studies || []);
        setStudies(sList);

        const studySummary = studiesRes?.summary || studiesRes?.data?.summary;
        if (studySummary) {
          setSummary(studySummary);
        }
        const studyPagination = studiesRes?.pagination || studiesRes?.data?.pagination;
        if (studyPagination) {
          setPagination({
            total: studyPagination.total || sList.length,
            pages: studyPagination.pages || 1,
          });
        }

        const stData = staffRes.data?.data || staffRes.data || {};
        const eList = Array.isArray(equipRes.data)
          ? equipRes.data
          : (equipRes.data?.equipment || equipRes.data?.data || []);

        setStaffList({
          technicians: stData.technicians || [],
          radiologists: stData.radiologists || [],
        });
        setEquipmentList(eList);
      })
      .catch((err) => {
        console.error('Failed to load study tracking data:', err);
        setError('Failed to load study tracking worklist. Please try again.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [
    page,
    limit,
    sortBy,
    search,
    activeCardFilter,
    activeTabMode,
    selectedModality,
    selectedPriority,
    selectedStatus,
    selectedTechnician,
    selectedRadiologist,
    dateRange,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Flash message auto-dismiss
  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);

  // ── Action Handlers ──

  // 1. Staff Assignment
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModalStudy) return;
    setAssignSubmitting(true);
    try {
      await radiologyService.assignStudyStaff(assignModalStudy._id, {
        assignedTechnician: assignFormData.technicianId || undefined,
        assignedRadiologist: assignFormData.radiologistId || undefined,
        notes: assignFormData.notes,
      });
      setSuccessMsg('Staff assigned successfully.');
      setAssignModalStudy(null);
      loadData();
    } catch (err) {
      console.error('Staff assignment failed:', err);
      alert(err.response?.data?.message || 'Failed to assign radiology staff.');
    } finally {
      setAssignSubmitting(false);
    }
  };

  // 2. Safety Checklist
  const handleSafetySubmit = async (e) => {
    e.preventDefault();
    if (!safetyModalStudy) return;
    setSafetySubmitting(true);
    try {
      await radiologyService.updatePreparation(safetyModalStudy._id, {
        preparationCompleted: true,
        preparationStatus: 'Ready',
        checklist: {
          pregnancyCheck: safetyFormData.pregnancyCheck,
          mriMetalCheck: safetyFormData.mriMetalCheck,
          contrastAllergyCheck: safetyFormData.contrastAllergyCheck,
          fastingCheck: safetyFormData.fastingCheck,
          egfrCreatinineCheck: safetyFormData.egfrCreatinineCheck,
        },
        preparationNotes: safetyFormData.notes || 'Pre-procedure checklist verified safe.',
      });
      setSuccessMsg('Safety checklist verified. Study marked Ready for Imaging.');
      setSafetyModalStudy(null);
      loadData();
    } catch (err) {
      console.error('Safety checklist failed:', err);
      alert(err.response?.data?.message || 'Failed to save safety checklist.');
    } finally {
      setSafetySubmitting(false);
    }
  };

  // 3. Start Study
  const handleStartStudySubmit = async (e) => {
    e.preventDefault();
    if (!startModalStudy) return;
    setStartSubmitting(true);
    try {
      await radiologyService.startStudy(startModalStudy._id, {
        equipmentId: startFormData.equipmentId || undefined,
        doseInfo: startFormData.estimatedDose,
        contrastBatch: startFormData.contrastBatch,
        contrastVolume: startFormData.contrastVolume,
        technicianNotes: startFormData.technicianNotes,
      });
      setSuccessMsg('Study acquisition started. Status: In Progress.');
      setStartModalStudy(null);
      loadData();
    } catch (err) {
      console.error('Failed to start study acquisition:', err);
      alert(err.response?.data?.message || 'Failed to start acquisition.');
    } finally {
      setStartSubmitting(false);
    }
  };

  // 4. Mark Images Acquired
  const handleImagesAcquiredSubmit = async (e) => {
    e.preventDefault();
    if (!imagesModalStudy) return;
    setImagesSubmitting(true);
    try {
      await radiologyService.markImagesAcquired(imagesModalStudy._id, {
        seriesCount: parseInt(imagesFormData.seriesCount, 10) || 1,
        imagesCount: parseInt(imagesFormData.imagesCount, 10) || 1,
        accessionNumber: imagesFormData.accessionNumber || undefined,
        technicianNotes: imagesFormData.technicianNotes,
      });
      setSuccessMsg('Images acquired and logged successfully.');
      setImagesModalStudy(null);
      loadData();
    } catch (err) {
      console.error('Failed to log acquired images:', err);
      alert(err.response?.data?.message || 'Failed to log acquired images.');
    } finally {
      setImagesSubmitting(false);
    }
  };

  // 5. Quality Check
  const handleQualityCheckSubmit = async (e) => {
    e.preventDefault();
    if (!qcModalStudy) return;
    setQcSubmitting(true);
    try {
      await radiologyService.updateQualityCheck(qcModalStudy._id, {
        qualityCheckStatus: qcFormData.qualityCheckStatus,
        notes: qcFormData.qualityCheckNotes,
        transitionToCompleted: qcFormData.transitionToCompleted,
      });
      setSuccessMsg(`Quality check updated: ${qcFormData.qualityCheckStatus}.`);
      setQcModalStudy(null);
      loadData();
    } catch (err) {
      console.error('Quality check failed:', err);
      alert(err.response?.data?.message || 'Failed to record quality check.');
    } finally {
      setQcSubmitting(false);
    }
  };

  // 6. Complete Study
  const handleCompleteStudySubmit = async (e) => {
    e.preventDefault();
    if (!completeModalStudy) return;
    setCompleteSubmitting(true);
    try {
      await radiologyService.completeStudy(completeModalStudy._id, {
        seriesCount: parseInt(completeFormData.seriesCount, 10) || 1,
        imagesCount: parseInt(completeFormData.imagesCount, 10) || 1,
        accessionNumber: completeFormData.accessionNumber || undefined,
        technicianNotes: completeFormData.technicianNotes,
      });
      setSuccessMsg('Study marked completed and handed off to Reports & Verification workstation.');
      setCompleteModalStudy(null);
      loadData();
    } catch (err) {
      console.error('Failed to complete study acquisition:', err);
      alert(err.response?.data?.message || 'Failed to complete acquisition.');
    } finally {
      setCompleteSubmitting(false);
    }
  };

  // 7. Put On Hold
  const handleHoldSubmit = async (e) => {
    e.preventDefault();
    if (!holdModalStudy) return;
    if (!holdFormData.reason.trim()) {
      alert('A hold reason is mandatory.');
      return;
    }
    setHoldSubmitting(true);
    try {
      await radiologyService.holdStudy(holdModalStudy._id, {
        reason: holdFormData.reason.trim(),
      });
      setSuccessMsg('Study placed on hold.');
      setHoldModalStudy(null);
      setHoldFormData({ reason: '' });
      loadData();
    } catch (err) {
      console.error('Hold failed:', err);
      alert(err.response?.data?.message || 'Failed to put study on hold.');
    } finally {
      setHoldSubmitting(false);
    }
  };

  // 8. Resume Study
  const handleResumeStudy = async (study) => {
    if (!window.confirm(`Resume study "${study.studyId || study.requestId}"?`)) return;
    try {
      await radiologyService.resumeStudy(study._id, { notes: 'Resumed by technologist' });
      setSuccessMsg('Study resumed to acquisition pipeline.');
      loadData();
    } catch (err) {
      console.error('Resume failed:', err);
      alert(err.response?.data?.message || 'Failed to resume study.');
    }
  };

  // 9. Cancel Study
  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!cancelModalStudy) return;
    if (!cancelFormData.reason.trim()) {
      alert('A cancellation reason is required.');
      return;
    }
    setCancelSubmitting(true);
    try {
      await radiologyService.updateStudyStatus(cancelModalStudy._id, {
        status: 'Cancelled',
        reason: cancelFormData.reason.trim(),
      });
      setSuccessMsg('Study cancelled and archived.');
      setCancelModalStudy(null);
      setCancelFormData({ reason: '' });
      loadData();
    } catch (err) {
      console.error('Cancellation failed:', err);
      alert(err.response?.data?.message || 'Failed to cancel study.');
    } finally {
      setCancelSubmitting(false);
    }
  };

  // 10. Add Study Note
  const handleNoteSubmit = async (e) => {
    e.preventDefault();
    if (!noteModalStudy) return;
    if (!noteFormData.note.trim()) {
      alert('Note text is required.');
      return;
    }
    setNoteSubmitting(true);
    try {
      await radiologyService.addStudyNote(noteModalStudy._id, {
        note: noteFormData.note.trim(),
        category: noteFormData.category,
      });
      setSuccessMsg('Operational note appended to study.');
      setNoteModalStudy(null);
      setNoteFormData({ note: '', category: 'General' });
      loadData();
    } catch (err) {
      console.error('Failed to add note:', err);
      alert(err.response?.data?.message || 'Failed to add note.');
    } finally {
      setNoteSubmitting(false);
    }
  };

  // 11. Upload Attachment
  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadModalStudy || !uploadFile) return;
    setUploadSubmitting(true);
    const formData = new FormData();
    formData.append('file', uploadFile);
    try {
      await radiologyService.uploadStudyAttachment(uploadModalStudy._id, formData);
      setSuccessMsg('Imaging attachment uploaded securely.');
      setUploadModalStudy(null);
      setUploadFile(null);
      loadData();
    } catch (err) {
      console.error('Failed to upload attachment:', err);
      alert(err.response?.data?.message || 'Failed to upload attachment.');
    } finally {
      setUploadSubmitting(false);
    }
  };

  // Modality Colors
  const getModalityColor = (mod) => {
    const m = (mod || '').toLowerCase();
    if (m.includes('x-ray') || m.includes('xray')) return { bg: '#e0f2fe', text: '#0284c7', border: '#bae6fd' };
    if (m.includes('ct')) return { bg: '#ffedd5', text: '#ea580c', border: '#fed7aa' };
    if (m.includes('mri')) return { bg: '#f3e8ff', text: '#7c3aed', border: '#e9d5ff' };
    if (m.includes('ultrasound') || m.includes('us')) return { bg: '#d1fae5', text: '#059669', border: '#a7f3d0' };
    if (m.includes('mammography')) return { bg: '#fce7f3', text: '#db2777', border: '#fbcfe8' };
    if (m.includes('pet')) return { bg: '#fef3c7', text: '#d97706', border: '#fde68a' };
    return { bg: '#f1f5f9', text: '#475569', border: '#e2e8f0' };
  };

  // Status Badge Helper
  const renderStatusBadge = (st) => {
    const s = st || 'Scheduled';
    if (s === 'In Progress' || s === 'Scanning') {
      return (
        <span className="lab-badge" style={{ background: '#fae8ff', color: '#86198f', border: '1px solid #f0abfc' }}>
          <Activity size={10} className="animate-spin" /> IN PROGRESS
        </span>
      );
    }
    if (s === 'Images Acquired') {
      return (
        <span className="lab-badge" style={{ background: '#e0e7ff', color: '#4338ca', border: '1px solid #c7d2fe' }}>
          <Camera size={10} /> IMAGES ACQUIRED
        </span>
      );
    }
    if (s === 'Quality Check Pending') {
      return (
        <span className="lab-badge rad-qc-pending">
          <Clock size={10} /> QC PENDING
        </span>
      );
    }
    if (s === 'Completed') {
      return (
        <span className="lab-badge" style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0' }}>
          <CheckCircle2 size={10} /> COMPLETED
        </span>
      );
    }
    if (s === 'On Hold') {
      return (
        <span className="lab-badge rad-hold-badge">
          <PauseCircle size={10} /> ON HOLD
        </span>
      );
    }
    if (s === 'Ready for Imaging' || s === 'Patient Ready') {
      return (
        <span className="lab-badge" style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
          <UserCheck size={10} /> READY FOR SCAN
        </span>
      );
    }
    if (s === 'Checked In' || s === 'In Queue') {
      return (
        <span className="lab-badge" style={{ background: '#fef9c3', color: '#854d0e', border: '1px solid #fef08a' }}>
          <Clock size={10} /> CHECKED IN
        </span>
      );
    }
    if (s === 'Cancelled' || s === 'Rejected') {
      return (
        <span className="lab-badge" style={{ background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0' }}>
          <X size={10} /> CANCELLED
        </span>
      );
    }
    return (
      <span className="lab-badge" style={{ background: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd' }}>
        <Calendar size={10} /> SCHEDULED
      </span>
    );
  };

  return (
    <div className="lab-container">
      {/* ── Page Header ── */}
      <div className="lab-header" style={{ marginBottom: '1.25rem' }}>
        <div className="lab-header-left">
          <div className="rad-header-badge" style={{ color: '#0891b2', background: 'rgba(8,145,178,0.1)' }}>
            <Activity size={13} />
            <span>STUDY WORKLIST & SCANNER CONSOLE</span>
          </div>
          <h1 className="lab-header-title" style={{ color: '#0f172a' }}>Study Tracking & Acquisition</h1>
          <p className="lab-header-subtitle">
            Operational scanner worklist, technologist console, radiation dose logs, image QC, on-hold & delay tracking.
          </p>
        </div>
        <div className="lab-header-actions" style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
          <button
            className="lab-btn lab-btn-secondary"
            onClick={() => setShowFilterDrawer(!showFilterDrawer)}
            style={showFilterDrawer ? { background: '#f0fdfa', borderColor: '#0891b2', color: '#0891b2' } : {}}
          >
            <Filter size={15} />
            <span>Filters</span>
          </button>
          </div>
      </div>

      {/* ── Alerts & Notifications ── */}
      {successMsg && (
        <div className="lab-alert-banner" style={{ background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', marginBottom: '1.25rem' }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="lab-alert-banner lab-alert-banner-error" style={{ marginBottom: '1.25rem' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
          <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={loadData} style={{ marginLeft: 'auto' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── 10 Dynamic Summary KPI Cards (Click-to-Filter) ── */}
      <div className="rad-track-summary-grid">
        {[
          { id: 'all', label: 'Total Studies', val: summary.totalStudies, icon: Layers, color: '#0891b2', bg: 'rgba(8,145,178,0.1)' },
          { id: 'scheduled', label: 'Scheduled', val: summary.scheduledStudies, icon: Calendar, color: '#0284c7', bg: 'rgba(2,132,199,0.1)' },
          { id: 'ready', label: 'Ready for Imaging', val: summary.readyForImaging, icon: UserCheck, color: '#059669', bg: 'rgba(5,150,105,0.1)' },
          { id: 'checkedIn', label: 'Checked In', val: summary.checkedIn, icon: Clock, color: '#d97706', bg: 'rgba(217,119,6,0.1)' },
          { id: 'inProgress', label: 'In Progress', val: summary.inProgress, icon: Activity, color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
          { id: 'imagesAcquired', label: 'Images Acquired', val: summary.imagesAcquired, icon: Camera, color: '#4f46e5', bg: 'rgba(79,70,229,0.1)' },
          { id: 'qualityCheck', label: 'QC Pending', val: summary.qualityCheckPending, icon: ShieldAlert, color: '#ea580c', bg: 'rgba(234,88,12,0.1)' },
          { id: 'completed', label: 'Completed Studies', val: summary.completedStudies, icon: CheckCircle2, color: '#16a34a', bg: 'rgba(22,163,74,0.1)' },
          { id: 'onHoldOrDelayed', label: 'On Hold / Delayed', val: summary.onHoldOrDelayed, icon: AlertTriangle, color: '#dc2626', bg: 'rgba(220,38,38,0.1)' },
          { id: 'cancelled', label: 'Cancelled', val: summary.cancelledStudies, icon: X, color: '#64748b', bg: 'rgba(100,116,139,0.1)' },
        ].map((card) => {
          const Icon = card.icon;
          const isActive = activeCardFilter === card.id;
          return (
            <div
              key={card.id}
              className={`rad-track-card ${isActive ? 'active' : ''}`}
              onClick={() => {
                setActiveCardFilter(card.id);
                setPage(1);
              }}
            >
              <div className="rad-track-card-top">
                <span className="rad-track-card-lbl">{card.label}</span>
                <div className="rad-track-card-icon" style={{ background: card.bg, color: card.color }}>
                  <Icon size={16} />
                </div>
              </div>
              <div className="rad-track-card-val">{card.val || 0}</div>
            </div>
          );
        })}
      </div>

      {/* ── Operational View Tabs & Quick Search ── */}
      <div className="lab-card" style={{ marginBottom: '1.25rem', padding: '0.85rem 1.15rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Operational View Tabs */}
          <div style={{ display: 'flex', gap: '0.35rem', background: '#f1f5f9', padding: '0.25rem', borderRadius: '8px', overflowX: 'auto', maxWidth: '100%' }}>
            {[
              { id: 'all', label: 'All Studies' },
              { id: 'today', label: "Today's Worklist" },
              { id: 'ready', label: 'Ready for Scan' },
              { id: 'in_progress', label: 'Scanning' },
              { id: 'qc', label: 'Quality Check' },
              { id: 'completed', label: 'Completed' },
              { id: 'delayed_hold', label: 'Delayed / Hold' },
              { id: 'urgent', label: 'STAT / Urgent' },
              { id: 'my_assigned', label: 'My Assigned' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`lab-btn lab-btn-sm ${activeTabMode === tab.id ? 'lab-btn-primary' : 'lab-btn-secondary'}`}
                style={
                  activeTabMode === tab.id
                    ? { background: '#0891b2', borderColor: '#0e7490', color: '#fff', fontWeight: 700 }
                    : { background: 'transparent', border: 'none', color: '#475569' }
                }
                onClick={() => {
                  setActiveTabMode(tab.id);
                  setActiveCardFilter('all');
                  setPage(1);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Quick Search */}
          <div style={{ position: 'relative', minWidth: '260px' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search patient, study ID, MRN, procedure..."
              className="lab-input"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{ paddingLeft: '2rem', width: '100%', fontSize: '0.825rem' }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Multi-Criteria Filters Drawer (Expandable) */}
        {showFilterDrawer && (
          <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.25rem', display: 'block' }}>
                Modality
              </label>
              <select
                className="lab-select"
                value={selectedModality}
                onChange={(e) => { setSelectedModality(e.target.value); setPage(1); }}
                style={{ width: '100%', fontSize: '0.8rem' }}
              >
                <option value="all">All Modalities</option>
                <option value="X-Ray">X-Ray</option>
                <option value="CT Scan">CT Scan</option>
                <option value="MRI">MRI</option>
                <option value="Ultrasound">Ultrasound</option>
                <option value="Mammography">Mammography</option>
                <option value="Fluoroscopy">Fluoroscopy</option>
                <option value="PET-CT">PET-CT</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.25rem', display: 'block' }}>
                Priority
              </label>
              <select
                className="lab-select"
                value={selectedPriority}
                onChange={(e) => { setSelectedPriority(e.target.value); setPage(1); }}
                style={{ width: '100%', fontSize: '0.8rem' }}
              >
                <option value="all">All Priorities</option>
                <option value="Routine">Routine</option>
                <option value="Urgent">Urgent</option>
                <option value="STAT">STAT</option>
                <option value="Emergency">Emergency</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.25rem', display: 'block' }}>
                Study Status
              </label>
              <select
                className="lab-select"
                value={selectedStatus}
                onChange={(e) => { setSelectedStatus(e.target.value); setPage(1); }}
                style={{ width: '100%', fontSize: '0.8rem' }}
              >
                <option value="all">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Ready for Imaging">Ready for Imaging</option>
                <option value="Checked In">Checked In</option>
                <option value="In Progress">In Progress</option>
                <option value="Images Acquired">Images Acquired</option>
                <option value="Quality Check Pending">Quality Check Pending</option>
                <option value="Completed">Completed</option>
                <option value="On Hold">On Hold</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.25rem', display: 'block' }}>
                Assigned Technician
              </label>
              <select
                className="lab-select"
                value={selectedTechnician}
                onChange={(e) => { setSelectedTechnician(e.target.value); setPage(1); }}
                style={{ width: '100%', fontSize: '0.8rem' }}
              >
                <option value="all">All Technicians</option>
                {staffList.technicians.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.firstName} {t.lastName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '0.25rem', display: 'block' }}>
                Assigned Radiologist
              </label>
              <select
                className="lab-select"
                value={selectedRadiologist}
                onChange={(e) => { setSelectedRadiologist(e.target.value); setPage(1); }}
                style={{ width: '100%', fontSize: '0.8rem' }}
              >
                <option value="all">All Radiologists</option>
                {staffList.radiologists.map((r) => (
                  <option key={r._id} value={r._id}>
                    Dr. {r.firstName} {r.lastName}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button
                type="button"
                className="lab-btn lab-btn-secondary"
                onClick={() => {
                  setSelectedModality('all');
                  setSelectedPriority('all');
                  setSelectedStatus('all');
                  setSelectedTechnician('all');
                  setSelectedRadiologist('all');
                  setDateRange({ start: '', end: '' });
                  setSearch('');
                  setActiveCardFilter('all');
                  setActiveTabMode('all');
                  setPage(1);
                }}
                style={{ width: '100%', fontSize: '0.75rem' }}
              >
                Clear All Filters
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Studies Worklist Table ── */}
      <div className="lab-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="lab-table-container" style={{ maxHeight: '720px', overflowX: 'auto' }}>
          {loading ? (
            <div style={{ padding: '4rem', textAlign: 'center', color: '#94a3b8' }}>
              <RefreshCw size={32} className="animate-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
              <p style={{ fontWeight: 600 }}>Loading modality acquisition worklist...</p>
            </div>
          ) : studies.length === 0 ? (
            <div style={{ padding: '4rem', textAlign: 'center', color: '#94a3b8' }}>
              <Activity size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
              <p style={{ fontWeight: 700, color: '#0f172a', fontSize: '1.05rem' }}>No imaging studies match the selected criteria.</p>
              <p style={{ fontSize: '0.85rem' }}>Adjust your filters, clear the search query, or inspect scheduled requests.</p>
            </div>
          ) : (
            <table className="rad-track-table">
              <thead>
                <tr>
                  <th>Study / Accession ID</th>
                  <th>Request ID</th>
                  <th>Patient Details</th>
                  <th>Modality</th>
                  <th>Procedure / Body Part</th>
                  <th>Scheduled Slot</th>
                  <th>Acquisition Timing</th>
                  <th>Priority</th>
                  <th>Assigned Tech</th>
                  <th>Assigned Rad</th>
                  <th>Room / Equipment</th>
                  <th>Study Status</th>
                  <th>Delay / Hold</th>
                  <th>Last Update</th>
                  <th style={{ textAlign: 'center', position: 'sticky', right: 0, background: '#f8fafc' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {studies.map((s) => {
                  const modColor = getModalityColor(s.modality);
                  const isScanning = s.status === 'In Progress';
                  const isDone = ['Completed', 'Report Draft', 'Report Pending Verification', 'Verified'].includes(s.status);
                  const isOnHold = s.onHold || s.status === 'On Hold';
                  const isCancelled = s.status === 'Cancelled' || s.status === 'Rejected';

                  return (
                    <tr key={s._id} style={isScanning ? { background: '#fdf4ff' } : {}}>
                      {/* 1. Study ID & Accession */}
                      <td>
                        <strong className="font-mono text-xs" style={{ color: '#0891b2', display: 'block' }}>
                          {s.studyId || s.accessionNumber || 'STD-RAD-PENDING'}
                        </strong>
                        {s.accessionNumber && s.accessionNumber !== s.studyId && (
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Acc: {s.accessionNumber}</span>
                        )}
                      </td>

                      {/* 2. Request ID */}
                      <td>
                        <button
                          type="button"
                          className="font-mono"
                          onClick={() => {
                            if (onNavigateTab) onNavigateTab('requests', { activeRequestId: s.requestId });
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: '#0284c7',
                            cursor: 'pointer',
                            fontSize: '0.78rem',
                            textDecoration: 'underline',
                          }}
                          title="View Referral Request"
                        >
                          {s.requestId || 'N/A'}
                        </button>
                      </td>

                      {/* 3. Patient Details */}
                      <td>
                        <strong style={{ fontSize: '0.875rem', display: 'block' }}>
                          {s.patientName || (s.patient ? `${s.patient.firstName || ''} ${s.patient.lastName || ''}`.trim() : 'Patient')}
                        </strong>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          <span>ID: {s.patientId || s.patient?.patientId || 'N/A'}</span>
                          {s.patient?.gender && <span> • {s.patient.gender}</span>}
                          {s.patient?.dateOfBirth && (
                            <span> • {new Date().getFullYear() - new Date(s.patient.dateOfBirth).getFullYear()}y</span>
                          )}
                        </div>
                      </td>

                      {/* 4. Modality */}
                      <td>
                        <span
                          className="lab-badge"
                          style={{
                            background: modColor.bg,
                            color: modColor.text,
                            border: `1px solid ${modColor.border}`,
                            fontWeight: 700,
                          }}
                        >
                          {s.modality || 'Imaging'}
                        </span>
                      </td>

                      {/* 5. Procedure / Body Part */}
                      <td>
                        <div style={{ fontWeight: 600, maxWidth: '240px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {s.examinationName || s.studyType || 'Diagnostic Procedure'}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          <span>{s.bodyPart || 'General'}</span>
                          {s.contrastRequired && <span style={{ color: '#c2410c', fontWeight: 600 }}> • IV Contrast</span>}
                        </div>
                      </td>

                      {/* 6. Scheduled Slot */}
                      <td>
                        {s.scheduledDate ? (
                          <>
                            <div style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                              {new Date(s.scheduledDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {s.scheduledTime || 'Slot Assigned'}
                            </div>
                          </>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Unscheduled</span>
                        )}
                      </td>

                      {/* 7. Actual Acquisition Times */}
                      <td>
                        {s.studyStartedAt ? (
                          <>
                            <div style={{ fontSize: '0.75rem', color: '#0f172a' }}>
                              <span style={{ color: '#64748b' }}>Start: </span>
                              <strong>{new Date(s.studyStartedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
                            </div>
                            {s.studyCompletedAt ? (
                              <div style={{ fontSize: '0.75rem', color: '#15803d' }}>
                                <span style={{ color: '#64748b' }}>End: </span>
                                <strong>{new Date(s.studyCompletedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
                              </div>
                            ) : (
                              <div style={{ fontSize: '0.7rem', color: '#8b5cf6', fontWeight: 600 }}>In Acquisition...</div>
                            )}
                          </>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Not started</span>
                        )}
                      </td>

                      {/* 8. Priority */}
                      <td>
                        <span
                          className={`rad-badge-${(s.priority || 'routine').toLowerCase()}`}
                          style={{
                            padding: '0.15rem 0.5rem',
                            borderRadius: '9999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            display: 'inline-block',
                          }}
                        >
                          {s.priority || 'Routine'}
                        </span>
                      </td>

                      {/* 9. Assigned Technician */}
                      <td>
                        {s.assignedTechnician ? (
                          <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                            {s.assignedTechnician.firstName} {s.assignedTechnician.lastName}
                          </div>
                        ) : s.assignedStaff ? (
                          <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                            {s.assignedStaff.firstName} {s.assignedStaff.lastName}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 600 }}>Unassigned</span>
                        )}
                      </td>

                      {/* 10. Assigned Radiologist */}
                      <td>
                        {s.assignedRadiologist ? (
                          <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                            Dr. {s.assignedRadiologist.firstName} {s.assignedRadiologist.lastName}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Unassigned</span>
                        )}
                      </td>

                      {/* 11. Room / Equipment */}
                      <td>
                        <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                          {s.equipment?.name || s.room || s.scheduledRoom || 'Suite 1'}
                        </div>
                        {s.equipment?.room && s.equipment.name && (
                          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{s.equipment.room}</div>
                        )}
                      </td>

                      {/* 12. Study Status */}
                      <td>{renderStatusBadge(s.status)}</td>

                      {/* 13. Delay / Hold Indicator */}
                      <td>
                        {isOnHold ? (
                          <span className="rad-hold-badge" title={s.holdReason || 'Study on hold'}>
                            <PauseCircle size={11} /> On Hold
                          </span>
                        ) : s.isDelayed ? (
                          <span className="rad-delay-badge" title={s.delayReason || 'Protocol delayed'}>
                            <AlertTriangle size={11} /> Delayed
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 600 }}>On Schedule</span>
                        )}
                      </td>

                      {/* 14. Last Updated */}
                      <td style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        {s.updatedAt ? new Date(s.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                      </td>

                      {/* 15. Actions Console */}
                      <td style={{ textAlign: 'center', position: 'sticky', right: 0, background: '#ffffff' }}>
                        <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center' }}>
                          {/* Inspect Drawer */}
                          <button
                            type="button"
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => {
                              setInspectStudy(s);
                              setInspectTab('overview');
                            }}
                            title="Inspect Study Details"
                            style={{ padding: '0.25rem 0.5rem' }}
                          >
                            <Eye size={13} />
                          </button>

                          {/* Quick Assign Staff */}
                          <button
                            type="button"
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => {
                              setAssignModalStudy(s);
                              setAssignFormData({
                                technicianId: s.assignedTechnician?._id || s.assignedStaff?._id || '',
                                radiologistId: s.assignedRadiologist?._id || '',
                                notes: '',
                              });
                            }}
                            title="Assign Staff"
                            style={{ padding: '0.25rem 0.5rem' }}
                          >
                            <UserCheck size={13} />
                          </button>

                          {/* Pre-scan Safety Checklist (if not verified) */}
                          {!s.preparationCompleted && !isDone && !isCancelled && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm"
                              style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', padding: '0.25rem 0.5rem' }}
                              onClick={() => {
                                setSafetyModalStudy(s);
                                setSafetyFormData({
                                  pregnancyCheck: s.safetyChecklist?.pregnancyCheck || false,
                                  mriMetalCheck: s.safetyChecklist?.mriMetalCheck || false,
                                  contrastAllergyCheck: s.safetyChecklist?.contrastAllergyCheck || false,
                                  fastingCheck: s.safetyChecklist?.fastingCheck || false,
                                  egfrCreatinineCheck: s.safetyChecklist?.egfrCreatinineCheck || false,
                                  notes: '',
                                });
                              }}
                              title="Pre-Scan Safety Checklist"
                            >
                              <ShieldCheck size={13} />
                            </button>
                          )}

                          {/* Start Acquisition */}
                          {!isScanning && !isDone && !isCancelled && !isOnHold && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm lab-btn-primary"
                              onClick={() => {
                                setStartModalStudy(s);
                                setStartFormData({
                                  equipmentId: s.equipment?._id || '',
                                  estimatedDose: s.radiationDose || '2.5 mSv (DLP 180 mGy*cm)',
                                  contrastBatch: s.contrastBatch || '',
                                  contrastVolume: s.contrastVolume || '75 mL',
                                  technicianNotes: '',
                                });
                              }}
                              title="Start Scanner Acquisition"
                              style={{ background: '#0891b2', borderColor: '#0e7490', padding: '0.25rem 0.5rem' }}
                            >
                              <Play size={13} />
                            </button>
                          )}

                          {/* In Progress Action: Log Acquired Images */}
                          {isScanning && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm"
                              onClick={() => {
                                setImagesModalStudy(s);
                                setImagesFormData({
                                  seriesCount: s.seriesCount || 4,
                                  imagesCount: s.imagesCount || 320,
                                  accessionNumber: s.accessionNumber || `ACC-${s.requestId?.replace('RAD-', '') || Date.now().toString().slice(-6)}`,
                                  technicianNotes: '',
                                });
                              }}
                              title="Log Acquired Images & Series"
                              style={{ background: '#4f46e5', color: '#ffffff', border: '1px solid #4338ca', padding: '0.25rem 0.5rem' }}
                            >
                              <Camera size={13} />
                            </button>
                          )}

                          {/* Quality Check (for Acquired or Scanning) */}
                          {(s.status === 'Images Acquired' || isScanning) && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm"
                              onClick={() => {
                                setQcModalStudy(s);
                                setQcFormData({
                                  qualityCheckStatus: 'Passed',
                                  qualityCheckNotes: 'SNR, spatial resolution, and anatomical coverage verified.',
                                  transitionToCompleted: true,
                                });
                              }}
                              title="Quality Check Verification"
                              style={{ background: '#10b981', color: '#ffffff', border: '1px solid #059669', padding: '0.25rem 0.5rem' }}
                            >
                              <FileCheck size={13} />
                            </button>
                          )}

                          {/* Complete Study */}
                          {(isScanning || s.status === 'Images Acquired' || s.status === 'Quality Check Pending') && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm"
                              onClick={() => {
                                setCompleteModalStudy(s);
                                setCompleteFormData({
                                  seriesCount: s.seriesCount || 4,
                                  imagesCount: s.imagesCount || 320,
                                  accessionNumber: s.accessionNumber || '',
                                  technicianNotes: 'Study completed normally.',
                                });
                              }}
                              title="Complete Study Acquisition"
                              style={{ background: '#16a34a', color: '#ffffff', border: '1px solid #15803d', padding: '0.25rem 0.5rem' }}
                            >
                              <CheckCircle2 size={13} />
                            </button>
                          )}

                          {/* Hold / Resume */}
                          {isOnHold ? (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm"
                              onClick={() => handleResumeStudy(s)}
                              title="Resume Study"
                              style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0', padding: '0.25rem 0.5rem' }}
                            >
                              <PlayCircle size={13} />
                            </button>
                          ) : !isDone && !isCancelled ? (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm"
                              onClick={() => {
                                setHoldModalStudy(s);
                                setHoldFormData({ reason: '' });
                              }}
                              title="Put Study On Hold"
                              style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', padding: '0.25rem 0.5rem' }}
                            >
                              <PauseCircle size={13} />
                            </button>
                          ) : null}

                          {/* Add Note */}
                          <button
                            type="button"
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => {
                              setNoteModalStudy(s);
                              setNoteFormData({ note: '', category: 'General' });
                            }}
                            title="Add Operational Note"
                            style={{ padding: '0.25rem 0.5rem' }}
                          >
                            <FileText size={13} />
                          </button>

                          {/* Cancel Study */}
                          {!isDone && !isCancelled && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm"
                              onClick={() => {
                                setCancelModalStudy(s);
                                setCancelFormData({ reason: '' });
                              }}
                              title="Cancel Study"
                              style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', padding: '0.25rem 0.5rem' }}
                            >
                              <X size={13} />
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

        {/* ── Table Pagination & Page Size ── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1.25rem', borderTop: '1px solid #e2e8f0', background: '#f8fafc', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Showing <strong>{studies.length}</strong> of <strong>{pagination.total}</strong> imaging studies
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button
              type="button"
              className="lab-btn lab-btn-sm lab-btn-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, padding: '0 0.5rem' }}>
              Page {page} of {pagination.pages}
            </span>
            <button
              type="button"
              className="lab-btn lab-btn-sm lab-btn-secondary"
              disabled={page >= pagination.pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          1. Study Details Drawer
         ───────────────────────────────────────────────────────────── */}
      {inspectStudy && (
        <div className="lab-modal-backdrop" onClick={() => setInspectStudy(null)}>
          <div
            className="lab-modal"
            style={{ maxWidth: '820px', width: '95%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a' }}>
                    Imaging Study: {inspectStudy.studyId || inspectStudy.accessionNumber || inspectStudy.requestId}
                  </h3>
                  {renderStatusBadge(inspectStudy.status)}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Patient: <strong>{inspectStudy.patientName}</strong> ({inspectStudy.patientId}) • Modality: <strong>{inspectStudy.modality}</strong>
                </div>
              </div>
              <button
                type="button"
                className="lab-btn-close"
                onClick={() => setInspectStudy(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Drawer Tab Navigation */}
            <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', padding: '0 1rem' }}>
              {[
                { id: 'overview', label: 'Study Overview' },
                { id: 'request_appt', label: 'Request & Appointment' },
                { id: 'acquisition', label: 'Acquisition & Dose' },
                { id: 'timeline', label: 'Workflow History' },
                { id: 'notes', label: `Notes (${inspectStudy.studyNotesList?.length || 0})` },
                { id: 'attachments', label: `Attachments (${inspectStudy.attachments?.length || 0})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`rad-drawer-tab-btn ${inspectTab === t.id ? 'active' : ''}`}
                  onClick={() => setInspectTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Drawer Content */}
            <div className="lab-modal-body" style={{ padding: '1.25rem', overflowY: 'auto', flex: 1 }}>
              {/* Tab 1: Overview */}
              {inspectTab === 'overview' && (
                <div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
                    <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155', margin: '0 0 0.5rem 0' }}>Patient Information</h4>
                      <div style={{ fontSize: '0.825rem', lineHeight: 1.6 }}>
                        <div><strong>Name:</strong> {inspectStudy.patientName}</div>
                        <div><strong>Patient ID:</strong> {inspectStudy.patientId}</div>
                        <div><strong>Gender:</strong> {inspectStudy.patient?.gender || 'N/A'}</div>
                        <div><strong>Contact:</strong> {inspectStudy.patient?.phone || 'N/A'}</div>
                      </div>
                    </div>

                    <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155', margin: '0 0 0.5rem 0' }}>Clinical Details</h4>
                      <div style={{ fontSize: '0.825rem', lineHeight: 1.6 }}>
                        <div><strong>Procedure:</strong> {inspectStudy.examinationName || inspectStudy.studyType}</div>
                        <div><strong>Body Part:</strong> {inspectStudy.bodyPart}</div>
                        <div><strong>Priority:</strong> {inspectStudy.priority}</div>
                        <div><strong>Clinical Indication:</strong> {inspectStudy.clinicalIndication || 'None documented'}</div>
                      </div>
                    </div>
                  </div>

                  <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155', margin: '0 0 0.5rem 0' }}>Assigned Personnel & Equipment</h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', fontSize: '0.825rem' }}>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Assigned Technologist</span>
                        <strong>{inspectStudy.assignedTechnician ? `${inspectStudy.assignedTechnician.firstName} ${inspectStudy.assignedTechnician.lastName}` : 'Unassigned'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Assigned Radiologist</span>
                        <strong>{inspectStudy.assignedRadiologist ? `Dr. ${inspectStudy.assignedRadiologist.firstName} ${inspectStudy.assignedRadiologist.lastName}` : 'Unassigned'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Scanner / Suite</span>
                        <strong>{inspectStudy.equipment?.name || inspectStudy.room || 'Suite 1'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Safety Checklist</span>
                        <strong>{inspectStudy.preparationCompleted ? 'Verified Safe' : 'Pending Verification'}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Request & Appointment */}
              {inspectTab === 'request_appt' && (
                <div>
                  <div style={{ marginBottom: '1.25rem' }}>
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>Referral Request Details</h4>
                    <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.825rem', lineHeight: 1.6 }}>
                      <div><strong>Request ID:</strong> {inspectStudy.requestId}</div>
                      <div><strong>Referring Doctor:</strong> {inspectStudy.doctorName || 'Attending Physician'}</div>
                      <div><strong>Department:</strong> {inspectStudy.department || 'Clinical Medicine'}</div>
                      <div><strong>Request Date:</strong> {inspectStudy.requestedDate ? new Date(inspectStudy.requestedDate).toLocaleDateString() : 'N/A'}</div>
                      <div><strong>Provisional Diagnosis:</strong> {inspectStudy.provisionalDiagnosis || 'N/A'}</div>
                    </div>
                  </div>

                  <div>
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>Linked Appointment</h4>
                    <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.825rem', lineHeight: 1.6 }}>
                      <div><strong>Appointment ID:</strong> {inspectStudy.appointment?.appointmentId || inspectStudy.appointmentId || 'Direct / Walk-In'}</div>
                      <div><strong>Scheduled Date:</strong> {inspectStudy.scheduledDate ? new Date(inspectStudy.scheduledDate).toLocaleDateString() : 'Unscheduled'}</div>
                      <div><strong>Slot Time:</strong> {inspectStudy.scheduledTime || 'N/A'}</div>
                      <div><strong>Scheduled Room:</strong> {inspectStudy.scheduledRoom || inspectStudy.room || 'Suite 1'}</div>
                      <div><strong>Appointment Status:</strong> {inspectStudy.appointment?.status || inspectStudy.appointmentStatus || 'Scheduled'}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: Acquisition & Dose */}
              {inspectTab === 'acquisition' && (
                <div style={{ fontSize: '0.825rem', lineHeight: 1.6 }}>
                  <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, margin: '0 0 0.5rem 0' }}>Acquisition Parameters</h4>
                    <div><strong>Accession Number:</strong> {inspectStudy.accessionNumber || 'N/A'}</div>
                    <div><strong>Series Acquired:</strong> {inspectStudy.seriesCount || 0}</div>
                    <div><strong>Total DICOM Images:</strong> {inspectStudy.imagesCount || 0}</div>
                    <div><strong>Radiation Dose:</strong> {inspectStudy.radiationDose || 'Not recorded'}</div>
                    <div><strong>Contrast Batch:</strong> {inspectStudy.contrastBatch || 'None / Non-contrast'}</div>
                    <div><strong>Contrast Volume:</strong> {inspectStudy.contrastVolume || 'N/A'}</div>
                  </div>

                  <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, margin: '0 0 0.5rem 0' }}>Quality Check Status</h4>
                    <div><strong>QC Result:</strong> {inspectStudy.qualityCheckStatus || 'Pending'}</div>
                    <div><strong>QC Notes:</strong> {inspectStudy.qualityCheckNotes || 'None'}</div>
                    <div><strong>Technician Study Notes:</strong> {inspectStudy.technicianNotes || inspectStudy.studyNotes || 'None'}</div>
                  </div>
                </div>
              )}

              {/* Tab 4: Workflow History & Hold Timeline */}
              {inspectTab === 'timeline' && (
                <div>
                  <h4 style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.75rem' }}>Audit & Status History</h4>
                  {inspectStudy.activityHistory?.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {inspectStudy.activityHistory.map((h, idx) => (
                        <div key={idx} style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                            <strong style={{ color: '#0891b2' }}>{h.action || 'STATUS_UPDATE'}</strong>
                            <span style={{ color: '#64748b' }}>{h.changedAt ? new Date(h.changedAt).toLocaleString() : ''}</span>
                          </div>
                          <div>Status: <span className="lab-badge">{h.status}</span></div>
                          {h.notes && <div style={{ color: '#334155', marginTop: '0.2rem' }}>{h.notes}</div>}
                          {h.reason && <div style={{ color: '#dc2626', fontWeight: 600 }}>Reason: {h.reason}</div>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No activity history recorded yet.</p>
                  )}

                  {/* Hold History */}
                  {inspectStudy.holdHistory?.length > 0 && (
                    <div style={{ marginTop: '1.25rem' }}>
                      <h4 style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.5rem', color: '#d97706' }}>On-Hold Lineage</h4>
                      {inspectStudy.holdHistory.map((hold, idx) => (
                        <div key={idx} style={{ padding: '0.75rem', background: '#fffbeb', borderRadius: '6px', border: '1px solid #fde68a', fontSize: '0.8rem', marginBottom: '0.5rem' }}>
                          <div><strong>Held At:</strong> {new Date(hold.heldAt).toLocaleString()} by {hold.heldByName}</div>
                          <div><strong>Reason:</strong> {hold.reason}</div>
                          {hold.resumedAt && (
                            <div style={{ marginTop: '0.2rem', color: '#15803d' }}>
                              <strong>Resumed:</strong> {new Date(hold.resumedAt).toLocaleString()} by {hold.resumedByName}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 5: Operational Notes */}
              {inspectTab === 'notes' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, margin: 0 }}>Operational Notes</h4>
                    <button
                      type="button"
                      className="lab-btn lab-btn-sm lab-btn-primary"
                      onClick={() => {
                        setNoteModalStudy(inspectStudy);
                        setNoteFormData({ note: '', category: 'General' });
                      }}
                      style={{ background: '#0891b2', borderColor: '#0e7490' }}
                    >
                      <FileText size={12} /> Add Note
                    </button>
                  </div>

                  {inspectStudy.studyNotesList?.length > 0 ? (
                    inspectStudy.studyNotesList.map((n, idx) => (
                      <div key={idx} className="rad-note-item">
                        <div className="rad-note-header">
                          <span>
                            <strong>{n.authorName}</strong> ({n.authorRole || 'Staff'}) • <span className="lab-badge">{n.category}</span>
                          </span>
                          <span>{new Date(n.createdAt).toLocaleString()}</span>
                        </div>
                        <div className="rad-note-body">{n.note}</div>
                      </div>
                    ))
                  ) : (
                    <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No operational notes added yet.</p>
                  )}
                </div>
              )}

              {/* Tab 6: Attachments */}
              {inspectTab === 'attachments' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, margin: 0 }}>Secure Imaging Attachments</h4>
                    <button
                      type="button"
                      className="lab-btn lab-btn-sm lab-btn-primary"
                      onClick={() => {
                        setUploadModalStudy(inspectStudy);
                        setUploadFile(null);
                      }}
                      style={{ background: '#0891b2', borderColor: '#0e7490' }}
                    >
                      <Upload size={12} /> Upload Attachment
                    </button>
                  </div>

                  {inspectStudy.attachments?.length > 0 ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem' }}>
                      {inspectStudy.attachments.map((att, idx) => (
                        <div key={idx} style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, color: '#0891b2' }}>
                            <Paperclip size={14} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{att.name || 'Document'}</span>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
                            {att.fileType} • {att.size ? `${(att.size / 1024).toFixed(1)} KB` : ''}
                          </div>
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: 'inline-block', marginTop: '0.4rem', fontSize: '0.72rem', color: '#0284c7', textDecoration: 'underline' }}
                          >
                            View Document
                          </a>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No attachments uploaded for this study.</p>
                  )}
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem' }}>
              <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setInspectStudy(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          2. Assign Staff Modal
         ───────────────────────────────────────────────────────────── */}
      {assignModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setAssignModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleAssignSubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Assign Study Staff</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Study: {assignModalStudy.studyId || assignModalStudy.requestId} • {assignModalStudy.modality}
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setAssignModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Primary Imaging Technologist
                  </label>
                  <select
                    className="lab-select"
                    value={assignFormData.technicianId}
                    onChange={(e) => setAssignFormData({ ...assignFormData, technicianId: e.target.value })}
                    style={{ width: '100%' }}
                  >
                    <option value="">Select eligible technician...</option>
                    {staffList.technicians.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.firstName} {t.lastName} ({t.department || 'Radiology'})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Interpreting Radiologist
                  </label>
                  <select
                    className="lab-select"
                    value={assignFormData.radiologistId}
                    onChange={(e) => setAssignFormData({ ...assignFormData, radiologistId: e.target.value })}
                    style={{ width: '100%' }}
                  >
                    <option value="">Select reporting radiologist...</option>
                    {staffList.radiologists.map((r) => (
                      <option key={r._id} value={r._id}>
                        Dr. {r.firstName} {r.lastName} ({r.specialization || 'Diagnostic Radiology'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Assignment / Protocol Instructions
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    placeholder="Provide specific acquisition instructions or scanner preferences..."
                    value={assignFormData.notes}
                    onChange={(e) => setAssignFormData({ ...assignFormData, notes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setAssignModalStudy(null)} disabled={assignSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#0891b2', borderColor: '#0e7490' }} disabled={assignSubmitting}>
                  {assignSubmitting ? 'Saving...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          3. Pre-Scan Safety Checklist Modal
         ───────────────────────────────────────────────────────────── */}
      {safetyModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setSafetyModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSafetySubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a' }}>Pre-Scan Safety Verification</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Verify mandatory safety checklist before initiating scanner acquisition.
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setSafetyModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.825rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={safetyFormData.pregnancyCheck}
                      onChange={(e) => setSafetyFormData({ ...safetyFormData, pregnancyCheck: e.target.checked })}
                    />
                    <span><strong>Pregnancy Screen:</strong> Female patient screened; no pregnancy or protective shielding arranged.</span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.825rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={safetyFormData.mriMetalCheck}
                      onChange={(e) => setSafetyFormData({ ...safetyFormData, mriMetalCheck: e.target.checked })}
                    />
                    <span><strong>Metal / Implant Screen:</strong> No pacemakers, cochlear implants, or non-MRI-safe aneurysm clips.</span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.825rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={safetyFormData.contrastAllergyCheck}
                      onChange={(e) => setSafetyFormData({ ...safetyFormData, contrastAllergyCheck: e.target.checked })}
                    />
                    <span><strong>Contrast Allergy Screen:</strong> No history of anaphylactoid reaction to iodinated / gadolinium contrast.</span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.825rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={safetyFormData.egfrCreatinineCheck}
                      onChange={(e) => setSafetyFormData({ ...safetyFormData, egfrCreatinineCheck: e.target.checked })}
                    />
                    <span><strong>Renal Function (eGFR):</strong> Recent serum creatinine / eGFR within normal limits for IV contrast.</span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.825rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={safetyFormData.fastingCheck}
                      onChange={(e) => setSafetyFormData({ ...safetyFormData, fastingCheck: e.target.checked })}
                    />
                    <span><strong>Fasting / NPO Status:</strong> Verified patient adherence to pre-scan fasting instructions.</span>
                  </label>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Safety Notes / Precautions
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    placeholder="Document any special precautions, chaperone present, or consent notes..."
                    value={safetyFormData.notes}
                    onChange={(e) => setSafetyFormData({ ...safetyFormData, notes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setSafetyModalStudy(null)} disabled={safetySubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#10b981', borderColor: '#059669' }} disabled={safetySubmitting}>
                  {safetySubmitting ? 'Verifying...' : 'Confirm Safety & Mark Ready'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. Start Acquisition Modal
         ───────────────────────────────────────────────────────────── */}
      {startModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setStartModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleStartStudySubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a' }}>Start Scanner Acquisition</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Study: {startModalStudy.studyId || startModalStudy.requestId} • {startModalStudy.examinationName}
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setStartModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Acquisition Equipment / Scanner
                  </label>
                  <select
                    className="lab-select"
                    value={startFormData.equipmentId}
                    onChange={(e) => setStartFormData({ ...startFormData, equipmentId: e.target.value })}
                    style={{ width: '100%' }}
                  >
                    <option value="">Select scanner suite...</option>
                    {equipmentList.map((eq) => (
                      <option key={eq._id} value={eq._id}>
                        {eq.name} ({eq.modality}) — {eq.room || 'Suite'}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                      Radiation Dose / Exposure
                    </label>
                    <input
                      type="text"
                      className="lab-input"
                      placeholder="e.g. 2.5 mSv (DLP 180)"
                      value={startFormData.estimatedDose}
                      onChange={(e) => setStartFormData({ ...startFormData, estimatedDose: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                      Contrast Volume
                    </label>
                    <input
                      type="text"
                      className="lab-input"
                      placeholder="e.g. 75 mL Omnipaque 350"
                      value={startFormData.contrastVolume}
                      onChange={(e) => setStartFormData({ ...startFormData, contrastVolume: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Contrast Batch / Lot Number
                  </label>
                  <input
                    type="text"
                    className="lab-input"
                    placeholder="e.g. LOT-OMN-2026-99"
                    value={startFormData.contrastBatch}
                    onChange={(e) => setStartFormData({ ...startFormData, contrastBatch: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Technician Protocol Notes
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    placeholder="Document protocol adjustments, patient positioning, or cannula gauge..."
                    value={startFormData.technicianNotes}
                    onChange={(e) => setStartFormData({ ...startFormData, technicianNotes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setStartModalStudy(null)} disabled={startSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#0891b2', borderColor: '#0e7490' }} disabled={startSubmitting}>
                  {startSubmitting ? 'Starting...' : 'Start Acquisition Now'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          5. Mark Images Acquired Modal
         ───────────────────────────────────────────────────────────── */}
      {imagesModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setImagesModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleImagesAcquiredSubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a' }}>Log Acquired Images</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Record series count, DICOM instances, and accession confirmation.
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setImagesModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                      Series Count
                    </label>
                    <input
                      type="number"
                      min="1"
                      className="lab-input"
                      value={imagesFormData.seriesCount}
                      onChange={(e) => setImagesFormData({ ...imagesFormData, seriesCount: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                      Total DICOM Images
                    </label>
                    <input
                      type="number"
                      min="1"
                      className="lab-input"
                      value={imagesFormData.imagesCount}
                      onChange={(e) => setImagesFormData({ ...imagesFormData, imagesCount: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Accession Number
                  </label>
                  <input
                    type="text"
                    className="lab-input"
                    value={imagesFormData.accessionNumber}
                    onChange={(e) => setImagesFormData({ ...imagesFormData, accessionNumber: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Acquisition Notes
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    placeholder="All anatomical planes covered without artifact..."
                    value={imagesFormData.technicianNotes}
                    onChange={(e) => setImagesFormData({ ...imagesFormData, technicianNotes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setImagesModalStudy(null)} disabled={imagesSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#4f46e5', borderColor: '#4338ca' }} disabled={imagesSubmitting}>
                  {imagesSubmitting ? 'Saving...' : 'Log Acquired Images'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          6. Quality Check Modal
         ───────────────────────────────────────────────────────────── */}
      {qcModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setQcModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleQualityCheckSubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a' }}>Image Quality Verification (QC)</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Verify scan quality, resolution, contrast opacification, and artifact absence.
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setQcModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Quality Assessment Result
                  </label>
                  <select
                    className="lab-select"
                    value={qcFormData.qualityCheckStatus}
                    onChange={(e) => setQcFormData({ ...qcFormData, qualityCheckStatus: e.target.value })}
                    style={{ width: '100%' }}
                  >
                    <option value="Passed">Passed (Diagnostic Quality Satisfactory)</option>
                    <option value="Failed">Failed (Motion Artifact / Repeat Required)</option>
                    <option value="Pending">Pending Further Inspection</option>
                  </select>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Quality Check Observations
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    value={qcFormData.qualityCheckNotes}
                    onChange={(e) => setQcFormData({ ...qcFormData, qualityCheckNotes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                {qcFormData.qualityCheckStatus === 'Passed' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.825rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={qcFormData.transitionToCompleted}
                      onChange={(e) => setQcFormData({ ...qcFormData, transitionToCompleted: e.target.checked })}
                    />
                    <span>Automatically advance study to <strong>Completed</strong> (hand off to Radiologist).</span>
                  </label>
                )}
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setQcModalStudy(null)} disabled={qcSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#10b981', borderColor: '#059669' }} disabled={qcSubmitting}>
                  {qcSubmitting ? 'Recording...' : 'Submit Quality Check'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          7. Complete Study Modal
         ───────────────────────────────────────────────────────────── */}
      {completeModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setCompleteModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleCompleteStudySubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a' }}>Complete Study Acquisition</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Study: {completeModalStudy.studyId || completeModalStudy.requestId}
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setCompleteModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                      Series Count
                    </label>
                    <input
                      type="number"
                      min="1"
                      className="lab-input"
                      value={completeFormData.seriesCount}
                      onChange={(e) => setCompleteFormData({ ...completeFormData, seriesCount: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                      Total Images
                    </label>
                    <input
                      type="number"
                      min="1"
                      className="lab-input"
                      value={completeFormData.imagesCount}
                      onChange={(e) => setCompleteFormData({ ...completeFormData, imagesCount: e.target.value })}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Final Technician Study Notes
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    value={completeFormData.technicianNotes}
                    onChange={(e) => setCompleteFormData({ ...completeFormData, technicianNotes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '0.75rem', fontSize: '0.8rem', color: '#166534' }}>
                  <strong>Handoff Notice:</strong> Marking this study completed will record actual completion time and notify the interpreting radiologist to draft the diagnostic report.
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setCompleteModalStudy(null)} disabled={completeSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#16a34a', borderColor: '#15803d' }} disabled={completeSubmitting}>
                  {completeSubmitting ? 'Completing...' : 'Mark Study Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          8. Put On Hold Modal
         ───────────────────────────────────────────────────────────── */}
      {holdModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setHoldModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleHoldSubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#b45309' }}>Place Study On Hold</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Study: {holdModalStudy.studyId || holdModalStudy.requestId}
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setHoldModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <p style={{ fontSize: '0.825rem', color: '#475569', marginBottom: '0.75rem' }}>
                  Placing a study on hold halts normal progression while preserving previous status. A mandatory clinical or operational reason is required.
                </p>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Mandatory Hold Reason *
                  </label>
                  <select
                    className="lab-select"
                    onChange={(e) => setHoldFormData({ reason: e.target.value })}
                    style={{ width: '100%', marginBottom: '0.5rem' }}
                  >
                    <option value="">Select common reason or type below...</option>
                    <option value="Patient acute hemodynamic instability">Patient acute hemodynamic instability</option>
                    <option value="Loss of IV cannula / recannulated needed">Loss of IV cannula / recannulation needed</option>
                    <option value="Scanner emergency calibration / cooling cycle">Scanner emergency calibration / cooling cycle</option>
                    <option value="Severe patient claustrophobia / sedation required">Severe patient claustrophobia / sedation required</option>
                    <option value="Awaiting urgent laboratory creatinine clearance">Awaiting urgent laboratory creatinine clearance</option>
                  </select>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    placeholder="Enter specific hold reason..."
                    value={holdFormData.reason}
                    onChange={(e) => setHoldFormData({ reason: e.target.value })}
                    style={{ width: '100%' }}
                    required
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setHoldModalStudy(null)} disabled={holdSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#d97706', borderColor: '#b45309' }} disabled={holdSubmitting}>
                  {holdSubmitting ? 'Placing Hold...' : 'Confirm Hold'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          9. Cancel Study Modal
         ───────────────────────────────────────────────────────────── */}
      {cancelModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setCancelModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleCancelSubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#b91c1c' }}>Cancel Imaging Study</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Study: {cancelModalStudy.studyId || cancelModalStudy.requestId}
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setCancelModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <p style={{ fontSize: '0.825rem', color: '#dc2626', marginBottom: '0.75rem', fontWeight: 600 }}>
                  Warning: Cancellation is permanent. Cancelled studies cannot be continued through normal acquisition.
                </p>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Mandatory Cancellation Reason *
                  </label>
                  <textarea
                    rows={2}
                    className="lab-textarea"
                    placeholder="Patient refused procedure, clinically contraindicated..."
                    value={cancelFormData.reason}
                    onChange={(e) => setCancelFormData({ reason: e.target.value })}
                    style={{ width: '100%' }}
                    required
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setCancelModalStudy(null)} disabled={cancelSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn" style={{ background: '#dc2626', color: '#fff', border: '1px solid #b91c1c' }} disabled={cancelSubmitting}>
                  {cancelSubmitting ? 'Cancelling...' : 'Confirm Permanent Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          10. Add Study Note Modal
         ───────────────────────────────────────────────────────────── */}
      {noteModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setNoteModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleNoteSubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a' }}>Add Operational Study Note</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Study: {noteModalStudy.studyId || noteModalStudy.requestId}
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setNoteModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Note Category
                  </label>
                  <select
                    className="lab-select"
                    value={noteFormData.category}
                    onChange={(e) => setNoteFormData({ ...noteFormData, category: e.target.value })}
                    style={{ width: '100%' }}
                  >
                    <option value="General">General Operational</option>
                    <option value="Technical">Technical / Scanner Setup</option>
                    <option value="Safety">Patient Safety</option>
                    <option value="Clinical">Clinical Observation</option>
                    <option value="Administrative">Administrative / Transport</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Note Text *
                  </label>
                  <textarea
                    rows={3}
                    className="lab-textarea"
                    placeholder="Enter observations, protocol modifications, or patient tolerance..."
                    value={noteFormData.note}
                    onChange={(e) => setNoteFormData({ ...noteFormData, note: e.target.value })}
                    style={{ width: '100%' }}
                    required
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setNoteModalStudy(null)} disabled={noteSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#0891b2', borderColor: '#0e7490' }} disabled={noteSubmitting}>
                  {noteSubmitting ? 'Saving...' : 'Save Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          11. Upload Attachment Modal
         ───────────────────────────────────────────────────────────── */}
      {uploadModalStudy && (
        <div className="lab-modal-backdrop" onClick={() => setUploadModalStudy(null)}>
          <div className="lab-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleUploadSubmit}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a' }}>Upload Study Attachment</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                    Study: {uploadModalStudy.studyId || uploadModalStudy.requestId}
                  </p>
                </div>
                <button type="button" className="lab-btn-close" onClick={() => setUploadModalStudy(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ padding: '1rem 1.25rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                    Select File (PDF, Image, or DICOM preview)
                  </label>
                  <input
                    type="file"
                    className="lab-input"
                    onChange={(e) => setUploadFile(e.target.files[0] || null)}
                    style={{ width: '100%', padding: '0.5rem' }}
                    required
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setUploadModalStudy(null)} disabled={uploadSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-primary" style={{ background: '#0891b2', borderColor: '#0e7490' }} disabled={uploadSubmitting || !uploadFile}>
                  {uploadSubmitting ? 'Uploading...' : 'Upload Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
