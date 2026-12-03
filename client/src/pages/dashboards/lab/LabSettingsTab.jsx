/**
 * Laboratory Diagnostics Application Settings & Configuration Workstation
 * 
 * Complete full-stack settings console controlling real laboratory workflows:
 * - General Laboratory details & Hospital / Branch Affiliation
 * - Clinical Workflow Policies (Order priority, verification gates, auto-publish)
 * - Sample Collection & Tracking Configuration (Barcode prefix, label printing)
 * - In-Vitro Test Processing (Priority, TAT alerts, hold delay policies)
 * - Results Entry & Verification Guards (Separation of duties, mandatory notes)
 * - Digital Lab Reports & PDF Templates (Headers, footers, branding disclaimers)
 * - Clinical Event Notifications & Panic Alert Channels
 * - Billing & Pricing Integration (Category mapping, price source)
 * - Security & Access Policies (RBAC, audit logging)
 * - Live Subsystem Connectivity Probes & Diagnostic Metrics
 * - Immutable Configuration Audit History
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Settings,
  Building2,
  Workflow,
  Microscope,
  Clock,
  CheckCircle2,
  FileText,
  Bell,
  CreditCard,
  Shield,
  Activity,
  History,
  RefreshCw,
  Save,
  RotateCcw,
  AlertTriangle,
  X,
  Lock,
  ChevronRight,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './LabSettingsTab.css';

// Pure formatting helpers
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

export default function LabSettingsTab({ user: _user }) {
  // Active Navigation Section
  const [activeSection, setActiveSection] = useState('general');

  // Loading States
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [probing, setProbing] = useState(false);

  // Settings State
  const [settings, setSettings] = useState(null);
  const [originalSettings, setOriginalSettings] = useState(null);

  // Read-only Hospital & Department Context
  const [hospitalContext, setHospitalContext] = useState(null);
  const [departmentContext, setDepartmentContext] = useState(null);
  const [systemStatus, setSystemStatus] = useState(null);
  const [permissions, setPermissions] = useState({ canEditSettings: false, userRole: 'LAB_TECHNICIAN' });

  // History & Probes
  const [historyLogs, setHistoryLogs] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [probeResults, setProbeResults] = useState(null);

  // Feedback & Modals
  const [feedback, setFeedback] = useState(null);
  const [showResetModal, setShowResetModal] = useState(false);

  // Fetch Settings from API
  const loadSettings = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await labService.getSettings();
      const payload = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && payload) {
        setSettings(payload.settings || {});
        setOriginalSettings(JSON.parse(JSON.stringify(payload.settings || {})));
        setHospitalContext(payload.hospital || null);
        setDepartmentContext(payload.department || null);
        setSystemStatus(payload.systemStatus || null);
        setPermissions(payload.permissions || { canEditSettings: false, userRole: 'LAB_TECHNICIAN' });
      }
    } catch (err) {
      console.error('Failed to load lab settings:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Could not load laboratory settings from server.',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Fetch History Logs
  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await labService.getSettingsHistory();
      const histData = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && Array.isArray(histData)) {
        setHistoryLogs(histData);
      }
    } catch (err) {
      console.warn('Could not retrieve settings audit logs:', err.message);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (activeSection === 'history') {
      loadHistory();
    }
  }, [activeSection, loadHistory]);

  // Detect Unsaved Changes
  const hasUnsavedChanges = useMemo(() => {
    if (!settings || !originalSettings) return false;
    return JSON.stringify(settings) !== JSON.stringify(originalSettings);
  }, [settings, originalSettings]);

  // Save Settings Handler
  const handleSaveSettings = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!permissions.canEditSettings) {
      setFeedback({
        type: 'error',
        message: 'Permission Denied: Modifying laboratory configuration requires Hospital Administrator privileges.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await labService.updateSettings(settings);
      const updatedSettings = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && updatedSettings) {
        setSettings(updatedSettings);
        setOriginalSettings(JSON.parse(JSON.stringify(updatedSettings)));
        setFeedback({
          type: 'success',
          message: 'Laboratory application settings updated and applied across clinical workflows.',
        });
        await loadHistory();
      }
    } catch (err) {
      console.error('Failed to save settings:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save laboratory settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  // Discard Unsaved Changes
  const handleDiscardChanges = () => {
    if (originalSettings) {
      setSettings(JSON.parse(JSON.stringify(originalSettings)));
      setFeedback({
        type: 'info',
        message: 'Unsaved modifications discarded. Form restored to current saved settings.',
      });
    }
  };

  // Reset to Defaults
  const handleResetDefaults = async () => {
    setResetting(true);
    setShowResetModal(false);
    try {
      const res = await labService.resetSettings();
      const payload = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && payload) {
        setSettings(payload.settings || {});
        setOriginalSettings(JSON.parse(JSON.stringify(payload.settings || {})));
        setFeedback({
          type: 'success',
          message: 'Laboratory settings restored to baseline clinical defaults.',
        });
        await loadHistory();
      }
    } catch (err) {
      console.error('Reset failed:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to reset settings to defaults.',
      });
    } finally {
      setResetting(false);
    }
  };

  // Run Connection Probes
  const handleRunProbes = async () => {
    setProbing(true);
    try {
      const res = await labService.testConnection();
      const probeData = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && probeData) {
        setProbeResults(probeData);
        setFeedback({
          type: 'success',
          message: `Subsystem probes completed in ${probeData.totalLatencyMs}ms. All tested interfaces operational.`,
        });
      }
    } catch (err) {
      console.error('Probe test failed:', err);
      setFeedback({
        type: 'error',
        message: 'Diagnostic probes failed to reach all laboratory subsystems.',
      });
    } finally {
      setProbing(false);
    }
  };

  // Field updater helpers
  const updateGeneral = (field, val) => {
    setSettings((prev) => ({
      ...prev,
      general: { ...(prev.general || {}), [field]: val },
    }));
  };

  const updateWorkflow = (field, val) => {
    setSettings((prev) => ({
      ...prev,
      workflow: { ...(prev.workflow || {}), [field]: val },
    }));
  };

  const updateSampleTracking = (field, val) => {
    setSettings((prev) => ({
      ...prev,
      sampleTracking: { ...(prev.sampleTracking || {}), [field]: val },
    }));
  };

  const updateTestProcessing = (field, val) => {
    setSettings((prev) => ({
      ...prev,
      testProcessing: { ...(prev.testProcessing || {}), [field]: val },
    }));
  };

  const updateResultsVerification = (field, val) => {
    setSettings((prev) => ({
      ...prev,
      resultsVerification: { ...(prev.resultsVerification || {}), [field]: val },
    }));
  };

  const updateLabReports = (field, val) => {
    setSettings((prev) => ({
      ...prev,
      labReports: { ...(prev.labReports || {}), [field]: val },
    }));
  };

  const updateNotifications = (field, val) => {
    setSettings((prev) => ({
      ...prev,
      notifications: { ...(prev.notifications || {}), [field]: val },
    }));
  };

  const updateNotificationChannel = (channel, val) => {
    setSettings((prev) => ({
      ...prev,
      notifications: {
        ...(prev.notifications || {}),
        channels: {
          ...(prev.notifications?.channels || { inApp: true, email: true, sms: false }),
          [channel]: val,
        },
      },
    }));
  };

  const updateBilling = (field, val) => {
    setSettings((prev) => ({
      ...prev,
      billing: { ...(prev.billing || {}), [field]: val },
    }));
  };

  const updateSecurity = (field, val) => {
    setSettings((prev) => ({
      ...prev,
      security: { ...(prev.security || {}), [field]: val },
    }));
  };

  if (loading) {
    return (
      <div className="lab-settings-container" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <RefreshCw size={36} className="lab-spin" style={{ color: 'var(--lab-set-primary)' }} />
        <p style={{ marginTop: '1rem', color: 'var(--lab-set-slate-600)', fontWeight: 600 }}>
          Loading laboratory operational configuration and policies...
        </p>
      </div>
    );
  }

  const isReadOnly = !permissions.canEditSettings;

  return (
    <div className="lab-settings-container">
      {/* ── Top Bar ── */}
      <div className="lab-settings-header">
        <div>
          <div className="lab-settings-breadcrumb">
            <Settings size={13} />
            <span>Laboratory Diagnostics / Application Settings</span>
          </div>
          <h1 className="lab-settings-title">Application Settings</h1>
          <p className="lab-settings-subtitle">
            Configure operational policies, specimen barcode prefixes, verification guards, and digital report layouts.
          </p>
        </div>

        <div className="lab-settings-actions">
          {!isReadOnly && (
            <button
              type="button"
              className="lab-btn lab-btn--danger"
              onClick={() => setShowResetModal(true)}
              disabled={resetting || saving}
            >
              <RotateCcw size={14} />
              <span>Reset to Defaults</span>
            </button>
          )}

          {!isReadOnly && (
            <button
              type="button"
              className="lab-btn lab-btn--primary"
              onClick={handleSaveSettings}
              disabled={saving || !hasUnsavedChanges}
            >
              {saving ? (
                <>
                  <RefreshCw size={14} className="lab-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save size={14} />
                  <span>Save Configuration</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ── Read-Only Notice for Technicians ── */}
      {isReadOnly && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.85rem 1.15rem', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.84rem', color: '#334155' }}>
          <Lock size={16} style={{ color: 'var(--lab-set-primary)', flexShrink: 0 }} />
          <span>
            <strong>View Only Mode:</strong> You are viewing laboratory settings as <strong>{permissions.userRole}</strong>. Modifying clinical workflows or report policies requires Hospital Administrator or Supervisor authority.
          </span>
        </div>
      )}

      {/* ── Unsaved Changes Warning Banner ── */}
      {hasUnsavedChanges && !isReadOnly && (
        <div className="lab-unsaved-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <AlertTriangle size={18} />
            <span>You have unsaved changes in laboratory configuration.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="lab-btn lab-btn--secondary"
              style={{ padding: '0.35rem 0.75rem', fontSize: '0.8125rem' }}
              onClick={handleDiscardChanges}
            >
              Discard
            </button>
            <button
              type="button"
              className="lab-btn lab-btn--primary"
              style={{ padding: '0.35rem 0.85rem', fontSize: '0.8125rem' }}
              onClick={handleSaveSettings}
              disabled={saving}
            >
              Save Now
            </button>
          </div>
        </div>
      )}

      {/* ── Global Feedback Alert ── */}
      {feedback && (
        <div className={`lab-alert lab-alert--${feedback.type === 'info' ? 'cyan' : feedback.type}`}>
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span style={{ flex: 1 }}>{feedback.message}</span>
          <button type="button" className="lab-alert-close" onClick={() => setFeedback(null)}>
            <X size={13} />
          </button>
        </div>
      )}

      {/* ── Main Two-Column Layout ── */}
      <div className="lab-settings-layout">
        {/* Left Navigation */}
        <div className="lab-settings-nav">
          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'general' ? 'active' : ''}`}
            onClick={() => setActiveSection('general')}
          >
            <div className="lab-settings-nav-btn-content">
              <Building2 size={16} />
              <span>General Settings</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'workflow' ? 'active' : ''}`}
            onClick={() => setActiveSection('workflow')}
          >
            <div className="lab-settings-nav-btn-content">
              <Workflow size={16} />
              <span>Workflow Policies</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'sampleTracking' ? 'active' : ''}`}
            onClick={() => setActiveSection('sampleTracking')}
          >
            <div className="lab-settings-nav-btn-content">
              <Microscope size={16} />
              <span>Sample Tracking</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'testProcessing' ? 'active' : ''}`}
            onClick={() => setActiveSection('testProcessing')}
          >
            <div className="lab-settings-nav-btn-content">
              <Clock size={16} />
              <span>Test Processing</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'resultsVerification' ? 'active' : ''}`}
            onClick={() => setActiveSection('resultsVerification')}
          >
            <div className="lab-settings-nav-btn-content">
              <CheckCircle2 size={16} />
              <span>Results & Verification</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'labReports' ? 'active' : ''}`}
            onClick={() => setActiveSection('labReports')}
          >
            <div className="lab-settings-nav-btn-content">
              <FileText size={16} />
              <span>Lab Reports & PDF</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'notifications' ? 'active' : ''}`}
            onClick={() => setActiveSection('notifications')}
          >
            <div className="lab-settings-nav-btn-content">
              <Bell size={16} />
              <span>Notifications & Alerts</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'billing' ? 'active' : ''}`}
            onClick={() => setActiveSection('billing')}
          >
            <div className="lab-settings-nav-btn-content">
              <CreditCard size={16} />
              <span>Billing Integration</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'security' ? 'active' : ''}`}
            onClick={() => setActiveSection('security')}
          >
            <div className="lab-settings-nav-btn-content">
              <Shield size={16} />
              <span>Security & Access</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'integrations' ? 'active' : ''}`}
            onClick={() => setActiveSection('integrations')}
          >
            <div className="lab-settings-nav-btn-content">
              <Activity size={16} />
              <span>Subsystem Status</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>

          <button
            type="button"
            className={`lab-settings-nav-btn ${activeSection === 'history' ? 'active' : ''}`}
            onClick={() => setActiveSection('history')}
          >
            <div className="lab-settings-nav-btn-content">
              <History size={16} />
              <span>Audit Change History</span>
            </div>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
          </button>
        </div>

        {/* Right Section Content */}
        <div>
          {/* ── SECTION A: GENERAL SETTINGS ── */}
          {activeSection === 'general' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <Building2 size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">General Laboratory Configuration</h3>
                    <p className="lab-settings-card__subtitle">Laboratory identity, contact information, hours, and hospital affiliation.</p>
                  </div>
                </div>
              </div>

              <div className="lab-settings-card__body">
                {/* Associated Hospital Affiliation (Read-Only) */}
                <div style={{ padding: '1rem', background: '#fafbfc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', fontWeight: 700, color: 'var(--lab-set-slate-700)' }}>
                      <Building2 size={15} style={{ color: 'var(--lab-set-primary)' }} />
                      <span>Associated Hospital Facility & Branch</span>
                    </div>
                    <span className="lab-badge lab-badge--slate">GOVERNED BY HOSPITAL ADMIN</span>
                  </div>
                  <div className="lab-form-grid-3" style={{ fontSize: '0.8125rem' }}>
                    <div>
                      <span style={{ color: 'var(--lab-set-slate-500)', display: 'block' }}>Hospital Name:</span>
                      <strong>{hospitalContext?.hospitalName || 'Central Care Diagnostic Center'}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--lab-set-slate-500)', display: 'block' }}>Registration No:</span>
                      <strong>{hospitalContext?.registrationNumber || 'HMS-HOSP-2026-001'}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--lab-set-slate-500)', display: 'block' }}>Assigned Branch:</span>
                      <strong>{settings?.branchCode || 'MAIN-01'}</strong>
                    </div>
                  </div>
                  {departmentContext && (
                    <div style={{ marginTop: '0.65rem', paddingTop: '0.5rem', borderTop: '1px dashed #e2e8f0', fontSize: '0.8125rem' }}>
                      <span style={{ color: 'var(--lab-set-slate-500)' }}>Clinical Department: </span>
                      <strong>{departmentContext.name || 'Department of Pathology & Laboratory Medicine'}</strong>
                      {departmentContext.code && <span> ({departmentContext.code})</span>}
                    </div>
                  )}
                </div>

                <div className="lab-form-grid-2">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Laboratory Display Name *</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.general?.labName || ''}
                      onChange={(e) => updateGeneral('labName', e.target.value)}
                      disabled={isReadOnly}
                      required
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Laboratory Code / Station ID *</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.general?.labCode || ''}
                      onChange={(e) => updateGeneral('labCode', e.target.value)}
                      disabled={isReadOnly}
                      required
                    />
                  </div>
                </div>

                <div className="lab-form-grid-2">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Contact Email Address</label>
                    <input
                      type="email"
                      className="lab-input"
                      value={settings?.general?.contactEmail || ''}
                      onChange={(e) => updateGeneral('contactEmail', e.target.value)}
                      disabled={isReadOnly}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Direct Contact Phone</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.general?.contactPhone || ''}
                      onChange={(e) => updateGeneral('contactPhone', e.target.value)}
                      disabled={isReadOnly}
                    />
                  </div>
                </div>

                <div className="lab-form-grid-2">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Physical Location / Floor Wing</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.general?.location || ''}
                      onChange={(e) => updateGeneral('location', e.target.value)}
                      disabled={isReadOnly}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Clinical Accreditation Standing</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.general?.accreditation || ''}
                      onChange={(e) => updateGeneral('accreditation', e.target.value)}
                      disabled={isReadOnly}
                    />
                  </div>
                </div>

                <div className="lab-form-grid-3">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Opening Shift Time</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.general?.openingTime || '07:00 AM'}
                      onChange={(e) => updateGeneral('openingTime', e.target.value)}
                      disabled={isReadOnly}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Closing Shift Time</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.general?.closingTime || '10:00 PM'}
                      onChange={(e) => updateGeneral('closingTime', e.target.value)}
                      disabled={isReadOnly}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Operational Timezone</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.general?.timezone || 'America/New_York'}
                      onChange={(e) => updateGeneral('timezone', e.target.value)}
                      disabled={isReadOnly}
                    />
                  </div>
                </div>

                <div className="lab-form-grid-3">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Date Display Format</label>
                    <select
                      className="lab-select"
                      value={settings?.general?.dateFormat || 'DD/MM/YYYY'}
                      onChange={(e) => updateGeneral('dateFormat', e.target.value)}
                      disabled={isReadOnly}
                    >
                      <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 05/11/2026)</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 11/05/2026)</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD (e.g. 2026-11-05)</option>
                    </select>
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Time Display Format</label>
                    <select
                      className="lab-select"
                      value={settings?.general?.timeFormat || '12h'}
                      onChange={(e) => updateGeneral('timeFormat', e.target.value)}
                      disabled={isReadOnly}
                    >
                      <option value="12h">12-hour AM/PM (e.g. 02:30 PM)</option>
                      <option value="24h">24-hour Military (e.g. 14:30)</option>
                    </select>
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Default Language</label>
                    <select
                      className="lab-select"
                      value={settings?.general?.defaultLanguage || 'en'}
                      onChange={(e) => updateGeneral('defaultLanguage', e.target.value)}
                      disabled={isReadOnly}
                    >
                      <option value="en">English (US / UK Standard)</option>
                      <option value="es">Spanish</option>
                      <option value="fr">French</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── SECTION B: WORKFLOW SETTINGS ── */}
          {activeSection === 'workflow' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <Workflow size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">Laboratory Workflow Policies</h3>
                    <p className="lab-settings-card__subtitle">Rules governing order intake, sample progression gates, and verification pipelines.</p>
                  </div>
                </div>
              </div>

              <div className="lab-settings-card__body">
                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">
                      <span>Allow New Test Orders Intake</span>
                      {settings?.workflow?.allowNewOrders ? (
                        <span className="lab-badge lab-badge--green">ACTIVE</span>
                      ) : (
                        <span className="lab-badge lab-badge--amber">SUSPENDED</span>
                      )}
                    </div>
                    <div className="lab-toggle-desc">
                      When enabled, physicians and OPD desks can place new diagnostic test orders. Disabling prevents new intake while preserving existing orders.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.workflow?.allowNewOrders}
                      onChange={(e) => updateWorkflow('allowNewOrders', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-form-grid-2">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Default Intake Priority</label>
                    <select
                      className="lab-select"
                      value={settings?.workflow?.defaultPriority || 'Routine'}
                      onChange={(e) => updateWorkflow('defaultPriority', e.target.value)}
                      disabled={isReadOnly}
                    >
                      <option value="Routine">Routine (Standard Diagnostic Processing)</option>
                      <option value="Urgent">Urgent (Expedited Phlebotomy & Analysis)</option>
                      <option value="Stat">Stat (Immediate Trauma / Emergency Testing)</option>
                    </select>
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Lab Request Number Prefix</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.workflow?.requestPrefix || 'LR-'}
                      onChange={(e) => updateWorkflow('requestPrefix', e.target.value)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-form-hint">Used when generating new test orders (e.g. LR-2026-4829).</span>
                  </div>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Enforce Specimen Collection Before Analysis</div>
                    <div className="lab-toggle-desc">
                      Mandates that a biological sample must be physically collected and assigned a barcode before technician results entry.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.workflow?.requireSampleCollectionFirst}
                      onChange={(e) => updateWorkflow('requireSampleCollectionFirst', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Require Central Receiving & Acceptance Check</div>
                    <div className="lab-toggle-desc">
                      Specimens transported from remote phlebotomy must be inspected for clotting/hemolysis and accepted at central receiving.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.workflow?.requireSampleAcceptance}
                      onChange={(e) => updateWorkflow('requireSampleAcceptance', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Require Verification Before Report Publication</div>
                    <div className="lab-toggle-desc">
                      Enforces that only verified test results can generate official downloadable clinical PDF documents.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.workflow?.requireVerificationBeforeReport}
                      onChange={(e) => updateWorkflow('requireVerificationBeforeReport', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Automatic Report Publication Upon Verification</div>
                    <div className="lab-toggle-desc">
                      Immediately publishes and makes the clinical PDF available in doctor & patient archives once verified by pathologist.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.workflow?.autoPublishVerifiedReports}
                      onChange={(e) => updateWorkflow('autoPublishVerifiedReports', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ── SECTION C: SAMPLE COLLECTION & TRACKING ── */}
          {activeSection === 'sampleTracking' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <Microscope size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">Sample Collection & Barcode Tracking</h3>
                    <p className="lab-settings-card__subtitle">Specimen barcode prefixes, rejection handling, and chain of custody tracking.</p>
                  </div>
                </div>
              </div>

              <div className="lab-settings-card__body">
                <div className="lab-form-grid-2">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Specimen Barcode ID Prefix *</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.sampleTracking?.sampleIdPrefix || 'SMP-'}
                      onChange={(e) => updateSampleTracking('sampleIdPrefix', e.target.value)}
                      disabled={isReadOnly}
                      required
                    />
                    <span className="lab-form-hint">Generated on specimen collection (e.g. SMP-2692840).</span>
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Barcode Symbology Standard</label>
                    <select
                      className="lab-select"
                      value={settings?.sampleTracking?.barcodeFormat || 'CODE128'}
                      onChange={(e) => updateSampleTracking('barcodeFormat', e.target.value)}
                      disabled={isReadOnly}
                    >
                      <option value="CODE128">Code 128 (Linear Vacutainer Barcode)</option>
                      <option value="QR">QR Code (High Density 2D Matrix)</option>
                      <option value="DATAMATRIX">DataMatrix (Cryogenic Tube Label)</option>
                    </select>
                  </div>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Mandatory Rejection Reason Logging</div>
                    <div className="lab-toggle-desc">
                      Phlebotomists and technicians must specify clinical justification (e.g. hemolyzed, insufficient volume, clotted) when rejecting.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.sampleTracking?.requireRejectionReason}
                      onChange={(e) => updateSampleTracking('requireRejectionReason', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Allow Automatic Recollection Order Generation</div>
                    <div className="lab-toggle-desc">
                      Allows staff to immediately create a linked recollection request when a specimen is rejected.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.sampleTracking?.allowRecollection}
                      onChange={(e) => updateSampleTracking('allowRecollection', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Track Storage Bin & Refrigerator Locations</div>
                    <div className="lab-toggle-desc">
                      Prompts laboratory staff to record cryogenic rack / refrigerator locations during specimen custody handover.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.sampleTracking?.trackStorageLocation}
                      onChange={(e) => updateSampleTracking('trackStorageLocation', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ── SECTION D: TEST PROCESSING SETTINGS ── */}
          {activeSection === 'testProcessing' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <Clock size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">In-Vitro Test Processing Workstation</h3>
                    <p className="lab-settings-card__subtitle">Turnaround time thresholds, technician assignment policies, and hold delay tracking.</p>
                  </div>
                </div>
              </div>

              <div className="lab-settings-card__body">
                <div className="lab-form-grid-2">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Turnaround Time (TAT) Breach Alert (Minutes) *</label>
                    <input
                      type="number"
                      min="10"
                      max="1440"
                      className="lab-input"
                      value={settings?.testProcessing?.tatBreachAlertMinutes || 120}
                      onChange={(e) => updateTestProcessing('tatBreachAlertMinutes', e.target.value)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-form-hint">Triggers warning pills when an active test exceeds standard processing window (e.g. 120 min = 2 hours).</span>
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Default Bench Priority Classification</label>
                    <select
                      className="lab-select"
                      value={settings?.testProcessing?.defaultProcessingPriority || 'Normal'}
                      onChange={(e) => updateTestProcessing('defaultProcessingPriority', e.target.value)}
                      disabled={isReadOnly}
                    >
                      <option value="Normal">Normal Queue</option>
                      <option value="High">High Priority Queue</option>
                      <option value="Emergency">Emergency / Trauma Immediate</option>
                    </select>
                  </div>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Require Technical Processing Notes</div>
                    <div className="lab-toggle-desc">
                      Prompts technician to record instrument ID or reagent lot number before submitting results.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.testProcessing?.requireProcessingNotes}
                      onChange={(e) => updateTestProcessing('requireProcessingNotes', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Track Hold & Machine Downtime Delays</div>
                    <div className="lab-toggle-desc">
                      Maintains an immutable delay log whenever a specimen is placed on hold for analyzer calibration or reagent replenishment.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.testProcessing?.trackHoldDelays}
                      onChange={(e) => updateTestProcessing('trackHoldDelays', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ── SECTION E: RESULTS & VERIFICATION SETTINGS ── */}
          {activeSection === 'resultsVerification' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <CheckCircle2 size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">Results Entry & Verification Guards</h3>
                    <p className="lab-settings-card__subtitle">Clinical policies protecting result accuracy, separation of duties, and critical panic value safety.</p>
                  </div>
                </div>
              </div>

              <div className="lab-settings-card__body">
                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">
                      <span>Separation of Duties (Prevent Self-Verification)</span>
                      <span className="lab-badge lab-badge--green">HIPAA & CAP COMPLIANT</span>
                    </div>
                    <div className="lab-toggle-desc">
                      Enforces clinical governance: the technician who processed the results cannot verify and sign them off. Verification requires an independent pathologist or supervisor.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.resultsVerification?.preventSelfVerification}
                      onChange={(e) => updateResultsVerification('preventSelfVerification', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">
                      <span>Automated Critical Panic Value Alert Integration</span>
                      <span className="lab-badge lab-badge--cyan">MANDATORY CLINICAL SAFETY</span>
                    </div>
                    <div className="lab-toggle-desc">
                      Automatically detects entered findings that violate critical safety thresholds (e.g. K+ &gt; 6.2 mEq/L) and routes panic alerts to emergency teams.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={true}
                      disabled={true} // Mandatory, cannot disable against hospital policy
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Require Mandatory Comments on Abnormal Findings</div>
                    <div className="lab-toggle-desc">
                      Technicians must provide a technical observation note if any parameter result is flagged Low, High, or Critical.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.resultsVerification?.requireCommentsOnAbnormal}
                      onChange={(e) => updateResultsVerification('requireCommentsOnAbnormal', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Highlight Abnormal & Critical Flags in Worklists</div>
                    <div className="lab-toggle-desc">
                      Renders amber and red indicators across test queues to prioritize urgent verification.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.resultsVerification?.highlightAbnormalValues}
                      onChange={(e) => updateResultsVerification('highlightAbnormalValues', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ── SECTION F: LAB REPORTS & PDF ── */}
          {activeSection === 'labReports' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <FileText size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">Diagnostic Reports & Digital PDF Layout</h3>
                    <p className="lab-settings-card__subtitle">Letterhead titles, disclaimers, authorized signature display, and portal distribution.</p>
                  </div>
                </div>
              </div>

              <div className="lab-settings-card__body">
                <div className="lab-form-group">
                  <label className="lab-form-label">Report Letterhead Main Header *</label>
                  <input
                    type="text"
                    className="lab-input"
                    value={settings?.labReports?.headerTitle || 'HMS CENTRAL DIAGNOSTIC HOSPITAL'}
                    onChange={(e) => updateLabReports('headerTitle', e.target.value)}
                    disabled={isReadOnly}
                    required
                  />
                  <span className="lab-form-hint">Displayed at top of digital PDF diagnostic reports.</span>
                </div>

                <div className="lab-form-group">
                  <label className="lab-form-label">Department Subtitle Banner</label>
                  <input
                    type="text"
                    className="lab-input"
                    value={settings?.labReports?.subHeaderTitle || 'DEPARTMENT OF LABORATORY MEDICINE & CLINICAL PATHOLOGY'}
                    onChange={(e) => updateLabReports('subHeaderTitle', e.target.value)}
                    disabled={isReadOnly}
                  />
                </div>

                <div className="lab-form-group">
                  <label className="lab-form-label">Footer Legal Disclaimer & Accreditation Notice</label>
                  <textarea
                    className="lab-textarea"
                    rows={3}
                    value={settings?.labReports?.footerDisclaimer || ''}
                    onChange={(e) => updateLabReports('footerDisclaimer', e.target.value)}
                    disabled={isReadOnly}
                  />
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Include Hospital Brand Emblem in PDF</div>
                    <div className="lab-toggle-desc">Renders official hospital crest/logo in top letterhead of generated documents.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.labReports?.showHospitalLogo}
                      onChange={(e) => updateLabReports('showHospitalLogo', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Display Verified Pathologist Electronic Sign-Off</div>
                    <div className="lab-toggle-desc">Displays verified clinical pathologist credentials and electronic signature block on reports.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.labReports?.showTechnicianSignature}
                      onChange={(e) => updateLabReports('showTechnicianSignature', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Allow Patient Portal PDF Download</div>
                    <div className="lab-toggle-desc">Allows authenticated patients to download published laboratory reports directly from their portal.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.labReports?.allowPatientPortalDownload}
                      onChange={(e) => updateLabReports('allowPatientPortalDownload', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ── SECTION G: NOTIFICATIONS & ALERTS ── */}
          {activeSection === 'notifications' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <Bell size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">Clinical Notifications & Event Triggers</h3>
                    <p className="lab-settings-card__subtitle">Automated event alerts and multi-channel delivery configuration.</p>
                  </div>
                </div>
              </div>

              <div className="lab-settings-card__body">
                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">
                      <span>Critical Panic Value Broadcast Alert</span>
                      <span className="lab-badge lab-badge--cyan">LOCKED ON</span>
                    </div>
                    <div className="lab-toggle-desc">Dispatches immediate emergency alerts to ordering physician and care team on panic results.</div>
                  </div>
                  <label className="lab-switch">
                    <input type="checkbox" checked={true} disabled={true} />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Order Assignment Notifications</div>
                    <div className="lab-toggle-desc">Alerts laboratory technician when an in-vitro order or phlebotomy request is assigned.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.notifications?.notifyOnOrderAssignment}
                      onChange={(e) => updateNotifications('notifyOnOrderAssignment', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Specimen Received Acknowledgments</div>
                    <div className="lab-toggle-desc">Notifies phlebotomist and ordering clinic that specimen arrived intact at central laboratory.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.notifications?.notifyOnSampleReceived}
                      onChange={(e) => updateNotifications('notifyOnSampleReceived', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Report Publication Notifications</div>
                    <div className="lab-toggle-desc">Dispatches notification to attending physician and patient when diagnostic PDF is ready.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.notifications?.notifyOnReportPublication}
                      onChange={(e) => updateNotifications('notifyOnReportPublication', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                {/* Delivery Channels */}
                <div style={{ borderTop: '1px solid var(--lab-set-slate-200)', paddingTop: '1.25rem' }}>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, margin: '0 0 1rem 0', color: 'var(--lab-set-slate-800)' }}>
                    Active Delivery Channels
                  </h4>
                  <div className="lab-form-grid-3">
                    <div className="lab-toggle-row">
                      <div className="lab-toggle-info">
                        <div className="lab-toggle-title">In-App Alerts</div>
                        <div className="lab-toggle-desc">Web dashboard notification bell.</div>
                      </div>
                      <label className="lab-switch">
                        <input
                          type="checkbox"
                          checked={settings?.notifications?.channels?.inApp !== false}
                          onChange={(e) => updateNotificationChannel('inApp', e.target.checked)}
                          disabled={isReadOnly}
                        />
                        <span className="lab-slider" />
                      </label>
                    </div>

                    <div className="lab-toggle-row">
                      <div className="lab-toggle-info">
                        <div className="lab-toggle-title">Email Dispatch</div>
                        <div className="lab-toggle-desc">Official hospital email alerts.</div>
                      </div>
                      <label className="lab-switch">
                        <input
                          type="checkbox"
                          checked={settings?.notifications?.channels?.email !== false}
                          onChange={(e) => updateNotificationChannel('email', e.target.checked)}
                          disabled={isReadOnly}
                        />
                        <span className="lab-slider" />
                      </label>
                    </div>

                    <div className="lab-toggle-row">
                      <div className="lab-toggle-info">
                        <div className="lab-toggle-title">Urgent SMS</div>
                        <div className="lab-toggle-desc">Direct text for trauma panic values.</div>
                      </div>
                      <label className="lab-switch">
                        <input
                          type="checkbox"
                          checked={!!settings?.notifications?.channels?.sms}
                          onChange={(e) => updateNotificationChannel('sms', e.target.checked)}
                          disabled={isReadOnly}
                        />
                        <span className="lab-slider" />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── SECTION H: BILLING & PRICING INTEGRATION ── */}
          {activeSection === 'billing' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <CreditCard size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">Billing & Cashier Module Integration</h3>
                    <p className="lab-settings-card__subtitle">Laboratory charge categories, invoice generation rules, and payment policies.</p>
                  </div>
                </div>
              </div>

              <div className="lab-settings-card__body">
                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">
                      <span>Central Hospital Billing Integration</span>
                      <span className="lab-badge lab-badge--green">ACTIVE</span>
                    </div>
                    <div className="lab-toggle-desc">
                      Automatically generates and records items into central patient bills upon diagnostic panel ordering.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.billing?.billingIntegrationActive}
                      onChange={(e) => updateBilling('billingIntegrationActive', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-form-grid-2">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Default Invoice Line Item Category</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.billing?.defaultBillingCategory || 'Laboratory Diagnostics'}
                      onChange={(e) => updateBilling('defaultBillingCategory', e.target.value)}
                      disabled={isReadOnly}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Authorized Pricing Source</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={settings?.billing?.pricingSource || 'TestCatalog'}
                      disabled={true}
                    />
                    <span className="lab-form-hint">Test prices are strictly governed by active Test Catalog definitions.</span>
                  </div>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Require Settlement Before Phlebotomy Collection</div>
                    <div className="lab-toggle-desc">
                      When enabled for outpatients, requires billing cashier settlement before specimen collection can proceed.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.billing?.requirePaymentBeforeCollection}
                      onChange={(e) => updateBilling('requirePaymentBeforeCollection', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ── SECTION I: SECURITY & ACCESS SETTINGS ── */}
          {activeSection === 'security' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <Shield size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">Security, RBAC & Audit Enforcements</h3>
                    <p className="lab-settings-card__subtitle">Role-based laboratory permissions, HIPAA audit logging, and clinical security boundaries.</p>
                  </div>
                </div>
              </div>

              <div className="lab-settings-card__body">
                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">
                      <span>Immutable Audit Trail Logging</span>
                      <span className="lab-badge lab-badge--green">ENFORCED</span>
                    </div>
                    <div className="lab-toggle-desc">
                      Every order creation, sample reception, result submission, and verification is recorded permanently in the central AuditLog collection.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input type="checkbox" checked={true} disabled={true} />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Allow Technician Self-Service Profile Modifications</div>
                    <div className="lab-toggle-desc">
                      Allows laboratory specialists to update personal contact info, phone, and upload qualification certificates.
                    </div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={!!settings?.security?.allowTechnicianProfileEdit}
                      onChange={(e) => updateSecurity('allowTechnicianProfileEdit', e.target.checked)}
                      disabled={isReadOnly}
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                {/* Role Permissions Matrix Overview */}
                <div style={{ borderTop: '1px solid var(--lab-set-slate-200)', paddingTop: '1.25rem' }}>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, margin: '0 0 1rem 0', color: 'var(--lab-set-slate-800)' }}>
                    Laboratory RBAC Authority Matrix
                  </h4>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Role Name</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Sample Collect</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Results Entry</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Verification</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Publish Reports</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Settings Edit</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600 }}>Lab Technician</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#64748b' }}>Restricted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#64748b' }}>Post-Verify</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#64748b' }}>Read-Only</td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600 }}>Clinical Pathologist / Doctor</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#64748b' }}>Read-Only</td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600 }}>Hospital Administrator</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Granted</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Full Admin</td>
                        </tr>
                        <tr>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600 }}>Super Administrator</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ All</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ All</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ All</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ All</td>
                          <td style={{ padding: '0.65rem 0.85rem', color: '#10b981' }}>âœ“ Platform Admin</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── SECTION J: SUBSYSTEM INTEGRATIONS & STATUS ── */}
          {activeSection === 'integrations' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <Activity size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">Subsystems & Infrastructure Health</h3>
                    <p className="lab-settings-card__subtitle">Real-time status of database, document storage, and diagnostic PDF engines.</p>
                  </div>
                </div>

                <button
                  type="button"
                  className="lab-btn lab-btn--primary"
                  onClick={handleRunProbes}
                  disabled={probing}
                >
                  <RefreshCw size={14} className={probing ? 'lab-spin' : ''} />
                  <span>{probing ? 'Running Diagnostics...' : 'Run Connection Probes'}</span>
                </button>
              </div>

              <div className="lab-settings-card__body">
                <div className="lab-probes-grid">
                  <div className="lab-probe-card">
                    <div className="lab-probe-card-header">
                      <div className="lab-probe-card-title">MongoDB Primary Cluster</div>
                      <span className="lab-badge lab-badge--green">{systemStatus?.database?.status || 'Connected'}</span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--lab-set-slate-500)' }}>
                      Engine: {systemStatus?.database?.engine || 'MongoDB v6.x'}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--lab-set-slate-400)' }}>
                      ReadyState: {systemStatus?.database?.readyState === 1 ? '1 (Connected)' : '0'}
                    </div>
                  </div>

                  <div className="lab-probe-card">
                    <div className="lab-probe-card-header">
                      <div className="lab-probe-card-title">Email Dispatch Service</div>
                      <span className="lab-badge lab-badge--cyan">{systemStatus?.emailProvider?.status || 'Active'}</span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--lab-set-slate-500)' }}>
                      Transport: {systemStatus?.emailProvider?.host || 'SMTP / Simulated'}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--lab-set-slate-400)' }}>
                      Status: Idempotent Retries Ready
                    </div>
                  </div>

                  <div className="lab-probe-card">
                    <div className="lab-probe-card-header">
                      <div className="lab-probe-card-title">Digital PDF Engine</div>
                      <span className="lab-badge lab-badge--green">{systemStatus?.pdfEngine?.status || 'Operational'}</span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--lab-set-slate-500)' }}>
                      Standard: ISO 32000-1 / PDF-1.4
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--lab-set-slate-400)' }}>
                      Status: High-Throughput Binary Generator
                    </div>
                  </div>

                  <div className="lab-probe-card">
                    <div className="lab-probe-card-header">
                      <div className="lab-probe-card-title">Clinical Audit Logger</div>
                      <span className="lab-badge lab-badge--green">{systemStatus?.auditLogger?.status || 'Enforced'}</span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--lab-set-slate-500)' }}>
                      Compliance: HIPAA Security Rule
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--lab-set-slate-400)' }}>
                      Target: AuditLog Collection
                    </div>
                  </div>
                </div>

                {/* Probe Execution Details */}
                {probeResults && (
                  <div style={{ marginTop: '1rem', padding: '1rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <strong style={{ fontSize: '0.875rem', color: 'var(--lab-set-slate-800)' }}>
                        Live Probe Response ({probeResults.totalLatencyMs}ms Total)
                      </strong>
                      <span style={{ fontSize: '0.75rem', color: 'var(--lab-set-slate-500)' }}>
                        Tested: {formatDateTime(probeResults.timestamp)}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {probeResults.subsystems?.map((sub, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8125rem', padding: '0.45rem 0.65rem', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <CheckCircle2 size={15} style={{ color: '#10b981' }} />
                            <span>{sub.name}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <span style={{ color: '#64748b' }}>{sub.details}</span>
                            <span className="lab-badge lab-badge--cyan" style={{ fontSize: '0.7rem' }}>
                              {sub.latencyMs}ms
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── SECTION K: CONFIGURATION CHANGE HISTORY ── */}
          {activeSection === 'history' && (
            <div className="lab-settings-card">
              <div className="lab-settings-card__header">
                <div className="lab-settings-card__title-group">
                  <History size={18} style={{ color: 'var(--lab-set-primary)' }} />
                  <div>
                    <h3 className="lab-settings-card__title">Laboratory Configuration Audit History</h3>
                    <p className="lab-settings-card__subtitle">Immutable record of changes to laboratory operational policies and workflows.</p>
                  </div>
                </div>

                </div>

              <div className="lab-settings-card__body">
                {historyLoading ? (
                  <div style={{ textAlign: 'center', padding: '2rem' }}>
                    <RefreshCw size={24} className="lab-spin" style={{ color: 'var(--lab-set-primary)', margin: '0 auto' }} />
                    <p style={{ marginTop: '0.5rem', fontSize: '0.875rem', color: 'var(--lab-set-slate-500)' }}>
                      Loading configuration audit log...
                    </p>
                  </div>
                ) : historyLogs.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--lab-set-slate-500)' }}>
                    <History size={36} style={{ color: 'var(--lab-set-slate-400)', margin: '0 auto 0.5rem auto' }} />
                    <p style={{ margin: 0, fontWeight: 600 }}>No configuration change records found.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {historyLogs.map((log, idx) => (
                      <div key={log._id || idx} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '0.85rem 1rem', background: '#fafbfc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                            <span className="lab-badge lab-badge--cyan" style={{ fontSize: '0.7rem' }}>
                              {log.action}
                            </span>
                            <span style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--lab-set-slate-900)' }}>
                              Modified by {log.userEmail || 'Administrator'}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--lab-set-slate-600)' }}>
                            {log.details && typeof log.details === 'object' && log.details.updatedSections ? (
                              <span>Updated Sections: {log.details.updatedSections.join(', ')}</span>
                            ) : (
                              <span>Configuration modified and saved to MongoDB.</span>
                            )}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right', fontSize: '0.75rem', color: 'var(--lab-set-slate-500)' }}>
                          <div>{formatDateTime(log.createdAt || log.timestamp)}</div>
                          {log.ipAddress && <div style={{ marginTop: '0.15rem' }}>IP: {log.ipAddress}</div>}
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

      {/* ── MODAL: CONFIRM RESET TO DEFAULTS ── */}
      {showResetModal && (
        <div className="lab-modal-overlay" onClick={() => setShowResetModal(false)}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <h3 className="lab-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--lab-set-danger)' }}>
                <AlertTriangle size={18} />
                <span>Reset Laboratory Configuration</span>
              </h3>
              <button
                type="button"
                className="lab-icon-action-btn"
                onClick={() => setShowResetModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="lab-modal-body">
              <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--lab-set-slate-700)' }}>
                Are you sure you want to reset all laboratory application settings to baseline clinical defaults?
              </p>
              <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--lab-set-slate-500)' }}>
                This will reset barcode prefixes to `SMP-`, priority to `Routine`, and restore default report letterhead text. Existing clinical test orders and verified patient reports will not be affected.
              </p>
            </div>

            <div className="lab-modal-footer">
              <button
                type="button"
                className="lab-btn lab-btn--secondary"
                onClick={() => setShowResetModal(false)}
                disabled={resetting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="lab-btn lab-btn--danger"
                onClick={handleResetDefaults}
                disabled={resetting}
              >
                {resetting ? (
                  <>
                    <RefreshCw size={14} className="lab-spin" />
                    <span>Resetting...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw size={14} />
                    <span>Confirm Reset</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
