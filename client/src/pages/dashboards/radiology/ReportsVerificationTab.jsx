/**
 * Diagnostic Reports & Verification Workstation (Page 5 of 7)
 * 
 * Complete Full-Stack Production Implementation:
 * - 10 Dynamic Summary KPI Cards computed from real database records (Click-to-Filter)
 * - 18-Column Comprehensive Diagnostic Reports Worklist with multi-criteria search, filters & pagination
 * - Diagnostic Reporting Workstation with Structured Sections:
 *   Technique, Comparison, Findings, Impression, Recommendations, Internal Notes
 * - Reusable Configurable Clinical Normal Templates (Chest X-Ray, Brain CT, Abdominal US, Lumbar Spine, etc.)
 * - Report Draft Lifecycle:
 *   Draft -> Pending Verification -> Under Review -> Returned for Correction -> Verified -> Ready for Release -> Released -> Amended
 * - Verification Workflow:
 *   Independent reviewing radiologist electronic sign-off, return for correction with mandatory reason
 * - Controlled Release:
 *   Releases verified reports to EMR and Patient Portal; prevents silent overwrite
 * - Critical & Urgent Findings:
 *   STAT flags, immediate physician notification, acknowledgment capture with recipient & channel
 * - Version History & Post-Release Clinical Amendments:
 *   Non-destructive amendments preserving full historical version diffs and mandatory clinical reasons
 * - 5-Tab Structured Report Details Drawer
 * - Professional Printable Diagnostic Report with Hospital Branding, Electronic Signatures, and Watermarks
 * - Document & Image Attachments with secure upload
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileCheck,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Share2,
  RefreshCw,
  Search,
  Eye,
  Edit3,
  X,
  AlertCircle,
  Paperclip,
  Plus,
  Send,
  RotateCcw,
  ShieldAlert,
  PhoneCall,
  Printer,
  ChevronRight,
  Clock,
  ClipboardList,
  Calendar,
  User,
  SlidersHorizontal,
  ChevronLeft,
  Check,
  ShieldCheck,
  Building2,
  Download,
  UploadCloud,
  FileSignature,
  FileQuestion,
  History,
} from 'lucide-react';
import { radiologyService } from '../../../services/radiology.service';
import { useAuth } from '../../../context/useAuth';

const NORMAL_TEMPLATES = {
  'chest-xray': {
    name: 'Chest X-Ray Normal (PA & Lateral)',
    technique: 'PA and lateral views of the chest obtained in upright inspiration.',
    comparison: 'None available for comparison.',
    findings: 'Lungs are well-expanded and clear of focal consolidation, pneumothorax, or large pleural effusion. Cardiomediastinal contours and pulmonary vasculature are within normal limits for age. Osseous thoracic cage and visualized soft tissue structures are intact.',
    impression: 'No acute cardiopulmonary abnormality. Clear lung fields.',
    recommendations: 'Routine clinical correlation. Follow-up as clinically indicated.',
  },
  'brain-ct': {
    name: 'Brain CT Normal (Non-Contrast)',
    technique: 'Axial non-contrast helical CT images of the head from skull base through vertex.',
    comparison: 'None available.',
    findings: 'No evidence of acute intracranial hemorrhage, mass effect, herniation, or midline shift. Ventricles, sulci, and basal cisterns are symmetric and age-appropriate. Grey-white matter differentiation is preserved. Sella turcica and posterior fossa are unremarkable. Calvarium and skull base intact.',
    impression: 'Normal non-contrast head CT. No acute intracranial hemorrhage, territorial infarction, or mass effect.',
    recommendations: 'Clinical correlation advised.',
  },
  'abdomen-us': {
    name: 'Abdominal Ultrasound Normal (Complete)',
    technique: 'Real-time transabdominal grayscale and color Doppler sonography of the upper abdomen.',
    comparison: 'None available.',
    findings: 'Liver demonstrates normal size, homogeneous echotexture, and smooth capsular margins without focal mass. Gallbladder is well-distended without calculi or wall thickening. Common bile duct caliber is normal (3 mm). Spleen and pancreas are unremarkable. Both kidneys demonstrate normal size, parenchymal thickness, and corticomedullary differentiation without hydronephrosis or nephrolithiasis. No free peritoneal fluid.',
    impression: 'Normal complete abdominal ultrasound examination.',
    recommendations: 'Routine follow-up as clinically indicated.',
  },
  'lumbar-xray': {
    name: 'Lumbar Spine X-Ray (AP & Lateral)',
    technique: 'AP and lateral radiographs of the lumbar spine.',
    comparison: 'None available.',
    findings: 'Normal lumbar lordosis maintained. Vertebral body heights and intervertebral disc spaces are well-preserved throughout. Posterior elements and sacroiliac joints are intact. Visualized paravertebral soft tissues are unremarkable. No acute fracture, subluxation, or spondylolisthesis.',
    impression: 'No acute bony abnormality or traumatic malalignment of the lumbar spine.',
    recommendations: 'Symptomatic management as indicated.',
  },
  'knee-mri': {
    name: 'Knee MRI Normal (Non-Contrast)',
    technique: 'Multiplanar multisequence MRI of the knee without intravenous contrast.',
    comparison: 'None available.',
    findings: 'Medial and lateral menisci demonstrate normal morphology and low signal intensity without tear. Anterior and posterior cruciate ligaments are intact. Medial and lateral collateral ligaments are intact. Extensor mechanism intact. Articular cartilage is preserved. No significant joint effusion.',
    impression: 'Normal knee MRI without internal derangement, meniscal tear, or ligamentous injury.',
    recommendations: 'Clinical evaluation as appropriate.',
  },
};

export default function ReportsVerificationTab({ activeReport, onNavigateTab }) {
  const { user } = useAuth();

  // ── Reports Worklist State ─────────────────────────────────────────
  const [reports, setReports] = useState([]);
  const [summary, setSummary] = useState({
    totalReports: 0,
    pendingDraft: 0,
    draftReports: 0,
    pendingVerification: 0,
    underReview: 0,
    verifiedReports: 0,
    readyForRelease: 0,
    releasedReports: 0,
    rejectedReturned: 0,
    criticalFindings: 0,
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    pages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // ── Filters & Search ───────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // all, awaiting, drafts, pending_verification, under_review, returned, verified, released, critical, amended
  const [cardFilter, setCardFilter] = useState('');
  const [modality, setModality] = useState('');
  const [procedure, setProcedure] = useState('');
  const [priority, setPriority] = useState('');
  const [radiologistId, setRadiologistId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('-updatedAt');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [radiologyStaffList, setRadiologyStaffList] = useState([]);

  // ── Reporting Workstation Modal / Drawer State ────────────────────
  const [workstationReport, setWorkstationReport] = useState(null);
  const [workstationMode, setWorkstationMode] = useState('draft'); // draft, review, verify, release, amend, view
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [reportForm, setReportForm] = useState({
    technique: '',
    comparison: '',
    findings: '',
    impression: '',
    recommendations: '',
    reportDraft: '',
    isCritical: false,
    criticalSeverity: 'Abnormal',
    criticalCategory: '',
    criticalNotes: '',
    criticalPhysicianNotes: '',
    internalNotes: '',
    amendmentReason: '',
  });
  const [submittingAction, setSubmittingAction] = useState(false);

  // ── Specialized Modals ─────────────────────────────────────────────
  const [detailsDrawerReport, setDetailsDrawerReport] = useState(null);
  const [detailsDrawerTab, setDetailsDrawerTab] = useState('info'); // info, content, signoff, distribution, history

  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');

  const [amendModalOpen, setAmendModalOpen] = useState(false);
  const [amendReportItem, setAmendReportItem] = useState(null);
  const [amendReason, setAmendReason] = useState('');

  const [ackModalItem, setAckModalItem] = useState(null);
  const [ackForm, setAckForm] = useState({ acknowledgedBy: '', communicationChannel: 'Telephone Direct Call', notes: '' });

  const [printModalReport, setPrintModalReport] = useState(null);
  const [printData, setPrintData] = useState(null);
  const [loadingPrint, setLoadingPrint] = useState(false);

  const [attachmentModalReport, setAttachmentModalReport] = useState(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  // Load staff list for filter dropdown
  useEffect(() => {
    radiologyService.getStaff({ role: 'radiologist' })
      .then((res) => {
        const staff = Array.isArray(res.data) ? res.data : (res.data?.staff || []);
        setRadiologyStaffList(staff);
      })
      .catch(() => {});
  }, []);

  // Synchronize incoming activeReport or deep link
  useEffect(() => {
    if (activeReport) {
      if (activeReport.subtab === 'critical') {
        setActiveTab('critical');
        setCardFilter('critical');
      } else if (activeReport.status === 'Report Pending Verification') {
        setActiveTab('pending_verification');
        setCardFilter('pending_verification');
        openWorkstation(activeReport, 'verify');
      } else if (activeReport.status === 'Completed') {
        setActiveTab('awaiting');
        setCardFilter('pending_draft');
        openWorkstation(activeReport, 'draft');
      } else {
        openDetailsDrawer(activeReport);
      }
    }
  }, [activeReport]);

  // Load reports worklist
  const loadReports = useCallback(async (targetPage = 1) => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page: targetPage,
        limit: pagination.limit,
        sort: sortBy,
      };

      if (search && search.trim()) params.search = search.trim();
      if (modality) params.modality = modality;
      if (procedure) params.procedure = procedure;
      if (priority) params.priority = priority;
      if (radiologistId) params.radiologistId = radiologistId;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      // Card / View Tab filter mapping
      if (cardFilter) {
        params.cardFilter = cardFilter;
      } else if (activeTab !== 'all') {
        switch (activeTab) {
          case 'awaiting':
            params.cardFilter = 'pending_draft';
            break;
          case 'drafts':
            params.cardFilter = 'draft';
            break;
          case 'pending_verification':
            params.cardFilter = 'pending_verification';
            break;
          case 'under_review':
            params.cardFilter = 'under_review';
            break;
          case 'returned':
            params.cardFilter = 'returned';
            break;
          case 'verified':
            params.cardFilter = 'verified';
            break;
          case 'released':
            params.cardFilter = 'released';
            break;
          case 'critical':
            params.cardFilter = 'critical';
            break;
          case 'amended':
            params.cardFilter = 'amended';
            break;
          default:
            break;
        }
      }

      const res = await radiologyService.getReports(params);
      const list = Array.isArray(res.data) ? res.data : (res.data?.data || []);
      setReports(list);

      if (res.summary || res.data?.summary) {
        setSummary(res.summary || res.data.summary);
      }

      if (res.pagination) {
        setPagination(res.pagination);
      }
    } catch (err) {
      console.error('Failed to load radiology reports:', err);
      setError('Unable to load diagnostic reports. Please verify your connection or permissions.');
    } finally {
      setLoading(false);
    }
  }, [search, activeTab, cardFilter, modality, procedure, priority, radiologistId, startDate, endDate, sortBy, pagination.limit]);

  useEffect(() => {
    loadReports(1);
  }, [loadReports]);

  // Handle KPI Summary Card Click
  const handleCardClick = (filterKey) => {
    if (cardFilter === filterKey) {
      setCardFilter('');
      setActiveTab('all');
    } else {
      setCardFilter(filterKey);
      // Map to corresponding view tab
      switch (filterKey) {
        case 'pending_draft': setActiveTab('awaiting'); break;
        case 'draft': setActiveTab('drafts'); break;
        case 'pending_verification': setActiveTab('pending_verification'); break;
        case 'under_review': setActiveTab('under_review'); break;
        case 'returned': setActiveTab('returned'); break;
        case 'verified': setActiveTab('verified'); break;
        case 'released': setActiveTab('released'); break;
        case 'critical': setActiveTab('critical'); break;
        case 'amended': setActiveTab('amended'); break;
        default: setActiveTab('all'); break;
      }
    }
  };

  // Clear all filters
  const handleClearFilters = () => {
    setSearch('');
    setCardFilter('');
    setActiveTab('all');
    setModality('');
    setProcedure('');
    setPriority('');
    setRadiologistId('');
    setStartDate('');
    setEndDate('');
    setSortBy('-updatedAt');
  };

  // Open Reporting Workstation
  const openWorkstation = (rep, mode = 'draft') => {
    setWorkstationReport(rep);
    setWorkstationMode(mode);
    setSelectedTemplate('');
    setReportForm({
      technique: rep.technique || '',
      comparison: rep.comparison || '',
      findings: rep.findings || '',
      impression: rep.impression || '',
      recommendations: rep.recommendations || '',
      reportDraft: rep.reportDraft || '',
      isCritical: !!rep.isCritical,
      criticalSeverity: rep.criticalSeverity || 'Abnormal',
      criticalCategory: rep.criticalCategory || '',
      criticalNotes: rep.criticalNotes || rep.criticalPhysicianNotes || '',
      criticalPhysicianNotes: rep.criticalPhysicianNotes || '',
      internalNotes: rep.internalNotes || '',
      amendmentReason: '',
    });
  };

  // Apply clinical normal template
  const handleApplyTemplate = (tplKey) => {
    setSelectedTemplate(tplKey);
    const tpl = NORMAL_TEMPLATES[tplKey];
    if (!tpl) return;
    setReportForm((prev) => ({
      ...prev,
      technique: tpl.technique,
      comparison: tpl.comparison,
      findings: tpl.findings,
      impression: tpl.impression,
      recommendations: tpl.recommendations,
    }));
  };

  // Save report (Draft or Submit for Verification)
  const handleSaveReport = async (isDraft = false) => {
    if (!workstationReport) return;
    if (!isDraft) {
      if (!reportForm.findings.trim()) {
        alert('Diagnostic Findings are mandatory before submitting for verification.');
        return;
      }
      if (!reportForm.impression.trim()) {
        alert('Diagnostic Impression / Conclusion is mandatory before submitting for verification.');
        return;
      }
    }

    setSubmittingAction(true);
    try {
      const payload = {
        ...reportForm,
        isDraft,
      };
      await radiologyService.submitReportEntry(workstationReport._id || workstationReport.id, payload);
      setActionSuccess(isDraft ? 'Diagnostic draft successfully saved.' : 'Report submitted to verification queue.');
      setWorkstationReport(null);
      loadReports(pagination.page);
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Failed to submit report entry:', err);
      alert(err.response?.data?.message || 'Error saving report.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Start Review action
  const handleStartReview = async (rep) => {
    try {
      await radiologyService.startReportReview(rep._id || rep.id);
      openWorkstation(rep, 'verify');
      loadReports(pagination.page);
    } catch (err) {
      alert(err.response?.data?.message || 'Could not move report to review.');
    }
  };

  // Verify Report Sign-off
  const handleVerifyReport = async () => {
    if (!workstationReport) return;
    if (!reportForm.findings.trim() || !reportForm.impression.trim()) {
      alert('Diagnostic Findings and Impression are mandatory for formal sign-off.');
      return;
    }

    if (!window.confirm('Electronically sign and verify this diagnostic report? This authorizes clinical handoff.')) {
      return;
    }

    setSubmittingAction(true);
    try {
      await radiologyService.verifyReport(workstationReport._id || workstationReport.id, {
        verificationNotes: 'Report electronically reviewed, validated, and signed by attending radiologist.',
      });
      setActionSuccess('Report verified successfully.');
      setWorkstationReport(null);
      loadReports(pagination.page);
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Verification error:', err);
      alert(err.response?.data?.message || 'Error verifying report.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Return report for correction
  const handleConfirmReturn = async (e) => {
    e.preventDefault();
    if (!workstationReport || !returnReason.trim()) {
      alert('A clinical reason for returning the report is strictly mandatory.');
      return;
    }

    setSubmittingAction(true);
    try {
      await radiologyService.returnReport(workstationReport._id || workstationReport.id, {
        returnReason: returnReason.trim(),
      });
      setActionSuccess('Report returned to reporting radiologist for correction.');
      setReturnModalOpen(false);
      setReturnReason('');
      setWorkstationReport(null);
      loadReports(pagination.page);
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Return error:', err);
      alert(err.response?.data?.message || 'Error returning report.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Release verified report to EMR and patient portal
  const handleReleaseReport = async (rep = workstationReport) => {
    if (!rep) return;
    if (rep.status !== 'Verified' && !rep.verifiedAt) {
      alert('Only formally verified reports can be released to the EMR and Patient Portal.');
      return;
    }

    if (!window.confirm(`Publish report ${rep.reportId || rep.requestId} to patient records and ordering physician?`)) {
      return;
    }

    setSubmittingAction(true);
    try {
      await radiologyService.releaseReport(rep._id || rep.id, {
        releaseNotes: 'Final diagnostic report released to EMR and patient portal.',
      });
      setActionSuccess(`Report ${rep.reportId || rep.requestId} published to EMR and Patient Portal.`);
      if (workstationReport) setWorkstationReport(null);
      loadReports(pagination.page);
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Release error:', err);
      alert(err.response?.data?.message || 'Error releasing report.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Open Clinical Amendment Modal
  const openAmendModal = (rep) => {
    setAmendReportItem(rep);
    setAmendReason('');
    setAmendModalOpen(true);
  };

  // Submit Clinical Amendment
  const handleConfirmAmendment = async (e) => {
    e.preventDefault();
    if (!amendReportItem || !amendReason.trim()) {
      alert('An official medical reason for amending this published report is mandatory.');
      return;
    }

    setSubmittingAction(true);
    try {
      await radiologyService.amendReport(amendReportItem._id || amendReportItem.id, {
        amendmentReason: amendReason.trim(),
      });
      setActionSuccess('Amendment created. Report sent to verification queue for revised sign-off.');
      setAmendModalOpen(false);
      setAmendReportItem(null);
      setAmendReason('');
      loadReports(pagination.page);
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Amendment error:', err);
      alert(err.response?.data?.message || 'Error creating amendment.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Acknowledge Critical Finding
  const openAckModal = (rep) => {
    setAckModalItem(rep);
    setAckForm({
      acknowledgedBy: rep.doctorName || '',
      communicationChannel: 'Telephone Direct Call',
      notes: '',
    });
  };

  const handleConfirmAck = async (e) => {
    e.preventDefault();
    if (!ackModalItem) return;
    setSubmittingAction(true);
    try {
      await radiologyService.acknowledgeCritical(ackModalItem._id || ackModalItem.id, ackForm);
      setActionSuccess('STAT Finding acknowledgment logged in clinical audit trail.');
      setAckModalItem(null);
      loadReports(pagination.page);
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Ack error:', err);
      alert(err.response?.data?.message || 'Error acknowledging finding.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Open Details Drawer
  const openDetailsDrawer = (rep) => {
    setDetailsDrawerReport(rep);
    setDetailsDrawerTab('info');
  };

  // Open Printable Report Modal
  const openPrintModal = async (rep) => {
    setPrintModalReport(rep);
    setLoadingPrint(true);
    try {
      const res = await radiologyService.getReportPrintData(rep._id || rep.id);
      setPrintData(res.data);
    } catch (err) {
      console.error('Failed to load print payload:', err);
      // Fallback to local report record
      setPrintData({
        hospital: { hospitalName: 'Hospital Management System', address: 'Diagnostic Imaging Center' },
        report: rep,
        patient: rep.patient || { name: rep.patientName, patientId: rep.patientId },
        referringDoctor: { name: rep.doctorName },
      });
    } finally {
      setLoadingPrint(false);
    }
  };

  // Open Attachments Modal
  const openAttachmentModal = (rep) => {
    setAttachmentModalReport(rep);
  };

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !attachmentModalReport) return;
    setUploadingAttachment(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await radiologyService.uploadReportAttachment(attachmentModalReport._id || attachmentModalReport.id, formData);
      setActionSuccess('Document/Image attachment uploaded securely.');
      setAttachmentModalReport(null);
      loadReports(pagination.page);
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      console.error('Upload error:', err);
      alert(err.response?.data?.message || 'Error uploading attachment.');
    } finally {
      setUploadingAttachment(false);
    }
  };

  // Format Helper
  const formatDate = (d) => {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return '—';
    }
  };

  const formatDateTime = (d) => {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '—';
    }
  };

  // Render Status Badge
  const renderStatusBadge = (st) => {
    switch (st) {
      case 'Draft':
      case 'Report Draft':
        return <span className="rad-badge" style={{ background: '#e0e7ff', color: '#4338ca' }}>Draft</span>;
      case 'Pending Verification':
      case 'Report Pending Verification':
        return <span className="rad-badge" style={{ background: '#fce7f3', color: '#be185d' }}>Pending Verification</span>;
      case 'Under Review':
        return <span className="rad-badge" style={{ background: '#f3e8ff', color: '#7e22ce' }}>Under Review</span>;
      case 'Returned for Correction':
      case 'Returned':
        return <span className="rad-badge" style={{ background: '#fee2e2', color: '#b91c1c' }}>Returned</span>;
      case 'Verified':
        return <span className="rad-badge" style={{ background: '#ccfbf1', color: '#0f766e' }}>Verified</span>;
      case 'Ready for Release':
        return <span className="rad-badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>Ready for Release</span>;
      case 'Released':
        return <span className="rad-badge" style={{ background: '#dcfce7', color: '#15803d' }}>Released</span>;
      case 'Amended':
        return <span className="rad-badge" style={{ background: '#fef3c7', color: '#b45309' }}>Amended</span>;
      case 'Completed':
        return <span className="rad-badge" style={{ background: '#f1f5f9', color: '#475569' }}>Completed (No Draft)</span>;
      default:
        return <span className="rad-badge" style={{ background: '#f1f5f9', color: '#64748b' }}>{st || 'Pending'}</span>;
    }
  };

  return (
    <div className="lab-container" style={{ padding: '1.25rem', maxWidth: '100%' }}>
      {/* ── Page Header ── */}
      <div className="lab-header" style={{ marginBottom: '1.25rem' }}>
        <div className="lab-header-left">
          <div className="rad-header-badge" style={{ color: '#0891b2', background: 'rgba(8,145,178,0.1)' }}>
            <FileCheck size={13} />
            <span>DIAGNOSTIC REPORTING & VERIFICATION</span>
          </div>
          <h1 className="lab-header-title" style={{ color: '#0f172a', margin: '0.2rem 0' }}>
            Diagnostic Reports & Verification Workstation
          </h1>
          <p className="lab-header-subtitle" style={{ color: '#64748b', margin: 0, fontSize: '0.875rem' }}>
            Author structured interpretations, review attending sign-offs, manage critical STAT alerts, and release final verified reports to EMR.
          </p>
        </div>

        <div className="lab-header-actions" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          </div>
      </div>

      {/* ── Feedback Banners ── */}
      {actionSuccess && (
        <div className="lab-alert-banner" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle2 size={16} />
          <span>{actionSuccess}</span>
        </div>
      )}

      {error && (
        <div className="lab-alert-banner lab-alert-banner-error" style={{ marginBottom: '1rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
          <button className="lab-btn lab-btn-sm lab-btn-secondary" onClick={() => loadReports(pagination.page)} style={{ marginLeft: 'auto' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── 10 Database-Driven Summary KPI Cards (Click-to-Filter) ── */}
      <div className="rad-rep-summary-grid">
        {/* Card 1: Total Reports */}
        <div
          className={`rad-rep-card ${cardFilter === '' ? 'active' : ''}`}
          onClick={() => handleCardClick('')}
          title="Click to view all imaging reports"
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label">Total Reports</span>
            <div className="rad-rep-card-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <ClipboardList size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value">{summary.totalReports || 0}</div>
          <span className="rad-rep-card-sub">In reporting lifecycle</span>
        </div>

        {/* Card 2: Pending Draft */}
        <div
          className={`rad-rep-card ${cardFilter === 'pending_draft' ? 'active' : ''}`}
          onClick={() => handleCardClick('pending_draft')}
          title="Click to filter studies completed awaiting interpretation"
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label">Pending Draft</span>
            <div className="rad-rep-card-icon" style={{ background: '#fef3c7', color: '#d97706' }}>
              <Clock size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value" style={{ color: '#d97706' }}>{summary.pendingDraft || 0}</div>
          <span className="rad-rep-card-sub">Acquisition complete</span>
        </div>

        {/* Card 3: Draft Reports */}
        <div
          className={`rad-rep-card ${cardFilter === 'draft' ? 'active' : ''}`}
          onClick={() => handleCardClick('draft')}
          title="Click to filter reports currently in draft"
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label">Draft Reports</span>
            <div className="rad-rep-card-icon" style={{ background: '#ede9fe', color: '#6366f1' }}>
              <FileText size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value" style={{ color: '#6366f1' }}>{summary.draftReports || 0}</div>
          <span className="rad-rep-card-sub">Work in progress</span>
        </div>

        {/* Card 4: Pending Verification */}
        <div
          className={`rad-rep-card ${cardFilter === 'pending_verification' ? 'active' : ''}`}
          onClick={() => handleCardClick('pending_verification')}
          title="Click to filter reports submitted for verification"
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label">Pending Verification</span>
            <div className="rad-rep-card-icon" style={{ background: '#fce7f3', color: '#db2777' }}>
              <FileCheck size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value" style={{ color: '#db2777' }}>{summary.pendingVerification || 0}</div>
          <span className="rad-rep-card-sub">Awaiting attending sign-off</span>
        </div>

        {/* Card 5: Under Review */}
        <div
          className={`rad-rep-card ${cardFilter === 'under_review' ? 'active' : ''}`}
          onClick={() => handleCardClick('under_review')}
          title="Click to filter reports currently under review"
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label">Under Review</span>
            <div className="rad-rep-card-icon" style={{ background: '#f3e8ff', color: '#9333ea' }}>
              <Eye size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value" style={{ color: '#9333ea' }}>{summary.underReview || 0}</div>
          <span className="rad-rep-card-sub">In review workstation</span>
        </div>

        {/* Card 6: Verified Reports */}
        <div
          className={`rad-rep-card ${cardFilter === 'verified' ? 'active' : ''}`}
          onClick={() => handleCardClick('verified')}
          title="Click to filter verified diagnostic reports"
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label">Verified Reports</span>
            <div className="rad-rep-card-icon" style={{ background: '#ccfbf1', color: '#0f766e' }}>
              <CheckCircle2 size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value" style={{ color: '#0f766e' }}>{summary.verifiedReports || 0}</div>
          <span className="rad-rep-card-sub">Formally signed off</span>
        </div>

        {/* Card 7: Ready for Release */}
        <div
          className={`rad-rep-card ${cardFilter === 'ready_for_release' ? 'active' : ''}`}
          onClick={() => handleCardClick('ready_for_release')}
          title="Click to filter reports verified and ready for release"
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label">Ready for Release</span>
            <div className="rad-rep-card-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <Send size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value" style={{ color: '#0284c7' }}>{summary.readyForRelease || 0}</div>
          <span className="rad-rep-card-sub">Pending EMR publishing</span>
        </div>

        {/* Card 8: Released Reports */}
        <div
          className={`rad-rep-card ${cardFilter === 'released' ? 'active' : ''}`}
          onClick={() => handleCardClick('released')}
          title="Click to filter released reports in EMR and patient portal"
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label">Released Reports</span>
            <div className="rad-rep-card-icon" style={{ background: '#dcfce7', color: '#16a34a' }}>
              <Share2 size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value" style={{ color: '#16a34a' }}>{summary.releasedReports || 0}</div>
          <span className="rad-rep-card-sub">Published to patient & doc</span>
        </div>

        {/* Card 9: Returned Reports */}
        <div
          className={`rad-rep-card ${cardFilter === 'returned' ? 'active' : ''}`}
          onClick={() => handleCardClick('returned')}
          title="Click to filter reports returned for correction"
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label">Returned</span>
            <div className="rad-rep-card-icon" style={{ background: '#fee2e2', color: '#dc2626' }}>
              <RotateCcw size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value" style={{ color: '#dc2626' }}>{summary.rejectedReturned || 0}</div>
          <span className="rad-rep-card-sub">Returned for correction</span>
        </div>

        {/* Card 10: Critical Findings */}
        <div
          className={`rad-rep-card ${cardFilter === 'critical' ? 'active' : ''}`}
          onClick={() => handleCardClick('critical')}
          title="Click to filter STAT critical findings"
          style={summary.criticalFindings > 0 ? { borderColor: '#f87171', background: '#fff5f5' } : {}}
        >
          <div className="rad-rep-card-top">
            <span className="rad-rep-card-label" style={summary.criticalFindings > 0 ? { color: '#b91c1c' } : {}}>
              Critical STAT
            </span>
            <div className={`rad-rep-card-icon ${summary.criticalFindings > 0 ? 'rad-critical-pulse' : ''}`} style={{ background: '#fee2e2', color: '#ef4444' }}>
              <AlertTriangle size={15} />
            </div>
          </div>
          <div className="rad-rep-card-value" style={{ color: '#ef4444' }}>{summary.criticalFindings || 0}</div>
          <span className="rad-rep-card-sub">Urgent alerts & readbacks</span>
        </div>
      </div>

      {/* ── Operational View Tabs Strip ── */}
      <div className="lab-card" style={{ marginBottom: '1rem', padding: '0.65rem 0.85rem' }}>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {[
            { id: 'all', label: 'All Reports' },
            { id: 'awaiting', label: `Awaiting Report (${summary.pendingDraft || 0})` },
            { id: 'drafts', label: `My Drafts (${summary.draftReports || 0})` },
            { id: 'pending_verification', label: `Pending Verification (${summary.pendingVerification || 0})` },
            { id: 'under_review', label: `Under Review (${summary.underReview || 0})` },
            { id: 'returned', label: `Returned (${summary.rejectedReturned || 0})` },
            { id: 'verified', label: `Verified (${summary.verifiedReports || 0})` },
            { id: 'released', label: `Released (${summary.releasedReports || 0})` },
            { id: 'critical', label: `Critical STAT (${summary.criticalFindings || 0})` },
            { id: 'amended', label: 'Amended Reports' },
          ].map((tab) => {
            const isActive = activeTab === tab.id && !cardFilter;
            return (
              <button
                key={tab.id}
                type="button"
                className={`lab-btn lab-btn-sm ${isActive ? 'lab-btn-primary' : 'lab-btn-secondary'}`}
                style={isActive ? { background: '#0891b2', borderColor: '#0891b2', color: '#fff' } : { fontSize: '0.78rem' }}
                onClick={() => {
                  setActiveTab(tab.id);
                  setCardFilter('');
                }}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Search & Filter Toolbar ── */}
      <div className="lab-card" style={{ marginBottom: '1rem', padding: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Search Input */}
          <div style={{ position: 'relative', flex: '1 1 240px', minWidth: '220px' }}>
            <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              className="lab-input"
              style={{ width: '100%', paddingLeft: '2.2rem', fontSize: '0.825rem' }}
              placeholder="Search by Report ID, Study ID, Patient MRN, Name, Procedure..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Modality Filter */}
          <select
            className="lab-select"
            style={{ fontSize: '0.825rem', minWidth: '130px' }}
            value={modality}
            onChange={(e) => setModality(e.target.value)}
          >
            <option value="">All Modalities</option>
            <option value="X-Ray">X-Ray</option>
            <option value="CT Scan">CT Scan</option>
            <option value="MRI">MRI</option>
            <option value="Ultrasound">Ultrasound</option>
            <option value="Mammography">Mammography</option>
            <option value="PET Scan">PET Scan</option>
            <option value="Fluoroscopy">Fluoroscopy</option>
          </select>

          {/* Priority Filter */}
          <select
            className="lab-select"
            style={{ fontSize: '0.825rem', minWidth: '120px' }}
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            <option value="">All Priorities</option>
            <option value="Routine">Routine</option>
            <option value="Urgent">Urgent</option>
            <option value="STAT">STAT / Emergency</option>
          </select>

          {/* Toggle Advanced Filters */}
          <button
            type="button"
            className="lab-btn lab-btn-secondary lab-btn-sm"
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <SlidersHorizontal size={13} />
            <span>{showAdvancedFilters ? 'Fewer Filters' : 'More Filters'}</span>
          </button>

          {/* Clear Filters */}
          {(search || modality || priority || procedure || radiologistId || startDate || endDate || cardFilter) && (
            <button
              type="button"
              className="lab-btn lab-btn-ghost lab-btn-sm"
              onClick={handleClearFilters}
              style={{ color: '#ef4444' }}
            >
              <X size={13} style={{ marginRight: '0.25rem' }} />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Advanced Filters Row */}
        {showAdvancedFilters && (
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginTop: '0.85rem', paddingTop: '0.85rem', borderTop: '1px solid #f1f5f9' }}>
            <div style={{ flex: '1 1 180px' }}>
              <input
                type="text"
                className="lab-input"
                style={{ width: '100%', fontSize: '0.825rem' }}
                placeholder="Procedure filter (e.g. Chest, Brain)"
                value={procedure}
                onChange={(e) => setProcedure(e.target.value)}
              />
            </div>

            <div style={{ flex: '1 1 180px' }}>
              <select
                className="lab-select"
                style={{ width: '100%', fontSize: '0.825rem' }}
                value={radiologistId}
                onChange={(e) => setRadiologistId(e.target.value)}
              >
                <option value="">All Radiologists</option>
                {radiologyStaffList.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.firstName} {s.lastName} ({s.roleName || 'Radiologist'})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Date:</span>
              <input
                type="date"
                className="lab-input"
                style={{ fontSize: '0.78rem', padding: '0.35rem' }}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>to</span>
              <input
                type="date"
                className="lab-input"
                style={{ fontSize: '0.78rem', padding: '0.35rem' }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      {/* ── 18-Column Modality Reports Worklist Table ── */}
      <div className="lab-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto', minHeight: '340px' }}>
          <table className="lab-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                <th style={{ padding: '0.75rem 0.85rem', width: '110px' }}>Report ID</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '110px' }}>Study / Acc #</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '105px' }}>Request ID</th>
                <th style={{ padding: '0.75rem 0.85rem', minWidth: '150px' }}>Patient</th>
                <th style={{ padding: '0.75rem 0.65rem' }}>Modality</th>
                <th style={{ padding: '0.75rem 0.85rem', minWidth: '150px' }}>Procedure</th>
                <th style={{ padding: '0.75rem 0.65rem' }}>Study Date</th>
                <th style={{ padding: '0.75rem 0.85rem' }}>Assigned Rad</th>
                <th style={{ padding: '0.75rem 0.85rem' }}>Reporting Rad</th>
                <th style={{ padding: '0.75rem 0.75rem' }}>Status</th>
                <th style={{ padding: '0.75rem 0.65rem' }}>Priority</th>
                <th style={{ padding: '0.75rem 0.65rem', textAlign: 'center' }}>STAT / Critical</th>
                <th style={{ padding: '0.75rem 0.65rem' }}>Created</th>
                <th style={{ padding: '0.75rem 0.65rem' }}>Last Update</th>
                <th style={{ padding: '0.75rem 0.85rem' }}>Verified By</th>
                <th style={{ padding: '0.75rem 0.65rem' }}>Released Date</th>
                <th style={{ padding: '0.75rem 0.65rem', textAlign: 'center' }}>Version</th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'right', minWidth: '130px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={18} style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
                    <RefreshCw size={26} className="animate-spin" style={{ margin: '0 auto 0.75rem', opacity: 0.7 }} />
                    <p style={{ margin: 0, fontWeight: 600 }}>Loading Diagnostic Reports Worklist...</p>
                  </td>
                </tr>
              ) : reports.length === 0 ? (
                <tr>
                  <td colSpan={18} style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
                    <FileQuestion size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.5 }} />
                    <p style={{ margin: '0 0 0.35rem', fontWeight: 600, color: '#475569', fontSize: '0.95rem' }}>
                      No diagnostic reports match the selected criteria.
                    </p>
                    <p style={{ margin: 0, fontSize: '0.8rem' }}>
                      Completed studies awaiting draft or submitted reports will appear here automatically.
                    </p>
                    {(search || cardFilter || modality || priority) && (
                      <button
                        type="button"
                        className="lab-btn lab-btn-secondary lab-btn-sm"
                        style={{ marginTop: '0.85rem' }}
                        onClick={handleClearFilters}
                      >
                        Clear Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                reports.map((item) => {
                  const isCriticalItem = item.isCritical;
                  const isAck = item.criticalAcknowledged;
                  const canVerify = ['Report Pending Verification', 'Pending Verification', 'Under Review'].includes(item.status);
                  const canDraft = ['Completed', 'Report Draft', 'Draft', 'Returned for Correction', 'Returned'].includes(item.status);
                  const canRelease = item.status === 'Verified' && !item.isReleased;
                  const isReleased = item.isReleased || item.status === 'Released';

                  return (
                    <tr
                      key={item._id || item.id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: isCriticalItem && !isAck ? 'rgba(254, 226, 226, 0.25)' : 'transparent',
                        transition: 'background 0.1s ease',
                      }}
                    >
                      {/* Col 1: Report ID */}
                      <td style={{ padding: '0.75rem 0.85rem', fontWeight: 700, color: '#0891b2', whiteSpace: 'nowrap' }}>
                        {item.reportId || `REP-${item.requestId || item._id.slice(-6)}`}
                      </td>

                      {/* Col 2: Study ID / Accession Number */}
                      <td style={{ padding: '0.75rem 0.85rem', color: '#475569', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                        <div>{item.studyId || 'STD-RAD'}</div>
                        <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{item.accessionNumber || '—'}</span>
                      </td>

                      {/* Col 3: Request ID */}
                      <td style={{ padding: '0.75rem 0.85rem', color: '#334155', fontWeight: 600 }}>
                        {item.requestId || '—'}
                      </td>

                      {/* Col 4: Patient Info */}
                      <td style={{ padding: '0.75rem 0.85rem' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{item.patientName || 'Patient'}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          MRN: {item.patientId || item.patient?.patientId || 'N/A'} • {item.patient?.gender || ''}
                        </div>
                      </td>

                      {/* Col 5: Modality */}
                      <td style={{ padding: '0.75rem 0.65rem' }}>
                        <span className="rad-badge" style={{ background: '#f1f5f9', color: '#0891b2', fontWeight: 600 }}>
                          {item.modality || 'Imaging'}
                        </span>
                      </td>

                      {/* Col 6: Procedure */}
                      <td style={{ padding: '0.75rem 0.85rem', fontWeight: 500, color: '#1e293b' }}>
                        {item.examinationName || 'Radiology Study'}
                        {item.bodyPart && <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>{item.bodyPart}</span>}
                      </td>

                      {/* Col 7: Study Date */}
                      <td style={{ padding: '0.75rem 0.65rem', whiteSpace: 'nowrap', color: '#475569' }}>
                        {formatDate(item.studyCompletedAt || item.examinationDate || item.createdAt)}
                      </td>

                      {/* Col 8: Assigned Radiologist */}
                      <td style={{ padding: '0.75rem 0.85rem', color: '#475569' }}>
                        {item.assignedRadiologist ? `${item.assignedRadiologist.firstName} ${item.assignedRadiologist.lastName}` : 'Unassigned'}
                      </td>

                      {/* Col 9: Reporting Radiologist */}
                      <td style={{ padding: '0.75rem 0.85rem', color: '#0f172a', fontWeight: 500 }}>
                        {item.reportingRadiologistName || (item.reportingRadiologist ? `${item.reportingRadiologist.firstName} ${item.reportingRadiologist.lastName}` : (item.radiologist || '—'))}
                      </td>

                      {/* Col 10: Status */}
                      <td style={{ padding: '0.75rem 0.75rem', whiteSpace: 'nowrap' }}>
                        {renderStatusBadge(item.status)}
                      </td>

                      {/* Col 11: Priority */}
                      <td style={{ padding: '0.75rem 0.65rem', whiteSpace: 'nowrap' }}>
                        <span
                          className="rad-badge"
                          style={{
                            background: item.priority === 'Emergency' || item.priority === 'STAT' ? '#fee2e2' : item.priority === 'Urgent' ? '#ffedd5' : '#f1f5f9',
                            color: item.priority === 'Emergency' || item.priority === 'STAT' ? '#b91c1c' : item.priority === 'Urgent' ? '#c2410c' : '#475569',
                            fontWeight: 700,
                          }}
                        >
                          {item.priority || 'Routine'}
                        </span>
                      </td>

                      {/* Col 12: STAT / Critical Indicator */}
                      <td style={{ padding: '0.75rem 0.65rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {isCriticalItem ? (
                          isAck ? (
                            <span className="rad-badge-ack-done" title="STAT Alert Read-Back Acknowledged">
                              <Check size={11} style={{ marginRight: '2px' }} /> ACK
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="rad-badge-critical-stat rad-critical-pulse"
                              onClick={() => openAckModal(item)}
                              title="Click to record physician read-back acknowledgment"
                              style={{ cursor: 'pointer', border: '1px solid #ef4444' }}
                            >
                              <AlertTriangle size={11} /> STAT ACK
                            </button>
                          )
                        ) : (
                          <span style={{ color: '#cbd5e1' }}>—</span>
                        )}
                      </td>

                      {/* Col 13: Created */}
                      <td style={{ padding: '0.75rem 0.65rem', color: '#64748b', whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                        {formatDate(item.createdAt)}
                      </td>

                      {/* Col 14: Last Update */}
                      <td style={{ padding: '0.75rem 0.65rem', color: '#64748b', whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                        {formatDateTime(item.updatedAt)}
                      </td>

                      {/* Col 15: Verified By */}
                      <td style={{ padding: '0.75rem 0.85rem', color: '#475569', whiteSpace: 'nowrap' }}>
                        {item.verifiedByName || (item.verifiedBy ? `${item.verifiedBy.firstName} ${item.verifiedBy.lastName}` : '—')}
                      </td>

                      {/* Col 16: Released Date */}
                      <td style={{ padding: '0.75rem 0.65rem', color: '#475569', whiteSpace: 'nowrap' }}>
                        {formatDate(item.releasedAt)}
                      </td>

                      {/* Col 17: Version */}
                      <td style={{ padding: '0.75rem 0.65rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <span className="rad-badge" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', color: '#334155', fontWeight: 600 }}>
                          v{item.version || (item.amendments?.length ? item.amendments.length + 1 : 1)}
                        </span>
                      </td>

                      {/* Col 18: Actions */}
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                          {/* Workstation Drafting / Edit */}
                          {canDraft && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm lab-btn-primary"
                              onClick={() => openWorkstation(item, 'draft')}
                              title="Open interpretation workstation"
                              style={{ background: '#0891b2', borderColor: '#0891b2', padding: '0.25rem 0.55rem' }}
                            >
                              <Edit3 size={13} style={{ marginRight: '0.25rem' }} />
                              <span>{item.findings ? 'Edit Draft' : 'Write Report'}</span>
                            </button>
                          )}

                          {/* Verification Review */}
                          {canVerify && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm"
                              onClick={() => openWorkstation(item, 'verify')}
                              title="Review and verify diagnostic report"
                              style={{ background: '#db2777', color: '#fff', borderColor: '#db2777', padding: '0.25rem 0.55rem' }}
                            >
                              <FileCheck size={13} style={{ marginRight: '0.25rem' }} />
                              <span>Verify</span>
                            </button>
                          )}

                          {/* Release to EMR & Patient */}
                          {canRelease && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm"
                              onClick={() => handleReleaseReport(item)}
                              title="Publish verified report to EMR and patient portal"
                              style={{ background: '#16a34a', color: '#fff', borderColor: '#16a34a', padding: '0.25rem 0.55rem' }}
                            >
                              <Send size={13} style={{ marginRight: '0.25rem' }} />
                              <span>Release</span>
                            </button>
                          )}

                          {/* Post-Release Amendment */}
                          {isReleased && (
                            <button
                              type="button"
                              className="lab-btn lab-btn-sm lab-btn-secondary"
                              onClick={() => openAmendModal(item)}
                              title="Create clinical amendment"
                              style={{ padding: '0.25rem 0.5rem', color: '#b45309' }}
                            >
                              <FileSignature size={13} style={{ marginRight: '0.25rem' }} />
                              <span>Amend</span>
                            </button>
                          )}

                          {/* View Full Drawer */}
                          <button
                            type="button"
                            className="lab-btn-icon"
                            onClick={() => openDetailsDrawer(item)}
                            title="Inspect complete report record"
                          >
                            <Eye size={14} />
                          </button>

                          {/* Print / Export View */}
                          <button
                            type="button"
                            className="lab-btn-icon"
                            onClick={() => openPrintModal(item)}
                            title="Printable report sheet"
                          >
                            <Printer size={14} />
                          </button>

                          {/* Attachments */}
                          <button
                            type="button"
                            className="lab-btn-icon"
                            onClick={() => openAttachmentModal(item)}
                            title="Upload/View documents & images"
                          >
                            <Paperclip size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ── Pagination Footer ── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1.25rem', borderTop: '1px solid #e2e8f0', background: '#f8fafc', flexWrap: 'wrap', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Showing {reports.length} of {pagination.total || 0} reports (Page {pagination.page} of {pagination.pages || 1})
          </span>

          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
            <button
              type="button"
              className="lab-btn lab-btn-sm lab-btn-secondary"
              onClick={() => loadReports(pagination.page - 1)}
              disabled={pagination.page <= 1 || loading}
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>
            <button
              type="button"
              className="lab-btn lab-btn-sm lab-btn-secondary"
              onClick={() => loadReports(pagination.page + 1)}
              disabled={pagination.page >= pagination.pages || loading}
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          DIAGNOSTIC REPORTING & VERIFICATION WORKSTATION MODAL
          ───────────────────────────────────────────────────────────── */}
      {workstationReport && (
        <div className="lab-modal-overlay" onClick={() => setWorkstationReport(null)}>
          <div
            className="lab-modal"
            style={{ maxWidth: '980px', width: '95vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem', background: '#f8fafc' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                    Diagnostic Reporting Workstation
                  </h3>
                  <span className="rad-badge" style={{ background: '#e0f2fe', color: '#0284c7', fontWeight: 700 }}>
                    {workstationReport.modality || 'Imaging'}
                  </span>
                  {workstationReport.isCritical && (
                    <span className="rad-badge-critical-stat">
                      <AlertTriangle size={12} /> STAT Finding
                    </span>
                  )}
                </div>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  {workstationReport.examinationName} • Patient: <strong>{workstationReport.patientName}</strong> (MRN: {workstationReport.patientId}) • Ref: {workstationReport.requestId}
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setWorkstationReport(null)}>
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="lab-modal-body" style={{ padding: '1.25rem', overflowY: 'auto', flex: 1 }}>
              {/* Patient & Study Context Banner */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.85rem 1rem', marginBottom: '1.25rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Ordering Doctor:</span>
                  <strong style={{ fontSize: '0.825rem', color: '#0f172a' }}>{workstationReport.doctorName || 'Dr. Physician'}</strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Clinical Indication:</span>
                  <span style={{ fontSize: '0.825rem', color: '#1e293b' }}>{workstationReport.clinicalIndication || 'Routine Diagnostic Evaluation'}</span>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Study Date & Time:</span>
                  <span style={{ fontSize: '0.825rem', color: '#1e293b' }}>{formatDateTime(workstationReport.studyCompletedAt || workstationReport.createdAt)}</span>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Equipment / Suite:</span>
                  <span style={{ fontSize: '0.825rem', color: '#1e293b' }}>{workstationReport.equipment?.name || workstationReport.scheduledRoom || 'Diagnostic Suite'}</span>
                </div>
              </div>

              {/* Template Selector */}
              <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '8px', padding: '0.75rem 1rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <strong style={{ fontSize: '0.85rem', color: '#0f766e' }}>Standard Examination Templates</strong>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: '#115e59' }}>
                    Load structured headings and anatomical prompts for rapid reporting.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <select
                    className="lab-select"
                    style={{ fontSize: '0.8rem', minWidth: '220px' }}
                    value={selectedTemplate}
                    onChange={(e) => handleApplyTemplate(e.target.value)}
                  >
                    <option value="">— Select Normal Template —</option>
                    {Object.entries(NORMAL_TEMPLATES).map(([key, tpl]) => (
                      <option key={key} value={key}>{tpl.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Structured Editor Fields */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Examination Technique */}
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', display: 'block', marginBottom: '0.35rem' }}>
                    1. Examination / Technique
                  </label>
                  <input
                    type="text"
                    className="lab-input"
                    style={{ width: '100%', fontSize: '0.825rem' }}
                    placeholder="e.g. PA and lateral radiographs of the chest obtained upright."
                    value={reportForm.technique}
                    onChange={(e) => setReportForm({ ...reportForm, technique: e.target.value })}
                  />
                </div>

                {/* Comparison with Prior Studies */}
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', display: 'block', marginBottom: '0.35rem' }}>
                    2. Comparison with Prior Studies
                  </label>
                  <input
                    type="text"
                    className="lab-input"
                    style={{ width: '100%', fontSize: '0.825rem' }}
                    placeholder="e.g. Comparison made with CT from 2026-03-12, or 'None available'."
                    value={reportForm.comparison}
                    onChange={(e) => setReportForm({ ...reportForm, comparison: e.target.value })}
                  />
                </div>

                {/* Diagnostic Findings */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                      3. Diagnostic Findings *
                    </label>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Detailed anatomical & pathological observations</span>
                  </div>
                  <textarea
                    rows={6}
                    required
                    className="lab-textarea"
                    style={{ width: '100%', fontSize: '0.825rem', lineHeight: 1.55 }}
                    placeholder="Describe specific organ systems, tissue planes, osseous integrity, masses, fluid collections..."
                    value={reportForm.findings}
                    onChange={(e) => setReportForm({ ...reportForm, findings: e.target.value })}
                  />
                </div>

                {/* Impression / Conclusion */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                      4. Diagnostic Impression / Conclusion *
                    </label>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Primary clinical conclusion for treating doctor</span>
                  </div>
                  <textarea
                    rows={3}
                    required
                    className="lab-textarea"
                    style={{ width: '100%', fontSize: '0.825rem', fontWeight: 600, color: '#0f172a' }}
                    placeholder="Numbered or concise conclusion: 1. No acute cardiopulmonary process. 2. Stable degenerative changes."
                    value={reportForm.impression}
                    onChange={(e) => setReportForm({ ...reportForm, impression: e.target.value })}
                  />
                </div>

                {/* Recommendations */}
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', display: 'block', marginBottom: '0.35rem' }}>
                    5. Clinical Recommendations & Follow-up
                  </label>
                  <input
                    type="text"
                    className="lab-input"
                    style={{ width: '100%', fontSize: '0.825rem' }}
                    placeholder="e.g. Non-urgent ultrasound correlation recommended in 6 months."
                    value={reportForm.recommendations}
                    onChange={(e) => setReportForm({ ...reportForm, recommendations: e.target.value })}
                  />
                </div>

                {/* STAT / Critical Finding Flag Box */}
                <div style={{ background: reportForm.isCritical ? '#fef2f2' : '#f8fafc', border: `1px solid ${reportForm.isCritical ? '#fecaca' : '#e2e8f0'}`, borderRadius: '8px', padding: '0.85rem 1rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 700, color: reportForm.isCritical ? '#b91c1c' : '#334155', fontSize: '0.85rem' }}>
                    <input
                      type="checkbox"
                      checked={reportForm.isCritical}
                      onChange={(e) => setReportForm({ ...reportForm, isCritical: e.target.checked })}
                    />
                    <span>Flag as Critical / STAT Finding (Requires Immediate Physician Notification)</span>
                  </label>

                  {reportForm.isCritical && (
                    <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.78rem', color: '#7f1d1d' }}>Severity:</span>
                        <select
                          className="lab-select"
                          style={{ fontSize: '0.78rem', padding: '0.25rem 0.5rem' }}
                          value={reportForm.criticalSeverity}
                          onChange={(e) => setReportForm({ ...reportForm, criticalSeverity: e.target.value })}
                        >
                          <option value="Abnormal">Abnormal / Urgent</option>
                          <option value="Critical">Critical / Life-Threatening</option>
                        </select>
                      </div>

                      <input
                        type="text"
                        className="lab-input"
                        style={{ fontSize: '0.8rem' }}
                        placeholder="Urgent finding details (e.g. Acute tension pneumothorax, intracranial hemorrhage)..."
                        value={reportForm.criticalNotes}
                        onChange={(e) => setReportForm({ ...reportForm, criticalNotes: e.target.value })}
                      />
                    </div>
                  )}
                </div>

                {/* Internal Staff Notes */}
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.3rem' }}>
                    Internal Radiologist / Department Notes (Not printed on patient report)
                  </label>
                  <input
                    type="text"
                    className="lab-input"
                    style={{ width: '100%', fontSize: '0.8rem', background: '#fafafa' }}
                    placeholder="Staff review notes, technique constraints, positioning feedback..."
                    value={reportForm.internalNotes}
                    onChange={(e) => setReportForm({ ...reportForm, internalNotes: e.target.value })}
                  />
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button
                type="button"
                className="lab-btn lab-btn-secondary"
                onClick={() => setWorkstationReport(null)}
                disabled={submittingAction}
              >
                Close Workstation
              </button>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                {/* Save Draft */}
                <button
                  type="button"
                  className="lab-btn lab-btn-secondary"
                  onClick={() => handleSaveReport(true)}
                  disabled={submittingAction}
                >
                  <Clock size={14} style={{ marginRight: '0.3rem' }} />
                  <span>Save Draft</span>
                </button>

                {/* Submit for Verification */}
                <button
                  type="button"
                  className="lab-btn lab-btn-primary"
                  onClick={() => handleSaveReport(false)}
                  disabled={submittingAction}
                  style={{ background: '#0891b2', borderColor: '#0891b2' }}
                >
                  <Send size={14} style={{ marginRight: '0.3rem' }} />
                  <span>Submit for Verification</span>
                </button>

                {/* Attending Reviewer Actions */}
                {['Report Pending Verification', 'Pending Verification', 'Under Review'].includes(workstationReport.status) && (
                  <>
                    <button
                      type="button"
                      className="lab-btn lab-btn-danger"
                      onClick={() => {
                        setReturnReason('');
                        setReturnModalOpen(true);
                      }}
                      disabled={submittingAction}
                      style={{ background: '#fee2e2', color: '#b91c1c', borderColor: '#fca5a5' }}
                    >
                      <RotateCcw size={14} style={{ marginRight: '0.3rem' }} />
                      <span>Return for Correction</span>
                    </button>

                    <button
                      type="button"
                      className="lab-btn"
                      onClick={handleVerifyReport}
                      disabled={submittingAction}
                      style={{ background: '#059669', color: '#fff', borderColor: '#059669' }}
                    >
                      <ShieldCheck size={14} style={{ marginRight: '0.3rem' }} />
                      <span>Electronically Sign & Verify</span>
                    </button>
                  </>
                )}

                {/* Release to EMR & Patient Portal */}
                {workstationReport.status === 'Verified' && !workstationReport.isReleased && (
                  <button
                    type="button"
                    className="lab-btn"
                    onClick={() => handleReleaseReport(workstationReport)}
                    disabled={submittingAction}
                    style={{ background: '#16a34a', color: '#fff', borderColor: '#16a34a' }}
                  >
                    <Share2 size={14} style={{ marginRight: '0.3rem' }} />
                    <span>Publish & Release to EMR</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          RETURN REPORT MODAL (MANDATORY REASON)
          ───────────────────────────────────────────────────────────── */}
      {returnModalOpen && (
        <div className="lab-modal-overlay" onClick={() => setReturnModalOpen(false)}>
          <div className="lab-modal" style={{ maxWidth: '480px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#b91c1c' }}>
                  Return Report for Correction
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Requires clinical rationale for reporting radiologist revisions
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setReturnModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmReturn}>
              <div className="lab-modal-body" style={{ padding: '1.25rem' }}>
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.85rem', marginBottom: '1rem' }}>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#991b1b' }}>
                    The report will be moved back to <strong>Returned for Correction</strong>. An in-app alert will notify the reporting radiologist.
                  </p>
                </div>

                <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem', color: '#0f172a' }}>
                  Mandatory Return Rationale *
                </label>
                <textarea
                  rows={4}
                  required
                  className="lab-textarea"
                  placeholder="Specify discrepancies: e.g. Left vs Right laterality mismatch, missing comparison study reference, incomplete pulmonary nodule measurements..."
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setReturnModalOpen(false)} disabled={submittingAction}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn lab-btn-danger" disabled={submittingAction || !returnReason.trim()}>
                  {submittingAction ? 'Returning...' : 'Confirm Return'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          POST-RELEASE CLINICAL AMENDMENT MODAL
          ───────────────────────────────────────────────────────────── */}
      {amendModalOpen && amendReportItem && (
        <div className="lab-modal-overlay" onClick={() => setAmendModalOpen(false)}>
          <div className="lab-modal" style={{ maxWidth: '520px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#d97706' }}>
                  Create Clinical Report Amendment
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Post-release revisions preserve full version history (v{amendReportItem.version || 1} → v{(amendReportItem.version || 1) + 1})
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setAmendModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmAmendment}>
              <div className="lab-modal-body" style={{ padding: '1.25rem' }}>
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '0.85rem', marginBottom: '1rem' }}>
                  <p style={{ margin: 0, fontSize: '0.825rem', color: '#92400e' }}>
                    Original released content will be archived in the version lineage. The report will enter <strong>Report Pending Verification</strong> for revised attending sign-off.
                  </p>
                </div>

                <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem', color: '#0f172a' }}>
                  Clinical Justification for Amendment *
                </label>
                <textarea
                  rows={4}
                  required
                  className="lab-textarea"
                  placeholder="e.g. Additional comparison films received from external institution, amended following multidisciplinary tumor board review..."
                  value={amendReason}
                  onChange={(e) => setAmendReason(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setAmendModalOpen(false)} disabled={submittingAction}>
                  Dismiss
                </button>
                <button type="submit" className="lab-btn" disabled={submittingAction || !amendReason.trim()} style={{ background: '#d97706', color: '#fff' }}>
                  {submittingAction ? 'Creating...' : 'Initialize Amendment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          STAT / CRITICAL FINDING ACKNOWLEDGMENT MODAL
          ───────────────────────────────────────────────────────────── */}
      {ackModalItem && (
        <div className="lab-modal-overlay" onClick={() => setAckModalItem(null)}>
          <div className="lab-modal" style={{ maxWidth: '480px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#b91c1c' }}>
                  Acknowledge Critical STAT Alert
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Record clinical read-back receipt and responsible recipient
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setAckModalItem(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmAck}>
              <div className="lab-modal-body" style={{ padding: '1.25rem' }}>
                <div style={{ background: '#fee2e2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.85rem', marginBottom: '1rem' }}>
                  <p style={{ margin: 0, fontSize: '0.825rem', color: '#991b1b', fontWeight: 600 }}>
                    Critical Finding: {ackModalItem.criticalNotes || ackModalItem.examinationName}
                  </p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: '#7f1d1d' }}>
                    Severity: {ackModalItem.criticalSeverity || 'Critical'} • Patient: {ackModalItem.patientName}
                  </p>
                </div>

                <div style={{ marginBottom: '0.85rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                    Acknowledged By (Treating Physician / Provider) *
                  </label>
                  <input
                    type="text"
                    required
                    className="lab-input"
                    style={{ width: '100%', fontSize: '0.825rem' }}
                    value={ackForm.acknowledgedBy}
                    onChange={(e) => setAckForm({ ...ackForm, acknowledgedBy: e.target.value })}
                  />
                </div>

                <div style={{ marginBottom: '0.85rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                    Communication Channel *
                  </label>
                  <select
                    className="lab-select"
                    style={{ width: '100%', fontSize: '0.825rem' }}
                    value={ackForm.communicationChannel}
                    onChange={(e) => setAckForm({ ...ackForm, communicationChannel: e.target.value })}
                  >
                    <option value="Telephone Direct Call">Telephone Direct Call (with verbal read-back)</option>
                    <option value="In-Person Clinical Handoff">In-Person Clinical Handoff</option>
                    <option value="Secure Hospital Messaging">Secure Hospital Messaging (Read Acknowledged)</option>
                    <option value="Critical Pager Dispatch">Critical Pager Dispatch</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                    Clinical Confirmation Notes
                  </label>
                  <textarea
                    rows={3}
                    className="lab-textarea"
                    placeholder="Findings read back and confirmed by Dr. Smith. Patient admitted to ICU."
                    value={ackForm.notes}
                    onChange={(e) => setAckForm({ ...ackForm, notes: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="lab-btn lab-btn-secondary" onClick={() => setAckModalItem(null)} disabled={submittingAction}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn" disabled={submittingAction} style={{ background: '#16a34a', color: '#fff' }}>
                  {submittingAction ? 'Logging...' : 'Confirm Read-Back'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          5-TAB REPORT DETAILS INSPECTION DRAWER
          ───────────────────────────────────────────────────────────── */}
      {detailsDrawerReport && (
        <div className="lab-modal-overlay" onClick={() => setDetailsDrawerReport(null)}>
          <div
            className="lab-modal"
            style={{ maxWidth: '780px', width: '92vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                  Report Dossier: {detailsDrawerReport.reportId || detailsDrawerReport.requestId}
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {detailsDrawerReport.examinationName} ({detailsDrawerReport.modality}) • Status: {detailsDrawerReport.status}
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setDetailsDrawerReport(null)}>
                <X size={18} />
              </button>
            </div>

            {/* Tab navigation */}
            <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', padding: '0 1rem' }}>
              {[
                { id: 'info', label: 'Patient & Study' },
                { id: 'content', label: 'Report Content' },
                { id: 'signoff', label: 'Verification & Sign-off' },
                { id: 'distribution', label: 'Release & EMR' },
                { id: 'history', label: `Version Lineage (${detailsDrawerReport.amendments?.length || 0})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`rad-drawer-tab-btn ${detailsDrawerTab === t.id ? 'active' : ''}`}
                  onClick={() => setDetailsDrawerTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Drawer Body */}
            <div className="lab-modal-body" style={{ padding: '1.25rem', overflowY: 'auto', flex: 1 }}>
              {/* Tab 1: Patient & Study */}
              {detailsDrawerTab === 'info' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
                    <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Patient Full Name:</span>
                      <strong style={{ fontSize: '0.9rem' }}>{detailsDrawerReport.patientName}</strong>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', marginTop: '0.2rem' }}>
                        MRN: {detailsDrawerReport.patientId} • Gender: {detailsDrawerReport.patient?.gender || 'N/A'}
                      </span>
                    </div>

                    <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Ordering Physician:</span>
                      <strong style={{ fontSize: '0.9rem' }}>{detailsDrawerReport.doctorName}</strong>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', marginTop: '0.2rem' }}>
                        Department: {detailsDrawerReport.department || 'Clinical Medicine'}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Study ID:</span>
                      <strong style={{ fontSize: '0.825rem' }}>{detailsDrawerReport.studyId}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Accession #:</span>
                      <strong style={{ fontSize: '0.825rem' }}>{detailsDrawerReport.accessionNumber || '—'}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Body Part:</span>
                      <strong style={{ fontSize: '0.825rem' }}>{detailsDrawerReport.bodyPart || 'Standard'}</strong>
                    </div>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Clinical Indication:</span>
                    <p style={{ margin: '0.2rem 0', fontSize: '0.85rem', color: '#1e293b' }}>
                      {detailsDrawerReport.clinicalIndication || 'No indication specified on order.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Tab 2: Report Content */}
              {detailsDrawerTab === 'content' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>Technique</span>
                    <p style={{ margin: '0.25rem 0', fontSize: '0.85rem', color: '#1e293b' }}>{detailsDrawerReport.technique || 'None recorded'}</p>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>Comparison</span>
                    <p style={{ margin: '0.25rem 0', fontSize: '0.85rem', color: '#1e293b' }}>{detailsDrawerReport.comparison || 'None'}</p>
                  </div>

                  <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>Diagnostic Findings</span>
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: '#0f172a', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                      {detailsDrawerReport.findings || 'Findings pending interpretation.'}
                    </p>
                  </div>

                  <div style={{ background: '#f0fdfa', padding: '0.85rem', borderRadius: '6px', border: '1px solid #99f6e4' }}>
                    <span style={{ fontSize: '0.72rem', color: '#0f766e', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>Impression / Conclusion</span>
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.875rem', fontWeight: 600, color: '#0f172a', whiteSpace: 'pre-wrap' }}>
                      {detailsDrawerReport.impression || 'Impression pending.'}
                    </p>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>Recommendations</span>
                    <p style={{ margin: '0.25rem 0', fontSize: '0.85rem', color: '#1e293b' }}>{detailsDrawerReport.recommendations || 'None'}</p>
                  </div>
                </div>
              )}

              {/* Tab 3: Verification & Sign-off */}
              {detailsDrawerTab === 'signoff' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ background: detailsDrawerReport.verifiedAt ? '#f0fdf4' : '#fffbeb', border: `1px solid ${detailsDrawerReport.verifiedAt ? '#bbf7d0' : '#fde68a'}`, borderRadius: '8px', padding: '1rem' }}>
                    <strong style={{ fontSize: '0.9rem', color: detailsDrawerReport.verifiedAt ? '#166534' : '#92400e' }}>
                      {detailsDrawerReport.verifiedAt ? 'Report Formally Verified & Signed Off' : 'Awaiting Formal Radiologist Sign-off'}
                    </strong>
                    {detailsDrawerReport.verifiedAt && (
                      <div style={{ marginTop: '0.5rem', fontSize: '0.825rem', color: '#166534' }}>
                        <div>Verified By: <strong>{detailsDrawerReport.verifiedByName}</strong></div>
                        <div>Signed At: {formatDateTime(detailsDrawerReport.verifiedAt)}</div>
                        <div style={{ marginTop: '0.25rem', fontStyle: 'italic' }}>{detailsDrawerReport.verificationNotes}</div>
                      </div>
                    )}
                  </div>

                  {detailsDrawerReport.returnedAt && (
                    <div style={{ background: '#fee2e2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.85rem' }}>
                      <strong style={{ fontSize: '0.85rem', color: '#991b1b' }}>Return History</strong>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#7f1d1d' }}>
                        Returned on {formatDateTime(detailsDrawerReport.returnedAt)} by {detailsDrawerReport.returnedByName || 'Reviewer'}.
                      </p>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', fontStyle: 'italic', color: '#991b1b' }}>
                        Reason: "{detailsDrawerReport.returnReason}"
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 4: Release & Distribution */}
              {detailsDrawerTab === 'distribution' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ background: detailsDrawerReport.isReleased ? '#f0fdf4' : '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem' }}>
                    <strong style={{ fontSize: '0.9rem', color: detailsDrawerReport.isReleased ? '#166534' : '#475569' }}>
                      EMR & Patient Portal Status: {detailsDrawerReport.isReleased ? 'RELEASED & PUBLISHED' : 'UNRELEASED (INTERNAL)'}
                    </strong>
                    {detailsDrawerReport.isReleased ? (
                      <div style={{ marginTop: '0.5rem', fontSize: '0.825rem', color: '#166534' }}>
                        <div>Released By: <strong>{detailsDrawerReport.releasedByName}</strong></div>
                        <div>Released Timestamp: {formatDateTime(detailsDrawerReport.releasedAt)}</div>
                        <div style={{ marginTop: '0.35rem', color: '#15803d' }}>
                          ✓ Accessible by Patient via Patient Portal
                          <br />
                          ✓ Document attached to Patient Medical Records
                        </div>
                      </div>
                    ) : (
                      <p style={{ margin: '0.5rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                        Report is not visible to patients until attending radiologist verification and formal publication.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 5: Version History */}
              {detailsDrawerTab === 'history' && (
                <div>
                  <div style={{ marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                      Current Document Version: v{detailsDrawerReport.version || 1}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      {detailsDrawerReport.amendments?.length || 0} prior revision(s)
                    </span>
                  </div>

                  {!detailsDrawerReport.amendments || detailsDrawerReport.amendments.length === 0 ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                      <History size={32} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
                      <p style={{ margin: 0, fontSize: '0.85rem' }}>No clinical amendments recorded. Document is at original version.</p>
                    </div>
                  ) : (
                    detailsDrawerReport.amendments.map((am, idx) => (
                      <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.85rem', marginBottom: '0.75rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                          <strong style={{ fontSize: '0.825rem', color: '#b45309' }}>Revision #{idx + 1} (Archived v{am.version || idx + 1})</strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{formatDateTime(am.amendedAt)}</span>
                        </div>
                        <p style={{ margin: '0.2rem 0', fontSize: '0.8rem', color: '#334155' }}>
                          <strong>Reason:</strong> {am.amendmentReason}
                        </p>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.35rem' }}>
                          <strong>Previous Impression:</strong> {am.previousImpression || '—'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem', background: '#f8fafc', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                className="lab-btn lab-btn-secondary"
                onClick={() => setDetailsDrawerReport(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="lab-btn lab-btn-primary"
                onClick={() => {
                  setDetailsDrawerReport(null);
                  openWorkstation(detailsDrawerReport, 'draft');
                }}
                style={{ background: '#0891b2', borderColor: '#0891b2' }}
              >
                <Edit3 size={14} style={{ marginRight: '0.25rem' }} />
                <span>Open in Workstation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          PRINTABLE DIAGNOSTIC REPORT MODAL
          ───────────────────────────────────────────────────────────── */}
      {printModalReport && (
        <div className="lab-modal-overlay" onClick={() => setPrintModalReport(null)}>
          <div
            className="lab-modal"
            style={{ maxWidth: '880px', width: '95vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header / Actions */}
            <div className="lab-modal-header no-print" style={{ borderBottom: '1px solid #e2e8f0', padding: '0.85rem 1.25rem', background: '#f8fafc' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Print / Export Diagnostic Report</h3>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="lab-btn lab-btn-primary lab-btn-sm"
                  onClick={() => window.print()}
                  style={{ background: '#0891b2', borderColor: '#0891b2' }}
                >
                  <Printer size={14} style={{ marginRight: '0.3rem' }} />
                  <span>Print Document</span>
                </button>
                <button className="lab-btn-icon" onClick={() => setPrintModalReport(null)}>
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Print Body */}
            <div className="lab-modal-body" style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, background: '#f1f5f9' }}>
              {loadingPrint ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                  <span>Preparing official diagnostic sheet...</span>
                </div>
              ) : printData ? (
                <div className="rad-print-sheet">
                  {/* Hospital Branding Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0891b2', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 900, color: '#0891b2' }}>
                        {printData.hospital?.hospitalName || 'HOSPITAL MANAGEMENT SYSTEM'}
                      </h2>
                      <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>
                        {printData.hospital?.tagline || 'DEPARTMENT OF DIAGNOSTIC RADIOLOGY & IMAGING'}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                        {printData.hospital?.address} • Phone: {printData.hospital?.contactPhone}
                      </span>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <span className="rad-badge" style={{ background: printData.report?.isReleased ? '#dcfce7' : '#fef3c7', color: printData.report?.isReleased ? '#166534' : '#b45309', fontWeight: 800, fontSize: '0.75rem', padding: '0.3rem 0.6rem' }}>
                        {printData.report?.watermark}
                      </span>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.25rem' }}>
                        Document Version: v{printData.report?.version || 1}
                      </div>
                    </div>
                  </div>

                  {/* Patient & Exam Metadata Table */}
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '0.85rem', marginBottom: '1.25rem', display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', fontSize: '0.825rem' }}>
                    <div>
                      <div>Patient Name: <strong>{printData.patient?.name}</strong></div>
                      <div>MRN / Patient ID: <strong>{printData.patient?.patientId}</strong></div>
                      <div>Gender: {printData.patient?.gender}</div>
                    </div>
                    <div>
                      <div>Examination: <strong>{printData.report?.examinationName}</strong></div>
                      <div>Modality: <strong>{printData.report?.modality}</strong></div>
                      <div>Accession #: {printData.report?.accessionNumber}</div>
                      <div>Study Date: {formatDate(printData.report?.examinationDate)}</div>
                      <div>Referring Doctor: {printData.referringDoctor?.name}</div>
                    </div>
                  </div>

                  {/* Clinical Indication */}
                  <div style={{ marginBottom: '1rem' }}>
                    <strong style={{ fontSize: '0.85rem', color: '#0f172a', textTransform: 'uppercase', display: 'block', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.2rem', marginBottom: '0.35rem' }}>
                      Clinical Indication
                    </strong>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#1e293b' }}>
                      {printData.report?.clinicalIndication || 'Routine Diagnostic Evaluation'}
                    </p>
                  </div>

                  {/* Technique */}
                  <div style={{ marginBottom: '1rem' }}>
                    <strong style={{ fontSize: '0.85rem', color: '#0f172a', textTransform: 'uppercase', display: 'block', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.2rem', marginBottom: '0.35rem' }}>
                      Technique
                    </strong>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#1e293b' }}>
                      {printData.report?.technique || 'Standard imaging protocol utilized.'}
                    </p>
                  </div>

                  {/* Comparison */}
                  <div style={{ marginBottom: '1.25rem' }}>
                    <strong style={{ fontSize: '0.85rem', color: '#0f172a', textTransform: 'uppercase', display: 'block', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.2rem', marginBottom: '0.35rem' }}>
                      Comparison
                    </strong>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#1e293b' }}>
                      {printData.report?.comparison || 'None available.'}
                    </p>
                  </div>

                  {/* Findings */}
                  <div style={{ marginBottom: '1.25rem' }}>
                    <strong style={{ fontSize: '0.9rem', color: '#0891b2', textTransform: 'uppercase', display: 'block', borderBottom: '2px solid #0891b2', paddingBottom: '0.2rem', marginBottom: '0.45rem' }}>
                      Diagnostic Findings
                    </strong>
                    <p style={{ margin: 0, fontSize: '0.875rem', color: '#0f172a', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                      {printData.report?.findings || 'No findings recorded.'}
                    </p>
                  </div>

                  {/* Impression */}
                  <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '6px', padding: '0.85rem 1rem', marginBottom: '1.25rem' }}>
                    <strong style={{ fontSize: '0.9rem', color: '#0f766e', textTransform: 'uppercase', display: 'block', marginBottom: '0.35rem' }}>
                      Impression / Conclusion
                    </strong>
                    <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                      {printData.report?.impression || 'No acute findings.'}
                    </p>
                  </div>

                  {/* Recommendations */}
                  {printData.report?.recommendations && (
                    <div style={{ marginBottom: '1.5rem' }}>
                      <strong style={{ fontSize: '0.85rem', color: '#0f172a', textTransform: 'uppercase', display: 'block', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.2rem', marginBottom: '0.35rem' }}>
                        Recommendations
                      </strong>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: '#1e293b' }}>
                        {printData.report?.recommendations}
                      </p>
                    </div>
                  )}

                  {/* Electronic Signatures Footer */}
                  <div style={{ marginTop: '2.5rem', paddingTop: '1.25rem', borderTop: '1px solid #cbd5e1', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: '0.8rem' }}>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Reporting Radiologist:</span>
                      <strong>{printData.report?.reportingRadiologist}</strong>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Electronic Entry Completed</div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Verified & Electronically Signed By:</span>
                      <strong style={{ color: '#0891b2' }}>{printData.report?.verifiedBy || 'Pending Attending Sign-off'}</strong>
                      {printData.report?.verifiedAt && (
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          Signed: {formatDateTime(printData.report?.verifiedAt)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          ATTACHMENTS MODAL (IMAGE / DOCUMENT UPLOADS)
          ───────────────────────────────────────────────────────────── */}
      {attachmentModalReport && (
        <div className="lab-modal-overlay" onClick={() => setAttachmentModalReport(null)}>
          <div className="lab-modal" style={{ maxWidth: '540px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '1rem 1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  Report Attachments
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {attachmentModalReport.reportId || attachmentModalReport.requestId} • {attachmentModalReport.patientName}
                </span>
              </div>
              <button className="lab-btn-icon" onClick={() => setAttachmentModalReport(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="lab-modal-body" style={{ padding: '1.25rem' }}>
              {/* Existing attachments */}
              <div style={{ marginBottom: '1.25rem' }}>
                <strong style={{ fontSize: '0.825rem', color: '#0f172a', display: 'block', marginBottom: '0.5rem' }}>
                  Uploaded Documents ({attachmentModalReport.attachments?.length || 0})
                </strong>

                {!attachmentModalReport.attachments || attachmentModalReport.attachments.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic' }}>
                    No documents or images attached to this report.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {attachmentModalReport.attachments.map((att, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '0.6rem 0.85rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                        <div>
                          <strong style={{ fontSize: '0.825rem', color: '#0f172a', display: 'block' }}>{att.name}</strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{att.fileType} • {formatDate(att.uploadedAt)}</span>
                        </div>
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="lab-btn lab-btn-sm lab-btn-secondary"
                          style={{ padding: '0.2rem 0.5rem' }}
                        >
                          <Eye size={12} style={{ marginRight: '0.2rem' }} /> View
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upload New Attachment */}
              <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '8px', padding: '1.25rem', textAlign: 'center' }}>
                <UploadCloud size={28} style={{ margin: '0 auto 0.5rem', color: '#0891b2' }} />
                <p style={{ margin: '0 0 0.5rem', fontSize: '0.825rem', fontWeight: 600 }}>
                  Upload Document or Key Diagnostic Image
                </p>
                <label className="lab-btn lab-btn-primary lab-btn-sm" style={{ cursor: 'pointer', background: '#0891b2', borderColor: '#0891b2' }}>
                  <span>{uploadingAttachment ? 'Uploading...' : 'Choose File to Attach'}</span>
                  <input
                    type="file"
                    style={{ display: 'none' }}
                    onChange={handleUploadAttachment}
                    disabled={uploadingAttachment}
                  />
                </label>
              </div>
            </div>

            <div className="lab-modal-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="lab-btn lab-btn-secondary"
                onClick={() => setAttachmentModalReport(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
