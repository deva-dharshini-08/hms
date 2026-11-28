/**
 * Nurse Vitals & Monitoring Tab (Consolidated Destination)
 * 
 * Unifies Inpatient Vitals Recording with Continuous Monitoring & Fluid Balance:
 * 1. Sub-Tab 1: Vitals Recording & Observation Log (NurseVitalsTab)
 * 2. Sub-Tab 2: Fluid Balance & Hemodynamic Monitoring I/O (NurseMonitoringTab)
 * 
 * Follows the HMS Feature Specification v1.1 recommended structure.
 */

import { useState, useEffect } from 'react';
import { Activity, Droplet } from 'lucide-react';
import NurseVitalsTab from './NurseVitalsTab';
import NurseMonitoringTab from './NurseMonitoringTab';

export default function NurseVitalsMonitoringTab({ initialSubTab = 'vitals' }) {
  const [subTab, setSubTab] = useState(initialSubTab);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  return (
    <div className="nurse-vitals-monitoring-container" style={{ width: '100%' }}>
      {/* ── Sub-Navigation Switcher ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          borderBottom: '2px solid #e2e8f0',
          paddingBottom: '2px',
          marginBottom: '1.25rem',
          background: '#ffffff',
          padding: '0.75rem 1rem',
          borderRadius: '10px 10px 0 0',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
        }}
      >
        <button
          type="button"
          onClick={() => setSubTab('vitals')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.55rem 1rem',
            fontSize: '0.85rem',
            fontWeight: 600,
            color: subTab === 'vitals' ? '#0284c7' : '#64748b',
            background: subTab === 'vitals' ? 'rgba(2, 132, 199, 0.08)' : 'transparent',
            border: 'none',
            borderBottom: subTab === 'vitals' ? '2px solid #0284c7' : '2px solid transparent',
            borderRadius: '6px 6px 0 0',
            cursor: 'pointer',
            transition: 'all 0.15s ease-in-out',
          }}
        >
          <Activity size={16} />
          <span>Vitals Recording & Live Log</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('monitoring')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.55rem 1rem',
            fontSize: '0.85rem',
            fontWeight: 600,
            color: subTab === 'monitoring' ? '#0284c7' : '#64748b',
            background: subTab === 'monitoring' ? 'rgba(2, 132, 199, 0.08)' : 'transparent',
            border: 'none',
            borderBottom: subTab === 'monitoring' ? '2px solid #0284c7' : '2px solid transparent',
            borderRadius: '6px 6px 0 0',
            cursor: 'pointer',
            transition: 'all 0.15s ease-in-out',
          }}
        >
          <Droplet size={16} />
          <span>Continuous Monitoring & Fluid Balance (I/O)</span>
        </button>
      </div>

      {/* ── Active Sub-View ── */}
      {subTab === 'monitoring' ? <NurseMonitoringTab /> : <NurseVitalsTab />}
    </div>
  );
}
