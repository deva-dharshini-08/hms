/**
 * Laboratory Requests Directory & Clinical Workflow Tab
 * 
 * Production-ready lab orders workspace supporting the complete laboratory request lifecycle:
 * Doctor Test Request ➔ Review & Accession ➔ Sample Collection ➔ Lab Receipt ➔
 * Technician Assignment ➔ Processing ➔ Result Entry ➔ Verification ➔ Report Release.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ClipboardList,
  Search,
  RefreshCw,
  Eye,
  CheckCircle2,
  FlaskConical,
  Activity,
  FileText,
  FileCheck,
  AlertTriangle,
  X,
  Barcode,
  Plus,
  Calendar,
  User,
  Users,
  CheckCircle,
  Clock,
  ArrowRight,
  Package,
  Layers,
  ChevronRight,
  Filter,
  DollarSign,
  AlertCircle,
  XCircle,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './LabRequestsTab.css';

export default function LabRequestsTab({ user, onNavigateTab }) {
  // Main Data States
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pendingReview: 0,
    awaitingCollection: 0,
    sampleCollected: 0,
    inProcessing: 0,
    resultsPending: 0,
    verificationPending: 0,
    reportsReady: 0,
    cancelledRejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Reference Catalogs & Directory Data
  const [testCatalog, setTestCatalog] = useState([]);
  const [doctorsList, setDoctorsList] = useState([]);
  const [techniciansList, setTechniciansList] = useState([]);

  // Filters & Search State
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'pending_review' | 'awaiting_collection' | 'sample_collected' | 'processing' | 'results_pending' | 'verification_pending' | 'reports_ready' | 'cancelled_rejected'
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [technicianFilter, setTechnicianFilter] = useState('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState('ALL'); // 'ALL' | 'TODAY' | 'YESTERDAY' | 'WEEK' | 'MONTH'
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Selected Request for Clinical Inspection Drawer
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // Modals State
  const [newOrderModalOpen, setNewOrderModalOpen] = useState(false);
  const [assignModal, setAssignModal] = useState({ open: false, order: null, technicianId: '', notes: '' });
  const [cancelModal, setCancelModal] = useState({ open: false, order: null, reason: '' });
  const [receiptModal, setReceiptModal] = useState({ open: false, order: null, condition: 'Acceptable', notes: '' });
  const [actionLoading, setActionLoading] = useState(false);

  // ── New Lab Request Form State ──
  const [newOrderPatientSearch, setNewOrderPatientSearch] = useState('');
  const [patientSearchResults, setPatientSearchResults] = useState([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('General OPD');
  const [orderPriority, setOrderPriority] = useState('Routine');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [selectedTestIds, setSelectedTestIds] = useState([]);
  const [testSearchQuery, setTestSearchQuery] = useState('');
  const [submittingNewOrder, setSubmittingNewOrder] = useState(false);

  // Authorized to create new test request
  const userRole = String(user?.roleName || user?.role || '').toLowerCase();
  const isAuthorizedToOrder = useMemo(() => {
    return (
      userRole === 'doctor' ||
      userRole === 'hospital_admin' ||
      userRole === 'super_admin' ||
      userRole === 'lab_technician' ||
      userRole === 'nurse'
    );
  }, [userRole]);

  // Sync debounced search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Load auxiliary reference directories on initial mount
  useEffect(() => {
    Promise.all([
      labService.getTests({ limit: 100 }).catch(() => ({ data: [] })),
      labService.getDoctors().catch(() => ({ data: [] })),
      labService.getTechnicians().catch(() => ({ data: [] })),
    ]).then(([testsRes, docsRes, techsRes]) => {
      if (testsRes?.data) setTestCatalog(testsRes.data);
      if (docsRes?.data) setDoctorsList(docsRes.data);
      if (techsRes?.data) setTechniciansList(techsRes.data);
    });
  }, []);

  // Fetch Laboratory Requests with server filters
  const fetchRequests = useCallback(() => {
    setLoading(true);

    // Compute Date Range boundaries
    let startDate = undefined;
    let endDate = undefined;
    const now = new Date();
    if (dateRangeFilter === 'TODAY') {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    } else if (dateRangeFilter === 'YESTERDAY') {
      const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      startDate = y.toISOString();
      const endY = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      endDate = endY.toISOString();
    } else if (dateRangeFilter === 'WEEK') {
      const w = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      startDate = w.toISOString();
    } else if (dateRangeFilter === 'MONTH') {
      const m = new Date(now.getFullYear(), now.getMonth(), 1);
      startDate = m.toISOString();
    }

    labService
      .getRequests({
        status: activeTab !== 'ALL' ? activeTab : undefined,
        priority: priorityFilter !== 'ALL' ? priorityFilter : undefined,
        department: departmentFilter !== 'ALL' ? departmentFilter : undefined,
        technicianId: technicianFilter !== 'ALL' ? technicianFilter : undefined,
        search: debouncedSearch || undefined,
        startDate,
        endDate,
        limit: 100,
      })
      .then((res) => {
        setRequests(res.data || []);
        if (res.summary) {
          setSummary(res.summary);
        }
      })
      .catch((err) => {
        console.error('Failed to load lab requests:', err);
        setFeedback({
          type: 'error',
          message: 'Unable to load laboratory investigation requests from server.',
        });
      })
      .finally(() => {
        setLoading(false);
      });
  }, [activeTab, priorityFilter, departmentFilter, technicianFilter, debouncedSearch, dateRangeFilter]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  // Flash auto-dismissing feedback messages
  const triggerFeedback = (type, message) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  // Inspect specific request with live audit dossier
  const handleInspectRequest = async (order) => {
    setSelectedRequest(order);
    setDrawerLoading(true);
    try {
      const res = await labService.getRequestById(order._id || order.id);
      if (res?.data) {
        setSelectedRequest(res.data);
      }
    } catch (err) {
      console.warn('Failed to fetch detailed audit trail for request:', err);
    } finally {
      setDrawerLoading(false);
    }
  };

  // ── Patient Search Autocomplete for New Order Modal ──
  useEffect(() => {
    if (!newOrderPatientSearch.trim() || newOrderPatientSearch.length < 2) {
      setPatientSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearchingPatients(true);
      labService
        .getPatients({ search: newOrderPatientSearch.trim() })
        .then((res) => {
          setPatientSearchResults(res.data || []);
        })
        .catch(() => {
          setPatientSearchResults([]);
        })
        .finally(() => {
          setSearchingPatients(false);
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [newOrderPatientSearch]);

  // Calculate pricing in New Order Modal
  const selectedTestsData = useMemo(() => {
    return testCatalog.filter((t) => selectedTestIds.includes(t._id));
  }, [testCatalog, selectedTestIds]);

  const totalOrderAmount = useMemo(() => {
    return selectedTestsData.reduce((sum, t) => sum + (t.price || 0), 0);
  }, [selectedTestsData]);

  // ── Submit New Lab Request ──
  const handleCreateOrderSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPatient) {
      alert('Please select a valid registered patient.');
      return;
    }
    if (selectedTestIds.length === 0) {
      alert('Please select at least one diagnostic test from the catalog.');
      return;
    }

    setSubmittingNewOrder(true);
    try {
      const payload = {
        patientId: selectedPatient._id,
        doctorId: selectedDoctorId || undefined,
        department: selectedDepartment,
        priority: orderPriority,
        clinicalNotes: clinicalNotes.trim(),
        testIds: selectedTestIds,
      };

      const res = await labService.createRequest(payload);
      triggerFeedback('success', res.message || 'Laboratory test request created successfully with central billing invoice.');
      
      // Reset form
      setNewOrderModalOpen(false);
      setSelectedPatient(null);
      setNewOrderPatientSearch('');
      setSelectedTestIds([]);
      setClinicalNotes('');
      setOrderPriority('Routine');
      fetchRequests();
    } catch (err) {
      console.error('Failed to create lab request:', err);
      alert(err.response?.data?.message || err.message || 'Failed to create laboratory test order.');
    } finally {
      setSubmittingNewOrder(false);
    }
  };

  // ── Status Transition Action ──
  const handleStatusTransition = async (reqId, newStatus, reason = '') => {
    setActionLoading(true);
    try {
      const res = await labService.updateRequestStatus(reqId, { status: newStatus, reason });
      triggerFeedback('success', res.message || `Request status updated to ${newStatus}.`);
      if (selectedRequest && selectedRequest._id === reqId) {
        setSelectedRequest(res.data);
      }
      fetchRequests();
    } catch (err) {
      console.error('Status transition error:', err);
      alert(err.response?.data?.message || 'Failed to update request status.');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Technician Assignment ──
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModal.order || !assignModal.technicianId) return;
    setActionLoading(true);
    try {
      await labService.assignTechnician(assignModal.order._id || assignModal.order.requestId, {
        technicianId: assignModal.technicianId,
        notes: assignModal.notes,
      });
      triggerFeedback('success', `Technician assigned to order ${assignModal.order.requestId}.`);
      setAssignModal({ open: false, order: null, technicianId: '', notes: '' });
      fetchRequests();
      if (selectedRequest && selectedRequest._id === assignModal.order._id) {
        handleInspectRequest(selectedRequest);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign technician.');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Cancel Order Action ──
  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!cancelModal.order) return;
    setActionLoading(true);
    try {
      await labService.cancelRequest(cancelModal.order._id || cancelModal.order.requestId, {
        reason: cancelModal.reason || 'Cancelled by staff',
      });
      triggerFeedback('success', `Investigation order ${cancelModal.order.requestId} cancelled.`);
      setCancelModal({ open: false, order: null, reason: '' });
      if (selectedRequest && selectedRequest._id === cancelModal.order._id) {
        setSelectedRequest(null);
      }
      fetchRequests();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel request.');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Confirm Sample Receipt Action ──
  const handleReceiptSubmit = async (e) => {
    e.preventDefault();
    if (!receiptModal.order) return;
    setActionLoading(true);
    try {
      await labService.confirmSampleReceipt(receiptModal.order._id || receiptModal.order.sampleId, {
        condition: receiptModal.condition,
        notes: receiptModal.notes,
      });
      triggerFeedback('success', `Specimen receipt confirmed in laboratory.`);
      setReceiptModal({ open: false, order: null, condition: 'Acceptable', notes: '' });
      fetchRequests();
      if (selectedRequest && selectedRequest._id === receiptModal.order._id) {
        handleInspectRequest(selectedRequest);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to log specimen receipt.');
    } finally {
      setActionLoading(false);
    }
  };

  // Client pagination
  const totalPages = Math.ceil(requests.length / pageSize) || 1;
  const paginatedRequests = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return requests.slice(start, start + pageSize);
  }, [requests, currentPage, pageSize]);

  return (
    <div className="lab-requests-page">
      {/* ── Breadcrumb Navigation ── */}
      <div className="lab-breadcrumb">
        <span>Laboratory Diagnostics</span>
        <ChevronRight size={13} />
        <span className="lab-breadcrumb-item--active">Lab Requests</span>
      </div>

      {/* ── Page Header ── */}
      <div className="lab-requests-header">
        <div>
          <h1 className="lab-requests-title">Lab Requests</h1>
          <p className="lab-requests-subtitle">
            Manage doctor-ordered laboratory tests, sample collection, processing and report status.
          </p>
        </div>

        <div className="lab-requests-actions">
          {isAuthorizedToOrder && (
            <button
              type="button"
              className="lab-hero-btn lab-hero-btn--white"
              style={{ background: '#0891b2', color: '#ffffff' }}
              onClick={() => {
                // Initialize default doctor
                if (userRole === 'doctor') setSelectedDoctorId(user._id || user.id);
                setNewOrderModalOpen(true);
              }}
            >
              <Plus size={16} />
              <span>New Lab Request</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            marginBottom: '1.25rem',
            background: feedback.type === 'success' ? '#dcfce7' : '#fee2e2',
            border: feedback.type === 'success' ? '1px solid #86efac' : '1px solid #fca5a5',
            color: feedback.type === 'success' ? '#166534' : '#991b1b',
            fontSize: '0.85rem',
            fontWeight: 500,
          }}
        >
          {feedback.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
          <span style={{ flex: 1 }}>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit' }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION A: SUMMARY CARDS (6 REAL DATABASE COUNTERS)
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-req-summary-grid">
        {/* 1. Total Lab Requests */}
        <div
          className={`lab-req-card ${activeTab === 'ALL' ? 'lab-req-card--active' : ''}`}
          onClick={() => {
            setActiveTab('ALL');
            setCurrentPage(1);
          }}
        >
          <div className="lab-req-card__header">
            <span className="lab-req-card__label">Total Requests</span>
            <div className="lab-req-card__icon lab-req-card__icon--cyan">
              <ClipboardList size={18} />
            </div>
          </div>
          <div className="lab-req-card__val">{summary.total}</div>
          <div className="lab-req-card__subtext">
            <span>All investigations</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 2. Pending Review */}
        <div
          className={`lab-req-card ${activeTab === 'pending_review' ? 'lab-req-card--active' : ''}`}
          onClick={() => {
            setActiveTab('pending_review');
            setCurrentPage(1);
          }}
        >
          <div className="lab-req-card__header">
            <span className="lab-req-card__label">Pending Review</span>
            <div className="lab-req-card__icon lab-req-card__icon--amber">
              <Clock size={18} />
            </div>
          </div>
          <div className="lab-req-card__val">{summary.pendingReview}</div>
          <div className="lab-req-card__subtext">
            <span>New doctor orders</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 3. Awaiting Sample Collection */}
        <div
          className={`lab-req-card ${activeTab === 'awaiting_collection' ? 'lab-req-card--active' : ''}`}
          onClick={() => {
            setActiveTab('awaiting_collection');
            setCurrentPage(1);
          }}
        >
          <div className="lab-req-card__header">
            <span className="lab-req-card__label">Awaiting Collection</span>
            <div className="lab-req-card__icon lab-req-card__icon--blue">
              <FlaskConical size={18} />
            </div>
          </div>
          <div className="lab-req-card__val">{summary.awaitingCollection}</div>
          <div className="lab-req-card__subtext">
            <span>Phlebotomy queue</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 4. Samples in Processing */}
        <div
          className={`lab-req-card ${activeTab === 'processing' ? 'lab-req-card--active' : ''}`}
          onClick={() => {
            setActiveTab('processing');
            setCurrentPage(1);
          }}
        >
          <div className="lab-req-card__header">
            <span className="lab-req-card__label">In Processing</span>
            <div className="lab-req-card__icon lab-req-card__icon--indigo">
              <Activity size={18} />
            </div>
          </div>
          <div className="lab-req-card__val">{summary.inProcessing}</div>
          <div className="lab-req-card__subtext">
            <span>Active analyzer runs</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 5. Results Pending Verification */}
        <div
          className={`lab-req-card ${activeTab === 'verification_pending' ? 'lab-req-card--active' : ''}`}
          onClick={() => {
            setActiveTab('verification_pending');
            setCurrentPage(1);
          }}
        >
          <div className="lab-req-card__header">
            <span className="lab-req-card__label">Pending Verification</span>
            <div className="lab-req-card__icon lab-req-card__icon--purple">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="lab-req-card__val">{summary.verificationPending}</div>
          <div className="lab-req-card__subtext">
            <span>Pathologist review</span>
            <ArrowRight size={13} />
          </div>
        </div>

        {/* 6. Reports Ready */}
        <div
          className={`lab-req-card ${activeTab === 'reports_ready' ? 'lab-req-card--active' : ''}`}
          onClick={() => {
            setActiveTab('reports_ready');
            setCurrentPage(1);
          }}
        >
          <div className="lab-req-card__header">
            <span className="lab-req-card__label">Reports Ready</span>
            <div className="lab-req-card__icon lab-req-card__icon--green">
              <FileCheck size={18} />
            </div>
          </div>
          <div className="lab-req-card__val">{summary.reportsReady}</div>
          <div className="lab-req-card__subtext">
            <span>Released diagnostics</span>
            <ArrowRight size={13} />
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION B: REQUEST STATUS TABS
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-tabs-scroll">
        <button
          type="button"
          className={`lab-tab-btn ${activeTab === 'ALL' ? 'lab-tab-btn--active' : ''}`}
          onClick={() => {
            setActiveTab('ALL');
            setCurrentPage(1);
          }}
        >
          <span>All Requests</span>
          <span className="lab-tab-count">{summary.total}</span>
        </button>

        <button
          type="button"
          className={`lab-tab-btn ${activeTab === 'pending_review' ? 'lab-tab-btn--active' : ''}`}
          onClick={() => {
            setActiveTab('pending_review');
            setCurrentPage(1);
          }}
        >
          <span>New / Pending Review</span>
          <span className="lab-tab-count">{summary.pendingReview}</span>
        </button>

        <button
          type="button"
          className={`lab-tab-btn ${activeTab === 'awaiting_collection' ? 'lab-tab-btn--active' : ''}`}
          onClick={() => {
            setActiveTab('awaiting_collection');
            setCurrentPage(1);
          }}
        >
          <span>Awaiting Collection</span>
          <span className="lab-tab-count">{summary.awaitingCollection}</span>
        </button>

        <button
          type="button"
          className={`lab-tab-btn ${activeTab === 'sample_collected' ? 'lab-tab-btn--active' : ''}`}
          onClick={() => {
            setActiveTab('sample_collected');
            setCurrentPage(1);
          }}
        >
          <span>Sample Collected</span>
          <span className="lab-tab-count">{summary.sampleCollected}</span>
        </button>

        <button
          type="button"
          className={`lab-tab-btn ${activeTab === 'processing' ? 'lab-tab-btn--active' : ''}`}
          onClick={() => {
            setActiveTab('processing');
            setCurrentPage(1);
          }}
        >
          <span>Processing</span>
          <span className="lab-tab-count">{summary.inProcessing}</span>
        </button>

        <button
          type="button"
          className={`lab-tab-btn ${activeTab === 'results_pending' ? 'lab-tab-btn--active' : ''}`}
          onClick={() => {
            setActiveTab('results_pending');
            setCurrentPage(1);
          }}
        >
          <span>Results Pending</span>
          <span className="lab-tab-count">{summary.resultsPending}</span>
        </button>

        <button
          type="button"
          className={`lab-tab-btn ${activeTab === 'verification_pending' ? 'lab-tab-btn--active' : ''}`}
          onClick={() => {
            setActiveTab('verification_pending');
            setCurrentPage(1);
          }}
        >
          <span>Verification Pending</span>
          <span className="lab-tab-count">{summary.verificationPending}</span>
        </button>

        <button
          type="button"
          className={`lab-tab-btn ${activeTab === 'reports_ready' ? 'lab-tab-btn--active' : ''}`}
          onClick={() => {
            setActiveTab('reports_ready');
            setCurrentPage(1);
          }}
        >
          <span>Report Ready</span>
          <span className="lab-tab-count">{summary.reportsReady}</span>
        </button>

        <button
          type="button"
          className={`lab-tab-btn ${activeTab === 'cancelled_rejected' ? 'lab-tab-btn--active' : ''}`}
          onClick={() => {
            setActiveTab('cancelled_rejected');
            setCurrentPage(1);
          }}
        >
          <span>Cancelled / Rejected</span>
          <span className="lab-tab-count">{summary.cancelledRejected}</span>
        </button>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION C: SEARCH AND FILTERS PANEL
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-filter-panel">
        <div className="lab-filter-top-row">
          <div className="lab-filter-search-box">
            <Search size={15} className="lab-filter-search-icon" />
            <input
              type="text"
              className="lab-filter-search-input"
              placeholder="Search by request ID, patient name or ID, test name/code, doctor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="lab-filter-controls-grid">
            {/* Priority Filter */}
            <select
              className="lab-filter-select-item"
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">All Priorities</option>
              <option value="STAT">STAT (Emergency)</option>
              <option value="Urgent">Urgent</option>
              <option value="Routine">Routine</option>
            </select>

            {/* Department Filter */}
            <select
              className="lab-filter-select-item"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">All Departments</option>
              <option value="General OPD">General OPD</option>
              <option value="Emergency Medicine">Emergency</option>
              <option value="Cardiology">Cardiology</option>
              <option value="Nephrology">Nephrology</option>
              <option value="Gastroenterology">Gastroenterology</option>
              <option value="Pediatrics">Pediatrics</option>
              <option value="Outpatient">Outpatient</option>
            </select>

            {/* Assigned Technician Filter */}
            <select
              className="lab-filter-select-item"
              value={technicianFilter}
              onChange={(e) => {
                setTechnicianFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">All Technicians</option>
              {techniciansList.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.fullName}
                </option>
              ))}
            </select>

            {/* Date Range Filter */}
            <select
              className="lab-filter-select-item"
              value={dateRangeFilter}
              onChange={(e) => {
                setDateRangeFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">All Dates</option>
              <option value="TODAY">Today</option>
              <option value="YESTERDAY">Yesterday</option>
              <option value="WEEK">Last 7 Days</option>
              <option value="MONTH">This Month</option>
            </select>

            {/* Reset Filters */}
            {(searchTerm || priorityFilter !== 'ALL' || departmentFilter !== 'ALL' || technicianFilter !== 'ALL' || dateRangeFilter !== 'ALL' || activeTab !== 'ALL') && (
              <button
                type="button"
                className="lab-btn-sm lab-btn-sm--secondary"
                onClick={() => {
                  setSearchTerm('');
                  setDebouncedSearch('');
                  setActiveTab('ALL');
                  setPriorityFilter('ALL');
                  setDepartmentFilter('ALL');
                  setTechnicianFilter('ALL');
                  setDateRangeFilter('ALL');
                  setCurrentPage(1);
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION D: LAB REQUESTS DATA TABLE
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="lab-table-container">
        <div style={{ overflowX: 'auto', width: '100%' }}>
          <table className="lab-requests-table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Patient Details</th>
                <th>Test / Investigation</th>
                <th>Requesting Doctor</th>
                <th>Priority</th>
                <th>Sample Status</th>
                <th>Assigned Tech</th>
                <th>Verification</th>
                <th>Request Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748b' }}>
                    <div className="lab-spinner" style={{ margin: '0 auto 0.75rem' }} />
                    <span>Loading diagnostic requests from database...</span>
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '3.5rem 1rem', color: '#64748b' }}>
                    <ClipboardList size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>No Lab Requests Found</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem' }}>
                      No investigation orders matched your active filters or search criteria.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedRequests.map((ord) => {
                  const statusKey = (ord.status || 'Pending').toLowerCase().replace(/\s+/g, '-');
                  const priorityKey = (ord.priority || 'Routine').toLowerCase();

                  return (
                    <tr key={ord._id}>
                      {/* Request ID */}
                      <td>
                        <button
                          type="button"
                          onClick={() => handleInspectRequest(ord)}
                          className="lab-code-tag"
                          style={{ cursor: 'pointer', background: '#f0fdfa', borderColor: '#99f6e4' }}
                          title="Click to inspect order"
                        >
                          {ord.requestId || 'LR-PENDING'}
                        </button>
                      </td>

                      {/* Patient Details */}
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>
                          {ord.patient ? `${ord.patient.firstName} ${ord.patient.lastName}` : 'Direct Patient'}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {ord.patient?.patientId ? `${ord.patient.patientId} • ` : ''}
                          {ord.patient?.gender ? `${ord.patient.gender}` : 'N/A'}
                          {ord.patient?.bloodGroup ? ` (${ord.patient.bloodGroup})` : ''}
                        </div>
                      </td>

                      {/* Investigation Details */}
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{ord.testName}</div>
                        <div style={{ fontSize: '0.74rem', color: '#0891b2' }}>
                          {ord.testCode ? `${ord.testCode} • ` : ''}
                          {ord.category}
                        </div>
                      </td>

                      {/* Requesting Doctor */}
                      <td>
                        <div style={{ fontWeight: 500 }}>
                          {ord.doctor ? `Dr. ${ord.doctor.firstName} ${ord.doctor.lastName}` : ord.department}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          {ord.department || 'Outpatient'}
                        </div>
                      </td>

                      {/* Priority */}
                      <td>
                        <span className={`lab-pill lab-pill--${priorityKey}`}>
                          {ord.priority || 'Routine'}
                        </span>
                      </td>

                      {/* Sample Status */}
                      <td>
                        {ord.sampleId ? (
                          <div>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontFamily: 'monospace', fontSize: '0.75rem', color: '#0891b2' }}>
                              <Barcode size={12} />
                              <span>{ord.sampleId}</span>
                            </div>
                            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                              {ord.sampleCollectedAt ? 'Collected' : 'Pending Receipt'}
                            </div>
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Uncollected</span>
                        )}
                      </td>

                      {/* Assigned Technician */}
                      <td>
                        {ord.assignedTechnician ? (
                          <div style={{ fontSize: '0.8rem', fontWeight: 500, color: '#334155' }}>
                            {ord.assignedTechnician.firstName} {ord.assignedTechnician.lastName}
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="lab-btn-sm lab-btn-sm--secondary"
                            style={{ fontSize: '0.7rem', padding: '2px 6px' }}
                            onClick={() => setAssignModal({ open: true, order: ord, technicianId: '', notes: '' })}
                          >
                            + Assign
                          </button>
                        )}
                      </td>

                      {/* Verification Status */}
                      <td>
                        {ord.verifiedAt ? (
                          <span className="lab-pill lab-pill--verified">Verified</span>
                        ) : ord.resultsEnteredAt ? (
                          <span className="lab-pill lab-pill--result-pending">Awaiting Sign-off</span>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Pending Entry</span>
                        )}
                      </td>

                      {/* Overall Status Badge */}
                      <td>
                        <span className={`lab-pill lab-pill--${statusKey}`}>
                          {ord.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="lab-btn-sm lab-btn-sm--secondary"
                            title="Inspect Complete Clinical Order"
                            onClick={() => handleInspectRequest(ord)}
                          >
                            <Eye size={14} />
                          </button>

                          {/* Phlebotomy draw */}
                          {['Pending', 'Accepted', 'Sample Pending', 'Collection Pending'].includes(ord.status) && (
                            <button
                              type="button"
                              className="lab-btn-sm lab-btn-sm--primary"
                              title="Collect Specimen"
                              onClick={() => onNavigateTab('collection', ord)}
                            >
                              <FlaskConical size={14} />
                            </button>
                          )}

                          {/* Lab Receipt */}
                          {ord.status === 'Sample Collected' && (
                            <button
                              type="button"
                              className="lab-btn-sm lab-btn-sm--primary"
                              title="Confirm Lab Receipt"
                              onClick={() => setReceiptModal({ open: true, order: ord, condition: 'Acceptable', notes: '' })}
                            >
                              Receive
                            </button>
                          )}

                          {/* Results Entry */}
                          {['Processing', 'Received', 'Result Pending'].includes(ord.status) && (
                            <button
                              type="button"
                              className="lab-btn-sm lab-btn-sm--secondary"
                              title="Enter Test Results"
                              onClick={() => onNavigateTab('results', ord)}
                            >
                              Results
                            </button>
                          )}

                          {/* View verified report */}
                          {['Verified', 'Completed'].includes(ord.status) && (
                            <button
                              type="button"
                              className="lab-btn-sm lab-btn-sm--secondary"
                              title="Open Diagnostic Report"
                              onClick={() => onNavigateTab('reports', ord)}
                            >
                              Report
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

        {/* Pagination Strip */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1.25rem', borderTop: '1px solid #e2e8f0', fontSize: '0.82rem', color: '#64748b' }}>
          <div>
            Showing {Math.min((currentPage - 1) * pageSize + 1, requests.length)} to {Math.min(currentPage * pageSize, requests.length)} of {requests.length} requests
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            <button
              type="button"
              className="lab-btn-sm lab-btn-sm--secondary"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
            >
              Previous
            </button>
            <span style={{ fontWeight: 600, padding: '0 0.5rem' }}>
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              className="lab-btn-sm lab-btn-sm--secondary"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION E: NEW LAB REQUEST MODAL (SECTION 4 WORKFLOW)
          ═════════════════════════════════════════════════════════════════════ */}
      {newOrderModalOpen && (
        <div className="lab-modal-overlay" onClick={() => setNewOrderModalOpen(false)}>
          <div className="lab-modal-box" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleCreateOrderSubmit}>
              <div className="lab-modal-header">
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                    CLINICAL INVESTIGATION ORDER FORM
                  </div>
                  <h3 className="lab-modal-title">New Laboratory Test Request</h3>
                </div>
                <button type="button" className="lab-modal-close" onClick={() => setNewOrderModalOpen(false)}>
                  <X size={18} />
                </button>
              </div>

              <div className="lab-modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
                {/* 1. Patient Selection */}
                <div className="lab-form-group" style={{ position: 'relative' }}>
                  <label>1. Select Patient *</label>
                  {!selectedPatient ? (
                    <div>
                      <input
                        type="text"
                        placeholder="Search patient by name, patient ID, email, or phone..."
                        value={newOrderPatientSearch}
                        onChange={(e) => setNewOrderPatientSearch(e.target.value)}
                        autoFocus
                      />
                      {searchingPatients && (
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                          Searching hospital patient registry...
                        </div>
                      )}

                      {patientSearchResults.length > 0 && (
                        <div className="lab-autocomplete-list">
                          {patientSearchResults.map((p) => (
                            <div
                              key={p._id}
                              className="lab-autocomplete-item"
                              onClick={() => {
                                setSelectedPatient(p);
                                setNewOrderPatientSearch('');
                                setPatientSearchResults([]);
                              }}
                            >
                              <div style={{ fontWeight: 600, color: '#0f172a' }}>
                                {p.firstName} {p.lastName}
                              </div>
                              <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                                ID: {p.patientId || 'N/A'} • {p.gender || 'N/A'} • {p.phone || p.email}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      style={{
                        background: '#f0fdfa',
                        border: '1px solid #99f6e4',
                        borderRadius: '8px',
                        padding: '0.75rem 1rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, color: '#0f766e', fontSize: '0.92rem' }}>
                          {selectedPatient.firstName} {selectedPatient.lastName}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#115e59', marginTop: '2px' }}>
                          Patient ID: {selectedPatient.patientId || 'HMS-P-GENERAL'} • Gender: {selectedPatient.gender || 'N/A'} • Phone: {selectedPatient.phone || 'N/A'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="lab-btn-sm lab-btn-sm--secondary"
                        onClick={() => setSelectedPatient(null)}
                      >
                        Change
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. Ordering Physician & Department */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
                  <div className="lab-form-group">
                    <label>2. Ordering Doctor *</label>
                    <select
                      required
                      value={selectedDoctorId}
                      onChange={(e) => setSelectedDoctorId(e.target.value)}
                    >
                      <option value="">-- Choose Ordering Physician --</option>
                      {doctorsList.map((d) => (
                        <option key={d._id} value={d._id}>
                          {d.fullName} ({d.specialization || d.department || 'Medicine'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lab-form-group">
                    <label>Department</label>
                    <input
                      type="text"
                      value={selectedDepartment}
                      onChange={(e) => setSelectedDepartment(e.target.value)}
                      placeholder="e.g. General OPD, Cardiology, Emergency"
                    />
                  </div>
                </div>

                {/* 3. Diagnostic Test Selection from Real Catalog */}
                <div className="lab-form-group">
                  <label>3. Select Diagnostic Tests / Panels from Catalog *</label>
                  <input
                    type="text"
                    placeholder="Filter catalog tests by name or code..."
                    value={testSearchQuery}
                    onChange={(e) => setTestSearchQuery(e.target.value)}
                    style={{ marginBottom: '0.5rem' }}
                  />

                  {/* Filtered test catalog pills */}
                  <div
                    style={{
                      maxHeight: '140px',
                      overflowY: 'auto',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '0.5rem',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.4rem',
                      background: '#ffffff',
                    }}
                  >
                    {testCatalog
                      .filter(
                        (t) =>
                          !testSearchQuery ||
                          t.testName.toLowerCase().includes(testSearchQuery.toLowerCase()) ||
                          t.testCode.toLowerCase().includes(testSearchQuery.toLowerCase())
                      )
                      .map((t) => {
                        const isSelected = selectedTestIds.includes(t._id);
                        return (
                          <button
                            key={t._id}
                            type="button"
                            onClick={() => {
                              if (isSelected) {
                                setSelectedTestIds(selectedTestIds.filter((id) => id !== t._id));
                              } else {
                                setSelectedTestIds([...selectedTestIds, t._id]);
                              }
                            }}
                            style={{
                              padding: '0.35rem 0.65rem',
                              borderRadius: '6px',
                              border: isSelected ? '1px solid #0891b2' : '1px solid #cbd5e1',
                              background: isSelected ? '#e0f2fe' : '#ffffff',
                              color: isSelected ? '#0369a1' : '#334155',
                              cursor: 'pointer',
                              fontSize: '0.78rem',
                              fontWeight: 500,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                            }}
                          >
                            <span>{t.testName}</span>
                            <span style={{ fontWeight: 700, color: '#0891b2' }}>${t.price || 0}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Selected Tests Summary Box */}
                {selectedTestsData.length > 0 && (
                  <div style={{ marginBottom: '1rem' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                      Selected Tests ({selectedTestsData.length})
                    </div>
                    <div className="lab-selected-tests-box">
                      {selectedTestsData.map((t) => (
                        <div key={t._id} className="lab-selected-test-row">
                          <div>
                            <span style={{ fontWeight: 600 }}>{t.testName}</span>
                            <span style={{ color: '#64748b', fontSize: '0.75rem', marginLeft: '6px' }}>({t.testCode} • {t.category})</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <span style={{ fontWeight: 700, color: '#0891b2' }}>${t.price || 0}</span>
                            <button
                              type="button"
                              onClick={() => setSelectedTestIds(selectedTestIds.filter((id) => id !== t._id))}
                              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#ef4444' }}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. Priority & Clinical Notes */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.85rem' }}>
                  <div className="lab-form-group">
                    <label>Priority *</label>
                    <select
                      value={orderPriority}
                      onChange={(e) => setOrderPriority(e.target.value)}
                    >
                      <option value="Routine">Routine</option>
                      <option value="Urgent">Urgent</option>
                      <option value="STAT">STAT (Immediate Emergency)</option>
                    </select>
                  </div>

                  <div className="lab-form-group">
                    <label>Clinical Reason / Instructions</label>
                    <textarea
                      rows={2}
                      placeholder="Symptoms, differential diagnosis, fasting protocol..."
                      value={clinicalNotes}
                      onChange={(e) => setClinicalNotes(e.target.value)}
                    />
                  </div>
                </div>

                {/* Billing Summary Note */}
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    padding: '0.75rem 1rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.85rem',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>Central Billing Integration</div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                      An official hospital invoice will be generated automatically for this patient encounter.
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase' }}>Total Amount</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0891b2' }}>${totalOrderAmount}</div>
                  </div>
                </div>
              </div>

              <div className="lab-modal-footer">
                <button
                  type="button"
                  className="lab-btn-sm lab-btn-sm--secondary"
                  onClick={() => setNewOrderModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="lab-btn-sm lab-btn-sm--primary"
                  disabled={submittingNewOrder || !selectedPatient || selectedTestIds.length === 0}
                >
                  {submittingNewOrder ? 'Creating Orders...' : `Confirm & Place Order ($${totalOrderAmount})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
          SECTION F: REQUEST DETAILS DRAWER (SECTION 5 WORKFLOW)
          ═════════════════════════════════════════════════════════════════════ */}
      {selectedRequest && (
        <div className="lab-modal-overlay" onClick={() => setSelectedRequest(null)}>
          <div className="lab-modal-box" style={{ maxWidth: '660px' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                  CLINICAL INVESTIGATION DOSSIER
                </div>
                <h3 className="lab-modal-title">{selectedRequest.requestId || 'Order Details'}</h3>
              </div>
              <button type="button" className="lab-modal-close" onClick={() => setSelectedRequest(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="lab-modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
              {drawerLoading && (
                <div style={{ textAlign: 'center', padding: '1rem', color: '#64748b', fontSize: '0.82rem' }}>
                  Updating clinical audit dossier...
                </div>
              )}

              {/* Patient Profile */}
              <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                  Patient Demographics
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.85rem' }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Full Name: </span>
                    <span style={{ fontWeight: 600 }}>{selectedRequest.patient ? `${selectedRequest.patient.firstName} ${selectedRequest.patient.lastName}` : 'Direct Patient'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Patient ID: </span>
                    <span style={{ fontWeight: 600 }}>{selectedRequest.patient?.patientId || 'N/A'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Gender / DOB: </span>
                    <span>{selectedRequest.patient?.gender || 'N/A'} {selectedRequest.patient?.dateOfBirth ? `(${new Date(selectedRequest.patient.dateOfBirth).toLocaleDateString()})` : ''}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Blood Group: </span>
                    <span style={{ fontWeight: 600, color: '#dc2626' }}>{selectedRequest.patient?.bloodGroup || 'Unknown'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Contact: </span>
                    <span>{selectedRequest.patient?.phone || selectedRequest.patient?.email || 'N/A'}</span>
                  </div>
                </div>
              </div>

              {/* Clinical Order Specs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', fontSize: '0.85rem', marginBottom: '1rem' }}>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Test Name:</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{selectedRequest.testName}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Category:</span>
                  <span style={{ fontWeight: 600, color: '#0891b2' }}>{selectedRequest.category}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Priority:</span>
                  <span className={`lab-pill lab-pill--${(selectedRequest.priority || 'Routine').toLowerCase()}`}>
                    {selectedRequest.priority || 'Routine'}
                  </span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Overall Status:</span>
                  <span className={`lab-pill lab-pill--${(selectedRequest.status || 'Pending').toLowerCase().replace(/\s+/g, '-')}`}>
                    {selectedRequest.status}
                  </span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Ordering Doctor:</span>
                  <span>{selectedRequest.doctor ? `Dr. ${selectedRequest.doctor.firstName} ${selectedRequest.doctor.lastName}` : selectedRequest.department}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Assigned Tech:</span>
                  <span>{selectedRequest.assignedTechnician ? `${selectedRequest.assignedTechnician.firstName} ${selectedRequest.assignedTechnician.lastName}` : 'Unassigned'}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Order Date:</span>
                  <span>{new Date(selectedRequest.createdAt).toLocaleString()}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Billing Status:</span>
                  <span className={`lab-pill lab-pill--${selectedRequest.billingStatus === 'Paid' ? 'paid' : 'unpaid'}`}>
                    {selectedRequest.billingStatus || 'Pending'} {selectedRequest.price ? `($${selectedRequest.price})` : ''}
                  </span>
                </div>
              </div>

              {selectedRequest.clinicalNotes && (
                <div style={{ marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                    Physician Clinical Notes
                  </div>
                  <div style={{ background: '#f1f5f9', padding: '0.65rem 0.85rem', borderRadius: '6px', fontSize: '0.82rem', whiteSpace: 'pre-wrap' }}>
                    {selectedRequest.clinicalNotes}
                  </div>
                </div>
              )}

              {/* Specimen Specifications */}
              <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                  Specimen Specifications
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.85rem' }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Sample ID: </span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{selectedRequest.sampleId || 'Not Drawn'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Specimen Type: </span>
                    <span>{selectedRequest.sampleType || 'Whole Blood'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Container: </span>
                    <span>{selectedRequest.sampleContainer || 'Standard Vacutainer'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Condition: </span>
                    <span>{selectedRequest.sampleCondition || 'Acceptable'}</span>
                  </div>
                </div>
              </div>

              {/* Billing Information */}
              {selectedRequest.bill && (
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '0.85rem 1rem', borderRadius: '8px', marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                    Hospital Invoice & Billing Details
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.85rem' }}>
                    <div>
                      <span style={{ color: '#166534' }}>Invoice Number: </span>
                      <span style={{ fontWeight: 600 }}>{selectedRequest.bill.invoiceNumber}</span>
                    </div>
                    <div>
                      <span style={{ color: '#166534' }}>Payment Status: </span>
                      <span style={{ fontWeight: 700 }}>{selectedRequest.bill.paymentStatus || 'Unpaid'}</span>
                    </div>
                    <div>
                      <span style={{ color: '#166534' }}>Net Amount: </span>
                      <span style={{ fontWeight: 700 }}>${selectedRequest.bill.netAmount || selectedRequest.price || 0}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Workflow Audit Timeline */}
              {selectedRequest.timeline && selectedRequest.timeline.length > 0 && (
                <div style={{ marginTop: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.75rem' }}>
                    Audit & Event Timeline
                  </div>
                  <div className="lab-timeline">
                    {selectedRequest.timeline.map((event) => (
                      <div key={event._id} className="lab-timeline-item">
                        <div className="lab-timeline-dot" />
                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0f172a' }}>
                          {event.action}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {new Date(event.createdAt).toLocaleString()} by {event.user ? `${event.user.firstName} ${event.user.lastName}` : event.userEmail || 'System'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lab-modal-footer">
              <button
                type="button"
                className="lab-btn-sm lab-btn-sm--secondary"
                onClick={() => setSelectedRequest(null)}
              >
                Close
              </button>

              {/* Status Action Buttons */}
              {selectedRequest.status === 'Pending' && (
                <button
                  type="button"
                  className="lab-btn-sm lab-btn-sm--secondary"
                  onClick={() => handleStatusTransition(selectedRequest._id, 'Accepted')}
                  disabled={actionLoading}
                >
                  Accept Order
                </button>
              )}

              {!['Completed', 'Verified', 'Cancelled'].includes(selectedRequest.status) && (
                <button
                  type="button"
                  className="lab-btn-sm lab-btn-sm--secondary"
                  onClick={() => setAssignModal({ open: true, order: selectedRequest, technicianId: '', notes: '' })}
                >
                  Assign Tech
                </button>
              )}

              {['Pending', 'Accepted', 'Sample Pending', 'Collection Pending'].includes(selectedRequest.status) && (
                <button
                  type="button"
                  className="lab-btn-sm lab-btn-sm--primary"
                  onClick={() => {
                    const req = selectedRequest;
                    setSelectedRequest(null);
                    onNavigateTab('collection', req);
                  }}
                >
                  <FlaskConical size={14} />
                  <span>Collect Specimen</span>
                </button>
              )}

              {selectedRequest.status === 'Sample Collected' && (
                <button
                  type="button"
                  className="lab-btn-sm lab-btn-sm--primary"
                  onClick={() => setReceiptModal({ open: true, order: selectedRequest, condition: 'Acceptable', notes: '' })}
                >
                  Confirm Lab Receipt
                </button>
              )}

              {['Processing', 'Received', 'Result Pending'].includes(selectedRequest.status) && (
                <button
                  type="button"
                  className="lab-btn-sm lab-btn-sm--primary"
                  onClick={() => {
                    const req = selectedRequest;
                    setSelectedRequest(null);
                    onNavigateTab('results', req);
                  }}
                >
                  <FileText size={14} />
                  <span>Enter Results</span>
                </button>
              )}

              {['Verified', 'Completed'].includes(selectedRequest.status) && (
                <button
                  type="button"
                  className="lab-btn-sm lab-btn-sm--primary"
                  onClick={() => {
                    const req = selectedRequest;
                    setSelectedRequest(null);
                    onNavigateTab('reports', req);
                  }}
                >
                  <FileCheck size={14} />
                  <span>View Report</span>
                </button>
              )}

              {!['Completed', 'Verified', 'Cancelled'].includes(selectedRequest.status) && (
                <button
                  type="button"
                  className="lab-btn-sm lab-btn-sm--danger"
                  onClick={() => setCancelModal({ open: true, order: selectedRequest, reason: '' })}
                >
                  Cancel Order
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
          MODAL 1: ASSIGN TECHNICIAN
          ═════════════════════════════════════════════════════════════════════ */}
      {assignModal.open && (
        <div className="lab-modal-overlay" onClick={() => setAssignModal({ open: false, order: null, technicianId: '', notes: '' })}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleAssignSubmit}>
              <div className="lab-modal-header">
                <h3 className="lab-modal-title">Assign Technician</h3>
                <button type="button" className="lab-modal-close" onClick={() => setAssignModal({ open: false, order: null, technicianId: '', notes: '' })}>
                  <X size={18} />
                </button>
              </div>

              <div className="lab-modal-body">
                <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#475569' }}>
                  Assigning test order <strong>{assignModal.order?.requestId}</strong> ({assignModal.order?.testName}) to a laboratory technician.
                </p>

                <div className="lab-form-group">
                  <label>Select Technician *</label>
                  <select
                    required
                    value={assignModal.technicianId}
                    onChange={(e) => setAssignModal((prev) => ({ ...prev, technicianId: e.target.value }))}
                  >
                    <option value="">-- Choose active lab technician --</option>
                    {techniciansList.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.fullName} ({t.workloadStatus || 'Normal'} workload • {t.activeOrders || 0} active orders)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lab-form-group">
                  <label>Internal Technical Instructions (Optional)</label>
                  <textarea
                    rows={3}
                    placeholder="Provide specific analyzer calibration or priority handling instructions..."
                    value={assignModal.notes}
                    onChange={(e) => setAssignModal((prev) => ({ ...prev, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => setAssignModal({ open: false, order: null, technicianId: '', notes: '' })}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn-sm lab-btn-sm--primary" disabled={actionLoading || !assignModal.technicianId}>
                  {actionLoading ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
          MODAL 2: CONFIRM SPECIMEN RECEIPT
          ═════════════════════════════════════════════════════════════════════ */}
      {receiptModal.open && (
        <div className="lab-modal-overlay" onClick={() => setReceiptModal({ open: false, order: null, condition: 'Acceptable', notes: '' })}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleReceiptSubmit}>
              <div className="lab-modal-header">
                <h3 className="lab-modal-title">Confirm Specimen Lab Receipt</h3>
                <button type="button" className="lab-modal-close" onClick={() => setReceiptModal({ open: false, order: null, condition: 'Acceptable', notes: '' })}>
                  <X size={18} />
                </button>
              </div>

              <div className="lab-modal-body">
                <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#475569' }}>
                  Logging arrival for specimen <strong>{receiptModal.order?.sampleId || receiptModal.order?.requestId}</strong> ({receiptModal.order?.testName}).
                </p>

                <div className="lab-form-group">
                  <label>Specimen Integrity / Condition *</label>
                  <select
                    value={receiptModal.condition}
                    onChange={(e) => setReceiptModal((prev) => ({ ...prev, condition: e.target.value }))}
                  >
                    <option value="Acceptable">Acceptable (Intact, Adequate Volume)</option>
                    <option value="Adequate">Adequate</option>
                    <option value="Slightly Lipemic">Slightly Lipemic (Acceptable)</option>
                    <option value="Slightly Icteric">Slightly Icteric (Acceptable)</option>
                  </select>
                </div>

                <div className="lab-form-group">
                  <label>Accessioning & Receipt Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Temperature verified, centrifuge protocol recorded..."
                    value={receiptModal.notes}
                    onChange={(e) => setReceiptModal((prev) => ({ ...prev, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => setReceiptModal({ open: false, order: null, condition: 'Acceptable', notes: '' })}>
                  Cancel
                </button>
                <button type="submit" className="lab-btn-sm lab-btn-sm--primary" disabled={actionLoading}>
                  {actionLoading ? 'Logging Receipt...' : 'Log Specimen as Received'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
          MODAL 3: CANCEL LAB INVESTIGATION REQUEST
          ═════════════════════════════════════════════════════════════════════ */}
      {cancelModal.open && (
        <div className="lab-modal-overlay" onClick={() => setCancelModal({ open: false, order: null, reason: '' })}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleCancelSubmit}>
              <div className="lab-modal-header" style={{ borderBottomColor: '#fca5a5' }}>
                <h3 className="lab-modal-title" style={{ color: '#dc2626' }}>Cancel Investigation Order</h3>
                <button type="button" className="lab-modal-close" onClick={() => setCancelModal({ open: false, order: null, reason: '' })}>
                  <X size={18} />
                </button>
              </div>

              <div className="lab-modal-body">
                <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#475569' }}>
                  Are you sure you want to cancel test order <strong>{cancelModal.order?.requestId}</strong> ({cancelModal.order?.testName})?
                </p>

                <div className="lab-form-group">
                  <label>Reason for Cancellation *</label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Clinical justification: duplicate order, physician retracted order, patient discharged..."
                    value={cancelModal.reason}
                    onChange={(e) => setCancelModal((prev) => ({ ...prev, reason: e.target.value }))}
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button type="button" className="lab-btn-sm lab-btn-sm--secondary" onClick={() => setCancelModal({ open: false, order: null, reason: '' })}>
                  Dismiss
                </button>
                <button type="submit" className="lab-btn-sm lab-btn-sm--danger" disabled={actionLoading || !cancelModal.reason.trim()}>
                  {actionLoading ? 'Cancelling...' : 'Confirm Order Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
