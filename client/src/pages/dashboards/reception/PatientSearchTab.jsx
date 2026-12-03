/**
 * Reception & Front Desk – Patient Search Tab
 * 
 * Production-ready centralized universal patient directory search:
 * - Real-time multi-criteria search (Patient ID, Name, Phone, Email, National ID, QR/Barcode)
 * - Advanced filters: Status (Active, Admitted, Discharged, Transferred, Referred, Archived), Gender, Blood Group, Department, Date Range
 * - Duplicate record detection and warning banner
 * - Dual view: Desktop tabular view & Mobile card list with responsive pagination
 * - Quick View slide-out Patient Details Drawer organized into 5 comprehensive tabs:
 *   1. Overview & Demographics (Masked ID, Address, Contact)
 *   2. Emergency & Insurance (Provider, Policy #, Emergency Contact)
 *   3. Medical Information (Allergies, History, Confidentiality notice)
 *   4. Chronological Activity Timeline (Appointments, Admissions, Prescriptions, Labs, Radiology, Invoices)
 * - Seamless handoffs to Register Patient, Book Appointment, OPD Slip, Check-In, Inpatient Admission, and Billing Coordination.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  X,
  QrCode,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  Clock,
  User,
  Phone,
  Mail,
  Calendar,
  Ticket,
  LogIn,
  Eye,
  Plus,
  Shield,
  HeartPulse,
  CreditCard,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  Bed,
  Printer,
  ExternalLink,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import './PatientSearchTab.css';

export default function PatientSearchTab({
  onNavigateTab,
  onSelectPatient,
  onOpenBookAppointment,
  user: _user,
}) {
  // ─── 1. Search & Filter State ─────────────────────────────────────
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [bloodGroupFilter, setBloodGroupFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [dateRangeFilter, setDateRangeFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'cards'

  // ─── 2. Data & Status State ───────────────────────────────────────
  const [patients, setPatients] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, pages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [departments, setDepartments] = useState([]);

  // ─── 3. Duplicate Detection State ─────────────────────────────────
  const [duplicateAlert, setDuplicateAlert] = useState(null); // { message, matches: [] }

  // ─── 4. Slide-Out Details Drawer State ────────────────────────────
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [patientDetails, setPatientDetails] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const [drawerTab, setDrawerTab] = useState('overview'); // 'overview' | 'emergency-insurance' | 'medical' | 'timeline'
  const [timelineCategory, setTimelineCategory] = useState('all'); // 'all' | 'appointments' | 'admissions' | 'clinical' | 'billing'

  // ─── 5. Barcode Scanner Simulation Modal ──────────────────────────
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannedCode, setScannedCode] = useState('');

  // ─── 6. Load Department Master Data ───────────────────────────────
  useEffect(() => {
    let mounted = true;
    const fetchDepartments = async () => {
      try {
        const res = await receptionService.getDepartments();
        const deptPayload = res?.data?.data || res?.data;
        if (mounted && deptPayload) {
          const list = Array.isArray(deptPayload) ? deptPayload : deptPayload.departments || [];
          setDepartments(list);
        }
      } catch (err) {
        console.warn('Could not load clinical departments list:', err);
      }
    };
    fetchDepartments();
    return () => {
      mounted = false;
    };
  }, []);

  // ─── 7. Execute Patient Search API ────────────────────────────────
  const fetchPatients = useCallback(async (customPage = page) => {
    setLoading(true);
    setError('');
    try {
      const params = {
        search: query.trim(),
        page: customPage,
        limit,
        sortBy,
        sortOrder,
      };

      if (statusFilter) params.status = statusFilter;
      if (genderFilter) params.gender = genderFilter;
      if (bloodGroupFilter) params.bloodGroup = bloodGroupFilter;
      if (departmentFilter) params.department = departmentFilter;

      // Date range parsing
      if (dateRangeFilter === 'today') {
        const todayStr = new Date().toISOString().split('T')[0];
        params.startDate = todayStr;
        params.endDate = todayStr;
      } else if (dateRangeFilter === 'last7days') {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        params.startDate = d.toISOString().split('T')[0];
      } else if (dateRangeFilter === 'last30days') {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        params.startDate = d.toISOString().split('T')[0];
      } else if (dateRangeFilter === 'custom') {
        if (startDate) params.startDate = startDate;
        if (endDate) params.endDate = endDate;
      }

      const res = await receptionService.getPatients(params);
      const data = res?.data?.data || res?.data || {};
      const list = data.patients || (Array.isArray(data) ? data : []);
      const pag = data.pagination || { total: list.length, page: customPage, limit, pages: 1 };

      setPatients(list);
      setPagination(pag);

      // Duplicate detection warning check if query looks like phone / ID
      const trimmedQuery = query.trim();
      const isPhoneLike = /^[+0-9\s-]{7,}$/.test(trimmedQuery);
      const isIdLike = /^(HMS-P-|ID-)/i.test(trimmedQuery);

      if ((isPhoneLike || isIdLike) && list.length > 1) {
        setDuplicateAlert({
          message: `Notice: Found ${list.length} potential records matching '${trimmedQuery}'. Please cross-verify identity details carefully.`,
          matches: list,
        });
      } else {
        setDuplicateAlert(null);
      }
    } catch (err) {
      console.error('Patient search error:', err);
      setError(err?.response?.data?.message || err?.message || 'Error searching patient directory.');
      setPatients([]);
    } finally {
      setLoading(false);
    }
  }, [
    query,
    page,
    limit,
    sortBy,
    sortOrder,
    statusFilter,
    genderFilter,
    bloodGroupFilter,
    departmentFilter,
    dateRangeFilter,
    startDate,
    endDate,
  ]);

  // Trigger search on filter / pagination changes
  useEffect(() => {
    fetchPatients(page);
  }, [page, limit, sortBy, sortOrder, statusFilter, genderFilter, bloodGroupFilter, departmentFilter, dateRangeFilter, fetchPatients]);

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    setPage(1);
    fetchPatients(1);
  };

  const handleResetFilters = () => {
    setQuery('');
    setStatusFilter('');
    setGenderFilter('');
    setBloodGroupFilter('');
    setDepartmentFilter('');
    setDateRangeFilter('');
    setStartDate('');
    setEndDate('');
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
    setDuplicateAlert(null);
  };

  // ─── 8. Open Slide-Out Patient Details Drawer ─────────────────────
  const handleOpenDrawer = async (patient) => {
    const pId = patient.id || patient._id;
    setIsDrawerOpen(true);
    setDrawerLoading(true);
    setDrawerError('');
    setDrawerTab('overview');

    try {
      const res = await receptionService.getPatientById(pId);
      const fullProfile = res?.data?.data || res?.data || patient;
      setPatientDetails(fullProfile);
    } catch (err) {
      console.error('Failed to load patient profile:', err);
      setDrawerError('Unable to load full clinical and activity timeline.');
      setPatientDetails(patient); // fallback to basic record
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    setPatientDetails(null);
  };

  // ─── 9. Barcode Scanner Simulation Handler ───────────────────────
  const handleBarcodeSubmit = (e) => {
    if (e) e.preventDefault();
    if (!scannedCode.trim()) return;

    // Sanitize possible URL or raw string e.g. "https://hospital.com/patients/HMS-P-1002"
    let cleaned = scannedCode.trim();
    if (cleaned.includes('/')) {
      const parts = cleaned.split('/');
      cleaned = parts[parts.length - 1];
    }

    setQuery(cleaned);
    setIsScannerOpen(false);
    setScannedCode('');
    setPage(1);
  };

  // ─── 10. Filter Timeline Events (Computed Directly) ───────────────
  const allTimelineEvents = patientDetails?.timeline || [];
  const filteredTimeline = allTimelineEvents.filter((item) => {
    if (timelineCategory === 'all') return true;
    const type = (item.activityType || '').toLowerCase();
    if (timelineCategory === 'appointments') {
      return type.includes('appointment');
    }
    if (timelineCategory === 'admissions') {
      return type.includes('admission') || type.includes('discharge');
    }
    if (timelineCategory === 'clinical') {
      return type.includes('prescription') || type.includes('laboratory') || type.includes('radiology');
    }
    if (timelineCategory === 'billing') {
      return type.includes('invoice') || type.includes('billing');
    }
    return true;
  });

  return (
    <div className="pst-container">
      {/* ── Page Header ── */}
      <div className="pst-page-header">
        <div className="pst-header-left">
          <div className="pst-header-badge">
            <Search size={13} />
            <span>UNIVERSAL DIRECTORY</span>
          </div>
          <h1 className="pst-header-title">Patient Search & Directory</h1>
          <p className="pst-header-subtitle">
            Search, verify, and cross-reference patients by ID, Name, Phone, or National ID with live clinical history.
          </p>
        </div>
        <div className="pst-header-actions">
          <button
            type="button"
            className="pst-btn pst-btn--outline"
            onClick={() => setIsScannerOpen(true)}
            title="Scan Patient Card or Wristband Barcode"
          >
            <QrCode size={16} />
            <span>Scan QR / Barcode</span>
          </button>
          <button
            type="button"
            className="pst-btn pst-btn--primary"
            onClick={() => onNavigateTab && onNavigateTab('register-patient')}
          >
            <Plus size={16} />
            <span>Register New Patient</span>
          </button>
        </div>
      </div>

      {/* ── Search Hero Box ── */}
      <div className="pst-search-hero">
        <form onSubmit={handleSearchSubmit}>
          <div className="pst-search-input-group">
            <div className="pst-input-wrapper">
              <Search size={22} className="pst-search-icon" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by Patient ID (e.g. HMS-P-1001), Full Name, Phone, Email, National ID..."
                className="pst-search-input"
              />
              {query && (
                <button
                  type="button"
                  className="pst-clear-icon-btn"
                  onClick={() => {
                    setQuery('');
                    setPage(1);
                  }}
                  title="Clear search query"
                >
                  <X size={18} />
                </button>
              )}
            </div>

            <button
              type="button"
              className="pst-scan-btn"
              onClick={() => setIsScannerOpen(true)}
              title="Barcode Scanner Assistant"
            >
              <QrCode size={18} />
              <span>Scan Barcode</span>
            </button>

            <button
              type="submit"
              className="pst-btn pst-btn--primary pst-submit-btn"
              disabled={loading}
            >
              {loading ? <RefreshCw size={18} className="pst-spin" /> : 'Search Records'}
            </button>
          </div>
        </form>

        {/* Advanced Filters Section */}
        <div className="pst-filter-section">
          <div className="pst-filter-grid">
            {/* Status Filter */}
            <div className="pst-filter-field">
              <label className="pst-filter-label">Patient Status</label>
              <select
                className="pst-filter-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="active">Active (OPD / Registered)</option>
                <option value="admitted">Admitted (Inpatient)</option>
                <option value="discharged">Discharged</option>
                <option value="transferred">Transferred</option>
                <option value="referred">Referred</option>
                <option value="archived">Archived / Inactive</option>
              </select>
            </div>

            {/* Gender Filter */}
            <div className="pst-filter-field">
              <label className="pst-filter-label">Gender</label>
              <select
                className="pst-filter-select"
                value={genderFilter}
                onChange={(e) => {
                  setGenderFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Genders</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>

            {/* Blood Group Filter */}
            <div className="pst-filter-field">
              <label className="pst-filter-label">Blood Group</label>
              <select
                className="pst-filter-select"
                value={bloodGroupFilter}
                onChange={(e) => {
                  setBloodGroupFilter(e.target.value);
                  setPage(1);
                }}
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

            {/* Department Filter */}
            <div className="pst-filter-field">
              <label className="pst-filter-label">Department</label>
              <select
                className="pst-filter-select"
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id || d.id || d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Registration Date Filter */}
            <div className="pst-filter-field">
              <label className="pst-filter-label">Registration Date</label>
              <select
                className="pst-filter-select"
                value={dateRangeFilter}
                onChange={(e) => {
                  setDateRangeFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Time</option>
                <option value="today">Today</option>
                <option value="last7days">Last 7 Days</option>
                <option value="last30days">Last 30 Days</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>

            {/* Sort Criteria */}
            <div className="pst-filter-field">
              <label className="pst-filter-label">Sort By</label>
              <select
                className="pst-filter-select"
                value={`${sortBy}-${sortOrder}`}
                onChange={(e) => {
                  const [field, order] = e.target.value.split('-');
                  setSortBy(field);
                  setSortOrder(order);
                  setPage(1);
                }}
              >
                <option value="createdAt-desc">Newest First</option>
                <option value="createdAt-asc">Oldest First</option>
                <option value="name-asc">Name (A → Z)</option>
                <option value="name-desc">Name (Z → A)</option>
                <option value="patientId-asc">Patient ID (Asc)</option>
                <option value="patientId-desc">Patient ID (Desc)</option>
              </select>
            </div>
          </div>

          {/* Custom Date Inputs if 'custom' is active */}
          {dateRangeFilter === 'custom' && (
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>From:</span>
                <input
                  type="date"
                  className="pst-filter-date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>To:</span>
                <input
                  type="date"
                  className="pst-filter-date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="pst-btn pst-btn--secondary pst-btn--sm"
                onClick={() => fetchPatients(1)}
              >
                Apply Range
              </button>
            </div>
          )}

          {/* Quick Filter Pills Row */}
          <div className="pst-pills-row">
            <span className="pst-pills-title">Quick Status:</span>
            {['', 'active', 'admitted', 'discharged'].map((st) => (
              <button
                key={st || 'all-st'}
                type="button"
                className={`pst-pill ${statusFilter === st ? 'active' : ''}`}
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
              >
                {st ? st.toUpperCase() : 'ALL PATIENTS'}
              </button>
            ))}

            {(query || statusFilter || genderFilter || bloodGroupFilter || departmentFilter || dateRangeFilter) && (
              <button
                type="button"
                className="pst-pill pst-pill-reset"
                onClick={handleResetFilters}
              >
                Clear All Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Duplicate Record Detection Warning Banner ── */}
      {duplicateAlert && (
        <div className="pst-duplicate-alert">
          <AlertTriangle size={20} style={{ color: '#d97706', flexShrink: 0, marginTop: '2px' }} />
          <div style={{ flex: 1 }}>
            <strong>Potential Duplicate Records Warning</strong>
            <div className="pst-duplicate-alert-desc">
              {duplicateAlert.message}
            </div>
            {duplicateAlert.matches?.length > 0 && (
              <div className="pst-duplicate-matches">
                {duplicateAlert.matches.map((m) => (
                  <span
                    key={m.id || m._id}
                    className="pst-duplicate-chip"
                    onClick={() => handleOpenDrawer(m)}
                  >
                    {m.name || `${m.firstName} ${m.lastName}`} ({m.patientId || 'ID Pending'}) • DOB: {m.dateOfBirth ? new Date(m.dateOfBirth).toLocaleDateString() : 'N/A'}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Results Toolbar & View Toggle ── */}
      <div className="pst-results-toolbar">
        <div className="pst-results-count">
          <span>Search Results</span>
          <span className="pst-results-count-badge">
            {pagination.total} {pagination.total === 1 ? 'patient' : 'patients'}
          </span>
        </div>

        <div className="pst-view-controls">
          <div className="pst-view-toggle">
            <button
              type="button"
              className={`pst-view-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
              title="Table View (Desktop Optimized)"
            >
              <List size={16} />
              <span>Table</span>
            </button>
            <button
              type="button"
              className={`pst-view-btn ${viewMode === 'cards' ? 'active' : ''}`}
              onClick={() => setViewMode('cards')}
              title="Card Grid View"
            >
              <LayoutGrid size={16} />
              <span>Cards</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Results Container ── */}
      {loading ? (
        <div className="pst-table-wrapper" style={{ padding: '3.5rem', textAlign: 'center' }}>
          <RefreshCw size={36} className="pst-spin" style={{ margin: '0 auto 1rem', color: '#0891b2' }} />
          <div style={{ fontWeight: 600, color: '#334155' }}>Searching patient database...</div>
          <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.35rem' }}>
            Matching identity records, active admissions, and contact details.
          </div>
        </div>
      ) : error ? (
        <div className="pst-table-wrapper" style={{ padding: '2rem' }}>
          <div className="pst-empty-state">
            <AlertCircle size={44} style={{ color: '#ef4444' }} />
            <div className="pst-empty-title">Error Loading Patient Records</div>
            <div className="pst-empty-desc">{error}</div>
            <button
              type="button"
              className="pst-btn pst-btn--secondary"
              onClick={() => fetchPatients(page)}
              style={{ marginTop: '0.5rem' }}
            >
              <RefreshCw size={15} />
              <span>Retry Search</span>
            </button>
          </div>
        </div>
      ) : patients.length === 0 ? (
        <div className="pst-table-wrapper">
          <div className="pst-empty-state">
            <Search size={48} className="pst-empty-icon" />
            <div className="pst-empty-title">No Matching Patients Found</div>
            <div className="pst-empty-desc">
              {query
                ? `No patient records found matching "${query}". Check for spelling typos, or register a new patient.`
                : 'No patients found matching the selected filters.'}
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
              <button
                type="button"
                className="pst-btn pst-btn--secondary"
                onClick={handleResetFilters}
              >
                Clear Filters
              </button>
              <button
                type="button"
                className="pst-btn pst-btn--primary"
                onClick={() => onNavigateTab && onNavigateTab('register-patient')}
              >
                <Plus size={16} />
                <span>Register New Patient</span>
              </button>
            </div>
          </div>
        </div>
      ) : viewMode === 'table' ? (
        /* ── View 1: Desktop Table ── */
        <div className="pst-table-wrapper">
          <div className="pst-table-container">
            <table className="pst-table">
              <thead>
                <tr>
                  <th className="pst-th">Patient Info</th>
                  <th className="pst-th">Demographics</th>
                  <th className="pst-th">Contact</th>
                  <th className="pst-th">Patient Status</th>
                  <th className="pst-th">Identity Verification</th>
                  <th className="pst-th">Registered</th>
                  <th className="pst-th" style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => {
                  const fullName = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Unnamed Patient';
                  const initial = fullName.charAt(0).toUpperCase() || 'P';
                  const statusKey = (p.status || p.patientStatus || 'active').toLowerCase();

                  return (
                    <tr key={p.id || p._id} className="pst-tr">
                      {/* Patient Column */}
                      <td className="pst-td">
                        <div className="pst-patient-cell">
                          <div className="pst-avatar">{initial}</div>
                          <div className="pst-patient-name-block">
                            <span
                              className="pst-patient-name"
                              onClick={() => handleOpenDrawer(p)}
                              title="Click to view comprehensive patient profile"
                            >
                              {fullName}
                            </span>
                            <span className="pst-patient-id-badge">
                              {p.patientId || 'HMS-P-XXXX'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Demographics */}
                      <td className="pst-td">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          <span style={{ fontWeight: 600 }}>
                            {p.gender || 'N/A'} • {p.age || '—'}
                          </span>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            Blood: <strong style={{ color: '#ef4444' }}>{p.bloodGroup || 'Unknown'}</strong>
                          </span>
                        </div>
                      </td>

                      {/* Contact */}
                      <td className="pst-td">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', fontSize: '0.8rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <Phone size={13} style={{ color: '#0891b2' }} />
                            <span>{p.phone || '—'}</span>
                          </div>
                          {p.email && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#64748b' }}>
                              <Mail size={13} />
                              <span style={{ maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {p.email}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="pst-td">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                          <span className={`pst-badge pst-badge--${statusKey}`}>
                            {p.status || p.patientStatus || 'Active'}
                          </span>
                          {p.activeAdmission && (
                            <span style={{ fontSize: '0.72rem', color: '#b91c1c', fontWeight: 600 }}>
                              Ward: {p.activeAdmission.ward} ({p.activeAdmission.room} - {p.activeAdmission.bed})
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Identity Verification */}
                      <td className="pst-td">
                        {p.isVerified ? (
                          <span className="pst-badge pst-badge--verified" title="Identity Verified with official document">
                            <CheckCircle size={12} />
                            <span>Verified</span>
                          </span>
                        ) : (
                          <span className="pst-badge pst-badge--unverified" title="Identity document not yet verified">
                            <Clock size={12} />
                            <span>Unverified</span>
                          </span>
                        )}
                      </td>

                      {/* Registered Date */}
                      <td className="pst-td" style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {p.registeredAt
                          ? new Date(p.registeredAt).toLocaleDateString(undefined, {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })
                          : '—'}
                      </td>

                      {/* Quick Actions */}
                      <td className="pst-td" style={{ textAlign: 'right' }}>
                        <div className="pst-table-actions" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="pst-btn pst-btn--secondary pst-btn--sm"
                            onClick={() => handleOpenDrawer(p)}
                            title="Quick View Details & Timeline"
                          >
                            <Eye size={13} />
                            <span>View</span>
                          </button>

                          <button
                            type="button"
                            className="pst-btn pst-btn--primary pst-btn--sm"
                            onClick={() => onOpenBookAppointment && onOpenBookAppointment(p)}
                            title="Book Appointment for this patient"
                          >
                            <Calendar size={13} />
                            <span>Book</span>
                          </button>

                          <button
                            type="button"
                            className="pst-btn pst-btn--secondary pst-btn--sm"
                            onClick={() => onNavigateTab && onNavigateTab('opd-registration')}
                            title="Register Outpatient (OPD) Visit"
                          >
                            <Ticket size={13} />
                            <span>OPD</span>
                          </button>

                          <button
                            type="button"
                            className="pst-btn pst-btn--secondary pst-btn--sm"
                            onClick={() => onNavigateTab && onNavigateTab('check-in-out')}
                            title="Front Desk Check-In"
                          >
                            <LogIn size={13} />
                            <span>Check-In</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ── View 2: Responsive Card Grid ── */
        <div className="pst-cards-grid">
          {patients.map((p) => {
            const fullName = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Unnamed Patient';
            const initial = fullName.charAt(0).toUpperCase() || 'P';
            const statusKey = (p.status || p.patientStatus || 'active').toLowerCase();

            return (
              <div key={p.id || p._id} className="pst-card">
                <div>
                  <div className="pst-card-header">
                    <div className="pst-card-user">
                      <div className="pst-avatar">{initial}</div>
                      <div style={{ minWidth: 0 }}>
                        <div
                          className="pst-patient-name"
                          onClick={() => handleOpenDrawer(p)}
                          style={{ fontSize: '0.98rem' }}
                        >
                          {fullName}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.15rem' }}>
                          <span className="pst-patient-id-badge">
                            {p.patientId || 'HMS-P-XXXX'}
                          </span>
                          <span className={`pst-badge pst-badge--${statusKey}`} style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem' }}>
                            {p.status || p.patientStatus || 'Active'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {p.isVerified ? (
                      <span className="pst-badge pst-badge--verified" style={{ fontSize: '0.68rem' }} title="Verified">
                        <CheckCircle size={11} />
                        <span>Verified</span>
                      </span>
                    ) : (
                      <span className="pst-badge pst-badge--unverified" style={{ fontSize: '0.68rem' }} title="Unverified">
                        <Clock size={11} />
                        <span>Unverified</span>
                      </span>
                    )}
                  </div>

                  <div className="pst-card-body" style={{ marginTop: '0.85rem' }}>
                    <div className="pst-card-info-row">
                      <div className="pst-card-info-item">
                        <Phone size={13} style={{ color: '#0891b2' }} />
                        <span>{p.phone || 'No phone'}</span>
                      </div>
                      <span style={{ fontWeight: 600 }}>
                        Blood: <strong style={{ color: '#ef4444' }}>{p.bloodGroup || '—'}</strong>
                      </span>
                    </div>

                    <div className="pst-card-info-row">
                      <span>Age: <strong>{p.age || '—'}</strong> ({p.gender || 'N/A'})</span>
                      <span>City: <strong>{p.address?.city || 'Registered'}</strong></span>
                    </div>

                    {p.activeAdmission && (
                      <div style={{ color: '#dc2626', fontWeight: 600, fontSize: '0.78rem' }}>
                        Inpatient: {p.activeAdmission.ward} ({p.activeAdmission.room} - {p.activeAdmission.bed})
                      </div>
                    )}
                  </div>
                </div>

                <div className="pst-card-actions">
                  <button
                    type="button"
                    className="pst-btn pst-btn--secondary pst-btn--sm"
                    onClick={() => handleOpenDrawer(p)}
                  >
                    <Eye size={13} />
                    <span>Quick View</span>
                  </button>

                  <button
                    type="button"
                    className="pst-btn pst-btn--primary pst-btn--sm"
                    onClick={() => onOpenBookAppointment && onOpenBookAppointment(p)}
                  >
                    <Calendar size={13} />
                    <span>Book Visit</span>
                  </button>

                  <button
                    type="button"
                    className="pst-btn pst-btn--secondary pst-btn--sm"
                    onClick={() => onNavigateTab && onNavigateTab('opd-registration')}
                  >
                    <Ticket size={13} />
                    <span>OPD Slip</span>
                  </button>

                  <button
                    type="button"
                    className="pst-btn pst-btn--secondary pst-btn--sm"
                    onClick={() => onNavigateTab && onNavigateTab('check-in-out')}
                  >
                    <LogIn size={13} />
                    <span>Check-In</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Pagination ── */}
      {patients.length > 0 && (
        <div className="pst-pagination">
          <div className="pst-pagination-info">
            Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
            {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} records
          </div>

          <div className="pst-pagination-controls">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginRight: '0.75rem' }}>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Per page:</span>
              <select
                className="pst-filter-select"
                style={{ height: '32px', padding: '0 0.5rem', fontSize: '0.8rem' }}
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>

            <button
              type="button"
              className="pst-btn pst-btn--secondary pst-btn--sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((prev) => Math.max(prev - 1, 1))}
            >
              <ChevronLeft size={16} />
              <span>Previous</span>
            </button>

            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', margin: '0 0.5rem' }}>
              Page {pagination.page} of {pagination.pages || 1}
            </span>

            <button
              type="button"
              className="pst-btn pst-btn--secondary pst-btn--sm"
              disabled={pagination.page >= pagination.pages || loading}
              onClick={() => setPage((prev) => Math.min(prev + 1, pagination.pages))}
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ── Slide-Out Quick View Patient Details Drawer ── */}
      {isDrawerOpen && (
        <div className="pst-drawer-overlay" onClick={handleCloseDrawer}>
          <div className="pst-drawer" onClick={(e) => e.stopPropagation()}>
            {/* Drawer Header */}
            <div className="pst-drawer-header">
              <div className="pst-drawer-user-block">
                <div className="pst-drawer-avatar">
                  {((patientDetails?.firstName || 'P').charAt(0)).toUpperCase()}
                </div>
                <div className="pst-drawer-user-info">
                  <div className="pst-drawer-user-name">
                    {patientDetails?.name || `${patientDetails?.firstName || ''} ${patientDetails?.lastName || ''}`.trim() || 'Patient Record'}
                  </div>
                  <div className="pst-drawer-badges-row">
                    <span className="pst-patient-id-badge">
                      {patientDetails?.patientId || 'HMS-P-XXXX'}
                    </span>
                    <span className={`pst-badge pst-badge--${(patientDetails?.status || patientDetails?.patientStatus || 'active').toLowerCase()}`}>
                      {patientDetails?.status || patientDetails?.patientStatus || 'Active'}
                    </span>
                    {patientDetails?.identityVerification?.isVerified ? (
                      <span className="pst-badge pst-badge--verified">
                        <CheckCircle size={11} />
                        <span>Verified ID</span>
                      </span>
                    ) : (
                      <span className="pst-badge pst-badge--unverified">
                        <Clock size={11} />
                        <span>Unverified ID</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {onSelectPatient && patientDetails && (
                  <button
                    type="button"
                    className="pst-btn pst-btn--outline pst-btn--sm"
                    onClick={() => onSelectPatient(patientDetails)}
                    title="Open in Global Medical Profile Modal"
                  >
                    <ExternalLink size={13} />
                    <span>Profile Modal</span>
                  </button>
                )}
                <button
                  type="button"
                  className="pst-drawer-close"
                  onClick={handleCloseDrawer}
                  title="Close drawer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Active Inpatient Banner */}
            {patientDetails?.activeAdmission && (
              <div style={{ padding: '0 1.5rem', marginTop: '1rem' }}>
                <div className="pst-admission-banner">
                  <div className="pst-admission-banner-left">
                    <Bed size={22} style={{ color: '#dc2626' }} />
                    <div>
                      <div className="pst-admission-title">Currently Admitted (Inpatient)</div>
                      <div className="pst-admission-desc">
                        Ward: <strong>{patientDetails.activeAdmission.ward}</strong> • Room:{' '}
                        <strong>{patientDetails.activeAdmission.room}</strong> • Bed:{' '}
                        <strong>{patientDetails.activeAdmission.bed}</strong>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pst-btn pst-btn--sm pst-btn--secondary"
                    onClick={() => {
                      handleCloseDrawer();
                      onNavigateTab && onNavigateTab('admission');
                    }}
                  >
                    View Inpatient Record
                  </button>
                </div>
              </div>
            )}

            {/* Drawer Tabs Navigation */}
            <div className="pst-drawer-tabs">
              <button
                type="button"
                className={`pst-drawer-tab-btn ${drawerTab === 'overview' ? 'active' : ''}`}
                onClick={() => setDrawerTab('overview')}
              >
                <User size={15} />
                <span>Overview & ID</span>
              </button>
              <button
                type="button"
                className={`pst-drawer-tab-btn ${drawerTab === 'emergency-insurance' ? 'active' : ''}`}
                onClick={() => setDrawerTab('emergency-insurance')}
              >
                <Shield size={15} />
                <span>Emergency & Insurance</span>
              </button>
              <button
                type="button"
                className={`pst-drawer-tab-btn ${drawerTab === 'medical' ? 'active' : ''}`}
                onClick={() => setDrawerTab('medical')}
              >
                <HeartPulse size={15} />
                <span>Medical Summary</span>
              </button>
              <button
                type="button"
                className={`pst-drawer-tab-btn ${drawerTab === 'timeline' ? 'active' : ''}`}
                onClick={() => setDrawerTab('timeline')}
              >
                <Clock size={15} />
                <span>Activity Timeline ({patientDetails?.timeline?.length || 0})</span>
              </button>
            </div>

            {/* Drawer Body Content */}
            <div className="pst-drawer-body">
              {drawerLoading ? (
                <div style={{ padding: '3rem', textAlign: 'center' }}>
                  <RefreshCw size={32} className="pst-spin" style={{ margin: '0 auto 1rem', color: '#0891b2' }} />
                  <p style={{ color: '#64748b' }}>Loading comprehensive patient profile...</p>
                </div>
              ) : drawerError ? (
                <div className="pst-duplicate-alert" style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#991b1b' }}>
                  <AlertCircle size={18} />
                  <span>{drawerError}</span>
                </div>
              ) : (
                <>
                  {/* Tab 1: Overview & Demographics */}
                  {drawerTab === 'overview' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                      <div className="pst-info-grid">
                        <div className="pst-info-card">
                          <span className="pst-info-label">Full Name</span>
                          <span className="pst-info-value">{patientDetails?.name || `${patientDetails?.firstName} ${patientDetails?.lastName}`}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Patient ID</span>
                          <span className="pst-info-value" style={{ fontFamily: 'monospace', color: '#0891b2' }}>
                            {patientDetails?.patientId || 'Pending'}
                          </span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Gender / Age</span>
                          <span className="pst-info-value">{patientDetails?.gender || 'N/A'} • {patientDetails?.age || '—'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Blood Group</span>
                          <span className="pst-info-value" style={{ color: '#dc2626' }}>{patientDetails?.bloodGroup || 'Unknown'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Date of Birth</span>
                          <span className="pst-info-value">
                            {patientDetails?.dateOfBirth ? new Date(patientDetails.dateOfBirth).toLocaleDateString() : '—'}
                          </span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Identification</span>
                          <span className="pst-info-value">
                            {patientDetails?.identification?.type || 'National ID'}:{' '}
                            <strong>{patientDetails?.identification?.maskedNumber || patientDetails?.identification?.number || '—'}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="pst-info-grid">
                        <div className="pst-info-card">
                          <span className="pst-info-label">Primary Phone</span>
                          <span className="pst-info-value">{patientDetails?.phone || '—'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Alternate Phone</span>
                          <span className="pst-info-value">{patientDetails?.alternatePhone || 'None'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Email Address</span>
                          <span className="pst-info-value">{patientDetails?.email || '—'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Hospital Branch</span>
                          <span className="pst-info-value">{patientDetails?.hospitalBranch || 'MAIN-01'}</span>
                        </div>
                      </div>

                      <div className="pst-info-grid">
                        <div className="pst-info-card" style={{ gridColumn: '1 / -1' }}>
                          <span className="pst-info-label">Residential Address</span>
                          <span className="pst-info-value">
                            {[
                              patientDetails?.address?.street,
                              patientDetails?.address?.city,
                              patientDetails?.address?.state,
                              patientDetails?.address?.postalCode,
                              patientDetails?.address?.country,
                            ]
                              .filter(Boolean)
                              .join(', ') || 'No address registered.'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tab 2: Emergency & Insurance */}
                  {drawerTab === 'emergency-insurance' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                      <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        Emergency Contact
                      </h4>
                      <div className="pst-info-grid">
                        <div className="pst-info-card">
                          <span className="pst-info-label">Contact Name</span>
                          <span className="pst-info-value">{patientDetails?.emergencyContact?.name || 'Not recorded'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Relationship</span>
                          <span className="pst-info-value">{patientDetails?.emergencyContact?.relationship || '—'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Contact Phone</span>
                          <span className="pst-info-value">{patientDetails?.emergencyContact?.phone || '—'}</span>
                        </div>
                      </div>

                      <h4 style={{ margin: '0.5rem 0 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        Insurance Information
                      </h4>
                      <div className="pst-info-grid">
                        <div className="pst-info-card">
                          <span className="pst-info-label">Insurance Provider</span>
                          <span className="pst-info-value">{patientDetails?.insurance?.provider || 'Self Pay (None)'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Policy Number</span>
                          <span className="pst-info-value">{patientDetails?.insurance?.policyNumber || '—'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Group Number</span>
                          <span className="pst-info-value">{patientDetails?.insurance?.groupNumber || '—'}</span>
                        </div>
                        <div className="pst-info-card">
                          <span className="pst-info-label">Co-Pay / Coverage</span>
                          <span className="pst-info-value">{patientDetails?.insurance?.coPay ? `$${patientDetails.insurance.coPay}` : 'Standard'}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tab 3: Medical Summary */}
                  {drawerTab === 'medical' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                      <div className="pst-info-grid">
                        <div className="pst-info-card" style={{ gridColumn: '1 / -1' }}>
                          <span className="pst-info-label">Recorded Allergies</span>
                          {patientDetails?.allergies && patientDetails.allergies.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.35rem' }}>
                              {patientDetails.allergies.map((al, idx) => (
                                <span
                                  key={idx}
                                  style={{
                                    background: '#fee2e2',
                                    color: '#b91c1c',
                                    padding: '0.2rem 0.6rem',
                                    borderRadius: '4px',
                                    fontWeight: 700,
                                    fontSize: '0.8rem',
                                  }}
                                >
                                  ⚠️ {typeof al === 'string' ? al : al.name || al.allergen}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="pst-info-value" style={{ color: '#16a34a' }}>
                              No known active allergies on file.
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pst-info-grid">
                        <div className="pst-info-card" style={{ gridColumn: '1 / -1' }}>
                          <span className="pst-info-label">Medical History Notes</span>
                          <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: '#334155', lineHeight: 1.5 }}>
                            {patientDetails?.medicalHistory?.summary ||
                              patientDetails?.medicalHistory?.notes ||
                              'No chronic conditions or specific medical alerts recorded for front desk.'}
                          </p>
                        </div>
                      </div>

                      {/* Confidentiality Notice */}
                      <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '8px', padding: '0.85rem', display: 'flex', gap: '0.65rem' }}>
                        <Shield size={18} style={{ color: '#0891b2', flexShrink: 0, marginTop: '2px' }} />
                        <div style={{ fontSize: '0.78rem', color: '#64748b', lineHeight: 1.4 }}>
                          <strong>Confidentiality Protection (RBAC):</strong> Reception staff have access to general medical safety alerts (allergies, emergency notes, active admission status). Full consultation progress notes and diagnostic imaging files require authorized clinical or nursing credentials.
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tab 4: Chronological Activity Timeline */}
                  {drawerTab === 'timeline' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {/* Timeline Category Filter */}
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {[
                          { id: 'all', label: 'All Activities' },
                          { id: 'appointments', label: 'Appointments' },
                          { id: 'admissions', label: 'Admissions' },
                          { id: 'clinical', label: 'Rx & Lab/Imaging' },
                          { id: 'billing', label: 'Billing' },
                        ].map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            className={`pst-pill ${timelineCategory === cat.id ? 'active' : ''}`}
                            onClick={() => setTimelineCategory(cat.id)}
                            style={{ fontSize: '0.72rem' }}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>

                      {filteredTimeline.length === 0 ? (
                        <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                          No activity events found in this category.
                        </div>
                      ) : (
                        <div className="pst-timeline">
                          {filteredTimeline.map((item, idx) => {
                            const typeLower = (item.activityType || '').toLowerCase();
                            let dotModifier = '';
                            if (typeLower.includes('admit') || typeLower.includes('emergency')) {
                              dotModifier = 'pst-timeline-dot--red';
                            } else if (typeLower.includes('verified') || typeLower.includes('paid')) {
                              dotModifier = 'pst-timeline-dot--green';
                            } else if (typeLower.includes('appointment') || typeLower.includes('prescription')) {
                              dotModifier = 'pst-timeline-dot--amber';
                            }

                            return (
                              <div key={idx} className="pst-timeline-node">
                                <div className={`pst-timeline-dot ${dotModifier}`} />
                                <div className="pst-timeline-header">
                                  <span className="pst-timeline-title">{item.activityType}</span>
                                  <span className="pst-timeline-time">
                                    {item.timestamp ? new Date(item.timestamp).toLocaleString() : '—'}
                                  </span>
                                </div>
                                <div className="pst-timeline-box">
                                  <div style={{ fontWeight: 600 }}>{item.notes || 'Activity recorded.'}</div>
                                  <div className="pst-timeline-meta">
                                    <span>Ref: <strong>{item.referenceId || 'N/A'}</strong></span>
                                    <span>Staff: <em>{item.staff || 'Authorized Staff'}</em></span>
                                    <span style={{ fontWeight: 700, color: '#0891b2' }}>{item.status || 'Done'}</span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Drawer Footer Navigation Actions */}
            <div className="pst-drawer-footer">
              <div className="pst-drawer-actions-grid">
                <button
                  type="button"
                  className="pst-btn pst-btn--primary pst-btn--sm"
                  onClick={() => {
                    handleCloseDrawer();
                    onOpenBookAppointment && onOpenBookAppointment(patientDetails);
                  }}
                >
                  <Calendar size={14} />
                  <span>Book Appointment</span>
                </button>

                <button
                  type="button"
                  className="pst-btn pst-btn--secondary pst-btn--sm"
                  onClick={() => {
                    handleCloseDrawer();
                    onNavigateTab && onNavigateTab('opd-registration');
                  }}
                >
                  <Ticket size={14} />
                  <span>OPD Slip</span>
                </button>

                <button
                  type="button"
                  className="pst-btn pst-btn--secondary pst-btn--sm"
                  onClick={() => {
                    handleCloseDrawer();
                    onNavigateTab && onNavigateTab('check-in-out');
                  }}
                >
                  <LogIn size={14} />
                  <span>Check-In</span>
                </button>

                <button
                  type="button"
                  className="pst-btn pst-btn--secondary pst-btn--sm"
                  onClick={() => {
                    handleCloseDrawer();
                    onNavigateTab && onNavigateTab('admission');
                  }}
                >
                  <Bed size={14} />
                  <span>Inpatient Admission</span>
                </button>

                <button
                  type="button"
                  className="pst-btn pst-btn--secondary pst-btn--sm"
                  onClick={() => {
                    handleCloseDrawer();
                    onNavigateTab && onNavigateTab('billing-coord');
                  }}
                >
                  <CreditCard size={14} />
                  <span>Billing Desk</span>
                </button>

                <button
                  type="button"
                  className="pst-btn pst-btn--outline pst-btn--sm"
                  onClick={() => window.print()}
                  title="Print Patient Profile Sheet"
                >
                  <Printer size={14} />
                  <span>Print Sheet</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Barcode / QR Scanner Input Simulation Modal ── */}
      {isScannerOpen && (
        <div className="pst-modal-overlay" onClick={() => setIsScannerOpen(false)}>
          <div className="pst-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="pst-modal-header">
              <h3 className="pst-modal-title">Barcode / QR Card Scanner</h3>
              <button
                type="button"
                className="pst-drawer-close"
                onClick={() => setIsScannerOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
              Hold barcode or QR code to the scanner, or paste the scanned string / patient card ID below:
            </p>

            <form onSubmit={handleBarcodeSubmit}>
              <div style={{ position: 'relative', marginBottom: '1.25rem' }}>
                <QrCode
                  size={20}
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#0891b2',
                  }}
                />
                <input
                  type="text"
                  autoFocus
                  placeholder="e.g. HMS-P-1002 or scanned QR code payload"
                  value={scannedCode}
                  onChange={(e) => setScannedCode(e.target.value)}
                  className="pst-search-input"
                  style={{ paddingLeft: '40px', height: '46px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  className="pst-btn pst-btn--secondary"
                  onClick={() => setIsScannerOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pst-btn pst-btn--primary"
                  disabled={!scannedCode.trim()}
                >
                  Lookup Scanned Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
