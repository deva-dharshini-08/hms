/**
 * HMS Pharmacy Management Workspace
 * 
 * Streamlined Master Coordinator Component implementing the consolidated
 * 6 primary navigation pages according to Company Requirements:
 * 
 * 1. Dashboard                 -> PharmacyOverviewTab (Command Center)
 * 2. Medicine Catalog          -> MedicinesTab (Formulary Directory)
 * 3. Inventory & Expiry        -> InventoryExpiryTab (Stock, Batches, Low-Stock, Adjustments)
 * 4. Prescription & Dispensing -> PrescriptionDispensingTab (Queue & Dispensing Workstation)
 * 5. Sales & Billing           -> PharmacySalesBillingTab (Sales, Invoicing, Returns & Refunds)
 * 6. Suppliers & Reports       -> SuppliersReportsTab (Suppliers, Purchase Orders, Reports)
 * 
 * Preserves legacy deep links and system workflows (notifications, profile).
 */

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';

// Consolidated 6 Primary Modules
import PharmacyOverviewTab from './pharmacy/PharmacyOverviewTab';
import MedicinesTab from './pharmacy/MedicinesTab';
import InventoryExpiryTab from './pharmacy/InventoryExpiryTab';
import PrescriptionDispensingTab from './pharmacy/PrescriptionDispensingTab';
import PharmacySalesBillingTab from './pharmacy/PharmacySalesBillingTab';
import SuppliersReportsTab from './pharmacy/SuppliersReportsTab';

// Auxiliary System Workflows
import NotificationsTab from './pharmacy/NotificationsTab';
import PharmacyProfileTab from './pharmacy/PharmacyProfileTab';
import StaffSelfAttendanceTab from './hr/components/StaffSelfAttendanceTab';
import MyPayslipsTab from './hr/components/MyPayslipsTab';

