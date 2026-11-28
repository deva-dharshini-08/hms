/**
 * Doctor Clinical Workspace — Reports Tab
 *
 * Full production-grade clinical reporting and performance analytics module.
 *
 * Features:
 * - Real backend statistics from /api/v1/doctor/reports endpoints
 * - Date-range filter with presets: Today, Last 7 Days, Last 30 Days, This Month
 * - Doctor clinical KPIs: Total Appointments, Completed, Upcoming, Cancelled, Completion Rate, Unique Patients
 * - Consultation Trends Bar Chart with interactive daily tooltips
 * - Status & Appointment Type distribution breakdown
 * - Clinical Care Activity summary (Prescriptions, Lab, Radiology, Follow-ups, Consultation Notes)
 * - Server-side paginated detailed appointments table with patient search & status filter
 * - Real CSV export with backend audit logging and print-ready layout
 * - Strict doctor isolation: authenticated physician views only their own data
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileText,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  XCircle,
  TrendingUp,
  Users,
  Pill,
  Microscope,
  Image,
  History,
  Download,
  Printer,
  RefreshCw,
  Search,
  Filter,
  Eye,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Stethoscope,
  Activity,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../../context/useAuth';
import { doctorService } from '../../../services/doctor.service';
import './DoctorReportsTab.css';

// Status badge helper
function ReportStatusBadge({ status }) {
  const styles = {
    Completed: { bg: 'rgba(5, 150, 105, 0.1)', color: '#059669', border: 'rgba(5, 150, 105, 0.25)' },
    Confirmed: { bg: 'rgba(8, 145, 178, 0.1)', color: '#0891b2', border: 'rgba(8, 145, 178, 0.25)' },
    'In-Progress': { bg: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', border: 'rgba(99, 102, 241, 0.25)' },
    Waiting: { bg: 'rgba(245, 158, 11, 0.1)', color: '#d97706', border: 'rgba(245, 158, 11, 0.25)' },
    'Checked In': { bg: 'rgba(14, 165, 233, 0.1)', color: '#0ea5e9', border: 'rgba(14, 165, 233, 0.25)' },
    Pending: { bg: 'rgba(245, 158, 11, 0.1)', color: '#d97706', border: 'rgba(245, 158, 11, 0.25)' },
    Cancelled: { bg: 'rgba(100, 116, 139, 0.1)', color: '#64748b', border: 'rgba(100, 116, 139, 0.25)' },
    'No Show': { bg: 'rgba(220, 38, 38, 0.1)', color: '#dc2626', border: 'rgba(220, 38, 38, 0.25)' },
    Rescheduled: { bg: 'rgba(124, 58, 237, 0.1)', color: '#7c3aed', border: 'rgba(124, 58, 237, 0.25)' },
  };

  const s = styles[status] || { bg: 'rgba(100, 116, 139, 0.1)', color: '#64748b', border: 'transparent' };

  return (
    <span
      style={{
        display: 'inline-block',
        padding: '0.2rem 0.55rem',
        borderRadius: '9999px',
        fontSize: '0.72rem',
        fontWeight: 600,
        background: s.bg,
        color: s.color,
        border: `1px solid ${s.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      {status === 'No Show' ? 'Missed / No Show' : status}
    </span>
  );
}

// Preset helpers
const getPresetDates = (presetKey) => {
  const now = new Date();
  const formatYMD = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  if (presetKey === 'today') {
    const todayStr = formatYMD(now);
    return { start: todayStr, end: todayStr };
  }
  if (presetKey === 'last7') {
    const past7 = new Date(now);
    past7.setDate(past7.getDate() - 6);
    return { start: formatYMD(past7), end: formatYMD(now) };
  }
  if (presetKey === 'thisMonth') {
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: formatYMD(firstDay), end: formatYMD(now) };
  }
  // default: last30
  const past30 = new Date(now);
  past30.setDate(past30.getDate() - 29);
  return { start: formatYMD(past30), end: formatYMD(now) };
};

export default function DoctorReportsTab({ onNavigateTab, onOpenPatientRecord }) {
  const { user } = useAuth();

  // Active quick preset: 'last30' | 'today' | 'last7' | 'thisMonth' | 'custom'
  const [activePreset, setActivePreset] = useState('last30');

  // Date filters
  const initialDates = useMemo(() => getPresetDates('last30'), []);
  const [startDate, setStartDate] = useState(initialDates.start);
  const [endDate, setEndDate] = useState(initialDates.end);
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');

  // Loading & State
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingDetailed, setLoadingDetailed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');

  // Overview report data
  const [overviewData, setOverviewData] = useState(null);

  // Detailed records table state
  const [detailedRecords, setDetailedRecords] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [searchTerm, setSearchTerm] = useState('');
  const [hoveredBarIndex, setHoveredBarIndex] = useState(null);

  // Fetch Overview Data
  const fetchOverview = useCallback(async () => {
    try {
      setLoadingOverview(true);
      setError(null);

      const params = {
        startDate,
        endDate,
        ...(statusFilter !== 'All' ? { status: statusFilter } : {}),
        ...(typeFilter !== 'All' ? { appointmentType: typeFilter } : {}),
      };

      const res = await doctorService.getReportsOverview(params);
      // Support both unwrapped (res.data) and wrapped (res.data.data) responses
      const overview = res?.data?.kpis
        ? res.data
        : res?.data?.data?.kpis
        ? res.data.data
        : res?.kpis
        ? res
        : res?.data || null;

      if (overview && (overview.kpis || res?.success || res?.data?.success)) {
        setOverviewData(overview);
      } else {
        throw new Error(res?.message || res?.data?.message || 'Failed to retrieve reports overview');
      }
    } catch (err) {
      console.error('Error fetching doctor report overview:', err);
      setError(err?.response?.data?.message || err.message || 'Error loading report data');
    } finally {
      setLoadingOverview(false);
    }
  }, [startDate, endDate, statusFilter, typeFilter]);

  // Fetch Detailed Table Data
  const fetchDetailed = useCallback(
    async (pageToLoad = 1) => {
      try {
        setLoadingDetailed(true);
        const params = {
          startDate,
          endDate,
          page: pageToLoad,
          limit: pagination.limit,
          ...(statusFilter !== 'All' ? { status: statusFilter } : {}),
          ...(typeFilter !== 'All' ? { appointmentType: typeFilter } : {}),
          ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        };

        const res = await doctorService.getDetailedReports(params);
        const detailed = res?.reports
          ? res
          : res?.data?.reports
          ? res.data
          : res?.data?.data?.reports
          ? res.data.data
          : null;

        if (detailed) {
          setDetailedRecords(detailed.reports || []);
          setPagination(detailed.pagination || { page: 1, limit: 10, total: 0, pages: 1 });
        }
      } catch (err) {
        console.error('Error fetching detailed report table:', err);
      } finally {
        setLoadingDetailed(false);
      }
    },
    [startDate, endDate, statusFilter, typeFilter, searchTerm, pagination.limit]
  );

  // Initial load and filter change trigger
  useEffect(() => {
    fetchOverview();
    fetchDetailed(1);
  }, [fetchOverview, fetchDetailed]);

  // Handle Preset Clicks
  const handlePresetSelect = (presetKey) => {
    setActivePreset(presetKey);
    const { start, end } = getPresetDates(presetKey);
    setStartDate(start);
    setEndDate(end);
  };

  // Reset Filters
  const handleResetFilters = () => {
    setActivePreset('last30');
    const { start, end } = getPresetDates('last30');
    setStartDate(start);
    setEndDate(end);
    setStatusFilter('All');
    setTypeFilter('All');
    setSearchTerm('');
  };

  // Handle CSV Export
  const handleExportCSV = async () => {
    try {
      setExporting(true);
      setError(null);
      const params = {
        startDate,
        endDate,
        format: 'csv',
        ...(statusFilter !== 'All' ? { status: statusFilter } : {}),
        ...(typeFilter !== 'All' ? { appointmentType: typeFilter } : {}),
      };

      const res = await doctorService.exportReports(params);

      // Handle both raw Blob and nested data Blob
      const rawData = res instanceof Blob ? res : res?.data instanceof Blob ? res.data : res?.data || res;
      const blob = rawData instanceof Blob ? rawData : new Blob([rawData], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `doctor_report_${startDate}_to_${endDate}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);

      setSuccessMessage('Report exported to CSV successfully.');
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      console.error('Export error:', err);
      setError('Failed to export CSV report. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  // Handle Print Report
  const handlePrint = () => {
    window.print();
  };

  // Derived Trend Bar max calculation
  const maxTrendTotal = useMemo(() => {
    if (!overviewData?.trends || overviewData.trends.length === 0) return 1;
    const totals = overviewData.trends.map((t) => t.total);
    return Math.max(...totals, 5);
  }, [overviewData]);

  const kpis = overviewData?.kpis || {};
  const clinicalActivity = overviewData?.clinicalActivity || {};
  const doctor = overviewData?.doctor || {};

  return (
    <div className="doc-reports-tab">
      {/* ── SECTION 1: HEADER & BREADCRUMB ── */}
      <div className="doc-reports__header">
        <div className="doc-reports__title-area">
          <div className="doc-reports__breadcrumbs">
            <span>Doctor Clinical Workspace</span>
            <span>/</span>
            <span>Reports</span>
          </div>
          <h1>Clinical Activity &amp; Performance Reports</h1>
          <p className="doc-reports__subtitle">
            Review your consultations, patient throughput, completion rates, and clinical activities.
          </p>

          <div className="doc-reports__doctor-pill">
            <Stethoscope size={14} />
            <span>
              {doctor.name || (user?.fullName ? `Dr. ${user.fullName}` : 'Attending Physician')} •{' '}
              {doctor.specialization || 'Specialist'} ({doctor.department || 'Clinical Medicine'})
            </span>
          </div>
        </div>

        <div className="doc-reports__actions">
          <button
            type="button"
            className="doc-reports__btn doc-reports__btn--outline"
            onClick={handlePrint}
            title="Print Friendly Clinical Summary"
          >
            <Printer size={15} />
            <span>Print Report</span>
          </button>

          </div>
      </div>

      {/* ── ALERTS (ERROR & SUCCESS) ── */}
      {error && (
        <div className="doc-reports__alert doc-reports__alert--error">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}
      {successMessage && (
        <div className="doc-reports__alert doc-reports__alert--success">
          <CheckCircle2 size={16} />
          <span>{successMessage}</span>
        </div>
      )}

      {/* ── SECTION 2: DATE RANGE & FILTER TOOLBAR ── */}
      <div className="doc-reports__filter-card">
        <div className="doc-reports__presets-row">
          <div className="doc-reports__preset-buttons">
            <button
              type="button"
              className={`doc-reports__preset-btn ${activePreset === 'today' ? 'doc-reports__preset-btn--active' : ''}`}
              onClick={() => handlePresetSelect('today')}
            >
              Today
            </button>
            <button
              type="button"
              className={`doc-reports__preset-btn ${activePreset === 'last7' ? 'doc-reports__preset-btn--active' : ''}`}
              onClick={() => handlePresetSelect('last7')}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              className={`doc-reports__preset-btn ${activePreset === 'last30' ? 'doc-reports__preset-btn--active' : ''}`}
              onClick={() => handlePresetSelect('last30')}
            >
              Last 30 Days
            </button>
            <button
              type="button"
              className={`doc-reports__preset-btn ${activePreset === 'thisMonth' ? 'doc-reports__preset-btn--active' : ''}`}
              onClick={() => handlePresetSelect('thisMonth')}
            >
              This Month
            </button>
          </div>

          <div className="doc-reports__period-display">
            <Calendar size={14} />
            <span>
              Period: <strong>{startDate}</strong> to <strong>{endDate}</strong> (
              {overviewData?.period?.rangeDays || 30} days)
            </span>
          </div>
        </div>

        <div className="doc-reports__custom-row">
          <div className="doc-reports__input-group">
            <label>Start Date</label>
            <input
              type="date"
              className="doc-reports__input"
              value={startDate}
              onChange={(e) => {
                setActivePreset('custom');
                setStartDate(e.target.value);
              }}
            />
          </div>

          <div className="doc-reports__input-group">
            <label>End Date</label>
            <input
              type="date"
              className="doc-reports__input"
              value={endDate}
              onChange={(e) => {
                setActivePreset('custom');
                setEndDate(e.target.value);
              }}
            />
          </div>

          <div className="doc-reports__input-group">
            <label>Status</label>
            <select
              className="doc-reports__input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Statuses</option>
              <option value="Completed">Completed</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Pending">Pending</option>
              <option value="Waiting">Waiting</option>
              <option value="Checked In">Checked In</option>
              <option value="In-Progress">In-Progress</option>
              <option value="Cancelled">Cancelled</option>
              <option value="No Show">No Show (Missed)</option>
              <option value="Rescheduled">Rescheduled</option>
            </select>
          </div>

          <div className="doc-reports__input-group">
            <label>Appointment Type</label>
            <select
              className="doc-reports__input"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="All">All Types</option>
              <option value="Consultation">Consultation</option>
              <option value="Follow-up">Follow-up</option>
              <option value="Emergency">Emergency</option>
              <option value="Routine Checkup">Routine Checkup</option>
              <option value="General OPD">General OPD</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', height: '100%', paddingBottom: '2px' }}>
            <button
              type="button"
              className="doc-reports__reset-link"
              onClick={handleResetFilters}
              title="Reset all filters to defaults"
            >
              <RotateCcw size={13} />
              <span>Clear Filters</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── SECTION 3: CONSULTATION & APPOINTMENT SUMMARY CARDS (KPIS) ── */}
      <div className="doc-reports__kpi-grid">
        {/* Total Appointments */}
        <div className="doc-reports__kpi-card">
          <div className="doc-reports__kpi-content">
            <span className="doc-reports__kpi-title">Total Appointments</span>
            <span className="doc-reports__kpi-value">{kpis.totalAppointments ?? 0}</span>
            <span className="doc-reports__kpi-subtext">Booked in selected period</span>
          </div>
          <div className="doc-reports__kpi-icon" style={{ background: 'rgba(8, 145, 178, 0.1)', color: '#0891b2' }}>
            <Calendar size={22} />
          </div>
        </div>

        {/* Completed Consultations */}
        <div className="doc-reports__kpi-card">
          <div className="doc-reports__kpi-content">
            <span className="doc-reports__kpi-title">Completed Consultations</span>
            <span className="doc-reports__kpi-value" style={{ color: '#059669' }}>
              {kpis.completedConsultations ?? 0}
            </span>
            <span className="doc-reports__kpi-subtext">Documented &amp; finished</span>
          </div>
          <div className="doc-reports__kpi-icon" style={{ background: 'rgba(5, 150, 105, 0.1)', color: '#059669' }}>
            <CheckCircle2 size={22} />
          </div>
        </div>

        {/* Scheduled / Upcoming */}
        <div className="doc-reports__kpi-card">
          <div className="doc-reports__kpi-content">
            <span className="doc-reports__kpi-title">Scheduled / Upcoming</span>
            <span className="doc-reports__kpi-value" style={{ color: '#2563eb' }}>
              {kpis.scheduledAppointments ?? 0}
            </span>
            <span className="doc-reports__kpi-subtext">Pending or in waiting queue</span>
          </div>
          <div className="doc-reports__kpi-icon" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb' }}>
            <Clock size={22} />
          </div>
        </div>

        {/* Completion Rate */}
        <div className="doc-reports__kpi-card">
          <div className="doc-reports__kpi-content">
            <span className="doc-reports__kpi-title">Completion Rate</span>
            <span className="doc-reports__kpi-value">{kpis.completionRate ?? 0}%</span>
            <span className="doc-reports__kpi-subtext">Completed / Decided consultations</span>
          </div>
          <div className="doc-reports__kpi-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: '#7c3aed' }}>
            <TrendingUp size={22} />
          </div>
        </div>

        {/* Cancelled & No-Show */}
        <div className="doc-reports__kpi-card">
          <div className="doc-reports__kpi-content">
            <span className="doc-reports__kpi-title">Cancelled &amp; Missed</span>
            <span className="doc-reports__kpi-value" style={{ color: '#dc2626' }}>
              {(kpis.cancelledAppointments || 0) + (kpis.noShowAppointments || 0)}
            </span>
            <span className="doc-reports__kpi-subtext">
              {kpis.cancelledAppointments || 0} Cancelled • {kpis.noShowAppointments || 0} No-Show
            </span>
          </div>
          <div className="doc-reports__kpi-icon" style={{ background: 'rgba(220, 38, 38, 0.1)', color: '#dc2626' }}>
            <XCircle size={22} />
          </div>
        </div>

        {/* Unique Patients Consulted */}
        <div className="doc-reports__kpi-card">
          <div className="doc-reports__kpi-content">
            <span className="doc-reports__kpi-title">Unique Patients</span>
            <span className="doc-reports__kpi-value">{kpis.totalUniquePatients ?? 0}</span>
            <span className="doc-reports__kpi-subtext">
              {kpis.newPatients ?? 0} New • {kpis.returningPatients ?? 0} Returning
            </span>
          </div>
          <div className="doc-reports__kpi-icon" style={{ background: 'rgba(14, 165, 233, 0.1)', color: '#0ea5e9' }}>
            <Users size={22} />
          </div>
        </div>
      </div>

      {/* ── SECTION 4: CHARTS & PERFORMANCE VISUALIZATIONS ── */}
      <div className="doc-reports__charts-grid">
        {/* Daily Consultation Trends */}
        <div className="doc-reports__card">
          <div className="doc-reports__card-header">
            <div className="doc-reports__card-title-box">
              <Activity size={18} style={{ color: '#0891b2' }} />
              <div>
                <h3 className="doc-reports__card-title">Consultation Activity Over Time</h3>
                <span className="doc-reports__card-subtitle">
                  Daily appointment volume by completion status
                </span>
              </div>
            </div>
          </div>

          <div className="doc-reports__trend-chart">
            {overviewData?.trends && overviewData.trends.length > 0 ? (
              <div className="doc-reports__trend-bars">
                {overviewData.trends.map((item, idx) => {
                  const heightPercent = Math.max(5, (item.total / maxTrendTotal) * 100);
                  const completedHeight = item.total > 0 ? (item.completed / item.total) * 100 : 0;
                  const cancelledHeight = item.total > 0 ? ((item.cancelled + item.noShow) / item.total) * 100 : 0;
                  const scheduledHeight = item.total > 0 ? (item.scheduled / item.total) * 100 : 0;

                  const dateParts = item.date.split('-');
                  const displayDay = `${dateParts[1]}/${dateParts[2]}`;

                  return (
                    <div
                      key={item.date}
                      className="doc-reports__trend-col"
                      onMouseEnter={() => setHoveredBarIndex(idx)}
                      onMouseLeave={() => setHoveredBarIndex(null)}
                    >
                      {hoveredBarIndex === idx && (
                        <div className="doc-reports__trend-tooltip">
                          <div>
                            <strong>{item.date}</strong>
                          </div>
                          <div>Total: {item.total}</div>
                          <div>Completed: {item.completed}</div>
                          <div>Scheduled: {item.scheduled}</div>
                          <div>Cancelled/No Show: {item.cancelled + item.noShow}</div>
                        </div>
                      )}

                      <div
                        className="doc-reports__bar-stack"
                        style={{ height: `${heightPercent}%`, minHeight: item.total > 0 ? '12px' : '4px' }}
                      >
                        {item.total > 0 ? (
                          <>
                            {completedHeight > 0 && (
                              <div
                                className="doc-reports__bar-segment"
                                style={{ height: `${completedHeight}%`, background: '#059669' }}
                              />
                            )}
                            {scheduledHeight > 0 && (
                              <div
                                className="doc-reports__bar-segment"
                                style={{ height: `${scheduledHeight}%`, background: '#0891b2' }}
                              />
                            )}
                            {cancelledHeight > 0 && (
                              <div
                                className="doc-reports__bar-segment"
                                style={{ height: `${cancelledHeight}%`, background: '#dc2626' }}
                              />
                            )}
                          </>
                        ) : (
                          <div style={{ height: '4px', background: '#e2e8f0' }} />
                        )}
                      </div>

                      {/* Display date tick for selected intervals */}
                      {(overviewData.trends.length <= 14 || idx % Math.ceil(overviewData.trends.length / 10) === 0) && (
                        <span className="doc-reports__trend-label">{displayDay}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="doc-reports__empty-state">
                <Calendar size={36} className="doc-reports__empty-icon" />
                <h4>No Appointment Activity</h4>
                <p>No recorded appointments found in this date range.</p>
              </div>
            )}

            <div className="doc-reports__chart-legend">
              <div className="doc-reports__legend-item">
                <span className="doc-reports__legend-color" style={{ background: '#059669' }} />
                <span>Completed</span>
              </div>
              <div className="doc-reports__legend-item">
                <span className="doc-reports__legend-color" style={{ background: '#0891b2' }} />
                <span>Scheduled / Active</span>
              </div>
              <div className="doc-reports__legend-item">
                <span className="doc-reports__legend-color" style={{ background: '#dc2626' }} />
                <span>Cancelled / Missed</span>
              </div>
            </div>
          </div>
        </div>

        {/* Appointment Status Distribution */}
        <div className="doc-reports__card">
          <div className="doc-reports__card-header">
            <div className="doc-reports__card-title-box">
              <TrendingUp size={18} style={{ color: '#0891b2' }} />
              <div>
                <h3 className="doc-reports__card-title">Status Distribution</h3>
                <span className="doc-reports__card-subtitle">Volume breakdown by appointment state</span>
              </div>
            </div>
          </div>

          <div className="doc-reports__distribution-list">
            {overviewData?.statusDistribution && overviewData.statusDistribution.length > 0 ? (
              overviewData.statusDistribution.map((item) => {
                let barColor = '#0891b2';
                if (item.status === 'Completed') barColor = '#059669';
                if (item.status === 'Cancelled' || item.status === 'No Show') barColor = '#dc2626';
                if (item.status === 'In-Progress') barColor = '#6366f1';
                if (item.status === 'Waiting' || item.status === 'Pending') barColor = '#d97706';

                return (
                  <div key={item.status} className="doc-reports__dist-item">
                    <div className="doc-reports__dist-meta">
                      <span className="doc-reports__dist-name">
                        <ReportStatusBadge status={item.status} />
                      </span>
                      <span className="doc-reports__dist-stat">
                        {item.count} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="doc-reports__dist-bar-track">
                      <div
                        className="doc-reports__dist-bar-fill"
                        style={{ width: `${Math.max(item.percentage, item.count > 0 ? 3 : 0)}%`, background: barColor }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="doc-reports__empty-state" style={{ padding: '2rem 1rem' }}>
                <p>No distribution data for current filters.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── SECTION 5: CLINICAL CARE ACTIVITY REPORT ── */}
      <div className="doc-reports__card">
        <div className="doc-reports__card-header">
          <div className="doc-reports__card-title-box">
            <Stethoscope size={18} style={{ color: '#0891b2' }} />
            <div>
              <h3 className="doc-reports__card-title">Clinical Care Activity</h3>
              <span className="doc-reports__card-subtitle">
                Prescriptions, diagnostics, follow-ups, and documentation ordered in this period
              </span>
            </div>
          </div>
        </div>

        <div className="doc-reports__care-grid">
          {/* Prescriptions Created */}
          <div className="doc-reports__care-card">
            <div className="doc-reports__care-icon" style={{ background: 'rgba(217, 119, 6, 0.1)', color: '#d97706' }}>
              <Pill size={22} />
            </div>
            <div>
              <div className="doc-reports__care-count">{clinicalActivity.prescriptionsCreated ?? 0}</div>
              <div className="doc-reports__care-label">Prescriptions Created</div>
            </div>
          </div>

          {/* Laboratory Investigations */}
          <div className="doc-reports__care-card">
            <div className="doc-reports__care-icon" style={{ background: 'rgba(8, 145, 178, 0.1)', color: '#0891b2' }}>
              <Microscope size={22} />
            </div>
            <div>
              <div className="doc-reports__care-count">{clinicalActivity.labInvestigationsRequested ?? 0}</div>
              <div className="doc-reports__care-label">Lab Orders Requested</div>
            </div>
          </div>

          {/* Radiology Investigations */}
          <div className="doc-reports__care-card">
            <div className="doc-reports__care-icon" style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1' }}>
              <Image size={22} />
            </div>
            <div>
              <div className="doc-reports__care-count">{clinicalActivity.radiologyInvestigationsRequested ?? 0}</div>
              <div className="doc-reports__care-label">Radiology Orders Requested</div>
            </div>
          </div>

          {/* Follow-up Appointments */}
          <div className="doc-reports__care-card">
            <div className="doc-reports__care-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: '#7c3aed' }}>
              <History size={22} />
            </div>
            <div>
              <div className="doc-reports__care-count">{clinicalActivity.followUpsScheduled ?? 0}</div>
              <div className="doc-reports__care-label">Follow-ups Scheduled</div>
            </div>
          </div>

          {/* Consultation Notes Completed */}
          <div className="doc-reports__care-card">
            <div className="doc-reports__care-icon" style={{ background: 'rgba(5, 150, 105, 0.1)', color: '#059669' }}>
              <FileText size={22} />
            </div>
            <div>
              <div className="doc-reports__care-count">{clinicalActivity.consultationNotesCompleted ?? 0}</div>
              <div className="doc-reports__care-label">Consultation Notes Filed</div>
            </div>
          </div>
        </div>
      </div>

      {/* ── SECTION 6: DETAILED APPOINTMENT & CONSULTATION TABLE ── */}
      <div className="doc-reports__table-card">
        <div className="doc-reports__table-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={18} style={{ color: '#0891b2' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
              Detailed Appointment Records ({pagination.total})
            </h3>
          </div>

          <div className="doc-reports__search-box">
            <Search size={15} className="doc-reports__search-icon" />
            <input
              type="text"
              className="doc-reports__search-input"
              placeholder="Search by patient name or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className="doc-reports__table-wrapper">
          <table className="doc-reports__table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Date &amp; Time</th>
                <th>Patient Details</th>
                <th>Type</th>
                <th>Status</th>
                <th>Diagnosis / Reason</th>
                <th>Consultation Fee</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loadingDetailed ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                      <RefreshCw size={18} className="animate-spin" style={{ color: '#0891b2' }} />
                      <span>Loading detailed report records...</span>
                    </div>
                  </td>
                </tr>
              ) : detailedRecords.length > 0 ? (
                detailedRecords.map((rec) => (
                  <tr key={rec.id}>
                    <td>
                      <strong style={{ color: '#0f172a', fontFamily: 'monospace' }}>{rec.reference}</strong>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{rec.appointmentDate}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{rec.appointmentTime}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{rec.patientName}</div>
                      <div style={{ fontSize: '0.725rem', color: '#64748b' }}>
                        ID: {rec.patientId} • {rec.patientGender}
                      </div>
                    </td>
                    <td>
                      <span
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 500,
                          padding: '0.2rem 0.5rem',
                          borderRadius: '6px',
                          background: '#f1f5f9',
                          color: '#334155',
                        }}
                      >
                        {rec.appointmentType}
                      </span>
                    </td>
                    <td>
                      <ReportStatusBadge status={rec.status} />
                    </td>
                    <td>
                      <div style={{ maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {rec.diagnosis !== 'N/A' ? (
                          <span style={{ fontWeight: 500, color: '#0f172a' }}>{rec.diagnosis}</span>
                        ) : rec.reason ? (
                          <span style={{ color: '#64748b', fontStyle: 'italic' }}>{rec.reason}</span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <strong style={{ color: '#0f172a' }}>₹{rec.consultationFee}</strong>
                    </td>
                    <td>
                      {onOpenPatientRecord && rec.patientId && (
                        <button
                          type="button"
                          className="doc-reports__btn doc-reports__btn--outline"
                          style={{ padding: '0.25rem 0.55rem', fontSize: '0.75rem' }}
                          onClick={() => onOpenPatientRecord(rec.patientId)}
                          title="Open Patient Clinical Records"
                        >
                          <Eye size={13} />
                          <span>View</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8}>
                    <div className="doc-reports__empty-state">
                      <FileText size={36} className="doc-reports__empty-icon" />
                      <h4>No Records Found</h4>
                      <p>No appointments match the selected filters or date period.</p>
                      <button
                        type="button"
                        className="doc-reports__btn doc-reports__btn--outline"
                        onClick={handleResetFilters}
                      >
                        Reset Filters
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="doc-reports__pagination">
          <div>
            Showing Page <strong>{pagination.page}</strong> of <strong>{pagination.pages || 1}</strong> (
            {pagination.total} total records)
          </div>

          <div className="doc-reports__pagination-controls">
            <button
              type="button"
              className="doc-reports__page-btn"
              disabled={pagination.page <= 1 || loadingDetailed}
              onClick={() => fetchDetailed(pagination.page - 1)}
            >
              <ChevronLeft size={14} />
            </button>

            <span style={{ fontSize: '0.78rem', fontWeight: 600, padding: '0 0.5rem' }}>
              {pagination.page} / {pagination.pages || 1}
            </span>

            <button
              type="button"
              className="doc-reports__page-btn"
              disabled={pagination.page >= pagination.pages || loadingDetailed}
              onClick={() => fetchDetailed(pagination.page + 1)}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
