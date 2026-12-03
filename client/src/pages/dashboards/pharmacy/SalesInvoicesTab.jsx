/**
 * Pharmacy — Sales Invoices Tab
 * 
 * Complete sales invoices ledger satisfying Company Requirements:
 * - Search by Invoice #, Patient Name, Patient ID, Prescription ID, or Drug Name
 * - Multi-criteria filters: Payment Status, Payment Method, Date Presets & Custom Range
 * - Live summary KPIs (Total Invoiced, Total Collected, Total Outstanding, Total Refunds)
 * - View Invoice Details Modal with itemized batches, payments, and refunds
 * - Printable Hospital Invoice Modal
 * - Collect Outstanding Payment Modal with receipt generation
 * - Process Refund Modal with reason and inventory restock options
 * - Cancel Unpaid Invoice with audit notes
 */

import { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Search,
  RefreshCw,
  Eye,
  DollarSign,
  Printer,
  RotateCcw,
  Ban,
  X,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function SalesInvoicesTab({ initialSearch = '', initialStatus = 'all', onNavigateSubTab: _onNavigateSubTab }) {
  const [bills, setBills] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Search & Filters
  const [search, setSearch] = useState(initialSearch);
  const [activeSearch, setActiveSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [methodFilter, setMethodFilter] = useState('all');
  const [datePreset, setDatePreset] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [totalPages, setTotalPages] = useState(1);

  // Modals
  const [viewBill, setViewBill] = useState(null);
  const [printBill, setPrintBill] = useState(null);
  const [payModalBill, setPayModalBill] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payTxnId, setPayTxnId] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [processingPay, setProcessingPay] = useState(false);

  // Refund Modal
  const [refundModalBill, setRefundModalBill] = useState(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('Physician altered regimen');
  const [refundMethod, setRefundMethod] = useState('Cash');
  const [restockItems, setRestockItems] = useState(true);
  const [refundNotes, setRefundNotes] = useState('');
  const [processingRefund, setProcessingRefund] = useState(false);

  // Cancel Modal
  const [cancelModalBill, setCancelModalBill] = useState(null);
  const [cancelReason, setCancelReason] = useState('Patient declined medication');
  const [processingCancel, setProcessingCancel] = useState(false);

  const fetchBills = useCallback(() => {
    setLoading(true);
    setError('');

    let sDate = startDate;
    let eDate = endDate;

    if (datePreset === 'today') {
      const today = new Date().toISOString().split('T')[0];
      sDate = today;
      eDate = today;
    } else if (datePreset === 'yesterday') {
      const y = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      sDate = y;
      eDate = y;
    } else if (datePreset === 'week') {
      const w = new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0];
      sDate = w;
      eDate = new Date().toISOString().split('T')[0];
    } else if (datePreset === 'month') {
      const m = new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0];
      sDate = m;
      eDate = new Date().toISOString().split('T')[0];
    }

    const params = {
      search: activeSearch,
      status: statusFilter,
      paymentMethod: methodFilter,
      startDate: sDate,
      endDate: eDate,
      page,
      limit,
    };

    pharmacyService.getBills(params)
      .then((res) => {
        const payload = res.data || {};
        const list = Array.isArray(payload.data) ? payload.data : Array.isArray(payload) ? payload : [];
        setBills(list);
        if (payload.meta?.summary) {
          setSummary(payload.meta.summary);
        }
        if (payload.meta?.totalPages) {
          setTotalPages(payload.meta.totalPages);
        }
      })
      .catch((err) => {
        console.error('Failed to load pharmacy bills:', err);
        setError('Failed to fetch pharmacy sales invoices.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [activeSearch, statusFilter, methodFilter, datePreset, startDate, endDate, page, limit]);

  useEffect(() => {
    fetchBills();
  }, [fetchBills]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setActiveSearch(search);
    setPage(1);
  };

  const handleDatePresetChange = (preset) => {
    setDatePreset(preset);
    setPage(1);
    if (preset !== 'custom') {
      setStartDate('');
      setEndDate('');
    }
  };

  // Payment Collection Handler
  const handleOpenPay = (bill) => {
    setPayModalBill(bill);
    setPayAmount(bill.outstanding > 0 ? String(bill.outstanding) : String(bill.total));
    setPayMethod('Cash');
    setPayTxnId('');
    setPayNotes('');
    setError('');
  };

  const handlePaySubmit = (e) => {
    e.preventDefault();
    if (!payModalBill) return;

    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) {
      setError('Please enter a valid payment amount greater than zero.');
      return;
    }

    if (amt > payModalBill.outstanding + 0.01) {
      setError(`Payment cannot exceed outstanding balance of $${Number(payModalBill.outstanding).toFixed(2)}.`);
      return;
    }

    setProcessingPay(true);
    setError('');

    pharmacyService.collectPayment(payModalBill.id || payModalBill.billNumber, {
      amount: amt,
      paymentMethod: payMethod,
      transactionId: payTxnId,
      notes: payNotes,
    })
      .then((res) => {
        const payData = res?.data?.data || res?.data || {};
        const rcpt = payData?.receiptNumber || 'RCPT-PHARM-CONFIRMED';
        setSuccessMsg(`Payment of $${amt.toFixed(2)} collected successfully (Receipt #${rcpt}).`);
        setPayModalBill(null);
        fetchBills();
      })
      .catch((err) => {
        setError(err.response?.data?.message || err.message || 'Payment collection failed.');
      })
      .finally(() => {
        setProcessingPay(false);
      });
  };

  // Refund Handler
  const handleOpenRefund = (bill) => {
    setRefundModalBill(bill);
    const eligible = (bill.paidAmount || bill.paid || 0) - (bill.refundAmount || 0);
    setRefundAmount(eligible > 0 ? String(eligible) : '0.00');
    setRefundReason('Physician altered regimen');
    setRefundMethod('Cash');
    setRestockItems(true);
    setRefundNotes('');
    setError('');
  };

  const handleRefundSubmit = (e) => {
    e.preventDefault();
    if (!refundModalBill) return;

    const amt = parseFloat(refundAmount);
    if (!amt || amt <= 0) {
      setError('Please enter a valid refund amount.');
      return;
    }

    const eligible = (refundModalBill.paidAmount || refundModalBill.paid || 0) - (refundModalBill.refundAmount || 0);
    if (amt > eligible + 0.01) {
      setError(`Refund amount cannot exceed eligible paid amount of $${eligible.toFixed(2)}.`);
      return;
    }

    setProcessingRefund(true);
    setError('');

    pharmacyService.processRefund(refundModalBill.id || refundModalBill.billNumber, {
      amount: amt,
      reason: refundReason,
      paymentMethod: refundMethod,
      restockItems,
      notes: refundNotes,
    })
      .then((res) => {
        const refData = res?.data?.data || res?.data || {};
        const refId = refData?.refundId || 'REF-CONFIRMED';
        setSuccessMsg(`Refund of $${amt.toFixed(2)} processed successfully (Voucher #${refId}).`);
        setRefundModalBill(null);
        fetchBills();
      })
      .catch((err) => {
        setError(err.response?.data?.message || err.message || 'Refund processing failed.');
      })
      .finally(() => {
        setProcessingRefund(false);
      });
  };

  // Cancellation Handler
  const handleOpenCancel = (bill) => {
    setCancelModalBill(bill);
    setCancelReason('Patient declined medication at counter');
    setError('');
  };

  const handleCancelSubmit = (e) => {
    e.preventDefault();
    if (!cancelModalBill) return;

    setProcessingCancel(true);
    setError('');

    pharmacyService.cancelBill(cancelModalBill.id || cancelModalBill.billNumber, {
      reason: cancelReason,
    })
      .then(() => {
        setSuccessMsg(`Invoice ${cancelModalBill.billNumber} cancelled successfully.`);
        setCancelModalBill(null);
        fetchBills();
      })
      .catch((err) => {
        setError(err.response?.data?.message || err.message || 'Invoice cancellation failed.');
      })
      .finally(() => {
        setProcessingCancel(false);
      });
  };

  const handlePrint = (bill) => {
    setPrintBill(bill);
    setTimeout(() => {
      window.print();
    }, 400);
  };

  return (
    <div className="pharm-container" style={{ gap: '1.25rem' }}>
      {/* ── Summary Ribbon ── */}
      {summary && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
          <div className="pharm-card" style={{ padding: '0.85rem', borderLeft: '4px solid #0891b2' }}>
            <span style={{ fontSize: '0.725rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Filtered Invoices</span>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)' }}>{summary.totalBills}</div>
            <span style={{ fontSize: '0.72rem', color: '#0891b2' }}>Gross: ${Number(summary.totalBilledAmount || 0).toFixed(2)}</span>
          </div>
          <div className="pharm-card" style={{ padding: '0.85rem', borderLeft: '4px solid #059669' }}>
            <span style={{ fontSize: '0.725rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Paid Invoices</span>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#059669' }}>{summary.paidBills}</div>
            <span style={{ fontSize: '0.72rem', color: '#059669' }}>Collected: ${Number(summary.totalCollectedAmount || 0).toFixed(2)}</span>
          </div>
          <div className="pharm-card" style={{ padding: '0.85rem', borderLeft: '4px solid #dc2626' }}>
            <span style={{ fontSize: '0.725rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Outstanding</span>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#dc2626' }}>${Number(summary.totalOutstandingAmount || 0).toFixed(2)}</div>
            <span style={{ fontSize: '0.72rem', color: '#dc2626' }}>{summary.unpaidBills + summary.partiallyPaidBills} bills pending</span>
          </div>
          <div className="pharm-card" style={{ padding: '0.85rem', borderLeft: '4px solid #ea580c' }}>
            <span style={{ fontSize: '0.725rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Refunds</span>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#ea580c' }}>${Number(summary.totalRefundAmount || 0).toFixed(2)}</div>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{summary.refundedBills} refunded orders</span>
          </div>
        </div>
      )}

      {/* ── Search & Filter Controls ── */}
      <div className="pharm-card" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {/* Row 1: Search Form & Date Presets */}
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <form onSubmit={handleSearchSubmit} style={{ display: 'flex', flex: 1, minWidth: '280px', gap: '0.5rem' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={16}
                  style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }}
                />
                <input
                  type="text"
                  className="pharm-form-input"
                  placeholder="Search invoice number, patient name, MRN, Rx ID, or drug name..."
                  style={{ paddingLeft: '36px', fontSize: '0.85rem' }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <button type="submit" className="pharm-btn pharm-btn--primary pharm-btn--sm">
                Search
              </button>
            </form>

            {/* Date Presets */}
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: 'All Dates' },
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'week', label: 'Last 7 Days' },
                { id: 'month', label: 'Last 30 Days' },
                { id: 'custom', label: 'Custom' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`pharm-btn pharm-btn--sm ${datePreset === p.id ? 'pharm-btn--primary' : 'pharm-btn--secondary'}`}
                  style={{ fontSize: '0.775rem', padding: '0.35rem 0.65rem' }}
                  onClick={() => handleDatePresetChange(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            </div>

          {/* Row 2: Status Tabs & Custom Date Inputs */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            {/* Status Pills */}
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: 'All Invoices' },
                { id: 'Paid', label: 'Paid' },
                { id: 'Partially Paid', label: 'Partially Paid' },
                { id: 'Unpaid', label: 'Unpaid / Pending' },
                { id: 'Partially Refunded', label: 'Partially Refunded' },
                { id: 'Refunded', label: 'Refunded' },
                { id: 'Cancelled', label: 'Cancelled' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`pharm-btn pharm-btn--sm ${statusFilter === st.id ? 'pharm-btn--primary' : 'pharm-btn--secondary'}`}
                  style={{ fontSize: '0.775rem', padding: '0.3rem 0.65rem' }}
                  onClick={() => { setStatusFilter(st.id); setPage(1); }}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Payment Method Selector & Custom Date Inputs */}
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="pharm-form-input"
                style={{ width: '150px', fontSize: '0.775rem', padding: '0.35rem 0.5rem' }}
                value={methodFilter}
                onChange={(e) => { setMethodFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Methods</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="UPI">UPI</option>
                <option value="Net Banking">Net Banking</option>
                <option value="Insurance Claim">Insurance</option>
              </select>

              {datePreset === 'custom' && (
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <input
                    type="date"
                    className="pharm-form-input"
                    style={{ fontSize: '0.775rem', padding: '0.3rem 0.5rem', width: '135px' }}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>to</span>
                  <input
                    type="date"
                    className="pharm-form-input"
                    style={{ fontSize: '0.775rem', padding: '0.3rem 0.5rem', width: '135px' }}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Alerts ── */}
      {error && (
        <div style={{ padding: '0.85rem 1rem', background: '#fee2e2', borderRadius: '8px', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div style={{ padding: '0.85rem 1rem', background: '#dcfce7', borderRadius: '8px', color: '#15803d', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* ── Invoices Ledger Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table" style={{ fontSize: '0.825rem' }}>
              <thead>
                <tr>
                  <th>Invoice Number</th>
                  <th>Patient Details</th>
                  <th>Date & Time</th>
                  <th>Prescription / Ref</th>
                  <th>Items</th>
                  <th>Subtotal</th>
                  <th>Discount</th>
                  <th>Tax</th>
                  <th>Grand Total</th>
                  <th>Paid</th>
                  <th>Outstanding</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={13} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <RefreshCw size={26} className="rec-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                      <p style={{ margin: 0, fontWeight: 600 }}>Loading sales & pharmacy invoices...</p>
                    </td>
                  </tr>
                ) : bills.length === 0 ? (
                  <tr>
                    <td colSpan={13} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <FileText size={38} style={{ color: 'var(--border-color)', margin: '0 auto 0.75rem' }} />
                      <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>No sales invoices match the criteria</div>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem' }}>Try clearing filters or search terms</p>
                    </td>
                  </tr>
                ) : (
                  bills.map((b) => (
                    <tr key={b.id || b.billNumber}>
                      {/* Invoice Number */}
                      <td style={{ fontWeight: 700, color: '#0891b2' }}>
                        {b.billNumber || b.invoiceNumber}
                      </td>

                      {/* Patient */}
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{b.patient || b.patientName}</div>
                        {b.patientId && (
                          <span style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>ID: {b.patientId}</span>
                        )}
                      </td>

                      {/* Date */}
                      <td>
                        <div>{b.date}</div>
                        {b.billDate && (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            {new Date(b.billDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </td>

                      {/* Prescription Reference */}
                      <td>
                        {b.prescriptionId ? (
                          <span className="pharm-badge pharm-badge--info" style={{ fontSize: '0.725rem' }}>
                            {b.prescriptionId}
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>Counter Sale</span>
                        )}
                      </td>

                      {/* Items Count */}
                      <td>
                        <span className="pharm-badge pharm-badge--neutral">
                          {b.itemsCount || (b.items ? b.items.length : 1)} items
                        </span>
                      </td>

                      {/* Subtotal */}
                      <td>${Number(b.subtotal || 0).toFixed(2)}</td>

                      {/* Discount */}
                      <td style={{ color: b.discount > 0 ? '#b45309' : 'var(--text-secondary)' }}>
                        {b.discount > 0 ? `-$${Number(b.discount).toFixed(2)}` : '$0.00'}
                      </td>

                      {/* Tax */}
                      <td style={{ color: 'var(--text-secondary)' }}>${Number(b.tax || 0).toFixed(2)}</td>

                      {/* Grand Total */}
                      <td>
                        <strong style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                          ${Number(b.total || b.netAmount || 0).toFixed(2)}
                        </strong>
                      </td>

                      {/* Paid */}
                      <td style={{ color: '#059669', fontWeight: 600 }}>
                        ${Number(b.paid || b.paidAmount || 0).toFixed(2)}
                      </td>

                      {/* Outstanding */}
                      <td style={{ color: b.outstanding > 0 ? '#dc2626' : 'var(--text-secondary)', fontWeight: b.outstanding > 0 ? 700 : 400 }}>
                        ${Number(b.outstanding || 0).toFixed(2)}
                      </td>

                      {/* Status */}
                      <td>
                        <span
                          className={`pharm-badge ${
                            b.paymentStatus === 'Paid'
                              ? 'pharm-badge--success'
                              : b.paymentStatus === 'Partially Paid'
                              ? 'pharm-badge--warning'
                              : b.paymentStatus === 'Partially Refunded'
                              ? 'pharm-badge--info'
                              : b.paymentStatus === 'Refunded'
                              ? 'pharm-badge--neutral'
                              : b.paymentStatus === 'Cancelled'
                              ? 'pharm-badge--danger'
                              : 'pharm-badge--danger'
                          }`}
                        >
                          {b.paymentStatus}
                        </span>
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                            onClick={() => setViewBill(b)}
                            title="View Invoice Breakdown"
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            type="button"
                            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                            onClick={() => handlePrint(b)}
                            title="Print Official Invoice"
                          >
                            <Printer size={13} />
                          </button>
                          {b.paymentStatus !== 'Paid' && b.paymentStatus !== 'Cancelled' && (
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--primary pharm-btn--sm"
                              onClick={() => handleOpenPay(b)}
                              title="Collect Payment"
                            >
                              <DollarSign size={13} />
                              <span>Collect</span>
                            </button>
                          )}
                          {(b.paymentStatus === 'Paid' || b.paymentStatus === 'Partially Paid' || b.paymentStatus === 'Partially Refunded') && (
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                              onClick={() => handleOpenRefund(b)}
                              title="Process Refund"
                            >
                              <RotateCcw size={13} />
                            </button>
                          )}
                          {(b.paymentStatus === 'Unpaid' || b.paymentStatus === 'Pending') && (
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                              onClick={() => handleOpenCancel(b)}
                              title="Cancel Invoice"
                              style={{ color: '#dc2626' }}
                            >
                              <Ban size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div style={{ padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Page {page} of {totalPages}
            </span>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── MODAL 1: Invoice Details Breakdown ── */}
      {viewBill && (
        <div className="pharm-modal-overlay" onClick={() => setViewBill(null)}>
          <div className="pharm-modal" style={{ maxWidth: '720px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                  Pharmacy Sales Invoice
                </div>
                <h3 className="pharm-modal-title">{viewBill.billNumber || viewBill.invoiceNumber}</h3>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  onClick={() => handlePrint(viewBill)}
                >
                  <Printer size={14} />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  onClick={() => setViewBill(null)}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="pharm-modal-body">
              {/* Header Badges Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>PATIENT</div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{viewBill.patient || viewBill.patientName}</div>
                  <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>MRN: {viewBill.patientId || 'Walk-in'} | Tel: {viewBill.patientPhone || 'N/A'}</div>
                </div>
                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>BILL DATE & CREATOR</div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{viewBill.date} {viewBill.billDate ? `(${new Date(viewBill.billDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}</div>
                  <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>Billed by: {viewBill.createdBy || 'Staff Pharmacist'}</div>
                </div>
                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>PRESCRIPTION LINK</div>
                  <div style={{ fontWeight: 600, color: '#0891b2' }}>{viewBill.prescriptionId || 'Retail Counter Sale'}</div>
                  <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>Dispensation: {viewBill.dispensingId || 'Direct Sale'}</div>
                </div>
              </div>

              {/* Line Items Table */}
              <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.6rem' }}>
                Pharmaceutical Line Items ({viewBill.items?.length || 1})
              </h4>
              <div className="pharm-table-wrap" style={{ marginBottom: '1.25rem' }}>
                <table className="pharm-table" style={{ fontSize: '0.825rem' }}>
                  <thead>
                    <tr>
                      <th>Medicine & Formulation</th>
                      <th>Batch</th>
                      <th>Expiry</th>
                      <th style={{ textAlign: 'center' }}>Qty</th>
                      <th style={{ textAlign: 'right' }}>Unit Price</th>
                      <th style={{ textAlign: 'right' }}>Discount</th>
                      <th style={{ textAlign: 'right' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(viewBill.items || []).map((itm, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {itm.medicineName || itm.description}
                          {itm.strength && <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.725rem' }}>{itm.strength}</span>}
                        </td>
                        <td>
                          <span className="pharm-badge pharm-badge--neutral" style={{ fontSize: '0.725rem' }}>
                            {itm.batchNumber || itm.batch || 'Verified'}
                          </span>
                        </td>
                        <td>{itm.expiryDate ? new Date(itm.expiryDate).toLocaleDateString() : 'N/A'}</td>
                        <td style={{ textAlign: 'center', fontWeight: 700 }}>{itm.quantity || itm.qty || 1}</td>
                        <td style={{ textAlign: 'right' }}>${Number(itm.unitPrice || 0).toFixed(2)}</td>
                        <td style={{ textAlign: 'right', color: itm.discount > 0 ? '#b45309' : 'var(--text-secondary)' }}>
                          {itm.discount > 0 ? `-$${Number(itm.discount).toFixed(2)}` : '$0.00'}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>
                          ${Number(itm.total || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Financial Calculation Breakdown */}
              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Gross Subtotal:</span>
                    <span style={{ fontWeight: 600 }}>${Number(viewBill.subtotal || 0).toFixed(2)}</span>
                  </div>
                  {viewBill.discount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#b45309' }}>
                      <span>Discount ({viewBill.discountReason || 'Concession'}):</span>
                      <span style={{ fontWeight: 600 }}>-${Number(viewBill.discount).toFixed(2)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Hospital Tax (5% GST):</span>
                    <span style={{ fontWeight: 600 }}>${Number(viewBill.tax || 0).toFixed(2)}</span>
                  </div>
                  <div style={{ height: '1px', background: 'var(--border-color)', margin: '0.35rem 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.05rem', fontWeight: 800 }}>
                    <span>Net Payable Total:</span>
                    <span style={{ color: 'var(--text-primary)' }}>${Number(viewBill.total || viewBill.netAmount || 0).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669', fontWeight: 700 }}>
                    <span>Amount Paid:</span>
                    <span>${Number(viewBill.paid || viewBill.paidAmount || 0).toFixed(2)}</span>
                  </div>
                  {viewBill.refundAmount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ea580c', fontWeight: 700 }}>
                      <span>Refunded Amount:</span>
                      <span>-${Number(viewBill.refundAmount).toFixed(2)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: viewBill.outstanding > 0 ? '#dc2626' : 'var(--text-secondary)', fontWeight: 800, fontSize: '0.95rem' }}>
                    <span>Outstanding Due:</span>
                    <span>${Number(viewBill.outstanding || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Payment History Audit Ledger */}
              <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                Payment History ({viewBill.paymentHistory?.length || 0})
              </h4>
              {(!viewBill.paymentHistory || viewBill.paymentHistory.length === 0) ? (
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0 0 1rem' }}>No payment receipts recorded for this bill.</p>
              ) : (
                <div className="pharm-table-wrap" style={{ marginBottom: '1.25rem' }}>
                  <table className="pharm-table" style={{ fontSize: '0.785rem' }}>
                    <thead>
                      <tr>
                        <th>Receipt #</th>
                        <th>Date & Time</th>
                        <th>Method</th>
                        <th>Transaction Ref</th>
                        <th>Recorded By</th>
                        <th style={{ textAlign: 'right' }}>Amount Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewBill.paymentHistory.map((p, pIdx) => (
                        <tr key={pIdx}>
                          <td style={{ fontWeight: 700, color: '#0891b2' }}>{p.receiptNumber}</td>
                          <td>{new Date(p.paidAt).toLocaleString()}</td>
                          <td>
                            <span className="pharm-badge pharm-badge--success" style={{ fontSize: '0.725rem' }}>
                              {p.paymentMethod}
                            </span>
                          </td>
                          <td style={{ color: 'var(--text-secondary)' }}>{p.transactionId}</td>
                          <td>{p.recordedBy}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#059669' }}>
                            ${Number(p.amount).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Refund History Audit Ledger */}
              {viewBill.refundHistory && viewBill.refundHistory.length > 0 && (
                <>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#ea580c', marginBottom: '0.5rem' }}>
                    Refund & Return Adjustments ({viewBill.refundHistory.length})
                  </h4>
                  <div className="pharm-table-wrap">
                    <table className="pharm-table" style={{ fontSize: '0.785rem' }}>
                      <thead>
                        <tr>
                          <th>Refund ID</th>
                          <th>Date</th>
                          <th>Reason</th>
                          <th>Method</th>
                          <th>Restocked</th>
                          <th>Processed By</th>
                          <th style={{ textAlign: 'right' }}>Amount Refunded</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewBill.refundHistory.map((r, rIdx) => (
                          <tr key={rIdx}>
                            <td style={{ fontWeight: 700, color: '#ea580c' }}>{r.refundId}</td>
                            <td>{new Date(r.refundedAt).toLocaleString()}</td>
                            <td>{r.reason}</td>
                            <td>{r.paymentMethod}</td>
                            <td>
                              <span className={`pharm-badge ${r.restocked ? 'pharm-badge--success' : 'pharm-badge--neutral'}`} style={{ fontSize: '0.725rem' }}>
                                {r.restocked ? 'Restocked' : 'Discarded'}
                              </span>
                            </td>
                            <td>{r.processedBy}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700, color: '#ea580c' }}>
                              -${Number(r.amount).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="pharm-modal-footer">
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setViewBill(null)}
              >
                Close
              </button>
              {viewBill.paymentStatus !== 'Paid' && viewBill.paymentStatus !== 'Cancelled' && (
                <button
                  type="button"
                  className="pharm-btn pharm-btn--primary"
                  onClick={() => {
                    const b = viewBill;
                    setViewBill(null);
                    handleOpenPay(b);
                  }}
                >
                  <DollarSign size={14} />
                  <span>Collect Payment</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 2: Collect Payment Modal ── */}
      {payModalBill && (
        <div className="pharm-modal-overlay" onClick={() => setPayModalBill(null)}>
          <div className="pharm-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>
                  Cashier Payment Settlement
                </div>
                <h3 className="pharm-modal-title">Collect Payment for {payModalBill.billNumber}</h3>
              </div>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setPayModalBill(null)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handlePaySubmit}>
              <div className="pharm-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Bill Summary Banner */}
                <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Patient:</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{payModalBill.patient || payModalBill.patientName}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Net Invoice Total:</span>
                    <span style={{ fontWeight: 600 }}>${Number(payModalBill.total || payModalBill.netAmount).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Amount Already Paid:</span>
                    <span style={{ color: '#059669', fontWeight: 600 }}>${Number(payModalBill.paid || payModalBill.paidAmount || 0).toFixed(2)}</span>
                  </div>
                  <div style={{ height: '1px', background: 'var(--border-color)', margin: '0.4rem 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem' }}>
                    <span style={{ fontWeight: 700, color: '#dc2626' }}>Remaining Balance Due:</span>
                    <strong style={{ color: '#dc2626', fontSize: '1.1rem' }}>
                      ${Number(payModalBill.outstanding || 0).toFixed(2)}
                    </strong>
                  </div>
                </div>

                {/* Payment Amount Input */}
                <div className="pharm-form-group">
                  <label className="pharm-form-label">
                    Payment Amount to Collect ($) <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={payModalBill.outstanding}
                    className="pharm-form-input"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem' }}>
                    <button
                      type="button"
                      className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                      style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                      onClick={() => setPayAmount(String(payModalBill.outstanding))}
                    >
                      Pay Full (${Number(payModalBill.outstanding).toFixed(2)})
                    </button>
                    {payModalBill.outstanding > 10 && (
                      <button
                        type="button"
                        className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                        style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                        onClick={() => setPayAmount(String((payModalBill.outstanding / 2).toFixed(2)))}
                      >
                        Pay 50% (${(payModalBill.outstanding / 2).toFixed(2)})
                      </button>
                    )}
                  </div>
                </div>

                {/* Tender Method */}
                <div className="pharm-form-group">
                  <label className="pharm-form-label">Payment Method / Tender</label>
                  <select
                    className="pharm-form-input"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                  >
                    <option value="Cash">Cash (Counter POS)</option>
                    <option value="Card">Credit / Debit Card</option>
                    <option value="UPI">UPI / Digital QR</option>
                    <option value="Net Banking">Net Banking / Direct Transfer</option>
                    <option value="Insurance Claim">Insurance Claim Surcharge</option>
                  </select>
                </div>

                {/* Transaction Reference */}
                <div className="pharm-form-group">
                  <label className="pharm-form-label">Transaction / POS Auth Reference</label>
                  <input
                    type="text"
                    className="pharm-form-input"
                    placeholder="e.g. CARD-AUTH-8821 or UPI-RR-192842"
                    value={payTxnId}
                    onChange={(e) => setPayTxnId(e.target.value)}
                  />
                </div>

                {/* Notes */}
                <div className="pharm-form-group">
                  <label className="pharm-form-label">Cashier Receipt Notes</label>
                  <input
                    type="text"
                    className="pharm-form-input"
                    placeholder="e.g. Cleared at Pharmacy Counter 1"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="pharm-modal-footer">
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setPayModalBill(null)}
                  disabled={processingPay}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--primary"
                  disabled={processingPay}
                >
                  {processingPay ? (
                    <>
                      <RefreshCw size={14} className="rec-spin" />
                      <span>Recording Payment...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} />
                      <span>Collect & Print Receipt (${parseFloat(payAmount || 0).toFixed(2)})</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3: Issue Refund Modal ── */}
      {refundModalBill && (
        <div className="pharm-modal-overlay" onClick={() => setRefundModalBill(null)}>
          <div className="pharm-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#ea580c', textTransform: 'uppercase' }}>
                  Reverse Logistics & Billing Adjustment
                </div>
                <h3 className="pharm-modal-title">Issue Refund for {refundModalBill.billNumber}</h3>
              </div>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setRefundModalBill(null)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleRefundSubmit}>
              <div className="pharm-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ background: '#fff7ed', padding: '0.85rem', borderRadius: '8px', border: '1px solid #fed7aa' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    <span style={{ color: '#9a3412' }}>Total Paid by Patient:</span>
                    <strong style={{ color: '#9a3412' }}>${Number(refundModalBill.paid || refundModalBill.paidAmount || 0).toFixed(2)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem', fontSize: '0.85rem' }}>
                    <span style={{ color: '#9a3412' }}>Already Refunded:</span>
                    <span style={{ color: '#ea580c', fontWeight: 600 }}>${Number(refundModalBill.refundAmount || 0).toFixed(2)}</span>
                  </div>
                  <div style={{ height: '1px', background: '#fde68a', margin: '0.4rem 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem' }}>
                    <span style={{ fontWeight: 700, color: '#9a3412' }}>Maximum Eligible Refund:</span>
                    <strong style={{ color: '#9a3412', fontSize: '1.1rem' }}>
                      ${Number((refundModalBill.paidAmount || refundModalBill.paid || 0) - (refundModalBill.refundAmount || 0)).toFixed(2)}
                    </strong>
                  </div>
                </div>

                {/* Refund Amount */}
                <div className="pharm-form-group">
                  <label className="pharm-form-label">Refund Amount ($) <span style={{ color: '#dc2626' }}>*</span></label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={(refundModalBill.paidAmount || refundModalBill.paid || 0) - (refundModalBill.refundAmount || 0)}
                    className="pharm-form-input"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    required
                  />
                </div>

                {/* Reason */}
                <div className="pharm-form-group">
                  <label className="pharm-form-label">Clinical / Billing Refund Reason <span style={{ color: '#dc2626' }}>*</span></label>
                  <select
                    className="pharm-form-input"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    required
                  >
                    <option value="Physician altered regimen">Physician altered regimen</option>
                    <option value="Patient experienced adverse reaction">Patient experienced adverse reaction</option>
                    <option value="Unused sealed medication returned">Unused sealed medication returned</option>
                    <option value="Damaged or defective container">Damaged or defective container</option>
                    <option value="Cashier billing entry error">Cashier billing entry error</option>
                    <option value="Order discontinued prior to discharge">Order discontinued prior to discharge</option>
                  </select>
                </div>

                {/* Refund Tender Method */}
                <div className="pharm-form-group">
                  <label className="pharm-form-label">Refund Payment Method</label>
                  <select
                    className="pharm-form-input"
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value)}
                  >
                    <option value="Cash">Cash Return</option>
                    <option value="Card">Card Account Reversal</option>
                    <option value="UPI">UPI Account Credit</option>
                  </select>
                </div>

                {/* Restock Toggle */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <input
                    type="checkbox"
                    id="restockCheck"
                    checked={restockItems}
                    onChange={(e) => setRestockItems(e.target.checked)}
                    style={{ marginTop: '0.2rem' }}
                  />
                  <div>
                    <label htmlFor="restockCheck" style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                      Restock verified sealed medications to inventory
                    </label>
                    <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      If unchecked, returned drugs will be quarantined for inspection or destruction without adjusting usable stock.
                    </span>
                  </div>
                </div>

                {/* Notes */}
                <div className="pharm-form-group">
                  <label className="pharm-form-label">Supervisor / Pharmacist Notes</label>
                  <input
                    type="text"
                    className="pharm-form-input"
                    placeholder="e.g. Regimen changed by Dr. Jenkins"
                    value={refundNotes}
                    onChange={(e) => setRefundNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="pharm-modal-footer">
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setRefundModalBill(null)}
                  disabled={processingRefund}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn"
                  style={{ background: '#ea580c', color: '#ffffff' }}
                  disabled={processingRefund}
                >
                  {processingRefund ? (
                    <>
                      <RefreshCw size={14} className="rec-spin" />
                      <span>Processing Refund...</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw size={14} />
                      <span>Authorize & Issue Refund (${parseFloat(refundAmount || 0).toFixed(2)})</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 4: Cancel Invoice Modal ── */}
      {cancelModalBill && (
        <div className="pharm-modal-overlay" onClick={() => setCancelModalBill(null)}>
          <div className="pharm-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#dc2626', textTransform: 'uppercase' }}>
                  Void Unpaid Invoice
                </div>
                <h3 className="pharm-modal-title">Cancel {cancelModalBill.billNumber}</h3>
              </div>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setCancelModalBill(null)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCancelSubmit}>
              <div className="pharm-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Are you sure you want to void this unpaid invoice? The transaction will be marked as Cancelled and any allocated inventory will be released.
                </p>

                <div className="pharm-form-group">
                  <label className="pharm-form-label">Cancellation Reason <span style={{ color: '#dc2626' }}>*</span></label>
                  <input
                    type="text"
                    className="pharm-form-input"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="pharm-modal-footer">
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setCancelModalBill(null)}
                  disabled={processingCancel}
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="pharm-btn"
                  style={{ background: '#dc2626', color: '#ffffff' }}
                  disabled={processingCancel}
                >
                  {processingCancel ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── PRINT VIEW: Official Hospital Invoice ── */}
      {printBill && (
        <div className="pharm-print-only" style={{ display: 'none' }}>
          <div style={{ padding: '20px', fontFamily: 'sans-serif', color: '#0f172a' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #0891b2', paddingBottom: '12px', marginBottom: '16px' }}>
              <div>
                <h2 style={{ margin: 0, color: '#0891b2', fontSize: '1.4rem', textTransform: 'uppercase' }}>
                  HMS Central Hospital Pharmacy
                </h2>
                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                  Licensed Dispensary & Retail Pharmacy Dept.
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Tel: +1 (555) 0199 | Reg Lic: PHARM-2026-9812
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                  SALES TAX INVOICE
                </div>
                <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0891b2' }}>
                  {printBill.billNumber || printBill.invoiceNumber}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Date: {printBill.date} {printBill.billDate ? new Date(printBill.billDate).toLocaleTimeString() : ''}
                </div>
              </div>
            </div>

            {/* Patient & Billing Details */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px', marginBottom: '20px', fontSize: '0.85rem' }}>
              <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '6px' }}>
                <strong>PATIENT DETAILS:</strong>
                <div>Name: {printBill.patient || printBill.patientName}</div>
                <div>ID: {printBill.patientId || 'Walk-in'}</div>
                <div>Phone: {printBill.patientPhone || 'N/A'}</div>
              </div>
              <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '6px' }}>
                <strong>CLINICAL ORDER DETAILS:</strong>
                <div>Prescription: {printBill.prescriptionId || 'Retail Counter Sale'}</div>
                <div>Dispensation Ref: {printBill.dispensingId || 'Direct'}</div>
                <div>Payment Status: <strong>{printBill.paymentStatus}</strong></div>
              </div>
            </div>

            {/* Medicines Itemization */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '20px', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                  <th style={{ textAlign: 'left', padding: '8px' }}>#</th>
                  <th style={{ textAlign: 'left', padding: '8px' }}>Description / Formulation</th>
                  <th style={{ textAlign: 'left', padding: '8px' }}>Batch</th>
                  <th style={{ textAlign: 'center', padding: '8px' }}>Qty</th>
                  <th style={{ textAlign: 'right', padding: '8px' }}>Rate</th>
                  <th style={{ textAlign: 'right', padding: '8px' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {(printBill.items || []).map((itm, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '8px' }}>{idx + 1}</td>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{itm.medicineName || itm.description}</td>
                    <td style={{ padding: '8px' }}>{itm.batchNumber || 'N/A'}</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>{itm.quantity || itm.qty || 1}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>${Number(itm.unitPrice || 0).toFixed(2)}</td>
                    <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>${Number(itm.total || 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Financial Summary Box */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '30px' }}>
              <div style={{ width: '280px', fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Gross Subtotal:</span>
                  <span>${Number(printBill.subtotal || 0).toFixed(2)}</span>
                </div>
                {printBill.discount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#b45309' }}>
                    <span>Discount:</span>
                    <span>-${Number(printBill.discount).toFixed(2)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Tax (5% GST):</span>
                  <span>${Number(printBill.tax || 0).toFixed(2)}</span>
                </div>
                <div style={{ height: '2px', background: '#0f172a', margin: '4px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1.05rem' }}>
                  <span>Grand Total:</span>
                  <span>${Number(printBill.total || printBill.netAmount || 0).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669', fontWeight: 700 }}>
                  <span>Amount Paid:</span>
                  <span>${Number(printBill.paid || printBill.paidAmount || 0).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626', fontWeight: 700 }}>
                  <span>Balance Due:</span>
                  <span>${Number(printBill.outstanding || 0).toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Signatures */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '40px', paddingTop: '20px', borderTop: '1px dashed #cbd5e1', fontSize: '0.8rem' }}>
              <div>
                <div>Pharmacist: <strong>{printBill.createdBy || 'Staff Pharmacist'}</strong></div>
                <div style={{ marginTop: '25px', borderTop: '1px solid #94a3b8', width: '160px', textAlign: 'center', paddingTop: '4px' }}>
                  Pharmacist Signature
                </div>
              </div>
              <div>
                <div>Recipient Signature</div>
                <div style={{ marginTop: '25px', borderTop: '1px solid #94a3b8', width: '160px', textAlign: 'center', paddingTop: '4px' }}>
                  Patient / Caregiver
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
