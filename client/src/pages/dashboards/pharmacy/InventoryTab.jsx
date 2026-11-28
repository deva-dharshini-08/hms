/**
 * Central Inventory & Stock Management Tab
 * 
 * Pharmacist warehouse inventory oversight:
 * - Table with exact columns: Medicine Name, Generic Name / Brand, Strength & Dosage Form,
 *   Total Usable Stock, Unit, Reorder Level, Stock Status, Number of Active Batches, Last Updated, Actions
 * - Correct batch-level stock aggregation (excludes expired and quarantined lots)
 * - Expandable inline batch manager showing lot #, supplier, mfg/exp dates, days remaining, cost, location
 * - Backend search, status filters, category filter, sorting, and pagination
 * - Fast Stock Adjustment modal & Receive Stock trigger
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  Plus,
  AlertTriangle,
  X,
  Layers,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function InventoryTab({ onNavigateTab, onOpenReceiveStock, onOpenAdjustStock }) {
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);

  // Expandable row state for batches
  const [expandedMeds, setExpandedMeds] = useState({});

  // Batch Details Modal State
  const [selectedMedBatches, setSelectedMedBatches] = useState(null);

  // Quick Adjustment Modal State
  const [adjustModalMed, setAdjustModalMed] = useState(null);
  const [adjustType, setAdjustType] = useState('Stock In');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustBatchNum, setAdjustBatchNum] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState('');

  const fetchInventory = useCallback(() => {
    setLoading(true);
    setError('');

    const params = {
      search: activeSearch,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      category: categoryFilter !== 'all' ? categoryFilter : undefined,
      sortBy,
      sortOrder,
      page: currentPage,
      limit: pageSize,
    };

    pharmacyService
      .getInventory(params)
      .then((res) => {
        const list = res.data || [];
        setInventory(Array.isArray(list) ? list : []);
        setTotalCount(res.meta?.total || (Array.isArray(list) ? list.length : 0));
      })
      .catch((err) => {
        console.error('Failed to load inventory:', err);
        setError('Failed to fetch pharmacy inventory records.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [activeSearch, statusFilter, categoryFilter, sortBy, sortOrder, currentPage, pageSize]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    setActiveSearch(search);
  };

  const handleClearFilters = () => {
    setSearch('');
    setActiveSearch('');
    setStatusFilter('all');
    setCategoryFilter('all');
    setSortBy('name');
    setSortOrder('asc');
    setCurrentPage(1);
  };

  const toggleExpand = (medId) => {
    setExpandedMeds((prev) => ({
      ...prev,
      [medId]: !prev[medId],
    }));
  };

  const handleOpenAdjust = (med, batchNum = '') => {
    if (onOpenAdjustStock) {
      onOpenAdjustStock(med, batchNum);
      return;
    }
    setAdjustModalMed(med);
    setAdjustBatchNum(batchNum || (med.batches && med.batches[0]?.batchNumber) || '');
    setAdjustType('Stock In');
    setAdjustQty('');
    setAdjustReason('');
    setAdjustError('');
  };

  const handleAdjustSubmit = (e) => {
    e.preventDefault();
    setAdjusting(true);
    setAdjustError('');

    const payload = {
      medicineId: adjustModalMed.id,
      batchNumber: adjustBatchNum || undefined,
      adjustmentType: adjustType,
      quantity: parseInt(adjustQty, 10),
      reason: adjustReason,
    };

    pharmacyService
      .adjustStock(payload)
      .then(() => {
        setAdjustModalMed(null);
        fetchInventory();
      })
      .catch((err) => {
        setAdjustError(err.response?.data?.message || err.message || 'Stock adjustment failed.');
      })
      .finally(() => {
        setAdjusting(false);
      });
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  // Extract unique categories from current items or standard list
  const categories = [
    'all',
    'Antibiotics',
    'Cardiovascular',
    'Analgesics & Antipyretics',
    'Endocrinology / Diabetes',
    'Gastroenterology',
    'Respiratory / Pulmonology',
  ];

  return (
    <div className="pharm-container" style={{ width: '100%' }}>
      {/* ── Sub-header / Quick Actions ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">CENTRAL WAREHOUSE & STOCK</div>
          <h2 className="pharm-header-title" style={{ fontSize: '1.25rem' }}>
            Warehouse Inventory Overview
          </h2>
          <p className="pharm-header-subtitle">
            Stock aggregated directly from active manufacturing batches, excluding expired and quarantined medications.
          </p>
        </div>
        <div className="pharm-header-actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--primary"
            onClick={() => {
              if (onOpenReceiveStock) {
                onOpenReceiveStock();
              } else {
                onNavigateTab('purchase-orders');
              }
            }}
          >
            <Plus size={15} />
            <span>Receive Stock</span>
          </button>
        </div>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div
          style={{
            padding: '0.85rem 1rem',
            background: '#fee2e2',
            borderRadius: '8px',
            color: '#b91c1c',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ── Search & Multi-Filters Toolbar ── */}
      <div className="pharm-filter-bar" style={{ marginBottom: '1.25rem' }}>
        <form
          onSubmit={handleSearchSubmit}
          style={{ display: 'flex', flex: 1, gap: '0.75rem', flexWrap: 'wrap' }}
        >
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-secondary)',
              }}
            />
            <input
              type="text"
              className="pharm-form-input"
              placeholder="Search by drug name, generic, brand, code, or batch lot..."
              style={{ paddingLeft: '38px' }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="pharm-btn pharm-btn--primary">
            Search
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Status Filter */}
          <select
            className="pharm-form-input"
            style={{ width: 'auto', minWidth: '130px', fontSize: '0.825rem', padding: '0.45rem 0.75rem' }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="In Stock">In Stock</option>
            <option value="Low Stock">Low Stock</option>
            <option value="Out of Stock">Out of Stock</option>
          </select>

          {/* Category Filter */}
          <select
            className="pharm-form-input"
            style={{ width: 'auto', minWidth: '150px', fontSize: '0.825rem', padding: '0.45rem 0.75rem' }}
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">All Categories</option>
            {categories.filter((c) => c !== 'all').map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {/* Clear Filters */}
          {(activeSearch || statusFilter !== 'all' || categoryFilter !== 'all') && (
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={handleClearFilters}
              title="Clear all active filters"
            >
              <X size={14} />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Main Inventory Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th style={{ width: '36px' }}></th>
                  <th>Medicine Name</th>
                  <th>Generic / Brand</th>
                  <th>Strength & Form</th>
                  <th style={{ textAlign: 'right' }}>Usable Stock</th>
                  <th>Unit</th>
                  <th style={{ textAlign: 'right' }}>Reorder Level</th>
                  <th>Stock Status</th>
                  <th style={{ textAlign: 'center' }}>Active Batches</th>
                  <th>Last Updated</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={11}
                      style={{
                        textAlign: 'center',
                        padding: '3rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <RefreshCw
                        size={28}
                        className="rec-spin"
                        style={{ margin: '0 auto 0.75rem', color: '#0891b2' }}
                      />
                      <p style={{ margin: 0, fontWeight: 600 }}>Loading inventory records...</p>
                    </td>
                  </tr>
                ) : inventory.length === 0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      style={{
                        textAlign: 'center',
                        padding: '3rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Layers
                        size={40}
                        style={{ color: 'var(--border-color)', margin: '0 auto 0.75rem' }}
                      />
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: '1.05rem',
                          color: 'var(--text-primary)',
                        }}
                      >
                        No inventory records match your criteria
                      </div>
                      <p style={{ margin: '0.25rem 0 1rem', fontSize: '0.825rem' }}>
                        Try clearing search terms or status filters.
                      </p>
                      <button
                        type="button"
                        className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                        onClick={handleClearFilters}
                      >
                        Reset All Filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  inventory.map((m) => {
                    const isExpanded = !!expandedMeds[m.id];
                    const batches = m.batches || [];
                    const isOutOfStock = m.usableStock === 0;
                    const isLowStock = m.usableStock > 0 && m.usableStock <= m.reorderLevel;

                    return (
                      <>
                        <tr
                          key={m.id}
                          style={{
                            backgroundColor: isExpanded
                              ? 'var(--bg-hover, rgba(8, 145, 178, 0.02))'
                              : 'transparent',
                          }}
                        >
                          {/* Expand chevron */}
                          <td style={{ padding: '0.5rem 0.25rem 0.5rem 0.75rem' }}>
                            <button
                              type="button"
                              onClick={() => toggleExpand(m.id)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                cursor: 'pointer',
                                color: 'var(--text-secondary)',
                                padding: '4px',
                                display: 'flex',
                                alignItems: 'center',
                                borderRadius: '4px',
                              }}
                              title={isExpanded ? 'Collapse batches' : 'Expand batches'}
                            >
                              {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </button>
                          </td>

                          {/* Medicine Name */}
                          <td>
                            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                              {m.name}
                            </div>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              {m.id} &bull; {m.category}
                            </span>
                          </td>

                          {/* Generic / Brand */}
                          <td>
                            <div style={{ color: 'var(--text-primary)', fontSize: '0.825rem' }}>
                              {m.genericName}
                            </div>
                            {m.brand && m.brand !== m.name && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                Brand: <strong>{m.brand}</strong>
                              </div>
                            )}
                          </td>

                          {/* Strength & Dosage Form */}
                          <td>
                            <span
                              style={{
                                display: 'inline-block',
                                background: 'var(--bg-hover)',
                                border: '1px solid var(--border-color)',
                                borderRadius: '4px',
                                padding: '0.15rem 0.4rem',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                color: 'var(--text-primary)',
                              }}
                            >
                              {m.strength}
                            </span>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                              {m.dosageForm}
                            </div>
                          </td>

                          {/* Total Usable Stock */}
                          <td style={{ textAlign: 'right' }}>
                            <strong
                              style={{
                                fontSize: '1.05rem',
                                color: isOutOfStock
                                  ? '#dc2626'
                                  : isLowStock
                                  ? '#d97706'
                                  : '#059669',
                              }}
                            >
                              {m.usableStock}
                            </strong>
                          </td>

                          {/* Unit */}
                          <td style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                            {m.unit}
                          </td>

                          {/* Reorder Level */}
                          <td style={{ textAlign: 'right', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                            {m.reorderLevel}
                          </td>

                          {/* Stock Status */}
                          <td>
                            <span
                              className={`pharm-badge ${
                                isOutOfStock
                                  ? 'pharm-badge--danger'
                                  : isLowStock
                                  ? 'pharm-badge--warning'
                                  : 'pharm-badge--success'
                              }`}
                            >
                              {m.stockStatus || m.status}
                            </span>
                          </td>

                          {/* Number of Active Batches */}
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              onClick={() => toggleExpand(m.id)}
                              style={{
                                border: '1px solid var(--border-color)',
                                background: isExpanded ? 'rgba(8, 145, 178, 0.1)' : 'var(--bg-surface)',
                                color: isExpanded ? '#0891b2' : 'var(--text-primary)',
                                borderRadius: '6px',
                                padding: '0.2rem 0.6rem',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                              title="Click to toggle batch lot details"
                            >
                              {m.activeBatchesCount || 0} active
                              {batches.length > (m.activeBatchesCount || 0) && (
                                <span style={{ color: '#dc2626', marginLeft: '3px' }}>
                                  ({batches.length - (m.activeBatchesCount || 0)} exp)
                                </span>
                              )}
                            </button>
                          </td>

                          {/* Last Updated */}
                          <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {m.lastUpdated || 'Recently'}
                          </td>

                          {/* Actions */}
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                              onClick={() => setSelectedMedBatches(m)}
                              style={{ marginRight: '0.35rem' }}
                              title="Inspect complete batch lots"
                            >
                              <span>Batches</span>
                            </button>
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                              onClick={() => handleOpenAdjust(m)}
                              title="Audited stock variance adjustment"
                            >
                              <SlidersHorizontal size={13} />
                              <span>Adjust</span>
                            </button>
                          </td>
                        </tr>

                        {/* ── Expandable Section for Batch-Level Detail ── */}
                        {isExpanded && (
                          <tr key={`${m.id}-expanded`}>
                            <td colSpan={11} style={{ padding: '0.75rem 1.5rem', background: 'var(--bg-surface, #f8fafc)' }}>
                              <div
                                style={{
                                  border: '1px solid var(--border-color)',
                                  borderRadius: '8px',
                                  background: 'var(--bg-card, #ffffff)',
                                  overflow: 'hidden',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    padding: '0.65rem 1rem',
                                    background: 'var(--bg-hover, rgba(0,0,0,0.02))',
                                    borderBottom: '1px solid var(--border-color)',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                                      Active Batches for {m.name} ({m.strength})
                                    </span>
                                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                      &bull; {batches.length} total lots tracked
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    className="pharm-btn pharm-btn--primary pharm-btn--sm"
                                    onClick={() => {
                                      if (onOpenReceiveStock) {
                                        onOpenReceiveStock(m.id);
                                      } else {
                                        onNavigateTab('purchase-orders');
                                      }
                                    }}
                                  >
                                    <Plus size={13} />
                                    <span>Receive New Batch</span>
                                  </button>
                                </div>

                                {batches.length === 0 ? (
                                  <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                                    No batch records recorded for this formulary medication.
                                  </div>
                                ) : (
                                  <table className="pharm-table" style={{ margin: 0 }}>
                                    <thead style={{ background: 'var(--bg-surface)' }}>
                                      <tr>
                                        <th>Batch Lot #</th>
                                        <th>Supplier / Distributor</th>
                                        <th>Mfg Date</th>
                                        <th>Expiry Date</th>
                                        <th>Countdown</th>
                                        <th style={{ textAlign: 'right' }}>Total Lot Qty</th>
                                        <th style={{ textAlign: 'right' }}>Available Qty</th>
                                        <th style={{ textAlign: 'right' }}>Unit Cost</th>
                                        <th>Storage Location</th>
                                        <th>Status</th>
                                        <th style={{ textAlign: 'right' }}>Actions</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {batches.map((b) => {
                                        const isExpired = b.status === 'Expired';
                                        const isExpiringSoon = b.status === 'Expiring Soon';

                                        return (
                                          <tr
                                            key={b.id || b.batchNumber}
                                            style={{
                                              backgroundColor: isExpired
                                                ? 'rgba(239, 68, 68, 0.04)'
                                                : isExpiringSoon
                                                ? 'rgba(245, 158, 11, 0.04)'
                                                : 'transparent',
                                            }}
                                          >
                                            <td>
                                              <span
                                                style={{
                                                  fontFamily: 'monospace',
                                                  fontWeight: 700,
                                                  color: '#0891b2',
                                                }}
                                              >
                                                {b.batchNumber}
                                              </span>
                                            </td>
                                            <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                              {b.supplierName || '—'}
                                            </td>
                                            <td style={{ fontSize: '0.8rem' }}>{b.mfgDate || '—'}</td>
                                            <td style={{ fontSize: '0.8rem' }}>
                                              <strong style={{ color: isExpired ? '#dc2626' : isExpiringSoon ? '#d97706' : 'var(--text-primary)' }}>
                                                {b.expiryDate}
                                              </strong>
                                            </td>
                                            <td style={{ fontSize: '0.78rem' }}>
                                              {isExpired ? (
                                                <span style={{ color: '#dc2626', fontWeight: 700 }}>
                                                  {Math.abs(b.daysRemaining)} days ago
                                                </span>
                                              ) : (
                                                <span style={{ color: isExpiringSoon ? '#d97706' : 'var(--text-secondary)', fontWeight: 600 }}>
                                                  {b.daysRemaining} days left
                                                </span>
                                              )}
                                            </td>
                                            <td style={{ textAlign: 'right', fontSize: '0.85rem' }}>
                                              {b.quantity}
                                            </td>
                                            <td style={{ textAlign: 'right', fontSize: '0.9rem' }}>
                                              <strong style={{ color: isExpired ? 'var(--text-muted)' : '#059669' }}>
                                                {isExpired ? 0 : b.availableQuantity}
                                              </strong>
                                            </td>
                                            <td style={{ textAlign: 'right', fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                                              ₹{Number(b.unitCost || 0).toFixed(2)}
                                            </td>
                                            <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                              {b.location || 'Central Pharmacy Shelf A-1'}
                                            </td>
                                            <td>
                                              <span
                                                className={`pharm-badge ${
                                                  isExpired
                                                    ? 'pharm-badge--danger'
                                                    : isExpiringSoon
                                                    ? 'pharm-badge--warning'
                                                    : 'pharm-badge--success'
                                                }`}
                                              >
                                                {b.status}
                                              </span>
                                            </td>
                                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                              {isExpired ? (
                                                <button
                                                  type="button"
                                                  className="pharm-btn pharm-btn--danger pharm-btn--sm"
                                                  onClick={() => onNavigateTab('returns')}
                                                  title="Process Supplier Return for Expired Batch"
                                                >
                                                  <span>Return</span>
                                                </button>
                                              ) : (
                                                <button
                                                  type="button"
                                                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                                                  onClick={() => handleOpenAdjust(m, b.batchNumber)}
                                                  title="Adjust specific batch quantity"
                                                >
                                                  <span>Adjust</span>
                                                </button>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ── Pagination Controls ── */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.85rem 1.25rem',
              borderTop: '1px solid var(--border-color)',
              background: 'var(--bg-surface)',
              flexWrap: 'wrap',
              gap: '0.75rem',
            }}
          >
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Showing {inventory.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{' '}
              {Math.min(currentPage * pageSize, totalCount)} of {totalCount} medicines
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <select
                className="pharm-form-input"
                style={{ width: 'auto', padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(parseInt(e.target.value, 10));
                  setCurrentPage(1);
                }}
              >
                <option value={10}>10 per page</option>
                <option value={20}>20 per page</option>
                <option value={50}>50 per page</option>
              </select>

              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span style={{ fontSize: '0.825rem', fontWeight: 600, padding: '0 0.5rem' }}>
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Batch Details Dialog / Modal ── */}
      {selectedMedBatches && (
        <div className="pharm-modal-overlay">
          <div
            className="pharm-modal-card"
            style={{ maxWidth: '850px', width: '95%' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="batch-details-title"
          >
            <div className="pharm-modal-header">
              <div>
                <h3 id="batch-details-title" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
                  Batch Lot Details: {selectedMedBatches.name}
                </h3>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {selectedMedBatches.genericName} &bull; {selectedMedBatches.strength} &bull; {selectedMedBatches.dosageForm}
                </p>
              </div>
              <button
                type="button"
                className="pharm-modal-close"
                onClick={() => setSelectedMedBatches(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="pharm-modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '1rem',
                  padding: '1rem',
                  background: 'var(--bg-surface)',
                  borderRadius: '8px',
                  marginBottom: '1.25rem',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total Usable Stock</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669' }}>
                    {selectedMedBatches.usableStock} {selectedMedBatches.unit}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Reorder Threshold</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#d97706' }}>
                    {selectedMedBatches.reorderLevel} units
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Active Batches</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0891b2' }}>
                    {selectedMedBatches.batches?.length || 0} Lots
                  </div>
                </div>
              </div>

              <div className="pharm-table-wrap">
                <table className="pharm-table">
                  <thead>
                    <tr>
                      <th>Batch Number</th>
                      <th>Supplier</th>
                      <th>Mfg Date</th>
                      <th>Expiry Date</th>
                      <th>Days Left</th>
                      <th style={{ textAlign: 'right' }}>Available Qty</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedMedBatches.batches || []).map((b) => (
                      <tr key={b.batchNumber}>
                        <td><strong style={{ color: '#0891b2' }}>{b.batchNumber}</strong></td>
                        <td style={{ fontSize: '0.8rem' }}>{b.supplierName || '—'}</td>
                        <td style={{ fontSize: '0.8rem' }}>{b.mfgDate}</td>
                        <td style={{ fontSize: '0.8rem' }}>{b.expiryDate}</td>
                        <td style={{ fontSize: '0.8rem' }}>{b.daysRemaining} days</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{b.availableQuantity}</td>
                        <td>
                          <span
                            className={`pharm-badge ${
                              b.status === 'Expired'
                                ? 'pharm-badge--danger'
                                : b.status === 'Expiring Soon'
                                ? 'pharm-badge--warning'
                                : 'pharm-badge--success'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="pharm-modal-footer">
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setSelectedMedBatches(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Quick Stock Adjustment Modal ── */}
      {adjustModalMed && (
        <div className="pharm-modal-overlay">
          <div
            className="pharm-modal-card"
            style={{ maxWidth: '520px', width: '95%' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-adjust-title"
          >
            <div className="pharm-modal-header">
              <h3 id="quick-adjust-title" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
                Adjust Stock: {adjustModalMed.name}
              </h3>
              <button
                type="button"
                className="pharm-modal-close"
                onClick={() => setAdjustModalMed(null)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit}>
              <div className="pharm-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {adjustError && (
                  <div style={{ padding: '0.75rem', background: '#fee2e2', color: '#b91c1c', borderRadius: '6px', fontSize: '0.825rem' }}>
                    {adjustError}
                  </div>
                )}

                <div style={{ padding: '0.75rem', background: 'var(--bg-surface)', borderRadius: '6px', fontSize: '0.85rem' }}>
                  <div>Current Total Stock: <strong>{adjustModalMed.totalStock} units</strong></div>
                  <div>Usable Stock: <strong>{adjustModalMed.usableStock} units</strong></div>
                </div>

                <div className="pharm-form-group">
                  <label className="pharm-form-label">Adjustment Type *</label>
                  <select
                    className="pharm-form-input"
                    value={adjustType}
                    onChange={(e) => setAdjustType(e.target.value)}
                    required
                  >
                    <option value="Stock In">Stock In (Found / Transferred In)</option>
                    <option value="Stock Out">Stock Out (Correction / Internal Ward Use)</option>
                    <option value="Damaged">Damaged / Broken Packaging</option>
                    <option value="Expired">Expired Stock Discard</option>
                    <option value="Correction">Physical Count Variance</option>
                  </select>
                </div>

                <div className="pharm-form-group">
                  <label className="pharm-form-label">Target Batch Lot (Optional)</label>
                  <select
                    className="pharm-form-input"
                    value={adjustBatchNum}
                    onChange={(e) => setAdjustBatchNum(e.target.value)}
                  >
                    <option value="">General Warehouse Shelf (No Specific Batch)</option>
                    {(adjustModalMed.batches || []).map((b) => (
                      <option key={b.batchNumber} value={b.batchNumber}>
                        {b.batchNumber} (Avail: {b.availableQuantity}, Exp: {b.expiryDate})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pharm-form-group">
                  <label className="pharm-form-label">Quantity to Adjust *</label>
                  <input
                    type="number"
                    min="1"
                    className="pharm-form-input"
                    placeholder="Enter units (e.g. 10)"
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
                    placeholder="Provide mandatory clinical or inventory discrepancy reason..."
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
                  onClick={() => setAdjustModalMed(null)}
                  disabled={adjusting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--primary"
                  disabled={adjusting}
                >
                  {adjusting ? 'Saving...' : 'Confirm Stock Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
