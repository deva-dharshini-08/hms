/**
 * SettingsPage.jsx
 * 
 * Enterprise-grade Full-Width Settings Page for all Hospital Management System (HMS) roles:
 * 1. Full-Width Layout: Spans 100% of available viewport width between sidebar and right edge.
 * 2. Full-Width Account Overview Hero: Displays real authenticated profile, avatar/initials, role, department, branch, status.
 * 3. Regional Preferences: Live real-time previews for Date (DD/MM/YYYY) and Time (12h/24h) formats.
 * 4. Appearance Standard: Standardized Clinical Light Mode (#0891b2) active standard display.
 * 5. Clinical Notifications: User-level toggles for In-app, Email, Appointments, and Operational alerts.
 * 6. Account Security & Password: Real password change with bcrypt verification, active sessions, and session revocation.
 * 7. Responsive 2-Column Grid: Balanced desktop layout with natural scrolling and sticky save action bar.
 */

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/useAuth';
import { settingsService } from '../../services/settings.service';
import './SettingsPage.css';

import {
  Settings,
  User,
  Mail,
  Shield,
  Building,
  MapPin,
  Calendar,
  Clock,
  Sun,
  BellRing,
  Lock,
  Key,
  Laptop,
  CheckCircle2,
  AlertCircle,
  Save,
  RotateCcw,
  Loader2,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
  Activity,
} from 'lucide-react';

const SUPPORTED_DATE_FORMATS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (Standard UK/EU/India — e.g. 28/11/2026)' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (US Format — e.g. 11/28/2026)' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (ISO Format — e.g. 2026-11-28)' },
];

const SUPPORTED_TIME_FORMATS = [
  { value: '12h', label: '12-Hour Clock (Standard 12h with AM/PM — e.g. 02:45 PM)' },
  { value: '24h', label: '24-Hour Military Clock (Clinical 24h — e.g. 14:45)' },
];

function getSampleDatePreview(format) {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();

  if (format === 'MM/DD/YYYY') return `${month}/${day}/${year}`;
  if (format === 'YYYY-MM-DD') return `${year}-${month}-${day}`;
  return `${day}/${month}/${year}`;
}

function getSampleTimePreview(format) {
  const d = new Date();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');

  if (format === '24h') {
    return `${String(hours).padStart(2, '0')}:${mins}`;
  }
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
}

