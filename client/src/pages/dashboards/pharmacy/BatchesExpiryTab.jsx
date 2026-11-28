/**
 * Batches & Expiry Management Tab
 * 
 * Clinical batch tracking & expiration safety:
 * - Real-time shelf-life countdowns with precise days remaining
 * - Clear risk categories: Expired, Expiring Soon (< 30 days), Upcoming Expiry (31-90 days), No Expiry Risk (> 90 days)
 * - Strict segregation: expired stock flagged with quarantine alerts and zeroed usable stock
 * - Urgency-ordered batch table with actionable supplier return and dispensing priority triggers
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  Search,
  RefreshCw,
  Truck,
  AlertCircle,
  RotateCcw,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function BatchesExpiryTab({ onNavigateTab, onOpenAdjustStock }) {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const fetchBatches = useCallback(() => {
    setLoading(true);
    setError('');
    pharmacyService
      .getBatches({ search: activeSearch, filter: categoryFilter !== 'all' ? categoryFilter : undefined })
      .then((res) => {
        const list = res.data || [];
        setBatches(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        console.error('Failed to load batches:', err);
        setError('Failed to fetch batch inventory.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [activeSearch, categoryFilter]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setActiveSearch(search);
  };

  const handleClearFilters = () => {
    setSearch('');
    setActiveSearch('');
    setCategoryFilter('all');
  };

  // Status badge styling helper
  const getExpiryBadge = (b) => {
    const isExpired = b.status === 'Expired' || b.expiryCategory === 'Expired';
    const isExpiringSoon = b.status === 'Expiring Soon' || b.expiryCategory === 'Expiring Soon';
    const isUpcoming = b.expiryCategory === 'Upcoming Expiry';

    if (isExpired) {
      return {
        label: 'Expired (Quarantined)',
        className: 'pharm-badge--danger',
        color: '#dc2626',
        bg: 'rgba(220, 38, 38, 0.1)',
      };
    }
    if (isExpiringSoon) {
      return {
        label: 'Expiring Soon (< 30d)',
        className: 'pharm-badge--warning',
        color: '#d97706',
        bg: 'rgba(217, 119, 6, 0.1)',
      };
    }
    if (isUpcoming) {
      return {
        label: 'Upcoming (30-90d)',
        className: 'pharm-badge--info',
        color: '#0891b2',
        bg: 'rgba(8, 145, 178, 0.1)',
      };
    }
    return {
      label: 'No Expiry Risk',
      className: 'pharm-badge--success',
      color: '#059669',
      bg: 'rgba(5, 150, 105, 0.1)',
    };
  };

  const expiredCount = batches.filter((b) => b.status === 'Expired' || b.expiryCategory === 'Expired').length;
  const expiringSoonCount = batches.filter((b) => b.status === 'Expiring Soon' || b.expiryCategory === 'Expiring Soon').length;
  const upcomingCount = batches.filter((b) => b.expiryCategory === 'Upcoming Expiry').length;
  const safeCount = batches.filter((b) => b.expiryCategory === 'No Expiry Risk').length;

  return (
    <div className="pharm-container" style={{ width: '100%' }}>
      {/* ── Sub-Header ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">QUALITY ASSURANCE & EXPIRY AUDIT</div>
          <h2 className="pharm-header-title" style={{ fontSize: '1.25rem' }}>
            Batches & Expiry Tracking
          </h2>
          <p className="pharm-header-subtitle">
            Track manufacturing lot shelf-life countdowns, prevent expired drug dispensing, and initiate supplier return workflows.
          </p>
        </div>
        <div className="pharm-header-actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--primary"
            onClick={() => onNavigateTab('purchase-orders')}
          >
            <Truck size={15} />
            <span>Procure Replacement Lots</span>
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
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}



      {/* ── Expiry Risk Ticker Strip ── */}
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
          onClick={() => setCategoryFilter('Expired')}
          style={{
            cursor: 'pointer',
            borderLeft: '4px solid #dc2626',
            boxShadow: categoryFilter === 'Expired' ? '0 0 0 2px #dc2626' : undefined,
          }}
        >
          <div className="pharm-kpi-label">Expired Batches</div>
          <div className="pharm-kpi-value" style={{ color: '#dc2626' }}>
            {expiredCount}
          </div>
          <div className="pharm-kpi-sub">Quarantined from dispensing</div>
        </div>

        <div
          className="pharm-kpi-card"
          onClick={() => setCategoryFilter('Expiring Soon')}
          style={{
            cursor: 'pointer',
            borderLeft: '4px solid #d97706',
            boxShadow: categoryFilter === 'Expiring Soon' ? '0 0 0 2px #d97706' : undefined,
          }}
        >
          <div className="pharm-kpi-label">Expiring Soon (&lt; 30d)</div>
          <div className="pharm-kpi-value" style={{ color: '#d97706' }}>
            {expiringSoonCount}
          </div>
          <div className="pharm-kpi-sub">High dispensing priority (FEFO)</div>
        </div>

        <div
          className="pharm-kpi-card"
          onClick={() => setCategoryFilter('Upcoming Expiry')}
          style={{
            cursor: 'pointer',
            borderLeft: '4px solid #0891b2',
            boxShadow: categoryFilter === 'Upcoming Expiry' ? '0 0 0 2px #0891b2' : undefined,
          }}
        >
          <div className="pharm-kpi-label">Upcoming Expiry (30-90d)</div>
          <div className="pharm-kpi-value" style={{ color: '#0891b2' }}>
            {upcomingCount}
          </div>
          <div className="pharm-kpi-sub">Approaching alert window</div>
        </div>

        <div
          className="pharm-kpi-card"
          onClick={() => setCategoryFilter('all')}
          style={{
            cursor: 'pointer',
            borderLeft: '4px solid #059669',
            boxShadow: categoryFilter === 'all' ? '0 0 0 2px #059669' : undefined,
          }}
        >
          <div className="pharm-kpi-label">Total Active Batches</div>
          <div className="pharm-kpi-value" style={{ color: '#059669' }}>
            {batches.length}
          </div>
          <div className="pharm-kpi-sub">{safeCount} lots with safe shelf-life</div>
        </div>
      </div>

      {/* ── Search & Expiry Filter Controls ── */}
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
              placeholder="Search by lot number (e.g. AUG-9824), drug name, or supplier..."
              style={{ paddingLeft: '38px' }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="pharm-btn pharm-btn--primary">
            Search
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Category:
          </span>
          {[
            { id: 'all', label: 'All Batches' },
            { id: 'Expired', label: 'Expired' },
            { id: 'Expiring Soon', label: 'Expiring Soon (< 30d)' },
            { id: 'Upcoming Expiry', label: 'Upcoming (30-90d)' },
            { id: 'Valid', label: 'Valid Shelf-Life' },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`pharm-btn pharm-btn--sm ${
                categoryFilter === cat.id ? 'pharm-btn--primary' : 'pharm-btn--secondary'
              }`}
              onClick={() => setCategoryFilter(cat.id)}
            >
              {cat.label}
            </button>
          ))}

          {(activeSearch || categoryFilter !== 'all') && (
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
              onClick={handleClearFilters}
              title="Clear filters"
            >
              <X size={14} />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Batches Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Medicine Name</th>
                  <th>Batch Lot #</th>
                  <th>Supplier / Vendor</th>
                  <th>Mfg. Date</th>
                  <th>Expiry Date</th>
                  <th>Days Remaining</th>
                  <th style={{ textAlign: 'right' }}>Total Lot Qty</th>
                  <th style={{ textAlign: 'right' }}>Available Qty</th>
                  <th>Location</th>
                  <th>Expiry Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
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
                      <p style={{ margin: 0, fontWeight: 600 }}>Loading batch records...</p>
                    </td>
                  </tr>
                ) : batches.length === 0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      style={{
                        textAlign: 'center',
                        padding: '3rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Clock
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
                        No batches match the current filter
                      </div>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.825rem' }}>
                        All batches in this warehouse are within safe operational limits.
                      </p>
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => {
                    const isExpired = b.status === 'Expired' || b.expiryCategory === 'Expired';
                    const isExpiringSoon = b.status === 'Expiring Soon' || b.expiryCategory === 'Expiring Soon';
                    const badge = getExpiryBadge(b);

                    return (
                      <tr
                        key={b.id || b.batchNumber}
                        style={{
                          backgroundColor: isExpired
                            ? 'rgba(239, 68, 68, 0.04)'
                            : isExpiringSoon
                            ? 'rgba(245, 158, 11, 0.03)'
                            : 'transparent',
                        }}
                      >
                        <td>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                            {b.medicineName}
                          </div>
                          {b.strength && (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              {b.strength} &bull; {b.dosageForm}
                            </span>
                          )}
                        </td>
                        <td>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              color: '#0891b2',
                              background: 'var(--bg-hover)',
                              padding: '0.2rem 0.5rem',
                              borderRadius: '6px',
                              border: '1px solid var(--border-color)',
                            }}
                          >
                            {b.batchNumber}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                          {b.supplierName || '—'}
                        </td>
                        <td style={{ fontSize: '0.825rem' }}>{b.mfgDate || '—'}</td>
                        <td style={{ fontSize: '0.85rem' }}>
                          <strong
                            style={{
                              color: isExpired
                                ? '#dc2626'
                                : isExpiringSoon
                                ? '#d97706'
                                : 'var(--text-primary)',
                            }}
                          >
                            {b.expiryDate}
                          </strong>
                        </td>
                        <td style={{ fontSize: '0.85rem' }}>
                          {isExpired ? (
                            <span style={{ color: '#dc2626', fontWeight: 800 }}>
                              {Math.abs(b.daysRemaining)} days ago (Expired)
                            </span>
                          ) : isExpiringSoon ? (
                            <span style={{ color: '#d97706', fontWeight: 700 }}>
                              {b.daysRemaining} days left
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-secondary)' }}>
                              {b.daysRemaining} days remaining
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '0.85rem' }}>
                          {b.quantity}
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '0.95rem' }}>
                          <strong
                            style={{
                              color: isExpired ? 'var(--text-muted)' : '#059669',
                            }}
                          >
                            {isExpired ? 0 : b.availableQuantity}
                          </strong>
                        </td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {b.location || 'Central Pharmacy Shelf A-1'}
                        </td>
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '999px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: badge.color,
                              background: badge.bg,
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {isExpired ? (
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--danger pharm-btn--sm"
                              onClick={() => onNavigateTab('returns')}
                              title="Process Supplier Return for Expired Stock"
                            >
                              <RotateCcw size={12} />
                              <span>Supplier Return</span>
                            </button>
                          ) : isExpiringSoon ? (
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                              onClick={() => onNavigateTab('dispensing')}
                              style={{ color: '#d97706', borderColor: '#fcd34d' }}
                              title="Prioritize for Dispensing (FEFO Rule)"
                            >
                              <span>Prioritize FEFO</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                              onClick={() => {
                                if (onOpenAdjustStock) {
                                  onOpenAdjustStock(
                                    { id: b.medicineId, name: b.medicineName },
                                    b.batchNumber
                                  );
                                }
                              }}
                              title="Audit adjust this batch"
                            >
                              <SlidersHorizontal size={12} />
                              <span>Adjust</span>
                            </button>
                          )}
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
