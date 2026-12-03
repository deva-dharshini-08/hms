/**
 * Human Resources (HR) Workspace Master Coordinator
 * 
 * Master workspace for:
 * - hr_staff
 * - hospital_admin
 * - super_admin
 * 
 * Supports deep navigation tabs:
 * - ?tab=dashboard    (Default: Workforce KPI Command Center & Analytics)
 * - ?tab=staff        (Staff Directory & Employee Profiles)
 * - ?tab=attendance   (Daily Attendance & Check-in/out Rosters)
 * - ?tab=rosters      (Shift Rosters & Department Coverage)
 * - ?tab=leaves       (Leave Applications, Review & Approvals)
 * - ?tab=payroll      (Salary Structures, Payroll Runs & Payslips)
 * - ?tab=reports      (HR, Attendance & Payroll Reports)
 * - ?tab=settings     (Operational HR Settings)
 */

import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import HRDashboardTab from './hr/HRDashboardTab';
import HRStaffDirectoryTab from './hr/HRStaffDirectoryTab';
import HRAttendanceTab from './hr/HRAttendanceTab';
import HRShiftRostersTab from './hr/HRShiftRostersTab';
import HRLeaveRequestsTab from './hr/HRLeaveRequestsTab';
import HRPayrollTab from './hr/HRPayrollTab';
import HRReportsTab from './hr/HRReportsTab';
import HRSettingsTab from './hr/HRSettingsTab';
import StaffSelfAttendanceTab from './hr/components/StaffSelfAttendanceTab';
import MyPayslipsTab from './hr/components/MyPayslipsTab';
import {
  LayoutDashboard,
  Users,
  Clock,
  Calendar,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  Settings,
  ShieldCheck,
} from 'lucide-react';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'staff', label: 'Staff Directory', icon: Users },
  { id: 'attendance', label: 'Attendance', icon: Clock },
  { id: 'rosters', label: 'Shift Rosters', icon: Calendar },
  { id: 'leaves', label: 'Leave Requests', icon: ClipboardList },
  { id: 'payroll', label: 'Payroll & Compensation', icon: CreditCard },
  { id: 'reports', label: 'HR Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function HRDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'dashboard';

  const handleNavigateTab = (tabId, extraParams = {}) => {
    setSearchParams({ tab: tabId, ...extraParams });
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'staff':
        return <HRStaffDirectoryTab user={user} onNavigateTab={handleNavigateTab} />;
      case 'attendance':
        return <HRAttendanceTab user={user} onNavigateTab={handleNavigateTab} />;
      case 'my-attendance':
        return <StaffSelfAttendanceTab />;
      case 'my-payslips':
        return <MyPayslipsTab />;
      case 'rosters':
        return <HRShiftRostersTab user={user} onNavigateTab={handleNavigateTab} />;
      case 'leaves':
        return <HRLeaveRequestsTab user={user} onNavigateTab={handleNavigateTab} />;
      case 'payroll':
        return <HRPayrollTab user={user} onNavigateTab={handleNavigateTab} />;
      case 'reports':
        return <HRReportsTab user={user} onNavigateTab={handleNavigateTab} />;
      case 'settings':
        return <HRSettingsTab user={user} onNavigateTab={handleNavigateTab} />;
      case 'dashboard':
      default:
        return <HRDashboardTab user={user} onNavigateTab={handleNavigateTab} />;
    }
  };

  return (
    <div className="hr-portal-workspace" style={{ width: '100%', minHeight: '100%' }}>
      {/* Active Page Content Only — Navigation is unified in the Sidebar */}
      {renderActiveTab()}
    </div>
  );
}

