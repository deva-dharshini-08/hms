/**
 * Nursing Care Station — Application Settings Tab
 *
 * Full-stack personal preferences and station configuration component.
 * Allows authenticated nurses to manage:
 * 1. General & Regional Preferences (Language, Date/Time formats, Timezone)
 * 2. Appearance & Display (Theme, Density, Accessibility)
 * 3. Clinical Alerts & Notifications (Mandatory emergency alerts, orders, tasks)
 * 4. Workspace & Ward Preferences (Patient list views, sort orders, landing tab)
 * 5. Security & Session Management (Profile, Password change, Revoke sessions)
 * 6. Hospital Policy & Station Information (Facility info, compliance, version)
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../../context/useAuth';
import { useTheme } from '../../../context/useTheme';
import { nurseService } from '../../../services/nurse.service';
import authService from '../../../services/auth.service';
import './NurseSettingsTab.css';

import {
  Settings,
  Sun,
  Globe,
  Clock,
  Calendar,
  Bell,
  ShieldCheck,
  Key,
  LogOut,
  RotateCcw,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  X,
  Lock,
  Activity,
  Users,
  FileText,
  ChevronRight,
  AlertTriangle,
  Sliders,
  Check,
  Info,
  Building2,
  MapPin,
  Sparkles,
} from 'lucide-react';

const COMMON_TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+5:30)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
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
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (e.g. 29/10/2026)' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (e.g. 10/29/2026)' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (e.g. 2026-10-29)' },
];

const SUPPORTED_TIME_FORMATS = [
  { value: '12h', label: '12-Hour format (e.g. 02:30 PM)' },
  { value: '24h', label: '24-Hour format (e.g. 14:30)' },
];

const DEFAULT_SETTINGS = {
  appearance: {
    theme: 'light',
    displayDensity: 'comfortable',
    reducedMotion: false,
  },
  localization: {
    language: 'en',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12h',
    timezone: 'Asia/Kolkata',
  },
  notifications: {
    emergencyAlerts: true,
    doctorInstructions: true,
    assignedPatientUpdates: true,
    careTaskReminders: true,
    shiftHandoverReminders: true,
    generalApplicationNotifications: true,
  },
  workspace: {
    defaultPatientListView: 'table',
    defaultPatientSort: 'acuity',
    defaultLandingTab: 'dashboard',
  },
};

export default function NurseSettingsTab({ onNavigateTab }) {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();

  // Navigation tab state
  const [activeSection, setActiveSection] = useState('general');

  // Loading, saving & feedback
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // Authoritative server state & editable form data
  const [initialSettings, setInitialSettings] = useState(DEFAULT_SETTINGS);
  const [formData, setFormData] = useState(DEFAULT_SETTINGS);

  // Modals
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState({ current: false, new: false, confirm: false });
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Toast auto-dismiss
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Load settings on mount
  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      const res = await nurseService.getSettings();
      const serverSettings = res.data?.data || res.data || {};

      const merged = {
        appearance: {
          theme: 'light',
          displayDensity: serverSettings.appearance?.displayDensity || 'comfortable',
          reducedMotion: Boolean(serverSettings.appearance?.reducedMotion),
        },
        localization: {
          language: serverSettings.localization?.language || 'en',
          dateFormat: serverSettings.localization?.dateFormat || 'DD/MM/YYYY',
          timeFormat: serverSettings.localization?.timeFormat || '12h',
          timezone: serverSettings.localization?.timezone || 'Asia/Kolkata',
        },
        notifications: {
          emergencyAlerts: true,
          doctorInstructions: serverSettings.notifications?.doctorInstructions ?? true,
          assignedPatientUpdates: serverSettings.notifications?.assignedPatientUpdates ?? true,
          careTaskReminders: serverSettings.notifications?.careTaskReminders ?? true,
          shiftHandoverReminders: serverSettings.notifications?.shiftHandoverReminders ?? true,
          generalApplicationNotifications: serverSettings.notifications?.generalApplicationNotifications ?? true,
        },
        workspace: {
          defaultPatientListView: serverSettings.workspace?.defaultPatientListView || 'table',
          defaultPatientSort: serverSettings.workspace?.defaultPatientSort || 'acuity',
          defaultLandingTab: serverSettings.workspace?.defaultLandingTab || 'dashboard',
        },
      };

      setInitialSettings(merged);
      setFormData(merged);
    } catch (err) {
      console.error('Failed to load nurse settings:', err);
      setToast({
        type: 'error',
        message: 'Could not load settings from server. Default values loaded.',
      });
      setInitialSettings(DEFAULT_SETTINGS);
      setFormData(DEFAULT_SETTINGS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  // Check for unsaved changes
  const hasUnsavedChanges = useMemo(() => {
    return JSON.stringify(formData) !== JSON.stringify(initialSettings);
  }, [formData, initialSettings]);

  // Discard changes
  const handleDiscard = () => {
    setFormData(JSON.parse(JSON.stringify(initialSettings)));
    setToast({ type: 'info', message: 'Unsaved changes discarded.' });
  };

  // Field change handlers
  const updateNestedField = (section, field, value) => {
    setFormData((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value,
      },
    }));
  };

  // Save changes
  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await nurseService.updateSettings(formData);
      const savedData = res.data?.data || res.data || formData;

      // Sync active theme with app theme context if changed
      if (formData.appearance?.theme && formData.appearance.theme !== theme) {
        setTheme(formData.appearance.theme);
      }

      setInitialSettings(JSON.parse(JSON.stringify(formData)));
      setToast({ type: 'success', message: 'Nurse workspace preferences saved successfully.' });
    } catch (err) {
      console.error('Failed to save nurse settings:', err);
      setToast({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  // Reset to defaults
  const handleResetToDefaults = async () => {
    try {
      setResetting(true);
      await nurseService.resetSettings();
      await fetchSettings();
      setShowResetModal(false);
      setToast({ type: 'success', message: 'Preferences reset to clinical system defaults.' });
    } catch (err) {
      console.error('Failed to reset settings:', err);
      setToast({ type: 'error', message: 'Failed to reset settings to defaults.' });
    } finally {
      setResetting(false);
    }
  };

  // Revoke other active sessions
  const handleRevokeSessions = async () => {
    try {
      setRevoking(true);
      const currentRefreshToken = localStorage.getItem('hms_refresh_token') || '';
      const res = await nurseService.revokeOtherSessions(currentRefreshToken);
      setShowRevokeModal(false);
      setToast({
        type: 'success',
        message: res.data?.message || 'Other device sessions revoked successfully.',
      });
    } catch (err) {
      console.error('Failed to revoke other sessions:', err);
      setToast({ type: 'error', message: 'Failed to revoke other sessions.' });
    } finally {
      setRevoking(false);
    }
  };

  // Password change validation & submission
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordError('');

    if (!passwordForm.currentPassword) {
      setPasswordError('Current password is required.');
      return;
    }
    if (!passwordForm.newPassword || passwordForm.newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    try {
      setPasswordSaving(true);
      await authService.changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      setShowPasswordModal(false);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setToast({ type: 'success', message: 'Password updated successfully.' });
    } catch (err) {
      console.error('Failed to update password:', err);
      setPasswordError(err.response?.data?.message || err.message || 'Failed to update password.');
    } finally {
      setPasswordSaving(false);
    }
  };

  // Live preview helpers
  const previewDate = useMemo(() => {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    if (formData.localization.dateFormat === 'MM/DD/YYYY') return `${month}/${day}/${year}`;
    if (formData.localization.dateFormat === 'YYYY-MM-DD') return `${year}-${month}-${day}`;
    return `${day}/${month}/${year}`;
  }, [formData.localization.dateFormat]);

  const previewTime = useMemo(() => {
    const d = new Date();
    let hours = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, '0');
    if (formData.localization.timeFormat === '24h') {
      return `${String(hours).padStart(2, '0')}:${mins}`;
    }
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
  }, [formData.localization.timeFormat]);

  if (loading) {
    return (
      <div className="nurse-settings-tab">
        <div className="nurse-settings__card">
          <div className="nurse-settings__skeleton" style={{ height: '32px', width: '280px', marginBottom: '12px' }} />
          <div className="nurse-settings__skeleton" style={{ height: '18px', width: '420px', marginBottom: '24px' }} />
          <div className="nurse-settings__skeleton" style={{ height: '180px', width: '100%' }} />
        </div>
      </div>
    );
  }

  return (
    <div className="nurse-settings-tab">
      {/* Toast Notification */}
      {toast && (
        <div className={`nurse-settings__toast nurse-settings__toast--${toast.type}`} role="alert">
          {toast.type === 'success' && <CheckCircle2 size={18} />}
          {toast.type === 'error' && <AlertCircle size={18} />}
          {toast.type === 'info' && <Info size={18} />}
          <span>{toast.message}</span>
          <button
            type="button"
            className="nurse-settings__modal-close"
            style={{ marginLeft: 'auto', padding: '2px' }}
            onClick={() => setToast(null)}
            aria-label="Dismiss message"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header & Page Title */}
      <div className="nurse-settings__header">
        <div className="nurse-settings__title-area">
          <div className="nurse-settings__breadcrumbs">
            <span>Nursing Care Station</span>
            <ChevronRight size={14} />
            <span>Application Settings</span>
          </div>
          <h1>Station & Application Settings</h1>
          <p className="nurse-settings__subtitle">
            Configure your personal clinical station preferences, display options, and security credentials.
          </p>
        </div>

        <div className="nurse-settings__actions">
          <button
            type="button"
            className="nurse-settings__btn nurse-settings__btn--outline"
            onClick={() => setShowResetModal(true)}
            title="Reset preferences to default values"
          >
            <RotateCcw size={15} />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            className="nurse-settings__btn nurse-settings__btn--primary"
            onClick={handleSave}
            disabled={!hasUnsavedChanges || saving}
          >
            <Save size={15} />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {/* Unsaved Changes Banner */}
      {hasUnsavedChanges && (
        <div className="nurse-settings__unsaved-bar" role="status">
          <div className="nurse-settings__unsaved-info">
            <AlertCircle size={18} />
            <span>You have unsaved changes to your workspace settings.</span>
          </div>
          <div className="nurse-settings__unsaved-actions">
            <button
              type="button"
              className="nurse-settings__btn nurse-settings__btn--ghost nurse-settings__btn--sm"
              onClick={handleDiscard}
            >
              Discard
            </button>
            <button
              type="button"
              className="nurse-settings__btn nurse-settings__btn--primary nurse-settings__btn--sm"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="nurse-settings__nav-bar" role="tablist" aria-label="Settings Sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'general'}
          className={`nurse-settings__nav-tab ${activeSection === 'general' ? 'nurse-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('general')}
        >
          <Globe size={16} />
          <span>General & Regional</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'appearance'}
          className={`nurse-settings__nav-tab ${activeSection === 'appearance' ? 'nurse-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('appearance')}
        >
          <Sun size={16} />
          <span>Appearance & Display</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'notifications'}
          className={`nurse-settings__nav-tab ${activeSection === 'notifications' ? 'nurse-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('notifications')}
        >
          <Bell size={16} />
          <span>Alerts & Notifications</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'workspace'}
          className={`nurse-settings__nav-tab ${activeSection === 'workspace' ? 'nurse-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('workspace')}
        >
          <Sliders size={16} />
          <span>Workspace Preferences</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'security'}
          className={`nurse-settings__nav-tab ${activeSection === 'security' ? 'nurse-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('security')}
        >
          <ShieldCheck size={16} />
          <span>Account & Security</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'system'}
          className={`nurse-settings__nav-tab ${activeSection === 'system' ? 'nurse-settings__nav-tab--active' : ''}`}
          onClick={() => setActiveSection('system')}
        >
          <Building2 size={16} />
          <span>Hospital & System Info</span>
        </button>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 1. GENERAL & REGIONAL SETTINGS */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeSection === 'general' && (
        <div className="nurse-settings__card">
          <div className="nurse-settings__card-header">
            <div className="nurse-settings__card-title">
              <div className="nurse-settings__card-icon">
                <Globe size={20} />
              </div>
              <div>
                <h3 className="nurse-settings__card-name">General & Regional Preferences</h3>
                <p className="nurse-settings__card-desc">
                  Customize date, time, and timezone formatting used across vitals charts, eMAR times, and notes.
                </p>
              </div>
            </div>
          </div>

          <div className="nurse-settings__form-grid">
            {/* Language */}
            <div className="nurse-settings__form-group">
              <label htmlFor="nurse-pref-lang" className="nurse-settings__label">
                Interface Language
                <span className="nurse-settings__label-note">(System Default)</span>
              </label>
              <select
                id="nurse-pref-lang"
                className="nurse-settings__select"
                value={formData.localization.language}
                disabled
              >
                <option value="en">English (United States / UK)</option>
              </select>
              <p className="nurse-settings__hint">Hospital system operates in standard clinical English.</p>
            </div>

            {/* Date Format */}
            <div className="nurse-settings__form-group">
              <label htmlFor="nurse-pref-date" className="nurse-settings__label">
                Date Format
              </label>
              <select
                id="nurse-pref-date"
                className="nurse-settings__select"
                value={formData.localization.dateFormat}
                onChange={(e) => updateNestedField('localization', 'dateFormat', e.target.value)}
              >
                {SUPPORTED_DATE_FORMATS.map((df) => (
                  <option key={df.value} value={df.value}>
                    {df.label}
                  </option>
                ))}
              </select>
              <p className="nurse-settings__hint">
                Live Preview: <strong>{previewDate}</strong>
              </p>
            </div>

            {/* Time Format */}
            <div className="nurse-settings__form-group">
              <label htmlFor="nurse-pref-time" className="nurse-settings__label">
                Time Format
              </label>
              <select
                id="nurse-pref-time"
                className="nurse-settings__select"
                value={formData.localization.timeFormat}
                onChange={(e) => updateNestedField('localization', 'timeFormat', e.target.value)}
              >
                {SUPPORTED_TIME_FORMATS.map((tf) => (
                  <option key={tf.value} value={tf.value}>
                    {tf.label}
                  </option>
                ))}
              </select>
              <p className="nurse-settings__hint">
                Live Preview: <strong>{previewTime}</strong>
              </p>
            </div>

            {/* Timezone */}
            <div className="nurse-settings__form-group">
              <label htmlFor="nurse-pref-tz" className="nurse-settings__label">
                Clinical Timezone
              </label>
              <select
                id="nurse-pref-tz"
                className="nurse-settings__select"
                value={formData.localization.timezone}
                onChange={(e) => updateNestedField('localization', 'timezone', e.target.value)}
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
              <p className="nurse-settings__hint">Governs all medication admin and vital signs timestamps.</p>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 2. APPEARANCE & DISPLAY SETTINGS */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeSection === 'appearance' && (
        <>
          <div className="nurse-settings__card">
            <div className="nurse-settings__card-header">
              <div className="nurse-settings__card-title">
                <div className="nurse-settings__card-icon nurse-settings__card-icon--violet">
                  <Sun size={20} />
                </div>
                <div>
                  <h3 className="nurse-settings__card-name">Interface Color Theme</h3>
                  <p className="nurse-settings__card-desc">
                    Select your preferred visual mode for the Nursing Care Station.
                  </p>
                </div>
              </div>
            </div>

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
                    High-clarity clinical light interface standardized for Nursing Care Stations.
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#0891b2', fontSize: '0.8rem', fontWeight: 600 }}>
                <CheckCircle2 size={18} />
                <span>Active</span>
              </div>
            </div>
          </div>

          <div className="nurse-settings__card">
            <div className="nurse-settings__card-header">
              <div className="nurse-settings__card-title">
                <div className="nurse-settings__card-icon">
                  <Sliders size={20} />
                </div>
                <div>
                  <h3 className="nurse-settings__card-name">Display Density & Ergonomics</h3>
                  <p className="nurse-settings__card-desc">
                    Adjust information density for wall-mounted stations, tablets, or workstation monitors.
                  </p>
                </div>
              </div>
            </div>

            <div className="nurse-settings__density-options">
              <div
                className={`nurse-settings__density-option ${
                  formData.appearance.displayDensity === 'comfortable'
                    ? 'nurse-settings__density-option--active'
                    : ''
                }`}
                onClick={() => updateNestedField('appearance', 'displayDensity', 'comfortable')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) =>
                  e.key === 'Enter' && updateNestedField('appearance', 'displayDensity', 'comfortable')
                }
              >
                <div className="nurse-settings__density-radio" />
                <div>
                  <span className="nurse-settings__density-text">Comfortable View</span>
                  <p className="nurse-settings__hint" style={{ marginTop: '2px' }}>
                    Standard row heights and spacing. Recommended for touchscreens and tablets.
                  </p>
                </div>
              </div>

              <div
                className={`nurse-settings__density-option ${
                  formData.appearance.displayDensity === 'compact'
                    ? 'nurse-settings__density-option--active'
                    : ''
                }`}
                onClick={() => updateNestedField('appearance', 'displayDensity', 'compact')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) =>
                  e.key === 'Enter' && updateNestedField('appearance', 'displayDensity', 'compact')
                }
              >
                <div className="nurse-settings__density-radio" />
                <div>
                  <span className="nurse-settings__density-text">Compact View</span>
                  <p className="nurse-settings__hint" style={{ marginTop: '2px' }}>
                    Higher row density to view more patients and tasks on a single screen without scrolling.
                  </p>
                </div>
              </div>
            </div>

            <div style={{ marginTop: '1.25rem' }}>
              <div className="nurse-settings__toggle-row">
                <div className="nurse-settings__toggle-info">
                  <div className="nurse-settings__toggle-label">Reduced Motion & Fast Transitions</div>
                  <p className="nurse-settings__toggle-desc">
                    Minimizes animations and transitions for improved system speed on hospital terminal hardware.
                  </p>
                </div>
                <label className="nurse-settings__switch">
                  <input
                    type="checkbox"
                    checked={formData.appearance.reducedMotion}
                    onChange={(e) => updateNestedField('appearance', 'reducedMotion', e.target.checked)}
                  />
                  <span className="nurse-settings__switch-slider" />
                </label>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 3. ALERTS & NOTIFICATIONS */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeSection === 'notifications' && (
        <div className="nurse-settings__card">
          <div className="nurse-settings__card-header">
            <div className="nurse-settings__card-title">
              <div className="nurse-settings__card-icon nurse-settings__card-icon--rose">
                <Bell size={20} />
              </div>
              <div>
                <h3 className="nurse-settings__card-name">Clinical Alerts & Notifications</h3>
                <p className="nurse-settings__card-desc">
                  Manage notifications for assigned ward patients, doctor orders, and task checklists.
                </p>
              </div>
            </div>
          </div>

          <div className="nurse-settings__toggle-list">
            {/* Emergency Alerts (Mandatory) */}
            <div className="nurse-settings__toggle-row">
              <div className="nurse-settings__toggle-info">
                <div className="nurse-settings__toggle-label">
                  <span>Emergency Alerts & Code Blue Call Bells</span>
                  <span className="nurse-settings__mandatory-badge">Mandatory Protocol</span>
                </div>
                <p className="nurse-settings__toggle-desc">
                  Critical patient distress signals, fall alarms, and crash team emergency broadcasts cannot be disabled.
                </p>
              </div>
              <label className="nurse-settings__switch">
                <input type="checkbox" checked disabled />
                <span className="nurse-settings__switch-slider" />
              </label>
            </div>

            {/* Doctor Instructions */}
            <div className="nurse-settings__toggle-row">
              <div className="nurse-settings__toggle-info">
                <div className="nurse-settings__toggle-label">Doctor Instructions & Physician Orders</div>
                <p className="nurse-settings__toggle-desc">
                  Audible and visual banner notifications when an attending physician creates or updates an order.
                </p>
              </div>
              <label className="nurse-settings__switch">
                <input
                  type="checkbox"
                  checked={formData.notifications.doctorInstructions}
                  onChange={(e) => updateNestedField('notifications', 'doctorInstructions', e.target.checked)}
                />
                <span className="nurse-settings__switch-slider" />
              </label>
            </div>

            {/* Assigned Patient Updates */}
            <div className="nurse-settings__toggle-row">
              <div className="nurse-settings__toggle-info">
                <div className="nurse-settings__toggle-label">Assigned Inpatient Status & Ward Bed Updates</div>
                <p className="nurse-settings__toggle-desc">
                  Notifies when patients are transferred to your ward, discharged, or reassigned to your shift.
                </p>
              </div>
              <label className="nurse-settings__switch">
                <input
                  type="checkbox"
                  checked={formData.notifications.assignedPatientUpdates}
                  onChange={(e) =>
                    updateNestedField('notifications', 'assignedPatientUpdates', e.target.checked)
                  }
                />
                <span className="nurse-settings__switch-slider" />
              </label>
            </div>

            {/* Care Task Reminders */}
            <div className="nurse-settings__toggle-row">
              <div className="nurse-settings__toggle-info">
                <div className="nurse-settings__toggle-label">Care Task & Medication Schedule Reminders</div>
                <p className="nurse-settings__toggle-desc">
                  Alerts when scheduled doses, IV flushes, or nursing tasks reach their scheduled administration window.
                </p>
              </div>
              <label className="nurse-settings__switch">
                <input
                  type="checkbox"
                  checked={formData.notifications.careTaskReminders}
                  onChange={(e) => updateNestedField('notifications', 'careTaskReminders', e.target.checked)}
                />
                <span className="nurse-settings__switch-slider" />
              </label>
            </div>

            {/* Shift Handover Reminders */}
            <div className="nurse-settings__toggle-row">
              <div className="nurse-settings__toggle-info">
                <div className="nurse-settings__toggle-label">Shift Handover SBAR Reminders</div>
                <p className="nurse-settings__toggle-desc">
                  Prompts 30 minutes prior to shift end to draft, review, and submit the SBAR handover report.
                </p>
              </div>
              <label className="nurse-settings__switch">
                <input
                  type="checkbox"
                  checked={formData.notifications.shiftHandoverReminders}
                  onChange={(e) =>
                    updateNestedField('notifications', 'shiftHandoverReminders', e.target.checked)
                  }
                />
                <span className="nurse-settings__switch-slider" />
              </label>
            </div>

            {/* General Application Notifications */}
            <div className="nurse-settings__toggle-row">
              <div className="nurse-settings__toggle-info">
                <div className="nurse-settings__toggle-label">General Application & System Notices</div>
                <p className="nurse-settings__toggle-desc">
                  Routine announcements, ward supply alerts, and system maintenance messages.
                </p>
              </div>
              <label className="nurse-settings__switch">
                <input
                  type="checkbox"
                  checked={formData.notifications.generalApplicationNotifications}
                  onChange={(e) =>
                    updateNestedField('notifications', 'generalApplicationNotifications', e.target.checked)
                  }
                />
                <span className="nurse-settings__switch-slider" />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 4. WORKSPACE PREFERENCES */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeSection === 'workspace' && (
        <div className="nurse-settings__card">
          <div className="nurse-settings__card-header">
            <div className="nurse-settings__card-title">
              <div className="nurse-settings__card-icon nurse-settings__card-icon--emerald">
                <Sliders size={20} />
              </div>
              <div>
                <h3 className="nurse-settings__card-name">Station Workspace Defaults</h3>
                <p className="nurse-settings__card-desc">
                  Configure default directory views, patient sorting, and initial landing screen.
                </p>
              </div>
            </div>
          </div>

          <div className="nurse-settings__form-grid">
            {/* Default Landing Tab */}
            <div className="nurse-settings__form-group">
              <label htmlFor="nurse-pref-landing" className="nurse-settings__label">
                Default Landing Module
              </label>
              <select
                id="nurse-pref-landing"
                className="nurse-settings__select"
                value={formData.workspace.defaultLandingTab}
                onChange={(e) => updateNestedField('workspace', 'defaultLandingTab', e.target.value)}
              >
                <option value="dashboard">Station Command Center (Overview)</option>
                <option value="patients">My Patients (Inpatient Ward Directory)</option>
                <option value="vitals">Vitals & Monitoring</option>
                <option value="medications">Medication Administration (eMAR)</option>
                <option value="notes">Nursing Notes & Care Tasks</option>
                <option value="instructions">Doctor Instructions</option>
                <option value="handover">Shift Handover (SBAR)</option>
                <option value="alerts">Emergency Alerts & Call Bell</option>
              </select>
              <p className="nurse-settings__hint">Tab opened automatically whenever you sign into the nursing station.</p>
            </div>

            {/* Default Patient List View */}
            <div className="nurse-settings__form-group">
              <label htmlFor="nurse-pref-list-view" className="nurse-settings__label">
                Default Patient Directory Layout
              </label>
              <select
                id="nurse-pref-list-view"
                className="nurse-settings__select"
                value={formData.workspace.defaultPatientListView}
                onChange={(e) =>
                  updateNestedField('workspace', 'defaultPatientListView', e.target.value)
                }
              >
                <option value="table">Tabular Grid (High Data Density)</option>
                <option value="card">Patient Cards (Bed & Status Focus)</option>
              </select>
              <p className="nurse-settings__hint">Presentation style used when browsing assigned ward inpatients.</p>
            </div>

            {/* Default Patient Sort */}
            <div className="nurse-settings__form-group">
              <label htmlFor="nurse-pref-sort" className="nurse-settings__label">
                Default Patient Sorting Order
              </label>
              <select
                id="nurse-pref-sort"
                className="nurse-settings__select"
                value={formData.workspace.defaultPatientSort}
                onChange={(e) => updateNestedField('workspace', 'defaultPatientSort', e.target.value)}
              >
                <option value="acuity">Acuity / Triage Level (Critical first)</option>
                <option value="room">Room & Bed Number</option>
                <option value="name">Patient Name (Alphabetical)</option>
                <option value="admissionDate">Admission Date (Recent first)</option>
              </select>
              <p className="nurse-settings__hint">Initial sort order applied across ward patient directories.</p>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 5. ACCOUNT & SECURITY SETTINGS */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeSection === 'security' && (
        <>
          <div className="nurse-settings__card">
            <div className="nurse-settings__card-header">
              <div className="nurse-settings__card-title">
                <div className="nurse-settings__card-icon nurse-settings__card-icon--teal">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 className="nurse-settings__card-name">Nurse Profile & Account Verification</h3>
                  <p className="nurse-settings__card-desc">
                    Verified clinical credential details and active staff assignment.
                  </p>
                </div>
              </div>
            </div>

            <div className="nurse-settings__info-list">
              <div className="nurse-settings__info-row">
                <span className="nurse-settings__info-key">Full Name</span>
                <span className="nurse-settings__info-value">
                  {user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Clinical Nurse' : 'Nurse'}
                </span>
              </div>

              <div className="nurse-settings__info-row">
                <span className="nurse-settings__info-key">Email Address</span>
                <span className="nurse-settings__info-value">{user?.email || 'nurse@greendwarf.hospital'}</span>
              </div>

              <div className="nurse-settings__info-row">
                <span className="nurse-settings__info-key">Staff Role</span>
                <span className="nurse-settings__info-value">
                  <span className="nurse-settings__info-badge nurse-settings__info-badge--teal">
                    Registered Staff Nurse (RN)
                  </span>
                </span>
              </div>

              <div className="nurse-settings__info-row">
                <span className="nurse-settings__info-key">Account Status</span>
                <span className="nurse-settings__info-value">
                  <span className="nurse-settings__info-badge nurse-settings__info-badge--green">
                    Active & Credentialed
                  </span>
                </span>
              </div>

              <div className="nurse-settings__info-row">
                <span className="nurse-settings__info-key">Assigned Department</span>
                <span className="nurse-settings__info-value">
                  {user?.department?.name || user?.departmentName || 'General Inpatient Ward'}
                </span>
              </div>
            </div>
          </div>

          <div className="nurse-settings__card">
            <div className="nurse-settings__card-header">
              <div className="nurse-settings__card-title">
                <div className="nurse-settings__card-icon nurse-settings__card-icon--amber">
                  <Key size={20} />
                </div>
                <div>
                  <h3 className="nurse-settings__card-name">Password & Session Security</h3>
                  <p className="nurse-settings__card-desc">
                    Manage login credentials and terminate active sessions across other station terminals.
                  </p>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="nurse-settings__toggle-row">
                <div className="nurse-settings__toggle-info">
                  <div className="nurse-settings__toggle-label">Account Password</div>
                  <p className="nurse-settings__toggle-desc">
                    Regularly updating passwords ensures compliance with hospital security standards.
                  </p>
                </div>
                <button
                  type="button"
                  className="nurse-settings__btn nurse-settings__btn--outline"
                  onClick={() => {
                    setPasswordError('');
                    setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
                    setShowPasswordModal(true);
                  }}
                >
                  <Key size={14} />
                  <span>Change Password</span>
                </button>
              </div>

              <div className="nurse-settings__toggle-row">
                <div className="nurse-settings__toggle-info">
                  <div className="nurse-settings__toggle-label">Sign Out Other Terminal Sessions</div>
                  <p className="nurse-settings__toggle-desc">
                    Revoke all other active logins on mobile tablets or ward nurse station workstations.
                  </p>
                </div>
                <button
                  type="button"
                  className="nurse-settings__btn nurse-settings__btn--danger"
                  onClick={() => setShowRevokeModal(true)}
                >
                  <LogOut size={14} />
                  <span>Revoke Other Sessions</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 6. HOSPITAL & SYSTEM INFO */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeSection === 'system' && (
        <div className="nurse-settings__card">
          <div className="nurse-settings__card-header">
            <div className="nurse-settings__card-title">
              <div className="nurse-settings__card-icon nurse-settings__card-icon--slate">
                <Building2 size={20} />
              </div>
              <div>
                <h3 className="nurse-settings__card-name">Facility & Clinical System Details</h3>
                <p className="nurse-settings__card-desc">
                  Read-only operational and compliance parameters governed by Hospital Administration.
                </p>
              </div>
            </div>
          </div>

          <div className="nurse-settings__about-grid">
            <div className="nurse-settings__about-item">
              <span className="nurse-settings__about-label">Hospital Name</span>
              <span className="nurse-settings__about-value">
                {user?.hospital?.name || 'Green Dwarf Memorial Hospital'}
              </span>
            </div>

            <div className="nurse-settings__about-item">
              <span className="nurse-settings__about-label">Branch / Facility</span>
              <span className="nurse-settings__about-value">
                {user?.branch?.name || 'Main Campus — Central Wing'}
              </span>
            </div>

            <div className="nurse-settings__about-item">
              <span className="nurse-settings__about-label">Station Unit</span>
              <span className="nurse-settings__about-value">Ward 3 — Medical/Surgical Nursing Station</span>
            </div>

            <div className="nurse-settings__about-item">
              <span className="nurse-settings__about-label">Software Release</span>
              <span className="nurse-settings__about-value">HMS v2.4.0 Clinical Care Edition</span>
            </div>

            <div className="nurse-settings__about-item">
              <span className="nurse-settings__about-label">Compliance Protocols</span>
              <span className="nurse-settings__about-value">NABH, HIPAA & ISO 27799 Compliant</span>
            </div>

            <div className="nurse-settings__about-item">
              <span className="nurse-settings__about-label">Audit Logging</span>
              <span className="nurse-settings__about-value">Continuous Immutable Audit Trail Active</span>
            </div>
          </div>

          <div
            style={{
              marginTop: '1.25rem',
              padding: '1rem',
              background: '#f8fafc',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              fontSize: '0.82rem',
              color: '#64748b',
              lineHeight: 1.5,
            }}
          >
            <strong>Note for Nursing Personnel:</strong> Hospital-wide clinical safety rules, emergency protocol
            thresholds, and ward bed allocations are managed directly by Nursing Administration and Hospital IT.
            To request changes to ward assignments or operational policies, contact your Charge Nurse or Hospital
            Administration.
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* CHANGE PASSWORD MODAL */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {showPasswordModal && (
        <div className="nurse-settings__modal-backdrop" onClick={() => setShowPasswordModal(false)}>
          <div className="nurse-settings__modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="nurse-settings__modal-header">
              <div>
                <h3 className="nurse-settings__modal-title">Change Account Password</h3>
                <p className="nurse-settings__modal-subtitle">
                  Ensure your password meets hospital clinical security guidelines.
                </p>
              </div>
              <button
                type="button"
                className="nurse-settings__modal-close"
                onClick={() => setShowPasswordModal(false)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handlePasswordSubmit} className="nurse-settings__modal-form">
              {passwordError && (
                <div className="nurse-settings__form-error">
                  <AlertCircle size={16} />
                  <span>{passwordError}</span>
                </div>
              )}

              {/* Current Password */}
              <div className="nurse-settings__form-group">
                <label className="nurse-settings__label">Current Password</label>
                <div className="nurse-settings__password-field">
                  <input
                    type={showPassword.current ? 'text' : 'password'}
                    className="nurse-settings__input"
                    value={passwordForm.currentPassword}
                    onChange={(e) =>
                      setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))
                    }
                    required
                  />
                  <button
                    type="button"
                    className="nurse-settings__password-toggle"
                    onClick={() => setShowPassword((p) => ({ ...p, current: !p.current }))}
                    aria-label="Toggle password visibility"
                  >
                    {showPassword.current ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div className="nurse-settings__form-group">
                <label className="nurse-settings__label">New Password</label>
                <div className="nurse-settings__password-field">
                  <input
                    type={showPassword.new ? 'text' : 'password'}
                    className="nurse-settings__input"
                    value={passwordForm.newPassword}
                    onChange={(e) =>
                      setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
                    }
                    placeholder="Min. 8 characters"
                    required
                  />
                  <button
                    type="button"
                    className="nurse-settings__password-toggle"
                    onClick={() => setShowPassword((p) => ({ ...p, new: !p.new }))}
                    aria-label="Toggle password visibility"
                  >
                    {showPassword.new ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div className="nurse-settings__form-group">
                <label className="nurse-settings__label">Confirm New Password</label>
                <div className="nurse-settings__password-field">
                  <input
                    type={showPassword.confirm ? 'text' : 'password'}
                    className="nurse-settings__input"
                    value={passwordForm.confirmPassword}
                    onChange={(e) =>
                      setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
                    }
                    required
                  />
                  <button
                    type="button"
                    className="nurse-settings__password-toggle"
                    onClick={() => setShowPassword((p) => ({ ...p, confirm: !p.confirm }))}
                    aria-label="Toggle password visibility"
                  >
                    {showPassword.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="nurse-settings__modal-actions">
                <button
                  type="button"
                  className="nurse-settings__btn nurse-settings__btn--outline"
                  onClick={() => setShowPasswordModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="nurse-settings__btn nurse-settings__btn--primary"
                  disabled={passwordSaving}
                >
                  {passwordSaving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* REVOKE SESSIONS CONFIRMATION MODAL */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {showRevokeModal && (
        <div className="nurse-settings__modal-backdrop" onClick={() => setShowRevokeModal(false)}>
          <div className="nurse-settings__modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="nurse-settings__modal-header">
              <div>
                <h3 className="nurse-settings__modal-title">Sign Out of Other Devices?</h3>
                <p className="nurse-settings__modal-subtitle">
                  This will immediately terminate all active sessions except your current workstation.
                </p>
              </div>
              <button
                type="button"
                className="nurse-settings__modal-close"
                onClick={() => setShowRevokeModal(false)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.5, margin: '0 0 1rem 0' }}>
              Any other tablet, mobile app, or nursing station workstation where you are signed in will require
              logging in again with your credentials.
            </p>

            <div className="nurse-settings__modal-actions">
              <button
                type="button"
                className="nurse-settings__btn nurse-settings__btn--outline"
                onClick={() => setShowRevokeModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="nurse-settings__btn nurse-settings__btn--danger"
                onClick={handleRevokeSessions}
                disabled={revoking}
              >
                {revoking ? 'Revoking...' : 'Yes, Revoke Other Sessions'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* RESET PREFERENCES CONFIRMATION MODAL */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {showResetModal && (
        <div className="nurse-settings__modal-backdrop" onClick={() => setShowResetModal(false)}>
          <div className="nurse-settings__modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="nurse-settings__modal-header">
              <div>
                <h3 className="nurse-settings__modal-title">Reset to Default Settings?</h3>
                <p className="nurse-settings__modal-subtitle">
                  Restore all station and appearance preferences to hospital system defaults.
                </p>
              </div>
              <button
                type="button"
                className="nurse-settings__modal-close"
                onClick={() => setShowResetModal(false)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.5, margin: '0 0 1rem 0' }}>
              Your custom theme, display density, notification toggles, and patient list sorting options will be
              restored to clean system defaults. Hospital clinical data and patient records will not be altered.
            </p>

            <div className="nurse-settings__modal-actions">
              <button
                type="button"
                className="nurse-settings__btn nurse-settings__btn--outline"
                onClick={() => setShowResetModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="nurse-settings__btn nurse-settings__btn--primary"
                onClick={handleResetToDefaults}
                disabled={resetting}
              >
                {resetting ? 'Resetting...' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
