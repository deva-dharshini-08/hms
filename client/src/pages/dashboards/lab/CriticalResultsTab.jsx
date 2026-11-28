/**
 * Critical Results Alert Center - Clinical Console
 * 
 * End-to-end laboratory panic values and critical results workstation:
 * - 8 Live Database KPI Summary Cards
 * - Worklist table with real-time search, filters, pagination, sorting
 * - Slide-over clinical dossier (Parameters, Communication Log, Escalation History, Audit Trail, Resolution)
 * - Verbal read-back confirmation protocol
 * - Multi-tier escalation management
 * - Controlled clinical resolution & closure
 * - Analytics & turnaround time reporting
 */

import { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Phone,
  PhoneCall,
  RotateCcw,
  RefreshCw,
  Search,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  FileText,
  User,
  Activity,
  AlertCircle,
  HelpCircle,
  ArrowUpRight,
  ArrowDownRight,
  Bell,
  CheckCheck,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './CriticalResultsTab.css';

// Pure helper function for age calculation
function calculateAge(dob) {
  if (!dob) return 'N/A';
  try {
    const birth = new Date(dob);
    if (isNaN(birth.getTime())) return 'N/A';
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
      age--;
    }
    return age > 0 ? `${age}y` : '<1y';
  } catch {
    return 'N/A';
  }
}

// Pure helper to format date/time
function formatDateTime(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'N/A';
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'N/A';
  }
}

