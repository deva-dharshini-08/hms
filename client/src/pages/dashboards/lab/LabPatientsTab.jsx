/**
 * Laboratory Diagnostics — Patients Directory & Clinical Ledger
 * 
 * Features:
 * - 7 Live Database KPI Summary Cards with click-to-filter
 * - Multi-criteria search (Patient ID, Name, Phone, Email, Request ID, Sample ID)
 * - Server-side pagination, sorting, and loading/empty/error states
 * - Register Patient modal with duplicate phone/email collision detection
 * - Edit Patient modal for updating demographics and emergency contacts
 * - Comprehensive Slide-Over Dossier (8 Clinical Tabs):
 *   1. Overview & Demographics
 *   2. Laboratory Investigation History
 *   3. Cumulative Parameterized Lab Results
 *   4. Verified Diagnostic Reports & PDF Download
 *   5. Medical History & Prescriptions (EMR)
 *   6. Clinical Consultations & Appointments
 *   7. Lab Billing & Payments Ledger
 *   8. Chronological Patient Activity Timeline
 *   9. Patient Notifications & Alerts
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  RefreshCw,
  Eye,
  Plus,
  Edit2,
  X,
  Droplet,
  FileCheck,
  FlaskConical,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Phone,
  Calendar,
  Activity,
  FileText,
  DollarSign,
  Stethoscope,
  Pill,
  Download,
  Barcode,
  ExternalLink,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './LabPatientsTab.css';

function calculateAge(dob) {
  if (!dob) return 'N/A';
  try {
    const birthDate = new Date(dob);
    if (isNaN(birthDate.getTime())) return 'N/A';
    const birthYear = birthDate.getFullYear();
    const currentYear = 2026;
    const diff = currentYear - birthYear;
    return diff > 0 ? `${diff} Yrs` : 'N/A';
  } catch {
    return 'N/A';
  }
}

export default function LabPatientsTab({ onNavigateTab }) {
  // Main state
  const [patients, setPatients] = useState([]);
  const [kpis, setKpis] = useState({
    totalPatients: 0,
    patientsWithRequests: 0,
    awaitingSampleCollection: 0,
    samplesInProcessing: 0,
    awaitingResults: 0,
    verifiedReports: 0,
    pendingPayments: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Search & Filter state
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [kpiFilter, setKpiFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [requestFilter, setRequestFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, pages: 1 });

  // Slide-over dossier state
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [patientDossier, setPatientDossier] = useState(null);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('overview'); // overview, labHistory, results, reports, medical, appointments, billing, timeline, notifications

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [patientToEdit, setPatientToEdit] = useState(null);
  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Registration Form State
  const [regForm, setRegForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    gender: 'male',
    dateOfBirth: '',
    email: '',
    bloodGroup: 'Unknown',
    street: '',
    city: '',
    state: '',
    postalCode: '',
    emergencyName: '',
    emergencyRelation: '',
    emergencyPhone: '',
    allergies: '',
  });

  // Edit Form State
  const [editForm, setEditForm] = useState({
    phone: '',
    gender: 'male',
    dateOfBirth: '',
    bloodGroup: 'Unknown',
    street: '',
    city: '',
    state: '',
    postalCode: '',
    emergencyName: '',
    emergencyRelation: '',
    emergencyPhone: '',
    allergies: '',
    status: 'active',
  });

  // 1. Fetch Patients Worklist & Live KPIs
  const fetchPatients = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        search: activeSearch || undefined,
        gender: genderFilter !== 'ALL' ? genderFilter : undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        kpiFilter: kpiFilter || undefined,
        paymentStatus: paymentFilter !== 'ALL' ? paymentFilter : undefined,
        requestStatus: requestFilter !== 'ALL' ? requestFilter : undefined,
        sortBy,
        sortOrder,
        page,
        limit: 15,
      };

      const res = await labService.getPatients(params);
      const resData = res.data;

      if (resData && Array.isArray(resData.data)) {
        setPatients(resData.data);
        if (resData.kpis) setKpis(resData.kpis);
        if (resData.pagination) setPagination(resData.pagination);
      } else if (Array.isArray(resData)) {
        setPatients(resData);
      } else {
        setPatients([]);
      }
    } catch (err) {
      console.error('Failed to load lab patients directory:', err);
      setError(err?.response?.data?.message || err.message || 'Error querying patient ledger.');
    } finally {
      setLoading(false);
    }
  }, [activeSearch, genderFilter, statusFilter, kpiFilter, paymentFilter, requestFilter, sortBy, sortOrder, page]);

  useEffect(() => {
    fetchPatients();
  }, [fetchPatients]);

  // 2. Fetch Full Patient Dossier on Selection
  const openPatientDossier = useCallback(async (patientId) => {
    try {
      setSelectedPatientId(patientId);
      setDossierLoading(true);
      setActiveTab('overview');
      const res = await labService.getPatientDetails(patientId);
      setPatientDossier(res.data?.data || null);
    } catch (err) {
      console.error('Failed to load patient dossier:', err);
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || err.message || 'Error loading clinical patient profile.',
      });
    } finally {
      setDossierLoading(false);
    }
  }, []);

  // Search submit
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setActiveSearch(search);
  };

  // Reset filters
  const handleResetFilters = () => {
    setSearch('');
    setActiveSearch('');
    setGenderFilter('ALL');
    setStatusFilter('ALL');
    setKpiFilter('');
    setPaymentFilter('ALL');
    setRequestFilter('ALL');
    setSortBy('date');
    setSortOrder('desc');
    setPage(1);
  };

  // Quick KPI card click
  const handleKpiCardClick = (filterKey) => {
    setPage(1);
    if (kpiFilter === filterKey) {
      setKpiFilter('');
    } else {
      setKpiFilter(filterKey);
    }
  };

  // 3. Register Patient Handler
  const handleRegisterPatient = async (e) => {
    e.preventDefault();
    setDuplicateWarning(null);

    if (!regForm.firstName.trim() || !regForm.lastName.trim() || !regForm.phone.trim() || !regForm.dateOfBirth) {
      setFeedback({ type: 'error', message: 'Please fill in all mandatory patient registration fields.' });
      return;
    }

    try {
      setFormSubmitting(true);
      const payload = {
        firstName: regForm.firstName.trim(),
        lastName: regForm.lastName.trim(),
        phone: regForm.phone.trim(),
        gender: regForm.gender,
        dateOfBirth: regForm.dateOfBirth,
        email: regForm.email.trim() || undefined,
        bloodGroup: regForm.bloodGroup,
        address: {
          street: regForm.street.trim(),
          city: regForm.city.trim(),
          state: regForm.state.trim(),
          postalCode: regForm.postalCode.trim(),
        },
        emergencyContact: {
          name: regForm.emergencyName.trim(),
          relation: regForm.emergencyRelation.trim(),
          phone: regForm.emergencyPhone.trim(),
        },
        allergies: regForm.allergies
          ? regForm.allergies.split(',').map((a) => a.trim()).filter(Boolean)
          : [],
      };

      const res = await labService.createPatient(payload);
      setFeedback({
        type: 'success',
        message: res.data?.message || 'Patient registered successfully in hospital ledger.',
      });
      setShowAddModal(false);
      setRegForm({
        firstName: '',
        lastName: '',
        phone: '',
        gender: 'male',
        dateOfBirth: '',
        email: '',
        bloodGroup: 'Unknown',
        street: '',
        city: '',
        state: '',
        postalCode: '',
        emergencyName: '',
        emergencyRelation: '',
        emergencyPhone: '',
        allergies: '',
      });
      fetchPatients();
    } catch (err) {
      if (err?.response?.status === 409 && err.response.data?.existingPatient) {
        setDuplicateWarning(err.response.data.existingPatient);
      } else {
        setFeedback({
          type: 'error',
          message: err?.response?.data?.message || err.message || 'Failed to register patient.',
        });
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  // 4. Open Edit Modal
  const openEditModal = (patient) => {
    setPatientToEdit(patient);
    setEditForm({
      phone: patient.phone || '',
      gender: patient.gender || 'male',
      dateOfBirth: patient.dateOfBirth ? patient.dateOfBirth.slice(0, 10) : '',
      bloodGroup: patient.bloodGroup || 'Unknown',
      street: patient.address?.street || '',
      city: patient.address?.city || '',
      state: patient.address?.state || '',
      postalCode: patient.address?.postalCode || '',
      emergencyName: patient.emergencyContact?.name || '',
      emergencyRelation: patient.emergencyContact?.relation || '',
      emergencyPhone: patient.emergencyContact?.phone || '',
      allergies: Array.isArray(patient.allergies) ? patient.allergies.join(', ') : '',
      status: patient.status || 'active',
    });
    setShowEditModal(true);
  };

  // 5. Update Patient Handler
  const handleUpdatePatient = async (e) => {
    e.preventDefault();
    if (!patientToEdit) return;

    try {
      setFormSubmitting(true);
      const payload = {
        phone: editForm.phone.trim(),
        gender: editForm.gender,
        dateOfBirth: editForm.dateOfBirth || undefined,
        bloodGroup: editForm.bloodGroup,
        status: editForm.status,
        address: {
          street: editForm.street.trim(),
          city: editForm.city.trim(),
          state: editForm.state.trim(),
          postalCode: editForm.postalCode.trim(),
        },
        emergencyContact: {
          name: editForm.emergencyName.trim(),
          relation: editForm.emergencyRelation.trim(),
          phone: editForm.emergencyPhone.trim(),
        },
        allergies: editForm.allergies
          ? editForm.allergies.split(',').map((a) => a.trim()).filter(Boolean)
          : [],
      };

      const res = await labService.updatePatient(patientToEdit._id, payload);
      setFeedback({ type: 'success', message: res.data?.message || 'Patient profile updated.' });
      setShowEditModal(false);
      setPatientToEdit(null);
      fetchPatients();
      if (selectedPatientId === patientToEdit._id) {
        openPatientDossier(patientToEdit._id);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || err.message || 'Failed to update patient profile.',
      });
    } finally {
      setFormSubmitting(false);
    }
  };

  // 6. Download PDF Report Helper
  const handleDownloadReportPdf = async (reportId, filename) => {
    try {
      const res = await labService.downloadReportPdf(reportId);
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filename || 'LabReport'}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      setFeedback({ type: 'success', message: 'Official diagnostic PDF report downloaded.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || err.message || 'Failed to download report PDF.',
      });
    }
  };

  return (
    <div className="lp-container">
      {/* ── Page Header ── */}
      <div className="lp-header">
        <div className="lp-header-left">
          <div className="lp-header-badge">
            <Users size={14} />
            <span>CENTRAL PATIENT DIAGNOSTIC LEDGER</span>
          </div>
          <h1 className="lp-header-title">Patients Directory</h1>
          <p className="lp-header-subtitle">
            Central repository of patient clinical records: demographics, cumulative laboratory histories, medical records, verified diagnostic reports, and billing.
          </p>
        </div>
        <div className="lp-header-actions">
          <button
            type="button"
            className="lp-btn lp-btn--primary"
            onClick={() => {
              setDuplicateWarning(null);
              setShowAddModal(true);
            }}
          >
            <Plus size={15} />
            <span>Register Patient</span>
          </button>
          </div>
      </div>

      {/* ── Feedback Banner ── */}
      {feedback && (
        <div className={`lp-alert lp-alert--${feedback.type}`}>
          <span>{feedback.message}</span>
          <button
            type="button"
            className="lp-alert-close"
            onClick={() => setFeedback(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ── KPI Summary Cards (7 Live Database Cards) ── */}
      <div className="lp-kpi-grid">
        {/* Total Patients */}
        <div
          className={`lp-kpi-card ${!kpiFilter ? 'lp-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('')}
        >
          <div className="lp-kpi-top">
            <span className="lp-kpi-label">Total Patients</span>
            <div className="lp-kpi-icon lp-kpi-icon--cyan">
              <Users size={16} />
            </div>
          </div>
          <span className="lp-kpi-val">{kpis.totalPatients}</span>
          <span className="lp-kpi-sub">Central ledger records</span>
        </div>

        {/* Patients with Requests */}
        <div
          className={`lp-kpi-card ${kpiFilter === 'WITH_REQUESTS' ? 'lp-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('WITH_REQUESTS')}
        >
          <div className="lp-kpi-top">
            <span className="lp-kpi-label">With Lab Requests</span>
            <div className="lp-kpi-icon lp-kpi-icon--blue">
              <FlaskConical size={16} />
            </div>
          </div>
          <span className="lp-kpi-val">{kpis.patientsWithRequests}</span>
          <span className="lp-kpi-sub">Ordered investigations</span>
        </div>

        {/* Awaiting Sample Collection */}
        <div
          className={`lp-kpi-card ${kpiFilter === 'AWAITING_COLLECTION' ? 'lp-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('AWAITING_COLLECTION')}
        >
          <div className="lp-kpi-top">
            <span className="lp-kpi-label">Awaiting Collection</span>
            <div className="lp-kpi-icon lp-kpi-icon--amber">
              <Clock size={16} />
            </div>
          </div>
          <span className="lp-kpi-val">{kpis.awaitingSampleCollection}</span>
          <span className="lp-kpi-sub">Phlebotomy pending</span>
        </div>

        {/* Samples in Processing */}
        <div
          className={`lp-kpi-card ${kpiFilter === 'IN_PROCESSING' ? 'lp-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('IN_PROCESSING')}
        >
          <div className="lp-kpi-top">
            <span className="lp-kpi-label">In Processing</span>
            <div className="lp-kpi-icon lp-kpi-icon--blue">
              <Activity size={16} />
            </div>
          </div>
          <span className="lp-kpi-val">{kpis.samplesInProcessing}</span>
          <span className="lp-kpi-sub">Bench analyzers active</span>
        </div>

        {/* Awaiting Results */}
        <div
          className={`lp-kpi-card ${kpiFilter === 'AWAITING_RESULTS' ? 'lp-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('AWAITING_RESULTS')}
        >
          <div className="lp-kpi-top">
            <span className="lp-kpi-label">Awaiting Results</span>
            <div className="lp-kpi-icon lp-kpi-icon--purple">
              <FileText size={16} />
            </div>
          </div>
          <span className="lp-kpi-val">{kpis.awaitingResults}</span>
          <span className="lp-kpi-sub">Ready for entry / sign-off</span>
        </div>

        {/* Verified Reports */}
        <div
          className={`lp-kpi-card ${kpiFilter === 'VERIFIED' ? 'lp-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('VERIFIED')}
        >
          <div className="lp-kpi-top">
            <span className="lp-kpi-label">Verified Reports</span>
            <div className="lp-kpi-icon lp-kpi-icon--emerald">
              <FileCheck size={16} />
            </div>
          </div>
          <span className="lp-kpi-val">{kpis.verifiedReports}</span>
          <span className="lp-kpi-sub">Authorized by pathologist</span>
        </div>

        {/* Pending Payments */}
        <div
          className={`lp-kpi-card ${kpiFilter === 'PENDING_PAYMENTS' ? 'lp-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('PENDING_PAYMENTS')}
        >
          <div className="lp-kpi-top">
            <span className="lp-kpi-label">Pending Payments</span>
            <div className="lp-kpi-icon lp-kpi-icon--rose">
              <DollarSign size={16} />
            </div>
          </div>
          <span className="lp-kpi-val">{kpis.pendingPayments}</span>
          <span className="lp-kpi-sub">Unpaid lab charges</span>
        </div>
      </div>

      {/* ── Filter & Search Toolbar ── */}
      <div className="lp-filter-card">
        <div className="lp-filter-row">
          {/* Live Search */}
          <form onSubmit={handleSearchSubmit} className="lp-search-wrap">
            <Search size={15} className="lp-search-icon" />
            <input
              type="text"
              className="lp-search-input"
              placeholder="Search by Patient ID, Name, Phone, Email, Order ID, Sample ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </form>

          {/* Gender Select */}
          <div className="lp-select-group">
            <label className="lp-select-label">Gender:</label>
            <select
              className="lp-select"
              value={genderFilter}
              onChange={(e) => {
                setGenderFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Genders</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>

          {/* Status Select */}
          <div className="lp-select-group">
            <label className="lp-select-label">Status:</label>
            <select
              className="lp-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {/* Lab Order Status Select */}
          <div className="lp-select-group">
            <label className="lp-select-label">Lab Status:</label>
            <select
              className="lp-select"
              value={requestFilter}
              onChange={(e) => {
                setRequestFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Orders</option>
              <option value="Pending">Pending</option>
              <option value="Sample Collected">Sample Collected</option>
              <option value="Processing">Processing</option>
              <option value="Result Pending">Result Pending</option>
              <option value="Verified">Verified</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          {/* Payment Status Select */}
          <div className="lp-select-group">
            <label className="lp-select-label">Billing:</label>
            <select
              className="lp-select"
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Payment</option>
              <option value="Pending">Unpaid (Pending)</option>
              <option value="Paid">Paid in Full</option>
            </select>
          </div>

          {/* Reset Filters */}
          <button
            type="button"
            className="lp-btn lp-btn--secondary lp-btn--sm"
            onClick={handleResetFilters}
            title="Reset filters"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* ── Patients Worklist Table Card ── */}
      <div className="lp-card">
        <div className="lp-table-wrap">
          {loading ? (
            <div className="lp-loading-block">
              <div className="lp-spinner" />
              <span>Querying central patient ledger...</span>
            </div>
          ) : error ? (
            <div className="lp-empty-state">
              <AlertTriangle size={36} className="lp-empty-icon" style={{ color: '#dc2626' }} />
              <p className="lp-empty-title">Failed to load patient records</p>
              <p className="lp-empty-desc">{error}</p>
              <button
                type="button"
                className="lp-btn lp-btn--primary lp-btn--sm"
                onClick={fetchPatients}
                style={{ marginTop: '0.75rem' }}
              >
                <RefreshCw size={13} />
                <span>Retry</span>
              </button>
            </div>
          ) : patients.length === 0 ? (
            <div className="lp-empty-state">
              <Users size={40} className="lp-empty-icon" />
              <p className="lp-empty-title">No Patients Found</p>
              <p className="lp-empty-desc">
                {activeSearch || kpiFilter || genderFilter !== 'ALL' || statusFilter !== 'ALL'
                  ? 'No patient records match the active search and filter options.'
                  : 'There are currently no patient records in the central ledger.'}
              </p>
            </div>
          ) : (
            <table className="lp-table">
              <thead>
                <tr>
                  <th>Patient ID</th>
                  <th>Patient Demographics</th>
                  <th>Contact Details</th>
                  <th>Latest Investigation</th>
                  <th>Specimen & Bench Status</th>
                  <th>Report & Verification</th>
                  <th>Lab Balance</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => {
                  const patientName = `${p.firstName} ${p.lastName}`;
                  const age = calculateAge(p.dateOfBirth);
                  const latest = p.latestOrder;
                  const mrn = p.patientId || `HMS-P-${p._id.toString().slice(-4).toUpperCase()}`;

                  return (
                    <tr key={p._id}>
                      {/* Patient ID & Status */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                          <span className="lp-chip-id">{mrn}</span>
                          <div>
                            {p.isActive !== false ? (
                              <span className="lp-active-pill">Active</span>
                            ) : (
                              <span className="lp-inactive-pill">Inactive</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Name & Demographics */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 700, color: '#0f172a' }}>{patientName}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.15rem' }}>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {p.gender ? p.gender.charAt(0).toUpperCase() + p.gender.slice(1) : 'N/A'} • {age}
                            </span>
                            {p.bloodGroup && p.bloodGroup !== 'Unknown' && (
                              <span className="lp-blood-pill">
                                <Droplet size={10} />
                                <span>{p.bloodGroup}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Contact Phone & Email */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 600, color: '#334155' }}>{p.phone || 'No phone'}</span>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                            {p.email && !p.email.includes('@hms-patient.local') ? p.email : 'No email'}
                          </span>
                        </div>
                      </td>

                      {/* Latest Investigation */}
                      <td>
                        {latest ? (
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: 600 }}>{latest.testName}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <span className="lp-badge-cat">{latest.category}</span>
                              <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
                                #{latest.requestId}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.74rem' }}>No orders recorded</span>
                        )}
                      </td>

                      {/* Specimen & Processing Status */}
                      <td>
                        {latest ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                              <Barcode size={12} style={{ color: '#64748b' }} />
                              <span style={{ fontSize: '0.72rem', fontFamily: 'monospace' }}>
                                {latest.sampleId || 'SMP-N/A'}
                              </span>
                            </div>
                            <span style={{ fontSize: '0.7rem', color: '#475569' }}>
                              {latest.processingStatus}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.74rem' }}>-</span>
                        )}
                      </td>

                      {/* Verification & Report Status */}
                      <td>
                        {latest ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            {['Verified', 'Completed'].includes(latest.status) ? (
                              <span className="lp-status-badge lp-status-badge--green">
                                <CheckCircle2 size={11} />
                                <span>Verified</span>
                              </span>
                            ) : (
                              <span className="lp-status-badge lp-status-badge--amber">
                                <Clock size={11} />
                                <span>{latest.status}</span>
                              </span>
                            )}
                            {latest.isPublished && (
                              <span style={{ fontSize: '0.68rem', color: '#059669', fontWeight: 600 }}>
                                • Published in Portal
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.74rem' }}>-</span>
                        )}
                      </td>

                      {/* Lab Balance */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          {p.outstandingBalance > 0 ? (
                            <span style={{ fontWeight: 700, color: '#dc2626' }}>
                              ${p.outstandingBalance.toFixed(2)} Due
                            </span>
                          ) : (
                            <span style={{ fontWeight: 600, color: '#059669', fontSize: '0.75rem' }}>
                              Settled / No Dues
                            </span>
                          )}
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                            {p.totalLabOrders} total order(s)
                          </span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="lp-btn lp-btn--xs lp-btn--secondary"
                            onClick={() => openPatientDossier(p._id)}
                            title="View Full Patient Dossier"
                          >
                            <Eye size={13} />
                            <span>Dossier</span>
                          </button>

                          <button
                            type="button"
                            className="lp-btn lp-btn--xs lp-btn--primary"
                            onClick={() => onNavigateTab && onNavigateTab('requests', { patient: p })}
                            title="Create new lab order for patient"
                          >
                            <Plus size={13} />
                            <span>Order</span>
                          </button>

                          <button
                            type="button"
                            className="lp-btn lp-btn--xs lp-btn--secondary"
                            onClick={() => openEditModal(p)}
                            title="Edit Demographics"
                          >
                            <Edit2 size={13} />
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

        {/* ── Pagination Footer ── */}
        {!loading && patients.length > 0 && pagination.pages > 1 && (
          <div className="lp-pagination">
            <span className="lp-pagination-info">
              Showing {((pagination.page - 1) * pagination.limit) + 1} to{' '}
              {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} patients
            </span>
            <div className="lp-pagination-controls">
              <button
                type="button"
                className="lp-btn lp-btn--secondary lp-btn--xs"
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={pagination.page <= 1}
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>
              <span style={{ fontSize: '0.78rem', fontWeight: 600, padding: '0 0.5rem' }}>
                Page {pagination.page} of {pagination.pages}
              </span>
              <button
                type="button"
                className="lp-btn lp-btn--secondary lp-btn--xs"
                onClick={() => setPage((p) => Math.min(p + 1, pagination.pages))}
                disabled={pagination.page >= pagination.pages}
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* ── SLIDE-OVER DRAWER: COMPREHENSIVE CLINICAL PATIENT DOSSIER ─────────── */}
      {/* ========================================================================= */}
      {selectedPatientId && (
        <div className="lp-drawer-overlay" onClick={() => setSelectedPatientId(null)}>
          <div className="lp-drawer" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="lp-drawer__header">
              <div>
                <div className="lp-header-badge">PATIENT CLINICAL DOSSIER</div>
                <h3 className="lp-drawer__title">
                  {patientDossier?.patient
                    ? `${patientDossier.patient.firstName} ${patientDossier.patient.lastName}`
                    : 'Loading patient...'}
                </h3>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  MRN: {patientDossier?.patient?.patientId || patientDossier?.patient?._id.slice(-6).toUpperCase()} •{' '}
                  {patientDossier?.patient?.gender} • {calculateAge(patientDossier?.patient?.dateOfBirth)}
                </div>
              </div>
              <button
                type="button"
                className="lp-drawer__close"
                onClick={() => setSelectedPatientId(null)}
              >
                <X size={20} />
              </button>
            </div>

            {/* Tab Navigation */}
            <div className="lp-drawer__tabs">
              <button
                type="button"
                className={`lp-drawer__tab ${activeTab === 'overview' ? 'lp-drawer__tab--active' : ''}`}
                onClick={() => setActiveTab('overview')}
              >
                <Users size={14} />
                <span>Overview</span>
              </button>
              <button
                type="button"
                className={`lp-drawer__tab ${activeTab === 'labHistory' ? 'lp-drawer__tab--active' : ''}`}
                onClick={() => setActiveTab('labHistory')}
              >
                <FlaskConical size={14} />
                <span>Lab History ({patientDossier?.labHistory?.length || 0})</span>
              </button>
              <button
                type="button"
                className={`lp-drawer__tab ${activeTab === 'results' ? 'lp-drawer__tab--active' : ''}`}
                onClick={() => setActiveTab('results')}
              >
                <Activity size={14} />
                <span>Cumulative Results</span>
              </button>
              <button
                type="button"
                className={`lp-drawer__tab ${activeTab === 'reports' ? 'lp-drawer__tab--active' : ''}`}
                onClick={() => setActiveTab('reports')}
              >
                <FileCheck size={14} />
                <span>Diagnostic Reports</span>
              </button>
              <button
                type="button"
                className={`lp-drawer__tab ${activeTab === 'medical' ? 'lp-drawer__tab--active' : ''}`}
                onClick={() => setActiveTab('medical')}
              >
                <Stethoscope size={14} />
                <span>Medical History (EMR)</span>
              </button>
              <button
                type="button"
                className={`lp-drawer__tab ${activeTab === 'appointments' ? 'lp-drawer__tab--active' : ''}`}
                onClick={() => setActiveTab('appointments')}
              >
                <Calendar size={14} />
                <span>Appointments ({patientDossier?.appointments?.length || 0})</span>
              </button>
              <button
                type="button"
                className={`lp-drawer__tab ${activeTab === 'billing' ? 'lp-drawer__tab--active' : ''}`}
                onClick={() => setActiveTab('billing')}
              >
                <DollarSign size={14} />
                <span>Billing Ledger</span>
              </button>
              <button
                type="button"
                className={`lp-drawer__tab ${activeTab === 'timeline' ? 'lp-drawer__tab--active' : ''}`}
                onClick={() => setActiveTab('timeline')}
              >
                <Clock size={14} />
                <span>Activity Timeline</span>
              </button>
            </div>

            {/* Drawer Body Content */}
            <div className="lp-drawer__body">
              {dossierLoading ? (
                <div className="lp-loading-block">
                  <div className="lp-spinner" />
                  <span>Loading complete patient profile...</span>
                </div>
              ) : !patientDossier ? (
                <div className="lp-empty-state">
                  <AlertTriangle size={36} className="lp-empty-icon" />
                  <p className="lp-empty-title">Patient profile unavailable</p>
                </div>
              ) : (
                <>
                  {/* Top Stats Strip */}
                  <div className="lp-dossier-stats">
                    <div className="lp-dossier-stat-box">
                      <span className="lp-dossier-stat-label">Total Lab Orders</span>
                      <span className="lp-dossier-stat-val">{patientDossier.summary?.totalLabOrders || 0}</span>
                    </div>
                    <div className="lp-dossier-stat-box">
                      <span className="lp-dossier-stat-label">Verified Reports</span>
                      <span className="lp-dossier-stat-val" style={{ color: '#059669' }}>
                        {patientDossier.summary?.completedReports || 0}
                      </span>
                    </div>
                    <div className="lp-dossier-stat-box">
                      <span className="lp-dossier-stat-label">Pending Orders</span>
                      <span className="lp-dossier-stat-val" style={{ color: '#d97706' }}>
                        {patientDossier.summary?.pendingOrders || 0}
                      </span>
                    </div>
                    <div className="lp-dossier-stat-box">
                      <span className="lp-dossier-stat-label">Outstanding Dues</span>
                      <span className="lp-dossier-stat-val" style={{ color: patientDossier.summary?.totalOutstanding > 0 ? '#dc2626' : '#059669' }}>
                        ${(patientDossier.summary?.totalOutstanding || 0).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* ── TAB 1: OVERVIEW & DEMOGRAPHICS ── */}
                  {activeTab === 'overview' && (
                    <>
                      <div className="lp-section-box">
                        <div className="lp-section-header">
                          <h4 className="lp-section-title">
                            <Users size={16} />
                            <span>Personal Demographics</span>
                          </h4>
                          <button
                            type="button"
                            className="lp-btn lp-btn--secondary lp-btn--xs"
                            onClick={() => openEditModal(patientDossier.patient)}
                          >
                            <Edit2 size={12} />
                            <span>Edit Profile</span>
                          </button>
                        </div>
                        <div className="lp-grid-2col">
                          <div className="lp-info-item">
                            <span className="lp-info-label">Full Legal Name</span>
                            <span className="lp-info-val">
                              {patientDossier.patient.firstName} {patientDossier.patient.lastName}
                            </span>
                          </div>
                          <div className="lp-info-item">
                            <span className="lp-info-label">Patient MRN / ID</span>
                            <span className="lp-info-val">{patientDossier.patient.patientId || patientDossier.patient._id}</span>
                          </div>
                          <div className="lp-info-item">
                            <span className="lp-info-label">Date of Birth & Age</span>
                            <span className="lp-info-val">
                              {patientDossier.patient.dateOfBirth
                                ? new Date(patientDossier.patient.dateOfBirth).toLocaleDateString()
                                : 'N/A'}{' '}
                              ({calculateAge(patientDossier.patient.dateOfBirth)})
                            </span>
                          </div>
                          <div className="lp-info-item">
                            <span className="lp-info-label">Gender</span>
                            <span className="lp-info-val">
                              {patientDossier.patient.gender?.toUpperCase() || 'NOT SPECIFIED'}
                            </span>
                          </div>
                          <div className="lp-info-item">
                            <span className="lp-info-label">Blood Group</span>
                            <span className="lp-info-val" style={{ color: '#dc2626', fontWeight: 700 }}>
                              {patientDossier.patient.bloodGroup || 'Unknown'}
                            </span>
                          </div>
                          <div className="lp-info-item">
                            <span className="lp-info-label">Registration Date</span>
                            <span className="lp-info-val">
                              {new Date(patientDossier.patient.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Contact & Address */}
                      <div className="lp-section-box">
                        <div className="lp-section-header">
                          <h4 className="lp-section-title">
                            <Phone size={16} />
                            <span>Contact & Residential Address</span>
                          </h4>
                        </div>
                        <div className="lp-grid-2col">
                          <div className="lp-info-item">
                            <span className="lp-info-label">Phone Number</span>
                            <span className="lp-info-val">{patientDossier.patient.phone || 'None provided'}</span>
                          </div>
                          <div className="lp-info-item">
                            <span className="lp-info-label">Email Address</span>
                            <span className="lp-info-val">
                              {patientDossier.patient.email && !patientDossier.patient.email.includes('@hms-patient.local')
                                ? patientDossier.patient.email
                                : 'Not registered'}
                            </span>
                          </div>
                          <div className="lp-info-item">
                            <span className="lp-info-label">Street Address</span>
                            <span className="lp-info-val">{patientDossier.patient.address?.street || 'Not provided'}</span>
                          </div>
                          <div className="lp-info-item">
                            <span className="lp-info-label">City, State & Zip</span>
                            <span className="lp-info-val">
                              {patientDossier.patient.address?.city || 'City'}, {patientDossier.patient.address?.state || 'State'} {patientDossier.patient.address?.postalCode || ''}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Emergency Contact & Allergies */}
                      <div className="lp-section-box">
                        <div className="lp-section-header">
                          <h4 className="lp-section-title">
                            <AlertTriangle size={16} />
                            <span>Emergency Contact & Clinical Allergies</span>
                          </h4>
                        </div>
                        <div className="lp-grid-2col">
                          <div className="lp-info-item">
                            <span className="lp-info-label">Emergency Contact Name</span>
                            <span className="lp-info-val">{patientDossier.patient.emergencyContact?.name || 'None listed'}</span>
                          </div>
                          <div className="lp-info-item">
                            <span className="lp-info-label">Relation & Phone</span>
                            <span className="lp-info-val">
                              {patientDossier.patient.emergencyContact?.relation || 'Relation'}: {patientDossier.patient.emergencyContact?.phone || 'No phone'}
                            </span>
                          </div>
                          <div className="lp-info-item" style={{ gridColumn: 'span 2' }}>
                            <span className="lp-info-label">Recorded Medical Allergies</span>
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.2rem' }}>
                              {patientDossier.patient.allergies && patientDossier.patient.allergies.length > 0 ? (
                                patientDossier.patient.allergies.map((al, alIdx) => (
                                  <span key={alIdx} className="lp-blood-pill">
                                    {al}
                                  </span>
                                ))
                              ) : (
                                <span style={{ color: '#64748b', fontSize: '0.78rem' }}>No known allergies recorded.</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* ── TAB 2: LABORATORY INVESTIGATION HISTORY ── */}
                  {activeTab === 'labHistory' && (
                    <div className="lp-section-box">
                      <div className="lp-section-header">
                        <h4 className="lp-section-title">
                          <FlaskConical size={16} />
                          <span>Laboratory Test Orders ({patientDossier.labHistory?.length || 0})</span>
                        </h4>
                      </div>
                      {patientDossier.labHistory && patientDossier.labHistory.length > 0 ? (
                        <div className="lp-table-wrap">
                          <table className="lp-table">
                            <thead>
                              <tr>
                                <th>Order ID</th>
                                <th>Investigation</th>
                                <th>Specimen</th>
                                <th>Sample Status</th>
                                <th>Stage</th>
                                <th>Status</th>
                                <th style={{ textAlign: 'right' }}>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {patientDossier.labHistory.map((lh) => (
                                <tr key={lh._id}>
                                  <td>
                                    <span className="lp-chip-id">{lh.requestId}</span>
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                      <span style={{ fontWeight: 600 }}>{lh.testName}</span>
                                      <span className="lp-badge-cat">{lh.category}</span>
                                    </div>
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                      <span>{lh.sampleType || 'Blood'}</span>
                                      <span style={{ fontSize: '0.68rem', color: '#64748b', fontFamily: 'monospace' }}>
                                        {lh.sampleId || 'SMP-N/A'}
                                      </span>
                                    </div>
                                  </td>
                                  <td>{lh.sampleCondition || 'Acceptable'}</td>
                                  <td>{lh.processingStatus || 'Awaiting'}</td>
                                  <td>
                                    <span className={`lp-status-badge ${['Verified', 'Completed'].includes(lh.status) ? 'lp-status-badge--green' : 'lp-status-badge--amber'}`}>
                                      {lh.status}
                                    </span>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    {['Verified', 'Completed'].includes(lh.status) ? (
                                      <button
                                        type="button"
                                        className="lp-btn lp-btn--xs lp-btn--primary"
                                        onClick={() => {
                                          setSelectedPatientId(null);
                                          onNavigateTab && onNavigateTab('reports', lh);
                                        }}
                                      >
                                        View Report
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className="lp-btn lp-btn--xs lp-btn--secondary"
                                        onClick={() => {
                                          setSelectedPatientId(null);
                                          onNavigateTab && onNavigateTab('requests', lh);
                                        }}
                                      >
                                        Track
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="lp-empty-state">
                          <FlaskConical size={32} className="lp-empty-icon" />
                          <p className="lp-empty-title">No lab orders on record</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── TAB 3: CUMULATIVE LAB RESULTS ── */}
                  {activeTab === 'results' && (
                    <div className="lp-section-box">
                      <div className="lp-section-header">
                        <h4 className="lp-section-title">
                          <Activity size={16} />
                          <span>Cumulative Parameterized Findings</span>
                        </h4>
                      </div>
                      {patientDossier.labHistory && patientDossier.labHistory.some((x) => x.results && x.results.length > 0) ? (
                        patientDossier.labHistory
                          .filter((x) => x.results && x.results.length > 0)
                          .map((rep, rIdx) => (
                            <div key={rIdx} style={{ marginBottom: '1.25rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                                <div>
                                  <span style={{ fontWeight: 700, fontSize: '0.86rem', color: '#0f172a' }}>
                                    {rep.testName}
                                  </span>
                                  <span style={{ fontSize: '0.72rem', color: '#64748b', marginLeft: '0.5rem' }}>
                                    Order #{rep.requestId} • Verified on {rep.verifiedAt ? new Date(rep.verifiedAt).toLocaleDateString() : 'N/A'}
                                  </span>
                                </div>
                                <span className={`lp-status-badge ${rep.status === 'Verified' ? 'lp-status-badge--green' : 'lp-status-badge--amber'}`}>
                                  {rep.status}
                                </span>
                              </div>
                              <table className="lp-table" style={{ border: '1px solid #e2e8f0', borderRadius: '0.35rem' }}>
                                <thead>
                                  <tr>
                                    <th>Parameter</th>
                                    <th>Result Value</th>
                                    <th>Unit</th>
                                    <th>Reference Range</th>
                                    <th>Status Flag</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {rep.results.map((prm, pIdx) => (
                                    <tr key={pIdx}>
                                      <td style={{ fontWeight: 600 }}>{prm.parameter}</td>
                                      <td style={{ fontWeight: prm.flag !== 'Normal' ? 700 : 400, color: prm.flag === 'Critical' ? '#dc2626' : prm.flag === 'High' || prm.flag === 'Low' ? '#d97706' : '#0f172a' }}>
                                        {prm.result}
                                      </td>
                                      <td>{prm.unit || '-'}</td>
                                      <td>{prm.referenceRange || '-'}</td>
                                      <td>
                                        <span className={`lp-status-badge ${prm.flag === 'Critical' ? 'lp-status-badge--rose' : prm.flag === 'High' || prm.flag === 'Low' ? 'lp-status-badge--amber' : 'lp-status-badge--green'}`}>
                                          {prm.flag}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ))
                      ) : (
                        <div className="lp-empty-state">
                          <Activity size={32} className="lp-empty-icon" />
                          <p className="lp-empty-title">No quantitative test results available</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── TAB 4: VERIFIED REPORTS ── */}
                  {activeTab === 'reports' && (
                    <div className="lp-section-box">
                      <div className="lp-section-header">
                        <h4 className="lp-section-title">
                          <FileCheck size={16} />
                          <span>Official Diagnostic Reports & PDF Certificates</span>
                        </h4>
                      </div>
                      {patientDossier.labHistory && patientDossier.labHistory.some((x) => ['Verified', 'Completed'].includes(x.status)) ? (
                        <div className="lp-table-wrap">
                          <table className="lp-table">
                            <thead>
                              <tr>
                                <th>Report ID</th>
                                <th>Investigation</th>
                                <th>Verification Date</th>
                                <th>Pathologist</th>
                                <th>Publication Status</th>
                                <th style={{ textAlign: 'right' }}>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {patientDossier.labHistory
                                .filter((x) => ['Verified', 'Completed'].includes(x.status))
                                .map((rep) => (
                                  <tr key={rep._id}>
                                    <td>
                                      <span className="lp-chip-id">{rep.reportNumber || rep.requestId}</span>
                                    </td>
                                    <td>
                                      <span style={{ fontWeight: 600 }}>{rep.testName}</span>
                                    </td>
                                    <td>{rep.verifiedAt ? new Date(rep.verifiedAt).toLocaleDateString() : 'N/A'}</td>
                                    <td>{rep.verifiedBy ? `Dr. ${rep.verifiedBy.firstName} ${rep.verifiedBy.lastName}` : 'Consultant'}</td>
                                    <td>
                                      {rep.isPublished ? (
                                        <span className="lp-status-badge lp-status-badge--green">
                                          <CheckCircle2 size={11} />
                                          <span>Published</span>
                                        </span>
                                      ) : (
                                        <span className="lp-status-badge lp-status-badge--amber">
                                          <span>Internal Archive</span>
                                        </span>
                                      )}
                                    </td>
                                    <td style={{ textAlign: 'right' }}>
                                      <button
                                        type="button"
                                        className="lp-btn lp-btn--xs lp-btn--primary"
                                        onClick={() => handleDownloadReportPdf(rep._id, `LabReport-${rep.requestId}`)}
                                        title="Download PDF"
                                      >
                                        <Download size={13} />
                                        <span>Download</span>
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="lp-empty-state">
                          <FileCheck size={32} className="lp-empty-icon" />
                          <p className="lp-empty-title">No signed off diagnostic reports</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── TAB 5: MEDICAL HISTORY & PRESCRIPTIONS (EMR) ── */}
                  {activeTab === 'medical' && (
                    <>
                      <div className="lp-section-box">
                        <div className="lp-section-header">
                          <h4 className="lp-section-title">
                            <Stethoscope size={16} />
                            <span>Clinical Consultations & Diagnoses ({patientDossier.medicalHistory?.length || 0})</span>
                          </h4>
                        </div>
                        {patientDossier.medicalHistory && patientDossier.medicalHistory.length > 0 ? (
                          patientDossier.medicalHistory.map((mr, mIdx) => (
                            <div
                              key={mIdx}
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: '0.45rem',
                                padding: '0.85rem',
                                marginBottom: '0.75rem',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                                <span style={{ fontWeight: 700, fontSize: '0.86rem', color: '#0f172a' }}>
                                  Diagnosis: {mr.diagnosis}
                                </span>
                                <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                  {new Date(mr.consultationDate).toLocaleDateString()}
                                </span>
                              </div>
                              <p style={{ margin: '0 0 0.35rem 0', fontSize: '0.78rem', color: '#334155' }}>
                                <strong>Clinical Notes:</strong> {mr.clinicalNotes || 'None recorded'}
                              </p>
                              {mr.treatment && (
                                <p style={{ margin: '0 0 0.35rem 0', fontSize: '0.78rem', color: '#334155' }}>
                                  <strong>Treatment Plan:</strong> {mr.treatment}
                                </p>
                              )}
                              <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                                Attending Physician: {mr.doctor ? `Dr. ${mr.doctor.firstName} ${mr.doctor.lastName}` : 'Physician'}
                              </span>
                            </div>
                          ))
                        ) : (
                          <div className="lp-empty-state">
                            <Stethoscope size={32} className="lp-empty-icon" />
                            <p className="lp-empty-title">No EMR consultations recorded</p>
                          </div>
                        )}
                      </div>

                      {/* Prescriptions */}
                      <div className="lp-section-box">
                        <div className="lp-section-header">
                          <h4 className="lp-section-title">
                            <Pill size={16} />
                            <span>Clinical Prescriptions & Medications ({patientDossier.prescriptions?.length || 0})</span>
                          </h4>
                        </div>
                        {patientDossier.prescriptions && patientDossier.prescriptions.length > 0 ? (
                          patientDossier.prescriptions.map((pr, pIdx) => (
                            <div
                              key={pIdx}
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: '0.45rem',
                                padding: '0.85rem',
                                marginBottom: '0.75rem',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                                <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a' }}>
                                  Rx Ordered: {new Date(pr.prescriptionDate || pr.createdAt).toLocaleDateString()}
                                </span>
                                <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                                  By Dr. {pr.doctor?.firstName || 'Physician'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                {pr.medications?.map((med, mIdx) => (
                                  <div key={mIdx} style={{ fontSize: '0.76rem', color: '#334155' }}>
                                    • <strong>{med.name}</strong> ({med.dosage}) — {med.frequency} for {med.duration}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="lp-empty-state">
                            <Pill size={32} className="lp-empty-icon" />
                            <p className="lp-empty-title">No prescriptions on record</p>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* ── TAB 6: APPOINTMENTS ── */}
                  {activeTab === 'appointments' && (
                    <div className="lp-section-box">
                      <div className="lp-section-header">
                        <h4 className="lp-section-title">
                          <Calendar size={16} />
                          <span>Clinical Consultations & Outpatient Appointments ({patientDossier.appointments?.length || 0})</span>
                        </h4>
                      </div>
                      {patientDossier.appointments && patientDossier.appointments.length > 0 ? (
                        <div className="lp-table-wrap">
                          <table className="lp-table">
                            <thead>
                              <tr>
                                <th>Department</th>
                                <th>Consulting Doctor</th>
                                <th>Date & Time</th>
                                <th>Reason</th>
                                <th>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {patientDossier.appointments.map((apt) => (
                                <tr key={apt._id}>
                                  <td style={{ fontWeight: 600 }}>{apt.department}</td>
                                  <td>{apt.doctor ? `Dr. ${apt.doctor.firstName} ${apt.doctor.lastName}` : 'Doctor'}</td>
                                  <td>
                                    {apt.appointmentDate ? new Date(apt.appointmentDate).toLocaleDateString() : 'N/A'}{' '}
                                    {apt.appointmentTime ? `• ${apt.appointmentTime}` : ''}
                                  </td>
                                  <td>{apt.reason || 'General Checkup'}</td>
                                  <td>
                                    <span className={`lp-status-badge ${apt.status === 'Completed' ? 'lp-status-badge--green' : apt.status === 'Cancelled' ? 'lp-status-badge--rose' : 'lp-status-badge--blue'}`}>
                                      {apt.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="lp-empty-state">
                          <Calendar size={32} className="lp-empty-icon" />
                          <p className="lp-empty-title">No past or scheduled appointments</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── TAB 7: BILLING LEDGER ── */}
                  {activeTab === 'billing' && (
                    <div className="lp-section-box">
                      <div className="lp-section-header">
                        <h4 className="lp-section-title">
                          <DollarSign size={16} />
                          <span>Laboratory Billing Ledger & Invoices</span>
                        </h4>
                      </div>
                      <div className="lp-table-wrap">
                        <table className="lp-table">
                          <thead>
                            <tr>
                              <th>Order ID</th>
                              <th>Investigation</th>
                              <th>Price / Charges</th>
                              <th>Payment Status</th>
                              <th>Billed Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {patientDossier.labHistory && patientDossier.labHistory.length > 0 ? (
                              patientDossier.labHistory.map((lb) => (
                                <tr key={lb._id}>
                                  <td>
                                    <span className="lp-chip-id">{lb.requestId}</span>
                                  </td>
                                  <td style={{ fontWeight: 600 }}>{lb.testName}</td>
                                  <td style={{ fontWeight: 700 }}>${(lb.price || 0).toFixed(2)}</td>
                                  <td>
                                    <span className={`lp-status-badge ${lb.billingStatus === 'Paid' ? 'lp-status-badge--green' : 'lp-status-badge--amber'}`}>
                                      {lb.billingStatus || 'Pending'}
                                    </span>
                                  </td>
                                  <td>{new Date(lb.createdAt).toLocaleDateString()}</td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={5} style={{ textAlign: 'center', padding: '1rem', color: '#64748b' }}>
                                  No laboratory bill items recorded.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* ── TAB 8: ACTIVITY TIMELINE ── */}
                  {activeTab === 'timeline' && (
                    <div className="lp-section-box">
                      <div className="lp-section-header">
                        <h4 className="lp-section-title">
                          <Clock size={16} />
                          <span>Chronological Patient Journey Timeline</span>
                        </h4>
                      </div>
                      {patientDossier.activityTimeline && patientDossier.activityTimeline.length > 0 ? (
                        <div className="lp-timeline">
                          {patientDossier.activityTimeline.map((ev, eIdx) => (
                            <div key={eIdx} className="lp-timeline-item">
                              <div className="lp-timeline-dot" />
                              <div className="lp-timeline-title">{ev.title}</div>
                              <div className="lp-timeline-time">
                                {new Date(ev.timestamp).toLocaleString()}
                              </div>
                              <div className="lp-timeline-desc">{ev.description}</div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="lp-empty-state">
                          <Clock size={32} className="lp-empty-icon" />
                          <p className="lp-empty-title">No timeline events recorded</p>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="lp-drawer__footer">
              <button
                type="button"
                className="lp-btn lp-btn--secondary"
                onClick={() => setSelectedPatientId(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="lp-btn lp-btn--primary"
                onClick={() => {
                  const pat = patientDossier?.patient;
                  setSelectedPatientId(null);
                  if (pat && onNavigateTab) {
                    onNavigateTab('requests', { patient: pat });
                  }
                }}
              >
                <Plus size={14} />
                <span>Create Lab Request</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ── MODAL: REGISTER PATIENT (ADD PATIENT) ─────────────────────────────── */}
      {/* ========================================================================= */}
      {showAddModal && (
        <div className="lp-modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="lp-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lp-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Plus size={18} style={{ color: '#0891b2' }} />
                <h3 className="lp-modal__title">Register New Patient</h3>
              </div>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                onClick={() => setShowAddModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRegisterPatient}>
              <div className="lp-modal__body">
                {/* Duplicate Collision Warning */}
                {duplicateWarning && (
                  <div
                    style={{
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: '0.45rem',
                      padding: '0.85rem',
                      marginBottom: '1rem',
                      fontSize: '0.82rem',
                      color: '#92400e',
                    }}
                  >
                    <strong>Duplicate Collision Detected:</strong>
                    <p style={{ margin: '0.25rem 0 0.5rem 0' }}>
                      A patient record already exists for <strong>{duplicateWarning.firstName} {duplicateWarning.lastName}</strong> with phone {duplicateWarning.phone} (MRN: {duplicateWarning.patientId || duplicateWarning._id.slice(-6).toUpperCase()}).
                    </p>
                    <button
                      type="button"
                      className="lp-btn lp-btn--xs lp-btn--primary"
                      onClick={() => {
                        setShowAddModal(false);
                        openPatientDossier(duplicateWarning._id);
                      }}
                    >
                      <ExternalLink size={12} />
                      <span>Open Existing Patient Record</span>
                    </button>
                  </div>
                )}

                <div className="lp-form-grid">
                  {/* First Name * */}
                  <div className="lp-form-group">
                    <label className="lp-label">First Name *</label>
                    <input
                      type="text"
                      className="lp-input"
                      placeholder="Jane"
                      required
                      value={regForm.firstName}
                      onChange={(e) => setRegForm({ ...regForm, firstName: e.target.value })}
                    />
                  </div>

                  {/* Last Name * */}
                  <div className="lp-form-group">
                    <label className="lp-label">Last Name *</label>
                    <input
                      type="text"
                      className="lp-input"
                      placeholder="Doe"
                      required
                      value={regForm.lastName}
                      onChange={(e) => setRegForm({ ...regForm, lastName: e.target.value })}
                    />
                  </div>

                  {/* Contact Phone * */}
                  <div className="lp-form-group">
                    <label className="lp-label">Phone Number *</label>
                    <input
                      type="tel"
                      className="lp-input"
                      placeholder="+1-555-0199"
                      required
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    />
                  </div>

                  {/* Email */}
                  <div className="lp-form-group">
                    <label className="lp-label">Email Address (Optional)</label>
                    <input
                      type="email"
                      className="lp-input"
                      placeholder="patient@example.com"
                      value={regForm.email}
                      onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    />
                  </div>

                  {/* Date of Birth * */}
                  <div className="lp-form-group">
                    <label className="lp-label">Date of Birth *</label>
                    <input
                      type="date"
                      className="lp-input"
                      required
                      value={regForm.dateOfBirth}
                      onChange={(e) => setRegForm({ ...regForm, dateOfBirth: e.target.value })}
                    />
                  </div>

                  {/* Gender * */}
                  <div className="lp-form-group">
                    <label className="lp-label">Gender *</label>
                    <select
                      className="lp-input"
                      value={regForm.gender}
                      onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  {/* Blood Group */}
                  <div className="lp-form-group">
                    <label className="lp-label">Blood Group</label>
                    <select
                      className="lp-input"
                      value={regForm.bloodGroup}
                      onChange={(e) => setRegForm({ ...regForm, bloodGroup: e.target.value })}
                    >
                      <option value="Unknown">Unknown</option>
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                    </select>
                  </div>

                  {/* City */}
                  <div className="lp-form-group">
                    <label className="lp-label">City</label>
                    <input
                      type="text"
                      className="lp-input"
                      placeholder="New York"
                      value={regForm.city}
                      onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                    />
                  </div>

                  {/* Street Address */}
                  <div className="lp-form-group lp-form-group--full">
                    <label className="lp-label">Street Address</label>
                    <input
                      type="text"
                      className="lp-input"
                      placeholder="123 Hospital Ave, Suite 4B"
                      value={regForm.street}
                      onChange={(e) => setRegForm({ ...regForm, street: e.target.value })}
                    />
                  </div>

                  {/* Emergency Contact Name */}
                  <div className="lp-form-group">
                    <label className="lp-label">Emergency Contact Name</label>
                    <input
                      type="text"
                      className="lp-input"
                      placeholder="Next of Kin"
                      value={regForm.emergencyName}
                      onChange={(e) => setRegForm({ ...regForm, emergencyName: e.target.value })}
                    />
                  </div>

                  {/* Emergency Contact Phone */}
                  <div className="lp-form-group">
                    <label className="lp-label">Emergency Phone</label>
                    <input
                      type="tel"
                      className="lp-input"
                      placeholder="+1-555-9988"
                      value={regForm.emergencyPhone}
                      onChange={(e) => setRegForm({ ...regForm, emergencyPhone: e.target.value })}
                    />
                  </div>

                  {/* Allergies */}
                  <div className="lp-form-group lp-form-group--full">
                    <label className="lp-label">Allergies (Comma separated)</label>
                    <input
                      type="text"
                      className="lp-input"
                      placeholder="Penicillin, Peanuts, Latex"
                      value={regForm.allergies}
                      onChange={(e) => setRegForm({ ...regForm, allergies: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="lp-modal__footer">
                <button
                  type="button"
                  className="lp-btn lp-btn--secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="lp-btn lp-btn--primary"
                  disabled={formSubmitting}
                >
                  {formSubmitting ? 'Registering...' : 'Register Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ── MODAL: EDIT PATIENT DEMOGRAPHICS ─────────────────────────────────── */}
      {/* ========================================================================= */}
      {showEditModal && patientToEdit && (
        <div className="lp-modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="lp-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lp-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Edit2 size={18} style={{ color: '#0891b2' }} />
                <h3 className="lp-modal__title">
                  Edit Profile: {patientToEdit.firstName} {patientToEdit.lastName}
                </h3>
              </div>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                onClick={() => setShowEditModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdatePatient}>
              <div className="lp-modal__body">
                <div className="lp-form-grid">
                  <div className="lp-form-group">
                    <label className="lp-label">Phone Number</label>
                    <input
                      type="tel"
                      className="lp-input"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    />
                  </div>

                  <div className="lp-form-group">
                    <label className="lp-label">Gender</label>
                    <select
                      className="lp-input"
                      value={editForm.gender}
                      onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div className="lp-form-group">
                    <label className="lp-label">Date of Birth</label>
                    <input
                      type="date"
                      className="lp-input"
                      value={editForm.dateOfBirth}
                      onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
                    />
                  </div>

                  <div className="lp-form-group">
                    <label className="lp-label">Blood Group</label>
                    <select
                      className="lp-input"
                      value={editForm.bloodGroup}
                      onChange={(e) => setEditForm({ ...editForm, bloodGroup: e.target.value })}
                    >
                      <option value="Unknown">Unknown</option>
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                    </select>
                  </div>

                  <div className="lp-form-group lp-form-group--full">
                    <label className="lp-label">Street Address</label>
                    <input
                      type="text"
                      className="lp-input"
                      value={editForm.street}
                      onChange={(e) => setEditForm({ ...editForm, street: e.target.value })}
                    />
                  </div>

                  <div className="lp-form-group">
                    <label className="lp-label">City</label>
                    <input
                      type="text"
                      className="lp-input"
                      value={editForm.city}
                      onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                    />
                  </div>

                  <div className="lp-form-group">
                    <label className="lp-label">State</label>
                    <input
                      type="text"
                      className="lp-input"
                      value={editForm.state}
                      onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                    />
                  </div>

                  <div className="lp-form-group">
                    <label className="lp-label">Emergency Contact Name</label>
                    <input
                      type="text"
                      className="lp-input"
                      value={editForm.emergencyName}
                      onChange={(e) => setEditForm({ ...editForm, emergencyName: e.target.value })}
                    />
                  </div>

                  <div className="lp-form-group">
                    <label className="lp-label">Emergency Phone</label>
                    <input
                      type="tel"
                      className="lp-input"
                      value={editForm.emergencyPhone}
                      onChange={(e) => setEditForm({ ...editForm, emergencyPhone: e.target.value })}
                    />
                  </div>

                  <div className="lp-form-group lp-form-group--full">
                    <label className="lp-label">Allergies (Comma separated)</label>
                    <input
                      type="text"
                      className="lp-input"
                      value={editForm.allergies}
                      onChange={(e) => setEditForm({ ...editForm, allergies: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="lp-modal__footer">
                <button
                  type="button"
                  className="lp-btn lp-btn--secondary"
                  onClick={() => setShowEditModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="lp-btn lp-btn--primary"
                  disabled={formSubmitting}
                >
                  {formSubmitting ? 'Saving Changes...' : 'Save Profile Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