export default function PharmacyDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'dashboard';

  // Cross-module state for selecting a prescription to dispense immediately
  const [activePrescriptionForDispensing, setActivePrescriptionForDispensing] = useState(null);

  // Tab switching helper with legacy mapping support
  const handleNavigateTab = (tabId, extraData = null) => {
    if (tabId === 'dispensing' && extraData) {
      setActivePrescriptionForDispensing(extraData);
      setSearchParams({ tab: 'prescription-dispensing', subtab: 'dispensing' });
      return;
    }
    if (tabId === 'dispensing') {
      setSearchParams({ tab: 'prescription-dispensing', subtab: 'dispensing' });
      return;
    }
    if (tabId === 'prescriptions') {
      setSearchParams({ tab: 'prescription-dispensing', subtab: 'prescriptions' });
      return;
    }
    if (tabId === 'history' || tabId === 'dispensations') {
      setSearchParams({ tab: 'prescription-dispensing', subtab: 'history' });
      return;
    }
    if (tabId === 'inventory') {
      setSearchParams({ tab: 'inventory-expiry', subtab: 'stock' });
      return;
    }
    if (tabId === 'batches') {
      setSearchParams({ tab: 'inventory-expiry', subtab: 'batches' });
      return;
    }
    if (tabId === 'low-stock') {
      setSearchParams({ tab: 'inventory-expiry', subtab: 'low-stock' });
      return;
    }
    if (tabId === 'stock-adjustments') {
      setSearchParams({ tab: 'inventory-expiry', subtab: 'adjustments' });
      return;
    }
    if (tabId === 'stock-movements' || tabId === 'movements') {
      setSearchParams({ tab: 'inventory-expiry', subtab: 'movements' });
      return;
    }
    if (tabId === 'billing') {
      setSearchParams({ tab: 'sales-billing', subtab: 'invoices' });
      return;
    }
    if (tabId === 'returns') {
      setSearchParams({ tab: 'sales-billing', subtab: 'returns' });
      return;
    }
    if (tabId === 'suppliers') {
      setSearchParams({ tab: 'suppliers-reports', subtab: 'suppliers' });
      return;
    }
    if (tabId === 'purchase-orders') {
      setSearchParams({ tab: 'suppliers-reports', subtab: 'orders' });
      return;
    }
    if (tabId === 'reports') {
      setSearchParams({ tab: 'suppliers-reports', subtab: 'reports' });
      return;
    }
    const params = { tab: tabId };
    if (extraData?.subtab) {
      params.subtab = extraData.subtab;
    }
    setSearchParams(params);
  };

  const handleSelectPrescription = (rx) => {
    setActivePrescriptionForDispensing(rx);
    setSearchParams({ tab: 'prescription-dispensing', subtab: 'dispensing' });
  };

  return (
    <div className="pharmacy-portal" style={{ minHeight: '100%', width: '100%', maxWidth: 'none' }}>
      {(() => {
        switch (activeTab) {
          // 1. Dashboard
          case 'dashboard':
            return (
              <PharmacyOverviewTab
                user={user}
                onNavigateTab={handleNavigateTab}
                onSelectPrescription={handleSelectPrescription}
              />
            );

          // 2. Medicine Catalog
          case 'medicines':
          case 'medicine-catalog':
            return <MedicinesTab onNavigateTab={handleNavigateTab} />;

          // 3. Inventory & Expiry
          case 'inventory-expiry':
          case 'inventory':
            return <InventoryExpiryTab initialSubTab={searchParams.get('subtab') || 'stock'} onNavigateTab={handleNavigateTab} />;
          case 'batches':
            return <InventoryExpiryTab initialSubTab="batches" onNavigateTab={handleNavigateTab} />;
          case 'low-stock':
            return <InventoryExpiryTab initialSubTab="low-stock" onNavigateTab={handleNavigateTab} />;
          case 'stock-adjustments':
            return <InventoryExpiryTab initialSubTab="adjustments" onNavigateTab={handleNavigateTab} />;
          case 'stock-movements':
          case 'movements':
            return <InventoryExpiryTab initialSubTab="movements" onNavigateTab={handleNavigateTab} />;

          // 4. Prescription & Dispensing
          case 'prescription-dispensing':
          case 'prescriptions':
            return (
              <PrescriptionDispensingTab
                initialSubTab={searchParams.get('subtab') || 'prescriptions'}
                activePrescription={activePrescriptionForDispensing}
                onSelectPrescription={handleSelectPrescription}
                onNavigateTab={handleNavigateTab}
              />
            );
          case 'dispensing':
            return (
              <PrescriptionDispensingTab
                initialSubTab="dispensing"
                activePrescription={activePrescriptionForDispensing}
                onSelectPrescription={handleSelectPrescription}
                onNavigateTab={handleNavigateTab}
              />
            );

          // 5. Sales & Billing
          case 'sales-billing':
          case 'billing':
            return <PharmacySalesBillingTab initialSubTab={searchParams.get('subtab') || 'invoices'} onNavigateTab={handleNavigateTab} />;
          case 'returns':
            return <PharmacySalesBillingTab initialSubTab="returns" onNavigateTab={handleNavigateTab} />;

          // 6. Suppliers & Reports
          case 'suppliers-reports':
            return <SuppliersReportsTab initialSubTab={searchParams.get('subtab') || 'overview'} onNavigateTab={handleNavigateTab} />;
          case 'suppliers':
            return <SuppliersReportsTab initialSubTab={searchParams.get('subtab') || 'suppliers'} onNavigateTab={handleNavigateTab} />;
          case 'purchase-orders':
            return <SuppliersReportsTab initialSubTab="orders" onNavigateTab={handleNavigateTab} />;
          case 'reports':
            return <SuppliersReportsTab initialSubTab="purchase-reports" onNavigateTab={handleNavigateTab} />;

          // Auxiliary System Integrations
          case 'notifications':
            return <NotificationsTab onNavigateTab={handleNavigateTab} />;
          case 'profile':
            return <PharmacyProfileTab />;
          case 'my-attendance':
            return <StaffSelfAttendanceTab />;
          case 'my-payslips':
            return <MyPayslipsTab />;

          default:
            return (
              <PharmacyOverviewTab
                user={user}
                onNavigateTab={handleNavigateTab}
                onSelectPrescription={handleSelectPrescription}
              />
            );
        }
      })()}
    </div>
  );
}
