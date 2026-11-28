/**
 * Post-Operative Notes Modal
 * 
 * Formal surgical and anesthesia procedure documentation, specimens collected,
 * implants placed, and recovery instructions.
 */

import React, { useState, useEffect } from 'react';
import { X, FileText, CheckCircle2, AlertCircle } from 'lucide-react';
import { otService } from '../../../services/ot.service';

export default function PostOpNotesModal({ isOpen, surgery, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    surgeonNotes: '',
    anesthesiaNotes: '',
    recoveryNotes: '',
    implantDetails: '',
    bloodLossMl: 50,
    complications: 'None reported. Hemostasis achieved.',
    specimens: '',
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (surgery) {
      const pNotes = surgery.postOpNotes || {};
      setFormData({
        surgeonNotes: pNotes.surgeonNotes || pNotes.findings || pNotes.procedureDetails || '',
        anesthesiaNotes: pNotes.anesthesiaNotes || '',
        recoveryNotes: pNotes.recoveryNotes || pNotes.pacuInstructions || '',
        implantDetails: pNotes.implantDetails || '',
        bloodLossMl: pNotes.bloodLossMl || 50,
        complications: pNotes.complications || 'None reported. Hemostasis achieved.',
        specimens: pNotes.specimensRemoved || (pNotes.specimensCollected || []).join(', ') || '',
      });
      setError(null);
    }
  }, [surgery, isOpen]);

  if (!isOpen || !surgery) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      ...formData,
      specimensCollected: formData.specimens
        ? formData.specimens.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
      specimensRemoved: formData.specimens,
    };

    try {
      await otService.savePostOpNotes(surgery._id, payload);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save post-operative notes.');
    } finally {
      setSaving(false);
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
          maxWidth: '620px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
          border: '1px solid #e2e8f0',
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <FileText size={18} color="#0891b2" />
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                Post-Operative Clinical Documentation
              </h3>
            </div>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              {surgery.bookingId || surgery.bookingCode} • {surgery.patientName || `${surgery.patient?.firstName || ''} ${surgery.patient?.lastName || ''}`} • {surgery.procedureName}
            </span>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ padding: '1.25rem 1.5rem' }}>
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
              <label style={labelStyle}>Surgeon Operative Findings & Technique Notes *</label>
              <textarea
                name="surgeonNotes"
                rows={3}
                required
                value={formData.surgeonNotes}
                onChange={handleChange}
                placeholder="Detailed surgical findings, operative approach, anatomical structures visualized..."
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Anesthesia Emergence & Airway Notes *</label>
              <textarea
                name="anesthesiaNotes"
                rows={2}
                required
                value={formData.anesthesiaNotes}
                onChange={handleChange}
                placeholder="Airway extubation status, reversal agents administered, vitals on emergence..."
                style={inputStyle}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={labelStyle}>Estimated Blood Loss (mL)</label>
                <input
                  type="number"
                  name="bloodLossMl"
                  min="0"
                  value={formData.bloodLossMl}
                  onChange={handleChange}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Intra-Operative Complications</label>
                <input
                  type="text"
                  name="complications"
                  value={formData.complications}
                  onChange={handleChange}
                  placeholder="e.g. None reported"
                  style={inputStyle}
                />
              </div>
            </div>

            <div>
              <label style={labelStyle}>Tissue Specimens Removed for Pathology</label>
              <input
                type="text"
                name="specimens"
                value={formData.specimens}
                onChange={handleChange}
                placeholder="e.g. Gallbladder, Left ovarian cyst biopsy (comma separated)"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Surgical Implants / Prostheses Placed (if any)</label>
              <input
                type="text"
                name="implantDetails"
                value={formData.implantDetails}
                onChange={handleChange}
                placeholder="e.g. Mesh 15x15cm, Lot #44219, Orthopedic screw 3.5mm..."
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Post-Anesthesia Care Unit (PACU) Recovery Instructions</label>
              <textarea
                name="recoveryNotes"
                rows={2}
                value={formData.recoveryNotes}
                onChange={handleChange}
                placeholder="Monitoring intervals, pain management orders, oxygen saturation targets..."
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
              disabled={saving}
              style={{
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.25rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: saving ? 'not-allowed' : 'pointer',
              }}
            >
              {saving ? 'Signing & Saving...' : 'Save Post-Op Documentation'}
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
