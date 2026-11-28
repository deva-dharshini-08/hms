/**
 * Payments Ledger & Collection Workstation Tab
 * 
 * Tracks all pharmacy payments:
 * - Payment receipts (RCPT-PHARM-...)
 * - Real-time tender breakdown: Cash, POS Card, UPI, Insurance
 * - Collect payment against unpaid / partially paid invoices
 * - Printable professional payment receipt vouchers
 */

import { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  Search,
  RefreshCw,
  Printer,
  X,
  CheckCircle2,
  AlertCircle,
  DollarSign,
  TrendingUp,
  Receipt,
  Plus,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function PaymentsTab({ onNavigateTab: _onNavigateTab }) {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({
    totalCollected: 0,
    paymentsCount: 0,
    cashCollections: 0,
    cardCollections: 0,
    upiCollections: 0,
    insuranceCollections: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all');
  const [datePreset, setDatePreset] = useState('all'); // 'today' | 'week' | 'month' | 'all' | 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Modals
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [showCollectModal, setShowCollectModal] = useState(false);
  const [unpaidBills, setUnpaidBills] = useState([]);
  const [loadingBills, setLoadingBills] = useState(false);
  const [selectedBillForPay, setSelectedBillForPay] = useState(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState('Cash');
  const [collectRef, setCollectRef] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [collectError, setCollectError] = useState('');

  // Fetch Payments from API
  const fetchPayments = useCallback(() => {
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
      paymentMethod: paymentMethodFilter !== 'all' ? paymentMethodFilter : undefined,
      startDate: sDate || undefined,
      endDate: eDate || undefined,
    };

    pharmacyService.getPayments(params)
      .then((res) => {
        const payload = res.data?.data ? res.data : res;
        const list = Array.isArray(payload.data) ? payload.data : [];
        setPayments(list);
        if (payload.summary) {
          setSummary(payload.summary);
        } else {
          // Calculate locally if not returned
          const tot = list.reduce((sum, p) => sum + (p.amount || 0), 0);
          setSummary({
            totalCollected: Number(tot.toFixed(2)),
            paymentsCount: list.length,
            cashCollections: Number(list.filter((p) => p.paymentMethod?.toLowerCase().includes('cash')).reduce((s, p) => s + (p.amount || 0), 0).toFixed(2)),
            cardCollections: Number(list.filter((p) => p.paymentMethod?.toLowerCase().includes('card')).reduce((s, p) => s + (p.amount || 0), 0).toFixed(2)),
            upiCollections: Number(list.filter((p) => p.paymentMethod?.toLowerCase().includes('upi')).reduce((s, p) => s + (p.amount || 0), 0).toFixed(2)),
            insuranceCollections: Number(list.filter((p) => p.paymentMethod?.toLowerCase().includes('insurance')).reduce((s, p) => s + (p.amount || 0), 0).toFixed(2)),
          });
        }
      })
      .catch((err) => {
        console.error('Failed to load pharmacy payments:', err);
        setError('Failed to fetch payments ledger.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [search, paymentMethodFilter, datePreset, startDate, endDate]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  // Load Unpaid Bills for Quick Collect Modal
  const loadUnpaidBills = () => {
    setLoadingBills(true);
    setCollectError('');
    pharmacyService.getBills({ limit: 100 })
      .then((res) => {
        const list = res.data?.data || res.data || [];
        const pending = list.filter((b) => (b.outstanding || 0) > 0 && b.paymentStatus !== 'Cancelled');
        setUnpaidBills(pending);
        setShowCollectModal(true);
      })
      .catch((err) => {
        console.error('Failed to load unpaid bills:', err);
        setError('Failed to load pending bills.');
      })
      .finally(() => {
        setLoadingBills(false);
      });
  };

  const handleSelectBillToPay = (bill) => {
    setSelectedBillForPay(bill);
    setCollectAmount(String(bill.outstanding || bill.total || ''));
    setCollectMethod('Cash');
    setCollectRef('');
    setCollectError('');
  };

  const handleCollectSubmit = (e) => {
    e.preventDefault();
    setCollectError('');
    if (!selectedBillForPay) return;

    const amt = parseFloat(collectAmount);
    if (isNaN(amt) || amt <= 0) {
      setCollectError('Payment amount must be greater than zero.');
      return;
    }

    if (amt > selectedBillForPay.outstanding) {
      setCollectError(`Amount cannot exceed remaining balance of $${selectedBillForPay.outstanding.toFixed(2)}.`);
      return;
    }

    setSubmittingPayment(true);
    pharmacyService.collectPayment(selectedBillForPay.id || selectedBillForPay.billNumber, {
      amount: amt,
      paymentMethod: collectMethod,
      transactionId: collectRef.trim() || undefined,
    })
      .then((res) => {
        setShowCollectModal(false);
        setSelectedBillForPay(null);
        fetchPayments();
        // Open receipt for the collected payment
        const newReceipt = res.data?.data || res.data;
        if (newReceipt) {
          setSelectedReceipt({
            receiptNumber: newReceipt.receiptNumber,
            billNumber: selectedBillForPay.billNumber,
            patient: selectedBillForPay.patient,
            amount: amt,
            paymentMethod: collectMethod,
            transactionId: collectRef || 'TXN-COUNTER',
            paidAt: new Date().toISOString(),
            outstanding: Math.max(0, (selectedBillForPay.outstanding || 0) - amt),
          });
        }
      })
      .catch((err) => {
        console.error('Payment collection error:', err);
        setCollectError(err.response?.data?.message || err.message || 'Payment collection failed.');
      })
      .finally(() => {
        setSubmittingPayment(false);
      });
  };

  return (
    <div className="pharm-container" style={{ maxWidth: '1440px', margin: '0 auto' }}>
      {/* ── Header ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">PAYMENT RECONCILIATION</div>
          <h1 className="pharm-header-title">Pharmacy Payments Ledger</h1>
          <p className="pharm-header-subtitle">
            Audit payment receipts, track multi-tender collections, and settle outstanding pharmacy balances.
          </p>
        </div>
        <div className="pharm-header-actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--primary"
            onClick={loadUnpaidBills}
            disabled={loadingBills}
          >
            <Plus size={16} />
            <span>Collect Outstanding Payment</span>
          </button>
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
        <div className="pharm-card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>TOTAL COLLECTED</span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(5, 150, 105, 0.1)', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <DollarSign size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#059669' }}>
            ${summary.totalCollected.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Across {summary.paymentsCount} recorded receipts
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>CASH COLLECTIONS</span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(8, 145, 178, 0.1)', color: '#0891b2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Receipt size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0891b2' }}>
            ${(summary.cashCollections || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Counter physical cash transactions
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>CARD / POS COLLECTIONS</span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(124, 58, 237, 0.1)', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CreditCard size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#7c3aed' }}>
            ${(summary.cardCollections || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Debit / Credit Terminal sales
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>UPI & INSURANCE</span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(217, 119, 6, 0.1)', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#d97706' }}>
            ${((summary.upiCollections || 0) + (summary.insuranceCollections || 0)).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Digital QR codes & Insurance claims
          </div>
        </div>
      </div>

      {/* ── Search & Filters Bar ── */}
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
              placeholder="Search receipt #, invoice #, patient..."
              style={{ paddingLeft: '38px' }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Tender Filter */}
          <select
            className="pharm-form-select"
            style={{ width: 'auto' }}
            value={paymentMethodFilter}
            onChange={(e) => setPaymentMethodFilter(e.target.value)}
          >
            <option value="all">All Payment Tenders</option>
            <option value="Cash">Cash</option>
            <option value="Credit / Debit Card">Credit / Debit Card</option>
            <option value="UPI / QR Code">UPI / QR Code</option>
            <option value="Hospital Health Insurance">Insurance</option>
          </select>
        </div>

        {/* Date Filter Presets */}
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

      {/* ── Payments Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Receipt Number</th>
                  <th>Invoice Number</th>
                  <th>Patient / Customer</th>
                  <th>Payment Date & Time</th>
                  <th>Tender Method</th>
                  <th>Transaction ID</th>
                  <th>Amount Collected</th>
                  <th>Recorded By</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      <RefreshCw size={28} className="rec-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                      <div style={{ fontWeight: 600 }}>Loading payments ledger...</div>
                    </td>
                  </tr>
                ) : payments.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <Receipt size={40} style={{ color: 'var(--border-color)', margin: '0 auto 0.75rem' }} />
                      <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>No payment transactions found</div>
                      <div style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        Transactions will appear when counter payments or prescription settlements are completed.
                      </div>
                    </td>
                  </tr>
                ) : (
                  payments.map((p, idx) => (
                    <tr key={p.id || p.transactionId || idx}>
                      <td style={{ fontWeight: 700, color: '#0891b2' }}>
                        {p.receiptNumber || `RCPT-PHARM-${idx + 1000}`}
                      </td>
                      <td>
                        <span className="pharm-badge pharm-badge--info">
                          {p.billNumber || p.invoiceNumber}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.patient || 'Counter Customer'}</div>
                      </td>
                      <td style={{ fontSize: '0.85rem' }}>
                        {new Date(p.paidAt).toLocaleString()}
                      </td>
                      <td>
                        <span className={`pharm-badge ${
                          p.paymentMethod?.toLowerCase().includes('cash')
                            ? 'pharm-badge--success'
                            : p.paymentMethod?.toLowerCase().includes('card')
                            ? 'pharm-badge--info'
                            : 'pharm-badge--warning'
                        }`}>
                          {p.paymentMethod || 'Cash'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {p.transactionId || '—'}
                      </td>
                      <td>
                        <strong style={{ fontSize: '1rem', color: '#059669' }}>
                          ${Number(p.amount || 0).toFixed(2)}
                        </strong>
                      </td>
                      <td style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                        {p.recordedBy || 'Staff Pharmacist'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                          onClick={() => setSelectedReceipt(p)}
                        >
                          <Printer size={14} />
                          <span>Receipt</span>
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

      {/* ── Collect Outstanding Payment Modal ── */}
      {showCollectModal && (
        <div className="pharm-modal-overlay" onClick={() => setShowCollectModal(false)}>
          <div className="pharm-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <h3 className="pharm-modal-title">Collect Outstanding Pharmacy Payment</h3>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setShowCollectModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="pharm-modal-body">
              {collectError && (
                <div style={{ padding: '0.75rem 1rem', background: '#fee2e2', borderRadius: '8px', color: '#b91c1c', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertCircle size={16} />
                  <span>{collectError}</span>
                </div>
              )}

              {!selectedBillForPay ? (
                <div>
                  <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
                    Select Unpaid or Partially Paid Invoice ({unpaidBills.length} Available):
                  </div>
                  {unpaidBills.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                      <CheckCircle2 size={32} style={{ color: '#059669', margin: '0 auto 0.5rem' }} />
                      <div style={{ fontWeight: 600 }}>All pharmacy invoices are fully settled!</div>
                    </div>
                  ) : (
                    <div style={{ maxHeight: '280px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                      {unpaidBills.map((b) => (
                        <div
                          key={b.id || b.billNumber}
                          style={{ padding: '0.85rem 1rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', transition: 'background 0.15s' }}
                          onClick={() => handleSelectBillToPay(b)}
                        >
                          <div>
                            <div style={{ fontWeight: 700, color: '#0891b2' }}>{b.billNumber}</div>
                            <div style={{ fontSize: '0.825rem', color: 'var(--text-primary)' }}>{b.patient}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Date: {b.date}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '1rem', fontWeight: 800, color: '#dc2626' }}>
                              Due: ${Number(b.outstanding || 0).toFixed(2)}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                              Total: ${Number(b.total || 0).toFixed(2)}
                            </div>
                            <span className="pharm-badge pharm-badge--warning" style={{ marginTop: '0.2rem' }}>
                              Select to Pay
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleCollectSubmit}>
                  <div style={{ padding: '0.85rem', background: 'var(--bg-surface)', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>SELECTED INVOICE</div>
                        <div style={{ fontWeight: 800, color: '#0891b2', fontSize: '1.05rem' }}>{selectedBillForPay.billNumber}</div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{selectedBillForPay.patient}</div>
                      </div>
                      <button
                        type="button"
                        className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                        onClick={() => setSelectedBillForPay(null)}
                      >
                        Change Invoice
                      </button>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-color)' }}>
                      <span>Outstanding Balance:</span>
                      <strong style={{ color: '#dc2626', fontSize: '1.1rem' }}>
                        ${Number(selectedBillForPay.outstanding || 0).toFixed(2)}
                      </strong>
                    </div>
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <label className="pharm-form-label">Payment Amount ($) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={selectedBillForPay.outstanding}
                      required
                      className="pharm-form-input"
                      value={collectAmount}
                      onChange={(e) => setCollectAmount(e.target.value)}
                    />
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <label className="pharm-form-label">Payment Method *</label>
                    <select
                      className="pharm-form-select"
                      value={collectMethod}
                      onChange={(e) => setCollectMethod(e.target.value)}
                    >
                      <option value="Cash">Cash at Counter</option>
                      <option value="Credit / Debit Card">Credit / Debit Card (POS Terminal)</option>
                      <option value="UPI / QR Code">UPI / Digital QR Code</option>
                      <option value="Hospital Health Insurance">Hospital Health Insurance</option>
                    </select>
                  </div>

                  <div style={{ marginBottom: '1.25rem' }}>
                    <label className="pharm-form-label">Transaction Reference / Auth Code (Optional)</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      placeholder="e.g. POS-98124 / UPI-Ref-001"
                      value={collectRef}
                      onChange={(e) => setCollectRef(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="pharm-btn pharm-btn--secondary"
                      onClick={() => setSelectedBillForPay(null)}
                      disabled={submittingPayment}
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="pharm-btn pharm-btn--primary"
                      disabled={submittingPayment}
                    >
                      {submittingPayment ? (
                        <>
                          <RefreshCw size={16} className="rec-spin" />
                          <span>Recording Payment...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={16} />
                          <span>Authorize & Generate Receipt</span>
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

      {/* ── Printable Payment Receipt Modal ── */}
      {selectedReceipt && (
        <div className="pharm-modal-overlay" onClick={() => setSelectedReceipt(null)}>
          <div className="pharm-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <h3 className="pharm-modal-title">Payment Receipt</h3>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setSelectedReceipt(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="pharm-modal-body">
              {/* Receipt Body */}
              <div style={{ border: '2px dashed var(--border-color)', borderRadius: '12px', padding: '1.5rem', background: '#ffffff', color: '#0f172a' }}>
                <div style={{ textAlign: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', marginBottom: '1rem' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0891b2' }}>HMS GENERAL HOSPITAL</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>CENTRAL INPATIENT & OUTPATIENT PHARMACY</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>124 Healthcare Boulevard, Medical District • Tel: +1 (555) 019-2831</div>
                  <div style={{ marginTop: '0.5rem', display: 'inline-block', padding: '0.2rem 0.6rem', background: '#ecfdf5', color: '#059669', borderRadius: '4px', fontWeight: 700, fontSize: '0.75rem' }}>
                    OFFICIAL PHARMACY CASH RECEIPT
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', fontSize: '0.825rem', marginBottom: '1rem' }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Receipt Number:</span>
                    <div style={{ fontWeight: 800 }}>{selectedReceipt.receiptNumber}</div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Date & Time:</span>
                    <div style={{ fontWeight: 600 }}>{new Date(selectedReceipt.paidAt).toLocaleString()}</div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Related Invoice:</span>
                    <div style={{ fontWeight: 700, color: '#0891b2' }}>{selectedReceipt.billNumber || selectedReceipt.invoiceNumber}</div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Patient / Customer:</span>
                    <div style={{ fontWeight: 700 }}>{selectedReceipt.patient || 'Walk-in'}</div>
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                    <span>Payment Tender:</span>
                    <strong>{selectedReceipt.paymentMethod || 'Cash'}</strong>
                  </div>
                  {selectedReceipt.transactionId && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                      <span>Ref / Transaction ID:</span>
                      <code>{selectedReceipt.transactionId}</code>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.2rem', fontWeight: 900, color: '#059669', borderTop: '1px solid #cbd5e1', paddingTop: '0.5rem', marginTop: '0.5rem' }}>
                    <span>AMOUNT RECEIVED:</span>
                    <span>${Number(selectedReceipt.amount || 0).toFixed(2)}</span>
                  </div>
                  {selectedReceipt.outstanding !== undefined && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#dc2626', marginTop: '0.4rem' }}>
                      <span>Remaining Balance:</span>
                      <strong>${Number(selectedReceipt.outstanding).toFixed(2)}</strong>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: '1rem', borderTop: '1px dashed #e2e8f0', fontSize: '0.75rem', color: '#64748b' }}>
                  <div>
                    <div>Cashier: {selectedReceipt.recordedBy || 'Staff Pharmacist'}</div>
                    <div>Computer Generated Receipt • Valid without stamp</div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ borderBottom: '1px solid #94a3b8', width: '120px', height: '30px' }} />
                    <div style={{ marginTop: '0.25rem' }}>Authorized Cashier</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pharm-modal-footer">
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setSelectedReceipt(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="pharm-btn pharm-btn--primary"
                onClick={() => window.print()}
              >
                <Printer size={16} />
                <span>Print Payment Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
