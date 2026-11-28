/**
 * Doctor Clinical Workspace — Application Settings Tab
 * 
 * Centralized settings and preference center for attending doctors and specialists.
 * Allows managing permitted workspace options:
 * 1. Appearance & Display (Theme, density, motion)
 * 2. Language, Region & Time (Formats, timezone)
 * 3. Notifications & Delivery Channels
 * 4. Appointment & Consultation Defaults
 * 5. Privacy, Password & Session Security
 * 6. Quick Shortcuts & Reset to Defaults
 * 
 * Strictly uses real backend data from /api/v1/doctor/settings and centralized auth services.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../../context/useAuth';
import { useTheme } from '../../../context/useTheme';
import { doctorService } from '../../../services/doctor.service';
import './DoctorSettingsTab.css';

import {
  Settings,
  Sun,
  Laptop,
  Globe,
  Clock,
  Calendar,
  Bell,
  Stethoscope,
  ShieldCheck,
  Key,
  Smartphone,
  RotateCcw,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  X,
  ExternalLink,
  Lock,
  Layers,
  Activity,
  FileText,
  LogOut,
  Info,
} from 'lucide-react';

const COMMON_TIMEZONES = [
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+5:30)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT, UTC-5/-4)' },
  { value: 'America/Chicago', label: 'America/Chicago (CST/CDT, UTC-6/-5)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST/PDT, UTC-8/-7)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST, UTC+0/+1)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST, UTC+1/+2)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+4:00)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT, UTC+8:00)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST, UTC+9:00)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST/AEDT, UTC+10/+11)' },
];

const SUPPORTED_DATE_FORMATS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (e.g. 26/10/2026)' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (e.g. 10/26/2026)' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (e.g. 2026-10-26)' },
];

const SUPPORTED_TIME_FORMATS = [
  { value: '12h', label: '12-Hour format (e.g. 03:30 PM)' },
  { value: '24h', label: '24-Hour format (e.g. 15:30)' },
];

function formatDatePreview(format) {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  if (format === 'MM/DD/YYYY') return `${month}/${day}/${year}`;
  if (format === 'YYYY-MM-DD') return `${year}-${month}-${day}`;
  return `${day}/${month}/${year}`;
}

function formatTimePreview(format) {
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

export default function DoctorSettingsTab({ onNavigateTab }) {
  const { user } = useAuth();
  const { theme, effectiveTheme, setTheme } = useTheme();

  // Active section tab: 'appearance' | 'localization' | 'notifications' | 'consultation' | 'security' | 'shortcuts'
  const [activeSection, setActiveSection] = useState('appearance');

  // Loading & network state
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  // Authoritative server state
  const [initialSettings, setInitialSettings] = useState(null);

  // Form state
  const [formData, setFormData] = useState({
    appearance: {
      theme: 'light',
      displayDensity: 'comfortable',
      reducedMotion: false,
      highContrast: false,
    },
    localization: {
      language: 'en',
      dateFormat: 'DD/MM/YYYY',
      timeFormat: '12h',
      timezone: 'UTC',
    },
    notifications: {
      email: true,
      inApp: true,
      appointments: true,
      reminders: true,
      queueUpdates: true,
      followUps: true,
      labResults: true,
      leaveUpdates: true,
      system: true,
    },
    consultation: {
      defaultAppointmentView: 'day',
      slotDurationMinutes: 30,
      bufferTimeMinutes: 10,
      consultationFee: 50,
      consultationMode: 'all',
      autoAdvanceQueue: false,
    },
  });

  // Modal dialog states
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPasswordFields, setShowPasswordFields] = useState({
    current: false,
    new: false,
    confirm: false,
  });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState(null);

  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  const [showResetModal, setShowResetModal] = useState(false);
  const [resettingSettings, setResettingSettings] = useState(false);

  // Show toast notification
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch settings from server
  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await doctorService.getSettings();
      const data = res.data?.data || res.data || {};

      setInitialSettings(data);
      setFormData({
        appearance: {
          theme: 'light',
          displayDensity: data.appearance?.displayDensity || 'comfortable',
          reducedMotion: !!data.appearance?.reducedMotion,
          highContrast: !!data.appearance?.highContrast,
        },
        localization: {
          language: data.localization?.language || 'en',
          dateFormat: data.localization?.dateFormat || 'DD/MM/YYYY',
          timeFormat: data.localization?.timeFormat || '12h',
          timezone: data.localization?.timezone || 'UTC',
        },
        notifications: {
          email: data.notifications?.email ?? true,
          inApp: data.notifications?.inApp ?? true,
          appointments: data.notifications?.appointments ?? true,
          reminders: data.notifications?.reminders ?? true,
          queueUpdates: data.notifications?.queueUpdates ?? true,
          followUps: data.notifications?.followUps ?? true,
          labResults: data.notifications?.labResults ?? true,
          leaveUpdates: data.notifications?.leaveUpdates ?? true,
          system: true,
        },
        consultation: {
          defaultAppointmentView: data.consultation?.defaultAppointmentView || 'day',
          slotDurationMinutes: data.consultation?.slotDurationMinutes || 30,
          bufferTimeMinutes: typeof data.consultation?.bufferTimeMinutes === 'number' ? data.consultation?.bufferTimeMinutes : 10,
          consultationFee: typeof data.consultation?.consultationFee === 'number' ? data.consultation?.consultationFee : 50,
          consultationMode: data.consultation?.consultationMode || 'all',
          autoAdvanceQueue: !!data.consultation?.autoAdvanceQueue,
        },
      });

      // Synchronize theme with ThemeContext
      if (data.appearance?.theme && data.appearance.theme !== theme) {
        setTheme(data.appearance.theme);
      }
    } catch (err) {
      console.error('Failed to load doctor settings:', err);
      setError(err.response?.data?.message || err.message || 'Unable to load workspace settings.');
    } finally {
      setLoading(false);
    }
  }, [setTheme, theme]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  // Determine if form has unsaved modifications
  const isDirty = useMemo(() => {
    if (!initialSettings) return false;

    const initial = {
      appearance: {
        theme: initialSettings.appearance?.theme || 'system',
        displayDensity: initialSettings.appearance?.displayDensity || 'comfortable',
        reducedMotion: !!initialSettings.appearance?.reducedMotion,
        highContrast: !!initialSettings.appearance?.highContrast,
      },
      localization: {
        language: initialSettings.localization?.language || 'en',
        dateFormat: initialSettings.localization?.dateFormat || 'DD/MM/YYYY',
        timeFormat: initialSettings.localization?.timeFormat || '12h',
        timezone: initialSettings.localization?.timezone || 'UTC',
      },
      notifications: {
        email: initialSettings.notifications?.email ?? true,
        inApp: initialSettings.notifications?.inApp ?? true,
        appointments: initialSettings.notifications?.appointments ?? true,
        reminders: initialSettings.notifications?.reminders ?? true,
        queueUpdates: initialSettings.notifications?.queueUpdates ?? true,
        followUps: initialSettings.notifications?.followUps ?? true,
        labResults: initialSettings.notifications?.labResults ?? true,
        leaveUpdates: initialSettings.notifications?.leaveUpdates ?? true,
        system: true,
      },
      consultation: {
        defaultAppointmentView: initialSettings.consultation?.defaultAppointmentView || 'day',
        slotDurationMinutes: initialSettings.consultation?.slotDurationMinutes || 30,
        bufferTimeMinutes: typeof initialSettings.consultation?.bufferTimeMinutes === 'number' ? initialSettings.consultation?.bufferTimeMinutes : 10,
        consultationFee: typeof initialSettings.consultation?.consultationFee === 'number' ? initialSettings.consultation?.consultationFee : 50,
        consultationMode: initialSettings.consultation?.consultationMode || 'all',
        autoAdvanceQueue: !!initialSettings.consultation?.autoAdvanceQueue,
      },
    };

    return JSON.stringify(formData) !== JSON.stringify(initial);
  }, [formData, initialSettings]);

  // Discard changes
  const handleDiscardChanges = () => {
    if (!initialSettings) return;
    setFormData({
      appearance: {
        theme: initialSettings.appearance?.theme || 'system',
        displayDensity: initialSettings.appearance?.displayDensity || 'comfortable',
        reducedMotion: !!initialSettings.appearance?.reducedMotion,
        highContrast: !!initialSettings.appearance?.highContrast,
      },
      localization: {
        language: initialSettings.localization?.language || 'en',
        dateFormat: initialSettings.localization?.dateFormat || 'DD/MM/YYYY',
        timeFormat: initialSettings.localization?.timeFormat || '12h',
        timezone: initialSettings.localization?.timezone || 'UTC',
      },
      notifications: {
        email: initialSettings.notifications?.email ?? true,
        inApp: initialSettings.notifications?.inApp ?? true,
        appointments: initialSettings.notifications?.appointments ?? true,
        reminders: initialSettings.notifications?.reminders ?? true,
        queueUpdates: initialSettings.notifications?.queueUpdates ?? true,
        followUps: initialSettings.notifications?.followUps ?? true,
        labResults: initialSettings.notifications?.labResults ?? true,
        leaveUpdates: initialSettings.notifications?.leaveUpdates ?? true,
        system: true,
      },
      consultation: {
        defaultAppointmentView: initialSettings.consultation?.defaultAppointmentView || 'day',
        slotDurationMinutes: initialSettings.consultation?.slotDurationMinutes || 30,
        bufferTimeMinutes: typeof initialSettings.consultation?.bufferTimeMinutes === 'number' ? initialSettings.consultation?.bufferTimeMinutes : 10,
        consultationFee: typeof initialSettings.consultation?.consultationFee === 'number' ? initialSettings.consultation?.consultationFee : 50,
        consultationMode: initialSettings.consultation?.consultationMode || 'all',
        autoAdvanceQueue: !!initialSettings.consultation?.autoAdvanceQueue,
      },
    });

    if (initialSettings.appearance?.theme) {
      setTheme(initialSettings.appearance.theme);
    }
    showToast('Unsaved changes discarded.', 'info');
  };

  // Save changes to backend
  const handleSaveChanges = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const res = await doctorService.updateSettings(formData);
      const data = res.data?.data || res.data || {};

      setInitialSettings(data);
      showToast('Workspace settings saved successfully.');
    } catch (err) {
      console.error('Failed to save doctor settings:', err);
      const msg = err.response?.data?.message || err.message || 'Unable to save settings.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  // Handle Password Change Submission
  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordError(null);

    if (!passwordForm.currentPassword) {
      setPasswordError('Current password is required.');
      return;
    }
    if (!passwordForm.newPassword) {
      setPasswordError('New password is required.');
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

    setSavingPassword(true);
    try {
      await doctorService.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
        confirmPassword: passwordForm.confirmPassword,
      });

      setShowPasswordModal(false);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Account password updated successfully.');
    } catch (err) {
      console.error('Failed to change password:', err);
      setPasswordError(err.response?.data?.message || err.message || 'Failed to change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  // Handle Revoking Other Sessions
  const handleRevokeSessions = async () => {
    setRevokingSessions(true);
    try {
      await doctorService.revokeOtherSessions();
      setShowRevokeModal(false);
      showToast('All other active device sessions have been revoked.');
      loadSettings();
    } catch (err) {
      console.error('Failed to revoke sessions:', err);
      showToast(err.response?.data?.message || err.message || 'Failed to revoke sessions.', 'error');
    } finally {
      setRevokingSessions(false);
    }
  };

  // Handle Reset to Institutional Defaults
  const handleResetSettings = async () => {
    setResettingSettings(true);
    try {
      const res = await doctorService.resetSettings();
      const data = res.data?.data || res.data || {};
      setInitialSettings(data);
      setFormData({
        appearance: {
          theme: 'light',
          displayDensity: data.appearance?.displayDensity || 'comfortable',
          reducedMotion: !!data.appearance?.reducedMotion,
          highContrast: !!data.appearance?.highContrast,
        },
        localization: {
          language: data.localization?.language || 'en',
          dateFormat: data.localization?.dateFormat || 'DD/MM/YYYY',
          timeFormat: data.localization?.timeFormat || '12h',
          timezone: data.localization?.timezone || 'UTC',
        },
        notifications: {
          email: true,
          inApp: true,
          appointments: true,
          reminders: true,
          queueUpdates: true,
          followUps: true,
          labResults: true,
          leaveUpdates: true,
          system: true,
        },
        consultation: {
          defaultAppointmentView: 'day',
          slotDurationMinutes: 30,
          bufferTimeMinutes: 10,
          consultationFee: 50,
          consultationMode: 'all',
          autoAdvanceQueue: false,
        },
      });

      if (data.appearance?.theme) {
        setTheme(data.appearance.theme);
      }

      setShowResetModal(false);
      showToast('Workspace settings reset to institutional defaults.');
    } catch (err) {
      console.error('Failed to reset settings:', err);
      showToast(err.response?.data?.message || err.message || 'Failed to reset settings.', 'error');
    } finally {
      setResettingSettings(false);
    }
  };

  return (
    <div className="doc-settings-tab" role="main" aria-label="Doctor Application Settings Workspace">
      {/* ── TOAST ALERT NOTIFICATION ── */}
      {toast && (
        <div
          className={`alert ${toast.type === 'error' ? 'alert--danger' : toast.type === 'info' ? 'alert--info' : 'alert--success'}`}
          style={{
            position: 'fixed',
            top: '20px',
            right: '24px',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            boxShadow: '0 4px 14px rgba(0,0,0,0.15)',
          }}
        >
          {toast.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ── HEADER ── */}
      <header className="doc-settings__header">
        <div className="doc-settings__title-area">
          <nav className="doc-settings__breadcrumbs" aria-label="Breadcrumb">
            <span>Doctor Clinical Workspace</span>
            <span>&gt;</span>
            <span>Application Settings</span>
          </nav>
          <h1>Application Settings</h1>
          <p className="doc-settings__subtitle">
            Manage your personal clinical workspace preferences, display themes, consultation defaults, notification alerts, and account security.
          </p>
        </div>

        <div className="doc-settings__actions">
          {isDirty && (
            <button
              type="button"
              className="doc-settings__btn doc-settings__btn--outline"
              onClick={handleDiscardChanges}
              disabled={saving}
            >
              <RotateCcw size={15} />
              Discard
            </button>
          )}

          <button
            type="button"
            className="doc-settings__btn doc-settings__btn--primary"
            onClick={handleSaveChanges}
            disabled={saving || !isDirty}
          >
            <Save size={15} />
            {saving ? 'Saving Changes...' : isDirty ? 'Save Changes' : 'Saved'}
          </button>
        </div>
      </header>

      {/* ── UNSAVED CHANGES STICKY NOTIFICATION ── */}
      {isDirty && (
        <div className="doc-settings__unsaved-bar" role="status">
          <div className="doc-settings__unsaved-info">
            <Info size={18} />
            <span>You have unsaved changes in your workspace preferences.</span>
          </div>
          <div className="doc-settings__unsaved-actions">
            <button
              type="button"
              className="doc-settings__btn doc-settings__btn--outline"
              style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}
              onClick={handleDiscardChanges}
              disabled={saving}
            >
              Discard
            </button>
            <button
              type="button"
              className="doc-settings__btn doc-settings__btn--primary"
              style={{ padding: '0.35rem 0.85rem', fontSize: '0.78rem' }}
              onClick={handleSaveChanges}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}

      {/* ── ERROR ALERT BANNER ── */}
      {error && (
        <div className="alert alert--danger" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => loadSettings()} className="btn btn--outline btn--sm" style={{ background: '#ffffff', color: '#dc2626' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── SECTION NAVIGATION TABS ── */}
      <nav className="doc-settings__nav-bar" aria-label="Settings Categories">
        <button
          type="button"
          className={`doc-settings__nav-tab ${activeSection === 'appearance' ? 'doc-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('appearance')}
        >
          <Sun size={16} />
          Appearance & Display
        </button>

        <button
          type="button"
          className={`doc-settings__nav-tab ${activeSection === 'localization' ? 'doc-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('localization')}
        >
          <Globe size={16} />
          Language, Region & Time
        </button>

        <button
          type="button"
          className={`doc-settings__nav-tab ${activeSection === 'notifications' ? 'doc-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('notifications')}
        >
          <Bell size={16} />
          Notifications & Alerts
        </button>

        <button
          type="button"
          className={`doc-settings__nav-tab ${activeSection === 'consultation' ? 'doc-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('consultation')}
        >
          <Stethoscope size={16} />
          Consultation & Schedule
        </button>

        <button
          type="button"
          className={`doc-settings__nav-tab ${activeSection === 'security' ? 'doc-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('security')}
        >
          <ShieldCheck size={16} />
          Privacy & Security
        </button>

        <button
          type="button"
          className={`doc-settings__nav-tab ${activeSection === 'shortcuts' ? 'doc-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('shortcuts')}
        >
          <Layers size={16} />
          Shortcuts & Reset
        </button>
      </nav>

      {/* ── LOADING SKELETON ── */}
      {loading && !initialSettings ? (
        <div style={{ textAlign: 'center', padding: '3.5rem 0' }}>
          <div className="spinner" style={{ margin: '0 auto 1rem auto' }} />
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Loading doctor workspace settings and security preferences...
          </p>
        </div>
      ) : (
        <>
          {/* ═════════════════════════════════════════════════════════════ */}
          {/* 1. APPEARANCE & DISPLAY SETTINGS                            */}
          {/* ═════════════════════════════════════════════════════════════ */}
          {activeSection === 'appearance' && (
            <section className="doc-settings__card" aria-label="Appearance & Display Preferences">
              <div className="doc-settings__card-header">
                <div className="doc-settings__card-title-box">
                  <div className="doc-settings__card-icon">
                    <Sun size={18} />
                  </div>
                  <div>
                    <h2 className="doc-settings__card-title">Color Theme & Workplace Appearance</h2>
                    <p className="doc-settings__card-desc">
                      Choose your preferred color theme and interface density. Changes take effect across your entire clinical dashboard immediately.
                    </p>
                  </div>
                </div>
              </div>

              {/* Standard Light Theme Card */}
              <div style={{ marginBottom: '1.75rem' }}>
                <label className="doc-settings__label" style={{ marginBottom: '0.65rem' }}>
                  Workspace Color Theme
                </label>
                <div
                  style={{
                    padding: '1.25rem',
                    borderRadius: '10px',
                    border: '2px solid #0891b2',
                    background: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '8px',
                        background: 'rgba(8, 145, 178, 0.1)',
                        color: '#0891b2',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Sun size={20} />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>Light Mode</strong>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '0.12rem 0.45rem',
                            borderRadius: '9999px',
                            background: 'rgba(8, 145, 178, 0.12)',
                            color: '#0891b2',
                          }}
                        >
                          Active Standard
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                        High-clarity clinical light interface standardized across all medical dashboards.
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#0891b2', fontSize: '0.8rem', fontWeight: 600 }}>
                    <CheckCircle2 size={18} />
                    <span>Active</span>
                  </div>
                </div>
              </div>

              {/* Display Density */}
              <div style={{ marginBottom: '1.5rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                <div className="doc-settings__form-grid">
                  <div className="doc-settings__field">
                    <label className="doc-settings__label" htmlFor="displayDensitySelect">
                      Display Density
                    </label>
                    <select
                      id="displayDensitySelect"
                      className="doc-settings__select"
                      value={formData.appearance.displayDensity}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          appearance: { ...prev.appearance, displayDensity: e.target.value },
                        }))
                      }
                    >
                      <option value="comfortable">Comfortable (Standard clinical card spacing)</option>
                      <option value="compact">Compact (High-density rows for rapid patient queue scanning)</option>
                    </select>
                    <span className="doc-settings__hint">
                      Adjusts padding across tables, consultation notes, and patient queue lists.
                    </span>
                  </div>
                </div>
              </div>

              {/* Accessibility Toggles */}
              <div style={{ paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 0.75rem 0', color: '#0f172a' }}>
                  Accessibility Options
                </h3>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">Reduced Motion</span>
                    <span className="doc-settings__toggle-desc">
                      Minimize transitional animations and modal slide effects for high-efficiency clinical computing.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.appearance.reducedMotion}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          appearance: { ...prev.appearance, reducedMotion: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">High Contrast Text</span>
                    <span className="doc-settings__toggle-desc">
                      Enhances label borders and text darkness for improved readability in hospital lighting environments.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.appearance.highContrast}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          appearance: { ...prev.appearance, highContrast: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>
              </div>
            </section>
          )}

          {/* ═════════════════════════════════════════════════════════════ */}
          {/* 2. LANGUAGE, REGION & TIME PREFERENCES                      */}
          {/* ═════════════════════════════════════════════════════════════ */}
          {activeSection === 'localization' && (
            <section className="doc-settings__card" aria-label="Language & Date/Time Preferences">
              <div className="doc-settings__card-header">
                <div className="doc-settings__card-title-box">
                  <div className="doc-settings__card-icon">
                    <Globe size={18} />
                  </div>
                  <div>
                    <h2 className="doc-settings__card-title">Language, Region & Date/Time Formats</h2>
                    <p className="doc-settings__card-desc">
                      Configure your clinical time zone, calendar display formatting, and appointment timestamp formats.
                    </p>
                  </div>
                </div>
              </div>

              <div className="doc-settings__form-grid">
                {/* Language (Honest status: English primary) */}
                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="languageSelect">
                    Display Language <span className="doc-settings__badge doc-settings__badge--verified">Active</span>
                  </label>
                  <select
                    id="languageSelect"
                    className="doc-settings__select"
                    value={formData.localization.language}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        localization: { ...prev.localization, language: e.target.value },
                      }))
                    }
                  >
                    <option value="en">English (Official Clinical Interface)</option>
                  </select>
                  <span className="doc-settings__hint">
                    Multi-language terminology dictionaries are managed at the institutional administration level.
                  </span>
                </div>

                {/* Time Zone */}
                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="timezoneSelect">
                    <Clock size={14} /> Time Zone
                  </label>
                  <select
                    id="timezoneSelect"
                    className="doc-settings__select"
                    value={formData.localization.timezone}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        localization: { ...prev.localization, timezone: e.target.value },
                      }))
                    }
                  >
                    {COMMON_TIMEZONES.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                  <span className="doc-settings__hint">
                    Ensures patient appointment schedules accurately display in your hospital ward local time.
                  </span>
                </div>

                {/* Date Format */}
                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="dateFormatSelect">
                    <Calendar size={14} /> Date Format
                  </label>
                  <select
                    id="dateFormatSelect"
                    className="doc-settings__select"
                    value={formData.localization.dateFormat}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        localization: { ...prev.localization, dateFormat: e.target.value },
                      }))
                    }
                  >
                    {SUPPORTED_DATE_FORMATS.map((df) => (
                      <option key={df.value} value={df.value}>
                        {df.label}
                      </option>
                    ))}
                  </select>
                  <span className="doc-settings__hint">
                    Live Preview: <strong>{formatDatePreview(formData.localization.dateFormat)}</strong>
                  </span>
                </div>

                {/* Time Format */}
                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="timeFormatSelect">
                    <Clock size={14} /> Time Format
                  </label>
                  <select
                    id="timeFormatSelect"
                    className="doc-settings__select"
                    value={formData.localization.timeFormat}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        localization: { ...prev.localization, timeFormat: e.target.value },
                      }))
                    }
                  >
                    {SUPPORTED_TIME_FORMATS.map((tf) => (
                      <option key={tf.value} value={tf.value}>
                        {tf.label}
                      </option>
                    ))}
                  </select>
                  <span className="doc-settings__hint">
                    Live Preview: <strong>{formatTimePreview(formData.localization.timeFormat)}</strong>
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* ═════════════════════════════════════════════════════════════ */}
          {/* 3. NOTIFICATION PREFERENCES                                 */}
          {/* ═════════════════════════════════════════════════════════════ */}
          {activeSection === 'notifications' && (
            <section className="doc-settings__card" aria-label="Notification Channels & Alert Subscriptions">
              <div className="doc-settings__card-header">
                <div className="doc-settings__card-title-box">
                  <div className="doc-settings__card-icon">
                    <Bell size={18} />
                  </div>
                  <div>
                    <h2 className="doc-settings__card-title">Notification Channels & Clinical Subscriptions</h2>
                    <p className="doc-settings__card-desc">
                      Configure how you receive clinical alerts, consultation updates, lab result notifications, and emergency alerts.
                    </p>
                  </div>
                </div>
              </div>

              {/* Delivery Channels */}
              <div style={{ marginBottom: '1.5rem' }}>
                <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 0.5rem 0', color: '#0f172a' }}>
                  Delivery Channels
                </h3>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">In-App Notification Alerts</span>
                    <span className="doc-settings__toggle-desc">
                      Display real-time badge counters and alert banners in the top navigation bar.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.notifications.inApp}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, inApp: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">Email Notification Summaries</span>
                    <span className="doc-settings__toggle-desc">
                      Send consultation summaries, daily schedule overviews, and appointment confirmations to {user?.email}.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.notifications.email}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, email: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">
                      SMS & Mobile Push Alerts <span className="doc-settings__badge doc-settings__badge--info">Gateway Inactive</span>
                    </span>
                    <span className="doc-settings__toggle-desc">
                      Urgent SMS alerts to doctor mobile number. (Configured at institutional SMS gateway level).
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input type="checkbox" disabled checked={false} />
                    <span className="doc-switch__slider" />
                  </label>
                </div>
              </div>

              {/* Clinical Event Subscriptions */}
              <div style={{ paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 0.5rem 0', color: '#0f172a' }}>
                  Clinical Event Alerts
                </h3>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">Appointment Bookings & Cancellations</span>
                    <span className="doc-settings__toggle-desc">
                      Receive notices when patients schedule, reschedule, or cancel appointments in your department.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.notifications.appointments}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, appointments: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">Patient Queue Arrivals</span>
                    <span className="doc-settings__toggle-desc">
                      Notify when a patient checks in at the reception desk and enters your waiting queue.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.notifications.queueUpdates}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, queueUpdates: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">Investigation & Lab Results</span>
                    <span className="doc-settings__toggle-desc">
                      Notify immediately when diagnostic lab or radiology reports are released for your patients.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.notifications.labResults}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, labResults: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">Follow-up Care Reminders</span>
                    <span className="doc-settings__toggle-desc">
                      Alerts for upcoming scheduled post-operative reviews and chronic care follow-ups.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.notifications.followUps}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, followUps: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">Leave Request Status Updates</span>
                    <span className="doc-settings__toggle-desc">
                      Notifies when hospital administration approves or updates your pending leave applications.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.notifications.leaveUpdates}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, leaveUpdates: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>

                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">
                      Security & Emergency Alerts <span className="doc-settings__badge doc-settings__badge--mandatory">Mandatory</span>
                    </span>
                    <span className="doc-settings__toggle-desc">
                      Hospital-wide emergency codes (Code Blue/Red) and critical account security alerts cannot be disabled.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input type="checkbox" checked disabled />
                    <span className="doc-switch__slider" />
                  </label>
                </div>
              </div>
            </section>
          )}

          {/* ═════════════════════════════════════════════════════════════ */}
          {/* 4. APPOINTMENT & CONSULTATION PREFERENCES                   */}
          {/* ═════════════════════════════════════════════════════════════ */}
          {activeSection === 'consultation' && (
            <section className="doc-settings__card" aria-label="Appointment & Consultation Defaults">
              <div className="doc-settings__card-header">
                <div className="doc-settings__card-title-box">
                  <div className="doc-settings__card-icon">
                    <Stethoscope size={18} />
                  </div>
                  <div>
                    <h2 className="doc-settings__card-title">Consultation Defaults & Scheduling Parameters</h2>
                    <p className="doc-settings__card-desc">
                      Configure your clinical slot durations, buffer intervals, consultation modes, and default calendar views.
                    </p>
                  </div>
                </div>
              </div>

              <div className="doc-settings__form-grid">
                {/* Default Calendar View */}
                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="defaultAppointmentViewSelect">
                    Default Appointments View
                  </label>
                  <select
                    id="defaultAppointmentViewSelect"
                    className="doc-settings__select"
                    value={formData.consultation.defaultAppointmentView}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        consultation: { ...prev.consultation, defaultAppointmentView: e.target.value },
                      }))
                    }
                  >
                    <option value="day">Day View (OPD queue and today's schedule)</option>
                    <option value="week">Week View (5-day or 7-day calendar)</option>
                    <option value="month">Month View (Comprehensive monthly overview)</option>
                  </select>
                  <span className="doc-settings__hint">Default view when opening the My Schedule workstation.</span>
                </div>

                {/* Consultation Duration */}
                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="slotDurationMinutesSelect">
                    Consultation Slot Duration (Minutes)
                  </label>
                  <select
                    id="slotDurationMinutesSelect"
                    className="doc-settings__select"
                    value={formData.consultation.slotDurationMinutes}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        consultation: { ...prev.consultation, slotDurationMinutes: Number(e.target.value) },
                      }))
                    }
                  >
                    <option value={15}>15 Minutes (Brief follow-up or triage)</option>
                    <option value={20}>20 Minutes (Standard follow-up)</option>
                    <option value={30}>30 Minutes (Recommended standard consultation)</option>
                    <option value={45}>45 Minutes (Extended specialty evaluation)</option>
                    <option value={60}>60 Minutes (Comprehensive initial review)</option>
                  </select>
                  <span className="doc-settings__hint">Defines the duration of appointment booking time slots.</span>
                </div>

                {/* Buffer Time */}
                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="bufferTimeMinutesSelect">
                    Inter-Slot Buffer Time (Minutes)
                  </label>
                  <select
                    id="bufferTimeMinutesSelect"
                    className="doc-settings__select"
                    value={formData.consultation.bufferTimeMinutes}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        consultation: { ...prev.consultation, bufferTimeMinutes: Number(e.target.value) },
                      }))
                    }
                  >
                    <option value={0}>0 Minutes (Back-to-back)</option>
                    <option value={5}>5 Minutes</option>
                    <option value={10}>10 Minutes (Recommended documentation buffer)</option>
                    <option value={15}>15 Minutes</option>
                    <option value={20}>20 Minutes</option>
                  </select>
                  <span className="doc-settings__hint">Buffer interval for completing clinical notes and sanitization.</span>
                </div>

                {/* Consultation Mode */}
                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="consultationModeSelect">
                    Supported Consultation Mode
                  </label>
                  <select
                    id="consultationModeSelect"
                    className="doc-settings__select"
                    value={formData.consultation.consultationMode}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        consultation: { ...prev.consultation, consultationMode: e.target.value },
                      }))
                    }
                  >
                    <option value="all">All Modes (In-Person OPD & Teleconsultation)</option>
                    <option value="in_person">In-Person Clinic Only</option>
                    <option value="teleconsultation">Teleconsultation Only</option>
                  </select>
                  <span className="doc-settings__hint">Filters booking types available on the patient appointment portal.</span>
                </div>

                {/* Consultation Fee */}
                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="consultationFeeInput">
                    Standard Consultation Fee ($)
                  </label>
                  <input
                    id="consultationFeeInput"
                    type="number"
                    min="0"
                    step="5"
                    className="doc-settings__input"
                    value={formData.consultation.consultationFee}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        consultation: { ...prev.consultation, consultationFee: e.target.value },
                      }))
                    }
                  />
                  <span className="doc-settings__hint">Base consultation billing charge for general outpatient visits.</span>
                </div>
              </div>

              {/* Patient Queue Auto-Advance */}
              <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                <div className="doc-settings__toggle-item">
                  <div className="doc-settings__toggle-text">
                    <span className="doc-settings__toggle-title">Patient Queue Auto-Advance</span>
                    <span className="doc-settings__toggle-desc">
                      Automatically mark the next waiting patient as "Called / In-Room" upon concluding the current consultation.
                    </span>
                  </div>
                  <label className="doc-switch">
                    <input
                      type="checkbox"
                      checked={formData.consultation.autoAdvanceQueue}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          consultation: { ...prev.consultation, autoAdvanceQueue: e.target.checked },
                        }))
                      }
                    />
                    <span className="doc-switch__slider" />
                  </label>
                </div>
              </div>

              {/* Direct Workspace Links */}
              <div style={{ marginTop: '1.5rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="doc-settings__btn doc-settings__btn--outline"
                  onClick={() => onNavigateTab && onNavigateTab('schedule')}
                >
                  <Calendar size={14} /> Open My Schedule
                </button>
                <button
                  type="button"
                  className="doc-settings__btn doc-settings__btn--outline"
                  onClick={() => onNavigateTab && onNavigateTab('appointments')}
                >
                  <Activity size={14} /> View Appointments
                </button>
                <button
                  type="button"
                  className="doc-settings__btn doc-settings__btn--outline"
                  onClick={() => onNavigateTab && onNavigateTab('queue')}
                >
                  <Clock size={14} /> Patient Queue
                </button>
              </div>
            </section>
          )}

          {/* ═════════════════════════════════════════════════════════════ */}
          {/* 5. PRIVACY & SECURITY SETTINGS                              */}
          {/* ═════════════════════════════════════════════════════════════ */}
          {activeSection === 'security' && (
            <section className="doc-settings__card" aria-label="Privacy & Account Security">
              <div className="doc-settings__card-header">
                <div className="doc-settings__card-title-box">
                  <div className="doc-settings__card-icon">
                    <ShieldCheck size={18} />
                  </div>
                  <div>
                    <h2 className="doc-settings__card-title">Privacy & Account Security</h2>
                    <p className="doc-settings__card-desc">
                      Manage login credentials, active device sessions, multi-factor policy verification, and identity security.
                    </p>
                  </div>
                </div>
              </div>

              {/* Identity & Scope Summary */}
              <div style={{ marginBottom: '1.5rem' }}>
                <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 0.5rem 0', color: '#0f172a' }}>
                  Doctor Account & Branch Scoping
                </h3>
                <div className="doc-settings__form-grid">
                  <div className="doc-settings__field">
                    <span className="doc-settings__label">System Role</span>
                    <input
                      type="text"
                      className="doc-settings__input"
                      value={initialSettings?.security?.role || 'DOCTOR'}
                      disabled
                      style={{ background: '#f8fafc', color: '#475569' }}
                    />
                    <span className="doc-settings__hint">Authorized clinical practitioner role. (Admin-controlled).</span>
                  </div>

                  <div className="doc-settings__field">
                    <span className="doc-settings__label">Assigned Hospital</span>
                    <input
                      type="text"
                      className="doc-settings__input"
                      value={initialSettings?.security?.hospitalName || 'Central Care Hospital'}
                      disabled
                      style={{ background: '#f8fafc', color: '#475569' }}
                    />
                    <span className="doc-settings__hint">Assigned medical facility and licensing jurisdiction.</span>
                  </div>

                  <div className="doc-settings__field">
                    <span className="doc-settings__label">Branch Scoping</span>
                    <input
                      type="text"
                      className="doc-settings__input"
                      value={initialSettings?.security?.hospitalBranch || 'MAIN-01'}
                      disabled
                      style={{ background: '#f8fafc', color: '#475569' }}
                    />
                    <span className="doc-settings__hint">Assigned hospital branch location.</span>
                  </div>

                  <div className="doc-settings__field">
                    <span className="doc-settings__label">Account Status</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                      <span className="doc-settings__badge doc-settings__badge--verified">
                        {initialSettings?.security?.status || 'Active'}
                      </span>
                      {initialSettings?.security?.isEmailVerified && (
                        <span className="doc-settings__badge doc-settings__badge--verified">Email Verified</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Password Management */}
              <div style={{ paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 0.2rem 0', color: '#0f172a' }}>
                      Account Password
                    </h3>
                    <p style={{ fontSize: '0.78rem', color: '#64748b', margin: 0 }}>
                      Change your password periodically to maintain hospital data security compliance.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="doc-settings__btn doc-settings__btn--primary"
                    onClick={() => {
                      setPasswordError(null);
                      setShowPasswordModal(true);
                    }}
                  >
                    <Key size={14} /> Change Password
                  </button>
                </div>
              </div>

              {/* Active Device Sessions */}
              <div style={{ paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '0.75rem' }}>
                  <div>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 0.2rem 0', color: '#0f172a' }}>
                      Active Device Sessions ({initialSettings?.security?.activeSessionsCount || 1})
                    </h3>
                    <p style={{ fontSize: '0.78rem', color: '#64748b', margin: 0 }}>
                      Review active authentication sessions. You may revoke other logins if accessing from an unverified terminal.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="doc-settings__btn doc-settings__btn--danger"
                    onClick={() => setShowRevokeModal(true)}
                  >
                    <LogOut size={14} /> Revoke Other Sessions
                  </button>
                </div>

                <div className="doc-settings__session-box">
                  <div className="doc-settings__session-info">
                    <div className="doc-settings__session-icon">
                      <Laptop size={18} />
                    </div>
                    <div>
                      <div className="doc-settings__session-title">
                        Current Clinical Browser Session <span className="doc-settings__badge doc-settings__badge--verified">Active Now</span>
                      </div>
                      <div className="doc-settings__session-sub">
                        Authenticated via JWT • Last verified: {initialSettings?.security?.lastLogin ? new Date(initialSettings.security.lastLogin).toLocaleString() : 'Current Session'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* MFA Policy Notice */}
              <div style={{ marginTop: '1.5rem', padding: '1rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', gap: '0.75rem' }}>
                <ShieldCheck size={20} style={{ color: '#0891b2', flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                  <strong>Multi-Factor Authentication (MFA) Policy:</strong> Hospital IT Security enforces automated session validation. Hardware security token integration and SMS OTP bypass are managed exclusively through the institutional Super Administrator console.
                </div>
              </div>
            </section>
          )}

          {/* ═════════════════════════════════════════════════════════════ */}
          {/* 6. SHORTCUTS & INSTITUTIONAL RESET                          */}
          {/* ═════════════════════════════════════════════════════════════ */}
          {activeSection === 'shortcuts' && (
            <section className="doc-settings__card" aria-label="Clinical Shortcuts & Workspace Reset">
              <div className="doc-settings__card-header">
                <div className="doc-settings__card-title-box">
                  <div className="doc-settings__card-icon">
                    <Layers size={18} />
                  </div>
                  <div>
                    <h2 className="doc-settings__card-title">Clinical Workspace Navigation & Reset</h2>
                    <p className="doc-settings__card-desc">
                      Fast shortcuts to core clinical modules, institutional session policies, and factory settings reset.
                    </p>
                  </div>
                </div>
              </div>

              {/* Shortcut Grid */}
              <div className="doc-settings__shortcut-grid" style={{ marginBottom: '2rem' }}>
                <div
                  className="doc-settings__shortcut-card"
                  onClick={() => onNavigateTab && onNavigateTab('schedule')}
                  role="button"
                  tabIndex={0}
                >
                  <div className="doc-settings__shortcut-icon">
                    <Calendar size={18} />
                  </div>
                  <div className="doc-settings__shortcut-text">
                    <h4>My Schedule</h4>
                    <p>Consultation slot availability & calendar</p>
                  </div>
                </div>

                <div
                  className="doc-settings__shortcut-card"
                  onClick={() => onNavigateTab && onNavigateTab('leave')}
                  role="button"
                  tabIndex={0}
                >
                  <div className="doc-settings__shortcut-icon">
                    <Clock size={18} />
                  </div>
                  <div className="doc-settings__shortcut-text">
                    <h4>Leave Management</h4>
                    <p>Leave requests & holiday calendar</p>
                  </div>
                </div>

                <div
                  className="doc-settings__shortcut-card"
                  onClick={() => onNavigateTab && onNavigateTab('appointments')}
                  role="button"
                  tabIndex={0}
                >
                  <div className="doc-settings__shortcut-icon">
                    <Activity size={18} />
                  </div>
                  <div className="doc-settings__shortcut-text">
                    <h4>My Appointments</h4>
                    <p>Scheduled outpatient visits & queue</p>
                  </div>
                </div>

                <div
                  className="doc-settings__shortcut-card"
                  onClick={() => onNavigateTab && onNavigateTab('reports')}
                  role="button"
                  tabIndex={0}
                >
                  <div className="doc-settings__shortcut-icon">
                    <FileText size={18} />
                  </div>
                  <div className="doc-settings__shortcut-text">
                    <h4>Clinical Reports</h4>
                    <p>Consultation analytics & KPI metrics</p>
                  </div>
                </div>
              </div>

              {/* Session Policies & Information */}
              <div style={{ paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9', marginBottom: '1.75rem' }}>
                <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 0.5rem 0', color: '#0f172a' }}>
                  Institutional Security & Session Policy
                </h3>
                <div style={{ fontSize: '0.8rem', color: '#475569', lineHeight: 1.6 }}>
                  • <strong>Session Idle Timeout:</strong> 60 minutes of inactivity will require re-authentication.<br />
                  • <strong>JWT Token Expiry:</strong> Active refresh tokens are valid for 7 days.<br />
                  • <strong>Doctor ID:</strong> <code>{initialSettings?.metadata?.doctorId || user?._id}</code><br />
                  • <strong>Last Settings Update:</strong> {initialSettings?.metadata?.lastSavedAt ? new Date(initialSettings.metadata.lastSavedAt).toLocaleString() : 'Current'}
                </div>
              </div>

              {/* Reset to Factory Defaults */}
              <div style={{ paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 0.2rem 0', color: '#b91c1c' }}>
                    Reset Workspace Preferences
                  </h3>
                  <p style={{ fontSize: '0.78rem', color: '#64748b', margin: 0 }}>
                    Restore all display themes, formats, and consultation defaults to standard hospital defaults.
                  </p>
                </div>

                <button
                  type="button"
                  className="doc-settings__btn doc-settings__btn--danger"
                  onClick={() => setShowResetModal(true)}
                >
                  <RotateCcw size={14} /> Reset to Defaults
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* MODAL 1: CHANGE PASSWORD                                        */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      {showPasswordModal && (
        <div className="doc-settings__modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pwdModalTitle">
          <div className="doc-settings__modal-card">
            <div className="doc-settings__modal-header">
              <h3 id="pwdModalTitle">Change Account Password</h3>
              <button
                type="button"
                className="doc-settings__modal-close"
                onClick={() => setShowPasswordModal(false)}
                disabled={savingPassword}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleChangePasswordSubmit}>
              <div className="doc-settings__modal-body">
                {passwordError && (
                  <div className="alert alert--danger" style={{ marginBottom: '1rem', fontSize: '0.8rem' }}>
                    {passwordError}
                  </div>
                )}

                <div className="doc-settings__field" style={{ marginBottom: '1rem' }}>
                  <label className="doc-settings__label" htmlFor="currentPwd">
                    Current Password *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="currentPwd"
                      type={showPasswordFields.current ? 'text' : 'password'}
                      className="doc-settings__input"
                      style={{ width: '100%', paddingRight: '2.5rem' }}
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
                      required
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordFields((p) => ({ ...p, current: !p.current }))}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
                      tabIndex={-1}
                    >
                      {showPasswordFields.current ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="doc-settings__field" style={{ marginBottom: '1rem' }}>
                  <label className="doc-settings__label" htmlFor="newPwd">
                    New Password * (Min 8 characters)
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="newPwd"
                      type={showPasswordFields.new ? 'text' : 'password'}
                      className="doc-settings__input"
                      style={{ width: '100%', paddingRight: '2.5rem' }}
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                      required
                      minLength={8}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordFields((p) => ({ ...p, new: !p.new }))}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
                      tabIndex={-1}
                    >
                      {showPasswordFields.new ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="doc-settings__field">
                  <label className="doc-settings__label" htmlFor="confirmPwd">
                    Confirm New Password *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="confirmPwd"
                      type={showPasswordFields.confirm ? 'text' : 'password'}
                      className="doc-settings__input"
                      style={{ width: '100%', paddingRight: '2.5rem' }}
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                      required
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordFields((p) => ({ ...p, confirm: !p.confirm }))}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
                      tabIndex={-1}
                    >
                      {showPasswordFields.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="doc-settings__modal-footer">
                <button
                  type="button"
                  className="doc-settings__btn doc-settings__btn--outline"
                  onClick={() => setShowPasswordModal(false)}
                  disabled={savingPassword}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="doc-settings__btn doc-settings__btn--primary"
                  disabled={savingPassword}
                >
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* MODAL 2: CONFIRM REVOKE SESSIONS                                */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      {showRevokeModal && (
        <div className="doc-settings__modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="revokeModalTitle">
          <div className="doc-settings__modal-card">
            <div className="doc-settings__modal-header">
              <h3 id="revokeModalTitle">Revoke Other Active Sessions</h3>
              <button
                type="button"
                className="doc-settings__modal-close"
                onClick={() => setShowRevokeModal(false)}
                disabled={revokingSessions}
              >
                <X size={18} />
              </button>
            </div>
            <div className="doc-settings__modal-body">
              <p style={{ fontSize: '0.85rem', color: '#334155', margin: 0, lineHeight: 1.5 }}>
                Are you sure you want to sign out of all other devices and browser sessions? Your current terminal will remain actively authenticated.
              </p>
            </div>
            <div className="doc-settings__modal-footer">
              <button
                type="button"
                className="doc-settings__btn doc-settings__btn--outline"
                onClick={() => setShowRevokeModal(false)}
                disabled={revokingSessions}
              >
                Cancel
              </button>
              <button
                type="button"
                className="doc-settings__btn doc-settings__btn--danger"
                onClick={handleRevokeSessions}
                disabled={revokingSessions}
              >
                {revokingSessions ? 'Revoking...' : 'Yes, Revoke Other Sessions'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* MODAL 3: CONFIRM RESET SETTINGS                                 */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      {showResetModal && (
        <div className="doc-settings__modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="resetModalTitle">
          <div className="doc-settings__modal-card">
            <div className="doc-settings__modal-header">
              <h3 id="resetModalTitle">Reset Workspace Defaults</h3>
              <button
                type="button"
                className="doc-settings__modal-close"
                onClick={() => setShowResetModal(false)}
                disabled={resettingSettings}
              >
                <X size={18} />
              </button>
            </div>
            <div className="doc-settings__modal-body">
              <p style={{ fontSize: '0.85rem', color: '#334155', margin: 0, lineHeight: 1.5 }}>
                Are you sure you want to reset all display themes, date/time formats, notification subscriptions, and consultation slot durations back to institutional defaults?
              </p>
            </div>
            <div className="doc-settings__modal-footer">
              <button
                type="button"
                className="doc-settings__btn doc-settings__btn--outline"
                onClick={() => setShowResetModal(false)}
                disabled={resettingSettings}
              >
                Cancel
              </button>
              <button
                type="button"
                className="doc-settings__btn doc-settings__btn--danger"
                onClick={handleResetSettings}
                disabled={resettingSettings}
              >
                {resettingSettings ? 'Resetting...' : 'Yes, Reset to Defaults'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
