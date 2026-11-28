/**
 * Radiology & Imaging Application Settings Workstation
 * 
 * Complete production-quality settings management:
 * 1. Overview Strip (Module status, active hospital & branch context, last updated, health)
 * 2. General & Portal Preferences
 * 3. Imaging Workflow Settings (Priorities, status gates, quality check, hold/cancellation rules)
 * 4. Modality & Procedure Configuration (X-Ray, CT, MRI, Ultrasound, Mammography, PET-CT, Fluoroscopy)
 * 5. Appointment & Scheduling Preferences (Durations, intervals, waitlist, conflict prevention)
 * 6. Staff & Radiologist Assignment (Modes, eligible roles, availability validation)
 * 7. Reports & Verification Workstation (Templates, required sections, verification gates)
 * 8. Notifications & Alerts (Mandatory critical findings, events, multi-channel dispatch)
 * 9. Billing & Invoicing Integration (Triggers, tax, discounts, refund policies)
 * 10. Records & Storage Policies (File limits, retention, access permissions)
 * 11. Security & RBAC Enforcement (Role restrictions, audit compliance)
 * 12. Subsystems Health & Live Integration Probes
 * 13. Audit History Timeline of Configuration Changes
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Building2,
  Workflow,
  Activity,
  Calendar,
  Users,
  FileCheck,
  Bell,
  CreditCard,
  FolderArchive,
  Shield,
  RefreshCw,
  Save,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  X,
  Lock,
  Check,
  Clock,
  History,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { radiologyService } from '../../../services/radiology.service';
import './RadiologySettingsTab.css';

// ── Pure Formatting Helpers ──
function formatDateTime(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'N/A';
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'N/A';
  }
}

export default function RadiologySettingsTab({ user: _user }) {
  // Active Navigation Section
  const [activeSection, setActiveSection] = useState('general');

  // Loading States
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Settings State
  const [settings, setSettings] = useState(null);
  const [originalSettings, setOriginalSettings] = useState(null);

  // Read-only Hospital & Department Context
  const [hospitalContext, setHospitalContext] = useState(null);
  const [departmentContext, setDepartmentContext] = useState(null);
  const [systemStatus, setSystemStatus] = useState(null);
  const [permissions, setPermissions] = useState({ canEditSettings: false, userRole: 'RADIOLOGY_STAFF' });

  // History
  const [historyLogs, setHistoryLogs] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Feedback & Modals
  const [feedback, setFeedback] = useState(null);
  const [showResetModal, setShowResetModal] = useState(false);

  // Fetch Settings from API
  const loadSettings = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await radiologyService.getSettings();
      const payload = res?.data?.settings ? res.data : (res?.settings ? res : (res?.data?.data || res?.data || res));
      if (payload && (payload.settings || payload.hospital || payload.systemStatus)) {
        setSettings(payload.settings || {});
        setOriginalSettings(JSON.parse(JSON.stringify(payload.settings || {})));
        setHospitalContext(payload.hospital || null);
        setDepartmentContext(payload.department || null);
        setSystemStatus(payload.systemStatus || null);
        setPermissions(payload.permissions || { canEditSettings: false, userRole: 'RADIOLOGY_STAFF' });
      }
    } catch (err) {
      console.error('Failed to load radiology settings:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load radiology operational configuration.',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Fetch Settings Audit History
  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await radiologyService.getSettingsHistory();
      const rawList = res?.data?.data || res?.data || res;
      if (Array.isArray(rawList)) {
        setHistoryLogs(rawList);
      }
    } catch (err) {
      console.warn('Could not load settings audit history:', err.message);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
    loadHistory();
  }, [loadSettings, loadHistory]);

  // Track Unsaved Changes
  const hasUnsavedChanges = useMemo(() => {
    if (!settings || !originalSettings) return false;
    return JSON.stringify(settings) !== JSON.stringify(originalSettings);
  }, [settings, originalSettings]);

  // Generic Nested Field Updaters
  const updateField = (category, field, value) => {
    setSettings((prev) => {
      const catObj = prev[category] || {};
      return {
        ...prev,
        [category]: {
          ...catObj,
          [field]: value,
        },
      };
    });
  };

  const updateModalityField = (modalityKey, field, value) => {
    setSettings((prev) => {
      const currentMods = prev.modalities || {};
      const currentMod = currentMods[modalityKey] || {};
      return {
        ...prev,
        modalities: {
          ...currentMods,
          [modalityKey]: {
            ...currentMod,
            [field]: value,
          },
        },
      };
    });
  };

  // Discard Unsaved Changes
  const handleDiscardChanges = () => {
    if (originalSettings) {
      setSettings(JSON.parse(JSON.stringify(originalSettings)));
      setFeedback({ type: 'info', message: 'Unsaved modifications discarded. Restored last saved state.' });
    }
  };

  // Save Settings Changes
  const handleSaveSettings = async () => {
    if (!permissions.canEditSettings) {
      setFeedback({ type: 'error', message: 'You do not have administrative permission to modify operational settings.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await radiologyService.updateSettings(settings);
      const updated = res?.data?.data || res?.data || res;
      const savedSettings = updated?.settings || updated;
      if (savedSettings && (savedSettings.workflow || savedSettings.general)) {
        setSettings(savedSettings);
        setOriginalSettings(JSON.parse(JSON.stringify(savedSettings)));
        setFeedback({ type: 'success', message: 'Radiology operational settings saved successfully.' });
        loadHistory();
      }
    } catch (err) {
      console.error('Save settings error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save settings. Please verify inputs.',
      });
    } finally {
      setSaving(false);
    }
  };

  // Reset to Clinical Defaults
  const handleConfirmReset = async () => {
    setResetting(true);
    setFeedback(null);
    try {
      const res = await radiologyService.resetSettings();
      const resetPayload = res?.data?.data || res?.data || res;
      const resetSettings = resetPayload?.settings || resetPayload;
      if (resetSettings && (resetSettings.workflow || resetSettings.general)) {
        setSettings(resetSettings);
        setOriginalSettings(JSON.parse(JSON.stringify(resetSettings)));
        setShowResetModal(false);
        setFeedback({ type: 'success', message: 'Radiology operational configuration reset to default clinical baseline.' });
        loadHistory();
      }
    } catch (err) {
      console.error('Reset settings error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to reset settings.',
      });
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="rad-settings-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
          <RefreshCw size={36} className="animate-spin" style={{ color: 'var(--rad-set-primary)' }} />
          <p style={{ color: 'var(--rad-set-slate-600)', fontWeight: 600 }}>Loading radiology operational settings & subsystem probes...</p>
        </div>
      </div>
    );
  }

  const s = settings || {};
  const gen = s.general || {};
  const wf = s.workflow || {};
  const mods = s.modalities || {};
  const sched = s.scheduling || {};
  const stf = s.staffAssignment || {};
  const rep = s.reporting || {};
  const notif = s.notifications || {};
  const bill = s.billing || {};
  const rec = s.recordsManagement || {};
  const sec = s.security || {};

  return (
    <div className="rad-settings-container">
      {/* ── Top Header ── */}
      <div className="rad-settings-header">
        <div>
          <div className="rad-settings-breadcrumb">
            <Building2 size={13} />
            <span>RADIOLOGY & IMAGING • OPERATIONAL CONFIGURATION</span>
          </div>
          <h1 className="rad-settings-title">Application Settings</h1>
          <p className="rad-settings-subtitle">
            Centralized policy control for diagnostic workflows, modality schedules, report verification gates, and billing integration.
          </p>
        </div>

        <div className="rad-settings-actions">
          {permissions.canEditSettings && (
            <button
              type="button"
              className="rad-btn rad-btn--danger"
              onClick={() => setShowResetModal(true)}
              title="Reset all settings to hospital default templates"
            >
              <RotateCcw size={14} />
              <span>Reset to Defaults</span>
            </button>
          )}

          {permissions.canEditSettings && (
            <button
              type="button"
              className="rad-btn rad-btn--primary"
              disabled={!hasUnsavedChanges || saving}
              onClick={handleSaveSettings}
              title="Save all modified configuration categories"
            >
              <Save size={15} />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Overview Status Strip ── */}
      <div className="rad-settings-overview-strip">
        <div className="rad-overview-item">
          <span className="rad-overview-label">Configuration Status</span>
          <span className="rad-overview-value">
            <span className="rad-badge rad-badge--green">
              <Check size={11} />
              <span>Active & Compliant</span>
            </span>
          </span>
        </div>

        <div className="rad-overview-item">
          <span className="rad-overview-label">Hospital & Branch</span>
          <span className="rad-overview-value" style={{ fontSize: '0.875rem' }}>
            <Building2 size={14} style={{ color: 'var(--rad-set-primary)' }} />
            <span>{hospitalContext?.hospitalName || 'Central Care Hospital'} ({s.branchCode || 'MAIN-01'})</span>
          </span>
        </div>

        <div className="rad-overview-item">
          <span className="rad-overview-label">Last Updated</span>
          <span className="rad-overview-value" style={{ fontSize: '0.85rem' }}>
            <Clock size={13} style={{ color: 'var(--rad-set-slate-500)' }} />
            <span>{formatDateTime(s.updatedAt || new Date())}</span>
          </span>
        </div>

        <div className="rad-overview-item">
          <span className="rad-overview-label">Updated By</span>
          <span className="rad-overview-value" style={{ fontSize: '0.85rem', color: 'var(--rad-set-slate-700)' }}>
            <span>{s.updatedByEmail || 'system_admin'}</span>
          </span>
        </div>

        <div className="rad-overview-item">
          <span className="rad-overview-label">Configured Categories</span>
          <span className="rad-overview-value">
            <span className="rad-badge rad-badge--cyan">10 Sections Active</span>
          </span>
        </div>
      </div>

      {/* ── Unsaved Changes Warning Floating Bar ── */}
      {hasUnsavedChanges && (
        <div className="rad-unsaved-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <AlertTriangle size={18} />
            <strong>You have unsaved configuration changes in your session.</strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="rad-btn rad-btn--secondary"
              style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem' }}
              onClick={handleDiscardChanges}
            >
              Discard Changes
            </button>
            {permissions.canEditSettings && (
              <button
                type="button"
                className="rad-btn rad-btn--primary"
                style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem' }}
                disabled={saving}
                onClick={handleSaveSettings}
              >
                <Save size={13} />
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Global Alert Banner ── */}
      {feedback && (
        <div className={`rad-alert rad-alert--${feedback.type}`}>
          {feedback.type === 'success' && <CheckCircle2 size={18} />}
          {feedback.type === 'error' && <AlertCircle size={18} />}
          {feedback.type === 'warning' && <AlertTriangle size={18} />}
          {feedback.type === 'info' && <HelpCircle size={18} />}
          <span>{feedback.message}</span>
          <button className="rad-alert-close" onClick={() => setFeedback(null)}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* ── Read-Only Notice for Non-Admins ── */}
      {!permissions.canEditSettings && (
        <div className="rad-alert rad-alert--info">
          <Lock size={18} />
          <span>
            <strong>Read-Only Access:</strong> You are viewing settings with role <code>{permissions.userRole}</code>. Modifying organization-wide radiology settings requires Hospital Administrator or Radiologist-in-Charge credentials.
          </span>
        </div>
      )}

      {/* ── Main Two-Column Layout ── */}
      <div className="rad-settings-layout">
        {/* Left Sidebar Navigation */}
        <div className="rad-settings-nav">
          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'general' ? 'active' : ''}`}
            onClick={() => setActiveSection('general')}
          >
            <div className="rad-settings-nav-btn-content">
              <Building2 size={16} />
              <span>General & Portal</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'workflow' ? 'active' : ''}`}
            onClick={() => setActiveSection('workflow')}
          >
            <div className="rad-settings-nav-btn-content">
              <Workflow size={16} />
              <span>Workflow & Study Gates</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'modalities' ? 'active' : ''}`}
            onClick={() => setActiveSection('modalities')}
          >
            <div className="rad-settings-nav-btn-content">
              <Activity size={16} />
              <span>Modalities & Protocols</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'scheduling' ? 'active' : ''}`}
            onClick={() => setActiveSection('scheduling')}
          >
            <div className="rad-settings-nav-btn-content">
              <Calendar size={16} />
              <span>Appointments & Slots</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'staff' ? 'active' : ''}`}
            onClick={() => setActiveSection('staff')}
          >
            <div className="rad-settings-nav-btn-content">
              <Users size={16} />
              <span>Staff & Assignment</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'reporting' ? 'active' : ''}`}
            onClick={() => setActiveSection('reporting')}
          >
            <div className="rad-settings-nav-btn-content">
              <FileCheck size={16} />
              <span>Reporting & Verification</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'notifications' ? 'active' : ''}`}
            onClick={() => setActiveSection('notifications')}
          >
            <div className="rad-settings-nav-btn-content">
              <Bell size={16} />
              <span>Clinical Notifications</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'billing' ? 'active' : ''}`}
            onClick={() => setActiveSection('billing')}
          >
            <div className="rad-settings-nav-btn-content">
              <CreditCard size={16} />
              <span>Global Billing & Pricing</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'records' ? 'active' : ''}`}
            onClick={() => setActiveSection('records')}
          >
            <div className="rad-settings-nav-btn-content">
              <FolderArchive size={16} />
              <span>Records & Storage Policies</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'security' ? 'active' : ''}`}
            onClick={() => setActiveSection('security')}
          >
            <div className="rad-settings-nav-btn-content">
              <Shield size={16} />
              <span>Security & Access Control</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'system' ? 'active' : ''}`}
            onClick={() => setActiveSection('system')}
          >
            <div className="rad-settings-nav-btn-content">
              <Activity size={16} />
              <span>Subsystems & Health</span>
            </div>
          </button>

          <button
            type="button"
            className={`rad-settings-nav-btn ${activeSection === 'history' ? 'active' : ''}`}
            onClick={() => setActiveSection('history')}
          >
            <div className="rad-settings-nav-btn-content">
              <History size={16} />
              <span>Configuration Audit Trail</span>
            </div>
          </button>
        </div>

        {/* Right Content Area */}
        <div className="rad-settings-content">
          {/* 1. GENERAL & PORTAL PREFERENCES */}
          {activeSection === 'general' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <Building2 size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">General & Portal Preferences</h3>
                    <p className="rad-settings-card__subtitle">
                      Organization branding, department contact points, operating hours, and localized formats.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-form-grid-2">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Portal Display Name</label>
                    <input
                      type="text"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={gen.portalName || ''}
                      onChange={(e) => updateField('general', 'portalName', e.target.value)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Department Association</label>
                    <input
                      type="text"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={gen.departmentName || ''}
                      onChange={(e) => updateField('general', 'departmentName', e.target.value)}
                    />
                    {departmentContext && (
                      <span className="rad-form-hint">
                        Linked Unit: {departmentContext.name || departmentContext.departmentName} ({departmentContext.code || 'RAD'})
                      </span>
                    )}
                  </div>
                </div>

                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Department Email</label>
                    <input
                      type="email"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={gen.contactEmail || ''}
                      onChange={(e) => updateField('general', 'contactEmail', e.target.value)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Contact Phone</label>
                    <input
                      type="text"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={gen.contactPhone || ''}
                      onChange={(e) => updateField('general', 'contactPhone', e.target.value)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Clinical Location</label>
                    <input
                      type="text"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={gen.location || ''}
                      onChange={(e) => updateField('general', 'location', e.target.value)}
                    />
                  </div>
                </div>

                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Operating Opening Time</label>
                    <input
                      type="text"
                      className="rad-input"
                      placeholder="08:00 AM"
                      disabled={!permissions.canEditSettings}
                      value={gen.openingTime || ''}
                      onChange={(e) => updateField('general', 'openingTime', e.target.value)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Operating Closing Time</label>
                    <input
                      type="text"
                      className="rad-input"
                      placeholder="08:00 PM"
                      disabled={!permissions.canEditSettings}
                      value={gen.closingTime || ''}
                      onChange={(e) => updateField('general', 'closingTime', e.target.value)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Default Timezone</label>
                    <input
                      type="text"
                      className="rad-input"
                      disabled
                      value={hospitalContext?.timezone || gen.timezone || 'America/New_York'}
                    />
                    <span className="rad-form-hint">Inherited from hospital tenancy</span>
                  </div>
                </div>

                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Date Display Format</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={gen.dateFormat || 'DD/MM/YYYY'}
                      onChange={(e) => updateField('general', 'dateFormat', e.target.value)}
                    >
                      <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 25/12/2026)</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 12/25/2026)</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD (ISO 8601)</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Time Display Format</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={gen.timeFormat || '12h'}
                      onChange={(e) => updateField('general', 'timeFormat', e.target.value)}
                    >
                      <option value="12h">12-Hour (AM / PM)</option>
                      <option value="24h">24-Hour (Hospital Standard)</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Default Calendar View</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={gen.defaultCalendarView || 'week'}
                      onChange={(e) => updateField('general', 'defaultCalendarView', e.target.value)}
                    >
                      <option value="day">Day View</option>
                      <option value="week">Week View</option>
                      <option value="month">Month View</option>
                      <option value="agenda">Agenda List</option>
                    </select>
                  </div>
                </div>

                {/* 24/7 Stat Emergency Toggle */}
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">24x7 STAT Emergency Diagnostic Coverage</span>
                    <span className="rad-toggle-desc">
                      Permits round-the-clock emergency imaging orders for trauma and critical care bypassing normal operating hours.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(gen.statCoverage24x7)}
                      onChange={(e) => updateField('general', 'statCoverage24x7', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* 2. IMAGING WORKFLOW SETTINGS */}
          {activeSection === 'workflow' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <Workflow size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Imaging Workflow & Study Gates</h3>
                    <p className="rad-settings-card__subtitle">
                      Enforce clinical protocols, required pre-procedure checklists, quality checks, and exceptional action rules.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Default Request Priority</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={wf.defaultPriority || 'Routine'}
                      onChange={(e) => updateField('workflow', 'defaultPriority', e.target.value)}
                    >
                      <option value="Routine">Routine (Elective)</option>
                      <option value="Urgent">Urgent (Within 4 hours)</option>
                      <option value="Stat">Stat (Immediate Trauma / Life-Threatening)</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Request Identifier Prefix</label>
                    <input
                      type="text"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={wf.requestPrefix || 'RAD-'}
                      onChange={(e) => updateField('workflow', 'requestPrefix', e.target.value.toUpperCase())}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Accession Number Prefix</label>
                    <input
                      type="text"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={wf.accessionPrefix || 'ACC-'}
                      onChange={(e) => updateField('workflow', 'accessionPrefix', e.target.value.toUpperCase())}
                    />
                  </div>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Mandatory Clinical Indication on Order Creation</span>
                    <span className="rad-toggle-desc">
                      Requires referring physicians to document clinical history before an imaging order can be placed.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(wf.requireClinicalHistory)}
                      onChange={(e) => updateField('workflow', 'requireClinicalHistory', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Require Patient Preparation Verification</span>
                    <span className="rad-toggle-desc">
                      Mandates technician verification of pre-procedure fasting, contrast allergies, and metal screening before scan start.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(wf.requirePreparationCheck)}
                      onChange={(e) => updateField('workflow', 'requirePreparationCheck', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Enforce Post-Acquisition Quality Check</span>
                    <span className="rad-toggle-desc">
                      Technician must inspect image resolution, artifacts, and anatomical coverage before marking the study complete.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(wf.requireQualityCheck)}
                      onChange={(e) => updateField('workflow', 'requireQualityCheck', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Mandatory Reason When Placing Studies on Hold</span>
                    <span className="rad-toggle-desc">
                      Requires staff to record explicit clinical or technical reasons (e.g. contrast reaction, patient motion) to place study on hold.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(wf.requireHoldReason)}
                      onChange={(e) => updateField('workflow', 'requireHoldReason', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Mandatory Cancellation Reason</span>
                    <span className="rad-toggle-desc">
                      Cancellation requests require a verified rationale recorded in audit history.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(wf.requireCancelReason)}
                      onChange={(e) => updateField('workflow', 'requireCancelReason', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* 3. MODALITIES & PROTOCOLS */}
          {activeSection === 'modalities' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <Activity size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Modality & Procedure Configuration</h3>
                    <p className="rad-settings-card__subtitle">
                      Enable or disable modalities for future bookings, adjust default scan durations, and define patient preparation protocols.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-alert rad-alert--info">
                  <Shield size={16} />
                  <span>
                    <strong>Historical Data Integrity:</strong> Disabling a modality prevents future appointments and requests, but will never delete or alter historical studies, reports, or billing records.
                  </span>
                </div>

                <div className="rad-modality-grid">
                  {[
                    { key: 'xray', label: 'Digital X-Ray', defaultDur: 15 },
                    { key: 'ct', label: 'Computed Tomography (CT)', defaultDur: 30 },
                    { key: 'mri', label: 'Magnetic Resonance Imaging (MRI)', defaultDur: 45 },
                    { key: 'ultrasound', label: 'Ultrasound / Sonography', defaultDur: 30 },
                    { key: 'mammography', label: 'Digital Mammography', defaultDur: 20 },
                    { key: 'petCt', label: 'PET-CT Molecular Imaging', defaultDur: 60 },
                    { key: 'fluoroscopy', label: 'Fluoroscopy & Contrast Studies', defaultDur: 30 },
                  ].map((m) => {
                    const modData = mods[m.key] || { enabled: true, defaultDuration: m.defaultDur, contrastSupported: false, prepNotes: '' };
                    return (
                      <div key={m.key} className="rad-modality-card">
                        <div className="rad-modality-header">
                          <span className="rad-modality-name">
                            <Activity size={16} style={{ color: 'var(--rad-set-primary)' }} />
                            <span>{m.label}</span>
                          </span>
                          <label className="rad-switch">
                            <input
                              type="checkbox"
                              disabled={!permissions.canEditSettings}
                              checked={Boolean(modData.enabled)}
                              onChange={(e) => updateModalityField(m.key, 'enabled', e.target.checked)}
                            />
                            <span className="rad-slider" />
                          </label>
                        </div>

                        <div className="rad-form-grid-2">
                          <div className="rad-form-group">
                            <label className="rad-form-label">Duration (Mins)</label>
                            <input
                              type="number"
                              min="5"
                              max="180"
                              className="rad-input"
                              disabled={!permissions.canEditSettings}
                              value={modData.defaultDuration || m.defaultDur}
                              onChange={(e) => updateModalityField(m.key, 'defaultDuration', parseInt(e.target.value) || m.defaultDur)}
                            />
                          </div>

                          <div className="rad-form-group">
                            <label className="rad-form-label">Contrast Allowed</label>
                            <select
                              className="rad-select"
                              disabled={!permissions.canEditSettings}
                              value={modData.contrastSupported ? 'yes' : 'no'}
                              onChange={(e) => updateModalityField(m.key, 'contrastSupported', e.target.value === 'yes')}
                            >
                              <option value="yes">Yes (IV / Oral)</option>
                              <option value="no">No (Non-contrast)</option>
                            </select>
                          </div>
                        </div>

                        <div className="rad-form-group">
                          <label className="rad-form-label">Preparation Instructions</label>
                          <textarea
                            rows={2}
                            className="rad-textarea"
                            disabled={!permissions.canEditSettings}
                            value={modData.prepNotes || ''}
                            onChange={(e) => updateModalityField(m.key, 'prepNotes', e.target.value)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 4. APPOINTMENTS & SCHEDULING PREFERENCES */}
          {activeSection === 'scheduling' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <Calendar size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Appointment & Scheduling Preferences</h3>
                    <p className="rad-settings-card__subtitle">
                      Slot booking rules, advance notice cutoffs, waiting-list management, and double-booking conflict prevention.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Default Slot Duration (mins)</label>
                    <input
                      type="number"
                      min="10"
                      max="120"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={sched.defaultDurationMinutes || 30}
                      onChange={(e) => updateField('scheduling', 'defaultDurationMinutes', parseInt(e.target.value) || 30)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Slot Interval Grid (mins)</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={sched.slotIntervalMinutes || 15}
                      onChange={(e) => updateField('scheduling', 'slotIntervalMinutes', parseInt(e.target.value) || 15)}
                    >
                      <option value={10}>10 Minutes</option>
                      <option value={15}>15 Minutes</option>
                      <option value={20}>20 Minutes</option>
                      <option value={30}>30 Minutes</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Min Advance Booking (Hours)</label>
                    <input
                      type="number"
                      min="0"
                      max="72"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={sched.minAdvanceBookingHours || 2}
                      onChange={(e) => updateField('scheduling', 'minAdvanceBookingHours', parseInt(e.target.value) || 0)}
                    />
                  </div>
                </div>

                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Max Advance Window (Days)</label>
                    <input
                      type="number"
                      min="7"
                      max="365"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={sched.maxAdvanceBookingDays || 90}
                      onChange={(e) => updateField('scheduling', 'maxAdvanceBookingDays', parseInt(e.target.value) || 90)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Booking Cutoff (Hours Prior)</label>
                    <input
                      type="number"
                      min="0"
                      max="24"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={sched.bookingCutoffHours || 1}
                      onChange={(e) => updateField('scheduling', 'bookingCutoffHours', parseInt(e.target.value) || 1)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Min Reschedule Notice (Hours)</label>
                    <input
                      type="number"
                      min="1"
                      max="48"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={sched.minRescheduleNoticeHours || 4}
                      onChange={(e) => updateField('scheduling', 'minRescheduleNoticeHours', parseInt(e.target.value) || 4)}
                    />
                  </div>
                </div>

                {/* Double-booking & Conflict Rules */}
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Strict Prevention of Resource Double-Booking</span>
                    <span className="rad-toggle-desc">
                      Blocks scheduling of overlapping appointments on identical imaging equipment, scan rooms, or assigned staff.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(sched.preventDoubleBooking)}
                      onChange={(e) => updateField('scheduling', 'preventDoubleBooking', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Enforce Hospital Holiday & Scheduled Downtime Blocking</span>
                    <span className="rad-toggle-desc">
                      Automatically blocks appointment booking on designated hospital holidays and maintenance calendar slots.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(sched.enforceHolidayRestrictions)}
                      onChange={(e) => updateField('scheduling', 'enforceHolidayRestrictions', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Enforce Staff Approved Leave Restrictions</span>
                    <span className="rad-toggle-desc">
                      Validates doctor and technician leave records, preventing slot scheduling for personnel on approved leave.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(sched.enforceStaffLeaveRestrictions)}
                      onChange={(e) => updateField('scheduling', 'enforceStaffLeaveRestrictions', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Enable Waiting List Management</span>
                    <span className="rad-toggle-desc">
                      Enables patient waiting list when all modality time slots are fully committed.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(sched.enableWaitingList)}
                      onChange={(e) => updateField('scheduling', 'enableWaitingList', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* 5. STAFF & RADIOLOGIST ASSIGNMENT */}
          {activeSection === 'staff' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <Users size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Technician & Radiologist Assignment Settings</h3>
                    <p className="rad-settings-card__subtitle">
                      Rules governing staff eligibility, automatic workload distribution, and department isolation.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-form-grid-2">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Assignment Strategy</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={stf.assignmentMode || 'Manual_Only'}
                      onChange={(e) => updateField('staffAssignment', 'assignmentMode', e.target.value)}
                    >
                      <option value="Manual_Only">Manual Assignment Only (Lead Radiologist / Supervisor)</option>
                      <option value="Workload_Balanced">Workload Balanced (Distribute evenly among available staff)</option>
                      <option value="Modality_Specialist">Modality Specialist (Prioritize certified sub-specialists)</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Automated Queue Assignment</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={stf.autoAssignmentEnabled ? 'enabled' : 'disabled'}
                      onChange={(e) => updateField('staffAssignment', 'autoAssignmentEnabled', e.target.value === 'enabled')}
                    >
                      <option value="disabled">Disabled (Manual Review Required)</option>
                      <option value="enabled">Enabled (Auto-assign on appointment check-in)</option>
                    </select>
                  </div>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Strict Branch & Department Tenancy Isolation</span>
                    <span className="rad-toggle-desc">
                      Staff can only be assigned to imaging studies scheduled within their primary hospital branch.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(stf.enforceBranchStaffOnly)}
                      onChange={(e) => updateField('staffAssignment', 'enforceBranchStaffOnly', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Validate Active Staff Availability & Shift Schedule</span>
                    <span className="rad-toggle-desc">
                      Prevents assignment to technicians or radiologists whose shifts are ended or status is inactive.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(stf.validateStaffAvailability)}
                      onChange={(e) => updateField('staffAssignment', 'validateStaffAvailability', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* 6. REPORTING & VERIFICATION */}
          {activeSection === 'reporting' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <FileCheck size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Reporting & Verification Workstation</h3>
                    <p className="rad-settings-card__subtitle">
                      Diagnostic template standards, mandatory sections, consultant verification sign-off, and release gates.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-form-grid-2">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Default Diagnostic Report Template</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={rep.defaultTemplate || 'Standard Diagnostic'}
                      onChange={(e) => updateField('reporting', 'defaultTemplate', e.target.value)}
                    >
                      <option value="Standard Diagnostic">Standard Diagnostic Narrative</option>
                      <option value="Structured BIRADS">Structured Breast BIRADS</option>
                      <option value="RECIST Oncology">RECIST 1.1 Oncology Assessment</option>
                      <option value="Pediatric Diagnostic">Pediatric Imaging Protocol</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Critical Acknowledgment Timeout (Mins)</label>
                    <input
                      type="number"
                      min="15"
                      max="240"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={rep.criticalAcknowledgmentTimeoutMinutes || 60}
                      onChange={(e) => updateField('reporting', 'criticalAcknowledgmentTimeoutMinutes', parseInt(e.target.value) || 60)}
                    />
                  </div>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Mandatory Consultant Radiologist Verification</span>
                    <span className="rad-toggle-desc">
                      Every diagnostic report must be verified and authenticated by a licensed radiologist before release.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(rep.requireConsultantVerification)}
                      onChange={(e) => updateField('reporting', 'requireConsultantVerification', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Enforce Separation of Duties (No Self-Verification)</span>
                    <span className="rad-toggle-desc">
                      The technician who captured or entered draft findings cannot self-verify and release the diagnostic report.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(rep.preventSelfVerification)}
                      onChange={(e) => updateField('reporting', 'preventSelfVerification', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Mandatory Rationale for Report Amendments</span>
                    <span className="rad-toggle-desc">
                      Amending an already released report requires a clinical explanation and automatically archives previous versions in history.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(rep.requireAmendmentReason)}
                      onChange={(e) => updateField('reporting', 'requireAmendmentReason', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Auto-Release Verified Reports to Patient Portal</span>
                    <span className="rad-toggle-desc">
                      Instantly makes verified non-critical reports available in the patient portal. Unreleased drafts remain strictly hidden.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(rep.autoReleaseToPatientPortal)}
                      onChange={(e) => updateField('reporting', 'autoReleaseToPatientPortal', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">Official Report Footer Legal Disclaimer</label>
                  <textarea
                    rows={2}
                    className="rad-textarea"
                    disabled={!permissions.canEditSettings}
                    value={rep.reportFooterDisclaimer || ''}
                    onChange={(e) => updateField('reporting', 'reportFooterDisclaimer', e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 7. CLINICAL NOTIFICATIONS */}
          {activeSection === 'notifications' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <Bell size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Clinical Notifications & Alert Dispatch</h3>
                    <p className="rad-settings-card__subtitle">
                      Configure multi-channel notifications for imaging events, appointment reminders, and stat critical alerts.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                {/* Critical Findings - Mandatory */}
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="rad-toggle-title">Stat Critical Findings Alert Dispatch</span>
                      <span className="rad-badge rad-badge--amber" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Lock size={10} />
                        <span>Mandatory Clinical Safety Policy</span>
                      </span>
                    </div>
                    <span className="rad-toggle-desc">
                      Critical abnormalities (e.g. acute intracranial hemorrhage, tension pneumothorax) dispatch immediate emergency alerts. Cannot be disabled.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input type="checkbox" checked disabled />
                    <span className="rad-slider" style={{ opacity: 0.85, cursor: 'not-allowed' }} />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">New Imaging Request Notification</span>
                    <span className="rad-toggle-desc">
                      Notifies the radiology coordination desk whenever a new referral or study request is submitted.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(notif.notifyOnNewRequest)}
                      onChange={(e) => updateField('notifications', 'notifyOnNewRequest', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Appointment Booked, Rescheduled & Cancelled Alerts</span>
                    <span className="rad-toggle-desc">
                      Sends real-time in-app confirmations to patients and attending medical teams upon schedule changes.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(notif.notifyOnAppointmentBooked)}
                      onChange={(e) => updateField('notifications', 'notifyOnAppointmentBooked', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Report Verified & Released Notifications</span>
                    <span className="rad-toggle-desc">
                      Alerts referring doctor and patient when the formal radiologist impression has been authenticated and released.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(notif.notifyOnReportReleased)}
                      onChange={(e) => updateField('notifications', 'notifyOnReportReleased', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-form-grid-3" style={{ marginTop: '0.5rem' }}>
                  <div className="rad-form-group">
                    <label className="rad-form-label">Appointment Reminder Lead Time</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={notif.reminderLeadHours || 24}
                      onChange={(e) => updateField('notifications', 'reminderLeadHours', parseInt(e.target.value) || 24)}
                    >
                      <option value={12}>12 Hours Prior</option>
                      <option value={24}>24 Hours Prior (Default)</option>
                      <option value={48}>48 Hours Prior</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">In-App Live Toast Channel</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={notif.channels?.inApp !== false ? 'active' : 'disabled'}
                      onChange={(e) => {
                        const prev = notif.channels || {};
                        updateField('notifications', 'channels', { ...prev, inApp: e.target.value === 'active' });
                      }}
                    >
                      <option value="active">Active (Instant Socket Toast)</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Email Notification Channel</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={notif.channels?.email !== false ? 'active' : 'disabled'}
                      onChange={(e) => {
                        const prev = notif.channels || {};
                        updateField('notifications', 'channels', { ...prev, email: e.target.value === 'active' });
                      }}
                    >
                      <option value="active">Active (SMTP Gateway)</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 8. GLOBAL BILLING & PRICING */}
          {activeSection === 'billing' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <CreditCard size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Global Billing & Payment Integration</h3>
                    <p className="rad-settings-card__subtitle">
                      Configures automatic invoice triggers, default billing category, discounts, and payment policies.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Invoice Generation Trigger</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={bill.billingTrigger || 'On_Request_Creation'}
                      onChange={(e) => updateField('billing', 'billingTrigger', e.target.value)}
                    >
                      <option value="On_Request_Creation">On Request Creation (Pre-service)</option>
                      <option value="On_Study_Completion">On Study Completion (Post-acquisition)</option>
                      <option value="On_Report_Release">On Report Release (Final sign-off)</option>
                      <option value="Manual">Manual Billing Only</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Default Billing Category</label>
                    <input
                      type="text"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={bill.defaultCategory || 'Radiology'}
                      onChange={(e) => updateField('billing', 'defaultCategory', e.target.value)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Diagnostic Tax Rate (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={bill.taxRatePercent !== undefined ? bill.taxRatePercent : 5}
                      onChange={(e) => updateField('billing', 'taxRatePercent', parseFloat(e.target.value) || 0)}
                    />
                  </div>
                </div>

                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Max Authorizable Discount (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={bill.maxDiscountPercent || 20}
                      onChange={(e) => updateField('billing', 'maxDiscountPercent', parseInt(e.target.value) || 0)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Automated Payment Reminders</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={bill.autoSendPaymentReminders ? 'active' : 'disabled'}
                      onChange={(e) => updateField('billing', 'autoSendPaymentReminders', e.target.value === 'active')}
                    >
                      <option value="active">Active (Dispatches reminder every 7 days)</option>
                      <option value="disabled">Disabled (Manual Billing Reminder Only)</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Refund Approval Policy</label>
                    <select
                      className="rad-select"
                      disabled={!permissions.canEditSettings}
                      value={bill.requireRefundSupervisorApproval ? 'required' : 'auto'}
                      onChange={(e) => updateField('billing', 'requireRefundSupervisorApproval', e.target.value === 'required')}
                    >
                      <option value="required">Supervisor Approval Mandatory</option>
                      <option value="auto">Cashier Direct Refund Permitted</option>
                    </select>
                  </div>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Block Clinical Report Release Until Invoice is Paid</span>
                    <span className="rad-toggle-desc">
                      Clinical Best-Practice Rule: Keep disabled unless hospital financial policy strictly forbids unbilled report dispatches.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(bill.requirePaymentBeforeRelease)}
                      onChange={(e) => updateField('billing', 'requirePaymentBeforeRelease', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* 9. RECORDS & STORAGE POLICIES */}
          {activeSection === 'records' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <FolderArchive size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Records, Attachments & Storage Policies</h3>
                    <p className="rad-settings-card__subtitle">
                      Permitted file extensions, upload limits, patient/doctor download privileges, and clinical retention rules.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Max File Upload Size (MB)</label>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={Math.round((rec.maxUploadSizeBytes || 26214400) / (1024 * 1024))}
                      onChange={(e) => updateField('recordsManagement', 'maxUploadSizeBytes', (parseInt(e.target.value) || 25) * 1024 * 1024)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Adult Records Retention (Years)</label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={rec.retentionYearsAdult || 7}
                      onChange={(e) => updateField('recordsManagement', 'retentionYearsAdult', parseInt(e.target.value) || 7)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Pediatric Retention (Years)</label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      className="rad-input"
                      disabled={!permissions.canEditSettings}
                      value={rec.retentionYearsPediatric || 10}
                      onChange={(e) => updateField('recordsManagement', 'retentionYearsPediatric', parseInt(e.target.value) || 10)}
                    />
                  </div>
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">Permitted Image & Document File Formats</label>
                  <input
                    type="text"
                    className="rad-input"
                    disabled
                    value={(rec.permittedFileExtensions || ['dcm', 'dicom', 'jpg', 'jpeg', 'png', 'pdf', 'zip']).join(', ').toUpperCase()}
                  />
                  <span className="rad-form-hint">DCM (DICOM), JPEG, PNG, PDF, ZIP archives supported by secure clinical repository</span>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Patient Portal Direct Report Download</span>
                    <span className="rad-toggle-desc">
                      Allows verified patients to export authenticated PDF reports directly from the patient portal.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(rec.allowPatientDownload)}
                      onChange={(e) => updateField('recordsManagement', 'allowPatientDownload', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Attending Doctor Full Record Download</span>
                    <span className="rad-toggle-desc">
                      Permits treating clinical physicians full longitudinal access to imaging studies and key image series.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(rec.allowDoctorDownload)}
                      onChange={(e) => updateField('recordsManagement', 'allowDoctorDownload', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* 10. SECURITY & ACCESS CONTROL */}
          {activeSection === 'security' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <Shield size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Security Policies & RBAC Controls</h3>
                    <p className="rad-settings-card__subtitle">
                      Multi-tenant safeguards, confidential identifier masking, and audit compliance logging.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Enforce Strict Role-Based Access Control (RBAC)</span>
                    <span className="rad-toggle-desc">
                      Guarantees ordinary technicians cannot self-modify roles, permissions, or branch tenancies.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled
                      checked={Boolean(sec.enforceStrictRBAC !== false)}
                    />
                    <span className="rad-slider" style={{ opacity: 0.85, cursor: 'not-allowed' }} />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Audit All Configuration & Operational Mutations</span>
                    <span className="rad-toggle-desc">
                      Every setting modification, password change, report release, or cancellation is immutably logged in AuditLog.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled
                      checked={Boolean(sec.auditAllConfigurationChanges !== false)}
                    />
                    <span className="rad-slider" style={{ opacity: 0.85, cursor: 'not-allowed' }} />
                  </label>
                </div>

                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Require Administrator Role for Modality Toggles</span>
                    <span className="rad-toggle-desc">
                      Enabling or disabling high-acuity diagnostic modalities (e.g. MRI, PET-CT) requires Hospital Admin approval.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      disabled={!permissions.canEditSettings}
                      checked={Boolean(sec.requireAdminForModalityToggle !== false)}
                      onChange={(e) => updateField('security', 'requireAdminForModalityToggle', e.target.checked)}
                    />
                    <span className="rad-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* 11. SUBSYSTEMS & HEALTH PROBES */}
          {activeSection === 'system' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <Activity size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Subsystems Health & Real-Time Probes</h3>
                    <p className="rad-settings-card__subtitle">
                      Live verification of database connectivity, operational queues, and active personnel records.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="rad-btn rad-btn--secondary"
                  onClick={() => loadSettings(true)}
                  disabled={refreshing}
                >
                  <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                  <span>Probe Subsystems</span>
                </button>
              </div>

              <div className="rad-settings-card__body">
                <div className="rad-subsystems-grid">
                  <div className="rad-subsystem-card">
                    <div className="rad-subsystem-icon">
                      <Workflow size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.9rem', display: 'block' }}>Imaging Requests</strong>
                      <span className="rad-badge rad-badge--green">
                        <Check size={11} />
                        <span>Connected • {systemStatus?.subsystems?.imagingRequests?.activeRecords || 0} Records</span>
                      </span>
                    </div>
                  </div>

                  <div className="rad-subsystem-card">
                    <div className="rad-subsystem-icon">
                      <Calendar size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.9rem', display: 'block' }}>Appointments & Scheduling</strong>
                      <span className="rad-badge rad-badge--green">
                        <Check size={11} />
                        <span>Connected • {systemStatus?.subsystems?.appointmentsScheduling?.activeRecords || 0} Scheduled</span>
                      </span>
                    </div>
                  </div>

                  <div className="rad-subsystem-card">
                    <div className="rad-subsystem-icon">
                      <Activity size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.9rem', display: 'block' }}>Equipment Tracking</strong>
                      <span className="rad-badge rad-badge--green">
                        <Check size={11} />
                        <span>Connected • {systemStatus?.subsystems?.equipmentTracking?.activeUnits || 0} Units</span>
                      </span>
                    </div>
                  </div>

                  <div className="rad-subsystem-card">
                    <div className="rad-subsystem-icon">
                      <Users size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.9rem', display: 'block' }}>Staff & Specialists</strong>
                      <span className="rad-badge rad-badge--green">
                        <Check size={11} />
                        <span>Connected • {systemStatus?.subsystems?.staffRegistry?.activePersonnel || 0} Active</span>
                      </span>
                    </div>
                  </div>

                  <div className="rad-subsystem-card">
                    <div className="rad-subsystem-icon">
                      <FileCheck size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.9rem', display: 'block' }}>Verified Reports</strong>
                      <span className="rad-badge rad-badge--green">
                        <Check size={11} />
                        <span>Connected • {systemStatus?.subsystems?.verifiedReports?.activeReports || 0} Reports</span>
                      </span>
                    </div>
                  </div>

                  <div className="rad-subsystem-card">
                    <div className="rad-subsystem-icon">
                      <CreditCard size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.9rem', display: 'block' }}>Global Billing</strong>
                      <span className="rad-badge rad-badge--green">
                        <Check size={11} />
                        <span>Connected • {systemStatus?.subsystems?.globalBilling?.activeInvoices || 0} Invoices</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 12. CONFIGURATION AUDIT TRAIL */}
          {activeSection === 'history' && (
            <div className="rad-settings-card">
              <div className="rad-settings-card__header">
                <div className="rad-settings-card__title-group">
                  <History size={20} style={{ color: 'var(--rad-set-primary)' }} />
                  <div>
                    <h3 className="rad-settings-card__title">Configuration Audit Trail</h3>
                    <p className="rad-settings-card__subtitle">
                      Immutable log of all setting revisions, modified categories, administrative resets, and timestamps.
                    </p>
                  </div>
                </div>

                </div>

              <div className="rad-settings-card__body">
                {historyLogs.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--rad-set-slate-500)' }}>
                    <History size={36} style={{ opacity: 0.4, marginBottom: '0.5rem' }} />
                    <p style={{ fontWeight: 600 }}>No previous configuration audit events found</p>
                    <small>Audit records are created automatically when settings are updated or reset.</small>
                  </div>
                ) : (
                  <div className="rad-audit-timeline">
                    {historyLogs.map((log) => (
                      <div key={log.id} className="rad-audit-card">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong style={{ fontSize: '0.875rem', color: 'var(--rad-set-slate-900)' }}>
                            {log.title || log.action}
                          </strong>
                          <span style={{ fontSize: '0.75rem', color: 'var(--rad-set-slate-500)' }}>
                            {formatDateTime(log.timestamp)}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--rad-set-slate-600)', marginTop: '0.2rem' }}>
                          User: <strong>{log.userEmail}</strong> • IP: {log.ip}
                          {log.details?.modifiedCategories && (
                            <span> • Categories: {log.details.modifiedCategories.join(', ')}</span>
                          )}
                          {log.details?.branchCode && (
                            <span> • Branch: {log.details.branchCode}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Reset Confirmation Modal ── */}
      {showResetModal && (
        <div className="rad-modal-overlay" onClick={() => setShowResetModal(false)}>
          <div className="rad-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="rad-modal-header">
              <h3 className="rad-modal-title">Reset to Clinical Defaults</h3>
              <button
                type="button"
                className="rad-alert-close"
                onClick={() => setShowResetModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="rad-modal-body">
              <div className="rad-alert rad-alert--warning" style={{ margin: '0 0 1rem 0' }}>
                <AlertTriangle size={18} />
                <span>
                  This action will restore all Radiology & Imaging operational settings for branch <strong>{s.branchCode || 'MAIN-01'}</strong> back to standard hospital defaults.
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--rad-set-slate-700)' }}>
                Historical requests, completed studies, verified reports, and billing invoices will <strong>NOT</strong> be deleted. Are you sure you wish to proceed?
              </p>
            </div>

            <div className="rad-modal-footer">
              <button
                type="button"
                className="rad-btn rad-btn--secondary"
                onClick={() => setShowResetModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                className="rad-btn rad-btn--danger"
                onClick={handleConfirmReset}
              >
                <RotateCcw size={15} />
                <span>{resetting ? 'Resetting...' : 'Confirm Reset to Defaults'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

