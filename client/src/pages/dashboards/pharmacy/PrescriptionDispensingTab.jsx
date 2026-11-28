/**
 * Pharmacy — Prescription & Dispensing Master Consolidated Page
 * 
 * Unified Pharmacy Prescription & Dispensing System satisfying Company Requirements:
 * 1. Compact Professional Header:
 *    - Title: Prescription & Dispensing
 *    - Description: Review prescriptions, verify medicine availability, and manage dispensing.
 *    - Breadcrumbs: Pharmacy / Prescription & Dispensing
 *    - Refresh action (pulls fresh DB counts and queue data)
 *    - Workstation shortcut action
 * 
 * 2. 5 Database-Driven Summary Cards:
 *    1. Pending Prescriptions (Awaiting fulfillment)
 *    2. Partially Dispensed Prescriptions (Partial balance remaining)
 *    3. Fully Dispensed Prescriptions (Completed clinical orders)
 *    4. Prescriptions Requiring Attention (Stock shortage, expired batches, or awaiting clarification)
 *    5. Today's Dispensing Transactions (Completed transactions today)
 * 
 * 3. 3 Operational Workspaces:
 *    - Prescription Queue (Clinical review, patient demographics, allergy alerts, stock availability tags, clarification requests)
 *    - Dispensing Workstation (FEFO batch allocation, partial dispensing, stock safety guards, printable receipt)
 *    - Dispensing History (Audit ledger of past dispensations with search, date filters, and receipt preview)
 */

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Pill,
  CheckCircle2,
  Clock,
  History,
  AlertTriangle,
  RefreshCw,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';

import PrescriptionsTab from './PrescriptionsTab';
import DispensingTab from './DispensingTab';
import DispensationsHistoryTab from './DispensationsHistoryTab';
import { pharmacyService } from '../../../services/pharmacy.service';
import './PharmacyCompositeTab.css';

