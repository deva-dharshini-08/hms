/**
 * Reception & Front Desk – Notifications Tab
 * 
 * Production-ready centralized operational notification centre:
 * - Real-time database-backed notification stream (User & Branch scoped)
 * - 5 KPI Summary Cards: Total, Unread, Read, Important, Delivery Failed
 * - 10 Operational Categories: Appointments, Registration, Check-In/Out, Queue & Tokens,
 *   Admissions, Billing & Payments, Laboratory, Radiology, System, General
 * - Multi-criteria filters (Category, Status, Priority, Date Range) with full-text search
 * - Sorting & backend pagination
 * - Quick actions: Mark Read/Unread, Star/Important, Mark All as Read, Archive/Soft-delete
 * - Slide-out Notification Details Drawer with full metadata and delivery attempt logs
 * - Notification Preferences Modal with per-channel & per-event configuration persisted to DB
 * - Periodic polling (30s) and global top-bar badge synchronization
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Bell,
  Calendar,
  Ticket,
  Bed,
  CreditCard,
  Clock,
  RefreshCw,
  Check,
  CheckCheck,
  AlertCircle,
  AlertTriangle,
  Star,
  Trash2,
  X,
  Search,
  Settings,
  UserPlus,
  LogIn,
  FlaskConical,
  FileScan,
  Info,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Mail,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import './NotificationsTab.css';

export default function NotificationsTab({
  onNavigateTab,
  onSelectPatient: _onSelectPatient,
  onOpenBookAppointment: _onOpenBookAppointment,
  user: _user,
}) {
  // ─── 1. State: Notifications & Summary ───────────────────────────
  const [notifications, setNotifications] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    unread: 0,
    read: 0,
    important: 0,
    urgent: 0,
    failed: 0,
  });
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // ─── 2. State: Filters & Search ───────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'unread' | 'read' | 'important' | 'urgent' | 'failed'
  const [priorityFilter, setPriorityFilter] = useState('all'); // 'all' | 'urgent' | 'high' | 'medium' | 'low'
  const [dateRangeFilter, setDateRangeFilter] = useState('all'); // 'all' | 'today' | 'last7days' | 'last30days' | 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // ─── 3. State: Slide-out Details Drawer ───────────────────────────
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // ─── 4. State: Notification Preferences Modal ─────────────────────
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);
  const [preferences, setPreferences] = useState({
    inApp: true,
    email: true,
    sms: false,
    push: false,
    appointments: true,
    registration: true,
    checkInOut: true,
    queue: true,
    admission: true,
    billing: true,
    laboratory: true,
    radiology: true,
    system: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefFeedback, setPrefFeedback] = useState('');

  // Ref to track polling timer
  const pollTimerRef = useRef(null);

  // ─── 5. Fetch Summary Metrics ─────────────────────────────────────
  const fetchSummary = useCallback(async () => {
    try {
      const res = await receptionService.getNotificationsSummary();
      const s = res?.data?.data?.summary || res?.data?.summary || {};
      setSummary({
        total: s.total ?? 0,
        unread: s.unread ?? 0,
        read: s.read ?? 0,
        important: s.important ?? 0,
        urgent: s.urgent ?? 0,
        failed: s.failed ?? 0,
      });
      // Synchronize top-bar notification count badge
      window.dispatchEvent(
        new CustomEvent('hms:notification-update', { detail: { count: s.unread ?? 0 } })
      );
    } catch (err) {
      console.warn('Could not fetch notification summary:', err);
    }
  }, []);

  // ─── 6. Fetch Notification List ───────────────────────────────────
  const fetchNotifications = useCallback(
    async (customPage = page) => {
      setLoading(true);
      setError('');
      try {
        const params = {
          page: customPage,
          limit,
          sortBy,
          sortOrder,
        };

        if (searchQuery.trim()) params.search = searchQuery.trim();
        if (categoryFilter && categoryFilter !== 'all') params.category = categoryFilter;

        // Status filter
        if (statusFilter && statusFilter !== 'all') {
          params.status = statusFilter;
        }

        // Priority filter
        if (priorityFilter && priorityFilter !== 'all') {
          params.priority = priorityFilter;
        }

        // Date range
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

        const res = await receptionService.getNotifications(params);
        const data = res?.data?.data || res?.data || {};
        const list = data.notifications || (Array.isArray(data) ? data : []);
        const pag = data.pagination || { total: list.length, page: customPage, limit, pages: 1 };

        setNotifications(list);
        setPagination(pag);

        if (typeof data.unreadCount === 'number') {
          window.dispatchEvent(
            new CustomEvent('hms:notification-update', { detail: { count: data.unreadCount } })
          );
        }
      } catch (err) {
        console.error('Failed to load notifications:', err);
        setError(err?.response?.data?.message || err?.message || 'Failed to load notifications.');
        setNotifications([]);
      } finally {
        setLoading(false);
      }
    },
    [
      page,
      limit,
      sortBy,
      sortOrder,
      searchQuery,
      categoryFilter,
      statusFilter,
      priorityFilter,
      dateRangeFilter,
      startDate,
      endDate,
    ]
  );

  // Initial load & Polling (30s)
  useEffect(() => {
    fetchSummary();
    fetchNotifications(page);

    pollTimerRef.current = setInterval(() => {
      fetchSummary();
      fetchNotifications(page);
    }, 30000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [page, limit, sortBy, sortOrder, categoryFilter, statusFilter, priorityFilter, dateRangeFilter, fetchNotifications, fetchSummary]);

  // Load preferences
  const loadPreferences = async () => {
    try {
      const res = await receptionService.getNotificationPreferences();
      const prefs = res?.data?.data?.preferences || res?.data?.preferences;
      if (prefs) setPreferences(prefs);
    } catch (err) {
      console.warn('Could not load preferences:', err);
    }
  };

  // ─── 7. Actions: Mark as Read / Unread / Star / Archive ────────────
  const handleMarkRead = async (id, e) => {
    if (e) e.stopPropagation();
    try {
      await receptionService.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id || n._id === id ? { ...n, isRead: true, read: true } : n))
      );
      if (selectedNotification && (selectedNotification.id === id || selectedNotification._id === id)) {
        setSelectedNotification((prev) => (prev ? { ...prev, isRead: true, read: true } : prev));
      }
      fetchSummary();
    } catch (err) {
      console.error('Failed to mark read:', err);
    }
  };

  const handleMarkUnread = async (id, e) => {
    if (e) e.stopPropagation();
    try {
      await receptionService.markNotificationUnread(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id || n._id === id ? { ...n, isRead: false, read: false } : n))
      );
      if (selectedNotification && (selectedNotification.id === id || selectedNotification._id === id)) {
        setSelectedNotification((prev) => (prev ? { ...prev, isRead: false, read: false } : prev));
      }
      fetchSummary();
    } catch (err) {
      console.error('Failed to mark unread:', err);
    }
  };

  const handleToggleImportant = async (id, currentVal, e) => {
    if (e) e.stopPropagation();
    const nextVal = !currentVal;
    try {
      await receptionService.toggleNotificationImportant(id, { isImportant: nextVal });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id || n._id === id ? { ...n, isImportant: nextVal } : n))
      );
      if (selectedNotification && (selectedNotification.id === id || selectedNotification._id === id)) {
        setSelectedNotification((prev) => (prev ? { ...prev, isImportant: nextVal } : prev));
      }
      fetchSummary();
    } catch (err) {
      console.error('Failed to toggle important:', err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await receptionService.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
      fetchSummary();
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  const handleArchive = async (id, e) => {
    if (e) e.stopPropagation();
    try {
      await receptionService.archiveNotification(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id && n._id !== id));
      if (selectedNotification && (selectedNotification.id === id || selectedNotification._id === id)) {
        setIsDrawerOpen(false);
        setSelectedNotification(null);
      }
      fetchSummary();
    } catch (err) {
      console.error('Failed to archive notification:', err);
    }
  };

  // Open Drawer and automatically mark as read
  const handleOpenDrawer = (notif) => {
    setSelectedNotification(notif);
    setIsDrawerOpen(true);
    if (!notif.isRead && !notif.read) {
      handleMarkRead(notif.id || notif._id);
    }
  };

  // Save Preferences
  const handleSavePreferences = async (e) => {
    if (e) e.preventDefault();
    setSavingPrefs(true);
    setPrefFeedback('');
    try {
      await receptionService.updateNotificationPreferences({ preferences });
      setPrefFeedback('Notification preferences saved successfully.');
      setTimeout(() => {
        setIsPreferencesOpen(false);
        setPrefFeedback('');
      }, 1200);
    } catch (err) {
      console.error('Failed to save preferences:', err);
      setPrefFeedback('Error saving preferences. Please try again.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setDateRangeFilter('all');
    setStartDate('');
    setEndDate('');
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
  };

  // ─── 8. Category Icon Mapper ───────────────────────────────────────
  const getCategoryIcon = (category) => {
    const cat = (category || '').toLowerCase();
    if (cat.includes('appoint')) {
      return <Calendar size={18} style={{ color: '#0891b2' }} />;
    }
    if (cat.includes('queue') || cat.includes('token')) {
      return <Ticket size={18} style={{ color: '#f59e0b' }} />;
    }
    if (cat.includes('admit') || cat.includes('admission') || cat.includes('bed')) {
      return <Bed size={18} style={{ color: '#6366f1' }} />;
    }
    if (cat.includes('bill') || cat.includes('payment') || cat.includes('cashier')) {
      return <CreditCard size={18} style={{ color: '#16a34a' }} />;
    }
    if (cat.includes('regist') || cat.includes('patient')) {
      return <UserPlus size={18} style={{ color: '#0284c7' }} />;
    }
    if (cat.includes('check_in') || cat.includes('check_out')) {
      return <LogIn size={18} style={{ color: '#0d9488' }} />;
    }
    if (cat.includes('lab')) {
      return <FlaskConical size={18} style={{ color: '#8b5cf6' }} />;
    }
    if (cat.includes('rad') || cat.includes('imaging') || cat.includes('xray')) {
      return <FileScan size={18} style={{ color: '#ec4899' }} />;
    }
    if (cat.includes('system') || cat.includes('shift')) {
      return <Info size={18} style={{ color: '#64748b' }} />;
    }
    return <Bell size={18} style={{ color: '#0891b2' }} />;
  };

  return (
    <div className="rnt-container">
      {/* ── 1. Page Header ── */}
      <div className="rnt-page-header">
        <div className="rnt-header-left">
          <div className="rnt-header-badge">
            <Bell size={13} />
            <span>DISPATCH & NOTIFICATION CENTRE</span>
          </div>
          <h1 className="rnt-header-title">Front Desk Notifications</h1>
          <p className="rnt-header-subtitle">
            Live database-backed notifications stream for appointments, check-in, queue, admissions, billing, and clinical alerts.
          </p>
        </div>
        <div className="rnt-header-actions">
          <button
            type="button"
            className="rnt-btn rnt-btn--secondary"
            onClick={handleMarkAllAsRead}
            disabled={summary.unread === 0}
            title="Mark all notifications as read"
          >
            <CheckCheck size={16} />
            <span>Mark All as Read</span>
          </button>
          <button
            type="button"
            className="rnt-btn rnt-btn--outline"
            onClick={() => {
              loadPreferences();
              setIsPreferencesOpen(true);
            }}
            title="Configure delivery channels and alerts preferences"
          >
            <Settings size={16} />
            <span>Preferences</span>
          </button>
          </div>
      </div>

      {/* ── 2. Summary KPI Cards ── */}
      <div className="rnt-summary-grid">
        {/* Total Notifications */}
        <div
          className={`rnt-summary-card ${statusFilter === 'all' && categoryFilter === 'all' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter('all');
            setCategoryFilter('all');
            setPage(1);
          }}
          title="Show all notifications"
        >
          <div className="rnt-summary-top">
            <span className="rnt-summary-title">Total Alerts</span>
            <div className="rnt-summary-icon" style={{ backgroundColor: '#eff6ff', color: '#2563eb' }}>
              <Bell size={18} />
            </div>
          </div>
          <div className="rnt-summary-value">{summary.total}</div>
          <div className="rnt-summary-sub">All operational messages</div>
        </div>

        {/* Unread Alerts */}
        <div
          className={`rnt-summary-card ${statusFilter === 'unread' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'unread' ? 'all' : 'unread');
            setPage(1);
          }}
          title="Filter by unread alerts"
        >
          <div className="rnt-summary-top">
            <span className="rnt-summary-title">Unread Alerts</span>
            <div className="rnt-summary-icon" style={{ backgroundColor: '#f0fdfa', color: '#0891b2' }}>
              <AlertCircle size={18} />
            </div>
          </div>
          <div className="rnt-summary-value" style={{ color: '#0891b2' }}>
            {summary.unread}
          </div>
          <div className="rnt-summary-sub">Pending staff review</div>
        </div>

        {/* Read / Acknowledged */}
        <div
          className={`rnt-summary-card ${statusFilter === 'read' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'read' ? 'all' : 'read');
            setPage(1);
          }}
          title="Filter by read alerts"
        >
          <div className="rnt-summary-top">
            <span className="rnt-summary-title">Acknowledged</span>
            <div className="rnt-summary-icon" style={{ backgroundColor: '#f0fdf4', color: '#16a34a' }}>
              <Check size={18} />
            </div>
          </div>
          <div className="rnt-summary-value" style={{ color: '#16a34a' }}>
            {summary.read}
          </div>
          <div className="rnt-summary-sub">Handled and reviewed</div>
        </div>

        {/* Important / Starred */}
        <div
          className={`rnt-summary-card ${statusFilter === 'important' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'important' ? 'all' : 'important');
            setPage(1);
          }}
          title="Filter by important/starred alerts"
        >
          <div className="rnt-summary-top">
            <span className="rnt-summary-title">Important</span>
            <div className="rnt-summary-icon" style={{ backgroundColor: '#fffbeb', color: '#f59e0b' }}>
              <Star size={18} />
            </div>
          </div>
          <div className="rnt-summary-value" style={{ color: '#d97706' }}>
            {summary.important}
          </div>
          <div className="rnt-summary-sub">Flagged for priority attention</div>
        </div>

        {/* Failed Delivery / Urgent */}
        <div
          className={`rnt-summary-card ${statusFilter === 'failed' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'failed' ? 'all' : 'failed');
            setPage(1);
          }}
          title="Filter by delivery failures"
        >
          <div className="rnt-summary-top">
            <span className="rnt-summary-title">Delivery Failed</span>
            <div className="rnt-summary-icon" style={{ backgroundColor: '#fef2f2', color: '#dc2626' }}>
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="rnt-summary-value" style={{ color: '#dc2626' }}>
            {summary.failed}
          </div>
          <div className="rnt-summary-sub">SMS/Email gateway errors</div>
        </div>
      </div>

      {/* ── 3. Filter Toolbar & Search ── */}
      <div className="rnt-toolbar-card">
        {/* Search Bar */}
        <div className="rnt-search-row">
          <div className="rnt-input-wrapper">
            <Search size={18} className="rnt-search-icon" />
            <input
              type="text"
              className="rnt-search-input"
              placeholder="Search notifications by title, message, category, patient name, reference ID..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="rnt-clear-icon-btn"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="rnt-btn rnt-btn--primary"
            onClick={() => fetchNotifications(1)}
            style={{ height: '44px', padding: '0 1.25rem' }}
          >
            Search
          </button>
        </div>

        {/* Category Horizontal Pills */}
        <div className="rnt-pills-row">
          {[
            { id: 'all', label: 'All Alerts' },
            { id: 'appointments', label: 'Appointments' },
            { id: 'registration', label: 'Registration' },
            { id: 'check_in_out', label: 'Check-In/Out' },
            { id: 'queue', label: 'Queue & Tokens' },
            { id: 'admission', label: 'Admissions' },
            { id: 'billing', label: 'Billing & Cashier' },
            { id: 'laboratory', label: 'Laboratory' },
            { id: 'radiology', label: 'Radiology' },
            { id: 'system', label: 'System Notices' },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`rnt-pill ${categoryFilter === cat.id ? 'active' : ''}`}
              onClick={() => {
                setCategoryFilter(cat.id);
                setPage(1);
              }}
            >
              {getCategoryIcon(cat.id)}
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        {/* Secondary Filter Dropdowns Grid */}
        <div className="rnt-filter-grid">
          {/* Status Filter */}
          <div className="rnt-filter-field">
            <label className="rnt-filter-label">Status Filter</label>
            <select
              className="rnt-filter-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Statuses</option>
              <option value="unread">Unread Only</option>
              <option value="read">Read Only</option>
              <option value="important">Important / Starred</option>
              <option value="urgent">Urgent Priority</option>
              <option value="failed">Delivery Failed</option>
            </select>
          </div>

          {/* Priority Filter */}
          <div className="rnt-filter-field">
            <label className="rnt-filter-label">Priority</label>
            <select
              className="rnt-filter-select"
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {/* Date Range Filter */}
          <div className="rnt-filter-field">
            <label className="rnt-filter-label">Date Range</label>
            <select
              className="rnt-filter-select"
              value={dateRangeFilter}
              onChange={(e) => {
                setDateRangeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="last7days">Last 7 Days</option>
              <option value="last30days">Last 30 Days</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* Sort By Filter */}
          <div className="rnt-filter-field">
            <label className="rnt-filter-label">Sort Order</label>
            <select
              className="rnt-filter-select"
              value={`${sortBy}-${sortOrder}`}
              onChange={(e) => {
                const [sb, so] = e.target.value.split('-');
                setSortBy(sb);
                setSortOrder(so);
                setPage(1);
              }}
            >
              <option value="createdAt-desc">Newest First</option>
              <option value="createdAt-asc">Oldest First</option>
              <option value="priority-desc">Priority (Urgent First)</option>
              <option value="title-asc">Title (A → Z)</option>
            </select>
          </div>

          {/* Clear Filters Button */}
          {(searchQuery || categoryFilter !== 'all' || statusFilter !== 'all' || priorityFilter !== 'all' || dateRangeFilter !== 'all') && (
            <div className="rnt-filter-field" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="rnt-btn rnt-btn--secondary rnt-btn--sm"
                onClick={handleResetFilters}
                style={{ height: '36px', color: '#ef4444' }}
              >
                Clear Filters
              </button>
            </div>
          )}
        </div>

        {/* Custom Range Inputs */}
        {dateRangeFilter === 'custom' && (
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>From:</span>
              <input
                type="date"
                className="rnt-filter-date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>To:</span>
              <input
                type="date"
                className="rnt-filter-date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="rnt-btn rnt-btn--secondary rnt-btn--sm"
              onClick={() => fetchNotifications(1)}
            >
              Apply
            </button>
          </div>
        )}
      </div>

      {/* ── 4. Notifications List Card ── */}
      <div className="rnt-list-card">
        <div className="rnt-list-header">
          <div className="rnt-list-count">
            <span>Showing Notifications</span>
            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
              ({pagination.total} total)
            </span>
          </div>
          <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
            Unread: <strong style={{ color: '#0891b2' }}>{summary.unread}</strong>
          </div>
        </div>

        {loading ? (
          <div className="rnt-empty-state">
            <RefreshCw size={36} className="rnt-spin" style={{ color: '#0891b2' }} />
            <div className="rnt-empty-title">Loading Notifications Stream...</div>
            <div className="rnt-empty-desc">Fetching live operational alerts from database.</div>
          </div>
        ) : error ? (
          <div className="rnt-empty-state">
            <AlertCircle size={44} style={{ color: '#ef4444' }} />
            <div className="rnt-empty-title">Error Loading Notifications</div>
            <div className="rnt-empty-desc">{error}</div>
            <button
              type="button"
              className="rnt-btn rnt-btn--secondary"
              onClick={() => fetchNotifications(page)}
            >
              <RefreshCw size={15} />
              <span>Retry</span>
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="rnt-empty-state">
            <Bell size={48} className="rnt-empty-icon" />
            <div className="rnt-empty-title">No Notifications Found</div>
            <div className="rnt-empty-desc">
              {searchQuery || categoryFilter !== 'all' || statusFilter !== 'all'
                ? 'No alerts match the selected filters or search query.'
                : 'You are all caught up! New operational dispatch alerts will appear here in real-time.'}
            </div>
            {(searchQuery || categoryFilter !== 'all' || statusFilter !== 'all') && (
              <button
                type="button"
                className="rnt-btn rnt-btn--secondary rnt-btn--sm"
                onClick={handleResetFilters}
                style={{ marginTop: '0.5rem' }}
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div>
            {notifications.map((item) => {
              const isUnread = !item.isRead && !item.read;
              const isUrgent = (item.priority || '').toLowerCase() === 'urgent';
              const pLower = (item.priority || 'medium').toLowerCase();

              return (
                <div
                  key={item.id || item._id}
                  className={`rnt-item ${isUnread ? 'rnt-item--unread' : 'rnt-item--read'} ${isUrgent ? 'rnt-item--urgent' : ''}`}
                  onClick={() => handleOpenDrawer(item)}
                >
                  {/* Category Icon */}
                  <div
                    className="rnt-item-icon-box"
                    style={{
                      backgroundColor: isUnread ? 'rgba(8, 145, 178, 0.12)' : '#f1f5f9',
                    }}
                  >
                    {getCategoryIcon(item.category || item.type)}
                  </div>

                  {/* Body */}
                  <div className="rnt-item-body">
                    <div className="rnt-item-title-row">
                      <div className="rnt-item-title">
                        {item.title}
                        {isUnread && <span className="rnt-dot" title="Unread alert" />}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        {/* Priority Badge */}
                        <span className={`rnt-badge rnt-badge--${pLower}`}>
                          {item.priority || 'Normal'}
                        </span>

                        {/* Delivery Status Badge if Failed */}
                        {item.deliveryStatus === 'Failed' && (
                          <span className="rnt-badge rnt-badge--failed" title={item.failureReason || 'Delivery Failed'}>
                            <AlertTriangle size={11} />
                            <span>Failed Delivery</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Message Preview */}
                    <div className="rnt-item-msg">{item.message}</div>

                    {/* Metadata Row */}
                    <div className="rnt-item-meta">
                      <span className="rnt-meta-tag">
                        <Clock size={12} />
                        <span>{item.time || 'Recently'}</span>
                      </span>

                      <span className="rnt-meta-tag" style={{ textTransform: 'capitalize' }}>
                        {item.category || item.type || 'General'}
                      </span>

                      {item.referenceId && (
                        <span className="rnt-meta-tag" style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                          Ref: {item.referenceId}
                        </span>
                      )}

                      {item.patientName && (
                        <span className="rnt-meta-tag" style={{ color: '#0891b2', fontWeight: 600 }}>
                          Patient: {item.patientName}
                        </span>
                      )}

                      {item.channel && item.channel !== 'in_app' && (
                        <span className="rnt-meta-tag" style={{ textTransform: 'uppercase' }}>
                          Channel: {item.channel}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Actions Toolbar */}
                  <div className="rnt-item-actions">
                    {/* Star / Important Toggle */}
                    <button
                      type="button"
                      className={`rnt-star-btn ${item.isImportant ? 'active' : ''}`}
                      onClick={(e) => handleToggleImportant(item.id || item._id, item.isImportant, e)}
                      title={item.isImportant ? 'Unstar notification' : 'Mark as Important'}
                    >
                      <Star size={17} fill={item.isImportant ? '#f59e0b' : 'none'} />
                    </button>

                    {/* Read / Unread Toggle */}
                    {isUnread ? (
                      <button
                        type="button"
                        className="rnt-btn-icon"
                        onClick={(e) => handleMarkRead(item.id || item._id, e)}
                        title="Mark as Read"
                      >
                        <Check size={16} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="rnt-btn-icon"
                        onClick={(e) => handleMarkUnread(item.id || item._id, e)}
                        title="Mark as Unread"
                      >
                        <Clock size={16} />
                      </button>
                    )}

                    {/* Related Workflow Navigation Action */}
                    {item.actionTab && onNavigateTab && (
                      <button
                        type="button"
                        className="rnt-btn rnt-btn--secondary rnt-btn--sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigateTab(item.actionTab);
                        }}
                        title={`Open ${item.actionTab} module`}
                      >
                        <ExternalLink size={13} />
                        <span>Open</span>
                      </button>
                    )}

                    {/* Archive / Delete */}
                    <button
                      type="button"
                      className="rnt-btn-icon"
                      onClick={(e) => handleArchive(item.id || item._id, e)}
                      title="Archive notification"
                    >
                      <Trash2 size={15} style={{ color: '#94a3b8' }} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── 5. Pagination ── */}
        {notifications.length > 0 && (
          <div className="rnt-pagination">
            <div className="rnt-pagination-info">
              Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
              {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} alerts
            </div>

            <div className="rnt-pagination-controls">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginRight: '0.75rem' }}>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Per page:</span>
                <select
                  className="rnt-filter-select"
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
                className="rnt-btn rnt-btn--secondary rnt-btn--sm"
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
                className="rnt-btn rnt-btn--secondary rnt-btn--sm"
                disabled={pagination.page >= pagination.pages || loading}
                onClick={() => setPage((prev) => Math.min(prev + 1, pagination.pages))}
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── 6. Slide-Out Notification Details Drawer ── */}
      {isDrawerOpen && selectedNotification && (
        <div className="rnt-drawer-overlay" onClick={() => setIsDrawerOpen(false)}>
          <div className="rnt-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="rnt-drawer-header">
              <div className="rnt-drawer-title-block">
                {getCategoryIcon(selectedNotification.category || selectedNotification.type)}
                <div>
                  <div className="rnt-drawer-title">{selectedNotification.title}</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    ID: {selectedNotification.notificationId || 'NOTIF-REF'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="rnt-btn-icon"
                onClick={() => setIsDrawerOpen(false)}
                title="Close drawer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="rnt-drawer-body">
              {/* Message Banner */}
              <div
                style={{
                  padding: '1.15rem',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  fontSize: '0.92rem',
                  lineHeight: 1.5,
                  color: '#0f172a',
                }}
              >
                {selectedNotification.message}
              </div>

              {/* Core Details Grid */}
              <div className="rnt-info-box">
                <div className="rnt-info-row">
                  <span className="rnt-info-label">Category</span>
                  <span className="rnt-info-val" style={{ textTransform: 'capitalize' }}>
                    {selectedNotification.category || selectedNotification.type || 'General'}
                  </span>
                </div>

                <div className="rnt-info-row">
                  <span className="rnt-info-label">Priority</span>
                  <span className={`rnt-badge rnt-badge--${(selectedNotification.priority || 'medium').toLowerCase()}`}>
                    {selectedNotification.priority || 'Normal'}
                  </span>
                </div>

                <div className="rnt-info-row">
                  <span className="rnt-info-label">Status</span>
                  <span className="rnt-info-val">
                    {selectedNotification.isRead || selectedNotification.read ? (
                      <span style={{ color: '#16a34a', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Check size={14} /> Read
                      </span>
                    ) : (
                      <span style={{ color: '#0891b2', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <AlertCircle size={14} /> Unread
                      </span>
                    )}
                  </span>
                </div>

                <div className="rnt-info-row">
                  <span className="rnt-info-label">Timestamp</span>
                  <span className="rnt-info-val">
                    {selectedNotification.createdAt
                      ? new Date(selectedNotification.createdAt).toLocaleString()
                      : 'Just now'}
                  </span>
                </div>

                {selectedNotification.referenceId && (
                  <div className="rnt-info-row">
                    <span className="rnt-info-label">Reference ID</span>
                    <span className="rnt-info-val" style={{ fontFamily: 'monospace', color: '#0891b2' }}>
                      {selectedNotification.referenceId}
                    </span>
                  </div>
                )}

                {selectedNotification.patientName && (
                  <div className="rnt-info-row">
                    <span className="rnt-info-label">Associated Patient</span>
                    <span className="rnt-info-val">
                      {selectedNotification.patientName}{' '}
                      {selectedNotification.patientMrn ? `(${selectedNotification.patientMrn})` : ''}
                    </span>
                  </div>
                )}
              </div>

              {/* Delivery Attempts Card */}
              <div className="rnt-attempts-card">
                <div className="rnt-attempts-header">
                  Delivery Channel Audit & Attempt History
                </div>
                {selectedNotification.deliveryAttempts && selectedNotification.deliveryAttempts.length > 0 ? (
                  selectedNotification.deliveryAttempts.map((att, idx) => (
                    <div key={idx} className="rnt-attempts-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {att.channel === 'sms' ? (
                          <Phone size={14} style={{ color: '#f59e0b' }} />
                        ) : att.channel === 'email' ? (
                          <Mail size={14} style={{ color: '#0891b2' }} />
                        ) : (
                          <Bell size={14} style={{ color: '#16a34a' }} />
                        )}
                        <span style={{ fontWeight: 600, textTransform: 'uppercase', fontSize: '0.78rem' }}>
                          {att.channel}
                        </span>
                      </div>
                      <div>
                        {att.status === 'Delivered' ? (
                          <span className="rnt-badge rnt-badge--delivered">Delivered</span>
                        ) : att.status === 'Sent' ? (
                          <span className="rnt-badge rnt-badge--medium">Sent</span>
                        ) : (
                          <span className="rnt-badge rnt-badge--failed">
                            Failed: {att.error || 'Timeout'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rnt-attempts-row">
                    <span>In-App Delivery Channel</span>
                    <span className="rnt-badge rnt-badge--delivered">Delivered</span>
                  </div>
                )}
              </div>
            </div>

            <div className="rnt-drawer-footer">
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="rnt-btn rnt-btn--secondary rnt-btn--sm"
                  onClick={() =>
                    handleToggleImportant(
                      selectedNotification.id || selectedNotification._id,
                      selectedNotification.isImportant
                    )
                  }
                >
                  <Star
                    size={14}
                    fill={selectedNotification.isImportant ? '#f59e0b' : 'none'}
                    style={{ color: '#f59e0b' }}
                  />
                  <span>{selectedNotification.isImportant ? 'Unstar' : 'Mark Important'}</span>
                </button>

                <button
                  type="button"
                  className="rnt-btn rnt-btn--secondary rnt-btn--sm"
                  onClick={() => handleArchive(selectedNotification.id || selectedNotification._id)}
                  style={{ color: '#ef4444' }}
                >
                  <Trash2 size={14} />
                  <span>Archive</span>
                </button>
              </div>

              {selectedNotification.actionTab && onNavigateTab && (
                <button
                  type="button"
                  className="rnt-btn rnt-btn--primary rnt-btn--sm"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onNavigateTab(selectedNotification.actionTab);
                  }}
                >
                  <ExternalLink size={14} />
                  <span>Jump to {selectedNotification.actionTab}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 7. Preferences Modal ── */}
      {isPreferencesOpen && (
        <div className="rnt-modal-overlay" onClick={() => setIsPreferencesOpen(false)}>
          <div className="rnt-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="rnt-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Settings size={20} style={{ color: '#0891b2' }} />
                <h3 className="rnt-modal-title">Notification Preferences</h3>
              </div>
              <button
                type="button"
                className="rnt-btn-icon"
                onClick={() => setIsPreferencesOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePreferences}>
              <div className="rnt-modal-body">
                {prefFeedback && (
                  <div
                    style={{
                      padding: '0.75rem 1rem',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                      backgroundColor: prefFeedback.includes('Error') ? '#fef2f2' : '#f0fdf4',
                      color: prefFeedback.includes('Error') ? '#b91c1c' : '#15803d',
                      border: `1px solid ${prefFeedback.includes('Error') ? '#fecaca' : '#bbf7d0'}`,
                    }}
                  >
                    {prefFeedback}
                  </div>
                )}

                {/* Section A: Delivery Channels */}
                <div className="rnt-pref-section">
                  <div className="rnt-pref-section-title">Delivery Channels</div>

                  <div className="rnt-toggle-row">
                    <div className="rnt-toggle-info">
                      <span className="rnt-toggle-title">In-App Notification Feed</span>
                      <span className="rnt-toggle-desc">
                        Live dashboard stream (Mandatory for front desk operational safety)
                      </span>
                    </div>
                    <label className="rnt-switch">
                      <input type="checkbox" checked disabled />
                      <span className="rnt-slider" />
                    </label>
                  </div>

                  <div className="rnt-toggle-row">
                    <div className="rnt-toggle-info">
                      <span className="rnt-toggle-title">Email Notifications</span>
                      <span className="rnt-toggle-desc">Receive critical shift updates and end-of-day digests</span>
                    </div>
                    <label className="rnt-switch">
                      <input
                        type="checkbox"
                        checked={Boolean(preferences.email)}
                        onChange={(e) =>
                          setPreferences((prev) => ({ ...prev, email: e.target.checked }))
                        }
                      />
                      <span className="rnt-slider" />
                    </label>
                  </div>

                  <div className="rnt-toggle-row">
                    <div className="rnt-toggle-info">
                      <span className="rnt-toggle-title">SMS Notifications</span>
                      <span className="rnt-toggle-desc">SMS alerts for emergency patient arrivals</span>
                    </div>
                    <label className="rnt-switch">
                      <input
                        type="checkbox"
                        checked={Boolean(preferences.sms)}
                        onChange={(e) =>
                          setPreferences((prev) => ({ ...prev, sms: e.target.checked }))
                        }
                      />
                      <span className="rnt-slider" />
                    </label>
                  </div>

                  <div className="rnt-toggle-row">
                    <div className="rnt-toggle-info">
                      <span className="rnt-toggle-title">Browser Push Notifications</span>
                      <span className="rnt-toggle-desc">Desktop sound and popup alerts for high-priority calls</span>
                    </div>
                    <label className="rnt-switch">
                      <input
                        type="checkbox"
                        checked={Boolean(preferences.push)}
                        onChange={(e) =>
                          setPreferences((prev) => ({ ...prev, push: e.target.checked }))
                        }
                      />
                      <span className="rnt-slider" />
                    </label>
                  </div>
                </div>

                {/* Section B: Event Categories */}
                <div className="rnt-pref-section">
                  <div className="rnt-pref-section-title">Operational Alert Categories</div>

                  {[
                    { key: 'appointments', title: 'Appointments Alerts', desc: 'Bookings, reschedules, cancellations' },
                    { key: 'queue', title: 'Queue & Token Alerts', desc: 'Token calls, emergency patient arrivals' },
                    { key: 'checkInOut', title: 'Check-In / Out Alerts', desc: 'Patient arrival and check-out notices' },
                    { key: 'admission', title: 'Admissions & Beds', desc: 'Bed allocations, ward transfers' },
                    { key: 'billing', title: 'Billing & Payments', desc: 'Invoices created, cash desk receipts' },
                    { key: 'laboratory', title: 'Laboratory Diagnostics', desc: 'Reports finalized and verified' },
                    { key: 'radiology', title: 'Radiology Imaging', desc: 'Emergency and routine imaging notices' },
                    { key: 'system', title: 'System Notices', desc: 'Shift handover and scheduled maintenance' },
                  ].map((ev) => (
                    <div key={ev.key} className="rnt-toggle-row">
                      <div className="rnt-toggle-info">
                        <span className="rnt-toggle-title">{ev.title}</span>
                        <span className="rnt-toggle-desc">{ev.desc}</span>
                      </div>
                      <label className="rnt-switch">
                        <input
                          type="checkbox"
                          checked={Boolean(preferences[ev.key])}
                          onChange={(e) =>
                            setPreferences((prev) => ({ ...prev, [ev.key]: e.target.checked }))
                          }
                        />
                        <span className="rnt-slider" />
                      </label>
                    </div>
                  ))}
                </div>

                {/* Security Note */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.65rem',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    padding: '0.75rem',
                    fontSize: '0.78rem',
                    color: '#64748b',
                  }}
                >
                  <ShieldCheck size={18} style={{ color: '#0891b2', flexShrink: 0 }} />
                  <span>
                    Critical hospital security, system integrity, and mandatory disaster alerts cannot be disabled.
                  </span>
                </div>
              </div>

              <div className="rnt-modal-footer">
                <button
                  type="button"
                  className="rnt-btn rnt-btn--secondary"
                  onClick={() => setIsPreferencesOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rnt-btn rnt-btn--primary"
                  disabled={savingPrefs}
                >
                  {savingPrefs ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
