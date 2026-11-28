/**
 * Cancel / Postpone Surgery Modal
 * 
 * Formal cancellation and postponement workflow:
 * - Requires mandatory clinical / administrative reason
 * - Releasing OT allocation and alerting surgical team
 * - Preserving full audit log and historical record without destructive deletion
 */

import React, { useState } from 'react';
import { X, AlertTriangle, XCircle, Clock } from 'lucide-react';
import otService from '../../../services/ot.service';

export default function CancelPostponeModal({ isOpen, surgery, actionType = 'cancel', onClose, onSuccess }) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !surgery) return null;

  const isCancel = actionType === 'cancel';
  const title = isCancel ? 'Cancel Surgery' : 'Postpone Surgery';
  const themeColor = isCancel ? '#dc2626' : '#d97706';
  const themeBg = isCancel ? '#fee2e2' : '#fef3c7';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!reason.trim()) {
      setError(`A valid reason is required to ${isCancel ? 'cancel' : 'postpone'} this surgery.`);
      return;
    }

    setSubmitting(true);
    try {
      if (isCancel) {
        await otService.cancelSurgery(surgery._id, { reason });
      } else {
        await otService.postponeSurgery(surgery._id, { reason });
      }
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || `Failed to ${actionType} surgery.`;
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.7)',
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
          borderRadius: '16px',
          width: '100%',
          maxWidth: '520px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #f1f5f9',
            background: '#fafafa',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: '10px',
                background: themeBg,
                color: themeColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isCancel ? <XCircle size={20} /> : <Clock size={20} />}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                {title}
              </h3>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                {surgery.bookingId || surgery.bookingCode} • {surgery.procedureName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Warning Banner */}
        <div style={{ padding: '0.85rem 1.5rem', background: themeBg, borderBottom: `1px solid ${isCancel ? '#fecaca' : '#fde68a'}`, fontSize: '0.78rem', color: isCancel ? '#991b1b' : '#92400e', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span>
            {isCancel
              ? 'Cancelling releases the assigned OT suite and alerts all assigned surgical team members. The record will be permanently retained in the audit log.'
              : 'Postponing releases the current OT time slot while preserving the clinical record for subsequent rescheduling.'}
          </span>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            style={{
              margin: '1rem 1.5rem 0',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="ot-form-label">
              Mandatory {isCancel ? 'Cancellation' : 'Postponement'} Reason *
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isCancel
                  ? 'e.g. Patient acute clinical deterioration, refusal of consent, alternate medical management recommended...'
                  : 'e.g. Unresolved abnormal coagulopathy, waiting for blood cross-match, fever on day of surgery...'
              }
              rows={3}
              required
              className="ot-form-textarea"
            />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '0.75rem',
              paddingTop: '0.75rem',
              borderTop: '1px solid #f1f5f9',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '0.55rem 1rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '0.55rem 1.25rem',
                borderRadius: '8px',
                border: 'none',
                background: themeColor,
                color: '#ffffff',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {submitting ? 'Updating...' : `Confirm ${isCancel ? 'Cancellation' : 'Postponement'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

