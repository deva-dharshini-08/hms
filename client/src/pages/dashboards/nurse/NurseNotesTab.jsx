/**
 * Nurse Notes Tab (Clinical Nursing SOAP Progress Notes)
 * 
 * Standardized SOAP (Subjective, Objective, Assessment, Plan) progress notes:
 * - Real MongoDB persistence via /api/v1/nurse/notes
 * - Multi-field search (Patient name, UHID, SOAP keywords, author)
 * - Ward and note category filters
 * - Full field validation & double-submission protection
 * - Server-side nurse attribution and trusted timestamps
 * - Fully responsive layout (390px, 768px, 1024px, 1440px)
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileText,
  CheckCircle2,
  Clock,
  RefreshCw,
  AlertCircle,
  Search,
  Filter,
  User,
  X,
  Plus,
} from 'lucide-react';
import { nurseService } from '../../../services/nurse.service';

export default function NurseNotesTab({ externalModalOpen = false, onCloseExternalModal, onNotesUpdated }) {
  const [notes, setNotes] = useState([]);
  const [inpatients, setInpatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');

  // Form State
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    patientId: '',
    patientName: '',
    roomBed: '',
    shift: 'Morning Shift',
    category: 'Routine Care',
    s: '',
    o: '',
    a: '',
    p: '',
  });

  // Synchronize external modal trigger from master header
  useEffect(() => {
    if (externalModalOpen) {
      setIsModalOpen(true);
    }
  }, [externalModalOpen]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resNotes, resInpatients] = await Promise.all([
        nurseService.getNotes({
          patientId: selectedPatientId || undefined,
          category: categoryFilter || undefined,
          search: searchQuery.trim() || undefined,
        }),
        nurseService.getInpatients(),
      ]);

      const fetchedNotes = resNotes.data || [];
      const fetchedInpatients = resInpatients.data || [];

      setNotes(fetchedNotes);
      setInpatients(fetchedInpatients);

      // Default select first inpatient if none chosen
      if (fetchedInpatients.length > 0 && !formData.patientId) {
        const first = fetchedInpatients[0];
        setFormData((prev) => ({
          ...prev,
          patientId: first.patientId,
          patientName: first.patientName || first.name,
          roomBed: `${first.bed} (${first.room})`,
        }));
      }
    } catch (err) {
      console.error('Failed to load nursing notes:', err);
      setError(err.message || 'Unable to load clinical progress notes.');
    } finally {
      setLoading(false);
    }
  }, [selectedPatientId, categoryFilter, searchQuery, formData.patientId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle selecting patient in note form
  const handlePatientSelectChange = (pId) => {
    const p = inpatients.find((item) => item.patientId === pId);
    if (p) {
      setFormData((prev) => ({
        ...prev,
        patientId: p.patientId,
        patientName: p.patientName || p.name,
        roomBed: `${p.bed} (${p.room})`,
      }));
    }
  };

  // Submit new SOAP note
  const handleSubmitNote = async (e) => {
    e.preventDefault();
    if (!formData.patientId) {
      setFeedback({ type: 'error', text: 'Please select a valid inpatient.' });
      return;
    }
    if (!formData.s.trim() || !formData.o.trim() || !formData.a.trim() || !formData.p.trim()) {
      setFeedback({ type: 'error', text: 'All four SOAP sections (Subjective, Objective, Assessment, Plan) are required.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      await nurseService.addNote({
        patientId: formData.patientId,
        patientName: formData.patientName,
        roomBed: formData.roomBed,
        shift: formData.shift,
        category: formData.category,
        s: formData.s.trim(),
        o: formData.o.trim(),
        a: formData.a.trim(),
        p: formData.p.trim(),
      });

      setFeedback({
        type: 'success',
        text: `Clinical SOAP note saved and signed for ${formData.patientName}.`,
      });

      // Clear note inputs
      setFormData((prev) => ({
        ...prev,
        s: '',
        o: '',
        a: '',
        p: '',
      }));

      setIsModalOpen(false);
      if (onCloseExternalModal) onCloseExternalModal();

      await loadData();
      if (onNotesUpdated) onNotesUpdated();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to save nursing progress note.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Available unique wards from inpatients list
  const availableWards = useMemo(() => {
    const set = new Set();
    inpatients.forEach((p) => {
      if (p.ward) set.add(p.ward);
    });
    return Array.from(set);
  }, [inpatients]);

  // Client-side filtering for ward and search refinement
  const filteredNotes = useMemo(() => {
    return notes.filter((note) => {
      // Ward filter
      if (wardFilter && wardFilter !== 'all') {
        const patientObj = inpatients.find((p) => p.patientId === note.patientId);
        if (patientObj && patientObj.ward !== wardFilter) return false;
      }
      return true;
    });
  }, [notes, wardFilter, inpatients]);

  const getCategoryColor = (cat) => {
    switch (cat) {
      case 'Physician Notification':
        return { bg: '#fff1f2', text: '#e11d48', border: '#fecdd3' };
      case 'Post-Op Assessment':
        return { bg: '#fffbeb', text: '#d97706', border: '#fde68a' };
      case 'Medication Reaction':
        return { bg: '#fdf2f8', text: '#db2777', border: '#fbcfe8' };
      case 'Discharge Planning':
        return { bg: '#f0fdf4', text: '#16a34a', border: '#bbf7d0' };
      case 'Wound Care':
        return { bg: '#f5f3ff', text: '#7c3aed', border: '#ddd6fe' };
      default:
        return { bg: '#f0f9ff', text: '#0284c7', border: '#bae6fd' };
    }
  };

  return (
    <div style={{ width: '100%', boxSizing: 'border-box' }}>
      {/* ── Feedback Banner ── */}
      {feedback && (
        <div
          className={`rec-alert ${feedback.type === 'error' ? 'rec-alert--error' : 'rec-alert--success'}`}
          style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}
        >
          {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span style={{ flex: 1, fontSize: '0.85rem' }}>{feedback.text}</span>
          <button
            onClick={() => setFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1rem', color: 'inherit' }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Error Banner ── */}
      {error && (
        <div className="rec-alert rec-alert--error" style={{ marginBottom: '1.25rem' }}>
          <AlertCircle size={18} />
          <span style={{ flex: 1, fontSize: '0.85rem' }}>{error}</span>
          <button onClick={loadData} className="rec-btn rec-btn--sm rec-btn--secondary" style={{ marginLeft: '1rem' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── Filter & Search Toolbar ── */}
      <div
        className="nurse-card"
        style={{
          padding: '1rem 1.25rem',
          display: 'flex',
          gap: '0.85rem',
          flexWrap: 'wrap',
          alignItems: 'center',
          marginBottom: '1.35rem',
          boxSizing: 'border-box',
        }}
      >
        {/* Search input */}
        <div style={{ flex: '1 1 240px', position: 'relative' }}>
          <Search
            size={16}
            style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes by patient, UHID, SOAP keywords..."
            className="rec-form-input"
            style={{ paddingLeft: '2.25rem', fontSize: '0.825rem' }}
          />
        </div>

        {/* Patient select filter */}
        <div style={{ flex: '1 1 200px' }}>
          <select
            value={selectedPatientId}
            onChange={(e) => setSelectedPatientId(e.target.value)}
            className="rec-form-select"
            style={{ fontSize: '0.825rem' }}
          >
            <option value="">All Assigned Patients</option>
            {inpatients.map((p) => (
              <option key={p.patientId} value={p.patientId}>
                {p.patientName || p.name} ({p.bed})
              </option>
            ))}
          </select>
        </div>

        {/* Ward filter */}
        {availableWards.length > 0 && (
          <div style={{ minWidth: '150px' }}>
            <select
              value={wardFilter}
              onChange={(e) => setWardFilter(e.target.value)}
              className="rec-form-select"
              style={{ fontSize: '0.825rem' }}
            >
              <option value="">All Wards</option>
              {availableWards.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          </div>
        )}

        {/* Category filter */}
        <div style={{ minWidth: '170px' }}>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rec-form-select"
            style={{ fontSize: '0.825rem' }}
          >
            <option value="">All Categories</option>
            <option value="Routine Care">Routine Care</option>
            <option value="Post-Op Assessment">Post-Op Assessment</option>
            <option value="Physician Notification">Physician Notification</option>
            <option value="Medication Reaction">Medication Reaction</option>
            <option value="Wound Care">Wound Care</option>
            <option value="Discharge Planning">Discharge Planning</option>
            <option value="General">General</option>
          </select>
        </div>

        {/* Reset filters */}
        {(searchQuery || selectedPatientId || categoryFilter || wardFilter) && (
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedPatientId('');
              setCategoryFilter('');
              setWardFilter('');
            }}
            className="rec-btn rec-btn--sm rec-btn--secondary"
            style={{ fontSize: '0.78rem' }}
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* ── 2-Column Responsive Workspace ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          gap: '1.25rem',
          alignItems: 'start',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {/* ── Left Column: Chronological Notes Feed ── */}
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '0.85rem',
            }}
          >
            <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Clinical Notes Feed ({filteredNotes.length})
            </div>
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
              Most recent entries first
            </span>
          </div>

          {loading ? (
            <div className="nurse-card" style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
              <RefreshCw size={26} className="rec-spin" style={{ margin: '0 auto 0.75rem', display: 'block', color: '#0284c7' }} />
              <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Loading clinical progress notes...</span>
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="nurse-card rec-empty-state" style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
              <FileText size={42} style={{ color: '#94a3b8', margin: '0 auto 0.75rem', display: 'block' }} />
              <div className="rec-empty-state-title" style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                No Nursing Notes Found
              </div>
              <p className="rec-empty-state-desc" style={{ fontSize: '0.85rem', color: '#64748b', maxWidth: '400px', margin: '0 auto 1.25rem' }}>
                No clinical progress notes match your search or filter selection. Use the workstation on the right to log a new SOAP observation.
              </p>
              <button
                onClick={() => setIsModalOpen(true)}
                className="rec-btn rec-btn--primary"
                style={{ margin: '0 auto' }}
              >
                <Plus size={15} />
                <span>Log New Progress Note</span>
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              {filteredNotes.map((note) => {
                const catStyle = getCategoryColor(note.category);
                return (
                  <div
                    key={note.id || note._id}
                    className="nurse-card"
                    style={{
                      margin: 0,
                      padding: '1.25rem',
                      borderRadius: '10px',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                      border: '1px solid #e2e8f0',
                      background: '#ffffff',
                    }}
                  >
                    {/* Note Card Header */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingBottom: '0.75rem',
                        borderBottom: '1px solid #f1f5f9',
                        marginBottom: '0.9rem',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, fontSize: '1rem', color: '#0f172a' }}>
                          {note.patientName}
                        </span>
                        {note.roomBed && (
                          <span
                            style={{
                              fontSize: '0.75rem',
                              color: '#0284c7',
                              fontWeight: 700,
                              background: '#f0f9ff',
                              padding: '0.15rem 0.5rem',
                              borderRadius: '6px',
                              border: '1px solid #bae6fd',
                            }}
                          >
                            {note.roomBed}
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            background: catStyle.bg,
                            color: catStyle.text,
                            border: `1px solid ${catStyle.border}`,
                            padding: '0.15rem 0.55rem',
                            borderRadius: '9999px',
                            textTransform: 'uppercase',
                          }}
                        >
                          {note.category}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.78rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Clock size={13} />
                        <span>{note.timestamp || note.time || 'Recent'}</span>
                        {note.shift && <span style={{ color: '#94a3b8' }}>• {note.shift}</span>}
                      </div>
                    </div>

                    {/* 4-Box SOAP Grid */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                        gap: '0.75rem',
                      }}
                    >
                      {/* S: Subjective */}
                      <div style={{ background: '#f8fafc', padding: '0.8rem', borderRadius: '7px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                          (S) Subjective
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                          {note.soap?.s || '—'}
                        </div>
                      </div>

                      {/* O: Objective */}
                      <div style={{ background: '#f8fafc', padding: '0.8rem', borderRadius: '7px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0d9488', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                          (O) Objective
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                          {note.soap?.o || '—'}
                        </div>
                      </div>

                      {/* A: Assessment */}
                      <div style={{ background: '#f8fafc', padding: '0.8rem', borderRadius: '7px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                          (A) Assessment
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                          {note.soap?.a || '—'}
                        </div>
                      </div>

                      {/* P: Plan */}
                      <div style={{ background: '#f8fafc', padding: '0.8rem', borderRadius: '7px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#7c3aed', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                          (P) Plan
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                          {note.soap?.p || '—'}
                        </div>
                      </div>
                    </div>

                    {/* Footer Attribution */}
                    <div
                      style={{
                        marginTop: '0.85rem',
                        paddingTop: '0.65rem',
                        borderTop: '1px solid #f1f5f9',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.75rem',
                        color: '#64748b',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <CheckCircle2 size={13} style={{ color: '#16a34a' }} />
                        <span>Persisted in Clinical Inpatient Record</span>
                      </div>
                      <div>
                        Signed: <strong style={{ color: '#1e293b' }}>{note.author || note.authorName || 'Staff Nurse, RN'}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Right Column: Sticky Add SOAP Note Workstation ── */}
        <div style={{ position: 'sticky', top: '1rem', minWidth: 0 }}>
          <div
            className="nurse-card"
            style={{
              margin: 0,
              boxShadow: '0 4px 20px -2px rgba(0, 0, 0, 0.05)',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '1.25rem',
              background: '#ffffff',
            }}
          >
            <div className="nurse-card-header" style={{ marginBottom: '1rem' }}>
              <h2 className="nurse-card-title" style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <FileText size={18} style={{ color: '#0284c7' }} />
                <span>+ Add Clinical SOAP Note</span>
              </h2>
              <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600, background: '#f1f5f9', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
                Active Workstation
              </span>
            </div>

            <form onSubmit={handleSubmitNote}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {/* Patient & Shift selection */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem' }}>
                  <div className="rec-form-group" style={{ margin: 0 }}>
                    <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Inpatient *</label>
                    <select
                      value={formData.patientId}
                      onChange={(e) => handlePatientSelectChange(e.target.value)}
                      required
                      className="rec-form-select"
                      style={{ fontSize: '0.8125rem' }}
                    >
                      {inpatients.map((p) => (
                        <option key={p.patientId} value={p.patientId}>
                          {p.patientName || p.name} ({p.bed})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="rec-form-group" style={{ margin: 0 }}>
                    <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Shift *</label>
                    <select
                      value={formData.shift}
                      onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                      className="rec-form-select"
                      style={{ fontSize: '0.8125rem' }}
                    >
                      <option value="Morning Shift">Morning Shift</option>
                      <option value="Evening Shift">Evening Shift</option>
                      <option value="Night Shift">Night Shift</option>
                    </select>
                  </div>
                </div>

                {/* Category selection */}
                <div className="rec-form-group" style={{ margin: 0 }}>
                  <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Note Category *</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="rec-form-select"
                    style={{ fontSize: '0.8125rem' }}
                  >
                    <option value="Routine Care">Routine Care</option>
                    <option value="Post-Op Assessment">Post-Op Assessment</option>
                    <option value="Physician Notification">Physician Notification</option>
                    <option value="Medication Reaction">Medication Reaction</option>
                    <option value="Wound Care">Wound Care</option>
                    <option value="Discharge Planning">Discharge Planning</option>
                    <option value="General">General Clinical Assessment</option>
                  </select>
                </div>

                {/* Subjective */}
                <div className="rec-form-group" style={{ margin: 0 }}>
                  <label className="rec-form-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                    <span style={{ fontWeight: 700, color: '#0284c7' }}>Subjective (S) *</span>
                    <span style={{ color: '#64748b', fontWeight: 400 }}>Patient statements & complaints</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={formData.s}
                    onChange={(e) => setFormData({ ...formData, s: e.target.value })}
                    className="rec-form-input"
                    placeholder='e.g. Patient states "Felt slight dizziness on standing; resolved seated."'
                    style={{ fontSize: '0.8125rem', resize: 'vertical' }}
                  />
                </div>

                {/* Objective */}
                <div className="rec-form-group" style={{ margin: 0 }}>
                  <label className="rec-form-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                    <span style={{ fontWeight: 700, color: '#0d9488' }}>Objective (O) *</span>
                    <span style={{ color: '#64748b', fontWeight: 400 }}>Observed signs, vitals, exam</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={formData.o}
                    onChange={(e) => setFormData({ ...formData, o: e.target.value })}
                    className="rec-form-input"
                    placeholder="e.g. BP 124/78, HR 72 regular, SpO2 98% room air. Dressing clean and dry."
                    style={{ fontSize: '0.8125rem', resize: 'vertical' }}
                  />
                </div>

                {/* Assessment */}
                <div className="rec-form-group" style={{ margin: 0 }}>
                  <label className="rec-form-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                    <span style={{ fontWeight: 700, color: '#d97706' }}>Assessment (A) *</span>
                    <span style={{ color: '#64748b', fontWeight: 400 }}>Nursing evaluation</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={formData.a}
                    onChange={(e) => setFormData({ ...formData, a: e.target.value })}
                    className="rec-form-input"
                    placeholder="e.g. Transient postural hypotension; patient alert and oriented x 4."
                    style={{ fontSize: '0.8125rem', resize: 'vertical' }}
                  />
                </div>

                {/* Plan */}
                <div className="rec-form-group" style={{ margin: 0 }}>
                  <label className="rec-form-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                    <span style={{ fontWeight: 700, color: '#7c3aed' }}>Plan (P) *</span>
                    <span style={{ color: '#64748b', fontWeight: 400 }}>Interventions & follow-up</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={formData.p}
                    onChange={(e) => setFormData({ ...formData, p: e.target.value })}
                    className="rec-form-input"
                    placeholder="e.g. Assist with ambulation. Encourage oral hydration. Recheck vitals at 14:00."
                    style={{ fontSize: '0.8125rem', resize: 'vertical' }}
                  />
                </div>

                {/* Submit button */}
                <div style={{ marginTop: '0.4rem' }}>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rec-btn rec-btn--primary"
                    style={{ width: '100%', justifyContent: 'center', padding: '0.65rem' }}
                  >
                    {submitting ? <RefreshCw size={14} className="rec-spin" /> : <CheckCircle2 size={14} />}
                    <span>{submitting ? 'Signing & Saving Note...' : 'Save & Sign Progress Note'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
