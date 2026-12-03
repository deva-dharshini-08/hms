/**
 * Nurse Dashboard Master Component
 * 
 * Central controller for all 10 Clinical Nursing Station modules:
 * 1.  dashboard     -> NurseOverviewTab (Station Command Center)
 * 2.  patients      -> NursePatientsTab (Inpatient Ward Directory)
 * 3.  vitals        -> NurseVitalsTab (Vitals Recording & Alerts)
 * 4.  notes         -> NurseNotesTab (SOAP Progress Notes)
 * 5.  medications   -> NurseMedicationsTab (eMAR Administration)
 * 6.  instructions  -> NurseDoctorInstructionsTab (Physician Orders)
 * 7.  tasks         -> NurseCareTasksTab (Shift Care Tasks Checklist)
 * 8.  handover      -> NurseHandoverTab (SBAR Handover Tool)
 * 9.  alerts        -> NurseAlertsTab (Emergency Call Bell Monitor)
 * 10. monitoring    -> NurseMonitoringTab (Fluid Balance I/O Tracker)
 */

import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';

// Clinical Tab Subcomponents
import NurseOverviewTab from './nurse/NurseOverviewTab';
import NursePatientsTab from './nurse/NursePatientsTab';
import NurseVitalsMonitoringTab from './nurse/NurseVitalsMonitoringTab';
import NurseNotesTasksTab from './nurse/NurseNotesTasksTab';
import NurseMedicationsTab from './nurse/NurseMedicationsTab';
import NurseDoctorInstructionsTab from './nurse/NurseDoctorInstructionsTab';
import NurseHandoverTab from './nurse/NurseHandoverTab';
import NurseAlertsTab from './nurse/NurseAlertsTab';
import NurseSettingsTab from './nurse/NurseSettingsTab';
import StaffSelfAttendanceTab from './hr/components/StaffSelfAttendanceTab';
import MyPayslipsTab from './hr/components/MyPayslipsTab';

export default function NurseDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'dashboard';

  const handleNavigateTab = (tabId) => {
    setSearchParams({ tab: tabId });
  };

  return (
    <div className="nurse-portal" style={{ minHeight: '100%', width: '100%' }}>
      {(() => {
        switch (activeTab) {
          case 'dashboard':
            return (
              <NurseOverviewTab
                user={user}
                onNavigateTab={handleNavigateTab}
                onOpenRecordVitals={() => handleNavigateTab('vitals')}
              />
            );

          case 'patients':
            return <NursePatientsTab onNavigateTab={handleNavigateTab} />;

          case 'vitals':
            return <NurseVitalsMonitoringTab initialSubTab="vitals" />;

          case 'monitoring':
            return <NurseVitalsMonitoringTab initialSubTab="monitoring" />;

          case 'medications':
            return <NurseMedicationsTab />;

          case 'notes':
            return <NurseNotesTasksTab initialSubTab="notes" />;

          case 'tasks':
            return <NurseNotesTasksTab initialSubTab="tasks" />;

          case 'instructions':
            return <NurseDoctorInstructionsTab onNavigateTab={handleNavigateTab} />;

          case 'handover':
            return <NurseHandoverTab user={user} onNavigateTab={handleNavigateTab} />;

          case 'my-attendance':
            return <StaffSelfAttendanceTab />;
          case 'my-payslips':
            return <MyPayslipsTab />;

          case 'alerts':
            return <NurseAlertsTab user={user} onNavigateTab={handleNavigateTab} />;

          case 'settings':
            return <NurseSettingsTab onNavigateTab={handleNavigateTab} />;

          default:
            return (
              <NurseOverviewTab
                user={user}
                onNavigateTab={handleNavigateTab}
                onOpenRecordVitals={() => handleNavigateTab('vitals')}
              />
            );
        }
      })()}
    </div>
  );
}
