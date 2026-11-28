/**
 * Doctor Clinical Workspace — Schedule & Leave Unified Hub
 * 
 * Unifies Doctor Consultation Schedule & Roster with Leave Management & Holiday Blocking.
 * Enables attending physicians to manage weekly working hours, slot durations,
 * time-off requests, coverage doctor assignments, and appointment conflict resolutions.
 */

import React, { useState, useEffect } from 'react';
import { Calendar, Clock, PlaneTakeoff, ShieldCheck } from 'lucide-react';
import DoctorScheduleTab from './DoctorScheduleTab';
import DoctorLeaveTab from './DoctorLeaveTab';
import './DoctorCompositeTab.css';

export default function DoctorScheduleLeaveTab({
  initialSubTab = 'schedule',
  onNavigateTab,
  onOpenPatientRecord,
  onStartConsultation,
}) {
  const [activeSubTab, setActiveSubTab] = useState(
    initialSubTab === 'leave' ? 'leave' : 'schedule'
  );

  useEffect(() => {
    if (initialSubTab === 'leave' || initialSubTab === 'schedule') {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  return (
    <div className="doc-composite-container">
      {/* ── SUB-NAVIGATION BAR ── */}
      <div className="doc-composite-nav-bar">
        <div className="doc-composite-nav-left">
          <div className="doc-composite-badge-icon">
            {activeSubTab === 'leave' ? <PlaneTakeoff size={20} /> : <Clock size={20} />}
          </div>
          <div className="doc-composite-title-wrap">
            <h2 className="doc-composite-title">Schedule & Leave Management</h2>
            <p className="doc-composite-subtitle">
              {activeSubTab === 'leave'
                ? 'Submit leave requests, check entitlement balances, and manage appointment conflicts'
                : 'Configure OPD consultation shifts, weekly availability calendar, and booking slots'}
            </p>
          </div>
        </div>

        <div className="doc-composite-switcher" role="tablist" aria-label="Schedule and Leave sub tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'schedule'}
            className={`doc-composite-switch-btn ${
              activeSubTab === 'schedule' ? 'doc-composite-switch-btn--active' : ''
            }`}
            onClick={() => setActiveSubTab('schedule')}
          >
            <Clock size={15} />
            <span>Consultation Schedule</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'leave'}
            className={`doc-composite-switch-btn ${
              activeSubTab === 'leave' ? 'doc-composite-switch-btn--active' : ''
            }`}
            onClick={() => setActiveSubTab('leave')}
          >
            <PlaneTakeoff size={15} />
            <span>Leave Management</span>
          </button>
        </div>
      </div>

      {/* ── ACTIVE SUB-TAB CONTENT ── */}
      <div className="doc-composite-content">
        {activeSubTab === 'leave' ? (
          <DoctorLeaveTab onNavigateTab={onNavigateTab} />
        ) : (
          <DoctorScheduleTab
            onOpenPatientRecord={onOpenPatientRecord}
            onStartConsultation={onStartConsultation}
          />
        )}
      </div>
    </div>
  );
}
