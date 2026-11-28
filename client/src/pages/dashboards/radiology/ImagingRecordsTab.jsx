/**
 * Imaging Records Tab (Page 7 of 7)
 * 
 * Complete Full-Stack Implementation:
 * - 12 Dynamic Database-Driven Summary Cards with Click-to-Filter
 * - 19-Column Centralized Worklist Table with multi-criteria filters, search, sorting & pagination
 * - Patient-Wise Longitudinal Imaging History Drawer & Timeline
 * - 7-Section Comprehensive Record Details Drawer (A. Patient, B. Request, C. Appointment, D. Study, E. Report, F. Attachments, G. Timeline)
 * - Secure Attachment Management (Upload, Preview, Download, Delete, MIME & size validation)
 * - Official Diagnostic Report Viewer with Release Policy Enforcement
 * - Print-Ready Modals for Diagnostic Report and Longitudinal Patient Chart
 * - Hospital & Branch Isolation and IDOR Protection
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  History,
  Search,
  RefreshCw,
  Eye,
  Printer,
  FileCheck,
  Calendar,
  User,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  RotateCcw,
  Clock,
  Layers,
  Activity,
  FileText,
  UploadCloud,
  Download,
  Trash2,
  SlidersHorizontal,
  ArrowUpDown,
  Building2,
  Tag,
  ExternalLink,
  ChevronDown,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { radiologyService } from '../../../services/radiology.service';
import { useAuth } from '../../../context/useAuth';

export default function ImagingRecordsTab({ activeRecord, onNavigateTab }) {
  const { user } = useAuth();
  const userRole = (user?.roleName || user?.role?.name || user?.role || '').toUpperCase();
  const isPatient = userRole === 'PATIENT';

  // ── Data State ──────────────────────────────────────────────────
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState({
    totalRecords: 0,
    totalPatients: 0,
    totalStudies: 0,
    xrayRecords: 0,
    ctRecords: 0,
    mriRecords: 0,
    ultrasoundRecords: 0,
    otherRecords: 0,
    reportsAvailable: 0,
    pendingReports: 0,
    releasedReports: 0,
    withAttachments: 0,
  });

  // ── Pagination & Sorting ────────────────────────────────────────
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, pages: 1 });
  const [sortBy, setSortBy] = useState('createdAt');
  const [order, setOrder] = useState('desc');

  // ── Filters State ───────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [modalityFilter, setModalityFilter] = useState('all');
  const [procedureFilter, setProcedureFilter] = useState('all');
  const [studyStatusFilter, setStudyStatusFilter] = useState('all');
  const [reportStatusFilter, setReportStatusFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [attachmentFilter, setAttachmentFilter] = useState('all'); // all, with, without
  const [datePreset, setDatePreset] = useState('all'); // all, today, week, month, custom
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [cardFilter, setCardFilter] = useState('');

  // ── Active Selection Drawers & Modals ───────────────────────────
  // 1. Full 7-Section Record Inspection Drawer
  const [selectedRecordId, setSelectedRecordId] = useState(null);
  const [selectedRecordDetail, setSelectedRecordDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeDetailSection, setActiveDetailSection] = useState('all'); // all, patient, request, study, report, attachments, timeline

  // 2. Patient Longitudinal History Drawer
  const [historyPatientId, setHistoryPatientId] = useState(null);
  const [patientHistoryData, setPatientHistoryData] = useState(null);
  const [loadingPatientHistory, setLoadingPatientHistory] = useState(false);

  // 3. Attachments Gallery & Upload Modal
  const [attachmentModalRecord, setAttachmentModalRecord] = useState(null);
  const [uploadCategory, setUploadCategory] = useState('Clinical Image');
  const [uploadCustomName, setUploadCustomName] = useState('');
  const [uploadFile, setUploadFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // 4. Diagnostic Report Viewer Modal
  const [reportViewRecord, setReportViewRecord] = useState(null);

  // 5. Official Branded Print Modal (Report or Patient History)
  const [printType, setPrintType] = useState(null); // 'report' | 'patient-history'
  const [printData, setPrintData] = useState(null);
  const [loadingPrint, setLoadingPrint] = useState(false);

  // ── Load Records List & Summary ─────────────────────────────────
  const loadRecords = useCallback(
    async (pageToLoad = pagination.page) => {
      setLoading(true);
      setError('');
      try {
        const queryParams = {
          page: pageToLoad,
          limit: pagination.limit,
          sortBy,
          order,
          search: search.trim() || undefined,
          modality: modalityFilter !== 'all' ? modalityFilter : undefined,
          procedure: procedureFilter !== 'all' ? procedureFilter : undefined,
          studyStatus: studyStatusFilter !== 'all' ? studyStatusFilter : undefined,
          reportStatus: reportStatusFilter !== 'all' ? reportStatusFilter : undefined,
          branch: branchFilter !== 'all' ? branchFilter : undefined,
          hasAttachments: attachmentFilter !== 'all' ? attachmentFilter : undefined,
          cardFilter: cardFilter || undefined,
          datePreset: datePreset !== 'custom' ? datePreset : undefined,
          startDate: datePreset === 'custom' && startDate ? startDate : undefined,
          endDate: datePreset === 'custom' && endDate ? endDate : undefined,
        };

        const res = await radiologyService.getImagingRecords(queryParams);
        const list = Array.isArray(res.data) ? res.data : (res.data?.data || []);
        setRecords(list);

        if (res.summary || res.data?.summary) {
          setSummary(res.summary || res.data.summary);
        }
        if (res.pagination || res.data?.pagination) {
          setPagination(res.pagination || res.data.pagination);
        }
      } catch (err) {
        console.error('Failed to load imaging records:', err);
        setError(err.message || 'Failed to retrieve imaging records directory.');
      } finally {
        setLoading(false);
      }
    },
    [
      pagination.limit,
      pagination.page,
      sortBy,
      order,
      search,
      modalityFilter,
      procedureFilter,
      studyStatusFilter,
      reportStatusFilter,
      branchFilter,
      attachmentFilter,
      cardFilter,
      datePreset,
      startDate,
      endDate,
    ]
  );

  // Trigger data load on filter changes
  useEffect(() => {
    loadRecords(1);
  }, [
    search,
    modalityFilter,
    procedureFilter,
    studyStatusFilter,
    reportStatusFilter,
    branchFilter,
    attachmentFilter,
    cardFilter,
    datePreset,
    startDate,
    endDate,
    sortBy,
    order,
  ]);

  // Handle activeRecord prop passed from parent coordinator
  useEffect(() => {
    if (activeRecord) {
      const recId = activeRecord._id || activeRecord.id;
      if (recId) handleOpenDetailDrawer(recId);
    }
  }, [activeRecord]);

  // ── Open 7-Section Record Detail Drawer ──────────────────────────
  const handleOpenDetailDrawer = async (recordId) => {
    setSelectedRecordId(recordId);
    setLoadingDetail(true);
    try {
      const res = await radiologyService.getImagingRecordById(recordId);
      setSelectedRecordDetail(res.data?.data || res.data || null);
    } catch (err) {
      console.error('Failed to fetch detailed record:', err);
      setError('Could not load detailed record information.');
    } finally {
      setLoadingDetail(false);
    }
  };

  // ── Open Patient Longitudinal History Drawer ────────────────────
  const handleOpenPatientHistory = async (patientId) => {
    setHistoryPatientId(patientId);
    setLoadingPatientHistory(true);
    try {
      const res = await radiologyService.getPatientHistory(patientId);
      setPatientHistoryData(res.data?.data || res.data || null);
    } catch (err) {
      console.error('Failed to fetch patient imaging history:', err);
      setError('Could not load patient imaging history.');
    } finally {
      setLoadingPatientHistory(false);
    }
  };

  // ── Open Attachments Gallery Modal ──────────────────────────────
  const handleOpenAttachmentsModal = (record) => {
    setAttachmentModalRecord(record);
    setUploadCustomName('');
    setUploadFile(null);
    setUploadError('');
  };

  // Handle File Upload
  const handleUploadAttachment = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      setUploadError('Please select a file to upload');
      return;
    }
    if (uploadFile.size > 15 * 1024 * 1024) {
      setUploadError('File size exceeds the 15 MB limit');
      return;
    }

    setUploading(true);
    setUploadError('');
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('category', uploadCategory);
      if (uploadCustomName.trim()) {
        formData.append('name', uploadCustomName.trim());
      }

      const res = await radiologyService.uploadRecordAttachment(attachmentModalRecord._id, formData);
      const updatedAttachments = res.data?.data || res.data || [];

      // Update in local modal record
      setAttachmentModalRecord((prev) => ({
        ...prev,
        attachments: updatedAttachments,
      }));

      // Update in table records
      setRecords((prev) =>
        prev.map((r) =>
          r._id === attachmentModalRecord._id
            ? {
                ...r,
                attachments: updatedAttachments,
                attachmentCount: updatedAttachments.length,
                attachmentAvailability: `${updatedAttachments.length} file${updatedAttachments.length > 1 ? 's' : ''}`,
              }
            : r
        )
      );

      // Reset upload form
      setUploadFile(null);
      setUploadCustomName('');
      loadRecords(pagination.page);
    } catch (err) {
      console.error('Failed to upload attachment:', err);
      setUploadError(err.message || 'Failed to upload attachment.');
    } finally {
      setUploading(false);
    }
  };

  // Handle Delete Attachment
  const handleDeleteAttachment = async (attachmentId) => {
    if (!window.confirm('Are you sure you want to remove this attachment from the imaging record?')) {
      return;
    }
    try {
      const res = await radiologyService.deleteRecordAttachment(attachmentModalRecord._id, attachmentId);
      const updatedAttachments = res.data?.data || res.data || [];

      setAttachmentModalRecord((prev) => ({
        ...prev,
        attachments: updatedAttachments,
      }));

      setRecords((prev) =>
        prev.map((r) =>
          r._id === attachmentModalRecord._id
            ? {
                ...r,
                attachments: updatedAttachments,
                attachmentCount: updatedAttachments.length,
                attachmentAvailability: updatedAttachments.length > 0 ? `${updatedAttachments.length} files` : 'No attachments',
              }
            : r
        )
      );
      loadRecords(pagination.page);
    } catch (err) {
      console.error('Failed to delete attachment:', err);
      alert(err.message || 'Could not delete attachment.');
    }
  };

  // ── Open Print View (Report or Patient History) ──────────────────
  const handlePrintReport = async (recordId) => {
    setLoadingPrint(true);
    setPrintType('report');
    try {
      const res = await radiologyService.getImagingRecordPrint(recordId);
      setPrintData(res.data?.data || res.data || null);
    } catch (err) {
      console.error('Failed to generate printable report:', err);
      alert('Could not generate printable diagnostic sheet.');
      setPrintType(null);
    } finally {
      setLoadingPrint(false);
    }
  };

  const handlePrintPatientHistory = async (patientId) => {
    setLoadingPrint(true);
    setPrintType('patient-history');
    try {
      const res = await radiologyService.getPatientHistoryPrint(patientId);
      setPrintData(res.data?.data || res.data || null);
    } catch (err) {
      console.error('Failed to generate printable patient history:', err);
      alert('Could not generate printable patient history chart.');
      setPrintType(null);
    } finally {
      setLoadingPrint(false);
    }
  };

  // ── Summary Card Click Filter Handler ───────────────────────────
  const handleCardClick = (cardKey) => {
    if (cardFilter === cardKey) {
      setCardFilter('');
    } else {
      setCardFilter(cardKey);
    }
  };

  // Reset All Filters
  const handleClearFilters = () => {
    setSearch('');
    setModalityFilter('all');
    setProcedureFilter('all');
    setStudyStatusFilter('all');
    setReportStatusFilter('all');
    setBranchFilter('all');
    setAttachmentFilter('all');
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setCardFilter('');
  };

  // ── Modality Badge Color Mapper ─────────────────────────────────
  const getModalityBadgeStyle = (modality) => {
    const m = (modality || '').toLowerCase();
    if (m.includes('ct')) return { background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' };
    if (m.includes('mri')) return { background: '#f3e8ff', color: '#7e22ce', border: '1px solid #e9d5ff' };
    if (m.includes('x-ray') || m.includes('xray')) return { background: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd' };
    if (m.includes('ultrasound') || m.includes('us')) return { background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0' };
    if (m.includes('mammography')) return { background: '#fce7f3', color: '#be185d', border: '1px solid #fbcfe8' };
    return { background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' };
  };

  // ── Status Badge Color Mapper ───────────────────────────────────
  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case 'Released':
      case 'Completed':
      case 'Verified':
        return { background: '#dcfce7', color: '#15803d' };
      case 'In Progress':
      case 'Images Acquired':
      case 'Quality Check':
      case 'Under Review':
        return { background: '#e0f2fe', color: '#0369a1' };
      case 'Scheduled':
      case 'Patient Ready':
      case 'Report Draft':
      case 'Report Pending Verification':
        return { background: '#fef3c7', color: '#b45309' };
      case 'Returned for Correction':
      case 'On Hold':
        return { background: '#ffedd5', color: '#c2410c' };
      case 'Cancelled':
      case 'Rejected':
        return { background: '#fee2e2', color: '#b91c1c' };
      default:
        return { background: '#f1f5f9', color: '#475569' };
    }
  };

  return (
    <div className="lab-container" style={{ padding: '1.25rem 1.5rem', background: '#f8fafc', minHeight: '100%' }}>
      {/* ── Page Header ── */}
      <div className="lab-header" style={{ marginBottom: '1.25rem' }}>
        <div className="lab-header-left">
          <div className="rad-header-badge" style={{ color: '#0891b2', background: 'rgba(8,145,178,0.1)' }}>
            <History size={13} />
            <span>CENTRALIZED IMAGING ARCHIVE</span>
          </div>
          <h1 className="lab-header-title" style={{ color: '#0f172a', margin: '0.25rem 0' }}>
            Imaging Records & Patient History
          </h1>
          <p className="lab-header-subtitle" style={{ color: '#64748b', fontSize: '0.875rem' }}>
            Comprehensive directory of patients' longitudinal imaging history, verified diagnostic reports, scan acquisitions, and secure attachments.
          </p>
        </div>
        <div className="lab-header-actions" style={{ display: 'flex', gap: '0.65rem' }}>
          </div>
      </div>

      {error && (
        <div className="lab-alert-banner lab-alert-banner-error" style={{ marginBottom: '1.25rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
          <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={() => loadRecords(1)} style={{ marginLeft: 'auto' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── 12 Dynamic Database-Driven Summary Cards ── */}
      <div
        className="rad-records-kpi-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
          gap: '0.75rem',
          marginBottom: '1.25rem',
        }}
      >
        {/* Card 1: Total Records */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'totalRecords' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('totalRecords')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Total Records</span>
            <History size={14} style={{ color: '#0891b2' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', margin: '0.2rem 0' }}>
            {summary.totalRecords || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>All cataloged studies</span>
        </div>

        {/* Card 2: Patients with History */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'totalPatients' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('totalPatients')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Total Patients</span>
            <User size={14} style={{ color: '#4338ca' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#4338ca', margin: '0.2rem 0' }}>
            {summary.totalPatients || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Distinct patients</span>
        </div>

        {/* Card 3: Total Studies */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'totalStudies' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('totalStudies')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Imaging Studies</span>
            <Activity size={14} style={{ color: '#0284c7' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0284c7', margin: '0.2rem 0' }}>
            {summary.totalStudies || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Acquisitions tracked</span>
        </div>

        {/* Card 4: X-Ray Records */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'xrayRecords' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('xrayRecords')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>X-Ray Records</span>
            <Layers size={14} style={{ color: '#0369a1' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0369a1', margin: '0.2rem 0' }}>
            {summary.xrayRecords || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>CR / DR Radiography</span>
        </div>

        {/* Card 5: CT Records */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'ctRecords' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('ctRecords')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>CT Records</span>
            <Layers size={14} style={{ color: '#b45309' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#b45309', margin: '0.2rem 0' }}>
            {summary.ctRecords || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Computed Tomography</span>
        </div>

        {/* Card 6: MRI Records */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'mriRecords' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('mriRecords')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>MRI Records</span>
            <Layers size={14} style={{ color: '#7e22ce' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#7e22ce', margin: '0.2rem 0' }}>
            {summary.mriRecords || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Magnetic Resonance</span>
        </div>

        {/* Card 7: Ultrasound Records */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'ultrasoundRecords' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('ultrasoundRecords')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Ultrasound</span>
            <Layers size={14} style={{ color: '#15803d' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#15803d', margin: '0.2rem 0' }}>
            {summary.ultrasoundRecords || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Sonography scans</span>
        </div>

        {/* Card 8: Other Modalities */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'otherRecords' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('otherRecords')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Other Modalities</span>
            <Layers size={14} style={{ color: '#be185d' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#be185d', margin: '0.2rem 0' }}>
            {summary.otherRecords || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Mammography, PET-CT</span>
        </div>

        {/* Card 9: Reports Available */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'reportsAvailable' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('reportsAvailable')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Reports Available</span>
            <FileCheck size={14} style={{ color: '#059669' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#059669', margin: '0.2rem 0' }}>
            {summary.reportsAvailable || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Drafted & verified</span>
        </div>

        {/* Card 10: Pending Reports */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'pendingReports' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('pendingReports')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Pending Reports</span>
            <Clock size={14} style={{ color: '#d97706' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#d97706', margin: '0.2rem 0' }}>
            {summary.pendingReports || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Awaiting verification</span>
        </div>

        {/* Card 11: Released Reports */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'releasedReports' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('releasedReports')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Released Reports</span>
            <CheckCircle2 size={14} style={{ color: '#16a34a' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#16a34a', margin: '0.2rem 0' }}>
            {summary.releasedReports || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Visible to EMR & patients</span>
        </div>

        {/* Card 12: With Attachments */}
        <div
          className={`rad-kpi-stat-card ${cardFilter === 'withAttachments' ? 'active-filter-card' : ''}`}
          onClick={() => handleCardClick('withAttachments')}
          style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>With Attachments</span>
            <Paperclip size={14} style={{ color: '#6366f1' }} />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#6366f1', margin: '0.2rem 0' }}>
            {summary.withAttachments || 0}
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Images & PDFs stored</span>
        </div>
      </div>

      {/* ── Multi-Criteria Search & Filter Toolbar ── */}
      <div className="lab-card" style={{ marginBottom: '1.25rem', padding: '1rem', background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Search Box */}
          <div style={{ flex: '1 1 260px', position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search by Patient Name, ID, Accession, Study ID, Report ID..."
              className="lab-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: '100%', paddingLeft: '2.1rem', fontSize: '0.875rem' }}
            />
          </div>

          {/* Modality Filter */}
          <div style={{ minWidth: '135px' }}>
            <select className="lab-select" value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value)} style={{ width: '100%', fontSize: '0.85rem' }}>
              <option value="all">All Modalities</option>
              <option value="X-Ray">X-Ray (CR/DR)</option>
              <option value="CT Scan">CT Scan</option>
              <option value="MRI">MRI</option>
              <option value="Ultrasound">Ultrasound</option>
              <option value="Mammography">Mammography</option>
              <option value="PET Scan">PET Scan</option>
            </select>
          </div>

          {/* Study Status Filter */}
          <div style={{ minWidth: '135px' }}>
            <select className="lab-select" value={studyStatusFilter} onChange={(e) => setStudyStatusFilter(e.target.value)} style={{ width: '100%', fontSize: '0.85rem' }}>
              <option value="all">All Study States</option>
              <option value="Scheduled">Scheduled</option>
              <option value="In Progress">In Progress</option>
              <option value="Images Acquired">Images Acquired</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          {/* Report Release Filter */}
          <div style={{ minWidth: '135px' }}>
            <select className="lab-select" value={reportStatusFilter} onChange={(e) => setReportStatusFilter(e.target.value)} style={{ width: '100%', fontSize: '0.85rem' }}>
              <option value="all">All Report States</option>
              <option value="Released">Released (EMR & Patient)</option>
              <option value="Unreleased">Unreleased (Internal)</option>
              <option value="Verified">Verified Sign-off</option>
              <option value="Report Draft">Draft Reports</option>
              <option value="Returned for Correction">Returned for Correction</option>
            </select>
          </div>

          {/* Attachment Filter */}
          <div style={{ minWidth: '135px' }}>
            <select className="lab-select" value={attachmentFilter} onChange={(e) => setAttachmentFilter(e.target.value)} style={{ width: '100%', fontSize: '0.85rem' }}>
              <option value="all">All Attachments</option>
              <option value="with">With Attachments</option>
              <option value="without">Without Attachments</option>
            </select>
          </div>

          {/* Date Presets */}
          <div style={{ minWidth: '125px' }}>
            <select className="lab-select" value={datePreset} onChange={(e) => setDatePreset(e.target.value)} style={{ width: '100%', fontSize: '0.85rem' }}>
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="week">Past 7 Days</option>
              <option value="month">This Month</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* Custom Date Pickers */}
          {datePreset === 'custom' && (
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <input
                type="date"
                className="lab-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                style={{ fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
              />
              <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>to</span>
              <input
                type="date"
                className="lab-input"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                style={{ fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
              />
            </div>
          )}

          {/* Active Filter Indicator & Clear Button */}
          {(search || modalityFilter !== 'all' || studyStatusFilter !== 'all' || reportStatusFilter !== 'all' || attachmentFilter !== 'all' || datePreset !== 'all' || cardFilter) && (
            <button
              className="lab-btn lab-btn-sm"
              onClick={handleClearFilters}
              style={{ color: '#ef4444', background: '#fee2e2', border: '1px solid #fecaca', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
            >
              <X size={13} />
              <span>Clear Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* ── 19-Column Worklist Table ── */}
      <div className="lab-card" style={{ background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <div className="lab-table-container" style={{ overflowX: 'auto', width: '100%' }}>
          {loading ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
              <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
              <p style={{ fontWeight: 600, color: '#475569' }}>Loading patient imaging records...</p>
            </div>
          ) : records.length === 0 ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
              <History size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
              <p style={{ fontWeight: 600, color: '#475569', fontSize: '0.95rem' }}>No imaging records found.</p>
              <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Try adjusting your search query, modality, or date filters.</p>
            </div>
          ) : (
            <table className="lab-table" style={{ width: '100%', fontSize: '0.825rem', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Record ID</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Patient ID</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Patient Name</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Study ID / Accession</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Request ID</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Appt ID</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Modality</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Procedure / Exam</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Body Part</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Study Date</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Referring Doctor</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Interpreting Radiologist</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Study Status</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Report Status</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Release State</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Attachments</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Branch</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Last Updated</th>
                  <th style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => {
                  const isReleased = r.isReleased || r.reportReleaseStatus === 'Released';
                  const hasAttachments = (r.attachments || []).length > 0;

                  return (
                    <tr key={r._id || r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      {/* Col 1: Record ID */}
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        <span className="font-mono" style={{ color: '#0891b2', fontWeight: 600 }}>
                          {r.recordId}
                        </span>
                      </td>

                      {/* Col 2: Patient ID */}
                      <td style={{ padding: '0.6rem 0.75rem', whiteSpace: 'nowrap' }}>
                        <span className="font-mono" style={{ color: '#475569' }}>
                          {r.patientId}
                        </span>
                      </td>

                      {/* Col 3: Patient Name */}
                      <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600, color: '#0f172a' }}>
                        {r.patientName}
                      </td>

                      {/* Col 4: Study ID */}
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        <span className="font-mono text-xs" style={{ color: '#0284c7' }}>
                          {r.studyId}
                        </span>
                      </td>

                      {/* Col 5: Request ID */}
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        <span className="font-mono text-xs" style={{ color: '#64748b' }}>
                          {r.requestId}
                        </span>
                      </td>

                      {/* Col 6: Appointment ID */}
                      <td style={{ padding: '0.6rem 0.75rem', color: '#64748b', fontSize: '0.75rem' }}>
                        {r.appointmentId || 'N/A'}
                      </td>

                      {/* Col 7: Modality */}
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        <span
                          className="lab-badge"
                          style={{
                            ...getModalityBadgeStyle(r.modality),
                            fontSize: '0.725rem',
                            fontWeight: 600,
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                          }}
                        >
                          {r.modality}
                        </span>
                      </td>

                      {/* Col 8: Procedure */}
                      <td style={{ padding: '0.6rem 0.75rem', maxWidth: '170px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.procedureName}>
                        <div style={{ fontWeight: 600, color: '#1e293b' }}>{r.procedureName}</div>
                      </td>

                      {/* Col 9: Body Part */}
                      <td style={{ padding: '0.6rem 0.75rem', color: '#64748b' }}>
                        {r.bodyPart}
                      </td>

                      {/* Col 10: Study Date */}
                      <td style={{ padding: '0.6rem 0.75rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                        {r.studyDate ? new Date(r.studyDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                      </td>

                      {/* Col 11: Referring Doctor */}
                      <td style={{ padding: '0.6rem 0.75rem', color: '#334155' }}>
                        {r.referringDoctor}
                      </td>

                      {/* Col 12: Assigned Radiologist */}
                      <td style={{ padding: '0.6rem 0.75rem', color: '#334155' }}>
                        {r.assignedRadiologist}
                      </td>

                      {/* Col 13: Study Status */}
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        <span
                          className="lab-badge"
                          style={{
                            ...getStatusBadgeStyle(r.studyStatus),
                            fontSize: '0.725rem',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {r.studyStatus}
                        </span>
                      </td>

                      {/* Col 14: Report Status */}
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        <span
                          className="lab-badge"
                          style={{
                            ...getStatusBadgeStyle(r.reportStatus),
                            fontSize: '0.725rem',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {r.reportStatus}
                        </span>
                      </td>

                      {/* Col 15: Release State */}
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        {isReleased ? (
                          <span
                            className="lab-badge"
                            style={{
                              background: '#dcfce7',
                              color: '#15803d',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              fontSize: '0.725rem',
                            }}
                          >
                            <CheckCircle2 size={11} /> RELEASED
                          </span>
                        ) : (
                          <span
                            className="lab-badge"
                            style={{
                              background: '#fef3c7',
                              color: '#b45309',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              fontSize: '0.725rem',
                            }}
                          >
                            <Clock size={11} /> UNRELEASED
                          </span>
                        )}
                      </td>

                      {/* Col 16: Attachments */}
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        {hasAttachments ? (
                          <span
                            style={{
                              cursor: 'pointer',
                              color: '#0284c7',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                            }}
                            onClick={() => handleOpenAttachmentsModal(r)}
                            title="Click to view/download attachments"
                          >
                            <Paperclip size={12} />
                            {r.attachmentCount} file{r.attachmentCount > 1 ? 's' : ''}
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>None</span>
                        )}
                      </td>

                      {/* Col 17: Branch */}
                      <td style={{ padding: '0.6rem 0.75rem', color: '#64748b', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                        {r.branch}
                      </td>

                      {/* Col 18: Last Updated */}
                      <td style={{ padding: '0.6rem 0.75rem', color: '#64748b', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                        {r.updatedAt ? new Date(r.updatedAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'N/A'}
                      </td>

                      {/* Col 19: Actions */}
                      <td style={{ padding: '0.6rem 0.75rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          {/* Action 1: View Record Drawer */}
                          <button
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => handleOpenDetailDrawer(r._id)}
                            title="Inspect full 7-section record"
                            style={{ padding: '0.3rem 0.5rem' }}
                          >
                            <Eye size={13} />
                          </button>

                          {/* Action 2: View Report */}
                          <button
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => setReportViewRecord(r)}
                            title="View diagnostic interpretation"
                            style={{ padding: '0.3rem 0.5rem', color: '#0891b2' }}
                          >
                            <FileText size={13} />
                          </button>

                          {/* Action 3: Attachments Gallery */}
                          <button
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => handleOpenAttachmentsModal(r)}
                            title="Manage attachments & clinical images"
                            style={{ padding: '0.3rem 0.5rem', color: '#6366f1' }}
                          >
                            <Paperclip size={13} />
                          </button>

                          {/* Action 4: Patient Longitudinal History */}
                          <button
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => handleOpenPatientHistory(r.patientId)}
                            title="View longitudinal patient imaging history"
                            style={{ padding: '0.3rem 0.5rem', color: '#4338ca' }}
                          >
                            <History size={13} />
                          </button>

                          {/* Action 5: Print Diagnostic Sheet */}
                          <button
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            onClick={() => handlePrintReport(r._id)}
                            title="Print official diagnostic report"
                            style={{ padding: '0.3rem 0.5rem', color: '#059669' }}
                          >
                            <Printer size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* ── Pagination Controls ── */}
        {!loading && pagination.pages > 1 && (
          <div
            style={{
              padding: '0.75rem 1rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: '1px solid #e2e8f0',
              background: '#ffffff',
            }}
          >
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Showing {records.length} of {pagination.total} records (Page {pagination.page} of {pagination.pages})
            </span>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                className="lab-btn lab-btn-sm lab-btn-secondary"
                disabled={pagination.page <= 1}
                onClick={() => loadRecords(pagination.page - 1)}
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <button
                className="lab-btn lab-btn-sm lab-btn-secondary"
                disabled={pagination.page >= pagination.pages}
                onClick={() => loadRecords(pagination.page + 1)}
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          DRAWER 1: FULL 7-SECTION RECORD INSPECTION DRAWER
      ───────────────────────────────────────────────────────────── */}
      {selectedRecordId && (
        <div
          className="rad-modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.6)',
            display: 'flex',
            justifyContent: 'flex-end',
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedRecordId(null);
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '820px',
              background: '#ffffff',
              height: '100%',
              overflowY: 'auto',
              boxShadow: '-4px 0 24px rgba(0,0,0,0.15)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Drawer Header */}
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                position: 'sticky',
                top: 0,
                background: '#ffffff',
                zIndex: 10,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <History size={18} style={{ color: '#0891b2' }} />
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                    Imaging Record Details
                  </h2>
                  <span className="font-mono text-xs" style={{ background: '#e0f2fe', color: '#0369a1', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                    {selectedRecordDetail?.reportId || selectedRecordId}
                  </span>
                </div>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Complete diagnostic acquisition, report findings, clinical history & timeline
                </span>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  className="lab-btn lab-btn-sm lab-btn-secondary"
                  onClick={() => handlePrintReport(selectedRecordId)}
                  title="Print Diagnostic Sheet"
                >
                  <Printer size={14} /> Print
                </button>
                <button
                  className="lab-btn lab-btn-sm lab-btn-secondary"
                  onClick={() => setSelectedRecordId(null)}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {loadingDetail || !selectedRecordDetail ? (
              <div style={{ padding: '4rem', textAlign: 'center', color: '#94a3b8' }}>
                <RefreshCw size={32} className="animate-spin" style={{ margin: '0 auto 1rem', color: '#0891b2' }} />
                <p>Loading record details...</p>
              </div>
            ) : (
              <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                {/* Section A: Patient Details */}
                <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <User size={15} style={{ color: '#0891b2' }} /> SECTION A: PATIENT DEMOGRAPHICS
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem', fontSize: '0.825rem' }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Full Name</span>
                      <strong style={{ color: '#0f172a' }}>
                        {selectedRecordDetail.patientName || (selectedRecordDetail.patient ? `${selectedRecordDetail.patient.firstName || ''} ${selectedRecordDetail.patient.lastName || ''}`.trim() : 'Patient')}
                      </strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Patient ID / MRN</span>
                      <span className="font-mono" style={{ color: '#0891b2', fontWeight: 600 }}>
                        {selectedRecordDetail.patientId || selectedRecordDetail.patient?.patientId || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Gender & Blood</span>
                      <span>
                        {selectedRecordDetail.patient?.gender || selectedRecordDetail.patientGender || 'Unspecified'} • {selectedRecordDetail.patient?.bloodGroup || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Contact Phone</span>
                      <span>{selectedRecordDetail.patient?.phone || selectedRecordDetail.patientPhone || 'N/A'}</span>
                    </div>
                  </div>
                </div>

                {/* Section B: Request Details */}
                <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <FileText size={15} style={{ color: '#0284c7' }} /> SECTION B: IMAGING REQUEST DETAILS
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem', fontSize: '0.825rem' }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Request ID</span>
                      <span className="font-mono text-xs" style={{ color: '#0284c7', fontWeight: 600 }}>
                        {selectedRecordDetail.requestId || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Ordering Physician</span>
                      <strong>
                        {selectedRecordDetail.doctorName || (selectedRecordDetail.doctor?.firstName ? `Dr. ${selectedRecordDetail.doctor.firstName} ${selectedRecordDetail.doctor.lastName || ''}`.trim() : 'Attending Physician')}
                      </strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Priority & Contrast</span>
                      <span className="lab-badge" style={{ background: '#fee2e2', color: '#b91c1c' }}>
                        {selectedRecordDetail.priority || 'Routine'}
                      </span>
                      {selectedRecordDetail.contrastRequired && (
                        <span className="lab-badge" style={{ background: '#fef3c7', color: '#b45309', marginLeft: '0.3rem' }}>
                          Contrast: Yes
                        </span>
                      )}
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Clinical Indication</span>
                      <span>{selectedRecordDetail.clinicalIndication || 'Routine evaluation'}</span>
                    </div>
                  </div>
                </div>

                {/* Section C: Appointment Details */}
                <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Calendar size={15} style={{ color: '#0369a1' }} /> SECTION C: APPOINTMENT & SCHEDULING
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem', fontSize: '0.825rem' }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Appointment ID</span>
                      <span className="font-mono text-xs">{selectedRecordDetail.appointmentId || selectedRecordDetail.appointment?.appointmentId || 'N/A'}</span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Scheduled Time & Date</span>
                      <span>
                        {selectedRecordDetail.scheduledDate ? new Date(selectedRecordDetail.scheduledDate).toLocaleDateString() : 'N/A'} at {selectedRecordDetail.scheduledTime || 'TBD'}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Scheduled Room</span>
                      <span>{selectedRecordDetail.scheduledRoom || 'Diagnostic Suite'}</span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Appointment Status</span>
                      <span className="lab-badge lab-badge-success">{selectedRecordDetail.appointmentStatus || 'Completed'}</span>
                    </div>
                  </div>
                </div>

                {/* Section D: Study Details */}
                <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Activity size={15} style={{ color: '#7e22ce' }} /> SECTION D: STUDY & ACQUISITION DETAILS
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem', fontSize: '0.825rem' }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Study ID & Accession</span>
                      <span className="font-mono text-xs" style={{ color: '#7e22ce', fontWeight: 600 }}>
                        {selectedRecordDetail.studyId || selectedRecordDetail.accessionNumber || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Procedure / Modality</span>
                      <strong>{selectedRecordDetail.examinationName}</strong> ({selectedRecordDetail.modality})
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Acquisition Staff</span>
                      <span>Tech: {selectedRecordDetail.assignedTechnician?.firstName || 'Assigned'}</span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Radiation Dose / Protocol</span>
                      <span>{selectedRecordDetail.radiationDose || selectedRecordDetail.technique || 'Standard ALARA Protocol'}</span>
                    </div>
                  </div>
                </div>

                {/* Section E: Report Details */}
                <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #0891b2' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0891b2', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <FileCheck size={16} /> SECTION E: DIAGNOSTIC REPORT INTERPRETATION (v{selectedRecordDetail.version || 1})
                    </h3>
                    <span
                      className="lab-badge"
                      style={{
                        ...getStatusBadgeStyle(selectedRecordDetail.status),
                        fontSize: '0.75rem',
                        fontWeight: 600,
                      }}
                    >
                      {selectedRecordDetail.status}
                    </span>
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Clinical Findings</span>
                    <div style={{ fontSize: '0.875rem', color: '#1e293b', background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', marginTop: '0.3rem', whiteSpace: 'pre-wrap' }}>
                      {selectedRecordDetail.findings || 'No formal findings recorded yet.'}
                    </div>
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Impression</span>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a', background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '0.75rem', borderRadius: '6px', marginTop: '0.3rem' }}>
                      {selectedRecordDetail.impression || 'Pending diagnostic impression.'}
                    </div>
                  </div>

                  {selectedRecordDetail.recommendations && (
                    <div style={{ marginBottom: '1rem' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Recommendations</span>
                      <div style={{ fontSize: '0.825rem', color: '#334155', marginTop: '0.3rem' }}>
                        {selectedRecordDetail.recommendations}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem', fontSize: '0.775rem', color: '#64748b' }}>
                    <div>
                      <span>Verified By: </span>
                      <strong style={{ color: '#0f172a' }}>
                        {selectedRecordDetail.verifiedBy ? `Dr. ${selectedRecordDetail.verifiedBy.firstName} ${selectedRecordDetail.verifiedBy.lastName || ''}`.trim() : 'Awaiting sign-off'}
                      </strong>
                    </div>
                    <div>
                      <span>Verified At: </span>
                      <span>{selectedRecordDetail.verifiedAt ? new Date(selectedRecordDetail.verifiedAt).toLocaleString() : 'N/A'}</span>
                    </div>
                    <div>
                      <span>Release Status: </span>
                      <strong>{selectedRecordDetail.isReleased ? 'Released to Patient & EMR' : 'Internal Clinical Review'}</strong>
                    </div>
                  </div>
                </div>

                {/* Section F: Attachments */}
                <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Paperclip size={15} style={{ color: '#6366f1' }} /> SECTION F: ATTACHMENTS & DICOM IMAGES ({(selectedRecordDetail.attachments || []).length})
                    </h3>
                    {!isPatient && (
                      <button
                        className="lab-btn lab-btn-sm lab-btn-secondary"
                        onClick={() => handleOpenAttachmentsModal(selectedRecordDetail)}
                        style={{ fontSize: '0.75rem' }}
                      >
                        <UploadCloud size={13} /> Manage Attachments
                      </button>
                    )}
                  </div>

                  {(selectedRecordDetail.attachments || []).length === 0 ? (
                    <p style={{ fontSize: '0.825rem', color: '#94a3b8' }}>No clinical attachments or image scans attached to this record.</p>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '0.75rem' }}>
                      {selectedRecordDetail.attachments.map((att) => (
                        <div
                          key={att._id || att.name}
                          style={{
                            background: '#ffffff',
                            padding: '0.75rem',
                            borderRadius: '6px',
                            border: '1px solid #e2e8f0',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.35rem',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span className="lab-badge" style={{ background: '#e0f2fe', color: '#0369a1', fontSize: '0.65rem' }}>
                              {att.category || 'Clinical Image'}
                            </span>
                            <span style={{ fontSize: '0.65rem', color: '#94a3b8' }}>
                              {att.size ? `${(att.size / 1024).toFixed(0)} KB` : ''}
                            </span>
                          </div>
                          <strong style={{ fontSize: '0.8rem', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {att.name}
                          </strong>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>By {att.uploadedBy || 'Staff'}</span>
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="lab-btn lab-btn-sm lab-btn-secondary"
                            style={{ marginTop: '0.3rem', fontSize: '0.7rem', justifyContent: 'center' }}
                          >
                            <Download size={11} /> Open / Download
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Section G: Activity Timeline */}
                <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Clock size={15} style={{ color: '#0891b2' }} /> SECTION G: AUDIT TRAIL & ACTIVITY TIMELINE
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {(selectedRecordDetail.activityHistory || []).length === 0 ? (
                      <p style={{ fontSize: '0.825rem', color: '#94a3b8' }}>No milestone events logged yet.</p>
                    ) : (
                      selectedRecordDetail.activityHistory.map((ev, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            gap: '0.75rem',
                            paddingBottom: '0.65rem',
                            borderBottom: idx < selectedRecordDetail.activityHistory.length - 1 ? '1px dashed #e2e8f0' : 'none',
                          }}
                        >
                          <div style={{ color: '#0891b2', marginTop: '2px' }}>
                            <CheckCircle2 size={14} />
                          </div>
                          <div style={{ flex: 1, fontSize: '0.8rem' }}>
                            <strong style={{ color: '#0f172a' }}>{ev.action || ev.status || 'Milestone Recorded'}</strong>
                            <p style={{ margin: '0.15rem 0', color: '#475569' }}>{ev.notes || 'Status updated in workflow'}</p>
                            <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                              {ev.changedAt ? new Date(ev.changedAt).toLocaleString() : ''}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          DRAWER 2: PATIENT LONGITUDINAL IMAGING HISTORY
      ───────────────────────────────────────────────────────────── */}
      {historyPatientId && (
        <div
          className="rad-modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.6)',
            display: 'flex',
            justifyContent: 'flex-end',
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryPatientId(null);
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '880px',
              background: '#ffffff',
              height: '100%',
              overflowY: 'auto',
              boxShadow: '-4px 0 24px rgba(0,0,0,0.15)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                position: 'sticky',
                top: 0,
                background: '#ffffff',
                zIndex: 10,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <History size={18} style={{ color: '#4338ca' }} />
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                    Patient Longitudinal Imaging History
                  </h2>
                </div>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Multi-year comparative imaging studies, verified reports & modality tracking
                </span>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  className="lab-btn lab-btn-sm lab-btn-secondary"
                  onClick={() => handlePrintPatientHistory(historyPatientId)}
                  title="Print Patient Longitudinal Chart"
                >
                  <Printer size={14} /> Print Chart
                </button>
                <button
                  className="lab-btn lab-btn-sm lab-btn-secondary"
                  onClick={() => setHistoryPatientId(null)}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {loadingPatientHistory || !patientHistoryData ? (
              <div style={{ padding: '4rem', textAlign: 'center', color: '#94a3b8' }}>
                <RefreshCw size={32} className="animate-spin" style={{ margin: '0 auto 1rem', color: '#4338ca' }} />
                <p>Retrieving patient imaging history records...</p>
              </div>
            ) : (
              <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Patient Header Banner */}
                <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.25rem 0' }}>
                        {patientHistoryData.patient?.firstName} {patientHistoryData.patient?.lastName}
                      </h3>
                      <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.8rem', color: '#64748b' }}>
                        <span>MRN / ID: <strong className="font-mono" style={{ color: '#0891b2' }}>{patientHistoryData.patient?.patientId || historyPatientId}</strong></span>
                        <span>Gender: <strong>{patientHistoryData.patient?.gender || 'N/A'}</strong></span>
                        <span>Phone: <strong>{patientHistoryData.patient?.phone || 'N/A'}</strong></span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <div style={{ textAlign: 'center', padding: '0.4rem 0.75rem', background: '#ffffff', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                        <span style={{ fontSize: '0.65rem', color: '#64748b', display: 'block' }}>TOTAL STUDIES</span>
                        <strong style={{ fontSize: '1.1rem', color: '#0f172a' }}>{patientHistoryData.summary?.totalStudies || 0}</strong>
                      </div>
                      <div style={{ textAlign: 'center', padding: '0.4rem 0.75rem', background: '#ffffff', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                        <span style={{ fontSize: '0.65rem', color: '#64748b', display: 'block' }}>VERIFIED</span>
                        <strong style={{ fontSize: '1.1rem', color: '#16a34a' }}>{patientHistoryData.summary?.verifiedReports || 0}</strong>
                      </div>
                      <div style={{ textAlign: 'center', padding: '0.4rem 0.75rem', background: '#ffffff', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                        <span style={{ fontSize: '0.65rem', color: '#64748b', display: 'block' }}>RELEASED</span>
                        <strong style={{ fontSize: '1.1rem', color: '#0284c7' }}>{patientHistoryData.summary?.releasedReports || 0}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Studies Table */}
                <div style={{ background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                  <div style={{ padding: '0.85rem 1.25rem', borderBottom: '1px solid #e2e8f0', fontWeight: 700, fontSize: '0.875rem', color: '#0f172a' }}>
                    Chronological Imaging Records (Newest First)
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    {(patientHistoryData.records || []).length === 0 ? (
                      <div style={{ padding: '2.5rem', textAlign: 'center', color: '#94a3b8' }}>
                        No imaging studies recorded for this patient.
                      </div>
                    ) : (
                      <table className="lab-table" style={{ width: '100%', fontSize: '0.825rem' }}>
                        <thead>
                          <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Date</th>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Accession / Ref</th>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Modality</th>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Procedure</th>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Referring Doctor</th>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Status</th>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Report</th>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {patientHistoryData.records.map((st) => (
                            <tr key={st._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.6rem 0.75rem', whiteSpace: 'nowrap', color: '#64748b' }}>
                                {st.studyDate ? new Date(st.studyDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                              </td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>
                                <span className="font-mono text-xs" style={{ color: '#0891b2' }}>{st.accessionNumber || st.studyId}</span>
                              </td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>
                                <span className="lab-badge" style={getModalityBadgeStyle(st.modality)}>
                                  {st.modality}
                                </span>
                              </td>
                              <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>{st.examinationName}</td>
                              <td style={{ padding: '0.6rem 0.75rem', color: '#475569' }}>
                                {st.doctor ? `Dr. ${st.doctor.firstName} ${st.doctor.lastName || ''}`.trim() : (st.doctorName || 'N/A')}
                              </td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>
                                <span className="lab-badge" style={getStatusBadgeStyle(st.status)}>
                                  {st.status}
                                </span>
                              </td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>
                                {st.isReleased ? (
                                  <span className="lab-badge lab-badge-success" style={{ fontSize: '0.7rem' }}>RELEASED</span>
                                ) : (
                                  <span className="lab-badge" style={{ background: '#f1f5f9', color: '#64748b', fontSize: '0.7rem' }}>INTERNAL</span>
                                )}
                              </td>
                              <td style={{ padding: '0.6rem 0.75rem', whiteSpace: 'nowrap' }}>
                                <button
                                  className="lab-btn lab-btn-sm lab-btn-secondary"
                                  onClick={() => handleOpenDetailDrawer(st._id)}
                                  title="Inspect study"
                                  style={{ padding: '0.25rem 0.5rem', fontSize: '0.725rem' }}
                                >
                                  <Eye size={12} /> Inspect
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 3: ATTACHMENTS GALLERY & UPLOAD MODAL
      ───────────────────────────────────────────────────────────── */}
      {attachmentModalRecord && (
        <div
          className="rad-modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1050,
            padding: '1rem',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setAttachmentModalRecord(null);
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '10px',
              maxWidth: '680px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
            }}
          >
            {/* Modal Header */}
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Paperclip size={16} style={{ color: '#6366f1' }} />
                  Clinical Attachments & Images
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  {attachmentModalRecord.examinationName} • {attachmentModalRecord.patientName} ({attachmentModalRecord.recordId})
                </span>
              </div>
              <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={() => setAttachmentModalRecord(null)}>
                <X size={15} />
              </button>
            </div>

            <div style={{ padding: '1.25rem 1.5rem' }}>
              {/* Existing Attachments List */}
              <h4 style={{ fontSize: '0.825rem', fontWeight: 700, color: '#475569', marginBottom: '0.75rem', textTransform: 'uppercase' }}>
                Stored Documents ({(attachmentModalRecord.attachments || []).length})
              </h4>

              {(attachmentModalRecord.attachments || []).length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: '6px', border: '1px dashed #cbd5e1' }}>
                  <Paperclip size={24} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
                  <p style={{ margin: 0, fontSize: '0.85rem' }}>No attachments stored for this imaging record.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.5rem' }}>
                  {attachmentModalRecord.attachments.map((att) => (
                    <div
                      key={att._id || att.name}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '0.75rem',
                        background: '#f8fafc',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div style={{ padding: '0.4rem', background: '#e0f2fe', borderRadius: '4px', color: '#0369a1' }}>
                          <FileText size={16} />
                        </div>
                        <div>
                          <strong style={{ fontSize: '0.85rem', color: '#0f172a', display: 'block' }}>{att.name}</strong>
                          <span style={{ fontSize: '0.725rem', color: '#64748b' }}>
                            {att.category || 'General'} • {att.size ? `${(att.size / 1024).toFixed(0)} KB` : 'file'} • Uploaded by {att.uploadedBy || 'Staff'}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lab-btn lab-btn-sm lab-btn-secondary"
                          style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                        >
                          <Download size={12} /> Open
                        </a>
                        {!isPatient && (
                          <button
                            className="lab-btn lab-btn-sm"
                            style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca', padding: '0.3rem 0.5rem' }}
                            onClick={() => handleDeleteAttachment(att._id)}
                            title="Remove attachment"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Upload Form (Staff only) */}
              {!isPatient && (
                <form
                  onSubmit={handleUploadAttachment}
                  style={{
                    background: '#ffffff',
                    border: '1px dashed #0891b2',
                    borderRadius: '8px',
                    padding: '1.25rem',
                    marginTop: '1.25rem',
                  }}
                >
                  <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0891b2', margin: '0 0 0.75rem 0', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <UploadCloud size={16} /> Upload New Clinical Attachment
                  </h4>

                  {uploadError && (
                    <div style={{ padding: '0.5rem 0.75rem', background: '#fee2e2', color: '#b91c1c', borderRadius: '4px', fontSize: '0.75rem', marginBottom: '0.75rem' }}>
                      {uploadError}
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '0.25rem' }}>
                        Attachment Category
                      </label>
                      <select
                        className="lab-select"
                        value={uploadCategory}
                        onChange={(e) => setUploadCategory(e.target.value)}
                        style={{ width: '100%', fontSize: '0.8rem' }}
                      >
                        <option value="Clinical Image">Clinical Image (DICOM / JPEG / PNG)</option>
                        <option value="Referral Letter">Physician Referral Letter</option>
                        <option value="Lab Result">Accompanying Lab / Pathology Result</option>
                        <option value="Consent Form">Patient Consent Document</option>
                        <option value="General Document">Other Clinical Document</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '0.25rem' }}>
                        Custom Display Name (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Chest_Contrast_Sagittal_01"
                        className="lab-input"
                        value={uploadCustomName}
                        onChange={(e) => setUploadCustomName(e.target.value)}
                        style={{ width: '100%', fontSize: '0.8rem' }}
                      >
                      </input>
                    </div>
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '0.25rem' }}>
                      Select File (Max 15 MB)
                    </label>
                    <input
                      type="file"
                      onChange={(e) => setUploadFile(e.target.files[0] || null)}
                      className="lab-input"
                      style={{ width: '100%', fontSize: '0.8rem' }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="lab-btn lab-btn-secondary lab-btn-sm"
                      onClick={() => setAttachmentModalRecord(null)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="lab-btn lab-btn-primary lab-btn-sm"
                      disabled={uploading || !uploadFile}
                    >
                      {uploading ? (
                        <>
                          <RefreshCw size={12} className="animate-spin" /> Uploading...
                        </>
                      ) : (
                        <>
                          <UploadCloud size={12} /> Upload File
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 4: DIAGNOSTIC REPORT VIEWER MODAL
      ───────────────────────────────────────────────────────────── */}
      {reportViewRecord && (
        <div
          className="rad-modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1050,
            padding: '1rem',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setReportViewRecord(null);
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '10px',
              maxWidth: '720px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
            }}
          >
            {/* Header */}
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <FileText size={18} style={{ color: '#0891b2' }} />
                  Diagnostic Radiology Report
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Report ID: {reportViewRecord.recordId} • Accession: {reportViewRecord.accessionNumber || reportViewRecord.studyId}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  className="lab-btn lab-btn-sm lab-btn-secondary"
                  onClick={() => handlePrintReport(reportViewRecord._id)}
                >
                  <Printer size={13} /> Print
                </button>
                <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={() => setReportViewRecord(null)}>
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Content */}
            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Meta Header Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: '6px', fontSize: '0.825rem' }}>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Patient: </span>
                  <strong style={{ color: '#0f172a' }}>{reportViewRecord.patientName}</strong> ({reportViewRecord.patientId})
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Modality & Procedure: </span>
                  <strong>{reportViewRecord.modality}</strong> - {reportViewRecord.procedureName}
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Study Date: </span>
                  <span>{reportViewRecord.studyDate ? new Date(reportViewRecord.studyDate).toLocaleDateString() : 'N/A'}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Release State: </span>
                  {reportViewRecord.isReleased ? (
                    <span className="lab-badge lab-badge-success" style={{ fontSize: '0.7rem' }}>RELEASED TO PATIENT</span>
                  ) : (
                    <span className="lab-badge" style={{ background: '#fef3c7', color: '#b45309', fontSize: '0.7rem' }}>INTERNAL REVIEW</span>
                  )}
                </div>
              </div>

              {/* Findings */}
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', display: 'block', marginBottom: '0.35rem' }}>
                  Clinical Findings
                </span>
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '1rem', fontSize: '0.875rem', color: '#1e293b', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                  {reportViewRecord.findings || 'Diagnostic interpretation not yet documented for this study.'}
                </div>
              </div>

              {/* Impression */}
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', display: 'block', marginBottom: '0.35rem' }}>
                  Impression
                </span>
                <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '6px', padding: '1rem', fontSize: '0.9rem', fontWeight: 600, color: '#14532d', lineHeight: 1.5 }}>
                  {reportViewRecord.impression || 'Pending formal clinical sign-off.'}
                </div>
              </div>

              {/* Electronic Signature Block */}
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.725rem' }}>Interpreting Radiologist</span>
                  <strong style={{ color: '#0f172a' }}>{reportViewRecord.assignedRadiologist}</strong>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.725rem' }}>Digital Verification Stamp</span>
                  <span style={{ color: '#15803d', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                    <ShieldCheck size={13} /> {reportViewRecord.isReleased ? 'Verified & Released' : 'Pending Verification'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 5: OFFICIAL PRINTABLE REPORT / PATIENT HISTORY
      ───────────────────────────────────────────────────────────── */}
      {printType && (
        <div
          className="rad-modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '1.5rem',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPrintType(null);
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '8px',
              maxWidth: '820px',
              width: '100%',
              maxHeight: '92vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              padding: '2rem',
            }}
          >
            {/* Action Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem' }}>
              <span style={{ fontSize: '0.85rem', color: '#64748b' }}>
                Preview of Official Printable Document
              </span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  className="lab-btn lab-btn-primary lab-btn-sm"
                  onClick={() => window.print()}
                >
                  <Printer size={13} /> Send to Printer
                </button>
                <button className="lab-btn lab-btn-secondary lab-btn-sm" onClick={() => setPrintType(null)}>
                  Close
                </button>
              </div>
            </div>

            {loadingPrint || !printData ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
                <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                <p>Generating official document...</p>
              </div>
            ) : printType === 'report' ? (
              /* Printable Diagnostic Report Sheet */
              <div className="printable-diagnostic-sheet" style={{ fontFamily: 'Georgia, serif', color: '#0f172a' }}>
                {/* Hospital Header */}
                <div style={{ textAlign: 'center', borderBottom: '2px solid #0891b2', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
                  <h1 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 0.25rem 0', color: '#0891b2', letterSpacing: '0.5px' }}>
                    {printData.hospital?.name}
                  </h1>
                  <p style={{ margin: '0 0 0.15rem 0', fontSize: '0.85rem', color: '#475569' }}>
                    {printData.hospital?.branch} • {printData.hospital?.address}
                  </p>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                    Tel: {printData.hospital?.phone} • Email: {printData.hospital?.email}
                  </p>
                  <div style={{ marginTop: '0.75rem', display: 'inline-block', padding: '0.2rem 1rem', background: '#0f172a', color: '#ffffff', fontSize: '0.8rem', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}>
                    DEPARTMENT OF RADIOLOGY & CLINICAL IMAGING
                  </div>
                </div>

                {/* Patient & Study Info Table */}
                <table style={{ width: '100%', marginBottom: '1.5rem', fontSize: '0.85rem', borderCollapse: 'collapse' }}>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '0.4rem 0', color: '#64748b', width: '20%' }}>Patient Name:</td>
                      <td style={{ padding: '0.4rem 0', fontWeight: 700, width: '30%' }}>{printData.patient?.fullName}</td>
                      <td style={{ padding: '0.4rem 0', color: '#64748b', width: '20%' }}>Record ID:</td>
                      <td style={{ padding: '0.4rem 0', fontWeight: 600, width: '30%' }}>{printData.study?.recordId}</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '0.4rem 0', color: '#64748b' }}>Patient ID / MRN:</td>
                      <td style={{ padding: '0.4rem 0' }}>{printData.patient?.patientId}</td>
                      <td style={{ padding: '0.4rem 0', color: '#64748b' }}>Accession #:</td>
                      <td style={{ padding: '0.4rem 0' }}>{printData.study?.accessionNumber}</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '0.4rem 0', color: '#64748b' }}>Age / Gender:</td>
                      <td style={{ padding: '0.4rem 0' }}>{printData.patient?.age} yrs • {printData.patient?.gender}</td>
                      <td style={{ padding: '0.4rem 0', color: '#64748b' }}>Study Date:</td>
                      <td style={{ padding: '0.4rem 0' }}>{new Date(printData.study?.studyDate).toLocaleDateString()}</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '0.4rem 0', color: '#64748b' }}>Procedure:</td>
                      <td style={{ padding: '0.4rem 0', fontWeight: 600 }}>{printData.study?.procedureName}</td>
                      <td style={{ padding: '0.4rem 0', color: '#64748b' }}>Modality:</td>
                      <td style={{ padding: '0.4rem 0' }}>{printData.study?.modality} ({printData.study?.bodyPart})</td>
                    </tr>
                  </tbody>
                </table>

                {/* Report Body */}
                <div style={{ marginBottom: '1.25rem' }}>
                  <h4 style={{ fontSize: '0.85rem', fontWeight: 700, borderBottom: '1px solid #cbd5e1', paddingBottom: '0.2rem', marginBottom: '0.5rem', color: '#0891b2' }}>
                    CLINICAL INDICATION & TECHNIQUE
                  </h4>
                  <p style={{ fontSize: '0.85rem', margin: '0 0 0.5rem 0', lineHeight: 1.5 }}>
                    <strong>Indication: </strong> {printData.study?.clinicalIndication}
                  </p>
                  <p style={{ fontSize: '0.85rem', margin: 0, lineHeight: 1.5 }}>
                    <strong>Technique: </strong> {printData.report?.technique} • Radiation Dose: {printData.report?.radiationDose}
                  </p>
                </div>

                <div style={{ marginBottom: '1.25rem' }}>
                  <h4 style={{ fontSize: '0.85rem', fontWeight: 700, borderBottom: '1px solid #cbd5e1', paddingBottom: '0.2rem', marginBottom: '0.5rem', color: '#0891b2' }}>
                    FINDINGS
                  </h4>
                  <p style={{ fontSize: '0.875rem', margin: 0, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                    {printData.report?.findings}
                  </p>
                </div>

                <div style={{ marginBottom: '1.5rem', background: '#f8fafc', padding: '1rem', borderLeft: '4px solid #0891b2' }}>
                  <h4 style={{ fontSize: '0.85rem', fontWeight: 700, margin: '0 0 0.35rem 0', color: '#0f172a' }}>
                    IMPRESSION
                  </h4>
                  <p style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0, lineHeight: 1.5, color: '#0f172a' }}>
                    {printData.report?.impression}
                  </p>
                </div>

                {/* Signature Block */}
                <div style={{ marginTop: '2.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px solid #cbd5e1', paddingTop: '1rem', fontSize: '0.8rem' }}>
                  <div>
                    <span style={{ display: 'block', color: '#64748b' }}>Status: {printData.watermark}</span>
                    <span style={{ color: '#94a3b8' }}>Version: v{printData.report?.version}</span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.9rem' }}>
                      {printData.report?.verifiedBy || 'Interpreting Radiologist'}
                    </div>
                    <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Electronically Signed & Verified</span>
                    {printData.report?.verifiedAt && (
                      <span style={{ display: 'block', color: '#94a3b8', fontSize: '0.7rem' }}>
                        {new Date(printData.report.verifiedAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* Printable Patient Longitudinal History Chart */
              <div className="printable-patient-history-chart" style={{ fontFamily: 'Georgia, serif', color: '#0f172a' }}>
                <div style={{ textAlign: 'center', borderBottom: '2px solid #4338ca', paddingBottom: '0.75rem', marginBottom: '1.25rem' }}>
                  <h2 style={{ fontSize: '1.3rem', fontWeight: 700, margin: '0 0 0.25rem 0', color: '#4338ca' }}>
                    {printData.hospital?.name}
                  </h2>
                  <h3 style={{ fontSize: '0.95rem', margin: 0, color: '#475569', textTransform: 'uppercase' }}>
                    Patient Longitudinal Imaging History Chart
                  </h3>
                </div>

                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '4px', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                  <strong>Patient: </strong> {printData.patient?.fullName} • <strong>MRN / ID: </strong> {printData.patient?.patientId} • <strong>Gender: </strong> {printData.patient?.gender}
                </div>

                <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                      <th style={{ padding: '0.5rem' }}>Study Date</th>
                      <th style={{ padding: '0.5rem' }}>Accession #</th>
                      <th style={{ padding: '0.5rem' }}>Modality</th>
                      <th style={{ padding: '0.5rem' }}>Procedure</th>
                      <th style={{ padding: '0.5rem' }}>Physician</th>
                      <th style={{ padding: '0.5rem' }}>Status</th>
                      <th style={{ padding: '0.5rem' }}>Impression Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(printData.studies || []).map((st, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '0.5rem', whiteSpace: 'nowrap' }}>{new Date(st.date).toLocaleDateString()}</td>
                        <td style={{ padding: '0.5rem' }} className="font-mono text-xs">{st.accession}</td>
                        <td style={{ padding: '0.5rem' }}>{st.modality}</td>
                        <td style={{ padding: '0.5rem', fontWeight: 600 }}>{st.procedure}</td>
                        <td style={{ padding: '0.5rem' }}>{st.doctor}</td>
                        <td style={{ padding: '0.5rem' }}>{st.status}</td>
                        <td style={{ padding: '0.5rem', fontSize: '0.75rem', color: '#334155' }}>{st.findingsSummary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
