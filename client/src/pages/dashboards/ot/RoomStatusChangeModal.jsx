/**
 * Room Status Change Modal
 * 
 * Allows authorized staff to transition an OT Suite through its clinical lifecycle:
 * - Available, Reserved, Cleaning, Maintenance, Out of Service, Pending Inspection
 * - Validates clinical rules (cleaning required after occupancy, reason mandatory for maintenance)
 */

import React, { useState } from 'react';
import {
  X,
  AlertTriangle,
  CheckCircle2,
  Bed,
  Wrench,
  Sparkles,
  ShieldAlert,
  Clock,
  Send
} from 'lucide-react';
import otService from '../../../services/ot.service';

const STATUS_OPTIONS = [
  { value: 'available', label: 'Available (Ready for Surgery)', icon: CheckCircle2, color: '#059669', bg: '#f0fdf4' },
  { value: 'reserved', label: 'Reserved (Upcoming Booking)', icon: Clock, color: '#2563eb', bg: '#eff6ff' },
  { value: 'cleaning', label: 'Cleaning & Turnover', icon: Sparkles, color: '#0891b2', bg: '#ecfeff' },
  { value: 'maintenance', label: 'Under Maintenance', icon: Wrench, color: '#d97706', bg: '#fffbeb' },
  { value: 'pending_inspection', label: 'Pending Safety Inspection', icon: ShieldAlert, color: '#7c3aed', bg: '#f5f3ff' },
  { value: 'out_of_service', label: 'Out of Service', icon: AlertTriangle, color: '#dc2626', bg: '#fef2f2' },
  { value: 'temporarily_unavailable', label: 'Temporarily Unavailable', icon: AlertTriangle, color: '#64748b', bg: '#f1f5f9' },
];

export default function RoomStatusChangeModal({
  isOpen,
  theatre,
  onClose,
  onSuccess,
}) {
  const [selectedStatus, setSelectedStatus] = useState(theatre?.status || 'available');
  const [reason, setReason] = useState('');
  const [maintenanceNotes, setMaintenanceNotes] = useState('');
  const [assignedStaff, setAssignedStaff] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !theatre) return null;

  const isOccupied = theatre.status === 'occupied' || theatre.occupancyStatus === 'occupied' || !!theatre.currentOccupancy?.surgery;
  const isMaintenanceTarget = ['maintenance', 'out_of_service', 'temporarily_unavailable'].includes(selectedStatus);
  const isCleaningTarget = selectedStatus === 'cleaning';
  const isAvailableTarget = selectedStatus === 'available';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    // Frontend validations
    if (isMaintenanceTarget && !reason.trim()) {
      setError(`A specific reason is mandatory to place ${theatre.name} in '${selectedStatus}'.`);
      return;
    }

    if (isAvailableTarget && isOccupied) {
      setError('Cannot mark this theatre as Available while an active surgery is occupying it. Please release or complete the surgery first.');
      return;
    }

    if (isAvailableTarget && theatre.status === 'occupied') {
      setError('Cannot transition directly from Occupied to Available. Turnover cleaning and verification must be completed.');
      return;
    }

    setSubmitting(true);
    try {
      await otService.updateTheatreStatus(theatre._id || theatre.theatreId, {
        status: selectedStatus,
        reason: reason.trim(),
        maintenanceNotes: maintenanceNotes.trim(),
        assignedStaff: assignedStaff.trim(),
        notes: reason.trim(),
      });
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.message || err?.response?.data?.message || 'Failed to update theatre operational status.');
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
          maxWidth: '560px',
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
                background: '#ecfeff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0891b2',
              }}
            >
              <Bed style={{ width: 20, height: 20 }} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Update Operational Status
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
        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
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

          {/* Current State Info */}
          <div
            style={{
              padding: '0.75rem 1rem',
              background: '#f8fafc',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.78rem',
            }}
          >
            <div>
              <span style={{ color: '#64748b' }}>Current Status: </span>
              <strong style={{ textTransform: 'capitalize', color: '#0f172a' }}>{theatre.status?.replace('_', ' ')}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b' }}>Occupancy: </span>
              <strong style={{ textTransform: 'capitalize', color: isOccupied ? '#b91c1c' : '#059669' }}>
                {isOccupied ? 'Occupied' : 'Vacant'}
              </strong>
            </div>
          </div>

          {/* Status Selection */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.45rem' }}>
              Target Operational Status *
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.45rem' }}>
              {STATUS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isSelected = selectedStatus === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedStatus(opt.value)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.65rem',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      border: isSelected ? `2px solid ${opt.color}` : '1px solid #e2e8f0',
                      background: isSelected ? opt.bg : '#ffffff',
                      color: isSelected ? opt.color : '#334155',
                      fontWeight: isSelected ? 700 : 500,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <Icon style={{ width: 16, height: 16, flexShrink: 0, color: opt.color }} />
                    <span style={{ flex: 1 }}>{opt.label}</span>
                    {isSelected && <span style={{ fontSize: '0.7rem', fontWeight: 800 }}>ACTIVE</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conditional Cleaning Staff Field */}
          {isCleaningTarget && (
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Assigned Housekeeping / Cleaning Staff
              </label>
              <input
                type="text"
                placeholder="e.g. Maria Sanchez / Shift Clean Team A"
                value={assignedStaff}
                onChange={(e) => setAssignedStaff(e.target.value)}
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
          )}

          {/* Conditional Reason / Notes */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
              {isMaintenanceTarget ? 'Reason / Issue Description *' : 'Operational Notes & Justification'}
            </label>
            <textarea
              rows={3}
              placeholder={
                isMaintenanceTarget
                  ? 'Mandatory: Detail why this suite is placed in maintenance or out of service...'
                  : 'Optional clinical or turnover notes...'
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required={isMaintenanceTarget}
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

          {/* Footer Buttons */}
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
              {submitting ? 'Updating...' : 'Confirm Status Change'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

