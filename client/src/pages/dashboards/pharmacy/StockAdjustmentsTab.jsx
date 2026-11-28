/**
 * Stock Adjustments & Variance Audit Tab
 * 
 * Formal inventory variance reconciliation:
 * - Complete audit history of manual adjustments (Stock In, Stock Out, Correction, Damage, Expired, Write-off)
 * - Required operational reason, previous & resulting balances, and staff timestamp logging
 * - Modal to record new stock adjustments with pre-submission validation preventing negative stock
 * - Consequential adjustment confirmation guard
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  SlidersHorizontal,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function StockAdjustmentsTab({ onNavigateTab: _onNavigateTab }) {
  const [medicines, setMedicines] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  // Form State
  const [selectedMedId, setSelectedMedId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [adjType, setAdjType] = useState('Correction');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Confirmation dialog for consequential adjustment
  const [pendingPayload, setPendingPayload] = useState(null);

  const fetchAdjustments = useCallback(() => {
    setLoading(true);
    setError('');

    Promise.all([
      pharmacyService.getMedicines(),
      pharmacyService.getStockAdjustments({ search, adjustmentType: typeFilter !== 'all' ? typeFilter : undefined }),
    ])
      .then(([medsRes, adjRes]) => {
        const medList = medsRes.data?.medicines || medsRes.data || [];
        setMedicines(Array.isArray(medList) ? medList : []);
        if (medList.length > 0 && !selectedMedId) {
          setSelectedMedId(medList[0].id);
        }

        const adjList = adjRes.data || [];
        setAdjustments(Array.isArray(adjList) ? adjList : []);
      })
      .catch((err) => {
        console.error('Failed to load adjustments:', err);
        setError('Failed to fetch stock adjustments audit trail.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [search, typeFilter, selectedMedId]);

  useEffect(() => {
    fetchAdjustments();
  }, [fetchAdjustments]);

  const selectedMed = medicines.find((m) => m.id === selectedMedId);
  const selectedMedBatches = selectedMed?.batches || [];

  const handleFormSubmit = (e) => {
    e.preventDefault();
    setFormError('');

    const qty = parseInt(quantity, 10);
    if (!qty || qty <= 0) {
      setFormError('Please enter a valid positive quantity.');
      return;
    }

    if (!reason || reason.trim().length < 4) {
      setFormError('A detailed operational reason (at least 4 characters) is required for compliance.');
      return;
    }

    const isPositive = ['Stock In', 'Found', 'Correction Positive'].includes(adjType);
    const currentStock = selectedMed?.totalStock || 0;

    // Check negative stock
    if (!isPositive && qty > currentStock) {
      setFormError(`Cannot adjust stock below zero. Current stock is ${currentStock}, but requested reduction is ${qty}.`);
      return;
    }

    const payload = {
      medicineId: selectedMedId,
      batchNumber: batchNumber || undefined,
      adjustmentType: adjType,
      quantity: isPositive ? qty : -qty,
      reason: reason.trim(),
    };

    // If consequential adjustment (reduction > 20 units or damage/expired), require confirmation
    if (!isPositive && (qty >= 20 || ['Damaged', 'Expired', 'Stock Loss'].includes(adjType))) {
      setPendingPayload(payload);
    } else {
      executeAdjustment(payload);
    }
  };

  const executeAdjustment = (payload) => {
    setSubmitting(true);
    setFormError('');
    setError('');

    pharmacyService
      .adjustStock(payload)
      .then((res) => {
        setShowModal(false);
        setPendingPayload(null);
        setQuantity('');
        setReason('');
        setBatchNumber('');
        setSuccessMsg(`Stock adjustment successfully audited and committed: ${res.data?.medicineName} (${res.data?.quantity})`);
        setTimeout(() => setSuccessMsg(''), 5000);
        fetchAdjustments();
      })
      .catch((err) => {
        setFormError(err.response?.data?.message || err.message || 'Failed to record stock adjustment.');
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  return (
    <div className="pharm-container" style={{ width: '100%' }}>
      {/* ── Sub-header ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">AUDIT RECONCILIATION & VARIANCE</div>
          <h2 className="pharm-header-title" style={{ fontSize: '1.25rem' }}>
            Stock Adjustments & Variance Audit Log
          </h2>
          <p className="pharm-header-subtitle">
            Audited transaction ledger for inventory reconciliations, damage write-offs, physical counts, and stock corrections.
          </p>
        </div>
        <div className="pharm-header-actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--primary"
            onClick={() => setShowModal(true)}
          >
            <Plus size={15} />
            <span>Record Stock Adjustment</span>
          </button>
        </div>
      </div>

      {/* ── Success / Error Alerts ── */}
      {successMsg && (
        <div
          style={{
            padding: '0.85rem 1rem',
            background: '#dcfce7',
            borderRadius: '8px',
            color: '#15803d',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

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

      {/* ── Filter Controls ── */}
      <div className="pharm-filter-bar" style={{ marginBottom: '1.25rem' }}>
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
            placeholder="Search by medicine, batch, staff, or reason..."
            style={{ paddingLeft: '38px' }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Type:
          </span>
          {['all', 'Stock In', 'Correction', 'Damaged', 'Expired'].map((t) => (
            <button
              key={t}
              type="button"
              className={`pharm-btn pharm-btn--sm ${
                typeFilter === t ? 'pharm-btn--primary' : 'pharm-btn--secondary'
              }`}
              onClick={() => setTypeFilter(t)}
            >
              {t === 'all' ? 'All Types' : t}
            </button>
          ))}
        </div>
      </div>

      {/* ── Adjustments Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Audit ID</th>
                  <th>Date & Time</th>
                  <th>Medicine Name</th>
                  <th>Batch Lot #</th>
                  <th>Adjustment Type</th>
                  <th style={{ textAlign: 'right' }}>Quantity</th>
                  <th style={{ textAlign: 'right' }}>Balance</th>
                  <th>Logged By</th>
                  <th>Audit Reason</th>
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
                      <p style={{ margin: 0, fontWeight: 600 }}>Loading adjustment records...</p>
                    </td>
                  </tr>
                ) : adjustments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      style={{
                        textAlign: 'center',
                        padding: '3rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <SlidersHorizontal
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
                        No stock adjustments recorded
                      </div>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.825rem' }}>
                        Physical stock count corrections and variance audits will appear here.
                      </p>
                    </td>
                  </tr>
                ) : (
                  adjustments.map((a) => {
                    const isPositive = a.quantity && a.quantity.toString().startsWith('+');
                    return (
                      <tr key={a.id}>
                        <td>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              color: '#0891b2',
                              fontSize: '0.8rem',
                            }}
                          >
                            {a.id}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.825rem', whiteSpace: 'nowrap' }}>
                          {a.date || '—'}
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                            {a.medicineName}
                          </div>
                        </td>
                        <td>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontSize: '0.8rem',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {a.batchNumber || 'General Warehouse'}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`pharm-badge ${
                              isPositive ? 'pharm-badge--success' : 'pharm-badge--warning'
                            }`}
                          >
                            {a.adjustmentType}
                          </span>
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontWeight: 800,
                            color: isPositive ? '#059669' : '#dc2626',
                          }}
                        >
                          {a.quantity}
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '0.825rem' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {a.previousQuantity !== undefined ? a.previousQuantity : '—'}
                          </span>
                          <span style={{ margin: '0 0.25rem', color: 'var(--text-muted)' }}>
                            &rarr;
                          </span>
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {a.resultingQuantity !== undefined ? a.resultingQuantity : '—'}
                          </strong>
                        </td>
                        <td style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                          {a.updatedBy || 'Staff Pharmacist'}
                        </td>
                        <td
                          style={{
                            fontSize: '0.825rem',
                            color: 'var(--text-secondary)',
                            maxWidth: '240px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={a.reason}
                        >
                          {a.reason}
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

      {/* ── Record Stock Adjustment Modal ── */}
      {showModal && (
        <div className="pharm-modal-overlay">
          <div
            className="pharm-modal-card"
            style={{ maxWidth: '540px', width: '95%' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="adj-modal-title"
          >
            <div className="pharm-modal-header">
              <h3 id="adj-modal-title" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
                Record Audited Stock Adjustment
              </h3>
              <button
                type="button"
                className="pharm-modal-close"
                onClick={() => {
                  setShowModal(false);
                  setPendingPayload(null);
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Confirmation Dialog Overlay */}
            {pendingPayload ? (
              <div style={{ padding: '1.25rem' }}>
                <div
                  style={{
                    padding: '1rem',
                    background: '#fef3c7',
                    border: '1px solid #f59e0b',
                    borderRadius: '8px',
                    color: '#92400e',
                    marginBottom: '1.25rem',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.75rem',
                  }}
                >
                  <AlertTriangle size={22} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.95rem' }}>
                      Consequential Inventory Adjustment Warning
                    </strong>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.825rem' }}>
                      You are about to deduct {Math.abs(pendingPayload.quantity)} units from{' '}
                      <strong>{selectedMed?.name}</strong> due to: "{pendingPayload.reason}".
                      This will permanently modify warehouse balances and cannot be undone without a counter-audit.
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                  <button
                    type="button"
                    className="pharm-btn pharm-btn--secondary"
                    onClick={() => setPendingPayload(null)}
                    disabled={submitting}
                  >
                    Back to Edit
                  </button>
                  <button
                    type="button"
                    className="pharm-btn pharm-btn--danger"
                    onClick={() => executeAdjustment(pendingPayload)}
                    disabled={submitting}
                  >
                    {submitting ? 'Committing...' : 'Yes, Confirm Adjustment'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleFormSubmit}>
                <div className="pharm-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {formError && (
                    <div
                      style={{
                        padding: '0.75rem',
                        background: '#fee2e2',
                        color: '#b91c1c',
                        borderRadius: '6px',
                        fontSize: '0.825rem',
                      }}
                    >
                      {formError}
                    </div>
                  )}

                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Formulary Medicine *</label>
                    <select
                      className="pharm-form-input"
                      value={selectedMedId}
                      onChange={(e) => {
                        setSelectedMedId(e.target.value);
                        setBatchNumber('');
                      }}
                      required
                    >
                      {medicines.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.strength}) &bull; Stock: {m.totalStock || 0}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedMed && (
                    <div
                      style={{
                        padding: '0.75rem',
                        background: 'var(--bg-surface)',
                        borderRadius: '6px',
                        fontSize: '0.85rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        Available Stock: <strong>{selectedMed.totalStock || 0} units</strong>
                      </div>
                      <div>
                        Reorder Buffer: <strong>{selectedMed.reorderLevel || 30} units</strong>
                      </div>
                    </div>
                  )}

                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Batch Lot (Optional)</label>
                    <select
                      className="pharm-form-input"
                      value={batchNumber}
                      onChange={(e) => setBatchNumber(e.target.value)}
                    >
                      <option value="">General Warehouse Shelf (No Specific Batch)</option>
                      {selectedMedBatches.map((b) => (
                        <option key={b.batchNumber} value={b.batchNumber}>
                          {b.batchNumber} &bull; Avail: {b.availableQuantity} &bull; Exp: {b.expiryDate}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Adjustment Type *</label>
                    <select
                      className="pharm-form-input"
                      value={adjType}
                      onChange={(e) => setAdjType(e.target.value)}
                      required
                    >
                      <option value="Correction">Physical Count Discrepancy Correction (-)</option>
                      <option value="Stock In">Stock In / Found Surplus (+)</option>
                      <option value="Damaged">Damaged / Broken Packaging (-)</option>
                      <option value="Expired">Expired Stock Discard (-)</option>
                      <option value="Stock Loss">Stock Loss / Shrinkage (-)</option>
                    </select>
                  </div>

                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Quantity Units *</label>
                    <input
                      type="number"
                      min="1"
                      className="pharm-form-input"
                      placeholder="Enter unit amount (e.g. 5)"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      required
                    />
                  </div>

                  <div className="pharm-form-group">
                    <label className="pharm-form-label">Clinical / Operational Reason *</label>
                    <textarea
                      rows={2}
                      className="pharm-form-input"
                      placeholder="Enter detailed reason for regulatory audit logging (min 4 characters)..."
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="pharm-modal-footer">
                  <button
                    type="button"
                    className="pharm-btn pharm-btn--secondary"
                    onClick={() => setShowModal(false)}
                    disabled={submitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="pharm-btn pharm-btn--primary"
                    disabled={submitting}
                  >
                    {submitting ? 'Recording...' : 'Audit & Commit Adjustment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
