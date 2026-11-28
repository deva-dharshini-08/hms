/**
 * Reschedule Surgery Modal
 * 
 * Formal clinical rescheduling workflow:
 * - Displays previous/current schedule
 * - Re-evaluates OT availability and surgeon conflicts for target date & slot
 * - Requires mandatory clinical / administrative reason
 * - Preserves historical schedule in audit trail and emits notifications
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  Bed,
  User
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function RescheduleSurgeryModal({ isOpen, surgery, onClose, onSuccess }) {
  const [theatres, setTheatres] = useState([]);
  const [staffRoster, setStaffRoster] = useState({ surgeons: [] });
  const [formData, setFormData] = useState({
    newDate: '',
    newStartTime: '',
    newEndTime: '',
    operationTheatreId: '',
    leadSurgeonId: '',
    reason: '',
    notes: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (surgery && isOpen) {
      setFormData({
        newDate: surgery.scheduledDateStr || new Date().toISOString().split('T')[0],
        newStartTime: surgery.scheduledStartTime || '09:00 AM',
        newEndTime: surgery.scheduledEndTime || '11:00 AM',
        operationTheatreId: surgery.operationTheatre?._id || surgery.operationTheatre || '',
        leadSurgeonId: surgery.leadSurgeon?._id || surgery.leadSurgeon || '',
        reason: '',
        notes: '',
      });
      setError(null);

      otService.getTheatres().then((res) => {
        const data = res?.data?.data || res?.data || res;
        setTheatres(Array.isArray(data) ? data : []);
      }).catch(() => {});

      otService.getStaffRoster({ date: surgery.scheduledDateStr }).then((res) => {
        const data = res?.data?.data || res?.data || res;
        setStaffRoster(data && data.surgeons ? data : { surgeons: [] });
      }).catch(() => {});
    }
  }, [surgery, isOpen]);

  if (!isOpen || !surgery) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!formData.reason.trim()) {
      setError('A mandatory reason is required to reschedule this surgery.');
      return;
    }

    setSubmitting(true);
    try {
      await otService.rescheduleSurgery(surgery._id, formData);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to reschedule surgery.';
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
          maxWidth: '600px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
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
                background: '#fef3c7',
                color: '#d97706',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <RotateCcw size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                Reschedule Surgery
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

        {/* Previous Schedule Context Card */}
        <div style={{ padding: '0.85rem 1.5rem', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontSize: '0.78rem' }}>
          <div style={{ color: '#64748b', marginBottom: '0.2rem' }}>Current Scheduled Slot:</div>
          <div style={{ fontWeight: 700, color: '#0f172a' }}>
            📅 {surgery.scheduledDateStr} ({surgery.scheduledStartTime} - {surgery.scheduledEndTime})
          </div>
          <div style={{ color: '#475569', marginTop: '0.15rem' }}>
            Suite: <strong>{surgery.theatreName || surgery.theatreCode}</strong> • Lead: <strong>{surgery.leadSurgeonName}</strong>
          </div>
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
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="ot-form-label">New Surgery Date *</label>
            <input
              type="date"
              name="newDate"
              value={formData.newDate}
              onChange={handleChange}
              required
              className="ot-form-input"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label className="ot-form-label">New Start Time *</label>
              <input
                type="text"
                name="newStartTime"
                value={formData.newStartTime}
                onChange={handleChange}
                placeholder="e.g. 10:00 AM or 14:00"
                required
                className="ot-form-input"
              />
            </div>
            <div>
              <label className="ot-form-label">New End Time *</label>
              <input
                type="text"
                name="newEndTime"
                value={formData.newEndTime}
                onChange={handleChange}
                placeholder="e.g. 12:30 PM or 16:30"
                required
                className="ot-form-input"
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label className="ot-form-label">Operating Theatre Suite</label>
              <select
                name="operationTheatreId"
                value={formData.operationTheatreId}
                onChange={handleChange}
                className="ot-form-select"
              >
                {theatres.map((th) => (
                  <option key={th._id} value={th._id}>
                    {th.theatreCode} — {th.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="ot-form-label">Lead Surgeon</label>
              <select
                name="leadSurgeonId"
                value={formData.leadSurgeonId}
                onChange={handleChange}
                className="ot-form-select"
              >
                {staffRoster.surgeons.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    Dr. {doc.firstName} {doc.lastName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="ot-form-label">Reason for Rescheduling *</label>
            <textarea
              name="reason"
              value={formData.reason}
              onChange={handleChange}
              placeholder="e.g., Emergency trauma case override, patient hemodynamic stabilization, surgeon unavailability..."
              rows={3}
              required
              className="ot-form-textarea"
            />
          </div>

          <div>
            <label className="ot-form-label">Additional Instructions / Notes</label>
            <input
              type="text"
              name="notes"
              value={formData.notes}
              onChange={handleChange}
              placeholder="e.g. Inform pre-op ward and blood bank of revised schedule"
              className="ot-form-input"
            />
          </div>

          {/* Footer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '0.75rem',
              paddingTop: '1rem',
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
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '0.55rem 1.35rem',
                borderRadius: '8px',
                border: 'none',
                background: '#d97706',
                color: '#ffffff',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 2px 4px rgba(217, 119, 6, 0.25)',
              }}
            >
              {submitting ? 'Verifying Availability...' : 'Confirm Reschedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
