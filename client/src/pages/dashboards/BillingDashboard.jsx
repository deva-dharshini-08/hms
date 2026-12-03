/**
 * Billing & Cashier Workspace Master Coordinator
 *
 * Provides the top-level route shell for:
 * - billing_staff
 * - cashier
 * - hospital_admin
 * - super_admin
 *
 * Renders the production Billing & Cashier Dashboard with support for deep links:
 * - ?tab=dashboard (Default: Financial Command Center & Operational Metrics)
 * - ?tab=invoices (Recent Invoices Ledger & Filter)
 * - ?tab=payments (Payment Collection Workflow)
 * - ?tab=refunds (Refund Requests & Processing Ledger)
 * - ?tab=reports (Daily Revenue & Financial Distribution Reports)
 * - ?tab=settings (Billing Configuration & Hospital Service Rules)
 */

import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import BillingDashboardTab from './billing/BillingDashboardTab';
import InvoicesTab from './billing/InvoicesTab';
import ReceivePaymentTab from './billing/ReceivePaymentTab';
import RefundsTab from './billing/RefundsTab';
import DailyCollectionTab from './billing/DailyCollectionTab';
import BillingSettingsTab from './billing/BillingSettingsTab';
import StaffSelfAttendanceTab from './hr/components/StaffSelfAttendanceTab';
import MyPayslipsTab from './hr/components/MyPayslipsTab';

export default function BillingDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'dashboard';

  // Navigation handler for subcomponents & internal tab switches
  const handleNavigateTab = (tabId, extraParams = {}) => {
    setSearchParams({ tab: tabId, ...extraParams });
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'invoices':
        return (
          <InvoicesTab
            user={user}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'payments':
        return (
          <ReceivePaymentTab
            user={user}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'refunds':
        return (
          <RefundsTab
            user={user}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'reports':
      case 'daily-collection':
        return (
          <DailyCollectionTab
            user={user}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'my-attendance':
        return <StaffSelfAttendanceTab />;
      case 'my-payslips':
        return <MyPayslipsTab />;
      case 'settings':
        return (
          <BillingSettingsTab
            user={user}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'dashboard':
      default:
        return (
          <BillingDashboardTab
            user={user}
            activeTab={activeTab}
            onNavigateTab={handleNavigateTab}
          />
        );
    }
  };

  return (
    <div className="billing-dashboard-portal" style={{ minHeight: '100%', width: '100%' }}>
      {renderActiveTab()}
    </div>
  );
}

