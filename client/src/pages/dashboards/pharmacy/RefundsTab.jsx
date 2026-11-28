/**
 * Refunds & Return Coordination Tab
 * 
 * Manages pharmacy sales refunds:
 * - Refund ledger records (REF-PHARM-...)
 * - Eligibility validation (never refund more than amount paid)
 * - Safe returns coordination with stock restock control
 * - Printable professional refund vouchers
 */

import { useState, useEffect, useCallback } from 'react';
import {
  RotateCcw,
  Search,
  RefreshCw,
  Printer,
  X,
  CheckCircle2,
  AlertCircle,
  DollarSign,
  TrendingDown,
  Plus,
  Package,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function RefundsTab({ onNavigateTab: _onNavigateTab }) {
  const [refunds, setRefunds] = useState([]);
  const [summary, setSummary] = useState({
    totalRefunded: 0,
    refundsCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search & Filter
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [datePreset, setDatePreset] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Modals
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [paidBills, setPaidBills] = useState([]);
  const [loadingBills, setLoadingBills] = useState(false);
  const [selectedBillForRefund, setSelectedBillForRefund] = useState(null);

  // Refund Form State
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('Patient Return / Medication Change');
  const [refundMethod, setRefundMethod] = useState('Cash');
  const [restockStock, setRestockStock] = useState(false);
  const [authorizedBy, setAuthorizedBy] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [refundError, setRefundError] = useState('');

  // Fetch Refunds Ledger
  const fetchRefunds = useCallback(() => {
    setLoading(true);
    setError('');

    let sDate = startDate;
    let eDate = endDate;
    const now = new Date();

    if (datePreset === 'today') {
      sDate = now.toISOString().split('T')[0];
      eDate = sDate;
    } else if (datePreset === 'week') {
      const lastWeek = new Date(now.getTime() - 7 * 86400000);
      sDate = lastWeek.toISOString().split('T')[0];
      eDate = now.toISOString().split('T')[0];
    } else if (datePreset === 'month') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      sDate = firstDay.toISOString().split('T')[0];
      eDate = now.toISOString().split('T')[0];
    }

    const params = {
      search: search.trim() || undefined,
      paymentMethod: methodFilter !== 'all' ? methodFilter : undefined,
      startDate: sDate || undefined,
      endDate: eDate || undefined,
    };

    pharmacyService.getRefunds(params)
      .then((res) => {
        const payload = res.data?.data ? res.data : res;
        const list = Array.isArray(payload.data) ? payload.data : [];
        setRefunds(list);
        if (payload.summary) {
          setSummary(payload.summary);
        } else {
          const tot = list.reduce((s, r) => s + (r.amount || 0), 0);
          setSummary({
            totalRefunded: Number(tot.toFixed(2)),
            refundsCount: list.length,
          });
        }
      })
      .catch((err) => {
        console.error('Failed to load pharmacy refunds:', err);
        setError('Failed to fetch refunds ledger.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [search, methodFilter, datePreset, startDate, endDate]);

  useEffect(() => {
    fetchRefunds();
  }, [fetchRefunds]);

  // Load eligible paid bills for refund modal
  const loadPaidBills = () => {
    setLoadingBills(true);
    setRefundError('');
    pharmacyService.getBills({ limit: 100 })
      .then((res) => {
        const list = res.data?.data || res.data || [];
        // Filter bills that have paidAmount > (refundAmount || 0)
        const eligible = list.filter((b) => {
          const paid = b.paid || b.paidAmount || 0;
          const ref = b.refundAmount || 0;
          return paid > ref && b.paymentStatus !== 'Cancelled';
        });
        setPaidBills(eligible);
        setShowProcessModal(true);
      })
      .catch((err) => {
        console.error('Failed to load eligible bills for refund:', err);
        setError('Failed to load paid bills.');
      })
      .finally(() => {
        setLoadingBills(false);
      });
  };

  const handleSelectBillToRefund = (bill) => {
    setSelectedBillForRefund(bill);
    const paid = bill.paid || bill.paidAmount || 0;
    const prevRef = bill.refundAmount || 0;
    const eligible = Math.max(0, paid - prevRef);
    setRefundAmount(String(eligible.toFixed(2)));
    setRefundReason('Medication changed by physician');
    setRefundMethod('Cash');
    setRestockStock(false);
    setAuthorizedBy('Chief Pharmacist');
    setRefundError('');
  };

  const handleRefundSubmit = (e) => {
    e.preventDefault();
    setRefundError('');
    if (!selectedBillForRefund) return;

    const amt = parseFloat(refundAmount);
    if (isNaN(amt) || amt <= 0) {
      setRefundError('Refund amount must be greater than zero.');
      return;
    }

    const paid = selectedBillForRefund.paid || selectedBillForRefund.paidAmount || 0;
    const prevRef = selectedBillForRefund.refundAmount || 0;
    const eligible = Math.max(0, paid - prevRef);

    if (amt > eligible) {
      setRefundError(`Refund amount cannot exceed eligible paid amount of $${eligible.toFixed(2)}.`);
      return;
    }

    setSubmittingRefund(true);
    pharmacyService.processRefund(selectedBillForRefund.id || selectedBillForRefund.billNumber, {
      amount: amt,
      reason: refundReason.trim(),
      paymentMethod: refundMethod,
      restockItems: restockStock,
      authorizedBy: authorizedBy.trim() || 'Chief Pharmacist',
    })
      .then((res) => {
        setShowProcessModal(false);
        setSelectedBillForRefund(null);
        fetchRefunds();
        const refundData = res.data?.data || res.data;
        if (refundData) {
          setSelectedVoucher({
            refundId: refundData.refundId,
            billNumber: selectedBillForRefund.billNumber,
            patient: selectedBillForRefund.patient,
            amount: amt,
            reason: refundReason,
            paymentMethod: refundMethod,
            restockItems: restockStock,
            authorizedBy: authorizedBy || 'Chief Pharmacist',
            refundedAt: new Date().toISOString(),
          });
        }
      })
      .catch((err) => {
        console.error('Refund processing error:', err);
        setRefundError(err.response?.data?.message || err.message || 'Refund processing failed.');
      })
      .finally(() => {
        setSubmittingRefund(false);
      });
  };

  return (
    <div className="pharm-container" style={{ maxWidth: '1440px', margin: '0 auto' }}>
      {/* ── Header ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">RETURNS & CONCESSIONS</div>
          <h1 className="pharm-header-title">Pharmacy Refunds & Adjustments</h1>
          <p className="pharm-header-subtitle">
            Authorize medication refunds, coordinate returns inventory safely, and audit reversal transactions.
          </p>
        </div>
        <div className="pharm-header-actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--primary"
            onClick={loadPaidBills}
            disabled={loadingBills}
          >
            <Plus size={16} />
            <span>Process New Refund</span>
          </button>
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>TOTAL REFUNDED</span>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(220, 38, 38, 0.1)', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingDown size={20} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#dc2626' }}>
            ${summary.totalRefunded.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Across {summary.refundsCount} authorized reversals
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>AVERAGE REFUND AMOUNT</span>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(8, 145, 178, 0.1)', color: '#0891b2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <DollarSign size={20} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0891b2' }}>
            ${summary.refundsCount > 0 ? (summary.totalRefunded / summary.refundsCount).toFixed(2) : '0.00'}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Per patient reversal transaction
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>STOCK SAFETY RESTOCKS</span>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(5, 150, 105, 0.1)', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Package size={20} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#059669' }}>
            {refunds.filter((r) => r.restockItems).length} Restocked
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Undamaged items returned to usable catalog
          </div>
        </div>
      </div>

      {/* ── Search & Filters ── */}
      <div className="pharm-filter-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flex: 1, minWidth: '280px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
            <Search
              size={18}
              style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }}
            />
            <input
              type="text"
              className="pharm-form-input"
              placeholder="Search refund ID, invoice #, patient, reason..."
              style={{ paddingLeft: '38px' }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="pharm-form-select"
            style={{ width: 'auto' }}
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
          >
            <option value="all">All Refund Tenders</option>
            <option value="Cash">Cash</option>
            <option value="Original Payment Method">Original Method</option>
            <option value="Credit / Debit Card">Credit / Debit Card</option>
            <option value="Store Credit / Voucher">Hospital Credit Note</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {['all', 'today', 'week', 'month', 'custom'].map((preset) => (
            <button
              key={preset}
              type="button"
              className={`pharm-btn pharm-btn--sm ${datePreset === preset ? 'pharm-btn--primary' : 'pharm-btn--secondary'}`}
              onClick={() => setDatePreset(preset)}
            >
              {preset === 'all'
                ? 'All Dates'
                : preset === 'today'
                ? 'Today'
                : preset === 'week'
                ? 'Past 7 Days'
                : preset === 'month'
                ? 'This Month'
                : 'Custom'}
            </button>
          ))}

          {datePreset === 'custom' && (
            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', marginLeft: '0.5rem' }}>
              <input
                type="date"
                className="pharm-form-input"
                style={{ padding: '0.3rem 0.5rem', fontSize: '0.8rem' }}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>to</span>
              <input
                type="date"
                className="pharm-form-input"
                style={{ padding: '0.3rem 0.5rem', fontSize: '0.8rem' }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div style={{ padding: '0.85rem 1rem', background: '#fee2e2', borderRadius: '8px', color: '#b91c1c', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ── Refunds Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Refund ID</th>
                  <th>Original Invoice</th>
                  <th>Patient / Customer</th>
                  <th>Date & Time</th>
                  <th>Refund Amount</th>
                  <th>Reason for Return</th>
                  <th>Tender Method</th>
                  <th>Inventory Restocked?</th>
                  <th>Authorized By</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      <RefreshCw size={28} className="rec-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                      <div style={{ fontWeight: 600 }}>Loading refunds ledger...</div>
                    </td>
                  </tr>
                ) : refunds.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <RotateCcw size={40} style={{ color: 'var(--border-color)', margin: '0 auto 0.75rem' }} />
                      <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>No refund records found</div>
                      <div style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        Process medication reversals or patient returns using the button above.
                      </div>
                    </td>
                  </tr>
                ) : (
                  refunds.map((r, idx) => (
                    <tr key={r.id || r.refundId || idx}>
                      <td style={{ fontWeight: 700, color: '#dc2626' }}>
                        {r.refundId || `REF-PHARM-${idx + 1000}`}
                      </td>
                      <td>
                        <span className="pharm-badge pharm-badge--info">
                          {r.billNumber || r.invoiceNumber}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.patient || 'Customer'}</div>
                      </td>
                      <td style={{ fontSize: '0.85rem' }}>
                        {new Date(r.refundedAt).toLocaleString()}
                      </td>
                      <td>
                        <strong style={{ fontSize: '1rem', color: '#dc2626' }}>
                          ${Number(r.amount || 0).toFixed(2)}
                        </strong>
                      </td>
                      <td style={{ fontSize: '0.825rem', color: 'var(--text-primary)', maxWidth: '200px' }}>
                        {r.reason || 'Medication adjustment'}
                      </td>
                      <td>
                        <span className="pharm-badge pharm-badge--warning">
                          {r.paymentMethod || 'Cash'}
                        </span>
                      </td>
                      <td>
                        {r.restockItems ? (
                          <span className="pharm-badge pharm-badge--success">Restocked</span>
                        ) : (
                          <span className="pharm-badge pharm-badge--secondary">No Restock</span>
                        )}
                      </td>
                      <td style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                        {r.authorizedBy || 'Pharmacist'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                          onClick={() => setSelectedVoucher(r)}
                        >
                          <Printer size={14} />
                          <span>Voucher</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ── Process New Refund Modal ── */}
      {showProcessModal && (
        <div className="pharm-modal-overlay" onClick={() => setShowProcessModal(false)}>
          <div className="pharm-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <h3 className="pharm-modal-title">Authorize Patient Medication Refund</h3>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setShowProcessModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="pharm-modal-body">
              {refundError && (
                <div style={{ padding: '0.75rem 1rem', background: '#fee2e2', borderRadius: '8px', color: '#b91c1c', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertCircle size={16} />
                  <span>{refundError}</span>
                </div>
              )}

              {!selectedBillForRefund ? (
                <div>
                  <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
                    Select Settled Invoice to Refund ({paidBills.length} Available):
                  </div>
                  {paidBills.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                      <CheckCircle2 size={32} style={{ color: '#059669', margin: '0 auto 0.5rem' }} />
                      <div style={{ fontWeight: 600 }}>No paid invoices available for refund.</div>
                    </div>
                  ) : (
                    <div style={{ maxHeight: '280px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                      {paidBills.map((b) => {
                        const paid = b.paid || b.paidAmount || 0;
                        const prevRef = b.refundAmount || 0;
                        const eligible = Math.max(0, paid - prevRef);

                        return (
                          <div
                            key={b.id || b.billNumber}
                            style={{ padding: '0.85rem 1rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', transition: 'background 0.15s' }}
                            onClick={() => handleSelectBillToRefund(b)}
                          >
                            <div>
                              <div style={{ fontWeight: 700, color: '#0891b2' }}>{b.billNumber}</div>
                              <div style={{ fontSize: '0.825rem', color: 'var(--text-primary)' }}>{b.patient}</div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total: ${Number(b.total).toFixed(2)} • Paid: ${Number(paid).toFixed(2)}</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: '1rem', fontWeight: 800, color: '#059669' }}>
                                Eligible: ${eligible.toFixed(2)}
                              </div>
                              <span className="pharm-badge pharm-badge--info" style={{ marginTop: '0.2rem' }}>
                                Select for Refund
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleRefundSubmit}>
                  <div style={{ padding: '0.85rem', background: 'var(--bg-surface)', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>ORIGINAL INVOICE</div>
                        <div style={{ fontWeight: 800, color: '#0891b2', fontSize: '1.05rem' }}>{selectedBillForRefund.billNumber}</div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{selectedBillForRefund.patient}</div>
                      </div>
                      <button
                        type="button"
                        className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                        onClick={() => setSelectedBillForRefund(null)}
                      >
                        Change Invoice
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-color)', fontSize: '0.825rem' }}>
                      <div>
                        <span style={{ color: 'var(--text-secondary)' }}>Paid to Date:</span>
                        <div style={{ fontWeight: 700, color: '#059669' }}>${Number(selectedBillForRefund.paid || selectedBillForRefund.paidAmount || 0).toFixed(2)}</div>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-secondary)' }}>Prev Refunds:</span>
                        <div style={{ fontWeight: 700, color: '#dc2626' }}>${Number(selectedBillForRefund.refundAmount || 0).toFixed(2)}</div>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-secondary)' }}>Eligible Balance:</span>
                        <div style={{ fontWeight: 800, color: '#0891b2' }}>
                          ${Math.max(0, (selectedBillForRefund.paid || selectedBillForRefund.paidAmount || 0) - (selectedBillForRefund.refundAmount || 0)).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', marginBottom: '1rem' }}>
                    <div>
                      <label className="pharm-form-label">Refund Amount ($) *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={Math.max(0, (selectedBillForRefund.paid || selectedBillForRefund.paidAmount || 0) - (selectedBillForRefund.refundAmount || 0))}
                        required
                        className="pharm-form-input"
                        value={refundAmount}
                        onChange={(e) => setRefundAmount(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="pharm-form-label">Refund Method *</label>
                      <select
                        className="pharm-form-select"
                        value={refundMethod}
                        onChange={(e) => setRefundMethod(e.target.value)}
                      >
                        <option value="Cash">Cash Reversal</option>
                        <option value="Original Payment Method">Original Payment Method</option>
                        <option value="Credit / Debit Card">Card Refund (POS)</option>
                        <option value="Store Credit / Voucher">Hospital Credit Note</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <label className="pharm-form-label">Reason for Medication Refund *</label>
                    <input
                      type="text"
                      required
                      className="pharm-form-input"
                      placeholder="e.g. Doctor reduced dosage, patient experienced mild reaction..."
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                    />
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <label className="pharm-form-label">Authorized Pharmacist / Approver *</label>
                    <input
                      type="text"
                      required
                      className="pharm-form-input"
                      placeholder="e.g. Chief Pharmacist / Dr. Medical Officer"
                      value={authorizedBy}
                      onChange={(e) => setAuthorizedBy(e.target.value)}
                    />
                  </div>

                  {/* Stock Safety Toggle */}
                  <div style={{ padding: '0.85rem', background: 'rgba(8, 145, 178, 0.05)', borderRadius: '8px', border: '1px solid rgba(8, 145, 178, 0.2)', marginBottom: '1.25rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', cursor: 'pointer', margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={restockStock}
                        onChange={(e) => setRestockStock(e.target.checked)}
                        style={{ width: '16px', height: '16px', accentColor: '#0891b2' }}
                      />
                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Restock undamaged medications to active inventory (Safety Checked)
                      </span>
                    </label>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginLeft: '1.75rem', marginTop: '0.2rem' }}>
                      Leave unchecked if returned medicines are unsealed, contaminated, or subject to clinical disposal/quarantine.
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="pharm-btn pharm-btn--secondary"
                      onClick={() => setSelectedBillForRefund(null)}
                      disabled={submittingRefund}
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="pharm-btn pharm-btn--danger"
                      disabled={submittingRefund}
                    >
                      {submittingRefund ? (
                        <>
                          <RefreshCw size={16} className="rec-spin" />
                          <span>Authorizing Reversal...</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw size={16} />
                          <span>Authorize Refund & Issue Voucher</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Printable Refund Voucher Modal ── */}
      {selectedVoucher && (
        <div className="pharm-modal-overlay" onClick={() => setSelectedVoucher(null)}>
          <div className="pharm-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <h3 className="pharm-modal-title">Pharmacy Refund Voucher</h3>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setSelectedVoucher(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="pharm-modal-body">
              <div style={{ border: '2px dashed var(--border-color)', borderRadius: '12px', padding: '1.5rem', background: '#ffffff', color: '#0f172a' }}>
                <div style={{ textAlign: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', marginBottom: '1rem' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0891b2' }}>HMS GENERAL HOSPITAL</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>PHARMACY DISPENSING & BILLING DEPARTMENT</div>
                  <div style={{ marginTop: '0.5rem', display: 'inline-block', padding: '0.2rem 0.6rem', background: '#fee2e2', color: '#dc2626', borderRadius: '4px', fontWeight: 700, fontSize: '0.75rem' }}>
                    OFFICIAL PHARMACY REFUND & REVERSAL VOUCHER
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', fontSize: '0.825rem', marginBottom: '1rem' }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Voucher Number:</span>
                    <div style={{ fontWeight: 800, color: '#dc2626' }}>{selectedVoucher.refundId}</div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Authorization Date:</span>
                    <div style={{ fontWeight: 600 }}>{new Date(selectedVoucher.refundedAt).toLocaleString()}</div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Related Invoice:</span>
                    <div style={{ fontWeight: 700, color: '#0891b2' }}>{selectedVoucher.billNumber}</div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Patient / Customer:</span>
                    <div style={{ fontWeight: 700 }}>{selectedVoucher.patient || 'Patient'}</div>
                  </div>
                </div>

                <div style={{ background: '#fef2f2', padding: '1rem', borderRadius: '8px', border: '1px solid #fecaca', marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                    <span>Refund Method:</span>
                    <strong>{selectedVoucher.paymentMethod || 'Cash'}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                    <span>Stock Reversal:</span>
                    <strong>{selectedVoucher.restockItems ? 'Restocked to Inventory' : 'Clinical Quarantine'}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                    <span>Reason:</span>
                    <span style={{ maxWidth: '240px', textAlign: 'right' }}>{selectedVoucher.reason}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.25rem', fontWeight: 900, color: '#dc2626', borderTop: '1px solid #fca5a5', paddingTop: '0.5rem', marginTop: '0.5rem' }}>
                    <span>REFUND AMOUNT:</span>
                    <span>${Number(selectedVoucher.amount || 0).toFixed(2)}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: '1rem', borderTop: '1px dashed #e2e8f0', fontSize: '0.75rem', color: '#64748b' }}>
                  <div>
                    <div>Authorized by: {selectedVoucher.authorizedBy || 'Chief Pharmacist'}</div>
                    <div>Recorded in General Hospital Audit Ledger</div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ borderBottom: '1px solid #94a3b8', width: '120px', height: '30px' }} />
                    <div style={{ marginTop: '0.25rem' }}>Pharmacist Signature</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pharm-modal-footer">
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setSelectedVoucher(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="pharm-btn pharm-btn--primary"
                onClick={() => window.print()}
              >
                <Printer size={16} />
                <span>Print Refund Voucher</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
