/**
 * Doctor Clinical Workspace — Consultations & Records Unified Hub
 * 
 * Unifies Doctor Consultations documentation with Longitudinal Patient Medical Records.
 * Allows attending physicians to document clinical encounters while exploring past records,
 * diagnoses, allergies, and diagnostic history.
 */

import React, { useState, useEffect } from 'react';
import { Stethoscope, FileText, History, Activity } from 'lucide-react';
import DoctorConsultationsTab from './DoctorConsultationsTab';
import DoctorPatientRecordsTab from './DoctorPatientRecordsTab';
import './DoctorCompositeTab.css';

export default function DoctorClinicalWorkspaceTab({
  initialSubTab = 'consultations',
  onNavigateTab,
  onOpenPatientRecord,
  onStartConsultation,
}) {
  const [activeSubTab, setActiveSubTab] = useState(
    initialSubTab === 'records' || initialSubTab === 'patient-records'
      ? 'records'
      : 'consultations'
  );

  useEffect(() => {
    if (initialSubTab === 'records' || initialSubTab === 'patient-records') {
      setActiveSubTab('records');
    } else if (initialSubTab === 'consultations') {
      setActiveSubTab('consultations');
    }
  }, [initialSubTab]);

  return (
    <div className="doc-composite-container">
      {/* ── SUB-NAVIGATION BAR ── */}
      <div className="doc-composite-nav-bar">
        <div className="doc-composite-nav-left">
          <div className="doc-composite-badge-icon">
            {activeSubTab === 'records' ? <FileText size={20} /> : <Stethoscope size={20} />}
          </div>
          <div className="doc-composite-title-wrap">
            <h2 className="doc-composite-title">Clinical Workspace</h2>
            <p className="doc-composite-subtitle">
              {activeSubTab === 'records'
                ? 'Search and inspect longitudinal patient health records, histories, and past admissions'
                : 'Document outpatient clinical findings, diagnoses, examinations, and encounter plans'}
            </p>
          </div>
        </div>

        <div className="doc-composite-switcher" role="tablist" aria-label="Clinical workspace sub tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'consultations'}
            className={`doc-composite-switch-btn ${
              activeSubTab === 'consultations' ? 'doc-composite-switch-btn--active' : ''
            }`}
            onClick={() => setActiveSubTab('consultations')}
          >
            <Stethoscope size={15} />
            <span>Consultations & Notes</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'records'}
            className={`doc-composite-switch-btn ${
              activeSubTab === 'records' ? 'doc-composite-switch-btn--active' : ''
            }`}
            onClick={() => setActiveSubTab('records')}
          >
            <History size={15} />
            <span>Medical Records</span>
          </button>
        </div>
      </div>

      {/* ── ACTIVE SUB-TAB CONTENT ── */}
      <div className="doc-composite-content">
        {activeSubTab === 'records' ? (
          <DoctorPatientRecordsTab onNavigateTab={onNavigateTab} />
        ) : (
          <DoctorConsultationsTab
            onNavigateTab={onNavigateTab}
            onOpenPatientRecord={onOpenPatientRecord}
          />
        )}
      </div>
    </div>
  );
}
