/**
 * Dispensing Workstation Tab
 * 
 * Clinical medication dispensing workstation:
 * - Direct prescription loading with patient demographics & allergy alerts
 * - Usable stock verification against non-expired inventory
 * - FEFO batch allocation with expiry dates and days remaining
 * - Partial dispensing support with remaining balance tracking
 * - Pre-commit validation preventing negative stock or over-dispensing
 * - Immediate printable hospital pharmacy receipt and invoice generation
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Printer,
  X,
  ShieldAlert,
} from 'lucide-react';
import { pharmacyService } from '../../../services/pharmacy.service';

export default function DispensingTab({ activePrescription, onNavigateTab, onDispenseCompleted }) {
  const [prescriptions, setPrescriptions] = useState([]);
  const [batches, setBatches] = useState([]);
  const [selectedRx, setSelectedRx] = useState(null);
  const [dispenseItems, setDispenseItems] = useState([]);
  const [dispensing, setDispensing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [successReceipt, setSuccessReceipt] = useState(null);

  // Setup dispensing rows for an active prescription
  const setupDispensingForRx = useCallback((rx, availableBatches) => {
    setSelectedRx(rx);
    setError('');

    const bList = availableBatches || batches;
    const now = new Date();

    const items = (rx.medications || []).map((med, idx) => {
      const prescribedQty = med.prescribedQty !== undefined ? parseInt(med.prescribedQty, 10) : 10;
      const alreadyDispensed = med.dispensedQty !== undefined ? parseInt(med.dispensedQty, 10) : 0;
      const remainingQty = med.remainingQty !== undefined ? parseInt(med.remainingQty, 10) : Math.max(0, prescribedQty - alreadyDispensed);

      // Find eligible batches matching medicine name
      const medName = med.name || med.medicineName || '';
      const matchingBatches = bList
        .filter((b) => {
          const matchName = b.medicineName?.toLowerCase().includes(medName.toLowerCase().split(' ')[0]) ||
                            medName.toLowerCase().includes(b.medicineName?.toLowerCase() || '');
          if (!matchName) return false;
          const exp = new Date(b.expiryDate);
          return exp >= now && b.status !== 'Expired';
        })
        .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate)); // FEFO earliest expiry first

      const selectedBatch = matchingBatches[0] || null;
      const defaultDispenseQty = remainingQty > 0 ? (selectedBatch ? Math.min(remainingQty, selectedBatch.availableQuantity) : remainingQty) : 0;
      const unitPrice = selectedBatch?.unitCost ? Number((selectedBatch.unitCost * 1.3).toFixed(2)) : (med.unitPrice || 10.0);

      return {
        prescriptionItemId: med.id || `rx-item-${idx}`,
        medicineName: medName,
        strength: med.dosage || med.strength || 'Standard',
        prescribedQty,
        alreadyDispensed,
        remainingQty,
        batchNumber: selectedBatch ? selectedBatch.batchNumber : '',
        availableQty: selectedBatch ? selectedBatch.availableQuantity : 0,
        expiryDate: selectedBatch ? selectedBatch.expiryDate : '',
        batchStatus: selectedBatch ? selectedBatch.status : 'Unavailable',
        eligibleBatches: matchingBatches,
        dispenseQty: defaultDispenseQty,
        unitPrice,
      };
    });

    setDispenseItems(items);
  }, [batches]);

  const loadInitialData = useCallback(() => {
    setLoading(true);
    setError('');
    Promise.all([
      pharmacyService.getPrescriptions({ limit: 50 }),
      pharmacyService.getBatches({ filter: 'all' }),
    ])
      .then(([rxRes, bRes]) => {
        const rxPayload = rxRes.data?.prescriptions ? rxRes.data : rxRes;
        const rxList = rxPayload.prescriptions || rxPayload.data?.prescriptions || [];
        const bPayload = bRes.data?.batches ? bRes.data : bRes;
        const bList = Array.isArray(bPayload.data) ? bPayload.data : (bPayload.batches || bPayload.data?.batches || []);

        const validRxList = (Array.isArray(rxList) ? rxList : []).filter(
          (p) => p.status !== 'Cancelled' && p.status !== 'Discontinued'
        );

        setPrescriptions(validRxList);
        setBatches(Array.isArray(bList) ? bList : []);

        if (activePrescription) {
          const match = validRxList.find(
            (p) => p.id === activePrescription.id || p.prescriptionId === activePrescription.prescriptionId
          );
          setupDispensingForRx(match || activePrescription, bList);
        } else if (validRxList.length > 0) {
          // Default to first pending or partially dispensed prescription
          const candidate = validRxList.find((p) => p.status === 'Pending' || p.status === 'Partially Dispensed') || validRxList[0];
          setupDispensingForRx(candidate, bList);
        }
      })
      .catch((err) => {
        console.error('Failed to initialize dispensing workstation:', err);
        setError('Failed to load active prescriptions and inventory batches.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [activePrescription, setupDispensingForRx]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handlePrescriptionSelect = (e) => {
    const rxId = e.target.value;
    const found = prescriptions.find((p) => p.id === rxId || p.prescriptionId === rxId);
    if (found) {
      setupDispensingForRx(found, batches);
    }
  };

  const handleBatchChange = (index, batchNumber) => {
    const selectedBatch = batches.find((b) => b.batchNumber === batchNumber);
    const updated = [...dispenseItems];
    if (selectedBatch) {
      const remaining = updated[index].remainingQty;
      const newDispenseQty = Math.min(updated[index].dispenseQty || remaining, selectedBatch.availableQuantity);
      updated[index] = {
        ...updated[index],
        batchNumber: selectedBatch.batchNumber,
        availableQty: selectedBatch.availableQuantity,
        expiryDate: selectedBatch.expiryDate,
        batchStatus: selectedBatch.status,
        dispenseQty: newDispenseQty,
        unitPrice: selectedBatch.unitCost ? Number((selectedBatch.unitCost * 1.3).toFixed(2)) : updated[index].unitPrice,
      };
      setDispenseItems(updated);
    }
  };

  const handleQtyChange = (index, val) => {
    const qty = Math.max(0, parseInt(val, 10) || 0);
    const updated = [...dispenseItems];
    updated[index] = {
      ...updated[index],
      dispenseQty: qty,
    };
    setDispenseItems(updated);
  };

  const handleFillRemaining = (index) => {
    const updated = [...dispenseItems];
    const item = updated[index];
    const fillQty = Math.min(item.remainingQty, item.availableQty);
    updated[index] = {
      ...item,
      dispenseQty: fillQty,
    };
    setDispenseItems(updated);
  };

  // Validation before confirmation modal
  const handleReviewDispense = () => {
    setError('');
    if (!selectedRx) {
      setError('Please select an active clinical prescription first.');
      return;
    }
    if (selectedRx.status === 'Cancelled') {
      setError('Cannot dispense a cancelled prescription.');
      return;
    }
    if (dispenseItems.length === 0) {
      setError('No medication items listed in this prescription.');
      return;
    }

    const anyPositive = dispenseItems.some((item) => item.dispenseQty > 0);
    if (!anyPositive) {
      setError('At least one medication item must have a dispensing quantity greater than 0.');
      return;
    }

    for (const item of dispenseItems) {
      if (item.dispenseQty > 0) {
        if (!item.batchNumber) {
          setError(`Please select an available batch for ${item.medicineName}.`);
          return;
        }
        if (item.batchStatus === 'Expired') {
          setError(`Batch ${item.batchNumber} (${item.medicineName}) is EXPIRED! Cannot dispense.`);
          return;
        }
        if (item.dispenseQty > item.availableQty) {
          setError(`Insufficient stock in Batch ${item.batchNumber} for ${item.medicineName}. Requested: ${item.dispenseQty}, Available: ${item.availableQty}.`);
          return;
        }
        if (item.dispenseQty > item.remainingQty) {
          setError(`Dispensing quantity (${item.dispenseQty}) exceeds remaining prescribed quantity (${item.remainingQty}) for ${item.medicineName}.`);
          return;
        }
      }
    }

    setShowConfirmModal(true);
  };

  const handleConfirmDispense = () => {
    setDispensing(true);
    setError('');

    const itemsToDispense = dispenseItems
      .filter((item) => item.dispenseQty > 0)
      .map((item) => ({
        prescriptionItemId: item.prescriptionItemId,
        medicineName: item.medicineName,
        strength: item.strength,
        batchNumber: item.batchNumber,
        quantity: item.dispenseQty,
        unitPrice: item.unitPrice,
      }));

    const payload = {
      prescriptionId: selectedRx.id || selectedRx.prescriptionId,
      patientId: selectedRx.patientId,
      patientName: selectedRx.patientName || selectedRx.patient,
      doctorName: selectedRx.doctorName || selectedRx.doctor,
      items: itemsToDispense,
      notes: `Dispensed accurately via clinical dispensary console for ${selectedRx.patientName || selectedRx.patient}.`,
    };

    pharmacyService
      .dispense(payload)
      .then((res) => {
        setShowConfirmModal(false);
        const receiptData = res.data?.data || res.data;
        setSuccessReceipt(receiptData);
        if (onDispenseCompleted) onDispenseCompleted(receiptData);
        loadInitialData();
      })
      .catch((err) => {
        console.error('Dispensing error:', err);
        setError(err.response?.data?.message || err.message || 'Dispensing transaction failed.');
        setShowConfirmModal(false);
      })
      .finally(() => {
        setDispensing(false);
      });
  };

  // Real-time calculations
  const totalUnitsDispensing = useMemo(
    () => dispenseItems.reduce((acc, item) => acc + (item.dispenseQty || 0), 0),
    [dispenseItems]
  );

  const totalRemainingAfter = useMemo(
    () => dispenseItems.reduce((acc, item) => acc + Math.max(0, item.remainingQty - (item.dispenseQty || 0)), 0),
    [dispenseItems]
  );

  const totalBillAmount = useMemo(
    () => dispenseItems.reduce((acc, item) => acc + (item.dispenseQty || 0) * (item.unitPrice || 0), 0),
    [dispenseItems]
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="pharm-container" style={{ padding: 0 }}>
      {/* ── Error Banner ── */}
      {error && (
        <div
          style={{
            padding: '0.85rem 1rem',
            background: '#fee2e2',
            borderRadius: '8px',
            color: '#b91c1c',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* ── Prescription Selection Card ── */}
      <div className="pharm-card" style={{ marginBottom: '1.25rem', padding: '1.25rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ flex: 1, minWidth: '300px' }}>
            <label className="pharm-form-label" style={{ fontWeight: 700, color: '#0891b2' }}>
              SELECT ACTIVE CLINICAL ORDER TO DISPENSE:
            </label>
            <select
              className="pharm-form-select"
              value={selectedRx?.id || selectedRx?.prescriptionId || ''}
              onChange={handlePrescriptionSelect}
              disabled={loading}
              style={{ fontWeight: 600 }}
            >
              {prescriptions.map((p) => {
                const isPart = p.status === 'Partially Dispensed';
                return (
                  <option key={p.id || p.prescriptionId} value={p.id || p.prescriptionId}>
                    {p.prescriptionId} — {p.patientName || p.patient} (ID: {p.patientId}) [Dr. {p.doctorName || p.doctor}] {isPart ? '— [PARTIAL]' : ''}
                  </option>
                );
              })}
              {prescriptions.length === 0 && (
                <option value="">No pending clinical prescriptions found</option>
              )}
            </select>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <button
              type="button"
              className="pharm-btn pharm-btn--secondary"
              onClick={() => onNavigateTab && onNavigateTab('prescriptions')}
            >
              <span>Back to Queue</span>
            </button>
          </div>
        </div>

        {/* ── Patient Clinical Demographic Banner ── */}
        {selectedRx && (
          <div
            style={{
              marginTop: '1rem',
              padding: '1rem',
              background: 'var(--bg-hover)',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '1rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>
                PATIENT NAME
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                {selectedRx.patientName || selectedRx.patient}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                ID: {selectedRx.patientId} • Age: {selectedRx.patientAge || '—'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>
                ATTENDING DOCTOR
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                {selectedRx.doctorName || selectedRx.doctor}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                {selectedRx.doctorSpecialization || selectedRx.department || 'Clinical Care'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>
                CLINICAL STATUS
              </div>
              <div style={{ marginTop: '0.2rem' }}>
                <span
                  className={`pharm-badge ${
                    selectedRx.status === 'Dispensed'
                      ? 'pharm-badge--success'
                      : selectedRx.status === 'Partially Dispensed'
                      ? 'pharm-badge--info'
                      : 'pharm-badge--warning'
                  }`}
                >
                  {selectedRx.status}
                </span>
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>
                PATIENT ALLERGIES
              </div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  color:
                    selectedRx.allergies &&
                    selectedRx.allergies !== 'None' &&
                    selectedRx.allergies !== 'None reported' &&
                    selectedRx.allergies !== 'None recorded'
                      ? '#b91c1c'
                      : '#15803d',
                }}
              >
                {selectedRx.allergies || 'None reported'}
              </div>
            </div>
          </div>
        )}

        {/* Prominent Allergy Alert Banner */}
        {selectedRx?.allergies &&
          selectedRx.allergies !== 'None' &&
          selectedRx.allergies !== 'None reported' &&
          selectedRx.allergies !== 'None recorded' && (
            <div
              style={{
                marginTop: '0.75rem',
                padding: '0.75rem 1rem',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '8px',
                color: '#991b1b',
                fontSize: '0.825rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <ShieldAlert size={18} style={{ flexShrink: 0 }} />
              <div>
                <strong>CRITICAL ALLERGY ALERT:</strong> Patient has recorded allergy to{' '}
                <strong>{selectedRx.allergies}</strong>. Verify pharmaceutical formula before dispensing.
              </div>
            </div>
          )}
      </div>

      {/* ── Dispensing Medication Regimens Table ── */}
      <div className="pharm-card" style={{ marginBottom: '1.25rem' }}>
        <div
          style={{
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
            Prescribed Items & FEFO Batch Allocation ({dispenseItems.length})
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            First-Expiry, First-Out (FEFO) batches prioritized automatically
          </div>
        </div>

        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Medication & Strength</th>
                  <th style={{ textAlign: 'center' }}>Prescribed</th>
                  <th style={{ textAlign: 'center' }}>Dispensed</th>
                  <th style={{ textAlign: 'center' }}>Remaining</th>
                  <th>Select Batch (FEFO)</th>
                  <th>Batch Expiry</th>
                  <th>Available Stock</th>
                  <th style={{ width: '130px' }}>Dispense Qty</th>
                  <th style={{ textAlign: 'right' }}>Unit Price</th>
                  <th style={{ textAlign: 'right' }}>Line Total (₹)</th>
                </tr>
              </thead>
              <tbody>
                {dispenseItems.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      Select a prescription above to begin dispensing.
                    </td>
                  </tr>
                ) : (
                  dispenseItems.map((item, index) => {
                    const isFullyFulfilled = item.remainingQty === 0;
                    const isExceeding = item.dispenseQty > item.availableQty || item.dispenseQty > item.remainingQty;

                    return (
                      <tr key={index} style={{ opacity: isFullyFulfilled ? 0.7 : 1 }}>
                        <td>
                          <div style={{ fontWeight: 700, color: '#0891b2' }}>{item.medicineName}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{item.strength}</div>
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: 600 }}>{item.prescribedQty}</td>
                        <td style={{ textAlign: 'center', color: '#15803d', fontWeight: 600 }}>
                          {item.alreadyDispensed}
                        </td>
                        <td
                          style={{
                            textAlign: 'center',
                            fontWeight: 700,
                            color: item.remainingQty > 0 ? '#b45309' : '#64748b',
                          }}
                        >
                          {item.remainingQty}
                        </td>
                        <td>
                          {item.eligibleBatches?.length > 0 ? (
                            <select
                              className="pharm-form-select"
                              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem', minWidth: '160px' }}
                              value={item.batchNumber}
                              onChange={(e) => handleBatchChange(index, e.target.value)}
                              disabled={isFullyFulfilled}
                            >
                              {item.eligibleBatches.map((b) => (
                                <option key={b.batchNumber} value={b.batchNumber}>
                                  {b.batchNumber} (Avail: {b.availableQuantity}, Exp: {b.expiryDate})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span style={{ fontSize: '0.8rem', color: '#b91c1c', fontWeight: 700 }}>
                              No usable stock
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                            {item.expiryDate || '—'}
                          </div>
                          {item.batchStatus === 'Expiring Soon' && (
                            <span style={{ fontSize: '0.65rem', color: '#b45309', fontWeight: 700 }}>
                              Expiring Soon
                            </span>
                          )}
                        </td>
                        <td>
                          <div
                            style={{
                              fontWeight: 700,
                              color: item.availableQty === 0 ? '#b91c1c' : item.availableQty < item.remainingQty ? '#b45309' : '#15803d',
                            }}
                          >
                            {item.availableQty} units
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <input
                              type="number"
                              min={0}
                              max={Math.min(item.remainingQty, item.availableQty)}
                              className="pharm-form-input"
                              style={{
                                width: '70px',
                                padding: '0.35rem 0.5rem',
                                textAlign: 'center',
                                fontWeight: 700,
                                borderColor: isExceeding ? '#b91c1c' : undefined,
                              }}
                              value={item.dispenseQty}
                              onChange={(e) => handleQtyChange(index, e.target.value)}
                              disabled={isFullyFulfilled || item.availableQty === 0}
                            />
                            {!isFullyFulfilled && item.availableQty > 0 && item.dispenseQty !== item.remainingQty && (
                              <button
                                type="button"
                                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                                style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem' }}
                                onClick={() => handleFillRemaining(index)}
                                title="Fill Remaining"
                              >
                                Max
                              </button>
                            )}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          ₹{Number(item.unitPrice || 0).toFixed(2)}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap', color: '#0f172a' }}>
                          ₹{(item.dispenseQty * item.unitPrice || 0).toFixed(2)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Workstation Summary Footer ── */}
        <div
          style={{
            padding: '1.25rem',
            background: 'var(--bg-hover)',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>
                DISPENSING UNITS
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0891b2' }}>
                {totalUnitsDispensing}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>
                REMAINING PRESCRIPTION BALANCE
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: totalRemainingAfter > 0 ? '#b45309' : '#15803d' }}>
                {totalRemainingAfter} units {totalRemainingAfter > 0 ? '(Partial)' : '(Complete)'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>
                PROJECTED INVOICE TOTAL
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                ₹{totalBillAmount.toFixed(2)}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <button
              type="button"
              className="pharm-btn pharm-btn--primary"
              style={{ padding: '0.65rem 1.5rem', fontSize: '0.95rem', fontWeight: 700 }}
              onClick={handleReviewDispense}
              disabled={dispenseItems.length === 0 || totalUnitsDispensing === 0 || dispensing}
            >
              <CheckCircle2 size={18} />
              <span>Review & Confirm Dispensation</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Confirmation Modal ── */}
      {showConfirmModal && (
        <div className="pharm-modal-overlay" onClick={() => setShowConfirmModal(false)}>
          <div className="pharm-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0891b2', textTransform: 'uppercase' }}>
                  SAFETY VERIFICATION
                </div>
                <h3 className="pharm-modal-title" style={{ marginTop: '0.15rem' }}>
                  Confirm Prescription Dispensation
                </h3>
              </div>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setShowConfirmModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="pharm-modal-body">
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                You are about to dispense medication orders for <strong>{selectedRx.patientName || selectedRx.patient}</strong> (ID: {selectedRx.patientId}) under prescription <strong>{selectedRx.prescriptionId}</strong>.
              </div>

              {/* Items Breakdown */}
              <div className="pharm-table-wrap" style={{ marginBottom: '1rem' }}>
                <table className="pharm-table" style={{ fontSize: '0.825rem' }}>
                  <thead>
                    <tr>
                      <th>Medicine</th>
                      <th>Batch No.</th>
                      <th style={{ textAlign: 'right' }}>Dispense Qty</th>
                      <th style={{ textAlign: 'right' }}>Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dispenseItems
                      .filter((i) => i.dispenseQty > 0)
                      .map((item, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 600 }}>{item.medicineName} ({item.strength})</td>
                          <td style={{ fontFamily: 'monospace' }}>{item.batchNumber}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{item.dispenseQty}</td>
                          <td style={{ textAlign: 'right' }}>₹{(item.dispenseQty * item.unitPrice).toFixed(2)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              <div
                style={{
                  padding: '0.85rem 1rem',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Status Result:</div>
                  <div style={{ fontWeight: 700, color: totalRemainingAfter > 0 ? '#b45309' : '#15803d' }}>
                    {totalRemainingAfter > 0 ? 'Partially Dispensed' : 'Fully Dispensed'}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Invoiced Total:</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0891b2' }}>
                    ₹{totalBillAmount.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            <div className="pharm-modal-footer">
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setShowConfirmModal(false)}
                disabled={dispensing}
              >
                Cancel
              </button>
              <button
                type="button"
                className="pharm-btn pharm-btn--primary"
                onClick={handleConfirmDispense}
                disabled={dispensing}
              >
                <CheckCircle2 size={16} />
                <span>{dispensing ? 'Processing Dispensation...' : 'Authorize & Commit Dispensation'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Success Receipt Modal ── */}
      {successReceipt && (
        <div className="pharm-modal-overlay" onClick={() => setSuccessReceipt(null)}>
          <div
            className="pharm-modal"
            style={{ maxWidth: '680px', background: '#ffffff', color: '#0f172a' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pharm-modal-header" style={{ borderBottom: '2px solid #0891b2' }}>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0891b2', letterSpacing: '0.05em' }}>
                  DISPENSATION SUCCESSFUL
                </div>
                <h3 className="pharm-modal-title" style={{ fontSize: '1.2rem', marginTop: '0.15rem' }}>
                  Official Pharmacy Receipt — {successReceipt.dispensingId}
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
                  onClick={() => setSuccessReceipt(null)}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="pharm-modal-body" style={{ padding: '1.5rem' }}>
              {/* Header Box */}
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
                  <div style={{ fontWeight: 800, color: '#0891b2', fontSize: '1rem' }}>{successReceipt.dispensingId}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                    Invoice: <strong>{successReceipt.invoiceNumber}</strong>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    Prescription Reference
                  </div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{successReceipt.prescriptionId}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                    Status: <strong style={{ color: successReceipt.prescriptionStatus === 'Partially Dispensed' ? '#b45309' : '#15803d' }}>{successReceipt.prescriptionStatus || 'Completed'}</strong>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    Patient Identification
                  </div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{successReceipt.patientName}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>ID: {successReceipt.patientId}</div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    Attending Physician
                  </div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{successReceipt.doctorName}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Dispensed By: {successReceipt.dispensedBy}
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
                    {(successReceipt.medicines || []).map((m, idx) => (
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

              {/* Totals */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.5rem' }}>
                <div style={{ width: '240px', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#64748b' }}>
                    <span>Subtotal:</span>
                    <span>₹{Number(successReceipt.totalAmount || 0).toFixed(2)}</span>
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
                    <span>₹{Number(successReceipt.totalAmount || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Audit Notice */}
              <div
                style={{
                  padding: '0.75rem 1rem',
                  background: '#f0fdf4',
                  borderRadius: '6px',
                  border: '1px solid #bbf7d0',
                  fontSize: '0.78rem',
                  color: '#166534',
                }}
              >
                ✓ Inventory deducted accurately in real-time. Stock movement ledger record created with reference{' '}
                <strong>{successReceipt.dispensingId}</strong>. Invoice recorded in Sales & Billing.
              </div>
            </div>

            <div className="pharm-modal-footer">
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setSuccessReceipt(null)}
              >
                Close Receipt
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