export default function PrescriptionDispensingTab({
  initialSubTab = 'prescriptions',
  activePrescription = null,
  onSelectPrescription,
  onNavigateTab,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSubTab = searchParams.get('subtab');

  const normalizeSubTab = (val) => {
    if (val === 'dispensing' || val === 'workstation') return 'dispensing';
    if (val === 'history' || val === 'dispensations') return 'history';
    return 'prescriptions';
  };

  const [activeSubTab, setActiveSubTab] = useState(normalizeSubTab(urlSubTab || initialSubTab));
  const [currentRx, setCurrentRx] = useState(activePrescription);

  // 5 Summary Cards State (from backend database aggregation)
  const [summary, setSummary] = useState({
    pendingCount: 0,
    partiallyDispensedCount: 0,
    fullyDispensedCount: 0,
    requiringAttentionCount: 0,
    todayDispensationsCount: 0,
  });
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchSummary = useCallback(() => {
    setSummaryLoading(true);
    pharmacyService
      .getPrescriptions({ limit: 1 })
      .then((res) => {
        const payload = res.data?.summary ? res.data : res;
        if (payload.summary) {
          setSummary(payload.summary);
        }
      })
      .catch((err) => {
        console.error('Failed to load prescription summary counts:', err);
      })
      .finally(() => {
        setSummaryLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary, refreshKey]);

  useEffect(() => {
    if (urlSubTab) {
      setActiveSubTab(normalizeSubTab(urlSubTab));
    } else if (initialSubTab) {
      setActiveSubTab(normalizeSubTab(initialSubTab));
    }
  }, [urlSubTab, initialSubTab]);

  useEffect(() => {
    if (activePrescription) {
      setCurrentRx(activePrescription);
      setActiveSubTab('dispensing');
    }
  }, [activePrescription]);

  const handleSwitchTab = (tabKey) => {
    setActiveSubTab(tabKey);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'prescription-dispensing');
      next.set('subtab', tabKey);
      return next;
    });
  };

  const handlePrescriptionSelect = (rx) => {
    setCurrentRx(rx);
    setActiveSubTab('dispensing');
    if (onSelectPrescription) {
      onSelectPrescription(rx);
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'prescription-dispensing');
      next.set('subtab', 'dispensing');
      return next;
    });
  };

  const handleManualRefresh = () => {
    setRefreshKey((k) => k + 1);
    fetchSummary();
  };

  const handleDispenseDone = () => {
    fetchSummary();
  };

  return (
    <div className="pharm-composite-container">
      {/* ── Compact Professional Page Header ── */}
      <div className="pharm-header" style={{ marginBottom: '1.25rem' }}>
        <div className="pharm-header-left">
          {/* Breadcrumbs */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              marginBottom: '0.35rem',
            }}
          >
            <span style={{ fontWeight: 600 }}>Pharmacy</span>
            <ChevronRight size={13} />
            <span style={{ color: '#0891b2', fontWeight: 700 }}>Prescription & Dispensing</span>
          </div>

          <h1 className="pharm-header-title">Prescription & Dispensing</h1>
          <p className="pharm-header-subtitle">
            Review prescriptions, verify medicine availability, and manage dispensing.
          </p>
        </div>

        <div className="pharm-header-actions">
          {activeSubTab !== 'dispensing' && (
            <button
              type="button"
              className="pharm-btn pharm-btn--primary"
              onClick={() => handleSwitchTab('dispensing')}
            >
              <CheckCircle2 size={16} />
              <span>Open Dispensing Workstation</span>
            </button>
          )}
        </div>
      </div>

      {/* ── 5 Database-Driven Summary Cards ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
          marginBottom: '1rem',
        }}
      >
        {/* Card 1: Pending */}
        <div
          className="pharm-card"
          style={{
            padding: '1rem',
            borderLeft: '4px solid #f59e0b',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          }}
          onClick={() => handleSwitchTab('prescriptions')}
          title="View Pending Prescriptions"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Pending Prescriptions
            </div>
            <Clock size={16} style={{ color: '#f59e0b' }} />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#f59e0b', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary.pendingCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
            Awaiting dispensing review
          </div>
        </div>

        {/* Card 2: Partially Dispensed */}
        <div
          className="pharm-card"
          style={{
            padding: '1rem',
            borderLeft: '4px solid #0891b2',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          }}
          onClick={() => handleSwitchTab('prescriptions')}
          title="View Partially Dispensed Orders"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Partially Dispensed
            </div>
            <Pill size={16} style={{ color: '#0891b2' }} />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0891b2', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary.partiallyDispensedCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
            Prescription balance remains
          </div>
        </div>

        {/* Card 3: Fully Dispensed */}
        <div
          className="pharm-card"
          style={{
            padding: '1rem',
            borderLeft: '4px solid #10b981',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          }}
          onClick={() => handleSwitchTab('history')}
          title="View Completed Dispensations"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Fully Dispensed
            </div>
            <CheckCircle2 size={16} style={{ color: '#10b981' }} />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#10b981', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary.fullyDispensedCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
            Fulfilled medication orders
          </div>
        </div>

        {/* Card 4: Requiring Attention */}
        <div
          className="pharm-card"
          style={{
            padding: '1rem',
            borderLeft: '4px solid #ef4444',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          }}
          onClick={() => handleSwitchTab('prescriptions')}
          title="View Orders Requiring Attention"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Requiring Attention
            </div>
            <AlertTriangle size={16} style={{ color: '#ef4444' }} />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#ef4444', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary.requiringAttentionCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
            Shortages or hold inquiries
          </div>
        </div>

        {/* Card 5: Today's Dispensing Transactions */}
        <div
          className="pharm-card"
          style={{
            padding: '1rem',
            borderLeft: '4px solid #6366f1',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          }}
          onClick={() => handleSwitchTab('history')}
          title="View Today's Transactions"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Today's Dispensations
            </div>
            <TrendingUp size={16} style={{ color: '#6366f1' }} />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#6366f1', marginTop: '0.25rem' }}>
            {summaryLoading ? '—' : summary.todayDispensationsCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
            Dispensary operations today
          </div>
        </div>
      </div>

      {/* ── Sub-Navigation Bar ── */}
      <div className="pharm-composite-nav-bar">
        <div className="pharm-composite-nav-left">
          <div className="pharm-composite-badge-icon">
            {activeSubTab === 'dispensing' ? (
              <CheckCircle2 size={20} />
            ) : activeSubTab === 'history' ? (
              <History size={20} />
            ) : (
              <Pill size={20} />
            )}
          </div>
          <div className="pharm-composite-title-wrap">
            <h2 className="pharm-composite-title">
              {activeSubTab === 'dispensing'
                ? 'Clinical Dispensing Workstation'
                : activeSubTab === 'history'
                ? 'Dispensing Transaction Audit Ledger'
                : 'Prescription Queue & Clinical Review'}
            </h2>
            <p className="pharm-composite-subtitle">
              {activeSubTab === 'dispensing'
                ? 'FEFO batch allocation, stock safety checks, partial fulfillment, and printable receipts'
                : activeSubTab === 'history'
                ? 'Audit trail of completed medication dispensations and billing invoices'
                : 'Review attending physicians\' active medication orders, clinical diagnoses, and verify stock'}
            </p>
          </div>
        </div>

        <div className="pharm-composite-switcher" role="tablist" aria-label="Prescription and Dispensing sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'prescriptions'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'prescriptions' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('prescriptions')}
          >
            <Pill size={15} />
            <span>Prescription Queue</span>
            {summary.pendingCount > 0 && (
              <span
                style={{
                  background: '#f59e0b',
                  color: '#ffffff',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '10px',
                }}
              >
                {summary.pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'dispensing'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'dispensing' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('dispensing')}
          >
            <CheckCircle2 size={15} />
            <span>Dispensing Workstation</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'history'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'history' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('history')}
          >
            <History size={15} />
            <span>Dispensing History</span>
          </button>
        </div>
      </div>

      {/* ── Active Module View ── */}
      {activeSubTab === 'dispensing' ? (
        <DispensingTab
          activePrescription={currentRx}
          onNavigateTab={onNavigateTab || handleSwitchTab}
          onDispenseCompleted={handleDispenseDone}
        />
      ) : activeSubTab === 'history' ? (
        <DispensationsHistoryTab />
      ) : (
        <PrescriptionsTab
          onNavigateTab={onNavigateTab || handleSwitchTab}
          onSelectPrescription={handlePrescriptionSelect}
          onDataRefreshed={setSummary}
        />
      )}
    </div>
  );
}
