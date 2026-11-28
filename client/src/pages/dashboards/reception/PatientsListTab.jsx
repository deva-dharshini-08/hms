/**
 * Patients Directory & Management Tab
 * Reception & Front Desk Module
 * 
 * Enterprise-grade Patient Directory:
 * - 8 Database-driven KPI summary cards with one-click status filtering
 * - Debounced multi-criteria search across Patient ID, Name, Phone, Email & Identification
 * - Advanced filters (Status, Gender, Blood Group, Registration Date Range, Sorting, Limit)
 * - Comprehensive 5-Tab Patient Profile Drawer:
 *   1. Demographics & Contacts (with masked ID & Insurance verification)
 *   2. Medical & Clinical Records (Allergies, Rx, Consultations, Lab, Radiology, IPD, Bills)
 *   3. Status & Audit Lifecycle (Current status, historical transitions, workflow validation)
 *   4. Chronological Activity Timeline (Registration, Visits, Tests, Billing)
 *   5. Front-Desk Printable ID Slip (Self-contained SVG QR Code & Barcode)
 * - Front-Desk Identity Verification workflow
 * - Authorized Patient Profile Editor with field-level audit tracking
 * - Protected RBAC and hospital branch scoping
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  Search,
  UserPlus,
  Eye,
  Calendar,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  X,
  ShieldCheck,
  ShieldAlert,
  Edit,
  Printer,
  CheckCircle2,
  Clock,
  Phone,
  Mail,
  Heart,
  Activity,
  Building,
  UserCheck,
  Lock,
  Unlock,
  SlidersHorizontal,
  Copy,
  Check,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import { QRCodeGraphic, BarcodeGraphic } from './PatientCardCodeGraphics';
import './PatientsListTab.css';

const DEFAULT_PAGINATION = { total: 0, pages: 1, limit: 10, page: 1 };

export default function PatientsListTab({ onNavigateTab, onSelectPatient, onOpenBookAppointment, _user }) {
  // Directory List State
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pagination, setPagination] = useState(DEFAULT_PAGINATION);

  // Database-driven Summary KPI State
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    admitted: 0,
    discharged: 0,
    transferred: 0,
    referred: 0,
    archived: 0,
    registeredToday: 0,
  });
  const [loadingSummary, setLoadingSummary] = useState(true);

  // Search & Filter State
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [bloodFilter, setBloodFilter] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Profile Details Drawer State
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [patientDetail, setPatientDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [profileActiveTab, setProfileActiveTab] = useState('demographics');
  const [unmaskId, setUnmaskId] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  // Identity Verification Modal State
  const [verifyingPatient, setVerifyingPatient] = useState(null);
  const [verificationMethod, setVerificationMethod] = useState('Physical Driver License Inspection');
  const [verificationNotes, setVerificationNotes] = useState('');
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [verificationSuccess, setVerificationSuccess] = useState('');

  // Status Change Modal State
  const [statusChangePatient, setStatusChangePatient] = useState(null);
  const [targetStatus, setTargetStatus] = useState('active');
  const [statusReason, setStatusReason] = useState('');
  const [statusChangeLoading, setStatusChangeLoading] = useState(false);
  const [statusChangeError, setStatusChangeError] = useState('');

  // Edit Patient Modal State
  const [editingPatient, setEditingPatient] = useState(null);
  const [editFormData, setEditFormData] = useState({});
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');
  const [editSuccess, setEditSuccess] = useState('');

  // Debounce search input (350ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // Load KPI Summary Counts
  const fetchSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const res = await receptionService.getPatientsSummary();
      if (res?.data?.data) {
        setSummary(res.data.data);
      } else if (res?.data) {
        setSummary(res.data);
      }
    } catch (err) {
      console.warn('Could not load patient directory summary KPIs:', err);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  // Fetch Directory Patients
  const fetchPatients = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        search: debouncedSearch,
        status: statusFilter,
        gender: genderFilter,
        bloodGroup: bloodFilter,
        startDate: startDateFilter,
        endDate: endDateFilter,
        sortBy,
        sortOrder,
        page,
        limit,
      };

      const res = await receptionService.getPatients(params);
      const data = res?.data?.data || res?.data || {};
      setPatients(data.patients || []);
      setPagination(data.pagination || DEFAULT_PAGINATION);
    } catch (err) {
      console.error('Error fetching patients directory:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load patient records.');
    } finally {
      setLoading(false);
    }
  }, [
    debouncedSearch,
    statusFilter,
    genderFilter,
    bloodFilter,
    startDateFilter,
    endDateFilter,
    sortBy,
    sortOrder,
    page,
    limit,
  ]);

  useEffect(() => {
    fetchPatients();
  }, [fetchPatients]);

  // Handle KPI Card Click Filter
  const handleSummaryCardClick = (statusKey) => {
    setPage(1);
    if (statusKey === 'today') {
      const today = new Date().toISOString().split('T')[0];
      setStartDateFilter(today);
      setEndDateFilter(today);
      setStatusFilter('');
    } else if (statusFilter === statusKey) {
      setStatusFilter('');
    } else {
      setStatusFilter(statusKey);
      if (statusKey !== 'today') {
        setStartDateFilter('');
        setEndDateFilter('');
      }
    }
  };

  // Reset all filters
  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('');
    setGenderFilter('');
    setBloodFilter('');
    setStartDateFilter('');
    setEndDateFilter('');
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
  };

  // Has active filters check
  const hasActiveFilters = useMemo(() => {
    return Boolean(
      searchInput ||
      statusFilter ||
      genderFilter ||
      bloodFilter ||
      startDateFilter ||
      endDateFilter ||
      sortBy !== 'createdAt' ||
      sortOrder !== 'desc'
    );
  }, [
    searchInput,
    statusFilter,
    genderFilter,
    bloodFilter,
    startDateFilter,
    endDateFilter,
    sortBy,
    sortOrder,
  ]);

  // Open Patient Details Drawer
  const handleOpenDetails = async (id, initialTab = 'demographics') => {
    setSelectedPatientId(id);
    setProfileActiveTab(initialTab);
    setUnmaskId(false);
    setDetailLoading(true);
    try {
      const res = await receptionService.getPatientById(id);
      setPatientDetail(res?.data?.data || res?.data || null);
    } catch (err) {
      console.error('Failed to load patient profile:', err);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCloseDetails = () => {
    setSelectedPatientId(null);
    setPatientDetail(null);
    setUnmaskId(false);
  };

  // Copy to clipboard helper
  const handleCopy = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(''), 2000);
  };

  // Trigger Print for ID Slip
  const handlePrintSlip = () => {
    window.print();
  };

  // ─── IDENTITY VERIFICATION WORKFLOW ──────────────────────────────
  const handleOpenVerifyModal = (patient) => {
    setVerifyingPatient(patient);
    setVerificationMethod('Physical ID Document Inspection');
    setVerificationNotes('');
    setVerificationSuccess('');
  };

  const handleCloseVerifyModal = () => {
    setVerifyingPatient(null);
    setVerificationNotes('');
    setVerificationSuccess('');
  };

  const handleConfirmVerification = async () => {
    if (!verifyingPatient) return;
    setVerificationLoading(true);
    try {
      const payload = {
        method: verificationMethod,
        notes: verificationNotes.trim() || `Verified via ${verificationMethod} at Reception Desk`,
        documentType: verifyingPatient.identification?.type || 'ID Document',
        documentNumber: verifyingPatient.identification?.number || '',
      };
      await receptionService.verifyPatientIdentity(verifyingPatient.id || verifyingPatient._id, payload);
      setVerificationSuccess('Identity verified and logged successfully!');
      setTimeout(() => {
        handleCloseVerifyModal();
        fetchPatients();
        fetchSummary();
        if (selectedPatientId) {
          handleOpenDetails(selectedPatientId, 'status');
        }
      }, 1200);
    } catch (err) {
      console.error('Failed to verify identity:', err);
      alert(err?.response?.data?.message || 'Verification could not be recorded.');
    } finally {
      setVerificationLoading(false);
    }
  };

  // ─── STATUS TRANSITION WORKFLOW ──────────────────────────────────
  const handleOpenStatusModal = (patient) => {
    setStatusChangePatient(patient);
    setTargetStatus(patient.status || patient.patientStatus || 'active');
    setStatusReason('');
    setStatusChangeError('');
  };

  const handleCloseStatusModal = () => {
    setStatusChangePatient(null);
    setStatusReason('');
    setStatusChangeError('');
  };

  const handleConfirmStatusChange = async () => {
    if (!statusChangePatient) return;
    setStatusChangeLoading(true);
    setStatusChangeError('');

    try {
      const patientId = statusChangePatient.id || statusChangePatient._id;
      const payload = {
        status: targetStatus,
        reason: statusReason.trim(),
      };
      await receptionService.updatePatientStatus(patientId, payload);
      handleCloseStatusModal();
      fetchPatients();
      fetchSummary();
      if (selectedPatientId) {
        handleOpenDetails(selectedPatientId, 'status');
      }
    } catch (err) {
      console.error('Failed to update patient status:', err);
      setStatusChangeError(err?.response?.data?.message || 'Status transition failed.');
    } finally {
      setStatusChangeLoading(false);
    }
  };

  // ─── EDIT PATIENT WORKFLOW ────────────────────────────────────────
  const handleOpenEditModal = (patient) => {
    setEditingPatient(patient);
    setEditError('');
    setEditSuccess('');
    setEditFormData({
      firstName: patient.firstName || '',
      middleName: patient.middleName || '',
      lastName: patient.lastName || '',
      dateOfBirth: patient.dateOfBirth ? new Date(patient.dateOfBirth).toISOString().split('T')[0] : '',
      gender: (patient.gender || 'male').toLowerCase(),
      bloodGroup: patient.bloodGroup || 'Unknown',
      phone: patient.phone || '',
      alternatePhone: patient.alternatePhone || '',
      email: patient.email || '',
      address: {
        street: patient.address?.street || '',
        line2: patient.address?.line2 || '',
        city: patient.address?.city || '',
        state: patient.address?.state || '',
        postalCode: patient.address?.postalCode || '',
        country: patient.address?.country || 'USA',
      },
      emergencyContact: {
        name: patient.emergencyContact?.name || '',
        relation: patient.emergencyContact?.relation || '',
        phone: patient.emergencyContact?.phone || '',
        alternatePhone: patient.emergencyContact?.alternatePhone || '',
      },
      identification: {
        type: patient.identification?.type || 'National ID',
        number: patient.identification?.number || '',
      },
      insurance: {
        provider: patient.insurance?.provider || '',
        policyNumber: patient.insurance?.policyNumber || '',
        memberId: patient.insurance?.memberId || '',
        policyHolderName: patient.insurance?.policyHolderName || '',
        relationship: patient.insurance?.relationship || 'Self',
        coverageDetails: patient.insurance?.coverageDetails || '',
        validityDate: patient.insurance?.validityDate ? new Date(patient.insurance.validityDate).toISOString().split('T')[0] : '',
      },
    });
  };

  const handleCloseEditModal = () => {
    setEditingPatient(null);
    setEditFormData({});
    setEditError('');
    setEditSuccess('');
  };

  const handleEditInputChange = (fieldPath, value) => {
    setEditFormData((prev) => {
      const copy = { ...prev };
      if (fieldPath.includes('.')) {
        const [parent, child] = fieldPath.split('.');
        copy[parent] = { ...copy[parent], [child]: value };
      } else {
        copy[fieldPath] = value;
      }
      return copy;
    });
  };

  const handleSavePatientEdit = async (e) => {
    e.preventDefault();
    if (!editingPatient) return;
    setEditLoading(true);
    setEditError('');

    try {
      const patientId = editingPatient.id || editingPatient._id;
      await receptionService.updatePatient(patientId, editFormData);
      setEditSuccess('Patient profile updated successfully!');
      setTimeout(() => {
        handleCloseEditModal();
        fetchPatients();
        if (selectedPatientId === patientId) {
          handleOpenDetails(patientId, profileActiveTab);
        }
      }, 1000);
    } catch (err) {
      console.error('Failed to update patient profile:', err);
      setEditError(err?.response?.data?.message || 'Could not save profile changes.');
    } finally {
      setEditLoading(false);
    }
  };

  return (
    <div className="plt-container">
      {/* ─── 1. PAGE HEADER ────────────────────────────────────────── */}
      <div className="plt-page-header">
        <div className="plt-header-info">
          <h1>Patients Directory</h1>
          <p>
            Centralized hospital patient registry for search, identity verification, clinical tracking, and status management.
          </p>
        </div>

        <div className="plt-header-actions">
          <button
            onClick={() => onNavigateTab('register-patient')}
            className="btn btn--primary btn--sm"
            style={{ fontWeight: 700 }}
          >
            <UserPlus size={15} />
            <span>Register New Patient</span>
          </button>
        </div>
      </div>

      {/* ─── 2. KPI SUMMARY METRIC CARDS ───────────────────────────── */}
      <div className="plt-summary-grid">
        {/* Total Patients */}
        <div
          className={`plt-summary-card ${statusFilter === '' && !startDateFilter ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter('');
            setStartDateFilter('');
            setEndDateFilter('');
            setPage(1);
          }}
          title="Show All Patients"
        >
          <div className="plt-summary-top">
            <span className="plt-summary-title">Total Registry</span>
            <Users size={16} color="#0891b2" />
          </div>
          <div className="plt-summary-count">
            {loadingSummary ? '...' : summary.total}
          </div>
          <div className="plt-summary-sub">All Patients</div>
        </div>

        {/* Active Patients */}
        <div
          className={`plt-summary-card ${statusFilter === 'active' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('active')}
          title="Filter by Active Patients"
        >
          <div className="plt-summary-top">
            <span className="plt-summary-title">Active</span>
            <CheckCircle2 size={16} color="#16a34a" />
          </div>
          <div className="plt-summary-count" style={{ color: '#16a34a' }}>
            {loadingSummary ? '...' : summary.active}
          </div>
          <div className="plt-summary-sub">Outpatient Active</div>
        </div>

        {/* Admitted Patients */}
        <div
          className={`plt-summary-card ${statusFilter === 'admitted' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('admitted')}
          title="Filter by Admitted Patients"
        >
          <div className="plt-summary-top">
            <span className="plt-summary-title">Admitted</span>
            <Building size={16} color="#dc2626" />
          </div>
          <div className="plt-summary-count" style={{ color: '#dc2626' }}>
            {loadingSummary ? '...' : summary.admitted}
          </div>
          <div className="plt-summary-sub">Inpatient Wards</div>
        </div>

        {/* Discharged Patients */}
        <div
          className={`plt-summary-card ${statusFilter === 'discharged' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('discharged')}
          title="Filter by Discharged Patients"
        >
          <div className="plt-summary-top">
            <span className="plt-summary-title">Discharged</span>
            <UserCheck size={16} color="#475569" />
          </div>
          <div className="plt-summary-count" style={{ color: '#475569' }}>
            {loadingSummary ? '...' : summary.discharged}
          </div>
          <div className="plt-summary-sub">Completed Stays</div>
        </div>

        {/* Transferred Patients */}
        <div
          className={`plt-summary-card ${statusFilter === 'transferred' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('transferred')}
          title="Filter by Transferred Patients"
        >
          <div className="plt-summary-top">
            <span className="plt-summary-title">Transferred</span>
            <Activity size={16} color="#d97706" />
          </div>
          <div className="plt-summary-count" style={{ color: '#d97706' }}>
            {loadingSummary ? '...' : summary.transferred}
          </div>
          <div className="plt-summary-sub">External Care</div>
        </div>

        {/* Referred Patients */}
        <div
          className={`plt-summary-card ${statusFilter === 'referred' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('referred')}
          title="Filter by Referred Patients"
        >
          <div className="plt-summary-top">
            <span className="plt-summary-title">Referred</span>
            <Calendar size={16} color="#7c3aed" />
          </div>
          <div className="plt-summary-count" style={{ color: '#7c3aed' }}>
            {loadingSummary ? '...' : summary.referred}
          </div>
          <div className="plt-summary-sub">Specialist Referred</div>
        </div>

        {/* Archived Patients */}
        <div
          className={`plt-summary-card ${statusFilter === 'archived' ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('archived')}
          title="Filter by Archived Records"
        >
          <div className="plt-summary-top">
            <span className="plt-summary-title">Archived</span>
            <Lock size={16} color="#94a3b8" />
          </div>
          <div className="plt-summary-count" style={{ color: '#94a3b8' }}>
            {loadingSummary ? '...' : summary.archived}
          </div>
          <div className="plt-summary-sub">Protected Files</div>
        </div>

        {/* Registered Today */}
        <div
          className={`plt-summary-card ${startDateFilter ? 'active' : ''}`}
          onClick={() => handleSummaryCardClick('today')}
          title="Filter Patients Registered Today"
        >
          <div className="plt-summary-top">
            <span className="plt-summary-title">Registered Today</span>
            <Clock size={16} color="#0891b2" />
          </div>
          <div className="plt-summary-count" style={{ color: '#0891b2' }}>
            {loadingSummary ? '...' : summary.registeredToday}
          </div>
          <div className="plt-summary-sub">New Intakes Today</div>
        </div>
      </div>

      {/* ─── 3. SEARCH & ADVANCED FILTER CARD ─────────────────────── */}
      <div className="plt-filter-card">
        <div className="plt-filter-row-top">
          {/* Universal Search Box with Debouncing */}
          <div className="plt-search-box">
            <Search size={16} className="plt-search-icon" />
            <input
              type="text"
              placeholder="Search by Patient ID, Name, Phone, Email, National ID..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="plt-search-input"
            />
          </div>

          {/* Quick Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="plt-filter-select"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="admitted">Admitted</option>
            <option value="discharged">Discharged</option>
            <option value="transferred">Transferred</option>
            <option value="referred">Referred</option>
            <option value="archived">Archived</option>
          </select>

          {/* Gender Filter */}
          <select
            value={genderFilter}
            onChange={(e) => {
              setGenderFilter(e.target.value);
              setPage(1);
            }}
            className="plt-filter-select"
          >
            <option value="">All Genders</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>

          {/* Toggle Advanced Filters Button */}
          <button
            type="button"
            onClick={() => setShowAdvancedFilters((prev) => !prev)}
            className={`btn btn--sm ${showAdvancedFilters ? 'btn--primary' : 'btn--outline'}`}
            style={{ height: '40px' }}
          >
            <SlidersHorizontal size={14} />
            <span>{showAdvancedFilters ? 'Hide Filters' : 'More Filters'}</span>
          </button>

          {/* Clear Filters Button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="btn btn--outline btn--sm"
              style={{ height: '40px', color: '#dc2626', borderColor: '#fca5a5' }}
            >
              <X size={14} />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* Collapsible Advanced Filters */}
        {showAdvancedFilters && (
          <div className="plt-filter-row-advanced">
            {/* Blood Group */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b' }}>BLOOD GROUP</label>
              <select
                value={bloodFilter}
                onChange={(e) => {
                  setBloodFilter(e.target.value);
                  setPage(1);
                }}
                className="plt-filter-select"
              >
                <option value="">All Blood Groups</option>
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

            {/* Registration Start Date */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b' }}>REGISTERED FROM</label>
              <input
                type="date"
                value={startDateFilter}
                onChange={(e) => {
                  setStartDateFilter(e.target.value);
                  setPage(1);
                }}
                className="plt-date-input"
              />
            </div>

            {/* Registration End Date */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b' }}>REGISTERED TO</label>
              <input
                type="date"
                value={endDateFilter}
                onChange={(e) => {
                  setEndDateFilter(e.target.value);
                  setPage(1);
                }}
                className="plt-date-input"
              />
            </div>

            {/* Sort Field */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b' }}>SORT BY</label>
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
                className="plt-filter-select"
              >
                <option value="createdAt">Registration Date</option>
                <option value="name">Patient Name</option>
                <option value="patientId">Patient ID</option>
                <option value="dateOfBirth">Age / DOB</option>
              </select>
            </div>

            {/* Sort Order */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b' }}>DIRECTION</label>
              <select
                value={sortOrder}
                onChange={(e) => {
                  setSortOrder(e.target.value);
                  setPage(1);
                }}
                className="plt-filter-select"
              >
                <option value="desc">Descending (Newest / Z-A)</option>
                <option value="asc">Ascending (Oldest / A-Z)</option>
              </select>
            </div>

            {/* Records per page */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b' }}>PER PAGE</label>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="plt-filter-select"
              >
                <option value={10}>10 records</option>
                <option value={25}>25 records</option>
                <option value={50}>50 records</option>
                <option value={100}>100 records</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Error alert banner */}
      {error && (
        <div className="alert alert--danger">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ─── 4. PATIENT DIRECTORY TABLE ────────────────────────────── */}
      <div className="plt-table-card">
        {loading ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={26} className="spin-icon" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
            <p style={{ margin: 0, fontWeight: 600 }}>Loading patient records from hospital database...</p>
          </div>
        ) : patients.length === 0 ? (
          <div style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
            <Users size={40} style={{ color: '#cbd5e1', margin: '0 auto 0.85rem' }} />
            <h3 style={{ margin: '0 0 0.5rem', color: 'var(--text-primary)', fontSize: '1.1rem', fontWeight: 700 }}>
              No matching patient records found
            </h3>
            <p style={{ margin: '0 0 1.25rem', color: '#64748b', fontSize: '0.85rem' }}>
              {hasActiveFilters
                ? 'Try clearing or relaxing your search keywords and filter criteria.'
                : 'There are no patient records registered in the system yet.'}
            </p>
            {hasActiveFilters ? (
              <button onClick={handleClearFilters} className="btn btn--outline btn--sm">
                Clear Filters
              </button>
            ) : (
              <button onClick={() => onNavigateTab('register-patient')} className="btn btn--primary btn--sm">
                + Register First Patient
              </button>
            )}
          </div>
        ) : (
          <table className="plt-table">
            <thead>
              <tr>
                <th>Patient ID</th>
                <th>Patient Name</th>
                <th>Age / Gender</th>
                <th>Primary Contact</th>
                <th>Blood Group</th>
                <th>Verification</th>
                <th>Status</th>
                <th>Branch</th>
                <th style={{ textAlign: 'right' }}>Front Desk Actions</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => {
                const statusClass = (p.status || p.patientStatus || 'active').toLowerCase();
                const isVerified = Boolean(p.isVerified || p.identityVerification?.isVerified);

                return (
                  <tr key={p.id || p._id}>
                    {/* Patient ID */}
                    <td>
                      <div
                        className="plt-id-badge"
                        onClick={() => handleOpenDetails(p.id || p._id, 'slip')}
                        title="Click to view ID slip & Barcode"
                      >
                        <span>{p.patientId}</span>
                        <Copy
                          size={11}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopy(p.patientId, p.patientId);
                          }}
                        />
                      </div>
                      {copiedField === p.patientId && (
                        <div style={{ fontSize: '0.65rem', color: '#16a34a', fontWeight: 600, marginTop: '2px' }}>
                          Copied!
                        </div>
                      )}
                    </td>

                    {/* Patient Name & Avatar */}
                    <td>
                      <div className="plt-patient-cell">
                        <div className="plt-avatar">
                          {p.firstName?.[0]?.toUpperCase() || 'P'}
                        </div>
                        <div>
                          <div
                            className="plt-patient-name"
                            style={{ cursor: 'pointer' }}
                            onClick={() => handleOpenDetails(p.id || p._id, 'demographics')}
                          >
                            {p.name}
                          </div>
                          <div className="plt-patient-sub">
                            <Mail size={11} />
                            <span>{p.email || 'No email provided'}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Age / Gender */}
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.age}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{p.gender}</div>
                    </td>

                    {/* Contact Phone */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Phone size={12} style={{ color: '#0891b2' }} />
                        <span style={{ fontWeight: 600 }}>{p.phone}</span>
                      </div>
                      {p.alternatePhone && (
                        <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '2px' }}>
                          Alt: {p.alternatePhone}
                        </div>
                      )}
                    </td>

                    {/* Blood Group */}
                    <td>
                      <span
                        style={{
                          background: '#fee2e2',
                          color: '#991b1b',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.2rem 0.5rem',
                          borderRadius: '4px',
                        }}
                      >
                        {p.bloodGroup || 'Unknown'}
                      </span>
                    </td>

                    {/* Identity Verification */}
                    <td>
                      {isVerified ? (
                        <span className="plt-verify-pill verified" title="Verified by Front Desk Staff">
                          <ShieldCheck size={12} />
                          <span>Verified</span>
                        </span>
                      ) : (
                        <span
                          className="plt-verify-pill unverified"
                          style={{ cursor: 'pointer' }}
                          onClick={() => handleOpenVerifyModal(p)}
                          title="Click to Verify Identity"
                        >
                          <ShieldAlert size={12} />
                          <span>Pending</span>
                        </span>
                      )}
                    </td>

                    {/* Patient Status */}
                    <td>
                      <span
                        className={`plt-status-badge ${statusClass}`}
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleOpenStatusModal(p)}
                        title="Click to change status"
                      >
                        {p.status || p.patientStatus || 'Active'}
                      </span>
                      {p.activeAdmission && (
                        <div style={{ fontSize: '0.68rem', color: '#dc2626', fontWeight: 600, marginTop: '2px' }}>
                          {p.activeAdmission.ward} ({p.activeAdmission.bed})
                        </div>
                      )}
                    </td>

                    {/* Hospital Branch */}
                    <td>
                      <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600 }}>
                        {p.hospitalBranch || 'MAIN-01'}
                      </span>
                    </td>

                    {/* Actions */}
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => handleOpenDetails(p.id || p._id, 'demographics')}
                          className="btn btn--outline btn--sm"
                          style={{ padding: '0.25rem 0.55rem', fontSize: '0.75rem' }}
                          title="View Comprehensive Profile"
                        >
                          <Eye size={13} />
                          <span>Profile</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(p)}
                          className="btn btn--outline btn--sm"
                          style={{ padding: '0.25rem 0.45rem', fontSize: '0.75rem' }}
                          title="Edit Permitted Info"
                        >
                          <Edit size={13} />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenBookAppointment) onOpenBookAppointment(p);
                            else if (onSelectPatient) {
                              onSelectPatient(p);
                              onNavigateTab('appointments');
                            } else {
                              onNavigateTab('appointments');
                            }
                          }}
                          className="btn btn--primary btn--sm"
                          style={{ padding: '0.25rem 0.55rem', fontSize: '0.75rem' }}
                          title="Book Visit"
                        >
                          <Calendar size={13} />
                          <span>Book</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* ─── 5. PAGINATION BAR ───────────────────────────────────── */}
        <div className="plt-pagination">
          <div>
            Showing <strong>{patients.length}</strong> of <strong>{pagination.total}</strong> registered hospital patients
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="btn btn--outline btn--sm"
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>

            <span style={{ fontWeight: 600, padding: '0 0.5rem' }}>
              Page {page} of {pagination.pages || 1}
            </span>

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(pagination.pages || 1, p + 1))}
              disabled={page >= (pagination.pages || 1)}
              className="btn btn--outline btn--sm"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ─── 6. COMPREHENSIVE PATIENT PROFILE MODAL ────────────────── */}
      {selectedPatientId && (
        <div className="plt-modal-backdrop" onClick={handleCloseDetails}>
          <div className="plt-modal" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="plt-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div className="plt-avatar" style={{ width: '46px', height: '46px', fontSize: '1.15rem' }}>
                  {patientDetail?.firstName?.[0]?.toUpperCase() || 'P'}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {patientDetail?.name || 'Patient File'}
                    </h2>
                    <span className={`plt-status-badge ${(patientDetail?.status || 'active').toLowerCase()}`}>
                      {patientDetail?.status || 'Active'}
                    </span>
                    {patientDetail?.identityVerification?.isVerified && (
                      <span className="plt-verify-pill verified">
                        <ShieldCheck size={12} />
                        <span>Verified</span>
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                    Patient ID: <strong style={{ color: '#0891b2' }}>{patientDetail?.patientId}</strong> • Registered on {patientDetail?.registeredAt ? new Date(patientDetail.registeredAt).toLocaleDateString() : '—'} • Branch: {patientDetail?.hospitalBranch || 'MAIN-01'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => handleOpenEditModal(patientDetail)}
                  className="btn btn--outline btn--sm"
                  title="Edit Permitted Information"
                >
                  <Edit size={14} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloseDetails}
                  className="btn btn--outline btn--sm"
                  style={{ borderRadius: '50%', width: '32px', height: '32px', padding: 0 }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="plt-modal-body">
              {detailLoading ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={24} className="spin-icon" style={{ margin: '0 auto 0.5rem', color: '#0891b2' }} />
                  <p>Loading comprehensive patient profile & records...</p>
                </div>
              ) : patientDetail ? (
                <div>
                  {/* Tab Navigation */}
                  <div className="plt-profile-tabs">
                    <button
                      type="button"
                      className={`plt-profile-tab-btn ${profileActiveTab === 'demographics' ? 'active' : ''}`}
                      onClick={() => setProfileActiveTab('demographics')}
                    >
                      <Users size={14} />
                      <span>Demographics & Contact</span>
                    </button>

                    <button
                      type="button"
                      className={`plt-profile-tab-btn ${profileActiveTab === 'clinical' ? 'active' : ''}`}
                      onClick={() => setProfileActiveTab('clinical')}
                    >
                      <Heart size={14} />
                      <span>Medical & Clinical</span>
                    </button>

                    <button
                      type="button"
                      className={`plt-profile-tab-btn ${profileActiveTab === 'status' ? 'active' : ''}`}
                      onClick={() => setProfileActiveTab('status')}
                    >
                      <ShieldCheck size={14} />
                      <span>Status & Verification</span>
                    </button>

                    <button
                      type="button"
                      className={`plt-profile-tab-btn ${profileActiveTab === 'timeline' ? 'active' : ''}`}
                      onClick={() => setProfileActiveTab('timeline')}
                    >
                      <Clock size={14} />
                      <span>Activity Timeline</span>
                    </button>

                    <button
                      type="button"
                      className={`plt-profile-tab-btn ${profileActiveTab === 'slip' ? 'active' : ''}`}
                      onClick={() => setProfileActiveTab('slip')}
                    >
                      <Printer size={14} />
                      <span>ID Card & Slip</span>
                    </button>
                  </div>

                  {/* ─── TAB 1: DEMOGRAPHICS & CONTACT ──────────────── */}
                  {profileActiveTab === 'demographics' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                      {/* Personal Info Grid */}
                      <div>
                        <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                          Personal Information
                        </h4>
                        <div className="plt-details-grid">
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">FULL NAME</span>
                            <span className="plt-detail-val">{patientDetail.name}</span>
                          </div>
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">DATE OF BIRTH / AGE</span>
                            <span className="plt-detail-val">
                              {patientDetail.dateOfBirth ? new Date(patientDetail.dateOfBirth).toLocaleDateString() : '—'} ({patientDetail.age})
                            </span>
                          </div>
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">GENDER</span>
                            <span className="plt-detail-val" style={{ textTransform: 'capitalize' }}>
                              {patientDetail.gender || 'Not specified'}
                            </span>
                          </div>
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">BLOOD GROUP</span>
                            <span className="plt-detail-val" style={{ color: '#dc2626' }}>
                              {patientDetail.bloodGroup || 'Unknown'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Contact Info Grid */}
                      <div>
                        <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                          Contact & Address
                        </h4>
                        <div className="plt-details-grid">
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">PRIMARY PHONE</span>
                            <span className="plt-detail-val">{patientDetail.phone}</span>
                          </div>
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">ALTERNATE PHONE</span>
                            <span className="plt-detail-val">{patientDetail.alternatePhone || 'None'}</span>
                          </div>
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">EMAIL ADDRESS</span>
                            <span className="plt-detail-val">{patientDetail.email || 'None'}</span>
                          </div>
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">RESIDENTIAL ADDRESS</span>
                            <span className="plt-detail-val">
                              {[
                                patientDetail.address?.street,
                                patientDetail.address?.line2,
                                patientDetail.address?.city,
                                patientDetail.address?.state,
                                patientDetail.address?.postalCode,
                                patientDetail.address?.country,
                              ]
                                .filter(Boolean)
                                .join(', ') || 'No address on file'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Emergency Contact & Identification */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                        {/* Emergency Contact Card */}
                        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '1rem' }}>
                          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                            Emergency Contact
                          </div>
                          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#14532d' }}>
                            {patientDetail.emergencyContact?.name || 'No contact designated'}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#166534', marginTop: '2px' }}>
                            Relationship: {patientDetail.emergencyContact?.relation || '—'}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#166534', marginTop: '2px' }}>
                            Phone: <strong>{patientDetail.emergencyContact?.phone || '—'}</strong>
                          </div>
                        </div>

                        {/* Identification Info Card */}
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                              Identification Document
                            </div>
                            <button
                              type="button"
                              onClick={() => setUnmaskId((prev) => !prev)}
                              className="btn btn--outline btn--sm"
                              style={{ padding: '0.15rem 0.45rem', fontSize: '0.7rem' }}
                              title="Toggle masking"
                            >
                              {unmaskId ? <Lock size={12} /> : <Unlock size={12} />}
                              <span>{unmaskId ? 'Mask' : 'Unmask'}</span>
                            </button>
                          </div>
                          <div style={{ fontSize: '0.82rem', color: '#334155' }}>
                            Type: <strong>{patientDetail.identification?.type || 'National ID'}</strong>
                          </div>
                          <div style={{ fontSize: '0.85rem', color: '#0f172a', fontWeight: 700, marginTop: '2px' }}>
                            Number: {unmaskId ? (patientDetail.identification?.number || '—') : (patientDetail.identification?.maskedNumber || '—')}
                          </div>
                          <div style={{ marginTop: '0.5rem' }}>
                            {patientDetail.identityVerification?.isVerified ? (
                              <span className="plt-verify-pill verified">
                                <ShieldCheck size={12} />
                                <span>Verified by {patientDetail.identityVerification.verifierName || 'Staff'}</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenVerifyModal(patientDetail)}
                                className="btn btn--primary btn--sm"
                                style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                              >
                                <ShieldCheck size={12} />
                                <span>Verify Identity Now</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Insurance Information */}
                      <div>
                        <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                          Insurance & Coverage
                        </h4>
                        <div className="plt-details-grid">
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">PROVIDER</span>
                            <span className="plt-detail-val">{patientDetail.insurance?.provider || 'Self-Pay / None'}</span>
                          </div>
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">POLICY NUMBER</span>
                            <span className="plt-detail-val">{patientDetail.insurance?.policyNumber || '—'}</span>
                          </div>
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">MEMBER / SUBSCRIBER ID</span>
                            <span className="plt-detail-val">{patientDetail.insurance?.memberId || '—'}</span>
                          </div>
                          <div className="plt-detail-item">
                            <span className="plt-detail-label">POLICY HOLDER</span>
                            <span className="plt-detail-val">{patientDetail.insurance?.policyHolderName || 'Self'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ─── TAB 2: MEDICAL & CLINICAL RECORDS ──────────── */}
                  {profileActiveTab === 'clinical' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                      {/* Allergies & Chronic Conditions */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '1rem' }}>
                          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#991b1b', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                            Known Allergies
                          </div>
                          <div style={{ fontSize: '0.85rem', color: '#7f1d1d', fontWeight: 600 }}>
                            {patientDetail.allergies?.length ? patientDetail.allergies.join(', ') : 'No known allergies recorded'}
                          </div>
                        </div>

                        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '1rem' }}>
                          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#92400e', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                            Chronic Conditions & Current Meds
                          </div>
                          <div style={{ fontSize: '0.82rem', color: '#78350f' }}>
                            <strong>Conditions:</strong> {patientDetail.medicalHistory?.chronicConditions?.length ? patientDetail.medicalHistory.chronicConditions.join(', ') : 'None listed'}
                          </div>
                          <div style={{ fontSize: '0.82rem', color: '#78350f', marginTop: '2px' }}>
                            <strong>Medications:</strong> {patientDetail.medicalHistory?.currentMedications || 'None recorded'}
                          </div>
                        </div>
                      </div>

                      {/* Appointments & Consultations */}
                      <div>
                        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                          Recent Appointments & Consultations ({patientDetail.appointments?.length || 0})
                        </h4>
                        {!patientDetail.appointments?.length ? (
                          <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>No recorded outpatient visits yet.</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            {patientDetail.appointments.map((a) => (
                              <div
                                key={a.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '0.65rem 0.85rem',
                                  background: '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '8px',
                                  fontSize: '0.8rem',
                                }}
                              >
                                <div>
                                  <strong>{a.doctorName}</strong> ({a.department || 'General Medicine'})
                                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                    {new Date(a.appointmentDate).toLocaleDateString()} at {a.appointmentTime} • {a.reason || 'Regular Consultation'}
                                  </div>
                                </div>
                                <span className={`plt-status-badge ${a.status?.toLowerCase().replace(/\s+/g, '')}`}>
                                  {a.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Prescriptions */}
                      <div>
                        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                          Prescriptions ({patientDetail.prescriptions?.length || 0})
                        </h4>
                        {!patientDetail.prescriptions?.length ? (
                          <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>No active or past prescriptions on file.</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            {patientDetail.prescriptions.map((pr) => (
                              <div
                                key={pr.id}
                                style={{
                                  padding: '0.65rem 0.85rem',
                                  background: '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '8px',
                                  fontSize: '0.8rem',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                  <strong>{pr.doctorName}</strong>
                                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                    {new Date(pr.prescriptionDate).toLocaleDateString()}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#0891b2', fontWeight: 600 }}>
                                  Diagnosis: {pr.diagnosis || 'Clinical evaluation'}
                                </div>
                                {pr.medications?.length > 0 && (
                                  <div style={{ marginTop: '0.35rem', fontSize: '0.75rem', color: '#334155' }}>
                                    {pr.medications.map((m, idx) => (
                                      <span key={idx} style={{ marginRight: '0.65rem' }}>
                                        • {m.name} ({m.dosage}) - {m.frequency}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Inpatient Admissions */}
                      <div>
                        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                          Inpatient Ward Admissions ({patientDetail.admissions?.length || 0})
                        </h4>
                        {!patientDetail.admissions?.length ? (
                          <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>No inpatient admission history.</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            {patientDetail.admissions.map((adm) => (
                              <div
                                key={adm.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '0.65rem 0.85rem',
                                  background: '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '8px',
                                  fontSize: '0.8rem',
                                }}
                              >
                                <div>
                                  <strong>{adm.ward}</strong> — {adm.room} ({adm.bed})
                                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                    Admitted: {new Date(adm.admissionDate).toLocaleDateString()}
                                    {adm.dischargeDate && ` • Discharged: ${new Date(adm.dischargeDate).toLocaleDateString()}`}
                                    {` • Attending: ${adm.doctorName}`}
                                  </div>
                                </div>
                                <span className={`plt-status-badge ${adm.status?.toLowerCase()}`}>
                                  {adm.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Lab & Radiology Records */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                        <div>
                          <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                            Diagnostic Lab Tests ({patientDetail.labReports?.length || 0})
                          </h4>
                          {!patientDetail.labReports?.length ? (
                            <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>No laboratory orders recorded.</p>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                              {patientDetail.labReports.map((lr) => (
                                <div
                                  key={lr.id}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    padding: '0.45rem 0.65rem',
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                    fontSize: '0.75rem',
                                  }}
                                >
                                  <div>
                                    <strong>{lr.testName}</strong>
                                    <div style={{ color: '#64748b', fontSize: '0.68rem' }}>{lr.category}</div>
                                  </div>
                                  <span className="badge badge--outline" style={{ fontSize: '0.68rem' }}>
                                    {lr.status}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                            Radiology & Imaging ({patientDetail.radiologyReports?.length || 0})
                          </h4>
                          {!patientDetail.radiologyReports?.length ? (
                            <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>No radiology studies recorded.</p>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                              {patientDetail.radiologyReports.map((rr) => (
                                <div
                                  key={rr.id}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    padding: '0.45rem 0.65rem',
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                    fontSize: '0.75rem',
                                  }}
                                >
                                  <div>
                                    <strong>{rr.modality} - {rr.procedureName}</strong>
                                    <div style={{ color: '#64748b', fontSize: '0.68rem' }}>{rr.impression || 'Imaging order'}</div>
                                  </div>
                                  <span className="badge badge--outline" style={{ fontSize: '0.68rem' }}>
                                    {rr.status}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Invoices & Bills */}
                      <div>
                        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                          Billing & Payments ({patientDetail.bills?.length || 0})
                        </h4>
                        {!patientDetail.bills?.length ? (
                          <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>No billing invoices on record.</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            {patientDetail.bills.map((b) => (
                              <div
                                key={b.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '0.6rem 0.85rem',
                                  background: '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '8px',
                                  fontSize: '0.8rem',
                                }}
                              >
                                <div>
                                  <strong>Invoice #{b.invoiceNumber || String(b.id).slice(-4)}</strong>
                                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                    Date: {new Date(b.billDate).toLocaleDateString()} • Total: ${b.totalAmount} (Paid: ${b.paidAmount})
                                  </div>
                                </div>
                                <span
                                  className={`badge ${b.paymentStatus === 'Paid' ? 'badge--success' : 'badge--warning'}`}
                                  style={{ fontSize: '0.7rem' }}
                                >
                                  {b.paymentStatus}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ─── TAB 3: STATUS & VERIFICATION ───────────────── */}
                  {profileActiveTab === 'status' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                      {/* Identity Verification Status Card */}
                      <div
                        style={{
                          background: patientDetail.identityVerification?.isVerified ? '#f0fdf4' : '#fffbeb',
                          border: `1px solid ${patientDetail.identityVerification?.isVerified ? '#bbf7d0' : '#fde68a'}`,
                          borderRadius: '10px',
                          padding: '1.15rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                            {patientDetail.identityVerification?.isVerified ? (
                              <ShieldCheck size={24} color="#16a34a" />
                            ) : (
                              <ShieldAlert size={24} color="#d97706" />
                            )}
                            <div>
                              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                                {patientDetail.identityVerification?.isVerified
                                  ? 'Identity Formally Verified'
                                  : 'Pending Front-Desk Identity Verification'}
                              </h4>
                              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#475569' }}>
                                {patientDetail.identityVerification?.isVerified
                                  ? `Verified on ${new Date(patientDetail.identityVerification.verifiedAt).toLocaleDateString()} by ${patientDetail.identityVerification.verifierName || 'Authorized Staff'}`
                                  : 'Patient physical ID document has not been verified yet.'}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenVerifyModal(patientDetail)}
                            className="btn btn--primary btn--sm"
                          >
                            <ShieldCheck size={14} />
                            <span>{patientDetail.identityVerification?.isVerified ? 'Re-Verify' : 'Verify Identity'}</span>
                          </button>
                        </div>

                        {patientDetail.identityVerification?.notes && (
                          <div style={{ marginTop: '0.65rem', fontSize: '0.78rem', color: '#334155', fontStyle: 'italic' }}>
                            Notes: &ldquo;{patientDetail.identityVerification.notes}&rdquo;
                          </div>
                        )}
                      </div>

                      {/* Current Patient Status & Change Action */}
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.15rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                          <div>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                              Current Patient Status
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '4px' }}>
                              <span className={`plt-status-badge ${(patientDetail.status || 'active').toLowerCase()}`} style={{ fontSize: '0.85rem' }}>
                                {patientDetail.status || 'Active'}
                              </span>
                              {patientDetail.activeAdmission && (
                                <span style={{ fontSize: '0.78rem', color: '#dc2626', fontWeight: 600 }}>
                                  (Admitted in {patientDetail.activeAdmission.ward} — {patientDetail.activeAdmission.room})
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenStatusModal(patientDetail)}
                            className="btn btn--outline btn--sm"
                          >
                            <UserCheck size={14} />
                            <span>Update Status</span>
                          </button>
                        </div>

                        {/* Status Transition History */}
                        <div style={{ marginTop: '1rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
                          <h5 style={{ margin: '0 0 0.5rem', fontSize: '0.8rem', fontWeight: 700, color: '#475569' }}>
                            Status Audit History ({patientDetail.statusHistory?.length || 0})
                          </h5>
                          {!patientDetail.statusHistory?.length ? (
                            <p style={{ margin: 0, fontSize: '0.75rem', color: '#94a3b8' }}>No recorded status transitions yet.</p>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                              {patientDetail.statusHistory.map((sh, idx) => (
                                <div
                                  key={idx}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    fontSize: '0.75rem',
                                    padding: '0.4rem 0.65rem',
                                    background: '#ffffff',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                  }}
                                >
                                  <div>
                                    <strong style={{ textTransform: 'capitalize' }}>{sh.status}</strong> — {sh.reason || 'Status update'}
                                    <div style={{ fontSize: '0.68rem', color: '#64748b' }}>By {sh.changerName || 'Staff'}</div>
                                  </div>
                                  <span style={{ color: '#64748b' }}>
                                    {new Date(sh.changedAt).toLocaleDateString()} {new Date(sh.changedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ─── TAB 4: CHRONOLOGICAL ACTIVITY TIMELINE ──────── */}
                  {profileActiveTab === 'timeline' && (
                    <div>
                      <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                        Chronological Patient Lifecycle Timeline ({patientDetail.timeline?.length || 0})
                      </h4>
                      {!patientDetail.timeline?.length ? (
                        <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>No recorded events yet.</p>
                      ) : (
                        <div className="plt-timeline">
                          {patientDetail.timeline.map((event, idx) => (
                            <div key={idx} className="plt-timeline-node">
                              <div className="plt-timeline-dot" />
                              <div className="plt-timeline-title">
                                <span>{event.activityType}</span>
                                {event.referenceId && (
                                  <span className="badge badge--outline" style={{ fontSize: '0.68rem' }}>
                                    {event.referenceId}
                                  </span>
                                )}
                              </div>
                              <div className="plt-timeline-time">
                                {new Date(event.timestamp).toLocaleDateString()} at{' '}
                                {new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                {event.staff && ` • By ${event.staff}`}
                              </div>
                              {event.notes && (
                                <div className="plt-timeline-desc">
                                  {event.notes}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ─── TAB 5: ID CARD & PRINTABLE SLIP ────────────── */}
                  {profileActiveTab === 'slip' && (
                    <div style={{ textAlign: 'center' }}>
                      <div className="plt-print-card">
                        <div style={{ borderBottom: '2px solid #0891b2', paddingBottom: '0.75rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ textAlign: 'left' }}>
                            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0891b2' }}>
                              HOSPITAL MANAGEMENT SYSTEM
                            </h3>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                              Reception & Front Desk • Patient Identification Slip
                            </div>
                          </div>
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, background: '#ecfeff', color: '#0891b2', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
                            {patientDetail.hospitalBranch || 'MAIN-01'}
                          </div>
                        </div>

                        {/* Barcode graphic */}
                        <div style={{ marginBottom: '1rem' }}>
                          <BarcodeGraphic value={patientDetail.patientId} />
                        </div>

                        {/* Middle details & QR code */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', textAlign: 'left', marginBottom: '1.25rem', gap: '1rem' }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                              {patientDetail.name}
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '2px' }}>
                              ID: <strong style={{ color: '#0891b2' }}>{patientDetail.patientId}</strong>
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                              Age / Gender: <strong>{patientDetail.age} / {patientDetail.gender}</strong>
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                              Blood Group: <strong style={{ color: '#dc2626' }}>{patientDetail.bloodGroup}</strong>
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                              Phone: <strong>{patientDetail.phone}</strong>
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                              Registered: {new Date(patientDetail.registeredAt).toLocaleDateString()}
                            </div>
                          </div>

                          <div style={{ padding: '0.5rem', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#ffffff' }}>
                            <QRCodeGraphic
                              text={JSON.stringify({
                                id: patientDetail.patientId,
                                n: patientDetail.name,
                                b: patientDetail.bloodGroup,
                                p: patientDetail.phone,
                              })}
                              size={100}
                            />
                          </div>
                        </div>

                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', borderTop: '1px solid #e2e8f0', paddingTop: '0.65rem' }}>
                          Please present this identification slip at outpatient consultation desks, laboratory sampling, and billing counters.
                        </div>
                      </div>

                      <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
                        <button
                          type="button"
                          onClick={handlePrintSlip}
                          className="btn btn--primary btn--sm"
                        >
                          <Printer size={15} />
                          <span>Print Patient Slip</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="plt-modal-footer">
              <button
                type="button"
                onClick={() => {
                  handleCloseDetails();
                  if (onOpenBookAppointment) onOpenBookAppointment(patientDetail);
                  else if (onSelectPatient) {
                    onSelectPatient(patientDetail);
                    onNavigateTab('appointments');
                  } else {
                    onNavigateTab('appointments');
                  }
                }}
                className="btn btn--primary btn--sm"
              >
                <Calendar size={14} />
                <span>Book Appointment</span>
              </button>

              <button type="button" onClick={handleCloseDetails} className="btn btn--outline btn--sm">
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 7. FRONT-DESK IDENTITY VERIFICATION MODAL ─────────────── */}
      {verifyingPatient && (
        <div className="plt-modal-backdrop" onClick={handleCloseVerifyModal}>
          <div className="plt-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="plt-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <ShieldCheck size={20} color="#0891b2" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                  Verify Patient Identity
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseVerifyModal}
                className="btn btn--outline btn--sm"
                style={{ borderRadius: '50%', width: '30px', height: '30px', padding: 0 }}
              >
                <X size={15} />
              </button>
            </div>

            <div className="plt-modal-body">
              {verificationSuccess ? (
                <div style={{ padding: '1.5rem', textAlign: 'center' }}>
                  <CheckCircle2 size={36} color="#16a34a" style={{ margin: '0 auto 0.65rem' }} />
                  <h4 style={{ margin: 0, color: '#16a34a', fontWeight: 800 }}>{verificationSuccess}</h4>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.85rem', fontSize: '0.82rem' }}>
                    <div>Patient: <strong>{verifyingPatient.name}</strong></div>
                    <div>Patient ID: <strong style={{ color: '#0891b2' }}>{verifyingPatient.patientId}</strong></div>
                    <div>Registered ID: <strong>{verifyingPatient.identification?.type || 'ID'}</strong> ({verifyingPatient.identification?.maskedNumber || '—'})</div>
                  </div>

                  <div>
                    <label className="form-label">Verification Inspection Method</label>
                    <select
                      value={verificationMethod}
                      onChange={(e) => setVerificationMethod(e.target.value)}
                      className="form-input"
                    >
                      <option value="Physical Driver License Inspection">Physical Driver License Inspection</option>
                      <option value="Physical Passport Inspection">Physical Passport Inspection</option>
                      <option value="National Identity Card Verification">National Identity Card Verification</option>
                      <option value="State Issued Healthcare Card Inspection">State Issued Healthcare Card Inspection</option>
                      <option value="Biometric Verification">Biometric Thumbprint Verification</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Front Desk Verification Notes (Optional)</label>
                    <textarea
                      rows={3}
                      placeholder="e.g. Inspected physical document; photo, name, and DOB match registered file."
                      value={verificationNotes}
                      onChange={(e) => setVerificationNotes(e.target.value)}
                      className="form-input"
                    />
                  </div>
                </div>
              )}
            </div>

            {!verificationSuccess && (
              <div className="plt-modal-footer">
                <button
                  type="button"
                  onClick={handleConfirmVerification}
                  disabled={verificationLoading}
                  className="btn btn--primary btn--sm"
                >
                  <ShieldCheck size={14} />
                  <span>{verificationLoading ? 'Recording...' : 'Confirm Identity Verified'}</span>
                </button>
                <button type="button" onClick={handleCloseVerifyModal} className="btn btn--outline btn--sm">
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── 8. PATIENT STATUS MANAGEMENT MODAL ────────────────────── */}
      {statusChangePatient && (
        <div className="plt-modal-backdrop" onClick={handleCloseStatusModal}>
          <div className="plt-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="plt-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <UserCheck size={20} color="#0891b2" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                  Update Patient Status
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseStatusModal}
                className="btn btn--outline btn--sm"
                style={{ borderRadius: '50%', width: '30px', height: '30px', padding: 0 }}
              >
                <X size={15} />
              </button>
            </div>

            <div className="plt-modal-body">
              {statusChangeError && (
                <div className="alert alert--danger" style={{ marginBottom: '1rem' }}>
                  <AlertCircle size={15} />
                  <span>{statusChangeError}</span>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.85rem', fontSize: '0.82rem' }}>
                  <div>Patient: <strong>{statusChangePatient.name}</strong> ({statusChangePatient.patientId})</div>
                  <div>Current Status: <strong style={{ textTransform: 'capitalize' }}>{statusChangePatient.status || 'Active'}</strong></div>
                </div>

                <div>
                  <label className="form-label">Target Operational Status</label>
                  <select
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value)}
                    className="form-input"
                  >
                    <option value="active">Active (Outpatient Care)</option>
                    <option value="admitted">Admitted (Requires IPD Admission Record)</option>
                    <option value="discharged">Discharged</option>
                    <option value="transferred">Transferred (Requires Destination Note)</option>
                    <option value="referred">Referred (Requires Specialist Note)</option>
                    <option value="archived">Archived (Inactivate Account)</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">
                    {targetStatus === 'transferred' || targetStatus === 'referred'
                      ? 'Reason / Transfer Destination (Required)'
                      : 'Reason for Status Transition (Optional)'}
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Enter administrative or clinical handover justification..."
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>
            </div>

            <div className="plt-modal-footer">
              <button
                type="button"
                onClick={handleConfirmStatusChange}
                disabled={statusChangeLoading}
                className="btn btn--primary btn--sm"
              >
                <UserCheck size={14} />
                <span>{statusChangeLoading ? 'Updating...' : 'Save Status Update'}</span>
              </button>
              <button type="button" onClick={handleCloseStatusModal} className="btn btn--outline btn--sm">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 9. EDIT PERMITTED PATIENT INFORMATION MODAL ───────────── */}
      {editingPatient && (
        <div className="plt-modal-backdrop" onClick={handleCloseEditModal}>
          <div className="plt-modal" style={{ maxWidth: '780px' }} onClick={(e) => e.stopPropagation()}>
            <div className="plt-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Edit size={20} color="#0891b2" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                    Edit Permitted Patient Information
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Patient ID: <strong style={{ color: '#0891b2' }}>{editingPatient.patientId}</strong> (Protected System Identifier)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseEditModal}
                className="btn btn--outline btn--sm"
                style={{ borderRadius: '50%', width: '30px', height: '30px', padding: 0 }}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSavePatientEdit}>
              <div className="plt-modal-body">
                {editError && (
                  <div className="alert alert--danger" style={{ marginBottom: '1rem' }}>
                    <AlertCircle size={15} />
                    <span>{editError}</span>
                  </div>
                )}
                {editSuccess && (
                  <div className="alert alert--success" style={{ marginBottom: '1rem' }}>
                    <CheckCircle2 size={15} />
                    <span>{editSuccess}</span>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Name Fields */}
                  <div>
                    <h5 style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                      Patient Legal Name
                    </h5>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                      <div>
                        <label className="form-label">First Name *</label>
                        <input
                          type="text"
                          required
                          value={editFormData.firstName || ''}
                          onChange={(e) => handleEditInputChange('firstName', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Middle Name</label>
                        <input
                          type="text"
                          value={editFormData.middleName || ''}
                          onChange={(e) => handleEditInputChange('middleName', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Last Name</label>
                        <input
                          type="text"
                          value={editFormData.lastName || ''}
                          onChange={(e) => handleEditInputChange('lastName', e.target.value)}
                          className="form-input"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Demographics */}
                  <div>
                    <h5 style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                      Demographics
                    </h5>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                      <div>
                        <label className="form-label">Date of Birth</label>
                        <input
                          type="date"
                          value={editFormData.dateOfBirth || ''}
                          onChange={(e) => handleEditInputChange('dateOfBirth', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Gender</label>
                        <select
                          value={editFormData.gender || 'male'}
                          onChange={(e) => handleEditInputChange('gender', e.target.value)}
                          className="form-input"
                        >
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="form-label">Blood Group</label>
                        <select
                          value={editFormData.bloodGroup || 'Unknown'}
                          onChange={(e) => handleEditInputChange('bloodGroup', e.target.value)}
                          className="form-input"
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
                    </div>
                  </div>

                  {/* Contact Info */}
                  <div>
                    <h5 style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                      Contact Channels
                    </h5>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                      <div>
                        <label className="form-label">Primary Mobile *</label>
                        <input
                          type="text"
                          required
                          value={editFormData.phone || ''}
                          onChange={(e) => handleEditInputChange('phone', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Alternate Phone</label>
                        <input
                          type="text"
                          value={editFormData.alternatePhone || ''}
                          onChange={(e) => handleEditInputChange('alternatePhone', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Email Address</label>
                        <input
                          type="email"
                          value={editFormData.email || ''}
                          onChange={(e) => handleEditInputChange('email', e.target.value)}
                          className="form-input"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Address */}
                  <div>
                    <h5 style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                      Residential Address
                    </h5>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', marginBottom: '0.75rem' }}>
                      <div>
                        <label className="form-label">Street Address</label>
                        <input
                          type="text"
                          value={editFormData.address?.street || ''}
                          onChange={(e) => handleEditInputChange('address.street', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Apartment / Suite</label>
                        <input
                          type="text"
                          value={editFormData.address?.line2 || ''}
                          onChange={(e) => handleEditInputChange('address.line2', e.target.value)}
                          className="form-input"
                        />
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem' }}>
                      <div>
                        <label className="form-label">City</label>
                        <input
                          type="text"
                          value={editFormData.address?.city || ''}
                          onChange={(e) => handleEditInputChange('address.city', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">State</label>
                        <input
                          type="text"
                          value={editFormData.address?.state || ''}
                          onChange={(e) => handleEditInputChange('address.state', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Postal Code</label>
                        <input
                          type="text"
                          value={editFormData.address?.postalCode || ''}
                          onChange={(e) => handleEditInputChange('address.postalCode', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Country</label>
                        <input
                          type="text"
                          value={editFormData.address?.country || 'USA'}
                          onChange={(e) => handleEditInputChange('address.country', e.target.value)}
                          className="form-input"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Emergency Contact */}
                  <div>
                    <h5 style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                      Emergency Contact
                    </h5>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                      <div>
                        <label className="form-label">Contact Name</label>
                        <input
                          type="text"
                          value={editFormData.emergencyContact?.name || ''}
                          onChange={(e) => handleEditInputChange('emergencyContact.name', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Relationship</label>
                        <input
                          type="text"
                          value={editFormData.emergencyContact?.relation || ''}
                          onChange={(e) => handleEditInputChange('emergencyContact.relation', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Contact Phone</label>
                        <input
                          type="text"
                          value={editFormData.emergencyContact?.phone || ''}
                          onChange={(e) => handleEditInputChange('emergencyContact.phone', e.target.value)}
                          className="form-input"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Insurance */}
                  <div>
                    <h5 style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                      Insurance Details
                    </h5>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                      <div>
                        <label className="form-label">Provider Name</label>
                        <input
                          type="text"
                          value={editFormData.insurance?.provider || ''}
                          onChange={(e) => handleEditInputChange('insurance.provider', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Policy Number</label>
                        <input
                          type="text"
                          value={editFormData.insurance?.policyNumber || ''}
                          onChange={(e) => handleEditInputChange('insurance.policyNumber', e.target.value)}
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label className="form-label">Member ID</label>
                        <input
                          type="text"
                          value={editFormData.insurance?.memberId || ''}
                          onChange={(e) => handleEditInputChange('insurance.memberId', e.target.value)}
                          className="form-input"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="plt-modal-footer">
                <button
                  type="submit"
                  disabled={editLoading}
                  className="btn btn--primary btn--sm"
                >
                  <Check size={14} />
                  <span>{editLoading ? 'Saving...' : 'Save Changes'}</span>
                </button>
                <button type="button" onClick={handleCloseEditModal} className="btn btn--outline btn--sm">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
