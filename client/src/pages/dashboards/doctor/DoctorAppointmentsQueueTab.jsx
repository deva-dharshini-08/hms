/**
 * Doctor Clinical Workspace — Appointments & Queue Unified Hub
 * 
 * Unifies the Doctor's Appointments Directory / Calendar with the Live OPD Patient Queue.
 * Enables seamless switching between scheduled consultations and real-time waiting tokens.
 */

import React, { useState, useEffect } from 'react';
import { Calendar, Users, Clock, Ticket } from 'lucide-react';
import DoctorAppointmentsTab from './DoctorAppointmentsTab';
import DoctorQueueTab from './DoctorQueueTab';
import './DoctorCompositeTab.css';

export default function DoctorAppointmentsQueueTab({
  initialSubTab = 'appointments',
  onOpenPatientRecord,
  onStartConsultation,
  onNavigateTab,
}) {
  const [activeSubTab, setActiveSubTab] = useState(
    initialSubTab === 'queue' ? 'queue' : 'appointments'
  );

  useEffect(() => {
    if (initialSubTab === 'queue' || initialSubTab === 'appointments') {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  return (
    <div className="doc-composite-container">
      {/* ── SUB-NAVIGATION BAR ── */}
      <div className="doc-composite-nav-bar">
        <div className="doc-composite-nav-left">
          <div className="doc-composite-badge-icon">
            {activeSubTab === 'queue' ? <Clock size={20} /> : <Calendar size={20} />}
          </div>
          <div className="doc-composite-title-wrap">
            <h2 className="doc-composite-title">Appointments & Patient Queue</h2>
            <p className="doc-composite-subtitle">
              {activeSubTab === 'queue'
                ? 'Manage active clinic waiting room, token order, and patient calling'
                : 'Review scheduled outpatient consultations, calendar slots, and bookings'}
            </p>
          </div>
        </div>

        <div className="doc-composite-switcher" role="tablist" aria-label="Appointments and Queue sub tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'appointments'}
            className={`doc-composite-switch-btn ${
              activeSubTab === 'appointments' ? 'doc-composite-switch-btn--active' : ''
            }`}
            onClick={() => setActiveSubTab('appointments')}
          >
            <Calendar size={15} />
            <span>Appointments Directory</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'queue'}
            className={`doc-composite-switch-btn ${
              activeSubTab === 'queue' ? 'doc-composite-switch-btn--active' : ''
            }`}
            onClick={() => setActiveSubTab('queue')}
          >
            <Ticket size={15} />
            <span>Live Patient Queue</span>
          </button>
        </div>
      </div>

      {/* ── ACTIVE SUB-TAB CONTENT ── */}
      <div className="doc-composite-content">
        {activeSubTab === 'queue' ? (
          <DoctorQueueTab
            onOpenPatientRecord={onOpenPatientRecord}
            onStartConsultation={onStartConsultation}
          />
        ) : (
          <DoctorAppointmentsTab
            onOpenPatientRecord={onOpenPatientRecord}
            onStartConsultation={onStartConsultation}
          />
        )}
      </div>
    </div>
  );
}
