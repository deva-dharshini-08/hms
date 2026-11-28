/**
 * Laboratory Notifications Center Tab - Complete Clinical Console
 * 
 * End-to-end diagnostic event notifications:
 * - 8 Live Database KPI Summary Cards
 * - Worklist table with real-time search, multi-criteria filters, pagination, sorting
 * - Slide-over notification dossier (metadata, patient/order context, delivery attempt audit)
 * - Manual retry for failed/pending transmissions
 * - Operational broadcast announcement creation
 * - Template library with safe variable placeholders
 * - Delivery performance & channel analytics
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Bell,
  CheckCheck,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  X,
  Search,
  RotateCcw,
  Eye,
  Send,
  Mail,
  ChevronLeft,
  ChevronRight,
  Radio,
  FileText,
  Clock,
  User,
  ShieldAlert,
  TrendingUp,
  FileSpreadsheet,
  AlertCircle,
  Activity,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './LabNotificationsTab.css';

// Pure helper function for formatting date/time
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

export default function LabNotificationsTab({ onNavigateTab: _onNavigateTab }) {
  // State: List & KPIs
  const [notifications, setNotifications] = useState([]);
  const [kpis, setKpis] = useState({
    total: 0,
    unread: 0,
    read: 0,
    pendingDelivery: 0,
    delivered: 0,
    failed: 0,
    criticalAlerts: 0,
    actionRequired: 0,
    lastUpdated: null,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters State
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [deliveryFilter, setDeliveryFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [readFilter, setReadFilter] = useState('all');
  const [actionReqFilter, setActionReqFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Modals & Drawer State
  const [selectedNotif, setSelectedNotif] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerDetail, setDrawerDetail] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // Broadcast Modal State
  const [broadcastModalOpen, setBroadcastModalOpen] = useState(false);
  const [broadcastForm, setBroadcastForm] = useState({
    title: '',
    message: '',
    targetRole: 'all',
    priority: 'medium',
  });

  // Templates Modal State
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState(null);

  // Analytics Panel State
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [analyticsData, setAnalyticsData] = useState(null);

  const [actionLoading, setActionLoading] = useState(false);

  // Fetch Notifications & KPIs
  const fetchNotifications = useCallback(() => {
    setLoading(true);
    const params = {
      page,
      limit: 15,
      search: search.trim() || undefined,
      category: categoryFilter !== 'all' ? categoryFilter : undefined,
      deliveryStatus: deliveryFilter !== 'all' ? deliveryFilter : undefined,
      channel: channelFilter !== 'all' ? channelFilter : undefined,
      priority: priorityFilter !== 'all' ? priorityFilter : undefined,
      readStatus: readFilter !== 'all' ? readFilter : undefined,
      actionRequired: actionReqFilter !== 'all' ? actionReqFilter : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    };

    labService.getNotifications(params)
      .then((res) => {
        setNotifications(res.data || []);
        if (res.kpis) {
          setKpis(res.kpis);
        }
        if (res.pagination) {
          setTotalPages(res.pagination.totalPages || 1);
          setTotalCount(res.pagination.total || 0);
        }
        // Emit event for topbar badge synchronization
        if (res.kpis && res.kpis.unread !== undefined) {
          window.dispatchEvent(
            new CustomEvent('hms:notification-update', { detail: { count: res.kpis.unread } })
          );
        }
      })
      .catch((err) => {
        console.error('Failed to load lab notifications:', err);
        setFeedback({ type: 'error', message: 'Unable to load laboratory notifications.' });
      })
      .finally(() => {
        setLoading(false);
      });
  }, [
    page,
    search,
    categoryFilter,
    deliveryFilter,
    channelFilter,
    priorityFilter,
    readFilter,
    actionReqFilter,
    startDate,
    endDate,
  ]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Fetch Templates
  const fetchTemplates = useCallback(() => {
    labService.getNotificationTemplates()
      .then((res) => {
        const list = res.data || [];
        setTemplates(list);
        if (list.length > 0 && !selectedTemplate) {
          setSelectedTemplate(list[0]);
        }
      })
      .catch((err) => console.warn('Could not load notification templates:', err));
  }, [selectedTemplate]);

  // Fetch Analytics
  const fetchAnalytics = useCallback(() => {
    labService.getNotificationAnalytics()
      .then((res) => setAnalyticsData(res.data))
      .catch((err) => console.warn('Could not load notification analytics:', err));
  }, []);

  useEffect(() => {
    if (analyticsOpen) fetchAnalytics();
  }, [analyticsOpen, fetchAnalytics]);

  useEffect(() => {
    if (templatesModalOpen) fetchTemplates();
  }, [templatesModalOpen, fetchTemplates]);

  // Open Slide-Over Detail Drawer
  const openDrawer = (item) => {
    setSelectedNotif(item);
    setDrawerOpen(true);
    setDrawerLoading(true);

    labService.getNotificationDetails(item._id)
      .then((res) => {
        setDrawerDetail(res.data);
      })
      .catch((err) => {
        console.error('Failed to load notification details:', err);
        setDrawerDetail(item);
      })
      .finally(() => {
        setDrawerLoading(false);
      });
  };

  // Mark Single Notification as Read
  const handleMarkOneRead = async (id) => {
    try {
      await labService.markNotificationRead(id);
      const updated = notifications.map((n) =>
        n._id === id ? { ...n, isRead: true } : n
      );
      setNotifications(updated);
      setKpis((prev) => ({
        ...prev,
        unread: Math.max(0, prev.unread - 1),
        read: prev.read + 1,
      }));
      window.dispatchEvent(
        new CustomEvent('hms:notification-update', {
          detail: { count: Math.max(0, kpis.unread - 1) },
        })
      );
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  // Mark All Notifications as Read
  const handleMarkAllRead = async () => {
    try {
      await labService.markAllNotificationsRead();
      const updated = notifications.map((n) => ({ ...n, isRead: true }));
      setNotifications(updated);
      setKpis((prev) => ({
        ...prev,
        unread: 0,
        read: prev.total,
      }));
      window.dispatchEvent(
        new CustomEvent('hms:notification-update', { detail: { count: 0 } })
      );
      setFeedback({ type: 'success', message: 'All laboratory notifications successfully marked as read.' });
    } catch (err) {
      console.error('Failed to mark all read:', err);
    }
  };

  // Retry Failed Notification Delivery
  const handleRetryDelivery = async (id) => {
    setActionLoading(true);
    try {
      const res = await labService.retryNotification(id);
      setFeedback({
        type: 'success',
        message: res.message || 'Notification retry successfully executed.',
      });
      fetchNotifications();
      if (drawerOpen && selectedNotif?._id === id) {
        openDrawer(selectedNotif);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to retry notification delivery.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Submit Broadcast Announcement
  const handleBroadcastSubmit = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const res = await labService.broadcastNotification(broadcastForm);
      setFeedback({
        type: 'success',
        message: res.message || 'Operational broadcast dispatched successfully.',
      });
      setBroadcastModalOpen(false);
      setBroadcastForm({ title: '', message: '', targetRole: 'all', priority: 'medium' });
      fetchNotifications();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to dispatch broadcast announcement.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Reset Filters
  const handleResetFilters = () => {
    setSearch('');
    setCategoryFilter('all');
    setDeliveryFilter('all');
    setChannelFilter('all');
    setPriorityFilter('all');
    setReadFilter('all');
    setActionReqFilter('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  return (
    <div className="lab-notif-container">
      {/* ── Page Header ── */}
      <div className="notif-header">
        <div className="notif-header__left">
          <div className="notif-header__badge">
            <Bell size={13} />
            <span>CLINICAL DIAGNOSTICS & ALERTS DISPATCH</span>
          </div>
          <h1 className="notif-header__title">Laboratory Notifications</h1>
          <p className="notif-header__subtitle">
            Track multi-channel alerts, specimen collection requests, critical panic flags, and physician verbal read-back alerts.
          </p>
        </div>

        <div className="notif-header__actions">
          <button
            type="button"
            className="notif-btn notif-btn--secondary"
            onClick={() => setTemplatesModalOpen(true)}
            title="Notification Templates Library"
          >
            <FileSpreadsheet size={15} />
            <span>Templates</span>
          </button>

          <button
            type="button"
            className="notif-btn notif-btn--secondary"
            onClick={() => setBroadcastModalOpen(true)}
            title="Broadcast Announcement"
          >
            <Radio size={15} />
            <span>Broadcast</span>
          </button>

          <button
            type="button"
            className={`notif-btn ${analyticsOpen ? 'notif-btn--primary' : 'notif-btn--secondary'}`}
            onClick={() => setAnalyticsOpen(!analyticsOpen)}
          >
            <TrendingUp size={15} />
            <span>{analyticsOpen ? 'Hide Metrics' : 'Analytics'}</span>
          </button>

          {kpis.unread > 0 && (
            <button
              type="button"
              className="notif-btn notif-btn--primary"
              onClick={handleMarkAllRead}
            >
              <CheckCheck size={16} />
              <span>Mark All Read</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Feedback Banner ── */}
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
      <div className="notif-kpi-grid">
        {/* 1. Total Lab Notifications */}
        <div
          className={`notif-kpi-card notif-kpi--cyan ${categoryFilter === 'all' && readFilter === 'all' && deliveryFilter === 'all' && actionReqFilter === 'all' ? 'notif-kpi-card--active' : ''}`}
          onClick={() => { setCategoryFilter('all'); setReadFilter('all'); setDeliveryFilter('all'); setActionReqFilter('all'); setPage(1); }}
        >
          <div className="notif-kpi-card__top">
            <span className="notif-kpi-card__label">Total Alerts</span>
            <div className="notif-kpi-card__icon"><Bell size={16} /></div>
          </div>
          <div className="notif-kpi-card__val">{kpis.total}</div>
          <div className="notif-kpi-card__sub">All lab dispatches</div>
        </div>

        {/* 2. Unread Notifications */}
        <div
          className={`notif-kpi-card notif-kpi--cyan ${readFilter === 'unread' ? 'notif-kpi-card--active' : ''}`}
          onClick={() => { setReadFilter('unread'); setPage(1); }}
        >
          <div className="notif-kpi-card__top">
            <span className="notif-kpi-card__label">Unread</span>
            <div className="notif-kpi-card__icon"><AlertCircle size={16} /></div>
          </div>
          <div className="notif-kpi-card__val">{kpis.unread}</div>
          <div className="notif-kpi-card__sub">Pending review</div>
        </div>

        {/* 3. Read Notifications */}
        <div
          className={`notif-kpi-card notif-kpi--slate ${readFilter === 'read' ? 'notif-kpi-card--active' : ''}`}
          onClick={() => { setReadFilter('read'); setPage(1); }}
        >
          <div className="notif-kpi-card__top">
            <span className="notif-kpi-card__label">Read</span>
            <div className="notif-kpi-card__icon"><CheckCircle2 size={16} /></div>
          </div>
          <div className="notif-kpi-card__val">{kpis.read}</div>
          <div className="notif-kpi-card__sub">Reviewed alerts</div>
        </div>

        {/* 4. Pending Delivery */}
        <div
          className={`notif-kpi-card notif-kpi--amber ${deliveryFilter === 'Pending' ? 'notif-kpi-card--active' : ''}`}
          onClick={() => { setDeliveryFilter('Pending'); setPage(1); }}
        >
          <div className="notif-kpi-card__top">
            <span className="notif-kpi-card__label">Pending</span>
            <div className="notif-kpi-card__icon"><Clock size={16} /></div>
          </div>
          <div className="notif-kpi-card__val">{kpis.pendingDelivery}</div>
          <div className="notif-kpi-card__sub">Queued delivery</div>
        </div>

        {/* 5. Successfully Delivered */}
        <div
          className={`notif-kpi-card notif-kpi--green ${deliveryFilter === 'Delivered' ? 'notif-kpi-card--active' : ''}`}
          onClick={() => { setDeliveryFilter('Delivered'); setPage(1); }}
        >
          <div className="notif-kpi-card__top">
            <span className="notif-kpi-card__label">Delivered</span>
            <div className="notif-kpi-card__icon"><Send size={16} /></div>
          </div>
          <div className="notif-kpi-card__val">{kpis.delivered}</div>
          <div className="notif-kpi-card__sub">Multi-channel confirmed</div>
        </div>

        {/* 6. Failed Notifications */}
        <div
          className={`notif-kpi-card notif-kpi--red ${deliveryFilter === 'Failed' ? 'notif-kpi-card--active' : ''}`}
          onClick={() => { setDeliveryFilter('Failed'); setPage(1); }}
        >
          <div className="notif-kpi-card__top">
            <span className="notif-kpi-card__label">Failed</span>
            <div className="notif-kpi-card__icon"><AlertTriangle size={16} /></div>
          </div>
          <div className="notif-kpi-card__val">{kpis.failed}</div>
          <div className="notif-kpi-card__sub">Transmission errors</div>
        </div>

        {/* 7. Critical Alerts */}
        <div
          className={`notif-kpi-card notif-kpi--red ${priorityFilter === 'urgent' ? 'notif-kpi-card--active' : ''}`}
          onClick={() => { setPriorityFilter('urgent'); setPage(1); }}
        >
          <div className="notif-kpi-card__top">
            <span className="notif-kpi-card__label">Critical / STAT</span>
            <div className="notif-kpi-card__icon"><ShieldAlert size={16} /></div>
          </div>
          <div className="notif-kpi-card__val">{kpis.criticalAlerts}</div>
          <div className="notif-kpi-card__sub">Panic laboratory values</div>
        </div>

        {/* 8. Notifications Requiring Action */}
        <div
          className={`notif-kpi-card notif-kpi--purple ${actionReqFilter === 'true' ? 'notif-kpi-card--active' : ''}`}
          onClick={() => { setActionReqFilter('true'); setPage(1); }}
        >
          <div className="notif-kpi-card__top">
            <span className="notif-kpi-card__label">Action Due</span>
            <div className="notif-kpi-card__icon"><Activity size={16} /></div>
          </div>
          <div className="notif-kpi-card__val">{kpis.actionRequired}</div>
          <div className="notif-kpi-card__sub">Verification / recollection</div>
        </div>
      </div>

      {/* ── Collapsible Analytics Panel ── */}
      {analyticsOpen && analyticsData && (
        <div className="notif-filter-card" style={{ marginBottom: '1.25rem', padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#0f172a' }}>
              <TrendingUp size={18} color="#0891b2" />
              <span>Laboratory Notification Delivery Metrics</span>
            </div>
            <button
              type="button"
              className="notif-btn notif-btn--secondary notif-btn--icon"
              onClick={() => setAnalyticsOpen(false)}
            >
              <X size={14} />
            </button>
          </div>

          <div className="crit-analytics-grid">
            <div className="crit-stat-card">
              <div className="crit-stat-card__title">Total Lab Notifications</div>
              <div className="crit-stat-card__value">{analyticsData.total}</div>
              <div className="crit-stat-card__sub">Persisted event dispatches across all modules</div>
            </div>

            <div className="crit-stat-card">
              <div className="crit-stat-card__title">Volume by Category</div>
              <div className="crit-breakdown-list">
                {analyticsData.byCategory?.slice(0, 4).map((c) => (
                  <div key={c.name} className="crit-breakdown-item">
                    <span className="crit-breakdown-name">{c.name.replace('_', ' ')}</span>
                    <span className="crit-breakdown-count">{c.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="crit-stat-card">
              <div className="crit-stat-card__title">Delivery Channels</div>
              <div className="crit-breakdown-list">
                {analyticsData.byChannel?.map((ch) => (
                  <div key={ch.name} className="crit-breakdown-item">
                    <span className="crit-breakdown-name">{ch.name.toUpperCase()}</span>
                    <span className="crit-breakdown-count">{ch.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="crit-stat-card">
              <div className="crit-stat-card__title">Transmission Outcomes</div>
              <div className="crit-breakdown-list">
                {analyticsData.byDeliveryStatus?.map((st) => (
                  <div key={st.name} className="crit-breakdown-item">
                    <span className="crit-breakdown-name">{st.name}</span>
                    <span className="crit-breakdown-count">{st.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Search & Filter Toolbar ── */}
      <div className="notif-filter-card">
        <div className="notif-filter-row">
          <div className="notif-search-wrap">
            <Search size={16} className="notif-search-icon" />
            <input
              type="text"
              className="notif-search-input"
              placeholder="Search by Notification ID, Patient Name, MRN, Request ID, Sample ID, Test, or Recipient..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            {search && (
              <button
                type="button"
                className="notif-search-clear"
                onClick={() => { setSearch(''); setPage(1); }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <select
            className="notif-select"
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Event Categories</option>
            <option value="lab_request">Lab Requests</option>
            <option value="sample_collection">Sample Collection</option>
            <option value="sample_tracking">Sample Tracking / Logistics</option>
            <option value="test_processing">Bench Processing</option>
            <option value="result_entry">Results Entry</option>
            <option value="result_verification">Result Verification</option>
            <option value="lab_report">Lab Reports Published</option>
            <option value="critical_result">Critical Panic Values</option>
            <option value="broadcast">Operational Broadcasts</option>
          </select>

          <select
            className="notif-select"
            value={deliveryFilter}
            onChange={(e) => { setDeliveryFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Delivery Statuses</option>
            <option value="Delivered">Delivered</option>
            <option value="Sent">Sent</option>
            <option value="Pending">Pending / Queued</option>
            <option value="Failed">Failed Delivery</option>
          </select>

          <select
            className="notif-select"
            value={channelFilter}
            onChange={(e) => { setChannelFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Channels</option>
            <option value="in_app">In-App Console</option>
            <option value="email">Email</option>
            <option value="sms">SMS</option>
            <option value="push">Push Notification</option>
          </select>

          <select
            className="notif-select"
            value={priorityFilter}
            onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent / STAT</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            className="notif-select"
            value={readFilter}
            onChange={(e) => { setReadFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Read Statuses</option>
            <option value="unread">Unread Only</option>
            <option value="read">Read Only</option>
          </select>

          <input
            type="date"
            className="notif-date-input"
            value={startDate}
            onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
            title="Start Date"
          />

          <input
            type="date"
            className="notif-date-input"
            value={endDate}
            onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
            title="End Date"
          />

          {(search || categoryFilter !== 'all' || deliveryFilter !== 'all' || channelFilter !== 'all' || priorityFilter !== 'all' || readFilter !== 'all' || actionReqFilter !== 'all' || startDate || endDate) && (
            <button
              type="button"
              className="notif-btn notif-btn--secondary"
              onClick={handleResetFilters}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Notification Worklist Table Card ── */}
      <div className="notif-card">
        <div className="notif-card__header">
          <div className="notif-card__title-group">
            <Bell size={18} color="#0891b2" />
            <h2 className="notif-card__title">Laboratory Notifications Ledger</h2>
            <span className="notif-count-badge">{totalCount} dispatches</span>
          </div>

          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
            {kpis.lastUpdated ? `Last updated: ${new Date(kpis.lastUpdated).toLocaleTimeString()}` : ''}
          </div>
        </div>

        <div className="notif-table-wrap">
          {loading ? (
            <div className="lab-loading-block" style={{ padding: '3.5rem', textAlign: 'center' }}>
              <div className="lab-spinner" style={{ margin: '0 auto 1rem auto' }} />
              <span style={{ color: '#64748b' }}>Syncing notification stream...</span>
            </div>
          ) : notifications.length === 0 ? (
            <div className="lab-empty-state" style={{ padding: '3.5rem', textAlign: 'center' }}>
              <CheckCircle2 size={44} color="#16a34a" style={{ margin: '0 auto 0.75rem auto' }} />
              <p style={{ fontWeight: 700, fontSize: '1.1rem', color: '#0f172a', margin: '0 0 0.25rem 0' }}>
                No Notifications Found
              </p>
              <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>
                No laboratory alerts match your current filter criteria.
              </p>
            </div>
          ) : (
            <table className="notif-table">
              <thead>
                <tr>
                  <th>Notification ID</th>
                  <th>Title & Content</th>
                  <th>Category</th>
                  <th>Patient</th>
                  <th>Order / Specimen</th>
                  <th>Recipient</th>
                  <th>Channel & Delivery</th>
                  <th>Time</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((item) => {
                  const isUnread = !item.isRead;
                  const isUrgent = item.priority === 'urgent' || item.title?.includes('CRITICAL');

                  return (
                    <tr
                      key={item._id}
                      className={`${isUnread ? 'notif-row--unread' : ''} ${isUrgent ? 'notif-row--urgent' : ''}`}
                    >
                      {/* 1. Notification ID & Priority */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                          <span className="notif-id-chip">{item.notificationId}</span>
                          <span className={`notif-badge ${item.priority === 'urgent' ? 'notif-badge--red' : item.priority === 'high' ? 'notif-badge--amber' : 'notif-badge--slate'}`}>
                            {item.priority || 'medium'}
                          </span>
                        </div>
                      </td>

                      {/* 2. Title & Message */}
                      <td style={{ maxWidth: '300px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center' }}>
                            <span style={{ fontWeight: 700, color: '#0f172a' }}>{item.title}</span>
                            {isUnread && <span className="notif-unread-dot" title="Unread" />}
                          </div>
                          <p style={{ margin: 0, fontSize: '0.78rem', color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.message}
                          </p>
                        </div>
                      </td>

                      {/* 3. Category */}
                      <td>
                        <span className="notif-badge notif-badge--cyan">
                          {item.category?.replace('_', ' ') || item.type || 'lab'}
                        </span>
                      </td>

                      {/* 4. Patient */}
                      <td>
                        {item.patientName || item.patient ? (
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: 700, color: '#0f172a' }}>
                              {item.patientName || `${item.patient?.firstName || ''} ${item.patient?.lastName || ''}`}
                            </span>
                            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                              {item.patientMrn || item.patient?.patientId || 'No MRN'}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>N/A</span>
                        )}
                      </td>

                      {/* 5. Order / Specimen */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.78rem' }}>
                            {item.metadata?.requestId || item.labReport?.requestId || 'N/A'}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                            {item.metadata?.testName || item.labReport?.testName || item.metadata?.sampleId || ''}
                          </span>
                        </div>
                      </td>

                      {/* 6. Recipient */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 700, color: '#0f172a' }}>
                            {item.recipientName || (item.recipient ? `${item.recipient.firstName || ''} ${item.recipient.lastName || ''}` : 'Clinical Staff')}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                            {item.recipientRole || item.recipient?.roleName || 'Staff'}
                          </span>
                        </div>
                      </td>

                      {/* 7. Channel & Delivery */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                          <span style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 600, textTransform: 'uppercase' }}>
                            {item.channel || 'in_app'}
                          </span>
                          <span className={`notif-badge ${item.deliveryStatus === 'Delivered' ? 'notif-badge--green' : item.deliveryStatus === 'Failed' ? 'notif-badge--red' : 'notif-badge--amber'}`}>
                            {item.deliveryStatus || 'Delivered'}
                          </span>
                        </div>
                      </td>

                      {/* 8. Timestamp */}
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.75rem', color: '#64748b' }}>
                        {formatDateTime(item.createdAt)}
                      </td>

                      {/* 9. Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="notif-btn notif-btn--secondary notif-btn--icon"
                            title="Inspect Notification Details"
                            onClick={() => openDrawer(item)}
                          >
                            <Eye size={14} />
                          </button>

                          {isUnread && (
                            <button
                              type="button"
                              className="notif-btn notif-btn--secondary"
                              style={{ padding: '0.35rem 0.65rem', fontSize: '0.72rem' }}
                              onClick={() => handleMarkOneRead(item._id)}
                            >
                              Mark Read
                            </button>
                          )}

                          {item.deliveryStatus === 'Failed' && (
                            <button
                              type="button"
                              className="notif-btn notif-btn--primary"
                              style={{ padding: '0.35rem 0.65rem', fontSize: '0.72rem' }}
                              title="Retry Transmission"
                              disabled={actionLoading}
                              onClick={() => handleRetryDelivery(item._id)}
                            >
                              Retry
                            </button>
                          )}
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
              Page {page} of {totalPages} ({totalCount} total dispatches)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="notif-btn notif-btn--secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <button
                type="button"
                className="notif-btn notif-btn--secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Slide-Over Notification Detail Drawer ── */}
      {drawerOpen && selectedNotif && (
        <div className="notif-drawer-overlay" onClick={() => setDrawerOpen(false)}>
          <div className="notif-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="notif-drawer__header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <span className="notif-id-chip">{selectedNotif.notificationId}</span>
                  <span className={`notif-badge ${selectedNotif.priority === 'urgent' ? 'notif-badge--red' : 'notif-badge--cyan'}`}>
                    {selectedNotif.priority || 'medium'}
                  </span>
                  <span className={`notif-badge ${selectedNotif.deliveryStatus === 'Delivered' ? 'notif-badge--green' : 'notif-badge--amber'}`}>
                    {selectedNotif.deliveryStatus}
                  </span>
                </div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                  {drawerDetail?.title || selectedNotif.title}
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Created {formatDateTime(drawerDetail?.createdAt || selectedNotif.createdAt)}
                </span>
              </div>
              <button
                type="button"
                className="notif-modal__close"
                onClick={() => setDrawerOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="notif-drawer__body">
              {drawerLoading ? (
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                  <div className="lab-spinner" style={{ margin: '0 auto 1rem auto' }} />
                  <span>Loading full notification context...</span>
                </div>
              ) : (
                <>
                  {/* Message Box */}
                  <div className="notif-box">
                    <div className="notif-box__title">
                      <FileText size={14} color="#0891b2" />
                      <span>Notification Message</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: '#0f172a', lineHeight: 1.5 }}>
                      {drawerDetail?.message}
                    </p>
                  </div>

                  {/* Patient & Order Context */}
                  <div className="notif-box">
                    <div className="notif-box__title">
                      <User size={14} color="#0891b2" />
                      <span>Associated Patient & Diagnostic Order</span>
                    </div>
                    <div className="notif-grid-2">
                      <div className="notif-info-field">
                        <span className="notif-info-label">Patient Name</span>
                        <span className="notif-info-val">
                          {drawerDetail?.patientName || (drawerDetail?.patient ? `${drawerDetail.patient.firstName} ${drawerDetail.patient.lastName}` : 'N/A')}
                        </span>
                      </div>
                      <div className="notif-info-field">
                        <span className="notif-info-label">MRN / Patient ID</span>
                        <span className="notif-info-val">
                          {drawerDetail?.patientMrn || drawerDetail?.patient?.patientId || 'N/A'}
                        </span>
                      </div>
                      <div className="notif-info-field">
                        <span className="notif-info-label">Request ID</span>
                        <span className="notif-info-val">
                          {drawerDetail?.metadata?.requestId || drawerDetail?.labReport?.requestId || 'N/A'}
                        </span>
                      </div>
                      <div className="notif-info-field">
                        <span className="notif-info-label">Investigation</span>
                        <span className="notif-info-val">
                          {drawerDetail?.metadata?.testName || drawerDetail?.labReport?.testName || 'N/A'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Recipient & Channel Info */}
                  <div className="notif-box">
                    <div className="notif-box__title">
                      <Mail size={14} color="#0891b2" />
                      <span>Recipient & Delivery Channel</span>
                    </div>
                    <div className="notif-grid-2">
                      <div className="notif-info-field">
                        <span className="notif-info-label">Target Recipient</span>
                        <span className="notif-info-val">
                          {drawerDetail?.recipientName || (drawerDetail?.recipient ? `${drawerDetail.recipient.firstName} ${drawerDetail.recipient.lastName}` : 'Staff')}
                        </span>
                      </div>
                      <div className="notif-info-field">
                        <span className="notif-info-label">Recipient Role</span>
                        <span className="notif-info-val">
                          {drawerDetail?.recipientRole || drawerDetail?.recipient?.roleName || 'Staff'}
                        </span>
                      </div>
                      <div className="notif-info-field">
                        <span className="notif-info-label">Primary Channel</span>
                        <span className="notif-info-val" style={{ textTransform: 'uppercase' }}>
                          {drawerDetail?.channel || 'in_app'}
                        </span>
                      </div>
                      <div className="notif-info-field">
                        <span className="notif-info-label">Read State</span>
                        <span className="notif-info-val">
                          {drawerDetail?.isRead ? `Read at ${formatDateTime(drawerDetail.readAt)}` : 'Unread'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Delivery Attempts Audit Log */}
                  <div className="notif-box">
                    <div className="notif-box__title">
                      <Clock size={14} color="#0891b2" />
                      <span>Delivery Attempt Audit Log</span>
                    </div>

                    {(!drawerDetail?.deliveryAttempts || drawerDetail.deliveryAttempts.length === 0) ? (
                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>No separate delivery logs recorded.</span>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.25rem' }}>
                        {drawerDetail.deliveryAttempts.map((att, idx) => (
                          <div
                            key={idx}
                            style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '0.65rem', fontSize: '0.78rem' }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                              <span style={{ fontWeight: 700, textTransform: 'uppercase', color: '#0f172a' }}>
                                Attempt #{idx + 1} ({att.channel})
                              </span>
                              <span className={`notif-badge ${att.status === 'Delivered' ? 'notif-badge--green' : 'notif-badge--red'}`}>
                                {att.status}
                              </span>
                            </div>
                            <div style={{ color: '#475569' }}>{att.providerResponse || 'Dispatch processed'}</div>
                            {att.error && <div style={{ color: '#dc2626', marginTop: '0.2rem' }}>Error: {att.error}</div>}
                            <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                              {formatDateTime(att.attemptedAt)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Actions in Drawer */}
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                    {!drawerDetail?.isRead && (
                      <button
                        type="button"
                        className="notif-btn notif-btn--primary"
                        onClick={() => {
                          handleMarkOneRead(drawerDetail._id);
                          setDrawerDetail({ ...drawerDetail, isRead: true });
                        }}
                      >
                        <CheckCheck size={14} /> Mark as Read
                      </button>
                    )}

                    {drawerDetail?.deliveryStatus === 'Failed' && (
                      <button
                        type="button"
                        className="notif-btn notif-btn--primary"
                        disabled={actionLoading}
                        onClick={() => handleRetryDelivery(drawerDetail._id)}
                      >
                        <RotateCcw size={14} /> Retry Delivery
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal 1: Operational Broadcast Announcement ── */}
      {broadcastModalOpen && (
        <div className="notif-modal-overlay" onClick={() => setBroadcastModalOpen(false)}>
          <div className="notif-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleBroadcastSubmit}>
              <div className="notif-modal__header">
                <h3 className="notif-modal__title">
                  <Radio size={18} color="#0891b2" />
                  <span>Broadcast Laboratory Announcement</span>
                </h3>
                <button
                  type="button"
                  className="notif-modal__close"
                  onClick={() => setBroadcastModalOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="notif-modal__body">
                <div className="notif-form-group">
                  <label className="notif-form-label">Announcement Headline *</label>
                  <input
                    type="text"
                    className="notif-form-input"
                    value={broadcastForm.title}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                    placeholder="e.g. Scheduled Hematology Analyzer Calibration"
                    required
                  />
                </div>

                <div className="notif-grid-2">
                  <div className="notif-form-group">
                    <label className="notif-form-label">Target Audience *</label>
                    <select
                      className="notif-form-select"
                      value={broadcastForm.targetRole}
                      onChange={(e) => setBroadcastForm({ ...broadcastForm, targetRole: e.target.value })}
                    >
                      <option value="all">All Clinical Staff Accounts</option>
                      <option value="doctor">Doctors / Attending Clinicians</option>
                      <option value="lab_technician">Laboratory Technicians</option>
                      <option value="nurse">Nursing Staff</option>
                      <option value="hospital_admin">Hospital Administrators</option>
                    </select>
                  </div>

                  <div className="notif-form-group">
                    <label className="notif-form-label">Priority</label>
                    <select
                      className="notif-form-select"
                      value={broadcastForm.priority}
                      onChange={(e) => setBroadcastForm({ ...broadcastForm, priority: e.target.value })}
                    >
                      <option value="medium">Medium Priority</option>
                      <option value="high">High Priority</option>
                      <option value="urgent">Urgent Operational Notice</option>
                    </select>
                  </div>
                </div>

                <div className="notif-form-group">
                  <label className="notif-form-label">Broadcast Message Details *</label>
                  <textarea
                    className="notif-form-textarea"
                    rows={4}
                    value={broadcastForm.message}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                    placeholder="Enter operational details, estimated turnaround delays, or maintenance windows..."
                    required
                  />
                </div>
              </div>

              <div className="notif-modal__footer">
                <button
                  type="button"
                  className="notif-btn notif-btn--secondary"
                  onClick={() => setBroadcastModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="notif-btn notif-btn--primary"
                  disabled={actionLoading}
                >
                  <Send size={14} /> Send Broadcast
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal 2: Notification Templates Library ── */}
      {templatesModalOpen && (
        <div className="notif-modal-overlay" onClick={() => setTemplatesModalOpen(false)}>
          <div className="notif-modal" style={{ maxWidth: '850px' }} onClick={(e) => e.stopPropagation()}>
            <div className="notif-modal__header">
              <h3 className="notif-modal__title">
                <FileSpreadsheet size={18} color="#0891b2" />
                <span>Laboratory Notification Templates Library</span>
              </h3>
              <button
                type="button"
                className="notif-modal__close"
                onClick={() => setTemplatesModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="notif-modal__body" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '1rem', padding: '1rem' }}>
              {/* Left Column: Template List */}
              <div style={{ borderRight: '1px solid #e2e8f0', paddingRight: '0.75rem', maxHeight: '450px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {templates.map((tpl) => (
                  <button
                    key={tpl.code}
                    type="button"
                    style={{
                      textAlign: 'left',
                      padding: '0.55rem 0.65rem',
                      borderRadius: '6px',
                      border: '1px solid',
                      borderColor: selectedTemplate?.code === tpl.code ? '#0891b2' : '#e2e8f0',
                      background: selectedTemplate?.code === tpl.code ? '#f0fdfa' : '#ffffff',
                      cursor: 'pointer',
                    }}
                    onClick={() => setSelectedTemplate(tpl)}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.8rem', color: '#0f172a' }}>{tpl.name}</div>
                    <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{tpl.code}</div>
                  </button>
                ))}
              </div>

              {/* Right Column: Template Preview */}
              <div>
                {selectedTemplate ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div>
                      <span className="notif-badge notif-badge--cyan" style={{ marginBottom: '0.35rem' }}>
                        {selectedTemplate.eventType}
                      </span>
                      <h4 style={{ margin: '0.25rem 0', fontWeight: 800, color: '#0f172a' }}>
                        {selectedTemplate.name}
                      </h4>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Default Channel: {selectedTemplate.channel?.toUpperCase()} • Priority: {selectedTemplate.priority}
                      </span>
                    </div>

                    <div className="notif-box">
                      <div className="notif-box__title">Subject Template</div>
                      <div style={{ fontSize: '0.82rem', fontFamily: 'monospace', color: '#0f172a' }}>
                        {selectedTemplate.subject}
                      </div>
                    </div>

                    <div className="notif-box">
                      <div className="notif-box__title">Message Body Template</div>
                      <div style={{ fontSize: '0.82rem', color: '#0f172a', lineHeight: 1.5 }}>
                        {selectedTemplate.body}
                      </div>
                    </div>

                    <div className="notif-box">
                      <div className="notif-box__title">Supported Safe Variables</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        {selectedTemplate.supportedVariables?.map((v) => (
                          <span
                            key={v}
                            style={{
                              background: '#e2e8f0',
                              color: '#0f172a',
                              padding: '0.15rem 0.45rem',
                              borderRadius: '4px',
                              fontSize: '0.72rem',
                              fontFamily: 'monospace',
                            }}
                          >
                            {`{{${v}}}`}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                    Select a template to view details and supported variable placeholders.
                  </div>
                )}
              </div>
            </div>

            <div className="notif-modal__footer">
              <button
                type="button"
                className="notif-btn notif-btn--primary"
                onClick={() => setTemplatesModalOpen(false)}
              >
                Close Library
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
