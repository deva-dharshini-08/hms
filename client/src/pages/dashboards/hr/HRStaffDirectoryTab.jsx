/**
 * HR Staff Directory Tab - Master Component
 * 
 * Complete, production-ready hospital workforce command center:
 * - Header with search & 7 multidimensional filters
 * - 8 Database-driven workforce summary KPI cards
 * - Searchable, sortable, paginated staff directory table
 * - Row selection & bulk actions toolbar (status, department, branch, export)
 * - Complete Employee Profile Modal (8 tabs)
 * - Add & Edit Employee Modals (6 sections)
 * - Status Change Confirmation Modal
 * - CSV Export
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  AlertCircle,
  Sparkles,
  Calendar,
  Building2,
  Search,
  Filter,
  UserPlus,
  RefreshCw,
  Download,
  Eye,
  Edit3,
  FileText,
  CalendarDays,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  CheckSquare,
  Square,
  Layers,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  CheckCircle2,
} from 'lucide-react';
import { hrService } from '../../../services/hr.service';
import EmployeeProfileModal from './components/EmployeeProfileModal';
import EmployeeFormModal from './components/EmployeeFormModal';
import EmployeeStatusModal from './components/EmployeeStatusModal';
import EmployeeBulkModal from './components/EmployeeBulkModal';

const DEPARTMENTS = [
  'General Medicine',
  'Cardiology',
  'Neurology',
  'Orthopedics',
  'General Surgery',
  'Emergency Medicine',
  'Nursing Services',
  'Pharmacy Services',
  'Pathology & Laboratory',
  'Radiology & Imaging',
  'Front Desk & Patient Services',
  'Billing & Accounts',
  'Human Resources',
  'Administration',
];

const SYSTEM_ROLES = [
  { value: 'all', label: 'All System Roles' },
  { value: 'STAFF', label: 'General Staff (STAFF)' },
  { value: 'DOCTOR', label: 'Doctors / Physicians (DOCTOR)' },
  { value: 'NURSE', label: 'Nurses (NURSE)' },
  { value: 'RECEPTIONIST', label: 'Receptionists (RECEPTIONIST)' },
  { value: 'PHARMACIST', label: 'Pharmacists (PHARMACIST)' },
  { value: 'LAB_TECHNICIAN', label: 'Lab Technicians (LAB_TECHNICIAN)' },
  { value: 'RADIOLOGY_STAFF', label: 'Radiology Staff (RADIOLOGY_STAFF)' },
  { value: 'BILLING_STAFF', label: 'Billing Staff (BILLING_STAFF)' },
  { value: 'INVENTORY_STAFF', label: 'Inventory Staff (INVENTORY_STAFF)' },
  { value: 'HR_STAFF', label: 'HR Staff (HR_STAFF)' },
  { value: 'HOSPITAL_ADMIN', label: 'Hospital Admins (HOSPITAL_ADMIN)' },
];

export default function HRStaffDirectoryTab({ user, onNavigateTab }) {
  // Summary Metrics State
  const [summary, setSummary] = useState({
    totalEmployees: 0,
    activeEmployees: 0,
    inactiveEmployees: 0,
    onProbation: 0,
    onNoticePeriod: 0,
    newlyJoined: 0,
    onLeave: 0,
    departmentCount: 0,
  });
  const [summaryLoading, setSummaryLoading] = useState(true);

  // Table & Data State
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableError, setTableError] = useState('');
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });

  // Filters State
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('all');
  const [role, setRole] = useState('all');
  const [designation, setDesignation] = useState('all');
  const [status, setStatus] = useState('all');
  const [branch, setBranch] = useState('all');
  const [employmentType, setEmploymentType] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Sorting State
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  // Row Selection State for Bulk Actions
  const [selectedIds, setSelectedIds] = useState([]);

  // Modals State
  const [profileModalState, setProfileModalState] = useState({ isOpen: false, employeeId: null, initialTab: 'overview' });
  const [formModalState, setFormModalState] = useState({ isOpen: false, mode: 'create', initialData: null });
  const [statusModalState, setStatusModalState] = useState({ isOpen: false, employee: null });
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState(null);

  // Fetch Summary Cards
  const fetchSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await hrService.getEmployeeSummary({
        branch: branch !== 'all' ? branch : undefined,
        department: department !== 'all' ? department : undefined,
      });
      setSummary(res?.data?.data || {});
    } catch (err) {
      console.error('Failed to load employee summary:', err);
    } finally {
      setSummaryLoading(false);
    }
  }, [branch, department]);

  // Fetch Employees List
  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    setTableError('');
    try {
      const res = await hrService.getEmployees({
        search: search.trim() || undefined,
        department: department !== 'all' ? department : undefined,
        role: role !== 'all' ? role : undefined,
        designation: designation !== 'all' ? designation : undefined,
        status: status !== 'all' ? status : undefined,
        branch: branch !== 'all' ? branch : undefined,
        employmentType: employmentType !== 'all' ? employmentType : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy,
        sortOrder,
        page: pagination.page,
        limit: pagination.limit,
      });

      const data = res?.data?.data || {};
      setEmployees(data.employees || []);
      setPagination((prev) => ({
        ...prev,
        total: data.pagination?.total || 0,
        totalPages: data.pagination?.totalPages || 1,
      }));
    } catch (err) {
      console.error('Failed to fetch employees:', err);
      setTableError(err?.response?.data?.message || 'Failed to load employee records. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [search, department, role, designation, status, branch, employmentType, startDate, endDate, sortBy, sortOrder, pagination.page, pagination.limit]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  // Handle Select All
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(employees.map((emp) => emp.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Clear Filters
  const handleClearFilters = () => {
    setSearch('');
    setDepartment('all');
    setRole('all');
    setDesignation('all');
    setStatus('all');
    setBranch('all');
    setEmploymentType('all');
    setStartDate('');
    setEndDate('');
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  // Sort Toggle
  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  // Export CSV
  const handleExportCSV = async () => {
    try {
      const res = await hrService.exportEmployees({
        search: search.trim() || undefined,
        department: department !== 'all' ? department : undefined,
        status: status !== 'all' ? status : undefined,
        role: role !== 'all' ? role : undefined,
        branch: branch !== 'all' ? branch : undefined,
        employmentType: employmentType !== 'all' ? employmentType : undefined,
      });

      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `hms_staff_directory_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Failed to export employee records: ' + (err?.response?.data?.message || err.message));
    }
  };

  // Export Selected Only
  const handleExportSelected = () => {
    if (selectedIds.length === 0) return;
    const selectedRecords = employees.filter((e) => selectedIds.includes(e.id));
    const escapeCSV = (val) => {
      if (val === null || val === undefined) return '""';
      return `"${String(val).replace(/"/g, '""')}"`;
    };

    const headers = ['Employee ID', 'Full Name', 'Email', 'Phone', 'Designation', 'System Role', 'Department', 'Branch', 'Status'];
    const rows = selectedRecords.map((e) => [
      escapeCSV(e.employeeId),
      escapeCSV(e.fullName),
      escapeCSV(e.email),
      escapeCSV(e.phone),
      escapeCSV(e.designation),
      escapeCSV(e.roleName),
      escapeCSV(e.department),
      escapeCSV(e.branch),
      escapeCSV(e.status),
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `selected_staff_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const getStatusBadge = (s) => {
    switch (s) {
      case 'active':
        return { bg: '#dcfce7', text: '#16a34a', label: 'Active' };
      case 'on_probation':
        return { bg: '#fef3c7', text: '#b45309', label: 'On Probation' };
      case 'on_notice':
        return { bg: '#ffedd5', text: '#c2410c', label: 'On Notice' };
      case 'inactive':
        return { bg: '#fee2e2', text: '#dc2626', label: 'Inactive' };
      case 'resigned':
        return { bg: '#f1f5f9', text: '#475569', label: 'Resigned' };
      case 'terminated':
        return { bg: '#fee2e2', text: '#991b1b', label: 'Terminated' };
      default:
        return { bg: '#f1f5f9', text: '#64748b', label: s || 'Active' };
    }
  };

  const selectedEmployeeObjects = useMemo(() => {
    return employees.filter((e) => selectedIds.includes(e.id));
  }, [employees, selectedIds]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* 1. Header & Controls Card */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem 1.5rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: '#ecfeff', color: '#0891b2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Users size={20} />
              </div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Staff Directory
              </h2>
            </div>
            <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Manage employee information, departmental assignments, employment details, and staff records.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => setFormModalState({ isOpen: true, mode: 'create', initialData: null })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 2px 4px rgba(8, 145, 178, 0.2)',
              }}
            >
              <UserPlus size={16} />
              <span>Add New Employee</span>
            </button>

            </div>
        </div>

        {/* Search & Main Filters */}
        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 2, minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search by Employee ID, Name, Email, Phone, Designation..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem 0.5rem 2.25rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <select
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setPagination((prev) => ({ ...prev, page: 1 }));
            }}
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              background: '#ffffff',
              minWidth: '160px',
            }}
          >
            <option value="all">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPagination((prev) => ({ ...prev, page: 1 }));
            }}
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              background: '#ffffff',
              minWidth: '140px',
            }}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="on_probation">On Probation</option>
            <option value="on_notice">On Notice Period</option>
            <option value="inactive">Inactive</option>
            <option value="resigned">Resigned</option>
            <option value="terminated">Terminated</option>
          </select>

          <button
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              background: showAdvancedFilters ? '#ecfeff' : '#f8fafc',
              border: `1px solid ${showAdvancedFilters ? '#0891b2' : '#cbd5e1'}`,
              color: showAdvancedFilters ? '#0891b2' : '#475569',
              borderRadius: '6px',
              padding: '0.5rem 0.85rem',
              fontSize: '0.85rem',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            <Filter size={14} />
            <span>{showAdvancedFilters ? 'Less Filters' : 'More Filters'}</span>
          </button>

          {(search || department !== 'all' || status !== 'all' || role !== 'all' || branch !== 'all' || employmentType !== 'all' || startDate || endDate) && (
            <button
              onClick={handleClearFilters}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                background: 'transparent',
                border: 'none',
                color: '#dc2626',
                fontSize: '0.85rem',
                fontWeight: 500,
                cursor: 'pointer',
                padding: '0.5rem',
              }}
            >
              <X size={14} />
              <span>Clear Filters</span>
            </button>
          )}
        </div>

        {/* Advanced Filters Expandable Drawer */}
        {showAdvancedFilters && (
          <div
            style={{
              marginTop: '1rem',
              paddingTop: '1rem',
              borderTop: '1px solid #f1f5f9',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '0.25rem' }}>System Role</label>
              <select
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setPagination((prev) => ({ ...prev, page: 1 }));
                }}
                style={{ width: '100%', padding: '0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff' }}
              >
                {SYSTEM_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '0.25rem' }}>Hospital Branch</label>
              <select
                value={branch}
                onChange={(e) => {
                  setBranch(e.target.value);
                  setPagination((prev) => ({ ...prev, page: 1 }));
                }}
                style={{ width: '100%', padding: '0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff' }}
              >
                <option value="all">All Branches</option>
                <option value="MAIN-01">Main Campus (MAIN-01)</option>
                <option value="NORTH-02">North Wing (NORTH-02)</option>
                <option value="SOUTH-03">South Center (SOUTH-03)</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '0.25rem' }}>Employment Type</label>
              <select
                value={employmentType}
                onChange={(e) => {
                  setEmploymentType(e.target.value);
                  setPagination((prev) => ({ ...prev, page: 1 }));
                }}
                style={{ width: '100%', padding: '0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff' }}
              >
                <option value="all">All Employment Types</option>
                <option value="full_time">Full Time</option>
                <option value="part_time">Part Time</option>
                <option value="contract">Contract</option>
                <option value="intern">Intern / Resident</option>
                <option value="consultant">Consultant</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '0.25rem' }}>Joining Date From</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPagination((prev) => ({ ...prev, page: 1 }));
                }}
                style={{ width: '100%', padding: '0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '0.25rem' }}>Joining Date To</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPagination((prev) => ({ ...prev, page: 1 }));
                }}
                style={{ width: '100%', padding: '0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 2. Employee Summary Cards (8 cards from actual database) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.85rem' }}>
        {/* 1. Total Employees */}
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Total Staff</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#f1f5f9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Users size={16} />
            </div>
          </div>
          <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#0f172a' }}>
            {summaryLoading ? '—' : summary.totalEmployees}
          </h3>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Hospital roster</span>
        </div>

        {/* 2. Active Employees */}
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Active</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <UserCheck size={16} />
            </div>
          </div>
          <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#16a34a' }}>
            {summaryLoading ? '—' : summary.activeEmployees}
          </h3>
          <span style={{ fontSize: '0.7rem', color: '#16a34a' }}>Operational status</span>
        </div>

        {/* 3. Inactive Employees */}
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Inactive</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <UserX size={16} />
            </div>
          </div>
          <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#dc2626' }}>
            {summaryLoading ? '—' : summary.inactiveEmployees}
          </h3>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Deactivated</span>
        </div>

        {/* 4. On Probation */}
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>On Probation</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Clock size={16} />
            </div>
          </div>
          <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#b45309' }}>
            {summaryLoading ? '—' : summary.onProbation}
          </h3>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Under assessment</span>
        </div>

        {/* 5. On Notice Period */}
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>On Notice</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#ffedd5', color: '#c2410c', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <AlertCircle size={16} />
            </div>
          </div>
          <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#c2410c' }}>
            {summaryLoading ? '—' : summary.onNoticePeriod}
          </h3>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Transitioning</span>
        </div>

        {/* 6. Newly Joined Employees */}
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>New (30d)</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#f3e8ff', color: '#9333ea', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Sparkles size={16} />
            </div>
          </div>
          <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#9333ea' }}>
            {summaryLoading ? '—' : summary.newlyJoined}
          </h3>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Recent onboarding</span>
        </div>

        {/* 7. Employees on Leave */}
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>On Leave Today</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Calendar size={16} />
            </div>
          </div>
          <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#0284c7' }}>
            {summaryLoading ? '—' : summary.onLeave}
          </h3>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Approved leaves</span>
        </div>

        {/* 8. Department Count */}
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Departments</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#ecfeff', color: '#0891b2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Building2 size={16} />
            </div>
          </div>
          <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#0891b2' }}>
            {summaryLoading ? '—' : summary.departmentCount}
          </h3>
          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Clinical & support</span>
        </div>
      </div>

      {/* 3. Bulk Action Toolbar (appears when rows are selected) */}
      {selectedIds.length > 0 && (
        <div
          style={{
            background: '#0f172a',
            color: '#ffffff',
            borderRadius: '10px',
            padding: '0.75rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ background: '#0891b2', padding: '0.2rem 0.6rem', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 700 }}>
              {selectedIds.length}
            </span>
            <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>
              staff member(s) selected
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => setBulkModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                background: '#334155',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                padding: '0.45rem 0.85rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Layers size={14} />
              <span>Bulk Actions</span>
            </button>

            <button
              onClick={() => setSelectedIds([])}
              style={{
                background: 'transparent',
                border: '1px solid #475569',
                color: '#cbd5e1',
                borderRadius: '6px',
                padding: '0.45rem 0.75rem',
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              Deselect All
            </button>
          </div>
        </div>
      )}

      {/* 4. Staff Directory Table Card */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        {tableError ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#b91c1c' }}>
            <AlertCircle size={32} style={{ margin: '0 auto 0.5rem auto' }} />
            <p style={{ margin: '0 0 0.5rem 0', fontWeight: 600 }}>{tableError}</p>
            <button
              onClick={fetchEmployees}
              style={{
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                padding: '0.4rem 0.9rem',
                fontSize: '0.85rem',
                cursor: 'pointer',
              }}
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div style={{ textAlign: 'center', padding: '3.5rem 0', color: '#64748b' }}>
            <RefreshCw className="animate-spin" size={28} style={{ margin: '0 auto 0.5rem auto', color: '#0891b2' }} />
            <p style={{ margin: 0, fontSize: '0.9rem' }}>Querying hospital employee database...</p>
          </div>
        ) : employees.length > 0 ? (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left', background: '#f8fafc' }}>
                    <th style={{ padding: '0.75rem 0.8rem', width: '40px' }}>
                      <input
                        type="checkbox"
                        checked={employees.length > 0 && selectedIds.length === employees.length}
                        onChange={handleSelectAll}
                        style={{ cursor: 'pointer' }}
                      />
                    </th>
                    <th
                      onClick={() => handleSort('employeeId')}
                      style={{ padding: '0.75rem 0.8rem', cursor: 'pointer', userSelect: 'none' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <span>Employee ID</span>
                        {sortBy === 'employeeId' ? (
                          sortOrder === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                        ) : (
                          <ArrowUpDown size={13} style={{ color: '#cbd5e1' }} />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('firstName')}
                      style={{ padding: '0.75rem 0.8rem', cursor: 'pointer', userSelect: 'none' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <span>Full Name & Contact</span>
                        {sortBy === 'firstName' ? (
                          sortOrder === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                        ) : (
                          <ArrowUpDown size={13} style={{ color: '#cbd5e1' }} />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('designation')}
                      style={{ padding: '0.75rem 0.8rem', cursor: 'pointer', userSelect: 'none' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <span>Designation & Role</span>
                        {sortBy === 'designation' ? (
                          sortOrder === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                        ) : (
                          <ArrowUpDown size={13} style={{ color: '#cbd5e1' }} />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('department')}
                      style={{ padding: '0.75rem 0.8rem', cursor: 'pointer', userSelect: 'none' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <span>Department & Branch</span>
                        {sortBy === 'department' ? (
                          sortOrder === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                        ) : (
                          <ArrowUpDown size={13} style={{ color: '#cbd5e1' }} />
                        )}
                      </div>
                    </th>
                    <th style={{ padding: '0.75rem 0.8rem' }}>Type</th>
                    <th
                      onClick={() => handleSort('joiningDate')}
                      style={{ padding: '0.75rem 0.8rem', cursor: 'pointer', userSelect: 'none' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <span>Joining Date</span>
                        {sortBy === 'joiningDate' ? (
                          sortOrder === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                        ) : (
                          <ArrowUpDown size={13} style={{ color: '#cbd5e1' }} />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('status')}
                      style={{ padding: '0.75rem 0.8rem', cursor: 'pointer', userSelect: 'none' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <span>Status</span>
                        {sortBy === 'status' ? (
                          sortOrder === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                        ) : (
                          <ArrowUpDown size={13} style={{ color: '#cbd5e1' }} />
                        )}
                      </div>
                    </th>
                    <th style={{ padding: '0.75rem 0.8rem', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((emp) => {
                    const badge = getStatusBadge(emp.status);
                    const isSelected = selectedIds.includes(emp.id);
                    return (
                      <tr
                        key={emp.id}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          background: isSelected ? '#f0fdfa' : '#ffffff',
                          transition: 'background 0.1s ease',
                        }}
                      >
                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleSelectOne(emp.id)}
                            style={{ cursor: 'pointer' }}
                          />
                        </td>

                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <div
                              style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '8px',
                                background: '#ecfeff',
                                color: '#0891b2',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '0.85rem',
                              }}
                            >
                              {emp.firstName ? emp.firstName[0].toUpperCase() : 'E'}
                            </div>
                            <span style={{ fontWeight: 600, color: '#0891b2' }}>{emp.employeeId}</span>
                          </div>
                        </td>

                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{emp.fullName}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {emp.email} {emp.phone && `• ${emp.phone}`}
                          </div>
                        </td>

                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          <div style={{ color: '#0f172a', fontWeight: 500 }}>{emp.designation}</div>
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: '0.15rem',
                              background: '#f1f5f9',
                              color: '#475569',
                              padding: '0.15rem 0.45rem',
                              borderRadius: '4px',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                            }}
                          >
                            {emp.roleName}
                          </span>
                        </td>

                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          <div style={{ color: '#334155' }}>{emp.department}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Branch: {emp.branch || 'MAIN-01'}</div>
                        </td>

                        <td style={{ padding: '0.75rem 0.8rem', textTransform: 'capitalize', color: '#475569' }}>
                          {emp.employmentType?.replace('_', ' ') || 'Full Time'}
                        </td>

                        <td style={{ padding: '0.75rem 0.8rem', color: '#64748b' }}>
                          {emp.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : '—'}
                        </td>

                        <td style={{ padding: '0.75rem 0.8rem' }}>
                          <span
                            style={{
                              background: badge.bg,
                              color: badge.text,
                              padding: '0.2rem 0.55rem',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              textTransform: 'capitalize',
                              display: 'inline-block',
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>

                        <td style={{ padding: '0.75rem 0.8rem', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                            <button
                              onClick={() => setProfileModalState({ isOpen: true, employeeId: emp.id, initialTab: 'overview' })}
                              title="View Employee Profile"
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '0.3rem 0.55rem',
                                fontSize: '0.75rem',
                                color: '#0891b2',
                                fontWeight: 500,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                              }}
                            >
                              <Eye size={13} />
                              <span>View</span>
                            </button>

                            <button
                              onClick={() => setFormModalState({ isOpen: true, mode: 'edit', initialData: emp })}
                              title="Edit Employee"
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '0.3rem 0.45rem',
                                color: '#334155',
                                cursor: 'pointer',
                              }}
                            >
                              <Edit3 size={13} />
                            </button>

                            <button
                              onClick={() => setStatusModalState({ isOpen: true, employee: emp })}
                              title="Change Status"
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '0.3rem 0.45rem',
                                color: emp.status === 'active' ? '#b45309' : '#16a34a',
                                cursor: 'pointer',
                              }}
                            >
                              <Clock size={13} />
                            </button>

                            <button
                              onClick={() => setProfileModalState({ isOpen: true, employeeId: emp.id, initialTab: 'documents' })}
                              title="Documents"
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '0.3rem 0.45rem',
                                color: '#475569',
                                cursor: 'pointer',
                              }}
                            >
                              <FileText size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination & Limit Selection */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '1.25rem',
                paddingTop: '1rem',
                borderTop: '1px solid #f1f5f9',
                fontSize: '0.85rem',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span style={{ color: '#64748b' }}>
                  Showing {((pagination.page - 1) * pagination.limit) + 1} to{' '}
                  {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} staff records
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#64748b' }}>
                  <span>Show:</span>
                  <select
                    value={pagination.limit}
                    onChange={(e) => setPagination((prev) => ({ ...prev, limit: Number(e.target.value), page: 1 }))}
                    style={{ padding: '0.25rem 0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                  >
                    <option value={10}>10</option>
                    <option value={15}>15</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <button
                  disabled={pagination.page <= 1}
                  onClick={() => setPagination((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '0.35rem 0.65rem',
                    cursor: pagination.page <= 1 ? 'not-allowed' : 'pointer',
                    color: pagination.page <= 1 ? '#94a3b8' : '#334155',
                  }}
                >
                  <ChevronLeft size={16} />
                </button>
                <span style={{ padding: '0 0.5rem', color: '#334155', fontWeight: 600 }}>
                  Page {pagination.page} of {pagination.totalPages || 1}
                </span>
                <button
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '0.35rem 0.65rem',
                    cursor: pagination.page >= pagination.totalPages ? 'not-allowed' : 'pointer',
                    color: pagination.page >= pagination.totalPages ? '#94a3b8' : '#334155',
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: '3.5rem 0', color: '#94a3b8' }}>
            <Users size={42} style={{ margin: '0 auto 0.75rem auto', color: '#cbd5e1' }} />
            <h4 style={{ margin: '0 0 0.35rem 0', color: '#334155', fontSize: '1.05rem' }}>
              No staff members found matching criteria
            </h4>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem' }}>
              Try clearing search terms or selecting another department or role filter.
            </p>
            <button
              onClick={handleClearFilters}
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '0.45rem 0.95rem',
                fontSize: '0.85rem',
                color: '#0891b2',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Reset All Filters
            </button>
          </div>
        )}
      </div>

      {/* 5. Modals */}
      {/* Employee Profile Detailed Modal (8 tabs) */}
      {profileModalState.isOpen && (
        <EmployeeProfileModal
          isOpen={profileModalState.isOpen}
          employeeId={profileModalState.employeeId}
          initialTab={profileModalState.initialTab}
          onClose={() => setProfileModalState({ isOpen: false, employeeId: null, initialTab: 'overview' })}
          onEmployeeUpdated={() => {
            fetchSummary();
            fetchEmployees();
          }}
        />
      )}

      {/* Add / Edit Employee Modal */}
      {formModalState.isOpen && (
        <EmployeeFormModal
          isOpen={formModalState.isOpen}
          mode={formModalState.mode}
          initialData={formModalState.initialData}
          onClose={() => setFormModalState({ isOpen: false, mode: 'create', initialData: null })}
          onSuccess={() => {
            fetchSummary();
            fetchEmployees();
          }}
        />
      )}

      {/* Change Employment Status Modal */}
      {statusModalState.isOpen && (
        <EmployeeStatusModal
          isOpen={statusModalState.isOpen}
          employee={statusModalState.employee}
          onClose={() => setStatusModalState({ isOpen: false, employee: null })}
          onSuccess={() => {
            fetchSummary();
            fetchEmployees();
          }}
        />
      )}

      {/* Bulk Action Modal */}
      {bulkModalOpen && (
        <EmployeeBulkModal
          isOpen={bulkModalOpen}
          selectedEmployees={selectedEmployeeObjects}
          onClose={() => setBulkModalOpen(false)}
          onSuccess={() => {
            setSelectedIds([]);
            fetchSummary();
            fetchEmployees();
          }}
        />
      )}
    </div>
  );
}