export default function CriticalResultsTab({ onNavigateTab: _onNavigateTab }) {
  // Worklist & Pagination State
  const [criticalList, setCriticalList] = useState([]);
  const [kpis, setKpis] = useState({
    totalCritical: 0,
    newUnacknowledged: 0,
    acknowledged: 0,
    awaitingDoctorCommunication: 0,
    communicationCompleted: 0,
    escalatedAlerts: 0,
    overdueAlerts: 0,
    resolvedAlerts: 0,
    lastUpdated: null,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters State
  const [search, setSearch] = useState('');
  const [alertStatusFilter, setAlertStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [ackFilter, setAckFilter] = useState('all');
  const [commFilter, setCommFilter] = useState('all');
  const [escalationFilter, setEscalationFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Modals & Drawer State
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('summary');
  const [drawerDetail, setDrawerDetail] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // Action Modals
  const [ackModalOpen, setAckModalOpen] = useState(false);
  const [ackNotes, setAckNotes] = useState('Critical finding officially acknowledged by clinical laboratory staff.');

  const [commModalOpen, setCommModalOpen] = useState(false);
  const [commForm, setCommForm] = useState({
    contactedPerson: '',
    contactedDoctor: '',
    contactMethod: 'Phone / Verbal Call',
    communicatedAt: '',
    resultSummary: '',
    readBackConfirmed: true,
    readBackNotes: 'Exact critical values read back and confirmed verbally by clinician.',
    outcome: 'Successful Communication',
    followUpStatus: 'Resolved',
    notes: '',
  });

  const [escalateModalOpen, setEscalateModalOpen] = useState(false);
  const [escalateForm, setEscalateForm] = useState({
    level: 1,
    escalatedTo: '',
    escalatedToName: '',
    reason: 'Unacknowledged/Uncommunicated critical result within policy window',
    notes: '',
  });

  const [resolveModalOpen, setResolveModalOpen] = useState(false);
  const [resolveForm, setResolveForm] = useState({
    resolutionCategory: 'Clinical Action Initiated',
    resolutionNotes: '',
    closureReason: 'Patient evaluated and critical findings addressed.',
  });

  const [policyGuideOpen, setPolicyGuideOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [doctorsList, setDoctorsList] = useState([]);
  const [actionLoading, setActionLoading] = useState(false);

  // Fetch doctors for assignment/communication
  useEffect(() => {
    labService.getDoctors()
      .then((res) => setDoctorsList(res.data || []))
      .catch((err) => console.warn('Could not load doctors list:', err));
  }, []);

  // Fetch Critical Results Worklist & KPIs
  const fetchCriticals = useCallback(() => {
    setLoading(true);
    const params = {
      page,
      limit: 15,
      search: search.trim() || undefined,
      alertStatus: alertStatusFilter !== 'all' ? alertStatusFilter : undefined,
      priority: priorityFilter !== 'all' ? priorityFilter : undefined,
      acknowledgmentStatus: ackFilter !== 'all' ? ackFilter : undefined,
      communicationStatus: commFilter !== 'all' ? commFilter : undefined,
      escalationStatus: escalationFilter !== 'all' ? escalationFilter : undefined,
      department: departmentFilter !== 'all' ? departmentFilter : undefined,
      isOverdue: overdueOnly ? 'true' : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    };

    labService.getCriticalResults(params)
      .then((res) => {
        setCriticalList(res.data || []);
        if (res.kpis) {
          setKpis(res.kpis);
        }
        if (res.pagination) {
          setTotalPages(res.pagination.totalPages || 1);
          setTotalCount(res.pagination.total || 0);
        }
      })
      .catch((err) => {
        console.error('Failed to load critical results:', err);
        setFeedback({ type: 'error', message: 'Unable to load critical diagnostic results.' });
      })
      .finally(() => {
        setLoading(false);
      });
  }, [
    page,
    search,
    alertStatusFilter,
    priorityFilter,
    ackFilter,
    commFilter,
    escalationFilter,
    departmentFilter,
    overdueOnly,
    startDate,
    endDate,
  ]);

  useEffect(() => {
    fetchCriticals();
  }, [fetchCriticals]);

  // Fetch Analytics
  const fetchAnalytics = useCallback(() => {
    labService.getCriticalAnalytics()
      .then((res) => setAnalyticsData(res.data))
      .catch((err) => console.warn('Failed to load analytics:', err));
  }, []);

  useEffect(() => {
    if (analyticsOpen) {
      fetchAnalytics();
    }
  }, [analyticsOpen, fetchAnalytics]);

  // Open Slide-Over Detail Drawer
  const openDossier = (alertItem) => {
    setSelectedAlert(alertItem);
    setDrawerOpen(true);
    setDrawerLoading(true);
    labService.getCriticalResultDetails(alertItem._id)
      .then((res) => {
        setDrawerDetail(res.data);
      })
      .catch((err) => {
        console.error('Failed to load alert details:', err);
        setDrawerDetail(alertItem);
      })
      .finally(() => {
        setDrawerLoading(false);
      });
  };

  // Handle Acknowledge Action
  const handleAcknowledge = async () => {
    if (!selectedAlert) return;
    setActionLoading(true);
    try {
      await labService.acknowledgeCritical(selectedAlert._id, { notes: ackNotes });
      setFeedback({
        type: 'success',
        message: 'Critical result officially acknowledged and recorded in clinical audit ledger.',
      });
      setAckModalOpen(false);
      fetchCriticals();
      if (drawerOpen) openDossier(selectedAlert);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to acknowledge critical alert.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Doctor Communication & Read-back Action
  const handleRecordCommunication = async (e) => {
    e.preventDefault();
    if (!selectedAlert) return;
    setActionLoading(true);
    try {
      await labService.recordCriticalCommunication(selectedAlert._id, commForm);
      setFeedback({
        type: 'success',
        message: 'Doctor verbal communication & read-back successfully documented.',
      });
      setCommModalOpen(false);
      fetchCriticals();
      if (drawerOpen) openDossier(selectedAlert);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to document doctor communication.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Escalation Action
  const handleEscalate = async (e) => {
    e.preventDefault();
    if (!selectedAlert) return;
    setActionLoading(true);
    try {
      await labService.escalateCritical(selectedAlert._id, escalateForm);
      setFeedback({
        type: 'success',
        message: `Critical alert escalated to Level ${escalateForm.level} with high-priority clinical notification.`,
      });
      setEscalateModalOpen(false);
      fetchCriticals();
      if (drawerOpen) openDossier(selectedAlert);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to escalate alert.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Resolution Action
  const handleResolve = async (e) => {
    e.preventDefault();
    if (!selectedAlert) return;
    setActionLoading(true);
    try {
      await labService.resolveCritical(selectedAlert._id, resolveForm);
      setFeedback({
        type: 'success',
        message: 'Critical result alert successfully resolved and closed.',
      });
      setResolveModalOpen(false);
      fetchCriticals();
      if (drawerOpen) openDossier(selectedAlert);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to resolve critical alert.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Retry Notification
  const handleRetryNotification = async (item) => {
    setActionLoading(true);
    try {
      await labService.retryCriticalNotification(item._id);
      setFeedback({
        type: 'success',
        message: 'STAT critical notification successfully re-sent to attending physician.',
      });
      fetchCriticals();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to resend notification.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Reset Filters
  const handleResetFilters = () => {
    setSearch('');
    setAlertStatusFilter('all');
    setPriorityFilter('all');
    setAckFilter('all');
    setCommFilter('all');
    setEscalationFilter('all');
    setDepartmentFilter('all');
    setOverdueOnly(false);
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  return (
    <div className="critical-console-container">
      {/* ── Page Header ── */}
      <div className="crit-header">
        <div className="crit-header__left">
          <div className="crit-header__badge">
            <ShieldAlert size={14} />
            <span>CRITICAL LAB ALERTS & PANIC VALUES CONSOLE</span>
          </div>
          <h1 className="crit-header__title">Critical Results Management</h1>
          <p className="crit-header__subtitle">
            Immediate identification, physician verbal read-back documentation, multi-tier escalation, and audit-governed clinical resolution.
          </p>
        </div>

        <div className="crit-header__actions">
          <button
            type="button"
            className="crit-btn crit-btn--secondary"
            onClick={() => setPolicyGuideOpen(true)}
            title="Hospital Escalation Policy"
          >
            <HelpCircle size={15} />
            <span>Policy Guide</span>
          </button>
          <button
            type="button"
            className={`crit-btn ${analyticsOpen ? 'crit-btn--primary' : 'crit-btn--secondary'}`}
            onClick={() => setAnalyticsOpen(!analyticsOpen)}
          >
            <TrendingUp size={15} />
            <span>{analyticsOpen ? 'Hide Analytics' : 'Analytics & TAT'}</span>
          </button>
          </div>
      </div>

      {/* ── User Feedback Alert Banner ── */}
      {feedback && (
        <div className={`lab-alert lab-alert--${feedback.type}`} style={{ marginBottom: '1.25rem' }}>
          {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{feedback.message}</span>
          <button
            type="button"
            className="lab-alert-close"
            onClick={() => setFeedback(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── 8 Live Database KPI Summary Cards ── */}
      <div className="crit-kpi-grid">
        {/* 1. Total Critical Results */}
        <div
          className={`crit-kpi-card crit-kpi-card--red ${alertStatusFilter === 'all' && !overdueOnly ? 'crit-kpi-card--active' : ''}`}
          onClick={() => { setAlertStatusFilter('all'); setOverdueOnly(false); setPage(1); }}
        >
          <div className="crit-kpi-card__top">
            <span className="crit-kpi-card__label">Total Critical</span>
            <div className="crit-kpi-card__icon"><ShieldAlert size={16} /></div>
          </div>
          <div className="crit-kpi-card__val">{kpis.totalCritical}</div>
          <div className="crit-kpi-card__sub">All panic findings</div>
        </div>

        {/* 2. New / Unacknowledged Alerts */}
        <div
          className={`crit-kpi-card crit-kpi-card--red ${ackFilter === 'unacknowledged' ? 'crit-kpi-card--active' : ''}`}
          onClick={() => { setAckFilter('unacknowledged'); setAlertStatusFilter('all'); setPage(1); }}
        >
          <div className="crit-kpi-card__top">
            <span className="crit-kpi-card__label">Unacknowledged</span>
            <div className="crit-kpi-card__icon"><AlertCircle size={16} /></div>
          </div>
          <div className="crit-kpi-card__val">{kpis.newUnacknowledged}</div>
          <div className="crit-kpi-card__sub">Awaiting staff sign-in</div>
        </div>

        {/* 3. Acknowledged Alerts */}
        <div
          className={`crit-kpi-card crit-kpi-card--cyan ${ackFilter === 'acknowledged' ? 'crit-kpi-card--active' : ''}`}
          onClick={() => { setAckFilter('acknowledged'); setAlertStatusFilter('all'); setPage(1); }}
        >
          <div className="crit-kpi-card__top">
            <span className="crit-kpi-card__label">Acknowledged</span>
            <div className="crit-kpi-card__icon"><CheckCircle2 size={16} /></div>
          </div>
          <div className="crit-kpi-card__val">{kpis.acknowledged}</div>
          <div className="crit-kpi-card__sub">Staff verified awareness</div>
        </div>

        {/* 4. Awaiting Doctor Communication */}
        <div
          className={`crit-kpi-card crit-kpi-card--amber ${commFilter === 'Pending' ? 'crit-kpi-card--active' : ''}`}
          onClick={() => { setCommFilter('Pending'); setAlertStatusFilter('all'); setPage(1); }}
        >
          <div className="crit-kpi-card__top">
            <span className="crit-kpi-card__label">Doctor Call Due</span>
            <div className="crit-kpi-card__icon"><Phone size={16} /></div>
          </div>
          <div className="crit-kpi-card__val">{kpis.awaitingDoctorCommunication}</div>
          <div className="crit-kpi-card__sub">Pending verbal read-back</div>
        </div>

        {/* 5. Communication Completed */}
        <div
          className={`crit-kpi-card crit-kpi-card--green ${commFilter === 'Completed' ? 'crit-kpi-card--active' : ''}`}
          onClick={() => { setCommFilter('Completed'); setAlertStatusFilter('all'); setPage(1); }}
        >
          <div className="crit-kpi-card__top">
            <span className="crit-kpi-card__label">Read-Back Done</span>
            <div className="crit-kpi-card__icon"><CheckCheck size={16} /></div>
          </div>
          <div className="crit-kpi-card__val">{kpis.communicationCompleted}</div>
          <div className="crit-kpi-card__sub">Clinician verbal confirmed</div>
        </div>

        {/* 6. Escalated Alerts */}
        <div
          className={`crit-kpi-card crit-kpi-card--purple ${escalationFilter === 'escalated' ? 'crit-kpi-card--active' : ''}`}
          onClick={() => { setEscalationFilter('escalated'); setAlertStatusFilter('all'); setPage(1); }}
        >
          <div className="crit-kpi-card__top">
            <span className="crit-kpi-card__label">Escalated</span>
            <div className="crit-kpi-card__icon"><ArrowUpRight size={16} /></div>
          </div>
          <div className="crit-kpi-card__val">{kpis.escalatedAlerts}</div>
          <div className="crit-kpi-card__sub">Level 1/2 clinical lead</div>
        </div>

        {/* 7. Overdue Alerts */}
        <div
          className={`crit-kpi-card crit-kpi-card--rose ${overdueOnly ? 'crit-kpi-card--active' : ''}`}
          onClick={() => { setOverdueOnly(!overdueOnly); setPage(1); }}
        >
          <div className="crit-kpi-card__top">
            <span className="crit-kpi-card__label">Overdue</span>
            <div className="crit-kpi-card__icon"><Clock size={16} /></div>
          </div>
          <div className="crit-kpi-card__val">{kpis.overdueAlerts}</div>
          <div className="crit-kpi-card__sub">&gt;60m uncommunicated</div>
        </div>

        {/* 8. Resolved / Closed Alerts */}
        <div
          className={`crit-kpi-card crit-kpi-card--slate ${alertStatusFilter === 'Resolved' ? 'crit-kpi-card--active' : ''}`}
          onClick={() => { setAlertStatusFilter('Resolved'); setOverdueOnly(false); setPage(1); }}
        >
          <div className="crit-kpi-card__top">
            <span className="crit-kpi-card__label">Resolved / Closed</span>
            <div className="crit-kpi-card__icon"><FileText size={16} /></div>
          </div>
          <div className="crit-kpi-card__val">{kpis.resolvedAlerts}</div>
          <div className="crit-kpi-card__sub">Audit closed & completed</div>
        </div>
      </div>

      {/* ── Collapsible Analytics & Turnaround Times Panel ── */}
      {analyticsOpen && analyticsData && (
        <div className="crit-analytics-card">
          <div className="crit-analytics-header">
            <div className="crit-analytics-title">
              <TrendingUp size={18} color="#0891b2" />
              <span>Critical Results Performance & Turnaround Metrics</span>
            </div>
            <button
              type="button"
              className="crit-btn crit-btn--secondary crit-btn--icon"
              onClick={() => setAnalyticsOpen(false)}
            >
              <X size={14} />
            </button>
          </div>

          <div className="crit-analytics-grid">
            <div className="crit-stat-card">
              <div className="crit-stat-card__title">Average Staff Acknowledgment Time</div>
              <div className="crit-stat-card__value">{analyticsData.avgAcknowledgmentMinutes} min</div>
              <div className="crit-stat-card__sub">From detection to official staff acceptance (Target: &lt;15m)</div>
            </div>

            <div className="crit-stat-card">
              <div className="crit-stat-card__title">Average Doctor Verbal Read-Back Time</div>
              <div className="crit-stat-card__value">{analyticsData.avgCommunicationMinutes} min</div>
              <div className="crit-stat-card__sub">From detection to verbal clinician read-back (Target: &lt;30m)</div>
            </div>

            <div className="crit-stat-card">
              <div className="crit-stat-card__title">Top Critical Investigations</div>
              <div className="crit-breakdown-list">
                {analyticsData.byTest?.slice(0, 4).map((t) => (
                  <div key={t.name} className="crit-breakdown-item">
                    <span className="crit-breakdown-name">{t.name}</span>
                    <span className="crit-breakdown-count">{t.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="crit-stat-card">
              <div className="crit-stat-card__title">Critical Volume by Department</div>
              <div className="crit-breakdown-list">
                {analyticsData.byDepartment?.slice(0, 4).map((d) => (
                  <div key={d.name} className="crit-breakdown-item">
                    <span className="crit-breakdown-name">{d.name}</span>
                    <span className="crit-breakdown-count">{d.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Search & Filter Card ── */}
      <div className="crit-filter-card">
        <div className="crit-filter-row">
          <div className="crit-search-wrap">
            <Search size={16} className="crit-search-icon" />
            <input
              type="text"
              className="crit-search-input"
              placeholder="Search by Alert ID, Patient Name, MRN, Request ID, Sample ID, Test, or Doctor..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            {search && (
              <button
                type="button"
                className="crit-search-clear"
                onClick={() => { setSearch(''); setPage(1); }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <select
            className="crit-select"
            value={alertStatusFilter}
            onChange={(e) => { setAlertStatusFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Alert Statuses</option>
            <option value="New">New / Pending</option>
            <option value="Acknowledged">Acknowledged</option>
            <option value="Communication In Progress">Communication In Progress</option>
            <option value="Escalated">Escalated</option>
            <option value="Resolved">Resolved / Closed</option>
          </select>

          <select
            className="crit-select"
            value={priorityFilter}
            onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Priorities</option>
            <option value="STAT">STAT Priority</option>
            <option value="Urgent">Urgent Priority</option>
            <option value="Routine">Routine Priority</option>
          </select>

          <select
            className="crit-select"
            value={commFilter}
            onChange={(e) => { setCommFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Doctor Comm.</option>
            <option value="Pending">Pending Call</option>
            <option value="Completed">Completed Read-Back</option>
            <option value="Failed Attempt">Failed Attempts</option>
          </select>

          <select
            className="crit-select"
            value={departmentFilter}
            onChange={(e) => { setDepartmentFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Departments</option>
            <option value="Emergency / Casualty">Emergency / Casualty</option>
            <option value="ICU / CCU">ICU / CCU</option>
            <option value="Cardiology">Cardiology</option>
            <option value="Nephrology">Nephrology</option>
            <option value="General OPD">General OPD</option>
          </select>

          <input
            type="date"
            className="crit-date-input"
            value={startDate}
            onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
            title="Start Date"
          />

          <input
            type="date"
            className="crit-date-input"
            value={endDate}
            onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
            title="End Date"
          />

          {(search || alertStatusFilter !== 'all' || priorityFilter !== 'all' || ackFilter !== 'all' || commFilter !== 'all' || escalationFilter !== 'all' || departmentFilter !== 'all' || overdueOnly || startDate || endDate) && (
            <button
              type="button"
              className="crit-btn crit-btn--secondary"
              onClick={handleResetFilters}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Critical Alerts Worklist Table Card ── */}
      <div className="crit-card">
        <div className="crit-card__header">
          <div className="crit-card__title-group">
            <ShieldAlert size={18} color="#dc2626" />
            <h2 className="crit-card__title">Active Critical Laboratory Findings</h2>
            <span className="crit-count-badge">{totalCount} alerts</span>
          </div>

          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
            {kpis.lastUpdated ? `Last updated: ${new Date(kpis.lastUpdated).toLocaleTimeString()}` : ''}
          </div>
        </div>

        <div className="crit-table-wrap">
          {loading ? (
            <div className="lab-loading-block" style={{ padding: '3rem', textAlign: 'center' }}>
              <div className="lab-spinner" style={{ margin: '0 auto 1rem auto' }} />
              <span style={{ color: '#64748b' }}>Scanning critical panic value ledger...</span>
            </div>
          ) : criticalList.length === 0 ? (
            <div className="lab-empty-state" style={{ padding: '3.5rem', textAlign: 'center' }}>
              <CheckCircle2 size={44} color="#16a34a" style={{ margin: '0 auto 0.75rem auto' }} />
              <p style={{ fontWeight: 700, fontSize: '1.1rem', color: '#0f172a', margin: '0 0 0.25rem 0' }}>
                Zero Active Critical Alerts
              </p>
              <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>
                No unacknowledged STAT or panic laboratory findings require closed-loop clinical intervention.
              </p>
            </div>
          ) : (
            <table className="crit-table">
              <thead>
                <tr>
                  <th>Alert ID / Priority</th>
                  <th>Patient</th>
                  <th>Request & Sample</th>
                  <th>Test & Critical Finding</th>
                  <th>Attending Clinician</th>
                  <th>Acknowledgment</th>
                  <th>Doctor Read-Back</th>
                  <th>Escalation / Age</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {criticalList.map((item) => {
                  const param = item.primaryCriticalParam;
                  const isSTAT = item.priority === 'STAT';
                  const isOverdue = item.isOverdue;

                  return (
                    <tr
                      key={item._id}
                      className={`${isSTAT ? 'crit-row--stat' : ''} ${isOverdue ? 'crit-row--overdue' : ''}`}
                    >
                      {/* 1. Alert ID & Priority */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                          <span className="crit-alert-id">{item.criticalAlertId}</span>
                          <span className={`crit-chip ${item.priority === 'STAT' ? 'crit-chip--stat' : item.priority === 'Urgent' ? 'crit-chip--urgent' : 'crit-chip--routine'}`}>
                            {item.priority || 'Routine'}
                          </span>
                        </div>
                      </td>

                      {/* 2. Patient Demographics */}
                      <td>
                        <div className="crit-user-cell">
                          <span className="crit-user-name">
                            {item.patient ? `${item.patient.firstName} ${item.patient.lastName}` : 'Walk-in Patient'}
                          </span>
                          <span className="crit-user-sub">
                            {item.patient?.patientId || 'No MRN'} • {item.patient?.gender || 'N/A'}, {calculateAge(item.patient?.dateOfBirth)}
                          </span>
                        </div>
                      </td>

                      {/* 3. Request & Sample */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.78rem' }}>{item.requestId}</span>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                            {item.sampleId || 'Sample N/A'} • {item.sampleType || 'Specimen'}
                          </span>
                        </div>
                      </td>

                      {/* 4. Test & Critical Finding */}
                      <td>
                        <div className="crit-param-box">
                          <span className="crit-param-name">{item.testName}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span className="crit-param-val">
                              {param?.parameter || 'Finding'}: {param?.result} {param?.unit}
                            </span>
                            {param?.direction && (
                              <span className={`crit-dir-badge ${param.direction === 'Low' ? 'crit-dir-badge--low' : ''}`}>
                                {param.direction === 'High' ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
                                {param.direction}
                              </span>
                            )}
                          </div>
                          <span className="crit-ref-range">
                            Ref: {param?.referenceRange || 'N/A'} {param?.criticalHigh ? `• Panic High >= ${param.criticalHigh}` : ''} {param?.criticalLow ? `• Panic Low <= ${param.criticalLow}` : ''}
                          </span>
                        </div>
                      </td>

                      {/* 5. Attending Clinician */}
                      <td>
                        <div className="crit-user-cell">
                          <span className="crit-user-name">
                            {item.doctor ? `Dr. ${item.doctor.firstName} ${item.doctor.lastName}` : item.department}
                          </span>
                          <span className="crit-user-sub">
                            {item.department || 'Clinical OPD'}
                          </span>
                        </div>
                      </td>

                      {/* 6. Acknowledgment Status */}
                      <td>
                        {item.criticalAcknowledged ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                            <span className="crit-badge crit-badge--cyan">
                              <CheckCircle2 size={12} /> Acknowledged
                            </span>
                            <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
                              by {item.criticalAcknowledgedBy?.firstName || 'Staff'} {formatDateTime(item.criticalAcknowledgedAt)}
                            </span>
                          </div>
                        ) : (
                          <span className="crit-badge crit-badge--red">
                            <AlertCircle size={12} /> Unacknowledged
                          </span>
                        )}
                      </td>

                      {/* 7. Doctor Read-Back */}
                      <td>
                        {item.communicationStatus === 'Completed' ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                            <span className="crit-badge crit-badge--green">
                              <CheckCheck size={12} /> Read-Back Confirmed
                            </span>
                          </div>
                        ) : item.communicationStatus === 'Failed Attempt' ? (
                          <span className="crit-badge crit-badge--amber">
                            <PhoneCall size={12} /> Attempt Failed
                          </span>
                        ) : (
                          <span className="crit-badge crit-badge--amber">
                            <Phone size={12} /> Call Pending
                          </span>
                        )}
                      </td>

                      {/* 8. Escalation & Age */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                          {item.escalationStatus && item.escalationStatus !== 'Not Escalated' ? (
                            <span className="crit-badge crit-badge--purple">
                              <ArrowUpRight size={12} /> {item.escalationStatus}
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Standard</span>
                          )}

                          {isOverdue && (
                            <span className="crit-overdue-pulse">
                              <Clock size={10} /> OVERDUE
                            </span>
                          )}
                          <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                            {item.elapsedMinutes > 0 ? `${item.elapsedMinutes}m ago` : 'Just now'}
                          </span>
                        </div>
                      </td>

                      {/* 9. Status */}
                      <td>
                        <span className={`crit-badge ${item.alertStatus === 'Resolved' ? 'crit-badge--slate' : item.alertStatus === 'Escalated' ? 'crit-badge--purple' : item.alertStatus === 'Acknowledged' ? 'crit-badge--cyan' : 'crit-badge--red'}`}>
                          {item.alertStatus || 'New'}
                        </span>
                      </td>

                      {/* 10. Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div className="crit-actions-cell">
                          <button
                            type="button"
                            className="crit-btn crit-btn--secondary crit-btn--icon"
                            title="Inspect Complete Alert Dossier"
                            onClick={() => openDossier(item)}
                          >
                            <Eye size={14} />
                          </button>

                          {!item.criticalAcknowledged && (
                            <button
                              type="button"
                              className="crit-btn crit-btn--danger"
                              style={{ padding: '0.35rem 0.65rem', fontSize: '0.72rem' }}
                              onClick={() => { setSelectedAlert(item); setAckModalOpen(true); }}
                            >
                              Acknowledge
                            </button>
                          )}

                          {item.communicationStatus !== 'Completed' && (
                            <button
                              type="button"
                              className="crit-btn crit-btn--amber crit-btn--icon"
                              title="Record Doctor Verbal Call & Read-Back"
                              onClick={() => {
                                setSelectedAlert(item);
                                setCommForm({
                                  contactedPerson: item.doctor ? `Dr. ${item.doctor.firstName} ${item.doctor.lastName}` : '',
                                  contactedDoctor: item.doctor?._id || '',
                                  contactMethod: 'Phone / Verbal Call',
                                  communicatedAt: new Date().toISOString().slice(0, 16),
                                  resultSummary: `${item.testName}: ${param?.parameter || 'Finding'} = ${param?.result} ${param?.unit || ''}`,
                                  readBackConfirmed: true,
                                  readBackNotes: 'Exact critical values read back and confirmed verbally by clinician.',
                                  outcome: 'Successful Communication',
                                  followUpStatus: 'Resolved',
                                  notes: '',
                                });
                                setCommModalOpen(true);
                              }}
                            >
                              <PhoneCall size={14} />
                            </button>
                          )}

                          {item.alertStatus !== 'Resolved' && (
                            <button
                              type="button"
                              className="crit-btn crit-btn--secondary crit-btn--icon"
                              title="Escalate Alert to HOD / Clinical Lead"
                              onClick={() => {
                                setSelectedAlert(item);
                                setEscalateForm({
                                  level: 1,
                                  escalatedTo: item.doctor?._id || '',
                                  escalatedToName: item.doctor ? `Dr. ${item.doctor.firstName} ${item.doctor.lastName}` : 'Attending Physician',
                                  reason: 'Unacknowledged/Uncommunicated critical result within policy window',
                                  notes: '',
                                });
                                setEscalateModalOpen(true);
                              }}
                            >
                              <ArrowUpRight size={14} />
                            </button>
                          )}

                          {item.alertStatus !== 'Resolved' && (
                            <button
                              type="button"
                              className="crit-btn crit-btn--success crit-btn--icon"
                              title="Resolve & Close Alert"
                              onClick={() => {
                                setSelectedAlert(item);
                                setResolveForm({
                                  resolutionCategory: 'Clinical Action Initiated',
                                  resolutionNotes: 'Clinician contacted and verbal read-back completed. Clinical action initiated.',
                                  closureReason: 'Closed by authorized laboratory staff.',
                                });
                                setResolveModalOpen(true);
                              }}
                            >
                              <CheckCircle2 size={14} />
                            </button>
                          )}

                          <button
                            type="button"
                            className="crit-btn crit-btn--secondary crit-btn--icon"
                            title="Re-send STAT Alert Notification"
                            onClick={() => handleRetryNotification(item)}
                          >
                            <Bell size={14} />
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

        {/* ── Pagination ── */}
        {totalPages > 1 && (
          <div className="lab-pagination" style={{ padding: '0.85rem 1.25rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Page {page} of {totalPages} ({totalCount} total alerts)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="crit-btn crit-btn--secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <button
                type="button"
                className="crit-btn crit-btn--secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Slide-Over Clinical Dossier Drawer ── */}
      {drawerOpen && selectedAlert && (
        <div className="crit-drawer-overlay" onClick={() => setDrawerOpen(false)}>
          <div className="crit-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="crit-drawer__header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                  <span className="crit-alert-id" style={{ fontSize: '1rem' }}>{selectedAlert.criticalAlertId}</span>
                  <span className={`crit-chip ${selectedAlert.priority === 'STAT' ? 'crit-chip--stat' : 'crit-chip--urgent'}`}>
                    {selectedAlert.priority}
                  </span>
                  <span className={`crit-badge ${selectedAlert.alertStatus === 'Resolved' ? 'crit-badge--slate' : 'crit-badge--red'}`}>
                    {selectedAlert.alertStatus}
                  </span>
                </div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                  {drawerDetail?.patient ? `${drawerDetail.patient.firstName} ${drawerDetail.patient.lastName}` : 'Patient Dossier'}
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  MRN: {drawerDetail?.patient?.patientId || 'N/A'} • Investigation: {selectedAlert.testName} ({selectedAlert.requestId})
                </span>
              </div>
              <button
                type="button"
                className="crit-modal__close"
                onClick={() => setDrawerOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="crit-drawer__nav">
              <button
                type="button"
                className={`crit-drawer__tab ${drawerTab === 'summary' ? 'crit-drawer__tab--active' : ''}`}
                onClick={() => setDrawerTab('summary')}
              >
                Parameters & Context
              </button>
              <button
                type="button"
                className={`crit-drawer__tab ${drawerTab === 'communication' ? 'crit-drawer__tab--active' : ''}`}
                onClick={() => setDrawerTab('communication')}
              >
                Doctor Call & Read-Back ({drawerDetail?.criticalCommunications?.length || 0})
              </button>
              <button
                type="button"
                className={`crit-drawer__tab ${drawerTab === 'escalation' ? 'crit-drawer__tab--active' : ''}`}
                onClick={() => setDrawerTab('escalation')}
              >
                Escalations ({drawerDetail?.criticalEscalations?.length || 0})
              </button>
              <button
                type="button"
                className={`crit-drawer__tab ${drawerTab === 'audit' ? 'crit-drawer__tab--active' : ''}`}
                onClick={() => setDrawerTab('audit')}
              >
                Audit & Acknowledgments
              </button>
              <button
                type="button"
                className={`crit-drawer__tab ${drawerTab === 'resolution' ? 'crit-drawer__tab--active' : ''}`}
                onClick={() => setDrawerTab('resolution')}
              >
                Resolution
              </button>
            </div>

            <div className="crit-drawer__body">
              {drawerLoading ? (
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                  <div className="lab-spinner" style={{ margin: '0 auto 1rem auto' }} />
                  <span>Loading full clinical dossier...</span>
                </div>
              ) : (
                <>
                  {/* Tab 1: Summary & Parameters */}
                  {drawerTab === 'summary' && (
                    <div>
                      <div className="crit-section">
                        <div className="crit-section__title">
                          <User size={15} color="#0891b2" />
                          <span>Patient Demographics & Clinical Context</span>
                        </div>
                        <div className="crit-grid-2">
                          <div className="crit-info-item">
                            <div className="crit-info-item__label">Full Name</div>
                            <div className="crit-info-item__val">
                              {drawerDetail?.patient ? `${drawerDetail.patient.firstName} ${drawerDetail.patient.lastName}` : 'N/A'}
                            </div>
                          </div>
                          <div className="crit-info-item">
                            <div className="crit-info-item__label">MRN / Patient ID</div>
                            <div className="crit-info-item__val">{drawerDetail?.patient?.patientId || 'N/A'}</div>
                          </div>
                          <div className="crit-info-item">
                            <div className="crit-info-item__label">Age / Gender</div>
                            <div className="crit-info-item__val">
                              {calculateAge(drawerDetail?.patient?.dateOfBirth)} / {drawerDetail?.patient?.gender || 'N/A'}
                            </div>
                          </div>
                          <div className="crit-info-item">
                            <div className="crit-info-item__label">Contact Phone</div>
                            <div className="crit-info-item__val">{drawerDetail?.patient?.phone || 'N/A'}</div>
                          </div>
                          <div className="crit-info-item">
                            <div className="crit-info-item__label">Blood Group / Allergies</div>
                            <div className="crit-info-item__val">
                              {drawerDetail?.patient?.bloodGroup || 'O+'} • {drawerDetail?.patient?.allergies?.join(', ') || 'No known allergies'}
                            </div>
                          </div>
                          <div className="crit-info-item">
                            <div className="crit-info-item__label">Attending Doctor</div>
                            <div className="crit-info-item__val">
                              {drawerDetail?.doctor ? `Dr. ${drawerDetail.doctor.firstName} ${drawerDetail.doctor.lastName}` : drawerDetail?.department}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="crit-section">
                        <div className="crit-section__title">
                          <ShieldAlert size={15} color="#dc2626" />
                          <span>Quantitative Findings & Panic Thresholds</span>
                        </div>
                        <div className="lab-table-wrap">
                          <table className="crit-table">
                            <thead>
                              <tr>
                                <th>Parameter</th>
                                <th>Observed Value</th>
                                <th>Normal Range</th>
                                <th>Critical Threshold</th>
                                <th>Classification</th>
                              </tr>
                            </thead>
                            <tbody>
                              {drawerDetail?.results?.map((res, i) => (
                                <tr key={i} className={res.flag === 'Critical' ? 'crit-row--stat' : ''}>
                                  <td style={{ fontWeight: 700 }}>{res.parameter}</td>
                                  <td style={{ fontWeight: 800, color: res.flag === 'Critical' ? '#dc2626' : '#0f172a' }}>
                                    {res.result} {res.unit}
                                  </td>
                                  <td style={{ color: '#64748b' }}>{res.referenceRange || 'N/A'}</td>
                                  <td style={{ color: '#dc2626', fontSize: '0.75rem' }}>
                                    {res.flag === 'Critical' ? 'PANIC THRESHOLD EXCEEDED' : 'Normal'}
                                  </td>
                                  <td>
                                    <span className={`crit-badge ${res.flag === 'Critical' ? 'crit-badge--red' : 'crit-badge--slate'}`}>
                                      {res.flag}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tab 2: Doctor Communication Log */}
                  {drawerTab === 'communication' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div className="crit-section__title" style={{ margin: 0 }}>
                          <PhoneCall size={15} color="#0891b2" />
                          <span>Closed-Loop Doctor Verbal Communications</span>
                        </div>
                        <button
                          type="button"
                          className="crit-btn crit-btn--amber"
                          onClick={() => {
                            setCommForm({
                              contactedPerson: drawerDetail?.doctor ? `Dr. ${drawerDetail.doctor.firstName} ${drawerDetail.doctor.lastName}` : '',
                              contactedDoctor: drawerDetail?.doctor?._id || '',
                              contactMethod: 'Phone / Verbal Call',
                              communicatedAt: new Date().toISOString().slice(0, 16),
                              resultSummary: `${drawerDetail?.testName} critical findings`,
                              readBackConfirmed: true,
                              readBackNotes: 'Exact critical values read back and confirmed verbally by clinician.',
                              outcome: 'Successful Communication',
                              followUpStatus: 'Resolved',
                              notes: '',
                            });
                            setCommModalOpen(true);
                          }}
                        >
                          <PhoneCall size={14} /> Record Verbal Call
                        </button>
                      </div>

                      {(!drawerDetail?.criticalCommunications || drawerDetail.criticalCommunications.length === 0) ? (
                        <div style={{ textAlign: 'center', padding: '2rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <Phone size={32} color="#94a3b8" style={{ margin: '0 auto 0.5rem auto' }} />
                          <p style={{ fontWeight: 600, margin: 0 }}>No verbal communications recorded yet</p>
                          <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '0.25rem 0 0 0' }}>
                            Hospital policy requires immediate verbal phone notification and read-back verification.
                          </p>
                        </div>
                      ) : (
                        <div className="crit-timeline">
                          {drawerDetail.criticalCommunications.map((comm) => (
                            <div key={comm._id} className="crit-timeline-item">
                              <div className="crit-timeline-dot" style={{ background: comm.outcome === 'Successful Communication' ? '#16a34a' : '#d97706' }} />
                              <div className="crit-timeline-time">{formatDateTime(comm.communicatedAt)}</div>
                              <div className="crit-timeline-title">
                                {comm.outcome} • Contacted: {comm.contactedPerson} ({comm.contactMethod})
                              </div>
                              <div className="crit-timeline-desc">
                                <div><strong>Findings Communicated:</strong> {comm.resultSummary}</div>
                                {comm.readBackConfirmed && (
                                  <div style={{ color: '#16a34a', fontWeight: 600, marginTop: '0.25rem' }}>
                                    ✓ Values read back and confirmed by clinician per safety protocol.
                                  </div>
                                )}
                                {comm.notes && <div style={{ marginTop: '0.25rem' }}><em>Notes: {comm.notes}</em></div>}
                                <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '0.35rem' }}>
                                  Logged by: {comm.communicatedByName || 'Staff'}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 3: Escalation History */}
                  {drawerTab === 'escalation' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div className="crit-section__title" style={{ margin: 0 }}>
                          <ArrowUpRight size={15} color="#9333ea" />
                          <span>Multi-Tier Clinical Escalation Chain</span>
                        </div>
                        <button
                          type="button"
                          className="crit-btn crit-btn--secondary"
                          onClick={() => {
                            setEscalateForm({
                              level: (drawerDetail?.criticalEscalations?.length || 0) + 1,
                              escalatedTo: drawerDetail?.doctor?._id || '',
                              escalatedToName: 'Clinical Lead / HOD',
                              reason: 'Unacknowledged/Uncommunicated critical result within policy window',
                              notes: '',
                            });
                            setEscalateModalOpen(true);
                          }}
                        >
                          <ArrowUpRight size={14} /> Escalate Alert
                        </button>
                      </div>

                      {(!drawerDetail?.criticalEscalations || drawerDetail.criticalEscalations.length === 0) ? (
                        <div style={{ textAlign: 'center', padding: '2rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <p style={{ fontWeight: 600, margin: 0 }}>No escalations triggered</p>
                          <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '0.25rem 0 0 0' }}>
                            Alert is within standard operational workflow.
                          </p>
                        </div>
                      ) : (
                        <div className="crit-timeline">
                          {drawerDetail.criticalEscalations.map((esc) => (
                            <div key={esc._id} className="crit-timeline-item">
                              <div className="crit-timeline-dot" style={{ background: '#9333ea' }} />
                              <div className="crit-timeline-time">{formatDateTime(esc.escalatedAt)}</div>
                              <div className="crit-timeline-title">
                                Level {esc.level} Escalation • Escalated To: {esc.escalatedToName} ({esc.escalatedToRole})
                              </div>
                              <div className="crit-timeline-desc">
                                <div><strong>Reason:</strong> {esc.reason}</div>
                                {esc.notes && <div><em>Notes: {esc.notes}</em></div>}
                                <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '0.35rem' }}>
                                  Escalated by: {esc.escalatedByName || 'Staff'}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 4: Audit & Acknowledgments */}
                  {drawerTab === 'audit' && (
                    <div>
                      <div className="crit-section__title">
                        <Activity size={15} color="#0891b2" />
                        <span>Staff Acknowledgments & System Audit Trail</span>
                      </div>
                      <div className="crit-timeline">
                        {drawerDetail?.criticalAcknowledgments?.map((ack) => (
                          <div key={ack._id} className="crit-timeline-item">
                            <div className="crit-timeline-dot" style={{ background: '#0891b2' }} />
                            <div className="crit-timeline-time">{formatDateTime(ack.acknowledgedAt)}</div>
                            <div className="crit-timeline-title">
                              Staff Acknowledgment by {ack.acknowledgedByName} ({ack.acknowledgedByRole})
                            </div>
                            <div className="crit-timeline-desc">{ack.notes}</div>
                          </div>
                        ))}

                        {drawerDetail?.auditLogs?.map((log) => (
                          <div key={log._id} className="crit-timeline-item">
                            <div className="crit-timeline-dot" style={{ background: '#475569' }} />
                            <div className="crit-timeline-time">{formatDateTime(log.timestamp)}</div>
                            <div className="crit-timeline-title">{log.action}</div>
                            <div className="crit-timeline-desc">
                              <div>Performed by: {log.userName || log.userEmail || 'System'}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tab 5: Resolution */}
                  {drawerTab === 'resolution' && (
                    <div>
                      <div className="crit-section__title">
                        <CheckCircle2 size={15} color="#16a34a" />
                        <span>Clinical Resolution & Closure Summary</span>
                      </div>
                      {drawerDetail?.criticalResolution?.resolvedAt ? (
                        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '1.25rem' }}>
                          <h4 style={{ margin: '0 0 0.5rem 0', color: '#166534', fontWeight: 800 }}>
                            Alert Formally Resolved & Closed
                          </h4>
                          <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.85rem' }}>
                            <strong>Category:</strong> {drawerDetail.criticalResolution.resolutionCategory}
                          </p>
                          <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.85rem' }}>
                            <strong>Clinical Notes:</strong> {drawerDetail.criticalResolution.resolutionNotes}
                          </p>
                          <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.85rem' }}>
                            <strong>Resolved By:</strong> {drawerDetail.criticalResolution.resolvedByName || 'Authorized Clinician'} on {formatDateTime(drawerDetail.criticalResolution.resolvedAt)}
                          </p>
                        </div>
                      ) : (
                        <div style={{ textAlign: 'center', padding: '2rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <AlertTriangle size={32} color="#f59e0b" style={{ margin: '0 auto 0.5rem auto' }} />
                          <p style={{ fontWeight: 700, margin: 0 }}>Alert remains open</p>
                          <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0.25rem 0 1rem 0' }}>
                            Doctor communication and clinical follow-up must be completed before closing this alert.
                          </p>
                          <button
                            type="button"
                            className="crit-btn crit-btn--success"
                            onClick={() => {
                              setResolveForm({
                                resolutionCategory: 'Clinical Action Initiated',
                                resolutionNotes: 'Clinician contacted and verbal read-back completed. Clinical action initiated.',
                                closureReason: 'Closed by authorized laboratory staff.',
                              });
                              setResolveModalOpen(true);
                            }}
                          >
                            <CheckCircle2 size={14} /> Resolve & Close Alert
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal 1: Acknowledge Critical Alert ── */}
      {ackModalOpen && selectedAlert && (
        <div className="crit-modal-overlay" onClick={() => setAckModalOpen(false)}>
          <div className="crit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="crit-modal__header">
              <h3 className="crit-modal__title">
                <ShieldAlert size={18} color="#dc2626" />
                <span>Acknowledge Critical Result</span>
              </h3>
              <button
                type="button"
                className="crit-modal__close"
                onClick={() => setAckModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="crit-modal__body">
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.85rem', fontSize: '0.82rem', color: '#991b1b', lineHeight: 1.4 }}>
                <strong>CRITICAL CLINICAL NOTICE:</strong> Acknowledging accepts official awareness of this panic finding. Hospital safety protocol requires immediate verbal phone notification with read-back to the attending physician.
              </div>
              <div className="crit-grid-2">
                <div>
                  <div className="crit-info-item__label">Alert ID</div>
                  <div style={{ fontWeight: 700 }}>{selectedAlert.criticalAlertId}</div>
                </div>
                <div>
                  <div className="crit-info-item__label">Patient</div>
                  <div style={{ fontWeight: 700 }}>{selectedAlert.patient ? `${selectedAlert.patient.firstName} ${selectedAlert.patient.lastName}` : 'Walk-in'}</div>
                </div>
              </div>
              <div className="crit-form-group">
                <label className="crit-form-label">Staff Acknowledgment Notes *</label>
                <textarea
                  className="crit-form-textarea"
                  rows={3}
                  value={ackNotes}
                  onChange={(e) => setAckNotes(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="crit-modal__footer">
              <button
                type="button"
                className="crit-btn crit-btn--secondary"
                onClick={() => setAckModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="crit-btn crit-btn--danger"
                onClick={handleAcknowledge}
                disabled={actionLoading}
              >
                <CheckCircle2 size={15} /> Confirm Official Acknowledgment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal 2: Record Doctor Communication & Read-Back ── */}
      {commModalOpen && selectedAlert && (
        <div className="crit-modal-overlay" onClick={() => setCommModalOpen(false)}>
          <div className="crit-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleRecordCommunication}>
              <div className="crit-modal__header">
                <h3 className="crit-modal__title">
                  <PhoneCall size={18} color="#0891b2" />
                  <span>Record Doctor Verbal Call & Read-Back</span>
                </h3>
                <button
                  type="button"
                  className="crit-modal__close"
                  onClick={() => setCommModalOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="crit-modal__body">
                <div className="crit-grid-2">
                  <div className="crit-form-group">
                    <label className="crit-form-label">Person Contacted *</label>
                    <input
                      type="text"
                      className="crit-form-input"
                      value={commForm.contactedPerson}
                      onChange={(e) => setCommForm({ ...commForm, contactedPerson: e.target.value })}
                      required
                    />
                  </div>

                  <div className="crit-form-group">
                    <label className="crit-form-label">Contact Method</label>
                    <select
                      className="crit-form-select"
                      value={commForm.contactMethod}
                      onChange={(e) => setCommForm({ ...commForm, contactMethod: e.target.value })}
                    >
                      <option value="Phone / Verbal Call">Phone / Verbal Call</option>
                      <option value="In-Person">In-Person</option>
                      <option value="Hospital Pager / Direct Line">Hospital Pager / Direct Line</option>
                      <option value="Secure Internal Communication">Secure Internal Communication</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="crit-grid-2">
                  <div className="crit-form-group">
                    <label className="crit-form-label">Date & Time of Contact *</label>
                    <input
                      type="datetime-local"
                      className="crit-form-input"
                      value={commForm.communicatedAt}
                      onChange={(e) => setCommForm({ ...commForm, communicatedAt: e.target.value })}
                      required
                    />
                  </div>

                  <div className="crit-form-group">
                    <label className="crit-form-label">Communication Outcome *</label>
                    <select
                      className="crit-form-select"
                      value={commForm.outcome}
                      onChange={(e) => setCommForm({ ...commForm, outcome: e.target.value })}
                    >
                      <option value="Successful Communication">Successful Communication</option>
                      <option value="No Answer / Voicemail">No Answer / Voicemail</option>
                      <option value="Call Dropped">Call Dropped</option>
                      <option value="Doctor in Surgery / Busy">Doctor in Surgery / Busy</option>
                      <option value="Transferred / Alternate Contacted">Transferred / Alternate Contacted</option>
                    </select>
                  </div>
                </div>

                <div className="crit-form-group">
                  <label className="crit-form-label">Critical Findings Communicated *</label>
                  <input
                    type="text"
                    className="crit-form-input"
                    value={commForm.resultSummary}
                    onChange={(e) => setCommForm({ ...commForm, resultSummary: e.target.value })}
                    required
                  />
                </div>

                <label className="crit-form-checkbox-label">
                  <input
                    type="checkbox"
                    checked={commForm.readBackConfirmed}
                    onChange={(e) => setCommForm({ ...commForm, readBackConfirmed: e.target.checked })}
                  />
                  <span>
                    <strong>Verbal Read-Back Confirmed (ISO 15189 / Joint Commission Mandate):</strong> I certify that the exact patient identity, critical parameter, observed value, and units were read back and confirmed verbally by the clinician.
                  </span>
                </label>

                <div className="crit-form-group">
                  <label className="crit-form-label">Read-Back Notes / Remarks</label>
                  <input
                    type="text"
                    className="crit-form-input"
                    value={commForm.readBackNotes}
                    onChange={(e) => setCommForm({ ...commForm, readBackNotes: e.target.value })}
                  />
                </div>

                <div className="crit-form-group">
                  <label className="crit-form-label">Additional Clinical Communication Notes</label>
                  <textarea
                    className="crit-form-textarea"
                    rows={2}
                    value={commForm.notes}
                    onChange={(e) => setCommForm({ ...commForm, notes: e.target.value })}
                    placeholder="Doctor instructions, follow-up orders, or transfer directives..."
                  />
                </div>
              </div>
              <div className="crit-modal__footer">
                <button
                  type="button"
                  className="crit-btn crit-btn--secondary"
                  onClick={() => setCommModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crit-btn crit-btn--primary"
                  disabled={actionLoading}
                >
                  <CheckCheck size={15} /> Save Closed-Loop Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal 3: Escalate Critical Alert ── */}
      {escalateModalOpen && selectedAlert && (
        <div className="crit-modal-overlay" onClick={() => setEscalateModalOpen(false)}>
          <div className="crit-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleEscalate}>
              <div className="crit-modal__header">
                <h3 className="crit-modal__title">
                  <ArrowUpRight size={18} color="#9333ea" />
                  <span>Escalate Critical Alert</span>
                </h3>
                <button
                  type="button"
                  className="crit-modal__close"
                  onClick={() => setEscalateModalOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="crit-modal__body">
                <div className="crit-grid-2">
                  <div className="crit-form-group">
                    <label className="crit-form-label">Escalation Tier *</label>
                    <select
                      className="crit-form-select"
                      value={escalateForm.level}
                      onChange={(e) => setEscalateForm({ ...escalateForm, level: Number(e.target.value) })}
                    >
                      <option value={1}>Level 1 - Attending Physician</option>
                      <option value={2}>Level 2 - Department Head / Clinical Lead</option>
                      <option value={3}>Level 3 - Chief Medical Officer (CMO)</option>
                    </select>
                  </div>

                  <div className="crit-form-group">
                    <label className="crit-form-label">Escalate To Clinician</label>
                    <select
                      className="crit-form-select"
                      value={escalateForm.escalatedTo}
                      onChange={(e) => {
                        const doc = doctorsList.find((d) => d._id === e.target.value);
                        setEscalateForm({
                          ...escalateForm,
                          escalatedTo: e.target.value,
                          escalatedToName: doc ? `Dr. ${doc.firstName} ${doc.lastName}` : '',
                        });
                      }}
                    >
                      <option value="">Select Doctor...</option>
                      {doctorsList.map((d) => (
                        <option key={d._id} value={d._id}>
                          Dr. {d.firstName} {d.lastName} ({d.specialization || d.department || 'Doctor'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="crit-form-group">
                  <label className="crit-form-label">Reason for Escalation *</label>
                  <select
                    className="crit-form-select"
                    value={escalateForm.reason}
                    onChange={(e) => setEscalateForm({ ...escalateForm, reason: e.target.value })}
                  >
                    <option value="Unacknowledged/Uncommunicated critical result within policy window">
                      Unacknowledged/Uncommunicated critical result within policy window (&gt;60m)
                    </option>
                    <option value="Attending physician unreachable after repeated attempts">
                      Attending physician unreachable after repeated phone attempts
                    </option>
                    <option value="STAT clinical deterioration / ICU transfer required">
                      STAT clinical deterioration / ICU transfer required
                    </option>
                    <option value="Pathology supervisory review requested">
                      Pathology supervisory review requested
                    </option>
                    <option value="Other Clinical Reason">Other Clinical Reason</option>
                  </select>
                </div>

                <div className="crit-form-group">
                  <label className="crit-form-label">Escalation Directives & Notes</label>
                  <textarea
                    className="crit-form-textarea"
                    rows={3}
                    value={escalateForm.notes}
                    onChange={(e) => setEscalateForm({ ...escalateForm, notes: e.target.value })}
                    placeholder="Specific clinical escalation details and urgent instructions..."
                  />
                </div>
              </div>
              <div className="crit-modal__footer">
                <button
                  type="button"
                  className="crit-btn crit-btn--secondary"
                  onClick={() => setEscalateModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crit-btn crit-btn--danger"
                  disabled={actionLoading}
                >
                  <ArrowUpRight size={15} /> Trigger Clinical Escalation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal 4: Resolve & Close Alert ── */}
      {resolveModalOpen && selectedAlert && (
        <div className="crit-modal-overlay" onClick={() => setResolveModalOpen(false)}>
          <div className="crit-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleResolve}>
              <div className="crit-modal__header">
                <h3 className="crit-modal__title">
                  <CheckCircle2 size={18} color="#16a34a" />
                  <span>Resolve & Close Critical Alert</span>
                </h3>
                <button
                  type="button"
                  className="crit-modal__close"
                  onClick={() => setResolveModalOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="crit-modal__body">
                <div className="crit-form-group">
                  <label className="crit-form-label">Resolution Category *</label>
                  <select
                    className="crit-form-select"
                    value={resolveForm.resolutionCategory}
                    onChange={(e) => setResolveForm({ ...resolveForm, resolutionCategory: e.target.value })}
                  >
                    <option value="Clinical Action Initiated">Clinical Action Initiated (Medication/STAT Treatment)</option>
                    <option value="Medication Adjusted">Medication Adjusted per Critical Value</option>
                    <option value="Patient Admitted / Transferred to ICU">Patient Admitted / Transferred to ICU/CCU</option>
                    <option value="Patient Evaluated by Attending">Patient Evaluated by Attending Clinician</option>
                    <option value="Result Recollected / Followed Up">Result Recollected / Follow-up Ordered</option>
                    <option value="Amended - Verified Non-Critical">Amended - Verified Non-Critical</option>
                    <option value="Other">Other Clinical Disposition</option>
                  </select>
                </div>

                <div className="crit-form-group">
                  <label className="crit-form-label">Clinical Resolution Notes *</label>
                  <textarea
                    className="crit-form-textarea"
                    rows={3}
                    value={resolveForm.resolutionNotes}
                    onChange={(e) => setResolveForm({ ...resolveForm, resolutionNotes: e.target.value })}
                    required
                    placeholder="Document the patient status and treatment actions initiated..."
                  />
                </div>

                <div className="crit-form-group">
                  <label className="crit-form-label">Closure Reason *</label>
                  <input
                    type="text"
                    className="crit-form-input"
                    value={resolveForm.closureReason}
                    onChange={(e) => setResolveForm({ ...resolveForm, closureReason: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="crit-modal__footer">
                <button
                  type="button"
                  className="crit-btn crit-btn--secondary"
                  onClick={() => setResolveModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crit-btn crit-btn--success"
                  disabled={actionLoading}
                >
                  <CheckCircle2 size={15} /> Confirm Resolution & Close
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal 5: Hospital Escalation Policy Guide ── */}
      {policyGuideOpen && (
        <div className="crit-modal-overlay" onClick={() => setPolicyGuideOpen(false)}>
          <div className="crit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="crit-modal__header">
              <h3 className="crit-modal__title">
                <HelpCircle size={18} color="#0891b2" />
                <span>Hospital Critical Value Policy & Escalation Protocol</span>
              </h3>
              <button
                type="button"
                className="crit-modal__close"
                onClick={() => setPolicyGuideOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="crit-modal__body" style={{ fontSize: '0.85rem', lineHeight: 1.5 }}>
              <h4 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>1. Immediate Notification Mandate</h4>
              <p style={{ color: '#475569', margin: '0 0 1rem 0' }}>
                Per ISO 15189, CAP, and Joint Commission standards, when any test parameter meets a configured critical panic threshold, the laboratory must verbally notify the licensed ordering practitioner or care team within <strong>30 minutes</strong> of detection.
              </p>

              <h4 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>2. Verbal Read-Back Protocol</h4>
              <p style={{ color: '#475569', margin: '0 0 1rem 0' }}>
                The caller must request and document a full verbal read-back. The clinician must repeat the patient name, MRN, specific test, critical value, and units. Mere delivery of an automated email or app notification does <em>not</em> fulfill this mandate.
              </p>

              <h4 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>3. Multi-Tier Escalation Chain</h4>
              <ul style={{ color: '#475569', paddingLeft: '1.25rem', margin: '0 0 1rem 0' }}>
                <li><strong>Tier 1 (0–30 min):</strong> Primary ordering physician or on-duty resident.</li>
                <li><strong>Tier 2 (30–60 min):</strong> Department Head, Nursing Supervisor, or Clinical Lead.</li>
                <li><strong>Tier 3 (&gt;60 min):</strong> Chief Medical Officer (CMO) or Hospital Administrator on call.</li>
              </ul>

              <h4 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>4. Audit Preserved Closure</h4>
              <p style={{ color: '#475569', margin: 0 }}>
                Alert records cannot be deleted. Closure requires documenting the clinician contacted, read-back confirmation, and clinical disposition.
              </p>
            </div>
            <div className="crit-modal__footer">
              <button
                type="button"
                className="crit-btn crit-btn--primary"
                onClick={() => setPolicyGuideOpen(false)}
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
