import React, { useState, useEffect } from 'react';
import { X, Wrench, Sparkles, CheckCircle, AlertTriangle, Clock } from 'lucide-react';
import otService from '../../../services/ot.service';

const STATUS_OPTIONS = [
  { value: 'available', label: 'Available / Ready', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'cleaning', label: 'Under Cleaning & Sanitization', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'maintenance', label: 'Under Maintenance', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'reserved', label: 'Reserved', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  { value: 'occupied', label: 'Occupied (Surgery in Progress)', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  { value: 'out_of_service', label: 'Out of Service', color: 'bg-slate-100 text-slate-700 border-slate-300' }
];

export default function TheatreStatusModal({ isOpen, onClose, theatre, onSuccess }) {
  const [status, setStatus] = useState('available');
  const [maintenanceNotes, setMaintenanceNotes] = useState('');
  const [cleaningNotes, setCleaningNotes] = useState('');
  const [nextAvailableTime, setNextAvailableTime] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (theatre) {
      setStatus(theatre.status || 'available');
      setMaintenanceNotes(theatre.maintenanceNotes || '');
      setCleaningNotes('');
      setNextAvailableTime('');
      setError(null);
    }
  }, [theatre, isOpen]);

  if (!isOpen || !theatre) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await otService.updateTheatreStatus(theatre._id, {
        status,
        maintenanceNotes,
        cleaningNotes,
        nextAvailableTime
      });
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to update theatre status');
    } finally {
      setLoading(false);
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
          maxWidth: '520px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)',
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
                background: '#e0f2fe',
                color: '#0891b2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Wrench size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                Update Theatre Status
              </h3>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                {theatre.name} ({theatre.theatreCode}) • Floor {theatre.floorNumber || 1}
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

        {error && (
          <div
            style={{
              margin: '1rem 1.5rem 0',
              padding: '0.75rem 1rem',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '8px',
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

        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          {/* Status Selection */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                color: '#475569',
                marginBottom: '0.5rem',
              }}
            >
              Theatre Operational Status *
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {STATUS_OPTIONS.map((opt) => {
                const isSelected = status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatus(opt.value)}
                    style={{
                      padding: '0.75rem',
                      textAlign: 'left',
                      borderRadius: '10px',
                      fontSize: '0.78rem',
                      fontWeight: isSelected ? 700 : 500,
                      border: isSelected ? '2px solid #0891b2' : '1px solid #e2e8f0',
                      background: isSelected ? '#f0fdfa' : '#ffffff',
                      color: isSelected ? '#0e7490' : '#334155',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conditional Notes based on Status */}
          {status === 'maintenance' && (
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  color: '#475569',
                  marginBottom: '0.35rem',
                }}
              >
                Maintenance Reason / Notes *
              </label>
              <textarea
                value={maintenanceNotes}
                onChange={(e) => setMaintenanceNotes(e.target.value)}
                placeholder="Reason for maintenance (e.g., HVAC HEPA filter replacement, autoclave calibration)..."
                rows={3}
                required
                style={{
                  width: '100%',
                  padding: '0.6rem 0.85rem',
                  fontSize: '0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  boxSizing: 'border-box',
                  outline: 'none',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          )}

          {status === 'cleaning' && (
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  color: '#475569',
                  marginBottom: '0.35rem',
                }}
              >
                Cleaning / Sanitization Protocol Notes
              </label>
              <textarea
                value={cleaningNotes}
                onChange={(e) => setCleaningNotes(e.target.value)}
                placeholder="Deep cleaning and ultraviolet disinfection cycle in progress..."
                rows={2}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.85rem',
                  fontSize: '0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  boxSizing: 'border-box',
                  outline: 'none',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          )}

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                color: '#475569',
                marginBottom: '0.35rem',
              }}
            >
              Estimated Next Available Time (Optional)
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={nextAvailableTime}
                onChange={(e) => setNextAvailableTime(e.target.value)}
                placeholder="e.g. 02:30 PM or 45 mins"
                style={{
                  width: '100%',
                  padding: '0.6rem 0.85rem',
                  fontSize: '0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  boxSizing: 'border-box',
                  outline: 'none',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          </div>

          {/* Footer Actions */}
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
              disabled={loading}
              style={{
                padding: '0.55rem 1rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontWeight: 600,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              style={{
                padding: '0.55rem 1.25rem',
                borderRadius: '8px',
                border: 'none',
                background: '#0891b2',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              {loading ? 'Saving...' : 'Update Status'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

