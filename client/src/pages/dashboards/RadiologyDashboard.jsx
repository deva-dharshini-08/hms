/**
 * HMS Radiology & Imaging Diagnostics Workspace
 * 
 * Master Coordinator Component for the 7 Streamlined Portal Pages:
 * 1. dashboard            -> RadiologyOverviewTab (Page 1)
 * 2. requests             -> ImagingRequestsTab (Page 2)
 * 3. scheduling           -> SchedulingTab (Page 3)
 * 4. study-tracking       -> StudyTrackingTab (Page 4: unified worklist, safety, acquisition)
 * 5. reports-verification -> ReportsVerificationTab (Page 5: reporting workstation & verification)
 * 6. billing-reports      -> ImagingBillingReportsTab (Page 6: revenue & invoicing ledger)
 * 7. records              -> ImagingRecordsTab (Page 7: patient imaging archive & report viewer)
 * 
 * Plus Account & Notifications:
 * - profile               -> RadiologyProfileTab
 * - notifications         -> RadiologyNotificationsTab
 * 
 * Backward-Compatible Aliases:
 * - 'queue', 'preparation', 'processing', 'equipment' -> study-tracking
 * - 'entry', 'verification', 'critical'               -> reports-verification
 * - 'reports', 'patients'                             -> records
 */

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';

// Canonical 7 Radiology Sub-Module Tabs
import RadiologyOverviewTab from './radiology/RadiologyOverviewTab';
import StaffSelfAttendanceTab from './hr/components/StaffSelfAttendanceTab';
import MyPayslipsTab from './hr/components/MyPayslipsTab';
import ImagingRequestsTab from './radiology/ImagingRequestsTab';
import SchedulingTab from './radiology/SchedulingTab';
import StudyTrackingTab from './radiology/StudyTrackingTab';
import ReportsVerificationTab from './radiology/ReportsVerificationTab';
import ImagingBillingReportsTab from './radiology/ImagingBillingReportsTab';
import ImagingRecordsTab from './radiology/ImagingRecordsTab';

// Account & Notification Support
import RadiologyNotificationsTab from './radiology/RadiologyNotificationsTab';
import RadiologyProfileTab from './radiology/RadiologyProfileTab';
import RadiologySettingsTab from './radiology/RadiologySettingsTab';

export default function RadiologyDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'dashboard';

  // Map legacy / alias tab IDs to canonical 7 portal pages
  let activeTab = rawTab;
  let subtabParam = searchParams.get('subtab') || null;

  if (['queue', 'preparation', 'processing', 'equipment'].includes(rawTab)) {
    activeTab = 'study-tracking';
  } else if (rawTab === 'critical') {
    activeTab = 'reports-verification';
    if (!subtabParam) subtabParam = 'critical';
  } else if (['entry', 'verification'].includes(rawTab)) {
    activeTab = 'reports-verification';
  } else if (['reports', 'patients'].includes(rawTab)) {
    activeTab = 'records';
  }

  // Cross-module contextual state for seamless deep navigation
  const [activeRequestForSchedule, setActiveRequestForSchedule] = useState(null);
  const [activeStudyForTracking, setActiveStudyForTracking] = useState(null);
  const [activeReportForVerification, setActiveReportForVerification] = useState(null);
  const [activeRecordForView, setActiveRecordForView] = useState(null);

  // Tab navigation handler
  const handleNavigateTab = (tabId, extraData = null) => {
    let canonicalTab = tabId;
    let queryParams = {};

    if (['queue', 'preparation', 'processing', 'equipment', 'study-tracking'].includes(tabId)) {
      canonicalTab = 'study-tracking';
      if (extraData) setActiveStudyForTracking(extraData);
    } else if (tabId === 'critical') {
      canonicalTab = 'reports-verification';
      queryParams.subtab = 'critical';
      if (extraData) setActiveReportForVerification({ ...extraData, subtab: 'critical' });
    } else if (['entry', 'verification', 'reports-verification'].includes(tabId)) {
      canonicalTab = 'reports-verification';
      if (extraData) {
        if (extraData.subtab) queryParams.subtab = extraData.subtab;
        setActiveReportForVerification(extraData);
      }
    } else if (['reports', 'patients', 'records'].includes(tabId)) {
      canonicalTab = 'records';
      if (extraData) setActiveRecordForView(extraData);
    } else if (tabId === 'scheduling') {
      canonicalTab = 'scheduling';
      if (extraData) setActiveRequestForSchedule(extraData);
    } else if (['billing', 'billing-reports'].includes(tabId)) {
      canonicalTab = 'billing-reports';
    } else if (tabId === 'requests') {
      canonicalTab = 'requests';
    }

    setSearchParams({ tab: canonicalTab, ...queryParams });
  };

  return (
    <div className="radiology-portal" style={{ minHeight: '100%', width: '100%', maxWidth: 'none' }}>
      {(() => {
        switch (activeTab) {
          case 'dashboard':
            return (
              <RadiologyOverviewTab
                user={user}
                onNavigateTab={handleNavigateTab}
              />
            );

          case 'requests':
            return (
              <ImagingRequestsTab
                onNavigateTab={handleNavigateTab}
              />
            );

          case 'scheduling':
            return (
              <SchedulingTab
                activeRequest={activeRequestForSchedule}
                onNavigateTab={handleNavigateTab}
              />
            );

          case 'study-tracking':
            return (
              <StudyTrackingTab
                activeStudy={activeStudyForTracking}
                onNavigateTab={handleNavigateTab}
              />
            );

          case 'reports-verification':
            return (
              <ReportsVerificationTab
                activeReport={activeReportForVerification || (subtabParam ? { subtab: subtabParam } : null)}
                onNavigateTab={handleNavigateTab}
              />
            );

          case 'billing-reports':
            return (
              <ImagingBillingReportsTab
                onNavigateTab={handleNavigateTab}
              />
            );

          case 'records':
            return (
              <ImagingRecordsTab
                activeRecord={activeRecordForView}
                onNavigateTab={handleNavigateTab}
              />
            );

          case 'notifications':
            return (
              <RadiologyNotificationsTab
                onNavigateTab={handleNavigateTab}
              />
            );

          case 'profile':
            return (
              <RadiologyProfileTab
                user={user}
              />
            );

          case 'my-attendance':
            return <StaffSelfAttendanceTab />;
          case 'my-payslips':
            return <MyPayslipsTab />;
          case 'settings':
            return (
              <RadiologySettingsTab
                user={user}
                onNavigateTab={handleNavigateTab}
              />
            );

          default:
            return (
              <RadiologyOverviewTab
                user={user}
                onNavigateTab={handleNavigateTab}
              />
            );
        }
      })()}
    </div>
  );
}
