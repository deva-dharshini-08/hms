/**
 * Create OT Maintenance Request Modal
 * 
 * Logs maintenance defects and service tasks for operating suites:
 * - Automatically flags room under maintenance if priority is High or Critical
 * - Records issue category, technician, and audit history
 */

import React, { useState } from 'react';
import {
  X,
  Wrench,
  AlertTriangle,
  Send,
  ShieldAlert
} from 'lucide-react';
import otService from '../../../services/ot.service';

const CATEGORIES = [
  'General',
  'HVAC & HEPA Airflow',
  'Anesthesia Workstation',
  'Surgical Lighting & Booms',
  'Operating Table Hydraulics',
  'Electrical & UPS Backup',
  'Medical Gases & Vacuum',
  'Laparoscopy / Video Tower',
  'Suction & Evacuation',
  'Autoclave & Sterilizer',
];

export default function CreateMaintenanceModal({
  isOpen,
  theatre,
  onClose,
  onSuccess,
}) {
  const [formData, setFormData] = useState({
    issueCategory: 'General',
    priority: 'medium',
    description: '',
    assignedTechnician: 'Biomedical Engineering Team',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !theatre) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.description.trim()) {
      setError('A descriptive explanation of the maintenance issue is required.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await otService.createMaintenanceRequest(theatre._id || theatre.theatreId, formData);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.message || err?.response?.data?.message || 'Failed to submit maintenance request.');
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
          maxWidth: '540px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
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
                background: '#fffbeb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#d97706',
              }}
            >
              <Wrench style={{ width: 20, height: 20 }} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Log Maintenance Request
              </h3>
              <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>
                {theatre.theatreId} • {theatre.name}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '0.25rem',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X style={{ width: 20, height: 20 }} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                color: '#991b1b',
                fontSize: '0.78rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertTriangle style={{ width: 16, height: 16, flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {formData.priority === 'high' || formData.priority === 'critical' ? (
            <div
              style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                fontSize: '0.75rem',
                color: '#92400e',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <ShieldAlert style={{ width: 18, height: 18, flexShrink: 0, color: '#d97706' }} />
              <span>
                <strong>Operational Warning:</strong> Submitting a {formData.priority.toUpperCase()} priority request will automatically place this theatre in <strong>Under Maintenance</strong> status until resolved and inspected.
              </span>
            </div>
          ) : null}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Issue Category *
              </label>
              <select
                name="issueCategory"
                value={formData.issueCategory}
                onChange={handleChange}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  fontSize: '0.8rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Priority Level *
              </label>
              <select
                name="priority"
                value={formData.priority}
                onChange={handleChange}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  fontSize: '0.8rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontWeight: 600,
                  color: formData.priority === 'critical' ? '#dc2626' : formData.priority === 'high' ? '#d97706' : '#334155',
                }}
              >
                <option value="low">Low (Routine / Non-blocking)</option>
                <option value="medium">Medium (Requires attention)</option>
                <option value="high">High (Immediate service needed)</option>
                <option value="critical">Critical (Suite non-functional / safety hazard)</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
              Assigned Engineering / Technician
            </label>
            <input
              type="text"
              name="assignedTechnician"
              placeholder="e.g. Biomedical Eng / Tech Robert"
              value={formData.assignedTechnician}
              onChange={handleChange}
              style={{
                width: '100%',
                padding: '0.6rem 0.75rem',
                fontSize: '0.8rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
              Issue Description & Symptoms *
            </label>
            <textarea
              name="description"
              rows={4}
              placeholder="Provide exact details of the failure, error code, affected apparatus, or safety defect..."
              value={formData.description}
              onChange={handleChange}
              required
              style={{
                width: '100%',
                padding: '0.65rem 0.75rem',
                fontSize: '0.8rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                boxSizing: 'border-box',
                resize: 'vertical',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '0.6rem 1.15rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#475569',
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.6rem 1.35rem',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: '#ffffff',
                background: '#d97706',
                border: 'none',
                borderRadius: '8px',
                cursor: submitting ? 'not-allowed' : 'pointer',
                opacity: submitting ? 0.7 : 1,
              }}
            >
              <Send style={{ width: 14, height: 14 }} />
              {submitting ? 'Submitting...' : 'Log Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

