/**
 * Pharmacy — Sales & Billing Master Consolidated Page
 * 
 * Unifies the complete Pharmacy Sales & Billing Workspace:
 * 1. Sales Overview: Database-backed KPI metrics, today sales, collected, outstanding, trends, top medicines
 * 2. Sales Invoices: Full ledger with multi-field search, status & tender filtering, printable hospital invoices
 * 3. New Sale / Counter Billing: Walk-in & patient counter POS, FEFO batch allocation, live inventory validation, discounts, taxes
 * 4. Payments: Payment receipts ledger, multi-tender tracking, outstanding balance collections, printable receipts
 * 5. Refunds: Medication returns refund workflow, eligible balance validation, stock return safety, printable vouchers
 * 6. Sales Reports: Revenue analytics, tender distribution, daily sales breakdown, top selling medicines, CSV export
 * 7. Returns & RMAs: Supplier returns & patient return inventory coordination
 * 
 * Satisfies Company Requirements:
 * - Pharmacy sales billing
 * - Discounts and concessions
 * - Refunds & stock safety
 * - Online and offline payment reconciliation
 * - Invoices and receipts
 * - Outstanding balance management
 * - Revenue and collection reports
 */

import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  ShoppingBag,
  CreditCard,
  RotateCcw,
  BarChart3,
  PackageCheck,
} from 'lucide-react';

import SalesOverviewTab from './SalesOverviewTab';
import SalesInvoicesTab from './SalesInvoicesTab';
import NewSaleTab from './NewSaleTab';
import PaymentsTab from './PaymentsTab';
import RefundsTab from './RefundsTab';
import SalesReportsTab from './SalesReportsTab';
import ReturnsTab from './ReturnsTab';
import './PharmacyCompositeTab.css';

export default function PharmacySalesBillingTab({ initialSubTab = 'overview', onNavigateTab }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSubTab = searchParams.get('subtab');

  const normalizeSubTab = (val) => {
    if (!val) return 'overview';
    const clean = val.toLowerCase();
    if (clean === 'overview' || clean === 'dashboard') return 'overview';
    if (clean === 'invoices' || clean === 'bills') return 'invoices';
    if (clean === 'new-sale' || clean === 'pos' || clean === 'counter' || clean === 'billing') return 'new-sale';
    if (clean === 'payments' || clean === 'collections') return 'payments';
    if (clean === 'refunds') return 'refunds';
    if (clean === 'reports' || clean === 'sales-reports') return 'reports';
    if (clean === 'returns') return 'returns';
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
      next.set('tab', 'sales-billing');
      next.set('subtab', tabKey);
      return next;
    });
  };

  const handleSubTabNavigate = (subTabKey) => {
    handleSwitchTab(subTabKey);
  };

  // Header metadata based on active subtab
  const getSubTabMeta = () => {
    switch (activeSubTab) {
      case 'overview':
        return {
          title: 'Pharmacy Sales Overview',
          subtitle: 'Live turnover metrics, payment collections, outstanding balances, and 7-day sales trends',
          icon: <LayoutDashboard size={20} />,
        };
      case 'invoices':
        return {
          title: 'Pharmacy Sales Invoices',
          subtitle: 'Review retail and clinical dispensing bills, track payment statuses, and print invoices',
          icon: <FileText size={20} />,
        };
      case 'new-sale':
        return {
          title: 'New Sale / Counter Billing',
          subtitle: 'Dispense medications, select FEFO batches, verify live inventory, and generate tax invoices',
          icon: <ShoppingBag size={20} />,
        };
      case 'payments':
        return {
          title: 'Pharmacy Payments Ledger',
          subtitle: 'Audit payment receipts, track multi-tender collections, and settle outstanding pharmacy balances',
          icon: <CreditCard size={20} />,
        };
      case 'refunds':
        return {
          title: 'Pharmacy Refunds & Reversals',
          subtitle: 'Authorize medication refunds, coordinate returns inventory safely, and audit reversal transactions',
          icon: <RotateCcw size={20} />,
        };
      case 'reports':
        return {
          title: 'Sales & Revenue Reports',
          subtitle: 'Audit pharmacy turnover, payment tender distribution, and high-volume pharmaceutical sales',
          icon: <BarChart3 size={20} />,
        };
      case 'returns':
        return {
          title: 'Medicine Returns, RMAs & Refunds',
          subtitle: 'Authorize medication returns, process patient refunds, and manage supplier RMAs',
          icon: <PackageCheck size={20} />,
        };
      default:
        return {
          title: 'Pharmacy Sales & Billing',
          subtitle: 'Dispensing billing, payments collection, and revenue accounting',
          icon: <CreditCard size={20} />,
        };
    }
  };

  const meta = getSubTabMeta();

  return (
    <div className="pharm-composite-container">
      {/* ── Sub-Navigation Bar ── */}
      <div className="pharm-composite-nav-bar">
        <div className="pharm-composite-nav-left">
          <div className="pharm-composite-badge-icon">
            {meta.icon}
          </div>
          <div className="pharm-composite-title-wrap">
            <h2 className="pharm-composite-title">{meta.title}</h2>
            <p className="pharm-composite-subtitle">{meta.subtitle}</p>
          </div>
        </div>

        {/* 6 Core Sales & Billing Workspaces + Returns */}
        <div className="pharm-composite-switcher" role="tablist" aria-label="Sales and Billing sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'overview'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'overview' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('overview')}
          >
            <LayoutDashboard size={14} />
            <span>Overview</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'invoices'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'invoices' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('invoices')}
          >
            <FileText size={14} />
            <span>Invoices</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'new-sale'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'new-sale' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('new-sale')}
          >
            <ShoppingBag size={14} />
            <span>New Sale / POS</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'payments'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'payments' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('payments')}
          >
            <CreditCard size={14} />
            <span>Payments</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'refunds'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'refunds' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('refunds')}
          >
            <RotateCcw size={14} />
            <span>Refunds</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'reports'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'reports' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('reports')}
          >
            <BarChart3 size={14} />
            <span>Sales Reports</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'returns'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'returns' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('returns')}
          >
            <PackageCheck size={14} />
            <span>Returns & RMAs</span>
          </button>
        </div>
      </div>

      {/* ── Active Workspace View ── */}
      {(() => {
        switch (activeSubTab) {
          case 'overview':
            return (
              <SalesOverviewTab
                onNavigateSubTab={handleSubTabNavigate}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'invoices':
            return (
              <SalesInvoicesTab
                onNavigateSubTab={handleSubTabNavigate}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'new-sale':
            return (
              <NewSaleTab
                onNavigateSubTab={handleSubTabNavigate}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'payments':
            return (
              <PaymentsTab
                onNavigateSubTab={handleSubTabNavigate}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'refunds':
            return (
              <RefundsTab
                onNavigateSubTab={handleSubTabNavigate}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'reports':
            return (
              <SalesReportsTab
                onNavigateSubTab={handleSubTabNavigate}
                onNavigateTab={onNavigateTab}
              />
            );
          case 'returns':
            return <ReturnsTab onNavigateTab={onNavigateTab} />;
          default:
            return (
              <SalesOverviewTab
                onNavigateSubTab={handleSubTabNavigate}
                onNavigateTab={onNavigateTab}
              />
            );
        }
      })()}
    </div>
  );
}
