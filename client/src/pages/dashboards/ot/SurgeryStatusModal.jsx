/**
 * Surgery Status Transition Modal
 * 
 * Allows authorized clinical staff to start, progress, complete, cancel,
 * or postpone surgery procedures with audit reasoning.
 */

import React, { useState, useEffect } from 'react';
import { X, Play, CheckCircle2, AlertTriangle, Clock, XCircle } from 'lucide-react';
import { otService } from '../../../services/ot.service';

export default function SurgeryStatusModal({ isOpen, surgery, onClose, onSuccess }) {
  const [targetStatus, setTargetStatus] = useState('procedure_started');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (surgery) {
      setTargetStatus(
        surgery.status === 'scheduled' || surgery.status === 'pre_op_ready'
          ? 'procedure_started'
          : 'completed'
      );
      setReason('');
      setNotes('');
      setError(null);
    }
  }, [surgery, isOpen]);

  if (!isOpen || !surgery) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (['cancelled', 'postponed'].includes(targetStatus) && !reason.trim()) {
      setError(`A valid reason is mandatory to mark this surgery as ${targetStatus}.`);
      return;
    }

    setSubmitting(true);
    try {
      if (targetStatus === 'procedure_started') {
        await otService.startSurgery(surgery._id, { notes });
      } else if (targetStatus === 'completed') {
        await otService.completeSurgery(surgery._id, { notes });
      } else {
        await otService.updateSurgeryStatus(surgery._id, { status: targetStatus, reason, cancellationReason: reason, notes });
      }
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to update surgery status.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(15, 23, 42, 0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '14px',
          width: '100%',
          maxWidth: '540px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
              Update Surgical Stage
            </h3>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              {surgery.bookingId || surgery.bookingCode} • {surgery.procedureName} (Current: <strong>{surgery.status}</strong>)
            </span>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.25rem 1.5rem' }}>
          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                padding: '0.65rem 0.85rem',
                borderRadius: '8px',
                fontSize: '0.825rem',
                marginBottom: '1rem',
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={labelStyle}>Target Clinical Status *</label>
              <select
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value)}
                style={inputStyle}
              >
                <option value="pre_op_ready">Pre-Op Ready (Holding Area)</option>
                <option value="patient_in_theatre">Patient Transferred into Theatre</option>
                <option value="anesthesia_induced">Anesthesia Induced</option>
                <option value="procedure_started">Start Procedure (Live Incision)</option>
                <option value="completed">Complete Procedure (Move to PACU)</option>
                <option value="postponed">Postpone Surgery</option>
                <option value="cancelled">Cancel Surgery</option>
              </select>
            </div>

            {['cancelled', 'postponed'].includes(targetStatus) && (
              <div>
                <label style={labelStyle}>
                  Mandatory Reason for {targetStatus === 'cancelled' ? 'Cancellation' : 'Postponement'} *
                </label>
                <textarea
                  required
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Provide precise clinical, patient, or logistical reason..."
                  style={inputStyle}
                />
              </div>
            )}

            <div>
              <label style={labelStyle}>Clinical / Logistical Handover Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes for operating staff or recovery team..."
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', borderTop: '1px solid #f1f5f9', marginTop: '1.25rem', paddingTop: '1rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.25rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: submitting ? 'not-allowed' : 'pointer',
              }}
            >
              {submitting ? 'Applying Transition...' : 'Update Stage'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const labelStyle = {
  display: 'block',
  fontSize: '0.8rem',
  fontWeight: 600,
  color: '#334155',
  marginBottom: '0.35rem',
};

const inputStyle = {
  width: '100%',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  padding: '0.5rem 0.75rem',
  fontSize: '0.85rem',
  color: '#0f172a',
  background: '#ffffff',
  outline: 'none',
};
