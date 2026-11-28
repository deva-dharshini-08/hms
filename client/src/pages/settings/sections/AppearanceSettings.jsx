/**
 * Appearance Settings Section
 * 
 * Standardized Light Theme interface configuration.
 * Dark Mode and System Default options are removed to maintain
 * a consistent clinical Light Mode experience across the HMS.
 */

import { Sun, CheckCircle2 } from 'lucide-react';

export default function AppearanceSettings() {
  return (
    <div className="settings-section">
      <div className="settings-section__header">
        <h2 className="settings-section__title">Display & Appearance</h2>
        <p className="settings-section__subtitle">
          The Hospital Management System operates on a standardized clinical interface theme for optimal clarity and consistency.
        </p>
      </div>

      {/* Currently Active Theme Banner */}
      <div className="settings-alert settings-alert--info" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <span style={{ fontSize: '0.85rem' }}>
            Current active appearance: <strong>LIGHT MODE (Standardized)</strong>
          </span>
        </div>
      </div>

      {/* Standard Light Theme Card */}
      <div
        style={{
          border: '2px solid #0891b2',
          borderRadius: '12px',
          background: '#ffffff',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        {/* Miniature UI Mockup */}
        <div
          className="settings-theme-preview"
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            height: '90px',
            borderRadius: '8px',
            display: 'flex',
            overflow: 'hidden',
          }}
        >
          {/* Mockup Sidebar */}
          <div
            style={{
              width: '28%',
              background: '#ffffff',
              borderRight: '1px solid #e2e8f0',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div
              style={{
                width: '14px',
                height: '14px',
                borderRadius: '3px',
                background: '#0891b2',
                marginBottom: '4px',
              }}
            />
            <div style={{ width: '80%', height: '4px', background: '#e2e8f0', borderRadius: '2px' }} />
            <div style={{ width: '60%', height: '4px', background: '#e2e8f0', borderRadius: '2px' }} />
            <div style={{ width: '70%', height: '4px', background: '#e2e8f0', borderRadius: '2px' }} />
          </div>

          {/* Mockup Content */}
          <div
            style={{
              flex: 1,
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div
              style={{
                height: '14px',
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '3px',
                display: 'flex',
                alignItems: 'center',
                padding: '0 6px',
              }}
            >
              <div style={{ width: '24px', height: '4px', background: '#0891b2', borderRadius: '2px' }} />
            </div>
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '4px',
                padding: '6px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ width: '45%', height: '5px', background: '#0891b2', borderRadius: '2px' }} />
              <div style={{ width: '85%', height: '4px', background: '#e2e8f0', borderRadius: '2px' }} />
              <div style={{ width: '65%', height: '4px', background: '#e2e8f0', borderRadius: '2px' }} />
            </div>
          </div>
        </div>

        {/* Theme Details */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <Sun size={20} style={{ color: '#0891b2' }} />
              <span style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>Light Theme</span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  padding: '0.15rem 0.5rem',
                  borderRadius: '9999px',
                  background: 'rgba(8, 145, 178, 0.12)',
                  color: '#0891b2',
                }}
              >
                Active Standard
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b', lineHeight: 1.5 }}>
              Clean, high-clarity day mode with medical teal accents and crisp white surfaces. Standardized across all hospital operations.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#0891b2', fontWeight: 600, fontSize: '0.85rem' }}>
            <CheckCircle2 size={18} />
            <span>Active</span>
          </div>
        </div>
      </div>
    </div>
  );
}
