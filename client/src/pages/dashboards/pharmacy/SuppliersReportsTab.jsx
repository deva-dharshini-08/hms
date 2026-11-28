/**
 * Pharmacy — Suppliers & Reports Consolidated Workspace
 * 
 * Unifies 6 comprehensive subtabs:
 * 1. Overview (`overview`) — Executive procurement, vendor spend, sales reconciliation, and fast-moving analytics
 * 2. Suppliers Directory (`suppliers`) — Complete vendor directory, profile inspection, add/edit modals, status toggles
 * 3. Purchases & Receiving (`orders` / `purchases`) — Purchase order lifecycle, goods receiving (GRN), stock updates, cancellation
 * 4. Purchase Reports (`purchase-reports`) — Procurement analytics, supplier fulfillment rates, medicine spend, rejections audit
 * 5. Sales Reports (`sales-reports`) — Pharmacy sales revenue, tender distribution, collection reconciliation, daily audit
 * 6. Inventory Reports (`inventory-reports`) — Warehouse valuation, batch expiration audit, supplier stock holdings, movements
 * 
 * Satisfies Company Requirements:
 * - Pharmacy Management: Supplier management, Purchase and sales reports, Low-stock and expiry alerts
 * - Inventory & Procurement: Goods receiving, Batch tracking, Inventory reports
 */

import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Truck,
  FileSpreadsheet,
  TrendingUp,
  Boxes,
} from 'lucide-react';

import SuppliersOverviewTab from './suppliers/SuppliersOverviewTab';
import SupplierManagementTab from './suppliers/SupplierManagementTab';
import PurchasesReceivingTab from './suppliers/PurchasesReceivingTab';
import PurchaseReportsTab from './suppliers/PurchaseReportsTab';
import SalesReportsIntegratedTab from './suppliers/SalesReportsIntegratedTab';
import InventoryReportsTab from './suppliers/InventoryReportsTab';

import './PharmacyCompositeTab.css';

export default function SuppliersReportsTab({ initialSubTab = 'overview', onNavigateTab }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSubTab = searchParams.get('subtab');

  const normalizeSubTab = (val) => {
    if (!val) return 'overview';
    const clean = val.toLowerCase();
    if (clean === 'overview') return 'overview';
    if (clean === 'suppliers' || clean === 'directory') return 'suppliers';
    if (clean === 'orders' || clean === 'purchases' || clean === 'purchase-orders' || clean === 'receiving') return 'orders';
    if (clean === 'purchase-reports' || clean === 'procurement-reports') return 'purchase-reports';
    if (clean === 'sales-reports' || clean === 'revenue-reports') return 'sales-reports';
    if (clean === 'inventory-reports' || clean === 'stock-reports') return 'inventory-reports';
    if (clean === 'reports') return 'purchase-reports';
    return 'overview';
  };

  const [activeSubTab, setActiveSubTab] = useState(normalizeSubTab(urlSubTab || initialSubTab));

  useEffect(() => {
    if (urlSubTab) {
      setActiveSubTab(normalizeSubTab(urlSubTab));
    } else if (initialSubTab) {
      setActiveSubTab(normalizeSubTab(initialSubTab));
    }
  }, [urlSubTab, initialSubTab]);

  const handleSwitchTab = (tabKey) => {
    setActiveSubTab(tabKey);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'suppliers-reports');
      next.set('subtab', tabKey);
      return next;
    });
  };

  const getSubTabInfo = () => {
    switch (activeSubTab) {
      case 'suppliers':
        return {
          title: 'Suppliers & Vendor Management',
          subtitle: 'Manage pharmaceutical distributor relationships, contact profiles, and credit terms',
          icon: <Building2 size={20} />,
        };
      case 'orders':
        return {
          title: 'Purchases & Goods Receiving (GRN)',
          subtitle: 'Track purchase orders, record partial/complete deliveries, and audit intake batches',
          icon: <Truck size={20} />,
        };
      case 'purchase-reports':
        return {
          title: 'Purchase & Procurement Reports',
          subtitle: 'Supplier-wise spend, fulfillment performance, unit price benchmarks, and rejections audit',
          icon: <FileSpreadsheet size={20} />,
        };
      case 'sales-reports':
        return {
          title: 'Sales & Billing Reports',
          subtitle: 'Dispensing revenue, patient tender distribution, collections, and daily financial audit',
          icon: <TrendingUp size={20} />,
        };
      case 'inventory-reports':
        return {
          title: 'Inventory & Valuation Reports',
          subtitle: 'Warehouse valuation, batch expiration timeline, supplier holdings, and stock movements',
          icon: <Boxes size={20} />,
        };
      case 'overview':
      default:
        return {
          title: 'Suppliers & Reports Overview',
          subtitle: 'Executive pharmaceutical dashboard: procurement KPIs, vendor distribution, and sales analytics',
          icon: <LayoutDashboard size={20} />,
        };
    }
  };

  const info = getSubTabInfo();

  return (
    <div className="pharm-composite-container">
      {/* ── Sub-Navigation Bar ── */}
      <div className="pharm-composite-nav-bar">
        <div className="pharm-composite-nav-left">
          <div className="pharm-composite-badge-icon">
            {info.icon}
          </div>
          <div className="pharm-composite-title-wrap">
            <h2 className="pharm-composite-title">{info.title}</h2>
            <p className="pharm-composite-subtitle">{info.subtitle}</p>
          </div>
        </div>

        <div className="pharm-composite-switcher" role="tablist" aria-label="Suppliers and Reports sections" style={{ overflowX: 'auto', flexWrap: 'nowrap' }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'overview'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'overview' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('overview')}
          >
            <LayoutDashboard size={15} />
            <span>Overview</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'suppliers'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'suppliers' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('suppliers')}
          >
            <Building2 size={15} />
            <span>Suppliers Directory</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'orders'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'orders' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('orders')}
          >
            <Truck size={15} />
            <span>Purchases & GRN</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'purchase-reports'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'purchase-reports' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('purchase-reports')}
          >
            <FileSpreadsheet size={15} />
            <span>Purchase Reports</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'sales-reports'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'sales-reports' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('sales-reports')}
          >
            <TrendingUp size={15} />
            <span>Sales Reports</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'inventory-reports'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'inventory-reports' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('inventory-reports')}
          >
            <Boxes size={15} />
            <span>Inventory Reports</span>
          </button>
        </div>
      </div>

      {/* ── Active Module View ── */}
      {(() => {
        switch (activeSubTab) {
          case 'suppliers':
            return (
              <SupplierManagementTab
                onNavigateSubTab={handleSwitchTab}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'orders':
            return (
              <PurchasesReceivingTab
                onNavigateSubTab={handleSwitchTab}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'purchase-reports':
            return (
              <PurchaseReportsTab
                onNavigateSubTab={handleSwitchTab}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'sales-reports':
            return (
              <SalesReportsIntegratedTab
                onNavigateSubTab={handleSwitchTab}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'inventory-reports':
            return (
              <InventoryReportsTab
                onNavigateSubTab={handleSwitchTab}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'overview':
          default:
            return (
              <SuppliersOverviewTab
                onNavigateSubTab={handleSwitchTab}
                onNavigateTab={onNavigateTab}
              />
            );
        }
      })()}
    </div>
  );
}
