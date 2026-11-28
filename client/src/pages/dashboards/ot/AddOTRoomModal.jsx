/**
 * Add Operation Theatre Suite Modal
 * 
 * Allows hospital administrators and OT managers to commission new operating rooms
 */

import React, { useState } from 'react';
import {
  X,
  PlusCircle,
  Bed,
  AlertTriangle,
  Sparkles,
  Check
} from 'lucide-react';
import otService from '../../../services/ot.service';

const DEPARTMENTS = [
  'General Surgery',
  'Cardiology & Vascular',
  'Orthopedics',
  'Neurosurgery',
  'Emergency Medicine',
  'Day Care & Ambulatory',
  'Obstetrics & Gynecology',
  'Pediatric Surgery',
  'Ophthalmology',
];

const THEATRE_TYPES = [
  'Major',
  'Minor',
  'Emergency',
  'Cardiac',
  'Orthopedic',
  'Neuro',
  'Robotic',
  'Ophthalmic',
  'Day Care',
  'Hybrid',
];

const CAPABILITY_OPTIONS = [
  'Laparoscopy Tower',
  'C-Arm Fluoroscopy',
  'HEPA Filtration',
  'Laminar Airflow',
  'Heart-Lung Machine',
  'Orthopedic Traction Table',
  'Neuro Navigation',
  'Da Vinci Robotic System',
  'Rapid Infusion System',
  'Electrosurgical Generator',
];

export default function AddOTRoomModal({
  isOpen,
  onClose,
  onSuccess,
}) {
  const [formData, setFormData] = useState({
    theatreId: '',
    name: '',
    theatreType: 'Major',
    floor: '2nd Floor, Surgical Block',
    roomNumber: '',
    department: 'General Surgery',
    hospitalBranch: 'MAIN-01',
    turnaroundTimeMinutes: 30,
    capabilities: ['General Surgery', 'HEPA Filtration'],
    maintenanceNotes: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const toggleCapability = (cap) => {
    setFormData((prev) => {
      const exists = prev.capabilities.includes(cap);
      return {
        ...prev,
        capabilities: exists
          ? prev.capabilities.filter((c) => c !== cap)
          : [...prev.capabilities, cap],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('A descriptive name for the theatre suite is required.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await otService.createTheatre(formData);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.message || err?.response?.data?.message || 'Failed to create operation theatre suite.');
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
          maxWidth: '640px',
          maxHeight: '90vh',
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
            padding: '1.25rem 1.75rem',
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
                background: '#ecfeff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0891b2',
              }}
            >
              <PlusCircle style={{ width: 20, height: 20 }} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Commission New OT Suite
              </h3>
              <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>
                Add a new operating room and configure its clinical capabilities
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

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} style={{ padding: '1.5rem 1.75rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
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

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Suite Code (ID)
              </label>
              <input
                type="text"
                name="theatreId"
                placeholder="e.g. OT-06 (Auto if blank)"
                value={formData.theatreId}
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
                Suite Name *
              </label>
              <input
                type="text"
                name="name"
                placeholder="e.g. OT 6 - Robotic Surgery & Minimally Invasive"
                value={formData.name}
                onChange={handleChange}
                required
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
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Suite Type *
              </label>
              <select
                name="theatreType"
                value={formData.theatreType}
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
                {THEATRE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Department *
              </label>
              <select
                name="department"
                value={formData.department}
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
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Turnaround Time (min)
              </label>
              <input
                type="number"
                name="turnaroundTimeMinutes"
                min={15}
                max={120}
                value={formData.turnaroundTimeMinutes}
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
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Floor & Building Location
              </label>
              <input
                type="text"
                name="floor"
                placeholder="e.g. 3rd Floor, Ambulatory Block"
                value={formData.floor}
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
                Physical Room Number
              </label>
              <input
                type="text"
                name="roomNumber"
                placeholder="e.g. Suite 302"
                value={formData.roomNumber}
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
          </div>

          {/* Capabilities Selection */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.45rem' }}>
              Configured Clinical Capabilities & Booms
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {CAPABILITY_OPTIONS.map((cap) => {
                const checked = formData.capabilities.includes(cap);
                return (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => toggleCapability(cap)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '8px',
                      border: checked ? '1px solid #0891b2' : '1px solid #e2e8f0',
                      background: checked ? '#ecfeff' : '#ffffff',
                      color: checked ? '#0891b2' : '#475569',
                      fontSize: '0.75rem',
                      fontWeight: checked ? 700 : 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: '4px',
                        border: checked ? 'none' : '1px solid #cbd5e1',
                        background: checked ? '#0891b2' : '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                      }}
                    >
                      {checked && <Check style={{ width: 12, height: 12 }} />}
                    </div>
                    <span>{cap}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Initial Commissioning Notes */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
              Commissioning Notes & Facility Remarks
            </label>
            <textarea
              name="maintenanceNotes"
              rows={2}
              placeholder="e.g. Initial engineering calibration complete, HVAC certified."
              value={formData.maintenanceNotes}
              onChange={handleChange}
              style={{
                width: '100%',
                padding: '0.6rem 0.75rem',
                fontSize: '0.8rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                boxSizing: 'border-box',
                resize: 'vertical',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Footer */}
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
                background: '#0891b2',
                border: 'none',
                borderRadius: '8px',
                cursor: submitting ? 'not-allowed' : 'pointer',
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? 'Commissioning...' : 'Commission Suite'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

