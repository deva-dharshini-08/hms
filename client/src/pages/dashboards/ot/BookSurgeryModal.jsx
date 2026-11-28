/**
 * Book Surgery Modal
 * 
 * Allows authorized OT staff, surgeons, and hospital administrators
 * to schedule an operation theatre surgical booking with validation.
 */

import React, { useState } from 'react';
import { X, Calendar, Clock, Stethoscope, Bed, AlertCircle } from 'lucide-react';
import { otService } from '../../../services/ot.service';

export default function BookSurgeryModal({ isOpen, theatres = [], onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    patientName: '',
    patientId: '',
    patientAge: 45,
    patientGender: 'Male',
    department: 'General Surgery',
    procedureName: '',
    procedureCategory: 'Elective',
    priority: 'routine',
    operationTheatreId: '',
    scheduledDate: new Date().toISOString().split('T')[0],
    scheduledStartTime: '09:00 AM',
    scheduledEndTime: '11:00 AM',
    expectedDurationMinutes: 120,
    anesthesiaType: 'General',
    notes: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!formData.patientName || !formData.procedureName) {
      setError('Patient Name and Procedure Name are required.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedTheatreId = formData.operationTheatreId || theatres[0]?._id;
      await otService.bookSurgery({
        ...formData,
        operationTheatre: selectedTheatreId,
        operationTheatreId: selectedTheatreId,
      });
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to book surgery.');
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
          maxWidth: '640px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
          border: '1px solid #e2e8f0',
        }}
      >
        {/* Header */}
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
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
              Book Surgery Procedure
            </h3>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Schedule a surgical procedure and allocate an operation theatre suite
            </span>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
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
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Patient Info */}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={labelStyle}>Patient Full Name *</label>
                <input
                  type="text"
                  name="patientName"
                  required
                  value={formData.patientName}
                  onChange={handleChange}
                  placeholder="e.g. John Doe"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Age</label>
                <input
                  type="number"
                  name="patientAge"
                  min="0"
                  max="125"
                  value={formData.patientAge}
                  onChange={handleChange}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Gender</label>
                <select name="patientGender" value={formData.patientGender} onChange={handleChange} style={inputStyle}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            {/* Procedure Details */}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={labelStyle}>Procedure Name *</label>
                <input
                  type="text"
                  name="procedureName"
                  required
                  value={formData.procedureName}
                  onChange={handleChange}
                  placeholder="e.g. Laparoscopic Appendectomy"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Specialty</label>
                <select name="department" value={formData.department} onChange={handleChange} style={inputStyle}>
                  <option value="General Surgery">General Surgery</option>
                  <option value="Orthopedics">Orthopedics</option>
                  <option value="Cardiac Surgery">Cardiac Surgery</option>
                  <option value="Neurosurgery">Neurosurgery</option>
                  <option value="Trauma Surgery">Trauma Surgery</option>
                  <option value="Urology">Urology</option>
                </select>
              </div>
            </div>

            {/* Theatre & Priority */}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={labelStyle}>Operation Theatre Suite *</label>
                <select
                  name="operationTheatreId"
                  value={formData.operationTheatreId}
                  onChange={handleChange}
                  style={inputStyle}
                >
                  <option value="">Select an Operation Theatre</option>
                  {theatres.map((th) => (
                    <option key={th._id} value={th._id}>
                      {th.theatreCode || th.theatreId} — {th.name} ({th.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Priority</label>
                <select name="priority" value={formData.priority} onChange={handleChange} style={inputStyle}>
                  <option value="routine">Routine</option>
                  <option value="urgent">Urgent</option>
                  <option value="emergency">Emergency</option>
                </select>
              </div>
            </div>

            {/* Date & Time */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={labelStyle}>Scheduled Date *</label>
                <input
                  type="date"
                  name="scheduledDate"
                  required
                  value={formData.scheduledDate}
                  onChange={handleChange}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Start Time *</label>
                <input
                  type="text"
                  name="scheduledStartTime"
                  required
                  placeholder="09:00 AM"
                  value={formData.scheduledStartTime}
                  onChange={handleChange}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>End Time *</label>
                <input
                  type="text"
                  name="scheduledEndTime"
                  required
                  placeholder="11:00 AM"
                  value={formData.scheduledEndTime}
                  onChange={handleChange}
                  style={inputStyle}
                />
              </div>
            </div>

            <div>
              <label style={labelStyle}>Clinical Pre-Op Instructions & Notes</label>
              <textarea
                name="notes"
                rows={2}
                value={formData.notes}
                onChange={handleChange}
                placeholder="Special instruments required, blood reserve units, pre-op antibiotic orders..."
                style={inputStyle}
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', borderTop: '1px solid #f1f5f9', marginTop: '1.25rem', paddingTop: '1rem' }}>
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
              {submitting ? 'Checking Availability...' : 'Confirm Surgery Booking'}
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
