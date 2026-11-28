/**
 * Prescriptions Processing Tab
 * 
 * Pharmacist clinical prescription review and validation queue:
 * - Multi-status filtering (All, Pending, Partially Dispensed, Dispensed, Awaiting Clarification, Cancelled)
 * - Real-time usable stock availability checks and shortage warnings
 * - In-depth clinical review modal with patient allergies, dosages, routes, and remaining quantities
 * - Doctor Clarification Request workflow
 * - Direct transition into the Dispensing workstation
 */

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Pill,
  Search,
  RefreshCw,
  Eye,
  CheckCircle2,
  X,
  AlertCircle,
  AlertTriangle,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Send,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function PrescriptionsTab({ onNavigateTab, onSelectPrescription, onDataRefreshed }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('q') || '';
  const [prescriptions, setPrescriptions] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(urlSearch);
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedRx, setSelectedRx] = useState(null);

  // Clarification Modal State
  const [clarifyRx, setClarifyRx] = useState(null);
  const [clarificationNotes, setClarificationNotes] = useState('');
  const [clarifying, setClarifying] = useState(false);
  const [clarifySuccess, setClarifySuccess] = useState('');

  const fetchPrescriptions = useCallback((searchOverride, pageNum = 1) => {
    setLoading(true);
    setError('');
    const query = typeof searchOverride === 'string' ? searchOverride : (urlSearch || search);

    pharmacyService
      .getPrescriptions({
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: query.trim() || undefined,
        page: pageNum,
        limit: 15,
      })
      .then((res) => {
        const payload = res.data?.prescriptions ? res.data : res;
        const list = payload.prescriptions || payload.data?.prescriptions || [];
        setPrescriptions(Array.isArray(list) ? list : []);
        if (payload.pagination) setPagination(payload.pagination);
        if (payload.summary && onDataRefreshed) {
          onDataRefreshed(payload.summary);
        }
      })
      .catch((err) => {
        console.error('Failed to load prescriptions queue:', err);
        setError('Failed to fetch clinical prescriptions queue.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [search, statusFilter, urlSearch, onDataRefreshed]);

  useEffect(() => {
    fetchPrescriptions(urlSearch || search, 1);
  }, [fetchPrescriptions, urlSearch, search, statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (search) next.set('q', search);
      else next.delete('q');
      return next;
    });
    fetchPrescriptions(search, 1);
  };

  const handleClarifySubmit = (e) => {
    e.preventDefault();
    if (!clarifyRx || !clarificationNotes.trim()) return;

    setClarifying(true);
    pharmacyService
      .requestPrescriptionClarification(clarifyRx.id || clarifyRx.prescriptionId, {
        notes: clarificationNotes.trim(),
      })
      .then(() => {
        setClarifySuccess('Clarification inquiry logged with attending physician.');
        setTimeout(() => {
          setClarifySuccess('');
          setClarifyRx(null);
          setClarificationNotes('');
          fetchPrescriptions();
        }, 1200);
      })
      .catch((err) => {
        console.error('Failed to request clarification:', err);
        setError(err.response?.data?.message || 'Failed to submit clarification request.');
      })
      .finally(() => {
        setClarifying(false);
      });
  };

  const statusOptions = [
    { id: 'all', label: 'All Orders' },
    { id: 'Pending', label: 'Pending' },
    { id: 'Partially Dispensed', label: 'Partially Dispensed' },
    { id: 'Dispensed', label: 'Dispensed' },
    { id: 'Awaiting Clarification', label: 'Awaiting Clarification' },
    { id: 'Cancelled', label: 'Cancelled' },
  ];

  return (
    <div className="pharm-container" style={{ padding: 0 }}>
      {/* ── Search & Filters Bar ── */}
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
              placeholder="Search by Patient Name, ID (HMS-P-...), Prescription ID (RX-...), Doctor, Medicine..."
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
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Status:</span>
          {statusOptions.map((st) => (
            <button
              key={st.id}
              type="button"
              className={`pharm-btn pharm-btn--sm ${
                statusFilter === st.id ? 'pharm-btn--primary' : 'pharm-btn--secondary'
              }`}
              style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
              onClick={() => setStatusFilter(st.id)}
            >
              {st.label}
            </button>
          ))}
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

      {/* ── Prescriptions Listing Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Prescription ID</th>
                  <th>Patient Identification</th>
                  <th>Attending Physician</th>
                  <th>Prescribed Date</th>
                  <th>Prescribed Medicines</th>
                  <th>Inventory Usability</th>
                  <th>Dispensing Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <RefreshCw size={28} className="rec-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                      <p style={{ margin: 0, fontWeight: 600 }}>Loading clinical prescriptions queue...</p>
                    </td>
                  </tr>
                ) : prescriptions.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <Pill size={40} style={{ color: 'var(--border-color)', margin: '0 auto 0.75rem' }} />
                      <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                        No prescriptions found
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        No clinical doctor orders matched your current query or filter criteria.
                      </div>
                    </td>
                  </tr>
                ) : (
                  prescriptions.map((rx) => {
                    const isFullyDispensed = rx.status === 'Dispensed' || rx.status === 'Completed';
                    const isCancelled = rx.status === 'Cancelled' || rx.status === 'Discontinued';
                    const isAwaitingClarification = rx.status === 'Awaiting Clarification';
                    const isPartial = rx.status === 'Partially Dispensed';

                    return (
                      <tr key={rx.id || rx.prescriptionId}>
                        <td style={{ fontWeight: 700, color: '#0891b2', whiteSpace: 'nowrap' }}>
                          {rx.prescriptionId}
                          {rx.priority === 'Stat' && (
                            <span
                              style={{
                                marginLeft: '0.4rem',
                                padding: '0.1rem 0.35rem',
                                background: '#fee2e2',
                                color: '#b91c1c',
                                borderRadius: '4px',
                                fontSize: '0.65rem',
                                fontWeight: 800,
                              }}
                            >
                              STAT
                            </span>
                          )}
                          {rx.priority === 'Urgent' && (
                            <span
                              style={{
                                marginLeft: '0.4rem',
                                padding: '0.1rem 0.35rem',
                                background: '#fef3c7',
                                color: '#b45309',
                                borderRadius: '4px',
                                fontSize: '0.65rem',
                                fontWeight: 800,
                              }}
                            >
                              URGENT
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                            {rx.patientName || rx.patient}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            ID: {rx.patientId} {rx.patientAge ? `• ${rx.patientAge}` : ''} {rx.patientGender ? `• ${rx.patientGender}` : ''}
                          </div>
                          {rx.allergies && rx.allergies !== 'None' && rx.allergies !== 'None reported' && rx.allergies !== 'None recorded' && (
                            <div style={{ fontSize: '0.7rem', color: '#b91c1c', fontWeight: 600, marginTop: '0.1rem' }}>
                              ⚠️ Allergy: {rx.allergies}
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                            {rx.doctorName || rx.doctor}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            {rx.doctorSpecialization || rx.department || 'Clinical Medicine'}
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '0.825rem' }}>
                          {rx.date || 'Today'}
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                            {(rx.medications || []).slice(0, 2).map((m, idx) => (
                              <div key={idx} style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                                <span style={{ fontWeight: 600 }}>{m.name || m.medicineName}</span>{' '}
                                <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>
                                  ({m.dosage}) • {m.remainingQty !== undefined ? `${m.remainingQty} left` : `${m.prescribedQty}u`}
                                </span>
                              </div>
                            ))}
                            {(rx.medications || []).length > 2 && (
                              <div style={{ fontSize: '0.72rem', color: '#0891b2', fontWeight: 600 }}>
                                +{(rx.medications || []).length - 2} more item(s)
                              </div>
                            )}
                          </div>
                        </td>
                        <td>
                          {rx.hasStockShortage ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                padding: '0.2rem 0.5rem',
                                background: '#fee2e2',
                                color: '#b91c1c',
                                borderRadius: '6px',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                              }}
                            >
                              <AlertCircle size={13} />
                              <span>Shortage</span>
                            </span>
                          ) : rx.hasLowStockAlert ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                padding: '0.2rem 0.5rem',
                                background: '#fef3c7',
                                color: '#b45309',
                                borderRadius: '6px',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                              }}
                            >
                              <AlertTriangle size={13} />
                              <span>Low Stock Alert</span>
                            </span>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                padding: '0.2rem 0.5rem',
                                background: '#dcfce7',
                                color: '#15803d',
                                borderRadius: '6px',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                              }}
                            >
                              <CheckCircle2 size={13} />
                              <span>In Stock</span>
                            </span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`pharm-badge ${
                              isFullyDispensed
                                ? 'pharm-badge--success'
                                : isPartial
                                ? 'pharm-badge--info'
                                : isAwaitingClarification
                                ? 'pharm-badge--warning'
                                : isCancelled
                                ? 'pharm-badge--danger'
                                : 'pharm-badge--warning'
                            }`}
                          >
                            {rx.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                              onClick={() => setSelectedRx(rx)}
                              title="Review Clinical Instructions"
                            >
                              <Eye size={13} />
                              <span>Review</span>
                            </button>

                            {!isFullyDispensed && !isCancelled && (
                              <>
                                <button
                                  type="button"
                                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                                  onClick={() => {
                                    setClarifyRx(rx);
                                    setClarificationNotes(rx.clarificationNotes || '');
                                  }}
                                  title="Request Physician Clarification"
                                >
                                  <HelpCircle size={13} />
                                  <span>Clarify</span>
                                </button>
                                <button
                                  type="button"
                                  className="pharm-btn pharm-btn--primary pharm-btn--sm"
                                  onClick={() => {
                                    if (onSelectPrescription) onSelectPrescription(rx);
                                    if (onNavigateTab) onNavigateTab('dispensing', rx);
                                  }}
                                  title="Open Dispensing Workstation"
                                >
                                  <CheckCircle2 size={13} />
                                  <span>Dispense</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ── Pagination ── */}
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
                Showing page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> ({pagination.total} orders)
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchPrescriptions(search, pagination.page - 1)}
                >
                  <ChevronLeft size={14} />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchPrescriptions(search, pagination.page + 1)}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Detailed Prescription Inspection Modal ── */}
      {selectedRx && (
        <div className="pharm-modal-overlay" onClick={() => setSelectedRx(null)}>
          <div className="pharm-modal" style={{ maxWidth: '800px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0891b2', textTransform: 'uppercase' }}>
                  CLINICAL MEDICATION ORDER REVIEW
                </div>
                <h3 className="pharm-modal-title" style={{ marginTop: '0.15rem' }}>
                  {selectedRx.prescriptionId} — {selectedRx.patientName || selectedRx.patient}
                </h3>
              </div>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setSelectedRx(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="pharm-modal-body">
              {/* Demographics & Safety Alert Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: '1rem',
                  marginBottom: '1rem',
                }}
              >
                <div
                  style={{
                    background: 'var(--bg-hover)',
                    padding: '0.9rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                    Patient Demographics
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                    {selectedRx.patientName || selectedRx.patient}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>ID: {selectedRx.patientId}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Phone: {selectedRx.patientPhone || '—'} • Blood: {selectedRx.patientBloodGroup || '—'}
                  </div>
                </div>

                <div
                  style={{
                    background: 'var(--bg-hover)',
                    padding: '0.9rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                    Attending Physician
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                    {selectedRx.doctorName || selectedRx.doctor}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {selectedRx.doctorSpecialization || selectedRx.department || 'Clinical Care'}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Order Date: {selectedRx.date}</div>
                </div>
              </div>

              {/* Patient Allergies Alert */}
              {selectedRx.allergies &&
                selectedRx.allergies !== 'None' &&
                selectedRx.allergies !== 'None reported' &&
                selectedRx.allergies !== 'None recorded' && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.65rem',
                      padding: '0.75rem 1rem',
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderRadius: '8px',
                      color: '#991b1b',
                      fontSize: '0.85rem',
                      marginBottom: '1rem',
                    }}
                  >
                    <ShieldAlert size={18} style={{ flexShrink: 0 }} />
                    <div>
                      <strong>Patient Known Allergies:</strong> {selectedRx.allergies}. Cross-check formula prior to dispensing.
                    </div>
                  </div>
                )}

              {/* Diagnosis */}
              {selectedRx.diagnosis && (
                <div
                  style={{
                    marginBottom: '1rem',
                    padding: '0.75rem 1rem',
                    background: '#f0f9ff',
                    borderRadius: '8px',
                    border: '1px solid #bae6fd',
                    fontSize: '0.85rem',
                    color: '#0369a1',
                  }}
                >
                  <strong>Physician Clinical Diagnosis:</strong> {selectedRx.diagnosis}
                </div>
              )}

              {/* Clarification Notes if flagged */}
              {selectedRx.clarificationNotes && (
                <div
                  style={{
                    marginBottom: '1rem',
                    padding: '0.75rem 1rem',
                    background: '#fffbeb',
                    borderRadius: '8px',
                    border: '1px solid #fde68a',
                    fontSize: '0.85rem',
                    color: '#92400e',
                  }}
                >
                  <strong>⚠️ Clarification Request Note:</strong> {selectedRx.clarificationNotes}
                  {selectedRx.clarificationRequestedBy && (
                    <span style={{ fontSize: '0.75rem', display: 'block', marginTop: '0.2rem', color: '#b45309' }}>
                      Logged by {selectedRx.clarificationRequestedBy}
                      {selectedRx.clarificationRequestedAt && ` on ${new Date(selectedRx.clarificationRequestedAt).toLocaleString()}`}
                    </span>
                  )}
                </div>
              )}

              {/* Medication Table with Stock & Batch Availability */}
              <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.65rem' }}>
                Prescribed Drug Regimens ({(selectedRx.medications || []).length})
              </h4>
              <div className="pharm-table-wrap" style={{ marginBottom: '1.25rem' }}>
                <table className="pharm-table" style={{ fontSize: '0.825rem' }}>
                  <thead>
                    <tr>
                      <th>Medicine Name</th>
                      <th>Strength</th>
                      <th>Instructions & Route</th>
                      <th style={{ textAlign: 'center' }}>Prescribed</th>
                      <th style={{ textAlign: 'center' }}>Dispensed</th>
                      <th style={{ textAlign: 'center' }}>Remaining</th>
                      <th>Usable Stock</th>
                      <th>Availability</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedRx.medications || []).map((m, i) => {
                      const usable = m.usableStock !== undefined ? m.usableStock : 50;
                      const remaining = m.remainingQty !== undefined ? m.remainingQty : m.prescribedQty || 10;
                      const isShort = usable < remaining;

                      return (
                        <tr key={i}>
                          <td style={{ fontWeight: 700, color: '#0891b2' }}>{m.name || m.medicineName}</td>
                          <td>{m.dosage || m.strength}</td>
                          <td>
                            <div>{m.frequency} • {m.duration}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              {m.route ? `[${m.route}] ` : ''}{m.instructions}
                            </div>
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>{m.prescribedQty}</td>
                          <td style={{ textAlign: 'center', color: '#15803d', fontWeight: 600 }}>{m.dispensedQty || 0}</td>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: remaining > 0 ? '#b45309' : '#64748b' }}>
                            {remaining}
                          </td>
                          <td style={{ fontWeight: 600, color: usable === 0 ? '#b91c1c' : 'inherit' }}>
                            {usable} units
                          </td>
                          <td>
                            {m.availabilityStatus === 'Out of Stock' || usable === 0 ? (
                              <span className="pharm-badge pharm-badge--danger" style={{ fontSize: '0.7rem' }}>
                                Out of Stock
                              </span>
                            ) : isShort ? (
                              <span className="pharm-badge pharm-badge--warning" style={{ fontSize: '0.7rem' }}>
                                Deficit: {m.deficit || (remaining - usable)}
                              </span>
                            ) : (
                              <span className="pharm-badge pharm-badge--success" style={{ fontSize: '0.7rem' }}>
                                Available
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Compliance Guard Notice */}
              <div
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)',
                  background: 'var(--bg-hover)',
                  padding: '0.65rem 0.9rem',
                  borderRadius: '6px',
                  border: '1px dashed #cbd5e1',
                }}
              >
                🔒 <strong>Prescription Integrity:</strong> Pharmacists may not alter prescribed formulas or clinical quantities without documented physician review.
              </div>
            </div>

            <div className="pharm-modal-footer">
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setSelectedRx(null)}
              >
                Close
              </button>

              {selectedRx.status !== 'Cancelled' && (
                <>
                  <button
                    type="button"
                    className="pharm-btn pharm-btn--secondary"
                    onClick={() => {
                      const rx = selectedRx;
                      setSelectedRx(null);
                      setClarifyRx(rx);
                      setClarificationNotes(rx.clarificationNotes || '');
                    }}
                  >
                    <HelpCircle size={15} />
                    <span>Request Doctor Clarification</span>
                  </button>

                  {selectedRx.status !== 'Dispensed' && (
                    <button
                      type="button"
                      className="pharm-btn pharm-btn--primary"
                      onClick={() => {
                        const rx = selectedRx;
                        setSelectedRx(null);
                        if (onSelectPrescription) onSelectPrescription(rx);
                        if (onNavigateTab) onNavigateTab('dispensing', rx);
                      }}
                    >
                      <CheckCircle2 size={16} />
                      <span>Proceed to Dispensing Workstation</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Clarification Inquiry Modal ── */}
      {clarifyRx && (
        <div className="pharm-modal-overlay" onClick={() => setClarifyRx(null)}>
          <div className="pharm-modal" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase' }}>
                  Clinical Inquiry
                </div>
                <h3 className="pharm-modal-title" style={{ marginTop: '0.15rem' }}>
                  Request Doctor Clarification
                </h3>
              </div>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setClarifyRx(null)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleClarifySubmit}>
              <div className="pharm-modal-body">
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                  Log a clinical inquiry for <strong>{clarifyRx.prescriptionId}</strong> prescribed by{' '}
                  <strong>{clarifyRx.doctorName || clarifyRx.doctor}</strong> for{' '}
                  <strong>{clarifyRx.patientName || clarifyRx.patient}</strong>. Order status will be updated to{' '}
                  <span className="pharm-badge pharm-badge--warning">Awaiting Clarification</span>.
                </div>

                {clarifySuccess && (
                  <div
                    style={{
                      padding: '0.75rem',
                      background: '#dcfce7',
                      color: '#15803d',
                      borderRadius: '6px',
                      fontSize: '0.85rem',
                      marginBottom: '1rem',
                    }}
                  >
                    ✓ {clarifySuccess}
                  </div>
                )}

                <label className="pharm-form-label">Pharmacist Clarification Inquiry / Hold Reason:</label>
                <textarea
                  className="pharm-form-input"
                  rows={4}
                  required
                  placeholder="e.g. Dosage frequency conflicts with patient kidney profile; request confirmation of Amoxicillin 625mg BID vs TID..."
                  value={clarificationNotes}
                  onChange={(e) => setClarificationNotes(e.target.value)}
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>

              <div className="pharm-modal-footer">
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setClarifyRx(null)}
                  disabled={clarifying}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--primary"
                  disabled={clarifying || !clarificationNotes.trim()}
                >
                  <Send size={15} />
                  <span>{clarifying ? 'Submitting...' : 'Log Inquiry & Place on Hold'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
