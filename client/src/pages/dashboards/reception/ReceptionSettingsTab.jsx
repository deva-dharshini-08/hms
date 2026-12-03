/**
 * Reception & Front Desk – Application Settings Master Component
 *
 * Full-stack configuration dashboard across 13 operational and administrative categories:
 * 1. General Application Settings (Hospital name, timezone, currency, date/time format)
 * 2. Hospital & Branch Settings (Branch code, address, capacity, operating hours)
 * 3. Reception & Front Desk Settings (Workstation desk, default clinic, walk-in defaults, search rules)
 * 4. Patient Registration Settings (Required fields, duplicate check rules, consent enforcement)
 * 5. Appointment Settings (Default slot duration, reminder lead times, cancellation buffer)
 * 6. Check-In & Check-Out Settings (Duplicate check-in prevention, consultation complete requirement)
 * 7. Queue & Token Settings (STAT emergency priority handling, waiting time display rules)
 * 8. Notification Settings (In-app, email, SMS, push channels & operational subscriptions)
 * 9. Billing Coordination Settings (Currency symbol, receipt print templates, payment methods)
 * 10. User Preferences (Language, theme, table density, date/time formats)
 * 11. Security & Access Settings (Password policy, session timeout, active sessions, audit logging)
 * 12. Branding & Appearance (Hospital logo, primary colors, header/footer text)
 * 13. System Information (HMS version, build, runtime status, MongoDB connection health)
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Settings,
  Building,
  Building2,
  Clock,
  Calendar,
  User,
  Users,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Save,
  RotateCcw,
  Search,
  Sliders,
  ShieldCheck,
  FileText,
  CreditCard,
  Bell,
  Palette,
  Monitor,
  Info,
  Lock,
  X,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import './ReceptionSettingsTab.css';

// Predefined available departments for reception workstation routing
const AVAILABLE_DEPARTMENTS = [
  'General Medicine',
  'Cardiology',
  'Neurology',
  'Orthopedics',
  'Pediatrics',
  'Gynecology & Obstetrics',
  'Dermatology',
  'Ophthalmology',
  'ENT (Otolaryngology)',
  'Emergency & Trauma Care',
  'Oncology',
  'Psychiatry',
];

// Predefined receipt templates
const RECEIPT_TEMPLATES = [
  'Standard Thermal 80mm',
  'Compact Thermal 58mm',
  'A4 Standard Invoice Layout',
  'Detailed Itemized Breakdown (A4)',
];

// Predefined payment methods
const PAYMENT_METHODS = ['Cash', 'Card', 'Insurance', 'UPI / QR', 'Bank Transfer', 'Cheque'];

export default function ReceptionSettingsTab({ user, onNavigateTab: _onNavigateTab }) {
  // ─── State ────────────────────────────────────────────────────────
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error' | 'info', text: '' }

  // Baseline loaded settings (for dirty state detection)
  const [originalSettings, setOriginalSettings] = useState(null);

  // Live editable settings state (13 categories)
  const [settings, setSettings] = useState({
    general: {},
    hospitalBranch: {},
    workstation: {},
    patientRegistration: {},
    appointments: {},
    checkInOut: {},
    queue: {},
    notifications: {},
    billing: {},
    userPreferences: {},
    security: {},
    branding: {},
    systemInfo: {},
  });

  const [metadata, setMetadata] = useState({
    isAdmin: false,
    role: user?.roleName || 'RECEPTIONIST',
    branchCode: 'MAIN-01',
    updatedAt: null,
    updatedByEmail: '',
  });

  // ─── Fetch Settings from Backend ──────────────────────────────────
  const fetchSettings = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const res = await receptionService.getSettings();
      const sPayload = res?.data?.data || res?.data || null;
      if ((res?.success || res?.data?.success) && sPayload?.categories) {
        const { categories, metadata: meta } = sPayload;
        const mapped = {
          general: categories.general?.fields || {},
          hospitalBranch: categories.hospitalBranch?.fields || {},
          workstation: categories.workstation?.fields || {},
          patientRegistration: categories.patientRegistration?.fields || {},
          appointments: categories.appointments?.fields || {},
          checkInOut: categories.checkInOut?.fields || {},
          queue: categories.queue?.fields || {},
          notifications: categories.notifications?.fields || {},
          billing: categories.billing?.fields || {},
          userPreferences: categories.userPreferences?.fields || {},
          security: categories.security?.fields || {},
          branding: categories.branding?.fields || {},
          systemInfo: categories.systemInfo?.fields || {},
        };

        setSettings(mapped);
        setOriginalSettings(JSON.parse(JSON.stringify(mapped)));
        if (meta) setMetadata(meta);
      }
    } catch (err) {
      console.error('Error fetching reception settings:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load settings. Please try again.',
      });
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  // ─── Dirty State Calculation ──────────────────────────────────────
  const isDirty = useMemo(() => {
    if (!originalSettings) return false;
    return JSON.stringify(settings) !== JSON.stringify(originalSettings);
  }, [settings, originalSettings]);

  // ─── Input Change Handlers ────────────────────────────────────────
  const handleFieldChange = (category, field, value) => {
    setSettings((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        [field]: value,
      },
    }));
  };

  const handleDiscardChanges = () => {
    if (originalSettings) {
      setSettings(JSON.parse(JSON.stringify(originalSettings)));
      setFeedback({
        type: 'info',
        text: 'Unsaved modifications discarded.',
      });
    }
  };

  // ─── Save Changes ─────────────────────────────────────────────────
  const handleSaveSettings = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        workstation: settings.workstation,
        patientRegistration: settings.patientRegistration,
        appointments: settings.appointments,
        checkInOut: settings.checkInOut,
        queue: settings.queue,
        notifications: settings.notifications,
        billing: settings.billing,
        userPreferences: settings.userPreferences,
      };

      // If user is Admin, they can also save general and branding
      if (metadata.isAdmin) {
        payload.general = settings.general;
        payload.branding = settings.branding;
      }

      const res = await receptionService.updateSettings(payload);
      const uPayload = res?.data?.data || res?.data || null;
      if ((res?.success || res?.data?.success) && uPayload?.categories) {
        const { categories, metadata: meta } = uPayload;
        const mapped = {
          general: categories.general?.fields || {},
          hospitalBranch: categories.hospitalBranch?.fields || {},
          workstation: categories.workstation?.fields || {},
          patientRegistration: categories.patientRegistration?.fields || {},
          appointments: categories.appointments?.fields || {},
          checkInOut: categories.checkInOut?.fields || {},
          queue: categories.queue?.fields || {},
          notifications: categories.notifications?.fields || {},
          billing: categories.billing?.fields || {},
          userPreferences: categories.userPreferences?.fields || {},
          security: categories.security?.fields || {},
          branding: categories.branding?.fields || {},
          systemInfo: categories.systemInfo?.fields || {},
        };

        setSettings(mapped);
        setOriginalSettings(JSON.parse(JSON.stringify(mapped)));
        if (meta) setMetadata(meta);

        setFeedback({
          type: 'success',
          text: 'Reception settings saved and applied successfully!',
        });
      }
    } catch (err) {
      console.error('Error saving reception settings:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save settings. Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  // ─── Reset Settings ───────────────────────────────────────────────
  const handleResetSettings = async () => {
    setResetting(true);
    try {
      const res = await receptionService.resetSettings();
      const rPayload = res?.data?.data || res?.data || null;
      if ((res?.success || res?.data?.success) && rPayload?.categories) {
        const { categories, metadata: meta } = rPayload;
        const mapped = {
          general: categories.general?.fields || {},
          hospitalBranch: categories.hospitalBranch?.fields || {},
          workstation: categories.workstation?.fields || {},
          patientRegistration: categories.patientRegistration?.fields || {},
          appointments: categories.appointments?.fields || {},
          checkInOut: categories.checkInOut?.fields || {},
          queue: categories.queue?.fields || {},
          notifications: categories.notifications?.fields || {},
          billing: categories.billing?.fields || {},
          userPreferences: categories.userPreferences?.fields || {},
          security: categories.security?.fields || {},
          branding: categories.branding?.fields || {},
          systemInfo: categories.systemInfo?.fields || {},
        };

        setSettings(mapped);
        setOriginalSettings(JSON.parse(JSON.stringify(mapped)));
        if (meta) setMetadata(meta);

        setShowResetModal(false);
        setFeedback({
          type: 'success',
          text: 'Reception operational settings restored to factory defaults.',
        });
      }
    } catch (err) {
      console.error('Error resetting reception settings:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to reset settings.',
      });
    } finally {
      setResetting(false);
    }
  };

  // ─── Categories Metadata Definition ───────────────────────────────
  const categoryDefinitions = useMemo(
    () => [
      {
        id: 'general',
        title: 'General Application',
        shortDesc: 'Hospital identity, locale & global time formats',
        icon: Building,
        badge: metadata.isAdmin ? 'Admin Editable' : 'Managed by Hospital Administration',
        badgeType: metadata.isAdmin ? 'rec-badge-editable' : 'rec-badge-admin',
        editable: metadata.isAdmin,
      },
      {
        id: 'hospitalBranch',
        title: 'Hospital & Branch',
        shortDesc: 'Operating campus, address & facility hours',
        icon: Building2,
        badge: metadata.isAdmin ? 'Admin Editable' : 'Managed by Hospital Administration',
        badgeType: metadata.isAdmin ? 'rec-badge-editable' : 'rec-badge-admin',
        editable: metadata.isAdmin,
      },
      {
        id: 'workstation',
        title: 'Front Desk Workstation',
        shortDesc: 'Desk station, default clinic & interface behavior',
        icon: Sliders,
        badge: 'Editable by Reception',
        badgeType: 'rec-badge-editable',
        editable: true,
      },
      {
        id: 'patientRegistration',
        title: 'Patient Registration',
        shortDesc: 'Mandatory fields, duplicate validation & consent rules',
        icon: Users,
        badge: 'Editable by Reception',
        badgeType: 'rec-badge-editable',
        editable: true,
      },
      {
        id: 'appointments',
        title: 'Appointment Rules',
        shortDesc: 'Slot durations, overbooking & lead times',
        icon: Calendar,
        badge: 'Editable by Reception',
        badgeType: 'rec-badge-editable',
        editable: true,
      },
      {
        id: 'checkInOut',
        title: 'Check-In & Check-Out',
        shortDesc: 'Arrival validation, badge printing & visit exit',
        icon: Clock,
        badge: 'Editable by Reception',
        badgeType: 'rec-badge-editable',
        editable: true,
      },
      {
        id: 'queue',
        title: 'Queue & Token Management',
        shortDesc: 'Token prefixes, emergency priority & audio chimes',
        icon: FileText,
        badge: 'Editable by Reception',
        badgeType: 'rec-badge-editable',
        editable: true,
      },
      {
        id: 'notifications',
        title: 'Operational Notifications',
        shortDesc: 'Arrival alerts, doctor delays & SMS notifications',
        icon: Bell,
        badge: 'Editable by Reception',
        badgeType: 'rec-badge-editable',
        editable: true,
      },
      {
        id: 'billing',
        title: 'Billing Coordination',
        shortDesc: 'Desk payment methods, receipt styles & discounts',
        icon: CreditCard,
        badge: 'Editable by Reception',
        badgeType: 'rec-badge-editable',
        editable: true,
      },
      {
        id: 'userPreferences',
        title: 'User Preferences',
        shortDesc: 'Theme, language, date formats & table density',
        icon: User,
        badge: 'Editable by User',
        badgeType: 'rec-badge-editable',
        editable: true,
      },
      {
        id: 'security',
        title: 'Security & Access Control',
        shortDesc: 'Password policies, active sessions & audit trails',
        icon: ShieldCheck,
        badge: 'System Security Policy',
        badgeType: 'rec-badge-system',
        editable: false,
      },
      {
        id: 'branding',
        title: 'Branding & Appearance',
        shortDesc: 'Hospital brand colors, logo & header text',
        icon: Palette,
        badge: metadata.isAdmin ? 'Admin Editable' : 'Managed by Hospital Administration',
        badgeType: metadata.isAdmin ? 'rec-badge-editable' : 'rec-badge-admin',
        editable: metadata.isAdmin,
      },
      {
        id: 'systemInfo',
        title: 'System Information',
        shortDesc: 'Platform build, runtime status & database telemetry',
        icon: Monitor,
        badge: 'Telemetry Diagnostics',
        badgeType: 'rec-badge-system',
        editable: false,
      },
    ],
    [metadata.isAdmin]
  );

  // ─── Search & Category Filtering ──────────────────────────────────
  const filteredCategories = useMemo(() => {
    let list = categoryDefinitions;

    if (activeCategory !== 'all') {
      list = list.filter((cat) => cat.id === activeCategory);
    }

    if (!searchQuery.trim()) return list;

    const query = searchQuery.toLowerCase().trim();
    return list.filter((cat) => {
      // Match category title or shortDesc
      if (cat.title.toLowerCase().includes(query) || cat.shortDesc.toLowerCase().includes(query)) {
        return true;
      }
      // Match fields inside category
      const fields = settings[cat.id] || {};
      return Object.entries(fields).some(([key, val]) => {
        const keyMatch = key.toLowerCase().includes(query);
        const valMatch = typeof val === 'string' && val.toLowerCase().includes(query);
        return keyMatch || valMatch;
      });
    });
  }, [categoryDefinitions, activeCategory, searchQuery, settings]);

  if (loading) {
    return (
      <div className="rec-settings-container">
        <div className="rec-settings-header">
          <div className="rec-settings-title-group">
            <h2>
              <Settings size={24} /> Application Settings
            </h2>
            <p>Loading application configuration...</p>
          </div>
        </div>
        <div style={{ textAlign: 'center', padding: '4rem 0', color: '#64748b' }}>
          <RefreshCw size={36} className="animate-spin" style={{ margin: '0 auto 1rem auto' }} />
          <p>Retrieving hospital settings, workstation preferences, and telemetry...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rec-settings-container">
      {/* ── Top Header ── */}
      <div className="rec-settings-header">
        <div className="rec-settings-title-group">
          <h2>
            <Settings size={24} /> Reception Application Settings
          </h2>
          <p>
            Configure front-desk operational defaults, patient registration validation, queue management, and workstation preferences.
          </p>
        </div>

        <div className="rec-settings-header-actions">
          {/* Search Bar */}
          <div className="rec-settings-search-bar">
            <Search size={16} className="rec-settings-search-icon" />
            <input
              type="text"
              className="rec-settings-search-input"
              placeholder="Search all 13 setting categories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="rec-settings-clear-search"
                onClick={() => setSearchQuery('')}
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Reset to Defaults button */}
          <button
            type="button"
            className="rec-btn rec-btn-outline"
            onClick={() => setShowResetModal(true)}
            title="Reset front-desk operational settings to initial defaults"
          >
            <RotateCcw size={16} /> Reset Defaults
          </button>

          {/* Refresh button */}
          {/* Save Changes button */}
          <button
            type="button"
            className="rec-btn rec-btn-primary"
            disabled={!isDirty || saving}
            onClick={handleSaveSettings}
          >
            {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* ── Feedback Banner ── */}
      {feedback && (
        <div className={`rec-settings-feedback ${feedback.type}`}>
          <div className="rec-settings-feedback-content">
            {feedback.type === 'success' && <CheckCircle2 size={18} />}
            {feedback.type === 'error' && <AlertCircle size={18} />}
            {feedback.type === 'info' && <Info size={18} />}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            className="rec-settings-feedback-close"
            onClick={() => setFeedback(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ── Unsaved Changes Alert Bar ── */}
      {isDirty && (
        <div className="rec-unsaved-bar">
          <div className="rec-unsaved-content">
            <AlertTriangle size={18} />
            <span>You have modified settings that have not yet been committed to the database.</span>
          </div>
          <div className="rec-unsaved-actions">
            <button
              type="button"
              className="rec-btn rec-btn-outline"
              style={{ padding: '0.375rem 0.75rem', fontSize: '0.8125rem' }}
              onClick={handleDiscardChanges}
            >
              Discard
            </button>
            <button
              type="button"
              className="rec-btn rec-btn-primary"
              style={{ padding: '0.375rem 0.75rem', fontSize: '0.8125rem' }}
              disabled={saving}
              onClick={handleSaveSettings}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}

      {/* ── Main Layout (Sidebar + Content) ── */}
      <div className="rec-settings-layout">
        {/* Navigation Sidebar */}
        <aside className="rec-settings-sidebar">
          <div className="rec-settings-sidebar-header">Categories ({categoryDefinitions.length})</div>
          <nav className="rec-settings-nav-list">
            <button
              type="button"
              className={`rec-settings-nav-item ${activeCategory === 'all' ? 'active' : ''}`}
              onClick={() => setActiveCategory('all')}
            >
              <div className="rec-settings-nav-item-left">
                <Sliders size={16} />
                <span>All Categories</span>
              </div>
              <span className="rec-nav-pill-count">{categoryDefinitions.length}</span>
            </button>

            {categoryDefinitions.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`rec-settings-nav-item ${activeCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <div className="rec-settings-nav-item-left">
                    <Icon size={16} />
                    <span>{cat.title}</span>
                  </div>
                  {cat.editable && <span className="rec-nav-pill-count" style={{ background: '#dcfce7', color: '#15803d' }}>✓</span>}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Content Area */}
        <main className="rec-settings-content">
          {filteredCategories.length === 0 && (
            <div className="rec-settings-empty">
              <Search size={40} />
              <h4>No settings match your search</h4>
              <p>We could not find any settings matching &quot;{searchQuery}&quot;. Try adjusting your keywords.</p>
              <button
                type="button"
                className="rec-btn rec-btn-outline"
                style={{ marginTop: '1rem' }}
                onClick={() => setSearchQuery('')}
              >
                Clear Search
              </button>
            </div>
          )}

          {filteredCategories.map((cat) => {
            const Icon = cat.icon;
            const categoryData = settings[cat.id] || {};

            return (
              <section key={cat.id} id={`section-${cat.id}`} className="rec-settings-card">
                {/* Card Header */}
                <div className="rec-settings-card-header">
                  <div className="rec-settings-card-header-left">
                    <div className="rec-settings-card-icon">
                      <Icon size={20} />
                    </div>
                    <div className="rec-settings-card-title">
                      <h3>{cat.title}</h3>
                      <p>{cat.shortDesc}</p>
                    </div>
                  </div>
                  <span className={`rec-badge ${cat.badgeType}`}>{cat.badge}</span>
                </div>

                {/* Card Body */}
                <div className="rec-settings-card-body">
                  {/* Category 1: General Application Settings */}
                  {cat.id === 'general' && (
                    <>
                      {!metadata.isAdmin && (
                        <div className="rec-admin-notice">
                          <Lock size={16} />
                          <div>
                            <strong>Hospital Administration Managed:</strong> Global facility name, registration number,
                            currency, and emergency hotline are managed centrally by Hospital Administration.
                          </div>
                        </div>
                      )}
                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Hospital Name</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.hospitalName || ''}
                            disabled={!metadata.isAdmin}
                            onChange={(e) => handleFieldChange('general', 'hospitalName', e.target.value)}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Registration / License Number</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.registrationNumber || ''}
                            disabled={!metadata.isAdmin}
                            onChange={(e) => handleFieldChange('general', 'registrationNumber', e.target.value)}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Hospital Tagline</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.tagline || ''}
                            disabled={!metadata.isAdmin}
                            onChange={(e) => handleFieldChange('general', 'tagline', e.target.value)}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Timezone</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.timezone || ''}
                            disabled={!metadata.isAdmin}
                            onChange={(e) => handleFieldChange('general', 'timezone', e.target.value)}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Billing Currency & Symbol</label>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <input
                              type="text"
                              className="rec-input"
                              style={{ width: '80px' }}
                              value={categoryData.currencySymbol || '$'}
                              disabled={!metadata.isAdmin}
                              onChange={(e) => handleFieldChange('general', 'currencySymbol', e.target.value)}
                            />
                            <input
                              type="text"
                              className="rec-input"
                              value={categoryData.currency || 'USD'}
                              disabled={!metadata.isAdmin}
                              onChange={(e) => handleFieldChange('general', 'currency', e.target.value)}
                            />
                          </div>
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Emergency Hotline</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.emergencyHotline || ''}
                            disabled={!metadata.isAdmin}
                            onChange={(e) => handleFieldChange('general', 'emergencyHotline', e.target.value)}
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {/* Category 2: Hospital & Branch Settings */}
                  {cat.id === 'hospitalBranch' && (
                    <>
                      <div className="rec-admin-notice">
                        <Building size={16} />
                        <div>
                          <strong>Operating Branch Location:</strong> Receptionist is currently logged into branch{' '}
                          <code>{categoryData.branchCode || 'MAIN-01'}</code> ({categoryData.branchName || 'Main Hospital Campus'}).
                        </div>
                      </div>

                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Branch Code</label>
                          <input type="text" className="rec-input" value={categoryData.branchCode || 'MAIN-01'} disabled />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Branch Campus Name</label>
                          <input type="text" className="rec-input" value={categoryData.branchName || ''} disabled />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Street Address</label>
                          <input type="text" className="rec-input" value={categoryData.street || ''} disabled />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">City, State & Country</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={`${categoryData.city || ''}, ${categoryData.state || ''} ${categoryData.postalCode || ''}, ${categoryData.country || ''}`}
                            disabled
                          />
                        </div>
                      </div>

                      <div className="rec-field-group">
                        <label className="rec-field-label">Operating Hours</label>
                        <table className="rec-hours-table">
                          <thead>
                            <tr>
                              <th>Day</th>
                              <th>Opening Time</th>
                              <th>Closing Time</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Array.isArray(categoryData.operatingHours) &&
                              categoryData.operatingHours.map((h, idx) => (
                                <tr key={idx}>
                                  <td>{h.day}</td>
                                  <td>{h.openTime}</td>
                                  <td>{h.closeTime}</td>
                                  <td>{h.isClosed ? 'Closed' : 'Open'}</td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  {/* Category 3: Reception & Front Desk Workstation Settings */}
                  {cat.id === 'workstation' && (
                    <>
                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Desk / Station Identifier</label>
                          <p className="rec-field-desc">Used on token slips, receipts, and patient logs.</p>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.deskNumber || ''}
                            onChange={(e) => handleFieldChange('workstation', 'deskNumber', e.target.value)}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Default Consultation Department</label>
                          <p className="rec-field-desc">Pre-selected clinic when booking walk-ins.</p>
                          <select
                            className="rec-select"
                            value={categoryData.defaultDepartment || 'General Medicine'}
                            onChange={(e) => handleFieldChange('workstation', 'defaultDepartment', e.target.value)}
                          >
                            {AVAILABLE_DEPARTMENTS.map((dept) => (
                              <option key={dept} value={dept}>
                                {dept}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Live Table Auto-Refresh Interval (Seconds)</label>
                          <p className="rec-field-desc">Background polling frequency for queues & appointments (10 - 300s).</p>
                          <input
                            type="number"
                            min="10"
                            max="300"
                            className="rec-input"
                            value={categoryData.refreshIntervalSeconds ?? 30}
                            onChange={(e) => handleFieldChange('workstation', 'refreshIntervalSeconds', Number(e.target.value))}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Default Table Rows per Page</label>
                          <p className="rec-field-desc">Number of records shown per page across tables.</p>
                          <select
                            className="rec-select"
                            value={categoryData.tablePageSize ?? 15}
                            onChange={(e) => handleFieldChange('workstation', 'tablePageSize', Number(e.target.value))}
                          >
                            <option value="10">10 records</option>
                            <option value="15">15 records (Recommended)</option>
                            <option value="25">25 records</option>
                            <option value="50">50 records</option>
                          </select>
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Minimum Search Characters</label>
                          <p className="rec-field-desc">Character length required before patient autocomplete triggers.</p>
                          <input
                            type="number"
                            min="1"
                            max="6"
                            className="rec-input"
                            value={categoryData.searchMinChars ?? 2}
                            onChange={(e) => handleFieldChange('workstation', 'searchMinChars', Number(e.target.value))}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Default Landing Tab</label>
                          <p className="rec-field-desc">Module tab displayed immediately upon login.</p>
                          <select
                            className="rec-select"
                            value={categoryData.defaultViewTab || 'overview'}
                            onChange={(e) => handleFieldChange('workstation', 'defaultViewTab', e.target.value)}
                          >
                            <option value="overview">Overview Dashboard</option>
                            <option value="patient-reg">Patient Registration</option>
                            <option value="appointments">Appointments</option>
                            <option value="checkin-out">Check-In / Check-Out</option>
                            <option value="queue-tokens">Queue & Tokens</option>
                            <option value="opd-registration">OPD Registration</option>
                            <option value="search-patient">Patient Search</option>
                          </select>
                        </div>
                      </div>

                      {/* Toggles */}
                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Auto-Open Token Slip on Check-In</span>
                          <span className="rec-toggle-subtitle">
                            Automatically triggers the print preview window when a patient check-in completes.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.autoOpenTokenOnCheckIn)}
                            onChange={(e) => handleFieldChange('workstation', 'autoOpenTokenOnCheckIn', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Enable Front-Desk Sound Alerts</span>
                          <span className="rec-toggle-subtitle">
                            Plays an audio notification chime on emergency STAT arrivals and urgent queue calls.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.enableSoundAlerts)}
                            onChange={(e) => handleFieldChange('workstation', 'enableSoundAlerts', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Allow Quick Walk-In Registration</span>
                          <span className="rec-toggle-subtitle">
                            Enables 1-click expedited registration for emergency and walk-in patients with partial details.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.allowQuickWalkIn)}
                            onChange={(e) => handleFieldChange('workstation', 'allowQuickWalkIn', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>
                    </>
                  )}

                  {/* Category 4: Patient Registration Settings */}
                  {cat.id === 'patientRegistration' && (
                    <>
                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Default Country Code</label>
                          <p className="rec-field-desc">Default phone dialing prefix pre-filled on registration.</p>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.defaultCountryCode || '+1'}
                            onChange={(e) => handleFieldChange('patientRegistration', 'defaultCountryCode', e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Require National ID / SSN</span>
                          <span className="rec-toggle-subtitle">
                            Blocks registration form submission if National ID / Social Security number is empty.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.requireNationalId)}
                            onChange={(e) => handleFieldChange('patientRegistration', 'requireNationalId', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Check Duplicate Phone Numbers</span>
                          <span className="rec-toggle-subtitle">
                            Performs real-time duplicate phone validation to prevent duplicate MRN creation.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.checkDuplicatePhone)}
                            onChange={(e) => handleFieldChange('patientRegistration', 'checkDuplicatePhone', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Check Duplicate National ID</span>
                          <span className="rec-toggle-subtitle">
                            Alerts front desk staff if an entered National ID already exists in the patient registry.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.checkDuplicateNationalId)}
                            onChange={(e) => handleFieldChange('patientRegistration', 'checkDuplicateNationalId', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Require Emergency Contact Details</span>
                          <span className="rec-toggle-subtitle">
                            Mandates next-of-kin / emergency contact name and phone number on registration.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.requireEmergencyContact)}
                            onChange={(e) => handleFieldChange('patientRegistration', 'requireEmergencyContact', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Enforce Data Accuracy & Consent Confirmation</span>
                          <span className="rec-toggle-subtitle">
                            Requires front-desk staff to confirm patient privacy policy and medical consent checkboxes.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.enforceConsentConfirmation)}
                            onChange={(e) => handleFieldChange('patientRegistration', 'enforceConsentConfirmation', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>
                    </>
                  )}

                  {/* Category 5: Appointment Settings */}
                  {cat.id === 'appointments' && (
                    <>
                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Default Slot Duration (Minutes)</label>
                          <p className="rec-field-desc">Default consultation appointment duration.</p>
                          <input
                            type="number"
                            min="10"
                            max="120"
                            step="5"
                            className="rec-input"
                            value={categoryData.defaultSlotDurationMinutes ?? 30}
                            onChange={(e) => handleFieldChange('appointments', 'defaultSlotDurationMinutes', Number(e.target.value))}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">SMS/Email Reminder Lead Time (Hours)</label>
                          <p className="rec-field-desc">Hours before appointment time when automatic reminder triggers.</p>
                          <input
                            type="number"
                            min="1"
                            max="72"
                            className="rec-input"
                            value={categoryData.reminderLeadHours ?? 24}
                            onChange={(e) => handleFieldChange('appointments', 'reminderLeadHours', Number(e.target.value))}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Cancellation Notice Buffer (Hours)</label>
                          <p className="rec-field-desc">Minimum notice required prior to scheduled slot for fee-free cancel.</p>
                          <input
                            type="number"
                            min="0"
                            max="48"
                            className="rec-input"
                            value={categoryData.cancellationNoticeHours ?? 2}
                            onChange={(e) => handleFieldChange('appointments', 'cancellationNoticeHours', Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Allow Overbooking Beyond Slot Limit</span>
                          <span className="rec-toggle-subtitle">
                            Enables receptionists to book patients into full slots in urgent or clinical demand situations.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.allowOverbooking)}
                            onChange={(e) => handleFieldChange('appointments', 'allowOverbooking', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Auto-Confirm Front-Desk Bookings</span>
                          <span className="rec-toggle-subtitle">
                            Marks front-desk bookings as &quot;Confirmed&quot; immediately without requiring external doctor approval.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.autoConfirmBooking)}
                            onChange={(e) => handleFieldChange('appointments', 'autoConfirmBooking', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>
                    </>
                  )}

                  {/* Category 6: Check-In & Check-Out Settings */}
                  {cat.id === 'checkInOut' && (
                    <>
                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Early Check-In Window (Minutes)</label>
                          <p className="rec-field-desc">How early before scheduled appointment a patient can check in.</p>
                          <input
                            type="number"
                            min="0"
                            max="240"
                            className="rec-input"
                            value={categoryData.allowEarlyCheckInMinutes ?? 60}
                            onChange={(e) => handleFieldChange('checkInOut', 'allowEarlyCheckInMinutes', Number(e.target.value))}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Late Check-In Window (Minutes)</label>
                          <p className="rec-field-desc">Minutes past appointment time after which patient is flagged late.</p>
                          <input
                            type="number"
                            min="0"
                            max="180"
                            className="rec-input"
                            value={categoryData.allowLateCheckInMinutes ?? 30}
                            onChange={(e) => handleFieldChange('checkInOut', 'allowLateCheckInMinutes', Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Prevent Duplicate Same-Day Check-Ins</span>
                          <span className="rec-toggle-subtitle">
                            Disallows checking in an already active patient visit for the same doctor on the same day.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.preventDuplicateCheckIn)}
                            onChange={(e) => handleFieldChange('checkInOut', 'preventDuplicateCheckIn', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Enforce Doctor Consultation Complete Before Check-Out</span>
                          <span className="rec-toggle-subtitle">
                            Requires doctor consultation status to be &quot;Completed&quot; before final reception check-out exit.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.enforceConsultationCompleteBeforeCheckOut)}
                            onChange={(e) =>
                              handleFieldChange('checkInOut', 'enforceConsultationCompleteBeforeCheckOut', e.target.checked)
                            }
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Automatically Assign Queue Token on Check-In</span>
                          <span className="rec-toggle-subtitle">
                            Generates sequential token and places patient in doctor waiting room instantly upon arrival.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.autoAssignQueueToken)}
                            onChange={(e) => handleFieldChange('checkInOut', 'autoAssignQueueToken', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>
                    </>
                  )}

                  {/* Category 7: Queue & Token Settings */}
                  {cat.id === 'queue' && (
                    <>
                      <div className="rec-settings-grid-3">
                        <div className="rec-field-group">
                          <label className="rec-field-label">General Token Prefix</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.tokenPrefix || 'TK-'}
                            onChange={(e) => handleFieldChange('queue', 'tokenPrefix', e.target.value)}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">VIP Token Prefix</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.vipTokenPrefix || 'VIP-'}
                            onChange={(e) => handleFieldChange('queue', 'vipTokenPrefix', e.target.value)}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Emergency Token Prefix</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.emergencyTokenPrefix || 'EMG-'}
                            onChange={(e) => handleFieldChange('queue', 'emergencyTokenPrefix', e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Max Queue Capacity per Doctor</label>
                          <input
                            type="number"
                            min="5"
                            max="200"
                            className="rec-input"
                            value={categoryData.maxQueueSizePerDoctor ?? 50}
                            onChange={(e) => handleFieldChange('queue', 'maxQueueSizePerDoctor', Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">STAT Emergency Priority Preemption</span>
                          <span className="rec-toggle-subtitle">
                            Emergency and critical patients are moved to the top of doctor consultation queues automatically.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.enableEmergencyPriority)}
                            onChange={(e) => handleFieldChange('queue', 'enableEmergencyPriority', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Display Estimated Waiting Time to Patients</span>
                          <span className="rec-toggle-subtitle">
                            Calculates and displays expected wait minutes on tokens and lobby public TV displays.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.displayWaitTimeEstimate)}
                            onChange={(e) => handleFieldChange('queue', 'displayWaitTimeEstimate', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Audio Chime on Patient Call</span>
                          <span className="rec-toggle-subtitle">
                            Triggers sound buzzer on public display when a patient token is called into the doctor cabin.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.audioChimeOnCall)}
                            onChange={(e) => handleFieldChange('queue', 'audioChimeOnCall', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>
                    </>
                  )}

                  {/* Category 8: Notification Settings */}
                  {cat.id === 'notifications' && (
                    <>
                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">In-App Reception Desk Alerts</span>
                          <span className="rec-toggle-subtitle">
                            Show live toast notifications inside the HMS interface for incoming visits.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.inAppAlerts)}
                            onChange={(e) => handleFieldChange('notifications', 'inAppAlerts', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">SMS Critical Patient Alerts</span>
                          <span className="rec-toggle-subtitle">
                            Send immediate SMS messages to patients regarding token calls and appointment reminders.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.smsCriticalAlerts)}
                            onChange={(e) => handleFieldChange('notifications', 'smsCriticalAlerts', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Alert on Doctor Schedule Delays</span>
                          <span className="rec-toggle-subtitle">
                            Alert reception desk if a physician consultation is running more than 20 minutes behind schedule.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.alertOnDoctorDelay)}
                            onChange={(e) => handleFieldChange('notifications', 'alertOnDoctorDelay', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Alert on Emergency STAT Admissions</span>
                          <span className="rec-toggle-subtitle">
                            High-priority audio and visual alert when an emergency admission or ambulance dispatch arrives.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.alertOnEmergencyAdmission)}
                            onChange={(e) => handleFieldChange('notifications', 'alertOnEmergencyAdmission', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>
                    </>
                  )}

                  {/* Category 9: Billing Coordination Settings */}
                  {cat.id === 'billing' && (
                    <>
                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Default Payment Method</label>
                          <select
                            className="rec-select"
                            value={categoryData.defaultPaymentMethod || 'Cash'}
                            onChange={(e) => handleFieldChange('billing', 'defaultPaymentMethod', e.target.value)}
                          >
                            {PAYMENT_METHODS.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Receipt Printing Template</label>
                          <select
                            className="rec-select"
                            value={categoryData.receiptTemplate || 'Standard Thermal 80mm'}
                            onChange={(e) => handleFieldChange('billing', 'receiptTemplate', e.target.value)}
                          >
                            {RECEIPT_TEMPLATES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Max Permitted Reception Discount (%)</label>
                          <p className="rec-field-desc">Maximum discount percentage reception staff can apply (0 - 50%).</p>
                          <input
                            type="number"
                            min="0"
                            max="50"
                            className="rec-input"
                            value={categoryData.maxDiscountPercent ?? 10}
                            onChange={(e) => handleFieldChange('billing', 'maxDiscountPercent', Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Require Physical Receipt Print</span>
                          <span className="rec-toggle-subtitle">
                            Forces receipt print confirmation before closing the front-desk payment collection modal.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.requireReceiptPrint)}
                            onChange={(e) => handleFieldChange('billing', 'requireReceiptPrint', e.target.checked)}
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>

                      <div className="rec-toggle-row">
                        <div className="rec-toggle-info">
                          <span className="rec-toggle-title">Enforce Full Payment Before Inpatient Discharge</span>
                          <span className="rec-toggle-subtitle">
                            Blocks hospital discharge clearance if pending invoices remain unpaid without insurance approval.
                          </span>
                        </div>
                        <label className="rec-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(categoryData.enforceFullPaymentBeforeDischarge)}
                            onChange={(e) =>
                              handleFieldChange('billing', 'enforceFullPaymentBeforeDischarge', e.target.checked)
                            }
                          />
                          <span className="rec-slider" />
                        </label>
                      </div>
                    </>
                  )}

                  {/* Category 10: User Preferences */}
                  {cat.id === 'userPreferences' && (
                    <>
                      <div className="rec-settings-grid-3">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Interface Theme</label>
                          <select
                            className="rec-select"
                            value="light"
                            disabled
                          >
                            <option value="light">Light Mode (Standard)</option>
                          </select>
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Interface Language</label>
                          <select
                            className="rec-select"
                            value={categoryData.language || 'en'}
                            onChange={(e) => handleFieldChange('userPreferences', 'language', e.target.value)}
                          >
                            <option value="en">English (US)</option>
                            <option value="es">Español</option>
                            <option value="fr">Français</option>
                            <option value="ar">العربية</option>
                            <option value="hi">हिन्दी</option>
                          </select>
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Table Density</label>
                          <select
                            className="rec-select"
                            value={categoryData.tableDensity || 'comfortable'}
                            onChange={(e) => handleFieldChange('userPreferences', 'tableDensity', e.target.value)}
                          >
                            <option value="comfortable">Comfortable (Standard)</option>
                            <option value="compact">Compact (High Information)</option>
                          </select>
                        </div>
                      </div>

                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Preferred Date Format</label>
                          <select
                            className="rec-select"
                            value={categoryData.dateFormat || 'DD/MM/YYYY'}
                            onChange={(e) => handleFieldChange('userPreferences', 'dateFormat', e.target.value)}
                          >
                            <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 24/11/2026)</option>
                            <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 11/24/2026)</option>
                            <option value="YYYY-MM-DD">YYYY-MM-DD (e.g. 2026-11-24)</option>
                          </select>
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Preferred Time Format</label>
                          <select
                            className="rec-select"
                            value={categoryData.timeFormat || '12h'}
                            onChange={(e) => handleFieldChange('userPreferences', 'timeFormat', e.target.value)}
                          >
                            <option value="12h">12-Hour AM/PM (e.g. 02:30 PM)</option>
                            <option value="24h">24-Hour Military (e.g. 14:30)</option>
                          </select>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Category 11: Security & Access Control */}
                  {cat.id === 'security' && (
                    <>
                      <div className="rec-admin-notice">
                        <ShieldCheck size={16} />
                        <div>
                          <strong>Hospital Information Security Policy:</strong> All access is governed by Role-Based
                          Access Control (RBAC). Session timeouts, credential rotation, and audit logs are enforced system-wide.
                        </div>
                      </div>

                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Current Role</label>
                          <input type="text" className="rec-input" value={categoryData.userRole || 'RECEPTIONIST'} disabled />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Inactivity Session Timeout</label>
                          <input type="text" className="rec-input" value={`${categoryData.sessionTimeoutMinutes || 30} Minutes`} disabled />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Two-Factor Authentication Status</label>
                          <input type="text" className="rec-input" value={categoryData.twoFactorAuthStatus || 'Optional'} disabled />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Active Logged-In Sessions</label>
                          <input type="text" className="rec-input" value={`${categoryData.activeSessionsCount || 1} Device(s)`} disabled />
                        </div>
                      </div>

                      <div className="rec-field-group">
                        <label className="rec-field-label">Password Complexity Policy</label>
                        <input
                          type="text"
                          className="rec-input"
                          value={categoryData.passwordPolicy || 'Minimum 8 characters with at least one uppercase, lowercase, number & symbol.'}
                          disabled
                        />
                      </div>
                    </>
                  )}

                  {/* Category 12: Branding & Appearance */}
                  {cat.id === 'branding' && (
                    <>
                      {!metadata.isAdmin && (
                        <div className="rec-admin-notice">
                          <Lock size={16} />
                          <div>
                            <strong>Hospital Administration Managed:</strong> Logo, color palettes, and header text are managed
                            globally by Super Admin.
                          </div>
                        </div>
                      )}

                      <div className="rec-settings-grid-2">
                        <div className="rec-field-group">
                          <label className="rec-field-label">Header Portal Title</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.headerText || ''}
                            disabled={!metadata.isAdmin}
                            onChange={(e) => handleFieldChange('branding', 'headerText', e.target.value)}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Footer Legal Notice</label>
                          <input
                            type="text"
                            className="rec-input"
                            value={categoryData.footerText || ''}
                            disabled={!metadata.isAdmin}
                            onChange={(e) => handleFieldChange('branding', 'footerText', e.target.value)}
                          />
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Primary Brand Theme Color</label>
                          <div className="rec-color-preview-box">
                            <div className="rec-color-swatch" style={{ background: categoryData.primaryColor || '#0891b2' }} />
                            <span>{categoryData.primaryColor || '#0891B2'}</span>
                          </div>
                        </div>

                        <div className="rec-field-group">
                          <label className="rec-field-label">Secondary Accent Color</label>
                          <div className="rec-color-preview-box">
                            <div className="rec-color-swatch" style={{ background: categoryData.accentColor || '#0f172a' }} />
                            <span>{categoryData.accentColor || '#0F172A'}</span>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Category 13: System Information & Diagnostics */}
                  {cat.id === 'systemInfo' && (
                    <div className="rec-diagnostic-grid">
                      <div className="rec-diagnostic-card">
                        <span className="rec-diagnostic-card-title">HMS Core Platform</span>
                        <span className="rec-diagnostic-card-value">v{categoryData.version || '2.4.0'}</span>
                        <span className="rec-diagnostic-card-sub">Release: {categoryData.build || '2026.11'}</span>
                      </div>

                      <div className="rec-diagnostic-card">
                        <span className="rec-diagnostic-card-title">Runtime Environment</span>
                        <span className="rec-diagnostic-card-value">{categoryData.environment || 'development'}</span>
                        <span className="rec-diagnostic-card-sub">Node: {categoryData.nodeVersion || 'v20.x'}</span>
                      </div>

                      <div className="rec-diagnostic-card">
                        <span className="rec-diagnostic-card-title">Database Health</span>
                        <span className="rec-diagnostic-card-value" style={{ color: '#15803d' }}>
                          ● {categoryData.database || 'MongoDB Connected'}
                        </span>
                        <span className="rec-diagnostic-card-sub">Status: Operational</span>
                      </div>

                      <div className="rec-diagnostic-card">
                        <span className="rec-diagnostic-card-title">Server Uptime</span>
                        <span className="rec-diagnostic-card-value">
                          {Math.floor((categoryData.serverUptimeSeconds || 0) / 3600)}h{' '}
                          {Math.floor(((categoryData.serverUptimeSeconds || 0) % 3600) / 60)}m
                        </span>
                        <span className="rec-diagnostic-card-sub">API: {categoryData.apiVersion || 'v1'}</span>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </main>
      </div>

      {/* ── Reset Confirmation Modal ── */}
      {showResetModal && (
        <div className="rec-modal-overlay" onClick={() => setShowResetModal(false)}>
          <div className="rec-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="rec-modal-header">
              <h4>
                <AlertTriangle size={20} color="#dc2626" /> Reset Settings to Defaults?
              </h4>
              <button
                type="button"
                className="rec-settings-feedback-close"
                onClick={() => setShowResetModal(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="rec-modal-body">
              <p>
                Are you sure you want to reset all reception workstation defaults, patient registration validation rules,
                appointment duration defaults, and token prefixes back to their system original values?
              </p>
              <p style={{ marginTop: '0.5rem', color: '#dc2626', fontWeight: 600 }}>
                This action cannot be undone. Custom desk preferences will be reverted.
              </p>
            </div>
            <div className="rec-modal-footer">
              <button
                type="button"
                className="rec-btn rec-btn-outline"
                onClick={() => setShowResetModal(false)}
                disabled={resetting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rec-btn rec-btn-danger"
                onClick={handleResetSettings}
                disabled={resetting}
              >
                {resetting ? <RefreshCw size={16} className="animate-spin" /> : <RotateCcw size={16} />}
                {resetting ? 'Resetting...' : 'Yes, Reset Defaults'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
