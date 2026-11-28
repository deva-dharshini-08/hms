/**
 * Pharmacy — Inventory & Expiry Master Page
 * 
 * Unified Pharmacy Inventory System satisfying Company Requirements:
 * 1. Compact Professional Header:
 *    - Title: Inventory & Expiry
 *    - Description: Monitor pharmacy stock, batches, expiry dates, and inventory alerts.
 *    - Breadcrumbs: Pharmacy / Inventory & Expiry
 *    - Refresh action (pulls fresh DB aggregations from backend)
 *    - Receive Stock action (opens stock receiving workflow linked to POs)
 * 
 * 2. 6 Compact Summary Cards (Accurate DB Data):
 *    1. Total Medicines with Inventory
 *    2. Total Available Stock
 *    3. Low-Stock Medicines
 *    4. Out-of-Stock Medicines
 *    5. Near-Expiry Batches (< 30 days)
 *    6. Expired Batches (Quarantined)
 * 
 * 3. 5 Focused Operational Workspaces:
 *    - Stock Inventory (Warehouse inventory overview with expandable batch breakdown)
 *    - Batches & Expiry (Shelf-life tracking with days remaining countdowns & FEFO / return triggers)
 *    - Low-Stock Alerts (Urgency-ordered shortage board with stock differences)
 *    - Stock Movements (Audit ledger tracking Received, Issued, Adjusted, Returned)
 *    - Stock Adjustments (Audited manual variance logs & confirmation guards)
 * 
 * 4. Receive Stock Modal:
 *    - Select medicine from catalog, lot number, supplier, dates, quantity, unit cost, PO reference
 */

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Package,
  Clock,
  AlertTriangle,
  SlidersHorizontal,
  History,
  RefreshCw,
  Plus,
  CheckCircle2,
  X,
  ChevronRight,
} from 'lucide-react';

import InventoryTab from './InventoryTab';
import BatchesExpiryTab from './BatchesExpiryTab';
import LowStockAlertsTab from './LowStockAlertsTab';
import StockMovementsTab from './StockMovementsTab';
import StockAdjustmentsTab from './StockAdjustmentsTab';

import { pharmacyService } from '../../../services/pharmacy.service';
import './PharmacyCompositeTab.css';