function getUserInitials(name) {
  if (!name) return 'HP';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDisplayDate(dateValue, dateFormat, timeFormat) {
  if (!dateValue) return 'Not available';
  try {
    const d = new Date(dateValue);
    if (isNaN(d.getTime())) return 'Not available';

    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();

    let datePart = `${day}/${month}/${year}`;
    if (dateFormat === 'MM/DD/YYYY') datePart = `${month}/${day}/${year}`;
    if (dateFormat === 'YYYY-MM-DD') datePart = `${year}-${month}-${day}`;

    let hours = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, '0');
    let timePart = '';
    if (timeFormat === '24h') {
      timePart = `${String(hours).padStart(2, '0')}:${mins}`;
    } else {
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      timePart = `${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
    }

    return `${datePart} at ${timePart}`;
  } catch {
    return 'Not available';
  }
}

export default function SettingsPage() {
  const { user } = useAuth();

  // Initial committed server state for preferences
  const [initialPrefs, setInitialPrefs] = useState({
    theme: 'light',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12h',
    notifications: {
      inApp: true,
      email: true,
      appointments: true,
      operational: true,
    },
  });

  // Current active form state for preferences
  const [dateFormat, setDateFormat] = useState('DD/MM/YYYY');
  const [timeFormat, setTimeFormat] = useState('12h');
  const [notifications, setNotifications] = useState({
    inApp: true,
    email: true,
    appointments: true,
    operational: true,
  });

  // Security & Active sessions overview
  const [securityData, setSecurityData] = useState({
    activeSessionsCount: 1,
    lastLogin: null,
    createdAt: null,
    department: '',
  });

  // Password change form state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // General loading & feedback states
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch initial preferences & security overview
  useEffect(() => {
    let isMounted = true;

    Promise.allSettled([
      settingsService.getPreferences(),
      settingsService.getSecurityInfo(),
    ]).then(([prefRes, secRes]) => {
      if (!isMounted) return;

      // Handle preferences
      if (prefRes.status === 'fulfilled') {
        const loaded = prefRes.value?.data?.preferences || prefRes.value?.data?.data?.preferences || {};
        const backendDateFormat = loaded.dateFormat || 'DD/MM/YYYY';
        const backendTimeFormat = loaded.timeFormat || '12h';
        const backendNotifs = {
          inApp: loaded.notifications?.inApp ?? true,
          email: loaded.notifications?.email ?? true,
          appointments: loaded.notifications?.appointments ?? true,
          operational: loaded.notifications?.operational ?? true,
        };

        const prefs = {
          theme: 'light',
          dateFormat: backendDateFormat,
          timeFormat: backendTimeFormat,
          notifications: backendNotifs,
        };

        setInitialPrefs(prefs);
        setDateFormat(backendDateFormat);
        setTimeFormat(backendTimeFormat);
        setNotifications(backendNotifs);
      }

      // Handle security data
      if (secRes.status === 'fulfilled') {
        const sec = secRes.value?.data?.data || secRes.value?.data || {};
        setSecurityData({
          activeSessionsCount: sec.activeSessionsCount || 1,
          lastLogin: sec.lastLogin || user?.lastLogin,
          createdAt: sec.createdAt || user?.createdAt,
          department: sec.department || user?.department || '',
        });
      } else {
        setSecurityData({
          activeSessionsCount: 1,
          lastLogin: user?.lastLogin,
          createdAt: user?.createdAt,
          department: user?.department || '',
        });
      }

      setLoading(false);
    });

    return () => {
      isMounted = false;
    };
  }, [user]);

  // Determine if form has unsaved modifications
  const hasChanges = useMemo(() => {
    return (
      dateFormat !== initialPrefs.dateFormat ||
      timeFormat !== initialPrefs.timeFormat ||
      notifications.inApp !== initialPrefs.notifications?.inApp ||
      notifications.email !== initialPrefs.notifications?.email ||
      notifications.appointments !== initialPrefs.notifications?.appointments ||
      notifications.operational !== initialPrefs.notifications?.operational
    );
  }, [dateFormat, timeFormat, notifications, initialPrefs]);

  // Handle Cancel / Reset to last committed server state
  const handleReset = () => {
    setDateFormat(initialPrefs.dateFormat);
    setTimeFormat(initialPrefs.timeFormat);
    setNotifications({
      inApp: initialPrefs.notifications?.inApp ?? true,
      email: initialPrefs.notifications?.email ?? true,
      appointments: initialPrefs.notifications?.appointments ?? true,
      operational: initialPrefs.notifications?.operational ?? true,
    });
    setSuccessMsg('');
    setErrorMsg('');
  };

  // Handle Save Preferences
  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!hasChanges || saving) return;

    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const payload = {
        theme: 'light',
        dateFormat,
        timeFormat,
        notifications,
      };

      const res = await settingsService.updatePreferences(payload);
      const updated = res.data?.preferences || res.data?.data?.preferences || payload;

      const committed = {
        theme: 'light',
        dateFormat: updated.dateFormat || dateFormat,
        timeFormat: updated.timeFormat || timeFormat,
        notifications: {
          inApp: updated.notifications?.inApp ?? notifications.inApp,
          email: updated.notifications?.email ?? notifications.email,
          appointments: updated.notifications?.appointments ?? notifications.appointments,
          operational: updated.notifications?.operational ?? notifications.operational,
        },
      };

      setInitialPrefs(committed);
      setSuccessMsg('Application preferences have been saved and applied successfully.');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      console.error('Failed to save preferences:', err);
      setErrorMsg(err.response?.data?.message || 'Failed to save preferences. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Handle Change Password
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!passwordForm.currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (!passwordForm.newPassword) {
      setPasswordError('Please enter a new password.');
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (passwordForm.currentPassword === passwordForm.newPassword) {
      setPasswordError('New password cannot be identical to your current password.');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await settingsService.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordSuccess(res.data?.message || 'Password changed successfully. Your account is secured.');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => setPasswordSuccess(''), 5000);
    } catch (err) {
      setPasswordError(err.response?.data?.message || 'Failed to change password. Please check your current password.');
    } finally {
      setChangingPassword(false);
    }
  };

  // Handle Revoke Other Active Sessions
  const handleRevokeOtherSessions = async () => {
    setRevokingSessions(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await settingsService.revokeOtherSessions();
      setSecurityData((prev) => ({
        ...prev,
        activeSessionsCount: 1,
      }));
      setSuccessMsg(res.data?.message || 'All other active device sessions have been safely terminated.');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to terminate other sessions.');
    } finally {
      setRevokingSessions(false);
    }
  };

  // Resolved user identity details
  const userName = user?.fullName || `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Healthcare Professional';
  const userRole = (user?.roleName || user?.roleDetails?.displayName || user?.role || 'Staff').toUpperCase();
  const userDept = securityData.department || user?.department || 'Clinical & Administrative Operations';
  const userBranch = user?.hospitalBranch || user?.branchCode || 'Main Hospital Campus';
  const userEmail = user?.email || 'user@hms.hospital';

  if (loading) {
    return (
      <div className="hms-settings-wrapper" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '380px', gap: '1rem' }}>
        <Loader2 className="hms-spinner" size={32} color="#0891b2" />
        <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 500 }}>Loading account preferences...</span>
      </div>
    );
  }

  return (
    <div className="hms-settings-wrapper">
      {/* ─── ENTERPRISE PAGE HEADER (FULL WIDTH) ──────────────────────────── */}
      <div className="hms-settings-header">
        <div className="hms-settings-header__main">
          <div className="hms-settings-icon-badge">
            <Settings size={28} />
          </div>
          <div>
            <h1 className="hms-settings-title">Settings & Preferences</h1>
            <p className="hms-settings-subtitle">
              Manage your personal account profile, regional display formats, clinical notifications, and security credentials.
            </p>
          </div>
        </div>

        <div className="hms-settings-header__badge">
          <span className="hms-settings-pulse-dot" />
          <span>Active Authenticated Session</span>
        </div>
      </div>

      {/* ─── TOP FEEDBACK NOTIFICATIONS ───────────────────────────────────── */}
      {successMsg && (
        <div className="hms-settings-alert hms-settings-alert--success" role="alert">
          <CheckCircle2 size={20} />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="hms-settings-alert hms-settings-alert--error" role="alert">
          <AlertCircle size={20} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ─── 1. FULL-WIDTH ACCOUNT OVERVIEW HERO BANNER ───────────────────── */}
      <div className="hms-account-hero-card">
        <div className="hms-account-hero__left">
          <div className="hms-account-avatar">
            {user?.profileImage ? (
              <img src={user.profileImage} alt={userName} />
            ) : (
              <span>{getUserInitials(userName)}</span>
            )}
          </div>
          <div className="hms-account-hero__info">
            <div className="hms-account-hero__title-row">
              <h2 className="hms-account-name">{userName}</h2>
              <span className="hms-account-role-badge">
                <Shield size={13} />
                <span>{userRole}</span>
              </span>
              <span className="hms-account-status-badge">
                <CheckCircle2 size={13} /> Verified Active
              </span>
            </div>
            <div className="hms-account-email">{userEmail}</div>
          </div>
        </div>

        <div className="hms-account-hero__right">
          <div className="hms-hero-meta-chip">
            <Building size={16} className="hms-hero-meta-icon" />
            <div>
              <span className="hms-hero-meta-label">Department</span>
              <strong className="hms-hero-meta-val">{userDept}</strong>
            </div>
          </div>

          <div className="hms-hero-meta-chip">
            <MapPin size={16} className="hms-hero-meta-icon" />
            <div>
              <span className="hms-hero-meta-label">Branch Campus</span>
              <strong className="hms-hero-meta-val">{userBranch}</strong>
            </div>
          </div>

          <div className="hms-hero-meta-chip">
            <Clock size={16} className="hms-hero-meta-icon" />
            <div>
              <span className="hms-hero-meta-label">Last Session Login</span>
              <strong className="hms-hero-meta-val">
                {formatDisplayDate(securityData.lastLogin, dateFormat, timeFormat)}
              </strong>
            </div>
          </div>

          <div className="hms-hero-meta-chip">
            <Laptop size={16} className="hms-hero-meta-icon" />
            <div>
              <span className="hms-hero-meta-label">Active Terminals</span>
              <strong className="hms-hero-meta-val">
                {securityData.activeSessionsCount} Active Session{securityData.activeSessionsCount > 1 ? 's' : ''}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* ─── 2. FULL-WIDTH RESPONSIVE TWO-COLUMN GRID ──────────────────────── */}
      <div className="hms-settings-grid-2col">

        {/* ── LEFT COLUMN ─────────────────────────────────────────────────── */}
        <div className="hms-settings-col">

          {/* Regional Display Preferences */}
          <div className="hms-settings-card">
            <div className="hms-settings-card__header">
              <span className="hms-settings-section-badge">Regional & Display</span>
              <h2 className="hms-settings-card__title">
                <Calendar size={18} style={{ color: '#0891b2' }} />
                <span>Date & Time Formatting</span>
              </h2>
              <p className="hms-settings-card__desc">
                Select your preferred formatting for patient charts, surgical schedules, timestamps, and reports.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Date Format Select */}
              <div className="hms-form-group">
                <label htmlFor="hms-date-format-select" className="hms-form-label">
                  <Calendar size={15} />
                  <span>Date Display Format</span>
                </label>
                <select
                  id="hms-date-format-select"
                  className="hms-form-select"
                  value={dateFormat}
                  onChange={(e) => setDateFormat(e.target.value)}
                >
                  {SUPPORTED_DATE_FORMATS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <div className="hms-preview-box">
                  <span>Live Date Preview:</span>
                  <strong>{getSampleDatePreview(dateFormat)}</strong>
                </div>
              </div>

              {/* Time Format Select */}
              <div className="hms-form-group">
                <label htmlFor="hms-time-format-select" className="hms-form-label">
                  <Clock size={15} />
                  <span>Time Display Format</span>
                </label>
                <select
                  id="hms-time-format-select"
                  className="hms-form-select"
                  value={timeFormat}
                  onChange={(e) => setTimeFormat(e.target.value)}
                >
                  {SUPPORTED_TIME_FORMATS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <div className="hms-preview-box">
                  <span>Live Time Preview:</span>
                  <strong>{getSampleTimePreview(timeFormat)}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Appearance: Standard Light Mode Card */}
          <div className="hms-settings-card">
            <div className="hms-settings-card__header">
              <span className="hms-settings-section-badge">Interface Theme</span>
              <h3 className="hms-settings-card__title">
                <Sun size={18} style={{ color: '#0891b2' }} />
                <span>Appearance Standard</span>
              </h3>
              <p className="hms-settings-card__desc">
                High-contrast day mode standardized across all HMS dashboards, wards, and operation theatres.
              </p>
            </div>

            <div className="hms-theme-box">
              <div className="hms-theme-box__header">
                <div className="hms-theme-box__title">
                  <Sun size={16} style={{ color: '#0891b2' }} />
                  <span>Clinical Light Mode</span>
                </div>
                <span className="hms-theme-box__badge">Active Standard</span>
              </div>

              {/* Miniature UI Mockup */}
              <div className="hms-theme-mockup">
                <div className="hms-theme-mockup__sidebar">
                  <div className="hms-theme-mockup__dot" />
                  <div className="hms-theme-mockup__line" style={{ width: '80%' }} />
                  <div className="hms-theme-mockup__line" style={{ width: '60%' }} />
                  <div className="hms-theme-mockup__line" style={{ width: '70%' }} />
                </div>
                <div className="hms-theme-mockup__body">
                  <div className="hms-theme-mockup__bar">
                    <div style={{ width: '22px', height: '3px', background: '#0891b2', borderRadius: '1px' }} />
                  </div>
                  <div className="hms-theme-mockup__card">
                    <div style={{ width: '50%', height: '4px', background: '#0891b2', borderRadius: '1px', marginBottom: '3px' }} />
                    <div style={{ width: '85%', height: '3px', background: '#e2e8f0', borderRadius: '1px' }} />
                  </div>
                </div>
              </div>

              <p className="hms-theme-box__desc">
                Standardized on high-contrast white surfaces and medical teal (#0891b2) accents for clinical safety and legibility.
              </p>
            </div>
          </div>

          {/* Active Sessions & Terminal Security */}
          <div className="hms-settings-card">
            <div className="hms-settings-card__header">
              <span className="hms-settings-section-badge">Access & Devices</span>
              <h3 className="hms-settings-card__title">
                <Laptop size={18} style={{ color: '#0891b2' }} />
                <span>Active Terminal Sessions</span>
              </h3>
              <p className="hms-settings-card__desc">
                Manage authenticated device sessions across hospital workstations and terminals.
              </p>
            </div>

            <div className="hms-security-meta-grid" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
              <div className="hms-sec-info-box">
                <div className="hms-sec-info-icon">
                  <Laptop size={20} />
                </div>
                <div className="hms-sec-info-text">
                  <strong>{securityData.activeSessionsCount} Active Session{securityData.activeSessionsCount > 1 ? 's' : ''}</strong>
                  <span>Current browser & authenticated terminals</span>
                </div>
              </div>

              <div className="hms-sec-info-box" style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <div className="hms-sec-info-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
                    <LogOut size={18} />
                  </div>
                  <div className="hms-sec-info-text">
                    <strong>Session Security</strong>
                    <span>Sign out other devices</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRevokeOtherSessions}
                  disabled={revokingSessions}
                  className="hms-btn hms-btn--danger-outline"
                  style={{ padding: '0.45rem 0.85rem', fontSize: '0.78rem' }}
                  title="Sign out of all other terminals while preserving this session"
                >
                  {revokingSessions ? (
                    <Loader2 size={14} className="hms-spinner" />
                  ) : (
                    <span>Sign Out Others</span>
                  )}
                </button>
              </div>
            </div>

            <div style={{ marginTop: '1.25rem', padding: '0.85rem 1rem', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <ShieldCheck size={18} style={{ color: '#0891b2', flexShrink: 0 }} />
              <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                Role-Based Access Control (RBAC) and clinical audit logging are enforced on this account.
              </span>
            </div>
          </div>

        </div>

        {/* ── RIGHT COLUMN ────────────────────────────────────────────────── */}
        <div className="hms-settings-col">

          {/* Clinical & Operational Notification Preferences */}
          <div className="hms-settings-card">
            <div className="hms-settings-card__header">
              <span className="hms-settings-section-badge">Communications</span>
              <h2 className="hms-settings-card__title">
                <BellRing size={18} style={{ color: '#0891b2' }} />
                <span>Notification Preferences</span>
              </h2>
              <p className="hms-settings-card__desc">
                Configure delivery channels and alerts according to your clinical responsibility and shift workflow.
              </p>
            </div>

            <div className="hms-notification-list">
              {/* In-App Notifications */}
              <div className="hms-notif-row">
                <div className="hms-notif-info">
                  <div className="hms-notif-icon">
                    <Laptop size={18} />
                  </div>
                  <div className="hms-notif-text">
                    <div className="hms-notif-title">
                      <span>In-App Portal Notifications</span>
                      <span className="hms-notif-channel-tag">In-App</span>
                    </div>
                    <p className="hms-notif-desc">
                      Display interactive badges, modal alerts, and topbar notifications in your active session.
                    </p>
                  </div>
                </div>
                <label className="hms-switch">
                  <input
                    type="checkbox"
                    checked={notifications.inApp}
                    onChange={(e) =>
                      setNotifications((prev) => ({ ...prev, inApp: e.target.checked }))
                    }
                    aria-label="Toggle In-App Notifications"
                  />
                  <span className="hms-slider" />
                </label>
              </div>

              {/* Email Notifications */}
              <div className="hms-notif-row">
                <div className="hms-notif-info">
                  <div className="hms-notif-icon">
                    <Mail size={18} />
                  </div>
                  <div className="hms-notif-text">
                    <div className="hms-notif-title">
                      <span>Email Delivery Channel</span>
                      <span className="hms-notif-channel-tag">Email</span>
                    </div>
                    <p className="hms-notif-desc">
                      Deliver official shift schedules, monthly summaries, and security alerts to {userEmail}.
                    </p>
                  </div>
                </div>
                <label className="hms-switch">
                  <input
                    type="checkbox"
                    checked={notifications.email}
                    onChange={(e) =>
                      setNotifications((prev) => ({ ...prev, email: e.target.checked }))
                    }
                    aria-label="Toggle Email Notifications"
                  />
                  <span className="hms-slider" />
                </label>
              </div>

              {/* Appointment & Schedule Updates */}
              <div className="hms-notif-row">
                <div className="hms-notif-info">
                  <div className="hms-notif-icon">
                    <Calendar size={18} />
                  </div>
                  <div className="hms-notif-text">
                    <div className="hms-notif-title">
                      <span>Appointment & Schedule Updates</span>
                      <span className="hms-notif-channel-tag">Schedules</span>
                    </div>
                    <p className="hms-notif-desc">
                      Receive instant notices for consultation bookings, surgery queue adjustments, and cancellations.
                    </p>
                  </div>
                </div>
                <label className="hms-switch">
                  <input
                    type="checkbox"
                    checked={notifications.appointments}
                    onChange={(e) =>
                      setNotifications((prev) => ({ ...prev, appointments: e.target.checked }))
                    }
                    aria-label="Toggle Appointment Notifications"
                  />
                  <span className="hms-slider" />
                </label>
              </div>

              {/* Operational & Critical Alerts */}
              <div className="hms-notif-row">
                <div className="hms-notif-info">
                  <div className="hms-notif-icon">
                    <AlertCircle size={18} />
                  </div>
                  <div className="hms-notif-text">
                    <div className="hms-notif-title">
                      <span>Important Operational & Safety Alerts</span>
                      <span className="hms-notif-channel-tag">Priority</span>
                    </div>
                    <p className="hms-notif-desc">
                      High-priority broadcasts including code emergencies, critical lab values, and OT status updates.
                    </p>
                  </div>
                </div>
                <label className="hms-switch">
                  <input
                    type="checkbox"
                    checked={notifications.operational}
                    onChange={(e) =>
                      setNotifications((prev) => ({ ...prev, operational: e.target.checked }))
                    }
                    aria-label="Toggle Operational Notifications"
                  />
                  <span className="hms-slider" />
                </label>
              </div>
            </div>
          </div>

          {/* Account Security & Password Management */}
          <div className="hms-settings-card">
            <div className="hms-settings-card__header">
              <span className="hms-settings-section-badge">Authentication & Credentials</span>
              <h2 className="hms-settings-card__title">
                <Lock size={18} style={{ color: '#0891b2' }} />
                <span>Security & Password</span>
              </h2>
              <p className="hms-settings-card__desc">
                Update your login password and manage active browser sessions across hospital terminals.
              </p>
            </div>

            {passwordSuccess && (
              <div className="hms-settings-alert hms-settings-alert--success" style={{ marginBottom: '1.25rem' }}>
                <CheckCircle2 size={18} />
                <span>{passwordSuccess}</span>
              </div>
            )}

            {passwordError && (
              <div className="hms-settings-alert hms-settings-alert--error" style={{ marginBottom: '1.25rem' }}>
                <AlertCircle size={18} />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Current Password */}
              <div className="hms-form-group">
                <label className="hms-form-label" htmlFor="hms-current-password">
                  <span>Current Password</span>
                </label>
                <div className="hms-input-wrap">
                  <input
                    id="hms-current-password"
                    type={showCurrentPassword ? 'text' : 'password'}
                    className="hms-input"
                    placeholder="Enter your existing password"
                    value={passwordForm.currentPassword}
                    onChange={(e) =>
                      setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                    }
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="hms-input-eye-btn"
                    onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                    aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                  >
                    {showCurrentPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* New Password & Confirm Password Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
                <div className="hms-form-group">
                  <label className="hms-form-label" htmlFor="hms-new-password">
                    <span>New Password</span>
                  </label>
                  <div className="hms-input-wrap">
                    <input
                      id="hms-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      className="hms-input"
                      placeholder="At least 8 characters"
                      value={passwordForm.newPassword}
                      onChange={(e) =>
                        setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))
                      }
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="hms-input-eye-btn"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    >
                      {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.25rem' }}>
                    Minimum 8 characters with letters, numbers, or symbols.
                  </span>
                </div>

                <div className="hms-form-group">
                  <label className="hms-form-label" htmlFor="hms-confirm-password">
                    <span>Confirm New Password</span>
                  </label>
                  <div className="hms-input-wrap">
                    <input
                      id="hms-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      className="hms-input"
                      placeholder="Re-type new password"
                      value={passwordForm.confirmPassword}
                      onChange={(e) =>
                        setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                      }
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="hms-input-eye-btn"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                    >
                      {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.25rem' }}>
                <button
                  type="submit"
                  className="hms-btn hms-btn--secondary"
                  disabled={changingPassword || !passwordForm.currentPassword || !passwordForm.newPassword}
                >
                  {changingPassword ? (
                    <>
                      <Loader2 size={16} className="hms-spinner" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <>
                      <Key size={16} />
                      <span>Update Password</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

        </div>
      </div>

      {/* ─── STICKY UNSAVED-CHANGES ACTION BAR ────────────────────────────── */}
      {hasChanges && (
        <div className="hms-sticky-action-bar">
          <div className="hms-sticky-bar-notice">
            <span className="hms-sticky-bar-badge">Unsaved Changes</span>
            <span>You have modified preferences that have not yet been saved.</span>
          </div>

          <div className="hms-sticky-bar-actions">
            <button
              type="button"
              className="hms-btn hms-btn--secondary"
              onClick={handleReset}
              disabled={saving}
            >
              <RotateCcw size={15} />
              <span>Discard</span>
            </button>

            <button
              type="button"
              className="hms-btn hms-btn--primary"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="hms-spinner" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save size={16} />
                  <span>Save Preferences</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
