/**
 * Stock Movement History & Audit Trail Tab
 * 
 * Pharmacist material transaction ledger:
 * - Persisted inventory events: Stock Received, Stock Issued, Stock Adjusted, Stock Returned
 * - Audit fields: Timestamp, Medicine, Batch Lot #, Movement Type, Quantity Changed (+/-),
 *   Previous and Resulting Balance, Reference Transaction (PO#, RX#, ADJ#, RET#), Staff Operator
 * - Read-only audited historical ledger preserving pharmaceutical traceability
 */

import { useState, useEffect, useCallback } from 'react';
import {
  History,
  Search,
  RefreshCw,
  ArrowDownRight,
  ArrowUpRight,
  SlidersHorizontal,
  RotateCcw,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function StockMovementsTab({ onNavigateTab: _onNavigateTab }) {
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const fetchMovements = useCallback(() => {
    setLoading(true);
    setError('');
    pharmacyService
      .getStockMovements({ search: activeSearch, movementType: typeFilter })
      .then((res) => {
        const list = res.data || [];
        setMovements(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        console.error('Failed to load stock movements:', err);
        setError('Failed to fetch stock movement audit trail.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [activeSearch, typeFilter]);

  useEffect(() => {
    fetchMovements();
  }, [fetchMovements]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setActiveSearch(search);
  };

  const getMovementBadge = (type) => {
    switch (type) {
      case 'Received':
        return {
          label: 'Received',
          icon: <ArrowDownRight size={13} />,
          className: 'pharm-badge--success',
          color: '#059669',
          bg: 'rgba(5, 150, 105, 0.1)',
        };
      case 'Issued':
        return {
          label: 'Issued (Dispensed)',
          icon: <ArrowUpRight size={13} />,
          className: 'pharm-badge--info',
          color: '#0891b2',
          bg: 'rgba(8, 145, 178, 0.1)',
        };
      case 'Adjusted':
        return {
          label: 'Adjusted',
          icon: <SlidersHorizontal size={13} />,
          className: 'pharm-badge--warning',
          color: '#d97706',
          bg: 'rgba(217, 119, 6, 0.1)',
        };
      case 'Returned':
        return {
          label: 'Returned',
          icon: <RotateCcw size={13} />,
          className: 'pharm-badge--purple',
          color: '#7c3aed',
          bg: 'rgba(124, 58, 237, 0.1)',
        };
      default:
        return {
          label: type || 'Movement',
          icon: <FileText size={13} />,
          className: 'pharm-badge--secondary',
          color: '#64748b',
          bg: 'rgba(100, 116, 139, 0.1)',
        };
    }
  };

  // Summary counts
  const totalReceived = movements
    .filter((m) => m.movementType === 'Received')
    .reduce((acc, m) => acc + (m.quantityChanged || 0), 0);
  const totalIssued = movements
    .filter((m) => m.movementType === 'Issued')
    .reduce((acc, m) => acc + Math.abs(m.quantityChanged || 0), 0);
  const totalAdjusted = movements.filter((m) => m.movementType === 'Adjusted').length;
  const totalReturned = movements
    .filter((m) => m.movementType === 'Returned')
    .reduce((acc, m) => acc + Math.abs(m.quantityChanged || 0), 0);

  return (
    <div className="pharm-container" style={{ width: '100%' }}>
      {/* ── Sub-header ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">AUDITED MATERIAL TRANSACTIONS</div>
          <h2 className="pharm-header-title" style={{ fontSize: '1.25rem' }}>
            Stock Movement History
          </h2>
          <p className="pharm-header-subtitle">
            Immutable transaction ledger capturing all warehouse receipts, dispensing issuances, returns, and inventory adjustments.
          </p>
        </div>
        <div className="pharm-header-actions">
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

      {/* ── Activity Overview Cards ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div className="pharm-kpi-card" style={{ borderLeft: '4px solid #059669' }}>
          <div className="pharm-kpi-label">Stock Received</div>
          <div className="pharm-kpi-value" style={{ color: '#059669' }}>
            +{totalReceived}
          </div>
          <div className="pharm-kpi-sub">Units taken into inventory</div>
        </div>
        <div className="pharm-kpi-card" style={{ borderLeft: '4px solid #0891b2' }}>
          <div className="pharm-kpi-label">Stock Issued</div>
          <div className="pharm-kpi-value" style={{ color: '#0891b2' }}>
            -{totalIssued}
          </div>
          <div className="pharm-kpi-sub">Dispensed to patient prescriptions</div>
        </div>
        <div className="pharm-kpi-card" style={{ borderLeft: '4px solid #d97706' }}>
          <div className="pharm-kpi-label">Adjustments Audited</div>
          <div className="pharm-kpi-value" style={{ color: '#d97706' }}>
            {totalAdjusted}
          </div>
          <div className="pharm-kpi-sub">Variance & correction logs</div>
        </div>
        <div className="pharm-kpi-card" style={{ borderLeft: '4px solid #7c3aed' }}>
          <div className="pharm-kpi-label">Stock Returned</div>
          <div className="pharm-kpi-value" style={{ color: '#7c3aed' }}>
            +{totalReturned}
          </div>
          <div className="pharm-kpi-sub">Patient/ward medication returns</div>
        </div>
      </div>

      {/* ── Search & Filter Controls ── */}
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
              placeholder="Search by drug, batch #, reference (PO#, RX#, ADJ#), or staff..."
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
            Type:
          </span>
          {['all', 'Received', 'Issued', 'Adjusted', 'Returned'].map((t) => (
            <button
              key={t}
              type="button"
              className={`pharm-btn pharm-btn--sm ${
                typeFilter === t ? 'pharm-btn--primary' : 'pharm-btn--secondary'
              }`}
              onClick={() => setTypeFilter(t)}
            >
              {t === 'all' ? 'All Movements' : t}
            </button>
          ))}
        </div>
      </div>

      {/* ── Movements Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>Medicine</th>
                  <th>Batch Lot #</th>
                  <th>Movement Type</th>
                  <th style={{ textAlign: 'right' }}>Qty Changed</th>
                  <th style={{ textAlign: 'right' }}>Balance</th>
                  <th>Reference</th>
                  <th>Performed By</th>
                  <th>Details / Reason</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={9}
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
                      <p style={{ margin: 0, fontWeight: 600 }}>Loading movement ledger...</p>
                    </td>
                  </tr>
                ) : movements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      style={{
                        textAlign: 'center',
                        padding: '3rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <History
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
                        No stock movement records found
                      </div>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.825rem' }}>
                        Transactions will automatically appear here as medications are received,
                        dispensed, or adjusted.
                      </p>
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => {
                    const badge = getMovementBadge(m.movementType);
                    const isPositive = m.quantityChanged > 0;
                    return (
                      <tr key={m.id}>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '0.825rem' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                            {m.dateTimeFormatted || (m.date ? new Date(m.date).toLocaleString([], { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                            {m.medicineName}
                          </div>
                          {m.medicineId && (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              {m.medicineId}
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
                            {m.batchNumber || '—'}
                          </span>
                        </td>
                        <td>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.25rem 0.6rem',
                              borderRadius: '999px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: badge.color,
                              background: badge.bg,
                            }}
                          >
                            {badge.icon}
                            <span>{badge.label}</span>
                          </span>
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontWeight: 800,
                            color: isPositive ? '#059669' : '#dc2626',
                            fontSize: '0.95rem',
                          }}
                        >
                          {isPositive ? `+${m.quantityChanged}` : m.quantityChanged}
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '0.825rem' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {m.previousQuantity !== undefined ? m.previousQuantity : '—'}
                          </span>
                          <span style={{ margin: '0 0.35rem', color: 'var(--text-muted)' }}>
                            &rarr;
                          </span>
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {m.resultingQuantity !== undefined ? m.resultingQuantity : '—'}
                          </strong>
                        </td>
                        <td>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {m.reference || '—'}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                          {m.performedBy || 'System'}
                        </td>
                        <td
                          style={{
                            fontSize: '0.8rem',
                            color: 'var(--text-secondary)',
                            maxWidth: '220px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={m.notes || ''}
                        >
                          {m.notes || '—'}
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