export default function InventoryExpiryTab({ initialSubTab = 'stock', onNavigateTab }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSubTab = searchParams.get('subtab');

  const normalizeSubTab = (val) => {
    if (val === 'batches') return 'batches';
    if (val === 'low-stock') return 'low-stock';
    if (val === 'movements' || val === 'stock-movements') return 'movements';
    if (val === 'adjustments' || val === 'stock-adjustments') return 'adjustments';
    return 'stock';
  };

  const [activeSubTab, setActiveSubTab] = useState(normalizeSubTab(urlSubTab || initialSubTab));

  // Summary Metrics State
  const [summary, setSummary] = useState({
    totalMedicines: 0,
    totalMedicinesWithInventory: 0,
    totalAvailableStock: 0,
    lowStockMedicines: 0,
    outOfStockMedicines: 0,
    nearExpiryBatches: 0,
    expiredBatches: 0,
  });
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  // Receive Stock Modal State
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [catalogMedicines, setCatalogMedicines] = useState([]);
  const [suppliersList, setSuppliersList] = useState([]);
  const [purchaseOrdersList, setPurchaseOrdersList] = useState([]);

  // Receive Stock Form State
  const [receiveMedId, setReceiveMedId] = useState('');
  const [receiveBatchNum, setReceiveBatchNum] = useState('');
  const [receiveQty, setReceiveQty] = useState('');
  const [receiveExpDate, setReceiveExpDate] = useState('');
  const [receiveMfgDate, setReceiveMfgDate] = useState('');
  const [receiveSupplierName, setReceiveSupplierName] = useState('');
  const [receiveUnitCost, setReceiveUnitCost] = useState('');
  const [receivePoRef, setReceivePoRef] = useState('');
  const [receiveLocation, setReceiveLocation] = useState('Central Pharmacy Shelf A-1');
  const [receiveSubmitting, setReceiveSubmitting] = useState(false);
  const [receiveError, setReceiveError] = useState('');
  const [successToast, setSuccessToast] = useState('');

  // Quick Adjustment Modal State (opened from InventoryTab or other views)
  const [adjustMedData, setAdjustMedData] = useState(null);
  const [adjustBatchNumber, setAdjustBatchNumber] = useState('');
  const [adjustType, setAdjustType] = useState('Correction');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [adjustError, setAdjustError] = useState('');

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
      next.set('tab', 'inventory-expiry');
      next.set('subtab', tabKey);
      return next;
    });
  };

  // Fetch Summary Cards Data from Backend
  const fetchSummaryMetrics = useCallback(() => {
    setSummaryLoading(true);
    pharmacyService
      .getInventory({ limit: 1 })
      .then((res) => {
        const meta = res.meta?.summary || res.meta || {};
        setSummary({
          totalMedicines: meta.totalMedicines || 0,
          totalMedicinesWithInventory: meta.totalMedicinesWithInventory !== undefined ? meta.totalMedicinesWithInventory : (meta.totalMedicines || 0),
          totalAvailableStock: meta.totalAvailableStock !== undefined ? meta.totalAvailableStock : (meta.totalStockUnits || 0),
          lowStockMedicines: meta.lowStockMedicines !== undefined ? meta.lowStockMedicines : (meta.lowStock || 0),
          outOfStockMedicines: meta.outOfStockMedicines !== undefined ? meta.outOfStockMedicines : (meta.outOfStock || 0),
          nearExpiryBatches: meta.nearExpiryBatches !== undefined ? meta.nearExpiryBatches : (meta.expiringSoon || 0),
          expiredBatches: meta.expiredBatches !== undefined ? meta.expiredBatches : 0,
        });
      })
      .catch((err) => {
        console.error('Failed to load inventory summary metrics:', err);
      })
      .finally(() => {
        setSummaryLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchSummaryMetrics();
  }, [fetchSummaryMetrics, refreshKey]);

  // Load catalog medicines and suppliers for receiving modal
  const loadProcurementPrerequisites = () => {
    Promise.all([
      pharmacyService.getMedicines(),
      pharmacyService.getSuppliers(),
      pharmacyService.getPurchaseOrders({ status: 'Ordered' }),
    ])
      .then(([medsRes, supRes, poRes]) => {
        const meds = medsRes.data?.medicines || medsRes.data || [];
        setCatalogMedicines(Array.isArray(meds) ? meds : []);
        if (meds.length > 0 && !receiveMedId) {
          setReceiveMedId(meds[0].id);
        }

        const sups = supRes.data || [];
        setSuppliersList(Array.isArray(sups) ? sups : []);
        if (sups.length > 0 && !receiveSupplierName) {
          setReceiveSupplierName(sups[0].companyName);
        }

        const pos = poRes.data || [];
        setPurchaseOrdersList(Array.isArray(pos) ? pos : []);
      })
      .catch((err) => {
        console.error('Failed to load procurement dependencies:', err);
      });
  };

  const handleOpenReceiveStockModal = (presetMedId = '') => {
    loadProcurementPrerequisites();
    if (presetMedId) setReceiveMedId(presetMedId);
    setReceiveBatchNum('');
    setReceiveQty('');
    setReceiveExpDate('');
    setReceiveMfgDate(new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().split('T')[0]);
    setReceiveUnitCost('');
    setReceivePoRef('');
    setReceiveLocation('Central Pharmacy Shelf A-1');
    setReceiveError('');
    setShowReceiveModal(true);
  };

  const handleReceiveStockSubmit = (e) => {
    e.preventDefault();
    setReceiveSubmitting(true);
    setReceiveError('');

    const qty = parseInt(receiveQty, 10);
    if (!qty || qty <= 0) {
      setReceiveError('Please enter a valid received quantity greater than 0.');
      setReceiveSubmitting(false);
      return;
    }

    if (!receiveExpDate) {
      setReceiveError('Expiry date is mandatory.');
      setReceiveSubmitting(false);
      return;
    }

    const expDate = new Date(receiveExpDate);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    if (expDate <= now) {
      setReceiveError('Cannot receive expired stock. Expiry date must be in the future.');
      setReceiveSubmitting(false);
      return;
    }

    const payload = {
      medicineId: receiveMedId,
      supplierName: receiveSupplierName,
      batchNumber: receiveBatchNum.trim(),
      receivedQuantity: qty,
      mfgDate: receiveMfgDate || undefined,
      expiryDate: receiveExpDate,
      unitCost: receiveUnitCost ? parseFloat(receiveUnitCost) : undefined,
      receivedDate: new Date().toISOString().split('T')[0],
      poNumber: receivePoRef || undefined,
      location: receiveLocation,
    };

    pharmacyService
      .receiveStock(payload)
      .then((res) => {
        setShowReceiveModal(false);
        setSuccessToast(`Stock received successfully: ${res.data?.medicine?.name} (+${qty} units, Batch ${receiveBatchNum.toUpperCase()})`);
        setTimeout(() => setSuccessToast(''), 6000);
        setRefreshKey((k) => k + 1);
      })
      .catch((err) => {
        setReceiveError(err.response?.data?.message || err.message || 'Failed to receive stock.');
      })
      .finally(() => {
        setReceiveSubmitting(false);
      });
  };

  const handleOpenAdjustStockModal = (med, batchNum = '') => {
    setAdjustMedData(med);
    setAdjustBatchNumber(batchNum);
    setAdjustType('Correction');
    setAdjustQty('');
    setAdjustReason('');
    setAdjustError('');
  };

  const handleAdjustStockSubmit = (e) => {
    e.preventDefault();
    setAdjustSubmitting(true);
    setAdjustError('');

    const qty = parseInt(adjustQty, 10);
    if (!qty || qty <= 0) {
      setAdjustError('Please enter a valid quantity.');
      setAdjustSubmitting(false);
      return;
    }

    if (!adjustReason || adjustReason.trim().length < 4) {
      setAdjustError('A detailed reason (at least 4 characters) is required for audit logs.');
      setAdjustSubmitting(false);
      return;
    }

    const isPositive = ['Stock In', 'Found', 'Correction Positive'].includes(adjustType);
    const payload = {
      medicineId: adjustMedData.id,
      batchNumber: adjustBatchNumber || undefined,
      adjustmentType: adjustType,
      quantity: isPositive ? qty : -qty,
      reason: adjustReason.trim(),
    };

    pharmacyService
      .adjustStock(payload)
      .then((res) => {
        setAdjustMedData(null);
        setSuccessToast(`Stock adjusted successfully: ${res.data?.medicineName} (${res.data?.quantity})`);
        setTimeout(() => setSuccessToast(''), 6000);
        setRefreshKey((k) => k + 1);
      })
      .catch((err) => {
        setAdjustError(err.response?.data?.message || err.message || 'Stock adjustment failed.');
      })
      .finally(() => {
        setAdjustSubmitting(false);
      });
  };

  return (
    <div className="pharm-composite-container" style={{ width: '100%', boxSizing: 'border-box' }}>
      {/* ── 1. Page Header (Section 3) ── */}
      <div className="med-catalog-header" style={{ width: '100%', boxSizing: 'border-box' }}>
        <div className="med-catalog-header__left">
          {/* Breadcrumbs */}
          <div className="med-catalog-header__breadcrumbs">
            <span>Pharmacy</span>
            <ChevronRight size={12} />
            <span className="active">Inventory & Expiry</span>
          </div>

          {/* Title & Description */}
          <h1 className="med-catalog-header__title">Inventory & Expiry</h1>
          <p className="med-catalog-header__desc">
            Monitor pharmacy stock, batches, expiry dates, and inventory alerts.
          </p>
        </div>

        {/* Header Actions */}
        <div className="med-catalog-header__actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--primary"
            onClick={() => handleOpenReceiveStockModal()}
            title="Receive and verify incoming pharmaceutical stock"
          >
            <Plus size={15} />
            <span>Receive Stock</span>
          </button>
        </div>
      </div>

      {/* ── Success Toast Alert ── */}
      {successToast && (
        <div
          style={{
            padding: '0.85rem 1.25rem',
            background: '#dcfce7',
            border: '1px solid #86efac',
            borderRadius: '10px',
            color: '#15803d',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
          }}
        >
          <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
          <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{successToast}</span>
        </div>
      )}

      {/* ── 2. Inventory Summary Cards (Section 4) ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '1rem',
          width: '100%',
        }}
      >
        {/* Card 1: Total Medicines with Inventory */}
        <div
          className="pharm-kpi-card"
          onClick={() => handleSwitchTab('stock')}
          style={{ cursor: 'pointer', transition: 'all 0.15s ease' }}
          title="Click to view Stock Inventory"
        >
          <div className="pharm-kpi-label">Medicines with Stock</div>
          <div className="pharm-kpi-value" style={{ color: '#0f172a' }}>
            {summaryLoading ? '—' : summary.totalMedicinesWithInventory}
          </div>
          <div className="pharm-kpi-sub">
            of {summary.totalMedicines} formulary drugs
          </div>
        </div>

        {/* Card 2: Total Available Stock */}
        <div
          className="pharm-kpi-card"
          onClick={() => handleSwitchTab('stock')}
          style={{ cursor: 'pointer', borderLeft: '4px solid #0891b2' }}
          title="Click to view Stock Inventory"
        >
          <div className="pharm-kpi-label">Total Available Stock</div>
          <div className="pharm-kpi-value" style={{ color: '#0891b2' }}>
            {summaryLoading ? '—' : summary.totalAvailableStock}
          </div>
          <div className="pharm-kpi-sub">Usable units across valid lots</div>
        </div>

        {/* Card 3: Low-Stock Medicines */}
        <div
          className="pharm-kpi-card"
          onClick={() => handleSwitchTab('low-stock')}
          style={{ cursor: 'pointer', borderLeft: '4px solid #f59e0b' }}
          title="Click to view Low-Stock Alerts"
        >
          <div className="pharm-kpi-label">Low-Stock Medicines</div>
          <div className="pharm-kpi-value" style={{ color: '#d97706' }}>
            {summaryLoading ? '—' : summary.lowStockMedicines}
          </div>
          <div className="pharm-kpi-sub">Below safety reorder level</div>
        </div>

        {/* Card 4: Out-of-Stock Medicines */}
        <div
          className="pharm-kpi-card"
          onClick={() => handleSwitchTab('low-stock')}
          style={{ cursor: 'pointer', borderLeft: '4px solid #ef4444' }}
          title="Click to view Out-of-Stock items"
        >
          <div className="pharm-kpi-label">Out-of-Stock Medicines</div>
          <div className="pharm-kpi-value" style={{ color: '#dc2626' }}>
            {summaryLoading ? '—' : summary.outOfStockMedicines}
          </div>
          <div className="pharm-kpi-sub">Critical warehouse stockouts</div>
        </div>

        {/* Card 5: Near-Expiry Batches */}
        <div
          className="pharm-kpi-card"
          onClick={() => handleSwitchTab('batches')}
          style={{ cursor: 'pointer', borderLeft: '4px solid #eab308' }}
          title="Click to view Near-Expiry Batches"
        >
          <div className="pharm-kpi-label">Near-Expiry Batches</div>
          <div className="pharm-kpi-value" style={{ color: '#ca8a04' }}>
            {summaryLoading ? '—' : summary.nearExpiryBatches}
          </div>
          <div className="pharm-kpi-sub">Expiring within 30 days</div>
        </div>

        {/* Card 6: Expired Batches */}
        <div
          className="pharm-kpi-card"
          onClick={() => handleSwitchTab('batches')}
          style={{ cursor: 'pointer', borderLeft: '4px solid #b91c1c' }}
          title="Click to view Expired Quarantined Batches"
        >
          <div className="pharm-kpi-label">Expired Batches</div>
          <div className="pharm-kpi-value" style={{ color: '#b91c1c' }}>
            {summaryLoading ? '—' : summary.expiredBatches}
          </div>
          <div className="pharm-kpi-sub">Quarantined (zero usable)</div>
        </div>
      </div>

      {/* ── 3. Sub-Navigation Switcher ── */}
      <div className="pharm-composite-nav-bar" style={{ width: '100%', boxSizing: 'border-box' }}>
        <div className="pharm-composite-nav-left">
          <div className="pharm-composite-badge-icon">
            {activeSubTab === 'batches' && <Clock size={20} />}
            {activeSubTab === 'low-stock' && <AlertTriangle size={20} />}
            {activeSubTab === 'movements' && <History size={20} />}
            {activeSubTab === 'adjustments' && <SlidersHorizontal size={20} />}
            {activeSubTab === 'stock' && <Package size={20} />}
          </div>
          <div className="pharm-composite-title-wrap">
            <h2 className="pharm-composite-title">
              {activeSubTab === 'batches' && 'Batches & Expiry Management'}
              {activeSubTab === 'low-stock' && 'Low-Stock & Shortage Early Warning'}
              {activeSubTab === 'movements' && 'Stock Movement History & Audit Ledger'}
              {activeSubTab === 'adjustments' && 'Stock Adjustments & Variance Audit'}
              {activeSubTab === 'stock' && 'Central Stock & Warehouse Inventory'}
            </h2>
            <p className="pharm-composite-subtitle">
              {activeSubTab === 'batches' && 'Track shelf-life countdowns, quarantine expired lots, and audit supplier lots'}
              {activeSubTab === 'low-stock' && 'Monitor medications at or below reorder buffer levels with one-click procurement'}
              {activeSubTab === 'movements' && 'Audited transaction records for all received, issued, adjusted, and returned stock'}
              {activeSubTab === 'adjustments' && 'Audited physical inventory count corrections and damage write-offs'}
              {activeSubTab === 'stock' && 'Real-time overview of usable stock, active batches, and catalog inventory status'}
            </p>
          </div>
        </div>

        <div className="pharm-composite-switcher" role="tablist" aria-label="Inventory sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'stock'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'stock' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('stock')}
          >
            <Package size={14} />
            <span>Stock Inventory</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'batches'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'batches' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('batches')}
          >
            <Clock size={14} />
            <span>Batches & Expiry</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'low-stock'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'low-stock' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('low-stock')}
          >
            <AlertTriangle size={14} />
            <span>Low-Stock Alerts</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'movements'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'movements' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('movements')}
          >
            <History size={14} />
            <span>Movement History</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'adjustments'}
            className={`pharm-composite-switch-btn ${
              activeSubTab === 'adjustments' ? 'pharm-composite-switch-btn--active' : ''
            }`}
            onClick={() => handleSwitchTab('adjustments')}
          >
            <SlidersHorizontal size={14} />
            <span>Stock Adjustments</span>
          </button>
        </div>
      </div>

      {/* ── 4. Active Sub-View ── */}
      <div key={refreshKey} style={{ width: '100%' }}>
        {(() => {
          switch (activeSubTab) {
            case 'batches':
              return (
                <BatchesExpiryTab
                  onNavigateTab={onNavigateTab}
                  onOpenAdjustStock={handleOpenAdjustStockModal}
                />
              );
            case 'low-stock':
              return (
                <LowStockAlertsTab
                  onNavigateTab={onNavigateTab}
                  onOpenReceiveStock={handleOpenReceiveStockModal}
                />
              );
            case 'movements':
              return <StockMovementsTab onNavigateTab={onNavigateTab} />;
            case 'adjustments':
              return <StockAdjustmentsTab onNavigateTab={onNavigateTab} />;
            default:
              return (
                <InventoryTab
                  onNavigateTab={onNavigateTab}
                  onOpenReceiveStock={handleOpenReceiveStockModal}
                  onOpenAdjustStock={handleOpenAdjustStockModal}
                />
              );
          }
        })()}
      </div>

      {/* ── 5. Receive Stock Modal (Section 7) ── */}
      {showReceiveModal && (
        <div className="pharm-modal-overlay">
          <div
            className="pharm-modal-card"
            style={{ maxWidth: '640px', width: '95%' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="receive-stock-modal-title"
          >
            <div className="pharm-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'rgba(8, 145, 178, 0.1)',
                    color: '#0891b2',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Plus size={18} />
                </div>
                <div>
                  <h3 id="receive-stock-modal-title" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
                    Receive Stock / Inward Batch
                  </h3>
                  <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    Record verified shipment delivery, register manufacturing batch, and update inventory.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="pharm-modal-close"
                onClick={() => setShowReceiveModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleReceiveStockSubmit}>
              <div className="pharm-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {receiveError && (
                  <div
                    style={{
                      padding: '0.75rem',
                      background: '#fee2e2',
                      border: '1px solid #fca5a5',
                      color: '#b91c1c',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <AlertTriangle size={16} />
                    <span>{receiveError}</span>
                  </div>
                )}

                {/* Medicine Selection */}
                <div className="pharm-form-group">
                  <label className="pharm-form-label">Formulary Medicine *</label>
                  <select
                    className="pharm-form-input"
                    value={receiveMedId}
                    onChange={(e) => setReceiveMedId(e.target.value)}
                    required
                  >
                    {catalogMedicines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.strength}) &bull; Current Stock: {m.totalStock || 0} {m.unit}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Supplier & PO Reference */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Supplier / Distributor *</label>
                    <select
                      className="pharm-form-input"
                      value={receiveSupplierName}
                      onChange={(e) => setReceiveSupplierName(e.target.value)}
                      required
                    >
                      {suppliersList.map((s) => (
                        <option key={s.id} value={s.companyName}>
                          {s.companyName}
                        </option>
                      ))}
                      <option value="Direct Central Receiving">Direct Central Receiving</option>
                    </select>
                  </div>

                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Purchase Order (Optional)</label>
                    <select
                      className="pharm-form-input"
                      value={receivePoRef}
                      onChange={(e) => setReceivePoRef(e.target.value)}
                    >
                      <option value="">No PO (Direct Receiving)</option>
                      {purchaseOrdersList.map((po) => (
                        <option key={po.id} value={po.poNumber || po.id}>
                          {po.poNumber || po.id} &bull; {po.supplierName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Batch Number & Received Qty */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Batch Lot Number *</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      placeholder="e.g. AUG-9825"
                      value={receiveBatchNum}
                      onChange={(e) => setReceiveBatchNum(e.target.value)}
                      required
                    />
                  </div>

                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Received Quantity Units *</label>
                    <input
                      type="number"
                      min="1"
                      className="pharm-form-input"
                      placeholder="e.g. 100"
                      value={receiveQty}
                      onChange={(e) => setReceiveQty(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Dates: Mfg Date & Expiry Date */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Manufacturing Date</label>
                    <input
                      type="date"
                      className="pharm-form-input"
                      value={receiveMfgDate}
                      onChange={(e) => setReceiveMfgDate(e.target.value)}
                    />
                  </div>

                  <div className="pharm-form-group">
                    <label className="pharm-form-label">
                      Expiry Date * <span style={{ color: '#dc2626' }}>(Future Date)</span>
                    </label>
                    <input
                      type="date"
                      className="pharm-form-input"
                      min={new Date().toISOString().split('T')[0]}
                      value={receiveExpDate}
                      onChange={(e) => setReceiveExpDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Unit Cost & Storage Location */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Unit Cost (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="pharm-form-input"
                      placeholder="e.g. 12.50"
                      value={receiveUnitCost}
                      onChange={(e) => setReceiveUnitCost(e.target.value)}
                    />
                  </div>

                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Warehouse Storage Location</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      placeholder="e.g. Shelf A-2, Bin 4"
                      value={receiveLocation}
                      onChange={(e) => setReceiveLocation(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="pharm-modal-footer">
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setShowReceiveModal(false)}
                  disabled={receiveSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--primary"
                  disabled={receiveSubmitting}
                >
                  {receiveSubmitting ? 'Verifying & Saving...' : 'Confirm Stock Inward'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 6. Global Quick Adjust Modal ── */}
      {adjustMedData && (
        <div className="pharm-modal-overlay">
          <div
            className="pharm-modal-card"
            style={{ maxWidth: '520px', width: '95%' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-adjust-title"
          >
            <div className="pharm-modal-header">
              <h3 id="global-adjust-title" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
                Stock Adjustment: {adjustMedData.name}
              </h3>
              <button
                type="button"
                className="pharm-modal-close"
                onClick={() => setAdjustMedData(null)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdjustStockSubmit}>
              <div className="pharm-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {adjustError && (
                  <div
                    style={{
                      padding: '0.75rem',
                      background: '#fee2e2',
                      color: '#b91c1c',
                      borderRadius: '6px',
                      fontSize: '0.825rem',
                    }}
                  >
                    {adjustError}
                  </div>
                )}

                <div className="pharm-form-group">
                  <label className="pharm-form-label">Adjustment Type *</label>
                  <select
                    className="pharm-form-input"
                    value={adjustType}
                    onChange={(e) => setAdjustType(e.target.value)}
                    required
                  >
                    <option value="Correction">Physical Count Discrepancy Correction (-)</option>
                    <option value="Stock In">Stock In / Surplus Found (+)</option>
                    <option value="Damaged">Damaged / Broken Packaging (-)</option>
                    <option value="Expired">Expired Stock Discard (-)</option>
                  </select>
                </div>

                {adjustBatchNumber && (
                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Batch Lot</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      value={adjustBatchNumber}
                      readOnly
                      style={{ background: 'var(--bg-hover)' }}
                    />
                  </div>
                )}

                <div className="pharm-form-group">
                  <label className="pharm-form-label">Quantity Units *</label>
                  <input
                    type="number"
                    min="1"
                    className="pharm-form-input"
                    placeholder="Enter units (e.g. 5)"
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    required
                  />
                </div>

                <div className="pharm-form-group">
                  <label className="pharm-form-label">Operational Audit Reason *</label>
                  <textarea
                    rows={2}
                    className="pharm-form-input"
                    placeholder="Mandatory clinical discrepancy explanation (min 4 chars)..."
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="pharm-modal-footer">
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setAdjustMedData(null)}
                  disabled={adjustSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--primary"
                  disabled={adjustSubmitting}
                >
                  {adjustSubmitting ? 'Recording...' : 'Commit Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
