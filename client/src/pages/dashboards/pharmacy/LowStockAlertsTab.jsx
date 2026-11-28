/**
 * Low Stock & Shortage Alerts Tab
 * 
 * Pharmacist early-warning replenishment console:
 * - Real-time comparison of usable stock (excluding expired lots) against configured safety reorder thresholds
 * - Exact required columns: Medicine Name, Available Usable Stock, Reorder Level, Stock Difference, Status, Action
 * - Clear distinction between Out of Stock (Critical Exhaustion) and Low Stock (Safety Buffer Warning)
 * - Urgency-ordered ranking: zero-stock critical drugs first, followed by largest deficit quantities
 * - Direct one-click procurement trigger linked to Purchase Orders workflow
 */

import { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  Search,
  ShoppingCart,
  CheckCircle2,
  AlertTriangle,
  Plus,
  TrendingDown,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function LowStockAlertsTab({ onNavigateTab, onOpenReceiveStock }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');

  const fetchLowStock = useCallback(() => {
    setLoading(true);
    setError('');

    // Fetch from getInventory which computes accurate batch-aggregated usable stock
    pharmacyService
      .getInventory()
      .then((res) => {
        const allMeds = res.data || [];
        // Filter those at or below reorder level
        const shortageMeds = allMeds.filter(
          (m) => (m.usableStock !== undefined ? m.usableStock : m.totalStock || 0) <= (m.reorderLevel || 30)
        );

        // Sort: Out of stock (0 units) first, then largest deficit descending
        shortageMeds.sort((a, b) => {
          const stockA = a.usableStock !== undefined ? a.usableStock : a.totalStock || 0;
          const stockB = b.usableStock !== undefined ? b.usableStock : b.totalStock || 0;
          if (stockA === 0 && stockB !== 0) return -1;
          if (stockA !== 0 && stockB === 0) return 1;

          const deficitA = (a.reorderLevel || 30) - stockA;
          const deficitB = (b.reorderLevel || 30) - stockB;
          return deficitB - deficitA;
        });

        setItems(shortageMeds);
      })
      .catch((err) => {
        console.error('Failed to load low stock alerts:', err);
        setError('Failed to fetch low stock alerts from database.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchLowStock();
  }, [fetchLowStock]);

  const filteredItems = items.filter((m) => {
    const stock = m.usableStock !== undefined ? m.usableStock : m.totalStock || 0;
    const matchesSearch =
      !search ||
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.genericName?.toLowerCase().includes(search.toLowerCase()) ||
      m.id?.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;
    if (filterType === 'critical') return stock === 0;
    if (filterType === 'warning') return stock > 0;
    return true;
  });

  const criticalCount = items.filter(
    (m) => (m.usableStock !== undefined ? m.usableStock : m.totalStock || 0) === 0
  ).length;
  const warningCount = items.filter(
    (m) => (m.usableStock !== undefined ? m.usableStock : m.totalStock || 0) > 0
  ).length;
  const totalDeficitUnits = items.reduce((acc, m) => {
    const stock = m.usableStock !== undefined ? m.usableStock : m.totalStock || 0;
    return acc + Math.max(0, (m.reorderLevel || 30) - stock);
  }, 0);

  return (
    <div className="pharm-container" style={{ width: '100%' }}>
      {/* ── Sub-header ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">STOCK DEPLETION & REORDER THRESHOLDS</div>
          <h2 className="pharm-header-title" style={{ fontSize: '1.25rem' }}>
            Low Stock & Shortage Alerts
          </h2>
          <p className="pharm-header-subtitle">
            Critical medications approaching or below warehouse safety thresholds, requiring priority procurement requisition.
          </p>
        </div>
        <div className="pharm-header-actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--primary"
            onClick={() => onNavigateTab('purchase-orders')}
          >
            <ShoppingCart size={15} />
            <span>Create Purchase Order</span>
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

      {/* ── Status Ticker Strip ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div
          className="pharm-kpi-card"
          onClick={() => setFilterType(filterType === 'critical' ? 'all' : 'critical')}
          style={{
            cursor: 'pointer',
            borderLeft: '4px solid #ef4444',
            boxShadow: filterType === 'critical' ? '0 0 0 2px #ef4444' : undefined,
          }}
        >
          <div className="pharm-kpi-label">Critical Exhaustion (Stock: 0)</div>
          <div className="pharm-kpi-value" style={{ color: '#dc2626' }}>
            {criticalCount}
          </div>
          <div className="pharm-kpi-sub">Immediate stockout danger</div>
        </div>

        <div
          className="pharm-kpi-card"
          onClick={() => setFilterType(filterType === 'warning' ? 'all' : 'warning')}
          style={{
            cursor: 'pointer',
            borderLeft: '4px solid #f59e0b',
            boxShadow: filterType === 'warning' ? '0 0 0 2px #f59e0b' : undefined,
          }}
        >
          <div className="pharm-kpi-label">Low Stock (At Reorder Level)</div>
          <div className="pharm-kpi-value" style={{ color: '#d97706' }}>
            {warningCount}
          </div>
          <div className="pharm-kpi-sub">Below recommended safety buffer</div>
        </div>

        <div
          className="pharm-kpi-card"
          onClick={() => setFilterType('all')}
          style={{
            cursor: 'pointer',
            borderLeft: '4px solid #0891b2',
            boxShadow: filterType === 'all' ? '0 0 0 2px #0891b2' : undefined,
          }}
        >
          <div className="pharm-kpi-label">Total Shortage SKUs</div>
          <div className="pharm-kpi-value" style={{ color: '#0891b2' }}>
            {items.length}
          </div>
          <div className="pharm-kpi-sub">{totalDeficitUnits} units below reorder levels</div>
        </div>
      </div>

      {/* ── Filter Bar ── */}
      <div className="pharm-filter-bar" style={{ marginBottom: '1.25rem' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '260px' }}>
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
            placeholder="Search low-stock drug name, generic, or ID..."
            style={{ paddingLeft: '38px' }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Urgency:
          </span>
          <button
            type="button"
            className={`pharm-btn pharm-btn--sm ${
              filterType === 'all' ? 'pharm-btn--primary' : 'pharm-btn--secondary'
            }`}
            onClick={() => setFilterType('all')}
          >
            All Shortages ({items.length})
          </button>
          <button
            type="button"
            className={`pharm-btn pharm-btn--sm ${
              filterType === 'critical' ? 'pharm-btn--primary' : 'pharm-btn--secondary'
            }`}
            onClick={() => setFilterType('critical')}
          >
            Critical (0) ({criticalCount})
          </button>
          <button
            type="button"
            className={`pharm-btn pharm-btn--sm ${
              filterType === 'warning' ? 'pharm-btn--primary' : 'pharm-btn--secondary'
            }`}
            onClick={() => setFilterType('warning')}
          >
            Low Stock ({warningCount})
          </button>
        </div>
      </div>

      {/* ── Low-Stock Alerts Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Medicine Name</th>
                  <th>Generic / Form</th>
                  <th style={{ textAlign: 'right' }}>Available Usable Stock</th>
                  <th style={{ textAlign: 'right' }}>Reorder Level</th>
                  <th style={{ textAlign: 'right' }}>Stock Difference</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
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
                      <p style={{ margin: 0, fontWeight: 600 }}>Scanning safety thresholds...</p>
                    </td>
                  </tr>
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        textAlign: 'center',
                        padding: '3rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <CheckCircle2
                        size={40}
                        style={{ color: '#059669', margin: '0 auto 0.75rem' }}
                      />
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: '1.05rem',
                          color: 'var(--text-primary)',
                        }}
                      >
                        All inventory stocks are healthy
                      </div>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.825rem' }}>
                        No formulary medications are currently depleted or below safety reorder levels.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((m) => {
                    const usable = m.usableStock !== undefined ? m.usableStock : m.totalStock || 0;
                    const reorder = m.reorderLevel || 30;
                    const deficit = reorder - usable;
                    const isCritical = usable === 0;

                    return (
                      <tr
                        key={m.id}
                        style={{
                          backgroundColor: isCritical
                            ? 'rgba(239, 68, 68, 0.04)'
                            : 'rgba(245, 158, 11, 0.03)',
                        }}
                      >
                        <td>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                            {m.name}
                          </div>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {m.id} &bull; {m.category}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontSize: '0.825rem', color: 'var(--text-primary)' }}>
                            {m.genericName}
                          </div>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            {m.strength} &bull; {m.dosageForm}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '1rem' }}>
                          <strong
                            style={{
                              color: isCritical ? '#dc2626' : '#d97706',
                              fontSize: '1.05rem',
                            }}
                          >
                            {usable}
                          </strong>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '4px' }}>
                            {m.unit}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                          {reorder} units
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                              fontFamily: 'monospace',
                              fontWeight: 800,
                              fontSize: '0.85rem',
                              color: isCritical ? '#dc2626' : '#d97706',
                            }}
                          >
                            <TrendingDown size={13} />
                            -{deficit} units
                          </span>
                        </td>
                        <td>
                          <span
                            className={`pharm-badge ${
                              isCritical ? 'pharm-badge--danger' : 'pharm-badge--warning'
                            }`}
                          >
                            {isCritical ? 'Out of Stock - Critical' : 'Low Stock - Reorder'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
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
                            style={{ marginRight: '0.35rem' }}
                            title="Direct stock receiving"
                          >
                            <Plus size={12} />
                            <span>Receive</span>
                          </button>
                          <button
                            type="button"
                            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                            onClick={() => onNavigateTab('purchase-orders')}
                            title="Initiate procurement purchase order"
                          >
                            <ShoppingCart size={12} />
                            <span>Procure</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
