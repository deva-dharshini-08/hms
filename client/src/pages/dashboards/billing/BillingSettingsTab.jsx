/**
 * Billing & Cashier – Application Settings Component
 *
 * Full-stack operational settings dashboard across 10 specialized categories:
 * 1. General Preferences (Default branch, invoice type, landing tab, confirmations, refresh interval)
 * 2. Invoice Preferences (Default filter, sort, date range, page size, demographic toggle, confirmations)
 *    + Read-only Hospital Invoice Format & Standard Tax Rate
 * 3. Payment Preferences (Default method, confirmation, reference/UTR field, auto preview receipt)
 *    + Read-only Payment Gateways & PCI-DSS Integration Status
 * 4. Receipt Settings (Print format, paper size, confirmation, ISO 32000-1 PDF format)
 *    + Read-only Receipt Number Prefix & Regulatory Stamp
 * 5. Refund Preferences (Default date range, sort, status filter, request confirmation, eligibility summary)
 *    + Read-only Hospital Refund Governance & Separation of Duties Policy
 * 6. Collection & Reconciliation (Default range, view, encounter, cashier, method breakdown toggle)
 *    + Read-only Hospital Timezone & Currency Policies
 * 7. Notification Preferences (Payment success/failure alerts, refund status alerts, closing report)
 * 8. Security & Access Settings (Account details, role badge, session status, password update modal)
 * 9. Display & Regional Preferences (Theme, density, date/time format, currency format, language)
 * 10. Account Preferences (Display name, contact phone, cashier station notes)
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Settings,
  Sliders,
  Receipt,
  CreditCard,
  RotateCcw,
  DollarSign,
  Bell,
  ShieldCheck,
  Palette,
  User,
  Save,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Search,
  Lock,
  Key,
  X,
  FileText,
  Printer,
  Eye,
  EyeOff,
  HelpCircle,
  ExternalLink,
} from 'lucide-react';
import billingService from '../../../services/billing.service';
import { unwrapData, isApiSuccess } from '../../../utils/apiResponse';
import './BillingSettingsTab.css';

const CATEGORIES = [
  { id: 'all', label: 'All Settings', icon: Sliders },
  { id: 'general', label: 'General Preferences', icon: Settings },
  { id: 'invoices', label: 'Invoice Preferences', icon: FileText },
  { id: 'payments', label: 'Payment Collection', icon: CreditCard },
  { id: 'receipts', label: 'Receipts & Printing', icon: Printer },
  { id: 'refunds', label: 'Refund Policies', icon: RotateCcw },
  { id: 'collections', label: 'Collection & Reports', icon: DollarSign },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security & Access', icon: ShieldCheck },
  { id: 'display', label: 'Display & Regional', icon: Palette },
  { id: 'account', label: 'Cashier Account', icon: User },
];

export default function BillingSettingsTab({ user: _userProp, onNavigateTab }) {
  // Navigation & Filter
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Loading & Action states
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: '' }

  // Password change state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  // Settings data model
  const [originalSettings, setOriginalSettings] = useState(null);
  const [settings, setSettings] = useState({
    general: {},
    invoices: {},
    payments: {},
    receipts: {},
    refunds: {},
    collections: {},
    notifications: {},
    display: {},
    regional: {},
    account: {},
  });

  // Read-only server policies & context
  const [hospitalConfig, setHospitalConfig] = useState(null);
  const [securityContext, setSecurityContext] = useState(null);
  const [permissions, setPermissions] = useState(null);

  // ---------------------------------------------------------------------------
  // Fetch Settings from API
  // ---------------------------------------------------------------------------
  const fetchSettings = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const res = await billingService.getBillingSettings();
      const sData = unwrapData(res, null);
      if (isApiSuccess(res) && sData) {
        const { preferences, hospitalConfig: hConfig, securityContext: sCtx, permissions: perms } = sData;
        const mapped = {
          general: preferences.general || {},
          invoices: preferences.invoices || preferences.invoice || {},
          payments: preferences.payments || preferences.payment || {},
          receipts: preferences.receipts || preferences.receipt || {},
          refunds: preferences.refunds || preferences.refund || {},
          collections: preferences.collections || preferences.collection || {},
          notifications: preferences.notifications || preferences.notification || {},
          display: preferences.display || {},
          regional: preferences.regional || {},
          account: preferences.account || {},
        };

        setSettings(mapped);
        setOriginalSettings(JSON.parse(JSON.stringify(mapped)));
        if (hConfig) setHospitalConfig(hConfig);
        if (sCtx) setSecurityContext(sCtx);
        if (perms) setPermissions(perms);
      }
    } catch (err) {
      console.error('Failed to load billing settings:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Unable to load billing settings. Please retry.',
      });
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  // ---------------------------------------------------------------------------
  // Dirty State Detection
  // ---------------------------------------------------------------------------
  const isDirty = useMemo(() => {
    if (!originalSettings) return false;
    return JSON.stringify(settings) !== JSON.stringify(originalSettings);
  }, [settings, originalSettings]);

  // Handle Input Changes
  const updateSetting = (category, field, value) => {
    setSettings((prev) => ({
      ...prev,
      [category]: {
        ...(prev[category] || {}),
        [field]: value,
      },
    }));
  };

  // Discard local changes
  const handleDiscard = () => {
    if (!originalSettings) return;
    setSettings(JSON.parse(JSON.stringify(originalSettings)));
    setFeedback({
      type: 'info',
      text: 'Local unsaved modifications were discarded.',
    });
  };

  // ---------------------------------------------------------------------------
  // Save Settings
  // ---------------------------------------------------------------------------
  const handleSaveSettings = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await billingService.updateBillingSettings({ preferences: settings });
      if (isApiSuccess(res)) {
        setOriginalSettings(JSON.parse(JSON.stringify(settings)));
        setFeedback({
          type: 'success',
          text: 'Billing operational preferences have been successfully saved.',
        });
      }
    } catch (err) {
      console.error('Save settings error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save billing preferences.',
      });
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Reset Settings to Defaults
  // ---------------------------------------------------------------------------
  const handleResetSettings = async () => {
    setResetting(true);
    setFeedback(null);
    try {
      const res = await billingService.resetBillingSettings();
      const resetData = unwrapData(res, null);
      if (isApiSuccess(res) && resetData) {
        const { preferences } = resetData;
        const mapped = {
          general: preferences.general || {},
          invoices: preferences.invoices || preferences.invoice || {},
          payments: preferences.payments || preferences.payment || {},
          receipts: preferences.receipts || preferences.receipt || {},
          refunds: preferences.refunds || preferences.refund || {},
          collections: preferences.collections || preferences.collection || {},
          notifications: preferences.notifications || preferences.notification || {},
          display: preferences.display || {},
          regional: preferences.regional || {},
          account: preferences.account || {},
        };
        setSettings(mapped);
        setOriginalSettings(JSON.parse(JSON.stringify(mapped)));
        setShowResetModal(false);
        setFeedback({
          type: 'success',
          text: 'All operational preferences have been reset to hospital defaults.',
        });
      }
    } catch (err) {
      console.error('Reset settings error:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to reset billing preferences.',
      });
    } finally {
      setResetting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Change Password
  // ---------------------------------------------------------------------------
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwError('');

    if (!passwordForm.currentPassword || !passwordForm.newPassword) {
      setPwError('Current password and new password are required.');
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.');
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await billingService.changeBillingPassword(passwordForm);
      if (isApiSuccess(res)) {
        setShowPasswordModal(false);
        setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        setFeedback({
          type: 'success',
          text: 'Account password changed successfully.',
        });
      }
    } catch (err) {
      setPwError(err.response?.data?.message || 'Failed to change password. Please verify current password.');
    } finally {
      setPwSaving(false);
    }
  };

  // Match visibility based on Search
  const matchesSearch = (text = '') => {
    if (!searchQuery.trim()) return true;
    return text.toLowerCase().includes(searchQuery.toLowerCase());
  };

  const shouldRenderSection = (secId, title = '') => {
    if (activeCategory !== 'all' && activeCategory !== secId) return false;
    if (!searchQuery.trim()) return true;
    return matchesSearch(title) || matchesSearch(secId);
  };

  return (
    <div className="billing-settings-container">
      {/* 1. Header Command Bar */}
      <div className="billing-settings-header">
        <div className="billing-settings-header-left">
          <div className="billing-settings-header-icon">
            <Settings size={28} />
          </div>
          <div className="billing-settings-title-group">
            <h1>
              Billing Application Settings
              {isDirty && (
                <span className="billing-settings-dirty-badge">
                  <AlertCircle size={12} />
                  Unsaved Changes
                </span>
              )}
            </h1>
            <p>
              Workstation preferences, invoice configurations, payment defaults, and cashier controls
            </p>
          </div>
        </div>

        <div className="billing-settings-header-actions">
          <button
            type="button"
            className="settings-btn settings-btn-danger-outline"
            onClick={() => setShowResetModal(true)}
            disabled={loading || saving}
            title="Restore all billing settings to hospital defaults"
          >
            <RotateCcw size={15} />
            Reset Defaults
          </button>

          {isDirty && (
            <button
              type="button"
              className="settings-btn settings-btn-secondary"
              onClick={handleDiscard}
              disabled={loading || saving}
            >
              <X size={15} />
              Discard
            </button>
          )}

          <button
            type="button"
            className="settings-btn settings-btn-primary"
            onClick={handleSaveSettings}
            disabled={!isDirty || saving || loading}
          >
            {saving ? (
              <>
                <RefreshCw size={15} className="animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save size={15} />
                Save Preferences
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. Feedback Alert Banner */}
      {feedback && (
        <div
          className={`billing-settings-alert ${
            feedback.type === 'success' ? 'billing-settings-alert-success' : 'billing-settings-alert-error'
          }`}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            className="billing-settings-alert-close"
            onClick={() => setFeedback(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* 3. Main Layout Grid (Categories Navigation + Settings Cards) */}
      <div className="billing-settings-layout">
        {/* Left Sidebar Category Navigator */}
        <aside className="billing-settings-sidebar">
          <div className="billing-settings-search-box">
            <Search size={16} className="billing-settings-search-icon" />
            <input
              type="text"
              placeholder="Filter settings..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="billing-settings-search-input"
            />
          </div>

          <ul className="billing-settings-nav-list">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeCategory === cat.id;
              return (
                <li key={cat.id}>
                  <button
                    type="button"
                    className={`billing-settings-nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => setActiveCategory(cat.id)}
                  >
                    <Icon className="billing-settings-nav-icon" />
                    <span>{cat.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Right Settings Content Panes */}
        <main className="billing-settings-content">
          {/* SECTION 1: GENERAL PREFERENCES */}
          {shouldRenderSection('general', 'General Preferences') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <Settings className="settings-section-icon" />
                  <div>
                    <h2>General Preferences</h2>
                    <p>Default landing tab, encounter routing, and operational prompts</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Workstation Branch</label>
                    <select
                      className="settings-form-select"
                      value={settings.general?.defaultBranch || 'MAIN-01'}
                      onChange={(e) => updateSetting('general', 'defaultBranch', e.target.value)}
                    >
                      <option value="MAIN-01">MAIN-01 – Main Campus Medical Center</option>
                      <option value="NORTH-02">NORTH-02 – North Outpatient Pavilion</option>
                      <option value="SOUTH-03">SOUTH-03 – South Specialized Clinic</option>
                    </select>
                    <span className="settings-form-hint">Primary billing desk physical branch location</span>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Invoice Type</label>
                    <select
                      className="settings-form-select"
                      value={settings.general?.defaultInvoiceType || 'OPD'}
                      onChange={(e) => updateSetting('general', 'defaultInvoiceType', e.target.value)}
                    >
                      <option value="OPD">OPD – Outpatient Consultation & Diagnostics</option>
                      <option value="IPD">IPD – Inpatient Admission & Surgery</option>
                      <option value="Emergency">Emergency – Immediate Casualty</option>
                      <option value="Pharmacy">Pharmacy – Medication Dispensation</option>
                    </select>
                    <span className="settings-form-hint">Initial classification when creating new invoices</span>
                  </div>
                </div>

                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Landing Tab</label>
                    <select
                      className="settings-form-select"
                      value={settings.general?.defaultLandingTab || settings.general?.landingTab || 'dashboard'}
                      onChange={(e) => {
                        updateSetting('general', 'defaultLandingTab', e.target.value);
                        updateSetting('general', 'landingTab', e.target.value);
                      }}
                    >
                      <option value="dashboard">Dashboard & Financial Overview</option>
                      <option value="invoices">Invoices Ledger</option>
                      <option value="payments">Receive Payment Desk</option>
                      <option value="refunds">Refunds & Reversals</option>
                      <option value="daily-collection">Daily Collection & Reconciliation</option>
                    </select>
                    <span className="settings-form-hint">Tab displayed automatically upon opening the billing portal</span>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Auto Refresh Frequency</label>
                    <select
                      className="settings-form-select"
                      value={settings.general?.refreshIntervalSeconds || 30}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateSetting('general', 'refreshIntervalSeconds', val);
                        updateSetting('general', 'autoRefreshIntervalSec', val);
                      }}
                    >
                      <option value={15}>Every 15 Seconds</option>
                      <option value={30}>Every 30 Seconds (Recommended)</option>
                      <option value={60}>Every 1 Minute</option>
                      <option value={120}>Every 2 Minutes</option>
                      <option value={0}>Manual Refresh Only</option>
                    </select>
                    <span className="settings-form-hint">Interval for streaming financial ledger updates</span>
                  </div>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Confirm Payment Collection</span>
                    <span className="settings-switch-desc">
                      Display modal verification dialog before collecting cash or processing payment transactions
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.general?.confirmPaymentSubmission ?? true}
                      onChange={(e) => updateSetting('general', 'confirmPaymentSubmission', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Confirm Refund Requests</span>
                    <span className="settings-switch-desc">
                      Prompt cashier confirmation before submitting new patient refund authorization requests
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.general?.confirmRefundRequest ?? true}
                      onChange={(e) => updateSetting('general', 'confirmRefundRequest', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: INVOICE PREFERENCES */}
          {shouldRenderSection('invoices', 'Invoice Preferences') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <FileText className="settings-section-icon" />
                  <div>
                    <h2>Invoice Preferences</h2>
                    <p>Default ledger filters, display layouts, and invoice generation rules</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Invoice Filter</label>
                    <select
                      className="settings-form-select"
                      value={settings.invoices?.defaultFilter || 'All'}
                      onChange={(e) => updateSetting('invoices', 'defaultFilter', e.target.value)}
                    >
                      <option value="All">All Invoices</option>
                      <option value="Unpaid">Unpaid / Outstanding Only</option>
                      <option value="Partially Paid">Partially Paid</option>
                      <option value="Paid">Fully Paid</option>
                      <option value="Overdue">Overdue Aging Invoices</option>
                    </select>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Sort Order</label>
                    <select
                      className="settings-form-select"
                      value={settings.invoices?.defaultSortBy || 'latest'}
                      onChange={(e) => updateSetting('invoices', 'defaultSortBy', e.target.value)}
                    >
                      <option value="latest">Latest First (Newest Invoices)</option>
                      <option value="oldest">Oldest First</option>
                      <option value="amount_desc">Highest Bill Amount</option>
                      <option value="amount_asc">Lowest Bill Amount</option>
                    </select>
                  </div>
                </div>

                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Date Range</label>
                    <select
                      className="settings-form-select"
                      value={settings.invoices?.defaultDateRange || 'thisMonth'}
                      onChange={(e) => updateSetting('invoices', 'defaultDateRange', e.target.value)}
                    >
                      <option value="today">Today</option>
                      <option value="yesterday">Yesterday</option>
                      <option value="thisWeek">This Week</option>
                      <option value="thisMonth">This Month (Recommended)</option>
                      <option value="all">All Time</option>
                    </select>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Invoices Per Page</label>
                    <select
                      className="settings-form-select"
                      value={settings.invoices?.pageSize || settings.invoices?.defaultPageSize || 15}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateSetting('invoices', 'pageSize', val);
                        updateSetting('invoices', 'defaultPageSize', val);
                      }}
                    >
                      <option value={10}>10 Invoices</option>
                      <option value={15}>15 Invoices (Standard)</option>
                      <option value={25}>25 Invoices</option>
                      <option value={50}>50 Invoices</option>
                    </select>
                  </div>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Show Patient Demographic Badges</span>
                    <span className="settings-switch-desc">
                      Display patient age, gender, and contact phone badges directly in the invoice ledger rows
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.invoices?.showPatientDemographics ?? true}
                      onChange={(e) => updateSetting('invoices', 'showPatientDemographics', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Confirm Finalization</span>
                    <span className="settings-switch-desc">
                      Require explicit confirmation before locking an invoice from Draft to Finalized
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.invoices?.confirmInvoiceFinalization ?? true}
                      onChange={(e) => {
                        updateSetting('invoices', 'confirmInvoiceFinalization', e.target.checked);
                        updateSetting('invoices', 'confirmFinalization', e.target.checked);
                      }}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                {/* Read-Only Hospital Financial Policy Card */}
                {hospitalConfig && (
                  <div className="settings-protected-card">
                    <div className="settings-protected-header">
                      <div className="settings-protected-badge">
                        <Lock size={12} />
                        Hospital-Wide Financial Policy (Read-Only)
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#78716c' }}>
                        Controlled by Hospital Administration
                      </span>
                    </div>

                    <div className="settings-protected-content">
                      <div className="settings-protected-item">
                        <span className="settings-protected-label">Invoice Number Scheme</span>
                        <span className="settings-protected-value">
                          {hospitalConfig.invoiceNumberFormat || 'INV-YYMM-XXXX'}
                        </span>
                      </div>
                      <div className="settings-protected-item">
                        <span className="settings-protected-label">Standard Healthcare Tax Rate</span>
                        <span className="settings-protected-value">
                          {hospitalConfig.standardTaxRate ?? 5.0}%
                        </span>
                      </div>
                      <div className="settings-protected-item">
                        <span className="settings-protected-label">Hospital Tax Registration</span>
                        <span className="settings-protected-value">{hospitalConfig.taxId || 'TAX-HMS-99201'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 3: PAYMENT PREFERENCES */}
          {shouldRenderSection('payments', 'Payment Collection') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <CreditCard className="settings-section-icon" />
                  <div>
                    <h2>Payment Collection Preferences</h2>
                    <p>Counter cashier defaults, reference fields, and instant receipt preview</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Payment Method</label>
                    <select
                      className="settings-form-select"
                      value={settings.payments?.defaultMethod || 'Cash'}
                      onChange={(e) => updateSetting('payments', 'defaultMethod', e.target.value)}
                    >
                      <option value="Cash">Cash at Counter</option>
                      <option value="UPI">UPI (PhonePe, GPay, Paytm QR)</option>
                      <option value="Debit Card">Debit Card POS Terminal</option>
                      <option value="Credit Card">Credit Card (Visa, MasterCard, RuPay)</option>
                      <option value="Bank Transfer">Bank Transfer (NEFT / RTGS)</option>
                      <option value="Online">Online Gateway Payment</option>
                    </select>
                    <span className="settings-form-hint">Selected by default when opening Receive Payment</span>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Transactions Stream Sort</label>
                    <select
                      className="settings-form-select"
                      value={settings.payments?.defaultSortBy || 'latest'}
                      onChange={(e) => updateSetting('payments', 'defaultSortBy', e.target.value)}
                    >
                      <option value="latest">Latest Transactions First</option>
                      <option value="amount_desc">Highest Payment Amount</option>
                      <option value="amount_asc">Lowest Payment Amount</option>
                    </select>
                  </div>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Show Reference / Transaction UTR Field</span>
                    <span className="settings-switch-desc">
                      Mandatory prompt for bank UTR, cheque number, or card terminal auth code
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.payments?.showReferenceField ?? true}
                      onChange={(e) => updateSetting('payments', 'showReferenceField', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Auto Preview Receipt Upon Collection</span>
                    <span className="settings-switch-desc">
                      Instantly launch the PDF receipt preview dialog after successful payment collection
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.payments?.autoPreviewReceipt ?? true}
                      onChange={(e) => updateSetting('payments', 'autoPreviewReceipt', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                {/* Read-Only Payment Gateway Integration Card */}
                {hospitalConfig?.paymentGateways && (
                  <div className="settings-protected-card">
                    <div className="settings-protected-header">
                      <div className="settings-protected-badge">
                        <Lock size={12} />
                        Connected Payment Rails & Gateways (Read-Only)
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 600 }}>
                        ● PCI-DSS Compliant Rails Active
                      </span>
                    </div>

                    <div className="settings-protected-content">
                      {hospitalConfig.paymentGateways.map((gw, idx) => (
                        <div key={idx} className="settings-protected-item">
                          <span className="settings-protected-label">{gw.name}</span>
                          <span className="settings-protected-value">
                            <code>{gw.apiKeyMasked}</code>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 4: RECEIPT SETTINGS */}
          {shouldRenderSection('receipts', 'Receipts & Printing') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <Printer className="settings-section-icon" />
                  <div>
                    <h2>Receipts & Printing Settings</h2>
                    <p>Thermal printers, paper roll sizing, and document download formats</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Print Layout</label>
                    <select
                      className="settings-form-select"
                      value={settings.receipts?.defaultPrintFormat || 'Standard Thermal 80mm'}
                      onChange={(e) => updateSetting('receipts', 'defaultPrintFormat', e.target.value)}
                    >
                      <option value="Standard Thermal 80mm">Standard Thermal (80mm Desk Printer)</option>
                      <option value="Compact Thermal 58mm">Compact Thermal (58mm POS Printer)</option>
                      <option value="A4 Standard Voucher">A4 Full Page Voucher Layout</option>
                      <option value="Detailed Itemized Breakdown">Detailed Itemized Breakdown (A4)</option>
                    </select>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Receipt Paper Size</label>
                    <select
                      className="settings-form-select"
                      value={settings.receipts?.defaultPaperSize || settings.receipts?.paperSize || '80mm Roll'}
                      onChange={(e) => {
                        updateSetting('receipts', 'defaultPaperSize', e.target.value);
                        updateSetting('receipts', 'paperSize', e.target.value);
                      }}
                    >
                      <option value="80mm Roll">80mm Continuous Thermal Roll</option>
                      <option value="58mm Roll">58mm Continuous Thermal Roll</option>
                      <option value="A4 Sheet">A4 Sheet (Laser / Inkjet)</option>
                    </select>
                  </div>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Receipt Print Confirmation</span>
                    <span className="settings-switch-desc">
                      Prompt confirmation dialog before dispatching raw print spool to connected printer
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.receipts?.enablePrintConfirmation ?? settings.receipts?.printConfirmation ?? false}
                      onChange={(e) => {
                        updateSetting('receipts', 'enablePrintConfirmation', e.target.checked);
                        updateSetting('receipts', 'printConfirmation', e.target.checked);
                      }}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                {/* Read-Only Receipt Prefix */}
                {hospitalConfig && (
                  <div className="settings-protected-card">
                    <div className="settings-protected-header">
                      <div className="settings-protected-badge">
                        <Lock size={12} />
                        Receipt Numbering & Archival Format (Read-Only)
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#78716c' }}>
                        ISO 32000-1 / PDF-1.4 Archival Format
                      </span>
                    </div>

                    <div className="settings-protected-content">
                      <div className="settings-protected-item">
                        <span className="settings-protected-label">Receipt Format</span>
                        <span className="settings-protected-value">
                          {hospitalConfig.receiptNumberFormat || 'RCPT-YYMM-XXXXXX'}
                        </span>
                      </div>
                      <div className="settings-protected-item">
                        <span className="settings-protected-label">Document Verification</span>
                        <span className="settings-protected-value">Digital Hash & Cashier Signature</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 5: REFUND PREFERENCES */}
          {shouldRenderSection('refunds', 'Refund Policies') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <RotateCcw className="settings-section-icon" />
                  <div>
                    <h2>Refund Preferences & Workflow</h2>
                    <p>Reversal defaults, eligibility summaries, and refund modal modes</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Date Range</label>
                    <select
                      className="settings-form-select"
                      value={settings.refunds?.defaultDateRange || 'thisMonth'}
                      onChange={(e) => updateSetting('refunds', 'defaultDateRange', e.target.value)}
                    >
                      <option value="today">Today</option>
                      <option value="thisWeek">This Week</option>
                      <option value="thisMonth">This Month</option>
                      <option value="last30Days">Last 30 Days</option>
                      <option value="all">All Time</option>
                    </select>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Status Filter</label>
                    <select
                      className="settings-form-select"
                      value={settings.refunds?.defaultStatusFilter || 'All'}
                      onChange={(e) => updateSetting('refunds', 'defaultStatusFilter', e.target.value)}
                    >
                      <option value="All">All Refund Requests</option>
                      <option value="Requested">Pending Review / Approval</option>
                      <option value="Approved">Approved (Awaiting Disbursement)</option>
                      <option value="Processed">Completed Disbursements</option>
                      <option value="Rejected">Rejected Requests</option>
                    </select>
                  </div>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Show Eligibility Summary</span>
                    <span className="settings-switch-desc">
                      Display calculated available balance, original payment method, and max refundable cap
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.refunds?.showEligibilitySummary ?? true}
                      onChange={(e) => updateSetting('refunds', 'showEligibilitySummary', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Show Original Payment Info</span>
                    <span className="settings-switch-desc">
                      Include original transaction ID, date, and collected cashier details in refund overview
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.refunds?.showOriginalPaymentInfo ?? true}
                      onChange={(e) => updateSetting('refunds', 'showOriginalPaymentInfo', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                {/* Read-Only Refund Policy Card */}
                {hospitalConfig?.refundPolicies && (
                  <div className="settings-protected-card">
                    <div className="settings-protected-header">
                      <div className="settings-protected-badge">
                        <Lock size={12} />
                        Refund Governance & Separation of Duties (Read-Only)
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 600 }}>
                        ● Strict Financial Audit Enforced
                      </span>
                    </div>

                    <div className="settings-protected-content">
                      <div className="settings-protected-item">
                        <span className="settings-protected-label">Workflow Hierarchy</span>
                        <span className="settings-protected-value">
                          {hospitalConfig.refundPolicies.approvalWorkflow}
                        </span>
                      </div>
                      <div className="settings-protected-item">
                        <span className="settings-protected-label">Separation of Duties</span>
                        <span className="settings-protected-value">
                          {hospitalConfig.refundPolicies.separationOfDutiesEnforced ? 'Enforced (Dual-Party)' : 'Standard'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 6: COLLECTION & RECONCILIATION */}
          {shouldRenderSection('collections', 'Collection & Reports') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <DollarSign className="settings-section-icon" />
                  <div>
                    <h2>Daily Collection & Reconciliation</h2>
                    <p>Reconciliation view defaults, cashier filters, and export confirmations</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Default Date Selection</label>
                    <select
                      className="settings-form-select"
                      value={settings.collections?.defaultDateRange || 'today'}
                      onChange={(e) => updateSetting('collections', 'defaultDateRange', e.target.value)}
                    >
                      <option value="today">Today (Current Shift)</option>
                      <option value="yesterday">Yesterday</option>
                      <option value="thisWeek">This Week</option>
                      <option value="thisMonth">This Month</option>
                    </select>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Default View Pane</label>
                    <select
                      className="settings-form-select"
                      value={settings.collections?.defaultView || 'overview'}
                      onChange={(e) => updateSetting('collections', 'defaultView', e.target.value)}
                    >
                      <option value="overview">Executive Overview (7 KPI Cards)</option>
                      <option value="breakdown">Payment Methods & OPD/IPD Breakdown</option>
                      <option value="cashiers">Cashier Staff Performance</option>
                      <option value="hourly">Hourly Collection Trend</option>
                    </select>
                  </div>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Show Payment Method Breakdown by Default</span>
                    <span className="settings-switch-desc">
                      Display Cash, UPI, Card, and Bank Transfer distribution cards on page load
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.collections?.showMethodBreakdown ?? true}
                      onChange={(e) => updateSetting('collections', 'showMethodBreakdown', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Confirm Report Export</span>
                    <span className="settings-switch-desc">
                      Prompt confirmation before generating ISO 32000-1 PDF or CSV financial reports
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.collections?.confirmReportExport ?? true}
                      onChange={(e) => updateSetting('collections', 'confirmReportExport', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                {/* Read-Only Hospital Currency & Timezone */}
                {hospitalConfig && (
                  <div className="settings-protected-card">
                    <div className="settings-protected-header">
                      <div className="settings-protected-badge">
                        <Lock size={12} />
                        Hospital Operating Currency & Timezone (Read-Only)
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#78716c' }}>Financial Standard</span>
                    </div>

                    <div className="settings-protected-content">
                      <div className="settings-protected-item">
                        <span className="settings-protected-label">Base Currency</span>
                        <span className="settings-protected-value">
                          {hospitalConfig.currency} ({hospitalConfig.currencySymbol || '$'})
                        </span>
                      </div>
                      <div className="settings-protected-item">
                        <span className="settings-protected-label">Operating Timezone</span>
                        <span className="settings-protected-value">
                          {hospitalConfig.timezone || 'America/New_York'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 7: NOTIFICATIONS */}
          {shouldRenderSection('notifications', 'Notifications') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <Bell className="settings-section-icon" />
                  <div>
                    <h2>Notification Preferences</h2>
                    <p>Alert triggers for successful collections, reversals, and closing summaries</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Successful Payment Collected</span>
                    <span className="settings-switch-desc">
                      Receive instant confirmation alert whenever a cashier processes a payment
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.notifications?.notifySuccessfulPayment ?? true}
                      onChange={(e) => updateSetting('notifications', 'notifySuccessfulPayment', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Failed or Rejected Transactions</span>
                    <span className="settings-switch-desc">
                      Notify cashier immediately if card POS or online gateway transaction fails
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.notifications?.notifyFailedPayment ?? true}
                      onChange={(e) => updateSetting('notifications', 'notifyFailedPayment', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Refund Requests & Approvals</span>
                    <span className="settings-switch-desc">
                      Alerts when refund is submitted, approved by supervisor, or completed
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.notifications?.notifyRefundApproved ?? true}
                      onChange={(e) => updateSetting('notifications', 'notifyRefundApproved', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                <div className="settings-switch-group">
                  <div className="settings-switch-text">
                    <span className="settings-switch-label">Daily Shift Closing Report</span>
                    <span className="settings-switch-desc">
                      Receive end-of-day summary of total collections, cash handovers, and discrepancy checks
                    </span>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      checked={settings.notifications?.notifyDailyCollectionSummary ?? true}
                      onChange={(e) => updateSetting('notifications', 'notifyDailyCollectionSummary', e.target.checked)}
                    />
                    <span className="settings-switch-slider"></span>
                  </label>
                </div>

                <div className="settings-form-row">
                  <div className="settings-switch-group" style={{ gridColumn: 'span 2' }}>
                    <div className="settings-switch-text">
                      <span className="settings-switch-label">In-App Notification Channel</span>
                      <span className="settings-switch-desc">
                        Deliver real-time toast banners and badge counters in top navigation
                      </span>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={settings.notifications?.inAppChannel ?? true}
                        onChange={(e) => updateSetting('notifications', 'inAppChannel', e.target.checked)}
                      />
                      <span className="settings-switch-slider"></span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 8: SECURITY & ACCESS */}
          {shouldRenderSection('security', 'Security & Access') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <ShieldCheck className="settings-section-icon" />
                  <div>
                    <h2>Security & Cashier Access</h2>
                    <p>Account identity, assigned branch, session safety, and password credentials</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                {securityContext && (
                  <div className="settings-security-card">
                    <div className="settings-security-field">
                      <label>Authenticated Staff</label>
                      <span>{securityContext.userName || 'Billing Officer'}</span>
                    </div>
                    <div className="settings-security-field">
                      <label>Staff Role</label>
                      <span>
                        <code style={{ background: '#e0f2fe', color: '#0369a1', padding: '2px 6px', borderRadius: '4px' }}>
                          {securityContext.role}
                        </code>
                      </span>
                    </div>
                    <div className="settings-security-field">
                      <label>Assigned Workstation</label>
                      <span>{securityContext.assignedBranch}</span>
                    </div>
                    <div className="settings-security-field">
                      <label>Session Inactivity Limit</label>
                      <span>{securityContext.sessionTimeoutMinutes} Minutes</span>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div>
                    <h4 style={{ margin: '0 0 0.25rem', fontSize: '0.95rem', fontWeight: 600 }}>
                      Staff Account Password
                    </h4>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                      Update your account security password to ensure protection of financial operations
                    </p>
                  </div>
                  <button
                    type="button"
                    className="settings-btn settings-btn-primary"
                    onClick={() => {
                      setPwError('');
                      setShowPasswordModal(true);
                    }}
                  >
                    <Key size={15} />
                    Change Password
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 9: DISPLAY & REGIONAL */}
          {shouldRenderSection('display', 'Display & Regional') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <Palette className="settings-section-icon" />
                  <div>
                    <h2>Display & Regional Preferences</h2>
                    <p>Visual theme, table density, date formats, and language settings</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Theme Appearance</label>
                    <select
                      className="settings-form-select"
                      value="light"
                      disabled
                    >
                      <option value="light">Clinical Light (Standard)</option>
                    </select>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Table Row Density</label>
                    <select
                      className="settings-form-select"
                      value={settings.display?.density || settings.display?.tableDensity || 'comfortable'}
                      onChange={(e) => {
                        updateSetting('display', 'density', e.target.value);
                        updateSetting('display', 'tableDensity', e.target.value);
                      }}
                    >
                      <option value="comfortable">Comfortable (Optimal readability)</option>
                      <option value="compact">Compact (High density for rapid cashier entry)</option>
                    </select>
                  </div>
                </div>

                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Date Format</label>
                    <select
                      className="settings-form-select"
                      value={settings.display?.dateFormat || 'YYYY-MM-DD'}
                      onChange={(e) => {
                        updateSetting('display', 'dateFormat', e.target.value);
                        updateSetting('regional', 'dateFormat', e.target.value);
                      }}
                    >
                      <option value="YYYY-MM-DD">YYYY-MM-DD (ISO Standard – 2026-11-25)</option>
                      <option value="DD/MM/YYYY">DD/MM/YYYY (25/11/2026)</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY (11/25/2026)</option>
                    </select>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Time Format</label>
                    <select
                      className="settings-form-select"
                      value={settings.display?.timeFormat || '12h'}
                      onChange={(e) => {
                        updateSetting('display', 'timeFormat', e.target.value);
                        updateSetting('regional', 'timeFormat', e.target.value);
                      }}
                    >
                      <option value="12h">12-Hour (02:30 PM)</option>
                      <option value="24h">24-Hour Military (14:30)</option>
                    </select>
                  </div>
                </div>

                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Currency Notation</label>
                    <select
                      className="settings-form-select"
                      value={settings.display?.currencyFormat || 'symbol'}
                      onChange={(e) => {
                        updateSetting('display', 'currencyFormat', e.target.value);
                        updateSetting('regional', 'currencyFormat', e.target.value);
                      }}
                    >
                      <option value="symbol">Currency Symbol ($ 1,500.00)</option>
                      <option value="code">Currency ISO Code (USD 1,500.00)</option>
                    </select>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Interface Language</label>
                    <select
                      className="settings-form-select"
                      value={settings.display?.language || 'en'}
                      onChange={(e) => {
                        updateSetting('display', 'language', e.target.value);
                        updateSetting('regional', 'language', e.target.value);
                      }}
                    >
                      <option value="en">English (US)</option>
                      <option value="es">Español (Spanish)</option>
                      <option value="fr">Français (French)</option>
                      <option value="hi">हिन्दी (Hindi)</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 10: ACCOUNT PREFERENCES */}
          {shouldRenderSection('account', 'Cashier Account') && (
            <div className="settings-section-card">
              <div className="settings-section-header">
                <div className="settings-section-title-wrap">
                  <User className="settings-section-icon" />
                  <div>
                    <h2>Cashier Account & Station Notes</h2>
                    <p>Staff display name, contact phone, and workstation shift handoff remarks</p>
                  </div>
                </div>
              </div>

              <div className="settings-section-body">
                <div className="settings-form-row">
                  <div className="settings-form-group">
                    <label className="settings-form-label">Display Name</label>
                    <input
                      type="text"
                      className="settings-form-input"
                      value={settings.account?.displayName || ''}
                      onChange={(e) => updateSetting('account', 'displayName', e.target.value)}
                      placeholder="e.g. John Doe, Senior Cashier"
                    />
                    <span className="settings-form-hint">Appears on receipts and cashier handover sheets</span>
                  </div>

                  <div className="settings-form-group">
                    <label className="settings-form-label">Contact Phone</label>
                    <input
                      type="text"
                      className="settings-form-input"
                      value={settings.account?.phone || ''}
                      onChange={(e) => updateSetting('account', 'phone', e.target.value)}
                      placeholder="e.g. +1 (555) 019-2834"
                    />
                    <span className="settings-form-hint">Internal extension or staff contact number</span>
                  </div>
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">Cashier Station Handover Notes</label>
                  <textarea
                    rows={3}
                    className="settings-form-textarea"
                    value={settings.account?.notes || ''}
                    onChange={(e) => updateSetting('account', 'notes', e.target.value)}
                    placeholder="Notes for the next shift cashier (e.g. Counter #3 POS printer paper replaced, pending bank deposit slip verified)"
                  />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* 4. Reset Confirmation Modal */}
      {showResetModal && (
        <div className="settings-modal-backdrop">
          <div className="settings-modal-card">
            <div className="settings-modal-header">
              <h3>
                <AlertTriangle color="#dc2626" size={20} />
                Reset Billing Preferences?
              </h3>
              <button
                type="button"
                className="billing-settings-alert-close"
                onClick={() => setShowResetModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="settings-modal-body">
              <p style={{ margin: 0, fontSize: '0.875rem', color: '#475569', lineHeight: 1.5 }}>
                Are you sure you want to reset your billing preferences? All customized filters, layout choices, print defaults, and operational prompts will be restored to hospital system defaults.
              </p>
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.75rem', fontSize: '0.8rem', color: '#991b1b' }}>
                <strong>Note:</strong> This action cannot be undone.
              </div>
            </div>

            <div className="settings-modal-footer">
              <button
                type="button"
                className="settings-btn settings-btn-secondary"
                onClick={() => setShowResetModal(false)}
                disabled={resetting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="settings-btn settings-btn-danger-outline"
                style={{ background: '#dc2626', color: '#ffffff', borderColor: '#dc2626' }}
                onClick={handleResetSettings}
                disabled={resetting}
              >
                {resetting ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    Resetting...
                  </>
                ) : (
                  <>
                    <RotateCcw size={15} />
                    Confirm Reset
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Password Update Modal */}
      {showPasswordModal && (
        <div className="settings-modal-backdrop">
          <div className="settings-modal-card">
            <div className="settings-modal-header">
              <h3>
                <Key size={18} color="#2563eb" />
                Change Account Password
              </h3>
              <button
                type="button"
                className="billing-settings-alert-close"
                onClick={() => setShowPasswordModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleChangePassword}>
              <div className="settings-modal-body">
                {pwError && (
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.75rem', fontSize: '0.85rem', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <AlertCircle size={16} />
                    <span>{pwError}</span>
                  </div>
                )}

                <div className="settings-form-group">
                  <label className="settings-form-label">Current Password</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      className="settings-form-input"
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                      required
                    />
                    <button
                      type="button"
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                      onClick={() => setShowCurrentPw(!showCurrentPw)}
                    >
                      {showCurrentPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">New Password (min 8 chars)</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      className="settings-form-input"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                      required
                      minLength={8}
                    />
                    <button
                      type="button"
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                      onClick={() => setShowNewPw(!showNewPw)}
                    >
                      {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">Confirm New Password</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      className="settings-form-input"
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                      required
                      minLength={8}
                    />
                    <button
                      type="button"
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                      onClick={() => setShowConfirmPw(!showConfirmPw)}
                    >
                      {showConfirmPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="settings-modal-footer">
                <button
                  type="button"
                  className="settings-btn settings-btn-secondary"
                  onClick={() => setShowPasswordModal(false)}
                  disabled={pwSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="settings-btn settings-btn-primary"
                  disabled={pwSaving}
                >
                  {pwSaving ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" />
                      Updating...
                    </>
                  ) : (
                    <>
                      <Save size={15} />
                      Update Password
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

