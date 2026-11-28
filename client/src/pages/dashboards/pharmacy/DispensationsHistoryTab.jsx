/**
 * Pharmacy — Dispensing History & Audit Ledger Tab
 * 
 * Historical records of all medication dispensations:
 * - Search by Transaction ID, Prescription ID, Patient Name/ID, Doctor, Pharmacist, or Drug name
 * - Date preset filters (All, Today, Last 7 Days, Last 30 Days) and status filter
 * - Complete itemized batch, quantity, and unit price details
 * - Printable clinical receipt preview
 */

import { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Search,
  RefreshCw,
  Printer,
  Calendar,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function DispensationsHistoryTab() {
  const [dispensations, setDispensations] = useState([]);
  const [summary, setSummary] = useState({
    totalDispensations: 0,
    todayDispensations: 0,
    totalUnitsDispensed: 0,
    totalDispensedValue: 0,
  });
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const fetchDispensations = useCallback((page = 1) => {
    setLoading(true);
    setError('');

    const params = {
      page,
      limit: pagination.limit || 15,
      search: search.trim() || undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
    };

    if (dateFilter === 'today') {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      params.startDate = todayStart.toISOString();
    } else if (dateFilter === 'week') {
      const weekStart = new Date(Date.now() - 7 * 24 * 3600 * 1000);
      params.startDate = weekStart.toISOString();
    } else if (dateFilter === 'month') {
      const monthStart = new Date(Date.now() - 30 * 24 * 3600 * 1000);
      params.startDate = monthStart.toISOString();
    }

    pharmacyService.getDispensations(params)
      .then((res) => {
        const payload = res.data?.dispensations ? res.data : res;
        const list = payload.dispensations || payload.data?.dispensations || [];
        setDispensations(Array.isArray(list) ? list : []);
        if (payload.summary) setSummary(payload.summary);
        if (payload.pagination) setPagination(payload.pagination);
      })
      .catch((err) => {
        console.error('Failed to load dispensing history:', err);
        setError('Failed to fetch dispensing history records.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [search, statusFilter, dateFilter, pagination.limit]);

  useEffect(() => {
    fetchDispensations(1);
  }, [fetchDispensations]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchDispensations(1);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="pharm-container" style={{ padding: 0 }}>
      {/* ── Summary Cards ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #0891b2' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>TOTAL DISPENSATIONS</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0891b2', marginTop: '0.25rem' }}>
            {summary.totalDispensations}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Lifetime recorded transactions
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #10b981' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>TODAY'S FULFILLMENTS</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#10b981', marginTop: '0.25rem' }}>
            {summary.todayDispensations}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Completed since midnight
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #6366f1' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>TOTAL UNITS DISPENSED</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#6366f1', marginTop: '0.25rem' }}>
            {summary.totalUnitsDispensed}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Tablets, vials & inhaler units
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1rem', borderLeft: '4px solid #0284c7' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>TOTAL DISPENSED VALUE</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0284c7', marginTop: '0.25rem' }}>
            ₹{summary.totalDispensedValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Invoiced pharmacy inventory
          </div>
        </div>
      </div>

      {/* ── Filter & Search Bar ── */}
      <div className="pharm-filter-bar" style={{ marginBottom: '1.25rem' }}>
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', flex: 1, gap: '0.75rem', flexWrap: 'wrap' }}>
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
              placeholder="Search by Transaction ID (DSP-...), Prescription (RX-...), Patient, Doctor..."
              style={{ paddingLeft: '38px' }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="pharm-btn pharm-btn--primary">
            Search
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Date range filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Calendar size={15} style={{ color: 'var(--text-secondary)' }} />
            <select
              className="pharm-form-select"
              style={{ padding: '0.35rem 0.6rem', fontSize: '0.825rem' }}
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            >
              <option value="all">All Dates</option>
              <option value="today">Today Only</option>
              <option value="week">Past 7 Days</option>
              <option value="month">Past 30 Days</option>
            </select>
          </div>

          {/* Status filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Status:</span>
            <select
              className="pharm-form-select"
              style={{ padding: '0.35rem 0.6rem', fontSize: '0.825rem' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="Completed">Completed</option>
              <option value="Partially Dispensed">Partially Dispensed</option>
            </select>
          </div>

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
          }}
        >
          {error}
        </div>
      )}

      {/* ── Dispensations Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Transaction ID</th>
                  <th>Prescription ID</th>
                  <th>Patient Info</th>
                  <th>Prescribing Doctor</th>
                  <th>Medicines & Batches</th>
                  <th>Total Units</th>
                  <th>Invoiced (₹)</th>
                  <th>Dispensed At</th>
                  <th>Pharmacist</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <RefreshCw size={28} className="rec-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                      <p style={{ margin: 0, fontWeight: 600 }}>Loading dispensing transactions ledger...</p>
                    </td>
                  </tr>
                ) : dispensations.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <FileText size={40} style={{ color: 'var(--border-color)', margin: '0 auto 0.75rem' }} />
                      <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                        No dispensing transactions recorded
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        Dispensed prescriptions and receipts will be cataloged here automatically.
                      </div>
                    </td>
                  </tr>
                ) : (
                  dispensations.map((d) => {
                    const unitsCount = (d.medicines || []).reduce((acc, m) => acc + (m.qty || m.quantity || 0), 0);
                    return (
                      <tr key={d.id || d.dispensingId}>
                        <td style={{ fontWeight: 700, color: '#0891b2', whiteSpace: 'nowrap' }}>
                          {d.dispensingId}
                        </td>
                        <td style={{ fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                          {d.prescriptionId}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{d.patientName}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{d.patientId}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>{d.doctorName}</div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', maxWidth: '240px' }}>
                            {(d.medicines || []).slice(0, 2).map((m, idx) => (
                              <div key={idx} style={{ fontSize: '0.8rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                <span style={{ fontWeight: 600 }}>{m.medicineName || m.name}</span>{' '}
                                <span style={{ color: 'var(--text-secondary)' }}>
                                  ({m.qty || m.quantity}u, {m.batchNumber || m.batch})
                                </span>
                              </div>
                            ))}
                            {(d.medicines || []).length > 2 && (
                              <div style={{ fontSize: '0.72rem', color: '#0891b2', fontWeight: 600 }}>
                                +{(d.medicines || []).length - 2} more item(s)
                              </div>
                            )}
                          </div>
                        </td>
                        <td style={{ fontWeight: 700 }}>{unitsCount}</td>
                        <td style={{ fontWeight: 700, color: '#0f172a' }}>
                          ₹{(d.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {d.dispensedAt ? new Date(d.dispensedAt).toLocaleString() : '—'}
                        </td>
                        <td>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {d.dispensedBy || 'Pharmacist'}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`pharm-badge ${
                              d.status === 'Completed' || d.prescriptionStatus === 'Dispensed'
                                ? 'pharm-badge--success'
                                : 'pharm-badge--warning'
                            }`}
                          >
                            {d.status || 'Completed'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                            onClick={() => setSelectedReceipt(d)}
                            title="View Printable Receipt"
                          >
                            <Printer size={14} />
                            <span>Receipt</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ── Pagination Bar ── */}
          {pagination.totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.85rem 1.25rem',
                borderTop: '1px solid var(--border-color)',
                fontSize: '0.85rem',
                color: 'var(--text-secondary)',
              }}
            >
              <div>
                Showing page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> ({pagination.total} records)
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchDispensations(pagination.page - 1)}
                >
                  <ChevronLeft size={14} />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchDispensations(pagination.page + 1)}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Printable Dispensing Receipt Modal ── */}
      {selectedReceipt && (
        <div className="pharm-modal-overlay" onClick={() => setSelectedReceipt(null)}>
          <div
            className="pharm-modal"
            style={{ maxWidth: '680px', background: '#ffffff', color: '#0f172a' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pharm-modal-header" style={{ borderBottom: '2px solid #0891b2' }}>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0891b2', letterSpacing: '0.05em' }}>
                  CENTRAL PHARMACY DISPENSARY
                </div>
                <h3 className="pharm-modal-title" style={{ fontSize: '1.2rem', marginTop: '0.15rem' }}>
                  Medication Dispensation Receipt
                </h3>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--primary pharm-btn--sm"
                  onClick={handlePrint}
                >
                  <Printer size={15} />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  onClick={() => setSelectedReceipt(null)}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="pharm-modal-body" style={{ padding: '1.5rem' }}>
              {/* Receipt Header Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '1rem',
                  padding: '1rem',
                  background: '#f8fafc',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  marginBottom: '1.25rem',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    Transaction ID
                  </div>
                  <div style={{ fontWeight: 800, color: '#0891b2', fontSize: '1rem' }}>{selectedReceipt.dispensingId}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                    Invoice: <strong>{selectedReceipt.invoiceNumber}</strong>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    Prescription Reference
                  </div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{selectedReceipt.prescriptionId}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                    Date: {selectedReceipt.dispensedAt ? new Date(selectedReceipt.dispensedAt).toLocaleString() : 'Today'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    Patient Identification
                  </div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{selectedReceipt.patientName}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>ID: {selectedReceipt.patientId}</div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    Attending Physician
                  </div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{selectedReceipt.doctorName}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Dispensed By: {selectedReceipt.dispensedBy}
                  </div>
                </div>
              </div>

              {/* Itemized Table */}
              <div className="pharm-table-wrap" style={{ marginBottom: '1.25rem', border: '1px solid #e2e8f0' }}>
                <table className="pharm-table" style={{ fontSize: '0.85rem' }}>
                  <thead style={{ background: '#f1f5f9' }}>
                    <tr>
                      <th>#</th>
                      <th>Medication & Strength</th>
                      <th>Batch No.</th>
                      <th>Expiry</th>
                      <th style={{ textAlign: 'right' }}>Qty</th>
                      <th style={{ textAlign: 'right' }}>Unit Price</th>
                      <th style={{ textAlign: 'right' }}>Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedReceipt.medicines || []).map((m, idx) => (
                      <tr key={idx}>
                        <td>{idx + 1}</td>
                        <td style={{ fontWeight: 700, color: '#0f172a' }}>
                          {m.medicineName || m.name}
                          {m.strength ? ` (${m.strength})` : ''}
                        </td>
                        <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{m.batchNumber || m.batch}</td>
                        <td style={{ fontSize: '0.8rem', color: '#64748b' }}>{m.expiryDate || '—'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{m.qty || m.quantity}</td>
                        <td style={{ textAlign: 'right' }}>₹{Number(m.unitPrice || 0).toFixed(2)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>₹{Number(m.total || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Financial Totals */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.5rem' }}>
                <div style={{ width: '240px', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#64748b' }}>
                    <span>Subtotal:</span>
                    <span>₹{Number(selectedReceipt.totalAmount || 0).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#64748b' }}>
                    <span>Pharmacy Tax (0%):</span>
                    <span>₹0.00</span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '1.05rem',
                      fontWeight: 800,
                      color: '#0891b2',
                      borderTop: '2px solid #e2e8f0',
                      paddingTop: '0.5rem',
                    }}
                  >
                    <span>Grand Total:</span>
                    <span>₹{Number(selectedReceipt.totalAmount || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Signatures & Notes */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '2rem',
                  paddingTop: '1rem',
                  borderTop: '1px dashed #cbd5e1',
                  fontSize: '0.78rem',
                  color: '#64748b',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '0.2rem' }}>Compliance Verification:</div>
                  <div>Batch integrity, FEFO shelf-life, and clinical dosage guidelines verified prior to handover.</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ height: '36px' }}></div>
                  <div style={{ borderTop: '1px solid #94a3b8', display: 'inline-block', minWidth: '180px', paddingTop: '0.25rem' }}>
                    Authorized Pharmacist Signature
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
                onClick={handlePrint}
              >
                <Printer size={15} />
                <span>Print Copy</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
