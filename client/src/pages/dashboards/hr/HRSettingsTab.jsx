/**
 * HR Settings Tab
 * 
 * Manages institutional HR configurations: attendance grace periods,
 * leave quotas, standard shift hours, and payroll schedules.
 */

import { useState, useEffect } from 'react';
import {
  Settings,
  Clock,
  Calendar,
  CreditCard,
  Bell,
  Save,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { hrService } from '../../../services/hr.service';

export default function HRSettingsTab({ user }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [settings, setSettings] = useState({
    workHoursPerDay: 8,
    lateGracePeriodMinutes: 15,
    halfDayCutoffHours: 4,
    weeklyOffDays: ['Sunday'],
    payrollCycle: {
      frequency: 'monthly',
      payDay: 28,
      taxDeductionRate: 10,
    },
    defaultLeaveEntitlements: {
      casualLeave: 12,
      sickLeave: 10,
      annualLeave: 15,
      emergencyLeave: 5,
    },
    alerts: {
      notifyOnLeaveRequest: true,
      notifyOnLateArrival: true,
      notifyOnMissedCheckout: true,
      notifyOnExpiringDocuments: true,
    },
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await hrService.getHRSettings();
      const sData = res?.data?.data || res?.data;
      if (sData) {
        setSettings((prev) => ({ ...prev, ...sData }));
      }
    } catch (err) {
      console.error('Failed to load HR settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    try {
      await hrService.updateHRSettings(settings);
      setSuccessMsg('HR operational settings saved successfully.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
        <RefreshCw className="animate-spin" size={24} style={{ margin: '0 auto 0.5rem auto', color: '#0891b2' }} />
        <p style={{ margin: 0 }}>Loading settings...</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%', maxWidth: '900px' }}>
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem 1.5rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.2rem 0' }}>
          Human Resources Operational Settings
        </h2>
        <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
          Configure hospital-wide attendance thresholds, leave quotas, and payroll parameters.
        </p>
      </div>

      {successMsg && (
        <div
          style={{
            background: '#dcfce7',
            border: '1px solid #bbf7d0',
            color: '#15803d',
            padding: '0.85rem 1.25rem',
            borderRadius: '8px',
            fontSize: '0.85rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Attendance & Shift Rules */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.5rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: '#0891b2' }}>
            <Clock size={18} />
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
              Attendance & Working Hour Policies
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Standard Work Hours per Day
              </label>
              <input
                type="number"
                min="4"
                max="16"
                value={settings.workHoursPerDay}
                onChange={(e) => setSettings({ ...settings, workHoursPerDay: parseInt(e.target.value, 10) || 8 })}
                style={{ width: '100%', padding: '0.45rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Late Arrival Grace Period (Minutes)
              </label>
              <input
                type="number"
                min="0"
                max="60"
                value={settings.lateGracePeriodMinutes}
                onChange={(e) => setSettings({ ...settings, lateGracePeriodMinutes: parseInt(e.target.value, 10) || 15 })}
                style={{ width: '100%', padding: '0.45rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Half-Day Minimum Hours Cutoff
              </label>
              <input
                type="number"
                min="2"
                max="6"
                value={settings.halfDayCutoffHours}
                onChange={(e) => setSettings({ ...settings, halfDayCutoffHours: parseInt(e.target.value, 10) || 4 })}
                style={{ width: '100%', padding: '0.45rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>
          </div>
        </div>

        {/* Leave Entitlement Policies */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.5rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: '#0891b2' }}>
            <Calendar size={18} />
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
              Standard Annual Leave Quotas (Days per Year)
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Casual Leave
              </label>
              <input
                type="number"
                min="0"
                value={settings.defaultLeaveEntitlements?.casualLeave || 12}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultLeaveEntitlements: {
                      ...settings.defaultLeaveEntitlements,
                      casualLeave: parseInt(e.target.value, 10) || 0,
                    },
                  })
                }
                style={{ width: '100%', padding: '0.45rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Sick Leave
              </label>
              <input
                type="number"
                min="0"
                value={settings.defaultLeaveEntitlements?.sickLeave || 10}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultLeaveEntitlements: {
                      ...settings.defaultLeaveEntitlements,
                      sickLeave: parseInt(e.target.value, 10) || 0,
                    },
                  })
                }
                style={{ width: '100%', padding: '0.45rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Annual / Earned Leave
              </label>
              <input
                type="number"
                min="0"
                value={settings.defaultLeaveEntitlements?.annualLeave || 15}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultLeaveEntitlements: {
                      ...settings.defaultLeaveEntitlements,
                      annualLeave: parseInt(e.target.value, 10) || 0,
                    },
                  })
                }
                style={{ width: '100%', padding: '0.45rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>
          </div>
        </div>

        {/* Submit */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <button
            type="submit"
            disabled={saving}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              background: '#0891b2',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '0.6rem 1.25rem',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            <Save size={16} />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

